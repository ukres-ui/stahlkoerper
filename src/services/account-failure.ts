/**
 * Why a step of the account (keys, encryption, the trip to the sync server) failed. Every place that can fail
 * throws a SyncFailure with its own reason, so the screen can say what happened instead of "did not work".
 * No browser objects here: `npm run simulate:account` uses it too.
 */
export type FailReason =
  /** No Web Crypto: the page is not served over https, or the browser is too old. */
  | 'insecure'
  /** Deriving the key or encrypting failed although Web Crypto is there. */
  | 'crypto'
  /** The server address is empty or no web address. */
  | 'address'
  /** The phone says it has no network. */
  | 'offline'
  /** The request never got an answer although the phone is online (blocker, filter, DNS, CORS). */
  | 'unreachable'
  | 'timeout'
  /** The server refused this app (wrong origin). */
  | 'origin'
  /** The server answered with an error status. */
  | 'server'
  /** Something answered, but not the sync server (login page of a WLAN, a wrong address). */
  | 'answer'
  /** The copy on the server cannot be opened with this key, or it is damaged. */
  | 'unreadable'
  /** Reading the data of this phone failed. */
  | 'local'
  /** Writing to the storage of this phone failed (private mode, full). */
  | 'storage'
  | 'tooBig'
  | 'conflict'
  | 'unknown';

/** Short, secret-free description of what went wrong, so a failure can be told apart from the next one. */
export const describeError = (error: unknown): string => {
  if (error instanceof SyncFailure) return error.detail ? `${error.reason}: ${error.detail}` : error.reason;
  if (error instanceof Error) return `${error.name}: ${error.message}`.slice(0, 120);
  return typeof error === 'string' ? error.slice(0, 120) : 'unknown';
};

export class SyncFailure extends Error {
  readonly reason: FailReason;
  readonly detail: string;
  constructor(reason: FailReason, detail = '') {
    super(detail ? `${reason}: ${detail}` : reason);
    this.name = 'SyncFailure';
    this.reason = reason;
    this.detail = detail.slice(0, 120);
  }
}

/** Runs one step and names the reason when it throws. A failure that already has a reason keeps it. */
export async function step<T>(reason: FailReason, run: () => Promise<T> | T): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof SyncFailure) throw error;
    throw new SyncFailure(reason, describeError(error));
  }
}

export const reasonOf = (error: unknown): FailReason => (error instanceof SyncFailure ? error.reason : 'unknown');

/** These mean "no connection right now": the app tries again by itself later. */
export const isConnectionReason = (reason: FailReason) => reason === 'offline' || reason === 'unreachable' || reason === 'timeout';
