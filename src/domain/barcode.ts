/** Barcode numbers: check digits, the different spellings of one code, and a small result cache. */

const digitsOnly = (code: string) => code.replace(/\D/g, '');

/** Check digit (GTIN, modulo 10) for a code given without its last digit. */
export function checkDigit(body: string): number {
  let total = 0;
  for (let i = body.length - 1, weight = 3; i >= 0; i--, weight = 4 - weight) total += Number(body[i]) * weight;
  return (10 - (total % 10)) % 10;
}

/** EAN-8, UPC-A, EAN-13 or GTIN-14 with a correct check digit. */
export function isValidGtin(code: string): boolean {
  return /^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code) && checkDigit(code.slice(0, -1)) === Number(code.at(-1));
}

/** UPC-E (6 digits, or 8 with number system and check digit) as the 12 digit UPC-A it stands for. */
export function expandUpcE(code: string): string | undefined {
  let system = '0';
  let six = code;
  let check: string | undefined;
  if (/^[01]\d{7}$/.test(code)) {
    system = code[0]!;
    six = code.slice(1, 7);
    check = code[7];
  } else if (!/^\d{6}$/.test(code)) return undefined;
  const last = six[5]!;
  let body: string;
  if (last <= '2') body = `${six.slice(0, 2)}${last}0000${six.slice(2, 5)}`;
  else if (last === '3') body = `${six.slice(0, 3)}00000${six.slice(3, 5)}`;
  else if (last === '4') body = `${six.slice(0, 4)}00000${six[4]}`;
  else body = `${six.slice(0, 5)}0000${last}`;
  const upcA = `${system}${body}`;
  const digit = String(checkDigit(upcA));
  if (check !== undefined && check !== digit) return undefined;
  return upcA + digit;
}

/**
 * All spellings under which a scanned or typed code may be stored, the code itself first:
 * with and without leading zeros, UPC-A as EAN-13 and back, UPC-E expanded, a missing check digit added.
 */
export function barcodeVariants(input: string): string[] {
  const code = digitsOnly(input);
  if (code.length < 6 || code.length > 14) return [];
  const out: string[] = [];
  const add = (c: string | undefined) => {
    if (c && c.length >= 6 && !out.includes(c)) out.push(c);
  };
  add(code);

  if (code.length === 14 && code.startsWith('0')) add(code.slice(1));
  if (code.length === 13 && code.startsWith('0')) add(code.slice(1));
  if (code.length === 12) add(`0${code}`);
  if (code.length === 8 || code.length === 6) {
    const upcA = expandUpcE(code);
    // The scanner does not say which kind an 8 digit code is; when the UPC-E check digit fits, both readings are tried.
    if (upcA) {
      add(upcA);
      add(`0${upcA}`);
    }
  }
  // Typed by hand without the check digit.
  if (code.length === 11) {
    const upcA = code + checkDigit(code);
    add(upcA);
    add(`0${upcA}`);
  }
  if (code.length === 7) add(code + checkDigit(code));

  // The spelling Open Food Facts stores: short codes padded to 8, longer ones to 13 digits.
  const bare = code.replace(/^0+/, '');
  if (bare.length >= 6) {
    for (const c of [...out]) {
      if (c.length < 8) add(c.padStart(8, '0'));
      else if (c.length > 8 && c.length < 13) add(c.padStart(13, '0'));
    }
    if (bare !== code && bare.length >= 8) add(bare);
  }
  return out;
}

export const BARCODE_CACHE = {
  maxEntries: 80,
  hitMs: 60 * 24 * 60 * 60 * 1000,
  /** A missing product is asked again the next day: the database grows. */
  missMs: 20 * 60 * 60 * 1000,
} as const;

export interface CacheEntry<T> {
  at: number;
  value?: T;
  /** The lookup found nothing usable; such an answer is kept only for a short time. */
  miss?: boolean;
}
export type BarcodeCache<T> = Record<string, CacheEntry<T>>;

export function cacheGet<T>(
  cache: BarcodeCache<T> | undefined,
  codes: readonly string[],
  now: number,
): CacheEntry<T> | undefined {
  if (!cache) return undefined;
  for (const code of codes) {
    const entry = Object.hasOwn(cache, code) ? cache[code] : undefined;
    if (!entry || typeof entry.at !== 'number') continue;
    const age = now - entry.at;
    if (age >= 0 && age < (entry.miss ? BARCODE_CACHE.missMs : BARCODE_CACHE.hitMs)) return entry;
  }
  return undefined;
}

/** A new cache with the entry added; the oldest entries make room. */
export function cachePut<T>(
  cache: BarcodeCache<T> | undefined,
  code: string,
  value: T | undefined,
  now: number,
  miss = value === undefined,
): BarcodeCache<T> {
  const entry: CacheEntry<T> = miss ? { at: now, value, miss } : { at: now, value };
  const entries = Object.entries({ ...cache, [code]: entry })
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, BARCODE_CACHE.maxEntries);
  return Object.fromEntries(entries);
}
