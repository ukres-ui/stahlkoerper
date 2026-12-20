/**
 * Looking for a new version of the app, shared by the update bar (UpdatePrompt.tsx) and the settings ("Nach Updates suchen").
 * The service worker is registered in UpdatePrompt; it hands the registration and the "apply" function over to this file.
 * A phone app stays open or sleeps in the background for days, so the app also looks by itself: at the start, when it comes
 * back to the front and when the connection returns (never more often than every ten minutes).
 */
import { signal } from '@preact/signals';

export type UpdateResult = 'idle' | 'checking' | 'upToDate' | 'ready' | 'offline' | 'error';

export const updateResult = signal<UpdateResult>('idle');
/** When the last look was finished (any outcome that reached the server). */
export const updateCheckedAt = signal<number | undefined>(undefined);

let registration: ServiceWorkerRegistration | undefined;
let applier: ((reload?: boolean) => Promise<void>) | undefined;
let lastAuto = 0;

const AUTO_EVERY_MS = 10 * 60 * 1000;
const INSTALL_WAIT_MS = 45_000;

let hourly: ReturnType<typeof setInterval> | undefined;
let autoStarted = false;

/**
 * Called when the service worker is registered. This can happen more than once (the update bar is built again when a
 * second tab hands over to this one), so the hourly look keeps a single timer.
 */
export function connectUpdates(reg: ServiceWorkerRegistration | undefined, apply: (reload?: boolean) => Promise<void>) {
  if (reg) {
    registration = reg;
    clearInterval(hourly);
    hourly = setInterval(() => void reg.update().catch(() => {}), 60 * 60 * 1000);
  }
  applier = apply;
}

/**
 * True when the version that ran before (`seen`) is an older release than `now`. A fix release (same first two
 * numbers, only the last one is higher) has no news for the "Neu in dieser Version" sheet, so it stays closed.
 */
export function isNewRelease(seen: string, now: string): boolean {
  const release = (version: string) => version.split('.').slice(0, 2).join('.');
  return seen !== now && release(seen) !== release(now);
}

/** The service worker found a new version waiting. */
export function markUpdateReady() {
  updateResult.value = 'ready';
}

/** False in a browser without service workers (and in the dev server): then there is nothing to look for. */
export const canCheckForUpdate = () => registration !== undefined;

/** Waits until the new worker is installed (or gone). Gives up after a while. */
function installed(worker: ServiceWorker): Promise<void> {
  if (worker.state === 'installed' || worker.state === 'activated' || worker.state === 'redundant') return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, INSTALL_WAIT_MS);
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' || worker.state === 'activated' || worker.state === 'redundant') {
        clearTimeout(timer);
        resolve();
      }
    });
  });
}

/** Looks for a new version. `quiet` = by itself in the background: no "checking" state, no error message. */
export async function checkForUpdate(quiet = false): Promise<UpdateResult> {
  if (updateResult.value === 'ready') return 'ready';
  if (updateResult.value === 'checking') return 'checking';
  if (!registration) {
    if (!quiet) updateResult.value = 'error';
    return 'error';
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (!quiet) updateResult.value = 'offline';
    return 'offline';
  }
  if (!quiet) updateResult.value = 'checking';
  try {
    await registration.update();
    const worker = registration.installing ?? registration.waiting;
    if (worker) await installed(worker);
    updateCheckedAt.value = Date.now();
    updateResult.value = registration.waiting ? 'ready' : 'upToDate';
  } catch {
    // A failed look in the background is not worth a message; the next one will do.
    const failure = typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error';
    if (!quiet) updateResult.value = failure;
    else if (updateResult.value === 'checking') updateResult.value = 'idle';
    return failure;
  }
  return updateResult.value;
}

/**
 * Installs the new version and reloads the page. The reload is done here and not left to the library: it waits for the new
 * worker to take over (controllerchange) and has a fallback, so "Jetzt aktualisieren" never ends up doing nothing.
 */
export async function applyUpdate(): Promise<void> {
  let reloading = false;
  const reload = () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  };
  navigator.serviceWorker?.addEventListener('controllerchange', reload, { once: true });
  const waiting = registration?.waiting;
  if (waiting) waiting.postMessage({ type: 'SKIP_WAITING' });
  else if (applier) await applier(false);
  // Fallback: the new worker took over without a controllerchange (or there was nothing waiting): reload anyway.
  setTimeout(reload, 4000);
}

/** The app looks by itself now and then (start, back to the front, connection back). */
export function startAutoCheck() {
  const run = () => {
    const now = Date.now();
    if (now - lastAuto < AUTO_EVERY_MS) return;
    lastAuto = now;
    // A look that never reached the server (no connection) does not count: the next chance may come at once.
    void checkForUpdate(true).then((result) => {
      if (result === 'offline' || result === 'error') lastAuto = 0;
    });
  };
  run();
  // The listeners are put on once, however often the service worker is registered.
  if (autoStarted) return;
  autoStarted = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') run();
  });
  window.addEventListener('online', run);
}
