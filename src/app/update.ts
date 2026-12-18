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

/** Called when the service worker is registered. */
export function connectUpdates(reg: ServiceWorkerRegistration | undefined, apply: (reload?: boolean) => Promise<void>) {
  if (reg) registration = reg;
  applier = apply;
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
    if (!quiet) updateResult.value = typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error';
    else if (updateResult.value === 'checking') updateResult.value = 'idle';
  }
  return updateResult.value;
}

/** Installs the new version: the page reloads by itself. */
export async function applyUpdate(): Promise<void> {
  if (applier) await applier(true);
}

/** The app looks by itself now and then (start, back to the front, connection back). */
export function startAutoCheck() {
  const run = () => {
    const now = Date.now();
    if (now - lastAuto < AUTO_EVERY_MS) return;
    lastAuto = now;
    void checkForUpdate(true);
  };
  run();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') run();
  });
  window.addEventListener('online', run);
}
