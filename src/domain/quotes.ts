/** Daily saying: a real quote with its author, the same for everybody on the same day. Never invented text. */
import type { DayKey } from './types';
import { QUOTE_DATA } from './quote-data';

export interface Quote {
  /** The saying, in German or in the language it was really said in (then `lang` is set; never translated by us). */
  text: string;
  /** Language code when the saying is not German, for example 'en'. */
  lang?: string;
  /** Who said or wrote it. */
  author: string;
  /** The work it comes from, when known. */
  source?: string;
}

const EPOCH = Date.UTC(2026, 0, 1);

/** The saying of a day. The list runs through in order and starts again, so nothing repeats before the whole list is done. */
export function quoteOfDay(day: DayKey): Quote {
  const [y = 2026, m = 1, d = 1] = day.split('-').map(Number);
  const index = Math.floor((Date.UTC(y, m - 1, d) - EPOCH) / 86_400_000);
  const n = QUOTE_DATA.length;
  return QUOTE_DATA[((index % n) + n) % n]!;
}
