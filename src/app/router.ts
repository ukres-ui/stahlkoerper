/** Small hash router so GitHub Pages needs no server rules (chapter 3.4). */
import { signal } from '@preact/signals';

export interface Route {
  path: string;
  params: URLSearchParams;
}

const parse = (hash: string): Route => {
  const raw = hash.replace(/^#\/?/, '');
  const [path = '', query = ''] = raw.split('?');
  return { path: path || 'heute', params: new URLSearchParams(query) };
};

// An installed web app on the iPhone asks for the camera again whenever the address changes (WebKit bug 215884).
// There the page address stays as it is and the route lives in the history state instead.
const frozen = typeof navigator !== 'undefined' && (navigator as Navigator & { standalone?: boolean }).standalone === true;
let current = typeof location === 'undefined' ? '' : location.hash;
const address = () => (frozen ? current : location.hash);

export const route = signal<Route>(parse(current));
/** Slide direction of the last tab change. */
export const direction = signal<'next' | 'prev' | 'none'>('none');

/** The four main areas. Ausdauer lives in Training, Essen and Fortschritt live in Du (their old addresses still work). */
export const TABS = ['heute', 'training', 'arena', 'du'] as const;
export type Tab = (typeof TABS)[number];

export const FULLSCREEN = new Set(['player', 'zaehler', 'lauf', 'scanner', 'timer', 'kampf', 'ueben']);

type Guard = () => Promise<boolean>;
let guard: Guard | undefined;
let ignoreNext = false;
/** Position in the app's own history, also counted for plain links. */
let depth = 0;

/** Marks the current history entry, or reads the mark of one that was visited before. */
function track() {
  const known = (history.state as { depth?: number } | null)?.depth;
  if (known !== undefined) depth = known;
  else history.replaceState({ depth: ++depth }, '');
}

/** While set, leaving the page asks first (running training or recording). */
export function setLeaveGuard(fn: Guard | undefined) {
  guard = fn;
}

/** Writes a new history entry for a route. */
function push(hash: string) {
  if (frozen) {
    current = hash;
    history.pushState({ depth: ++depth, hash }, '');
  } else history.pushState({ depth: ++depth }, '', hash);
}

async function onChange(oldHash: string) {
  if (ignoreNext) {
    ignoreNext = false;
    return;
  }
  const target = parse(address());
  const samePath = target.path === route.value.path;
  // A detail view (?id=) is a new page even though the path stays.
  const samePage = samePath && target.params.get('id') === route.value.params.get('id');
  if (guard && !samePath) {
    const ask = guard;
    // Put the old address back while the question is open.
    ignoreNext = true;
    push(oldHash || '#/heute');
    ignoreNext = false;
    // The target lies right below the entry just pushed, so going back keeps the history clean.
    if (await ask()) {
      guard = undefined;
      history.back();
    }
    return;
  }
  const from = TABS.indexOf(route.value.path as Tab);
  const to = TABS.indexOf(target.path as Tab);
  direction.value = from >= 0 && to >= 0 && from !== to ? (to > from ? 'next' : 'prev') : 'none';
  route.value = target;
  // Switching a tab inside a page must keep the scroll position.
  if (!samePage) window.scrollTo(0, 0);
}

export function startRouter() {
  const state = history.state as { depth?: number; hash?: string } | null;
  if (state?.depth === undefined) history.replaceState({ depth: 0, ...(frozen ? { hash: current } : {}) }, '');
  else {
    depth = state.depth;
    if (frozen && state.hash !== undefined) current = state.hash;
  }
  if (frozen) {
    window.addEventListener('popstate', () => {
      const old = current;
      const now = history.state as { depth?: number; hash?: string } | null;
      depth = now?.depth ?? 0;
      current = now?.hash ?? '#/heute';
      void onChange(old);
    });
    // Plain links would change the address, so they are taken over here.
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0) return;
      const link = (e.target as Element | null)?.closest?.('a[href^="#/"]');
      if (!link) return;
      e.preventDefault();
      openHash(link.getAttribute('href')!);
    });
  } else {
    window.addEventListener('hashchange', (e) => {
      track();
      void onChange(new URL(e.oldURL).hash);
    });
  }
  route.value = parse(address());
}

/** Goes to a ready-made route address such as `#/kampf?kind=boss`. */
export function openHash(hash: string) {
  if (!frozen) location.hash = hash;
  else if (hash !== current) {
    const old = current;
    push(hash);
    void onChange(old);
  }
}

export const href = (path: string, params?: Record<string, string | number | undefined>) => {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) if (v !== undefined) query.set(k, String(v));
  const q = query.toString();
  return `#/${path}${q ? `?${q}` : ''}`;
};

export function navigate(path: string, params?: Record<string, string | number | undefined>, options: { replace?: boolean } = {}) {
  const hash = href(path, params);
  if (options.replace) replaceHash(hash);
  else openHash(hash);
}

/** Swaps the current history entry and keeps its position mark. */
function replaceHash(hash: string) {
  if (address() === hash) return;
  if (frozen) {
    const old = current;
    current = hash;
    history.replaceState({ depth, hash }, '');
    void onChange(old);
    return;
  }
  const oldURL = location.href;
  history.replaceState({ depth }, '', hash);
  window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL, newURL: location.href }));
}

/** Closes a page: goes back in history when possible, otherwise to the given tab. */
export function back(fallback = 'heute') {
  if (depth > 0) history.back();
  else replaceHash(href(fallback));
}
