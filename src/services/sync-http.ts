/**
 * The requests to the sync server, shared by the sync round trip and the recovery key. Everything that can go
 * wrong on the way becomes a SyncFailure with its own reason. Only plain `fetch` options that every browser
 * knows: no AbortSignal.timeout, no keepalive, no custom headers beyond the two the server allows (CORS).
 */
import { SyncFailure, describeError, step } from './account-failure';

export const REQUEST_TIMEOUT_MS = 25_000;

export interface HttpOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Makes a usable address out of what was typed or stored: adds https:// when it is missing, turns http into
 * https (an https page may not call http), drops the path's last slash. Throws 'address' when it is none.
 */
export function normalizeServerUrl(raw: string): string {
  let text = String(raw ?? '').trim();
  if (!text) throw new SyncFailure('address', 'empty');
  if (/^\/\//.test(text)) text = `https:${text}`;
  else if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = `https://${text}`;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new SyncFailure('address', 'no web address');
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
  if (url.protocol === 'http:' && !local) url.protocol = 'https:';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) throw new SyncFailure('address', 'not https');
  if (!url.hostname.includes('.') && !local) throw new SyncFailure('address', 'no host');
  return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`;
}

/** Address of one entry. Ids are 64 hex characters, made by crypto.ts. */
export function entryUrl(serverUrl: string, id: string): string {
  if (!/^[0-9a-f]{64}$/.test(id)) throw new SyncFailure('crypto', 'bad id');
  return `${normalizeServerUrl(serverUrl)}/v1/${id}`;
}

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** One request with a time limit. Throws 'offline', 'unreachable' or 'timeout'; any answer is returned. */
export async function call(url: string, init: RequestInit, options: HttpOptions = {}): Promise<Response> {
  const request = options.fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined);
  if (!request) throw new SyncFailure('unreachable', 'no fetch');
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      try {
        controller?.abort();
      } catch {
        /* the limit below still ends the wait */
      }
      reject(new SyncFailure('timeout'));
    }, options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  });
  try {
    const sent = (async () => request(url, controller ? { ...init, signal: controller.signal } : init))();
    // A request that is given up must not complain later.
    sent.catch(() => undefined);
    return await Promise.race([sent, limit]);
  } catch (error) {
    if (error instanceof SyncFailure) throw error;
    if (timedOut) throw new SyncFailure('timeout');
    throw new SyncFailure(isOffline() ? 'offline' : 'unreachable', describeError(error));
  } finally {
    clearTimeout(timer);
  }
}

/** Turns an error status into a reason. 404 and 409 mean something to the caller and are not handled here. */
export function statusFailure(response: Response): SyncFailure {
  if (response.status === 403) return new SyncFailure('origin', 'status 403');
  if (response.status === 413) return new SyncFailure('tooBig', 'status 413');
  // 405 and friends come from a web server that is not the sync server (a mistyped address).
  if (response.status === 405 || response.status === 400 || response.status === 401 || response.status === 301 || response.status === 302) {
    return new SyncFailure('answer', `status ${response.status}`);
  }
  return new SyncFailure('server', `status ${response.status}`);
}

/** The JSON object of an answer. Throws 'answer' when it is a web page or anything else. */
export async function readObject(response: Response): Promise<Record<string, unknown>> {
  const value = await step('answer', async () => JSON.parse(await response.text()) as unknown);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new SyncFailure('answer', 'no object');
  return value as Record<string, unknown>;
}

/**
 * True when a 404 really is the sync server saying "nothing stored". Any other 404 (a web page of another
 * server) means the address is wrong, which must not look like "this account does not exist yet".
 */
export async function isEmptyEntry(response: Response): Promise<boolean> {
  try {
    await readObject(response);
    return true;
  } catch {
    return false;
  }
}
