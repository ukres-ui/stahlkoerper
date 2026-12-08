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

export const FULLSCREEN = new Set(['player', 'zaehler', 'lauf', 'scanner', 'timer']);

type Guard = () => Promise<boolean>;
let guard: Guard | undefined;
let ignoreNext = false;
let depth = 0;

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
  if (guard && target.path !== route.value.path) {
    const ask = guard;
    // Put the old address back while the question is open.
    ignoreNext = true;
    const oldHash = new URL(event.oldURL).hash;
    history.pushState(null, '', oldHash || '#/heute');
    ignoreNext = false;
    if (await ask()) {
      guard = undefined;
      location.hash = new URL(event.newURL).hash;
    }
    return;
  }
  const from = TABS.indexOf(route.value.path as Tab);
  const to = TABS.indexOf(target.path as Tab);
  direction.value = from >= 0 && to >= 0 && from !== to ? (to > from ? 'next' : 'prev') : 'none';
  route.value = target;
  window.scrollTo(0, 0);
}

export function startRouter() {
  window.addEventListener('hashchange', (e) => void onHashChange(e));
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
  if (options.replace) {
    location.replace(hash);
  } else {
    depth++;
    location.hash = hash;
  }
}

/** Closes a page: goes back in history when possible, otherwise to the given tab. */
export function back(fallback = 'heute') {
  if (depth > 0) {
    depth--;
    history.back();
  } else {
    location.replace(href(fallback));
  }
}
