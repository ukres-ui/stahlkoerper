/** Choices that should still be there next time. Stored on this device only, not part of the backup. */
import { useState } from 'preact/hooks';

export function recall<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`sk-pref-${key}`);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function keep(key: string, value: unknown): void {
  try {
    localStorage.setItem(`sk-pref-${key}`, JSON.stringify(value));
  } catch {
    /* private mode: then it is simply not remembered */
  }
}

const session = new Map<string, unknown>();

/** State for filters and tabs: survives leaving the page and coming back, until the app is closed. */
export function useSession<T>(key: string, initial: T): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => (session.has(key) ? (session.get(key) as T) : initial));
  return [
    value,
    (next: T) => {
      session.set(key, next);
      setValue(() => next);
    },
  ];
}
