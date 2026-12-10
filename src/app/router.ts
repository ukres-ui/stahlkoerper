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

export const route = signal<Route>(parse(typeof location === 'undefined' ? '' : location.hash));
/** Slide direction of the last tab change. */
export const direction = signal<'next' | 'prev' | 'none'>('none');

export const TABS = ['heute', 'training', 'ausdauer', 'essen', 'fortschritt'] as const;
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

async function onHashChange(event: HashChangeEvent) {
  if (ignoreNext) {
    ignoreNext = false;
    return;
  }
  const target = parse(location.hash);
  const samePath = target.path === route.value.path;
  // A detail view (?id=) is a new page even though the path stays.
  const samePage = samePath && target.params.get('id') === route.value.params.get('id');
  if (guard && !samePath) {
    const ask = guard;
    // Put the old address back while the question is open.
    ignoreNext = true;
    const oldHash = new URL(event.oldURL).hash;
    history.pushState({ depth: ++depth }, '', oldHash || '#/heute');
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
  const known = (history.state as { depth?: number } | null)?.depth;
  if (known === undefined) history.replaceState({ depth: 0 }, '');
  else depth = known;
  window.addEventListener('hashchange', (e) => {
    track();
    void onHashChange(e);
  });
  route.value = parse(location.hash);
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
  else location.hash = hash;
}

/** Swaps the current history entry and keeps its position mark. */
function replaceHash(hash: string) {
  const oldURL = location.href;
  if (location.hash === hash) return;
  history.replaceState({ depth }, '', hash);
  window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL, newURL: location.href }));
}

/** Closes a page: goes back in history when possible, otherwise to the given tab. */
export function back(fallback = 'heute') {
  if (depth > 0) history.back();
  else replaceHash(href(fallback));
}
