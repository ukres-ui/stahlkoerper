/**
 * Phrase catalogue of the own voice pack: which short announcements the app can play as recorded clips.
 *
 * Pure logic, no browser APIs. A clip is stored under the normalised form of the text the app passes to `speak()`,
 * so `speak("Los!")` and a clip for "los" meet. Dynamic sentences that contain an exercise name or a changing
 * number cannot be clips and are not listed here.
 */

/** Prefix of the keys in the `meta` table of the database. */
export const VOICE_KEY_PREFIX = 'voice:';

export type PhraseGroup = 'countdown' | 'count' | 'basics' | 'training' | 'form' | 'run' | 'timer' | 'misc';

/** How a phrase should sound. The German hint for every tone lives in src/i18n/voicepack.de.ts. */
export type Tone = 'punchy' | 'milestone' | 'build' | 'go' | 'calm' | 'warm' | 'proud' | 'coach' | 'firm' | 'clear';

export interface Phrase {
  /** Normalised key, also the id of the clip in the database. */
  key: string;
  /** The exact text to say. */
  say: string;
  group: PhraseGroup;
  tone: Tone;
  /** Part of the quick set (about two minutes). */
  quick: boolean;
}

/** Counted numbers 1..COUNT_MAX can be recorded. Higher numbers use the system voice as before. */
export const COUNT_MAX = 50;
/** The quick set covers the numbers 1..QUICK_COUNT_MAX. */
export const QUICK_COUNT_MAX = 20;

/**
 * Lowercase, trim, drop everything that is not a letter or a digit ("Los!" becomes "los", "Weiter geht’s" becomes
 * "weitergehts"). A plain number matches by its digits ("07" becomes "7"). Umlauts and ß stay.
 */
export function normalizeKey(text: string): string {
  const cleaned = text
    .normalize('NFC')
    .toLowerCase()
    // "1,5" and "5:30" are no counted numbers: keep a mark so they cannot become "15" or "530".
    .replace(/(\d)[.,:/](?=\d)/g, '$1p')
    .replace(/[^\p{L}\p{N}]+/gu, '');
  return /^\d{1,3}$/.test(cleaned) ? String(Number(cleaned)) : cleaned;
}

const ONES = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
const TENS = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];

/** A number below 100 as a German word ("einundzwanzig"). */
export function germanNumber(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 99) return String(n);
  if (n < 20) return ONES[n]!;
  const one = n % 10;
  const ten = TENS[Math.floor(n / 10)]!;
  return one ? `${one === 1 ? 'ein' : ONES[one]}und${ten}` : ten;
}

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

type Entry = [say: string, tone: Tone, quick?: boolean];

function entries(group: PhraseGroup, list: Entry[]): Phrase[] {
  return list.map(([say, tone, quick]) => ({ key: normalizeKey(say), say, group, tone, quick: quick === true }));
}

function counting(): Phrase[] {
  const list: Phrase[] = [];
  for (let n = 1; n <= COUNT_MAX; n++) {
    list.push({ key: String(n), say: capital(germanNumber(n)), group: 'count', tone: n % 10 === 0 ? 'milestone' : 'punchy', quick: n <= QUICK_COUNT_MAX });
  }
  return list;
}

/**
 * Every phrase in the order the recording wizard asks for it: the quick set comes first by the way the list is
 * built (countdown, the numbers up to 20, the basics), the rest follows.
 */
export const PHRASES: readonly Phrase[] = [
  ...entries('countdown', [
    ['Drei', 'build', true],
    ['Zwei', 'build', true],
    ['Eins', 'build', true],
    ['Los', 'go', true],
  ]),
  ...counting(),
  ...entries('basics', [
    ['Pause', 'calm', true],
    ['Weiter geht’s', 'warm', true],
    ['Geschafft', 'proud', true],
    ['Halbzeit', 'coach', true],
  ]),
  ...entries('training', [
    ['Training geschafft. Stark.', 'proud'],
    ['Spannung halten', 'coach'],
    ['Sauber bleiben', 'coach'],
    ['Du schaffst das', 'coach'],
    ['Ruhig atmen', 'calm'],
    ['Noch ein Stück', 'coach'],
    ['Stark', 'proud'],
  ]),
  ...entries('form', [
    ['Hüfte hoch, Bauch fest', 'firm'],
    ['Hüfte tiefer, gerade Linie', 'firm'],
    ['Tiefer runter, bis die Brust knapp über dem Boden ist', 'firm'],
    ['Arme oben ganz strecken', 'firm'],
    ['Langsamer, kontrolliere die Bewegung', 'firm'],
    ['Blick zum Boden, Nacken lang', 'firm'],
    ['zu flach', 'clear'],
    ['Hüfte hing durch', 'clear'],
    ['Po zu hoch', 'clear'],
    ['Arme nicht gestreckt', 'clear'],
    ['zu lange gebraucht', 'clear'],
    ['Ich sehe deinen Arm nicht mehr', 'clear'],
  ]),
  ...entries('run', [
    ['Aufzeichnung läuft', 'clear'],
    ['Auto-Pause', 'clear'],
  ]),
  ...entries('timer', [
    ['Laufen', 'clear'],
    ['Gehen', 'calm'],
    ['Gas', 'go'],
    ['Springen', 'go'],
  ]),
  ...entries('misc', [
    ['Nur Wichtiges ansagen', 'clear'],
    ['Alles ansagen', 'clear'],
  ]),
];

/** Groups in display order. */
export const GROUPS: readonly PhraseGroup[] = ['countdown', 'count', 'basics', 'training', 'form', 'run', 'timer', 'misc'];

export const phraseByKey: ReadonlyMap<string, Phrase> = new Map(PHRASES.map((p) => [p.key, p]));

export const phrasesOf = (group: PhraseGroup): Phrase[] => PHRASES.filter((p) => p.group === group);

/** Keys the countdown words stand for. The same word is also a counted number. */
const COUNTDOWN_WORD: Readonly<Record<number, string>> = { 3: 'drei', 2: 'zwei', 1: 'eins' };

/**
 * Sentences with a changing duration that boil down to one short word: "Pause, 60 Sekunden" plays the clip "Pause".
 * The duration is on the screen anyway. Without a clip for the short word nothing changes.
 */
const SHORT_FORM = /^(pause|laufen|gehen|gas|springen),\s*\d{1,4}\s*(sekunden|minuten)\.?$/i;

/**
 * Clip keys that may stand for this spoken text, best first. The caller plays the first one that exists.
 * In the countdown context the numbers 3, 2, 1 prefer the countdown clips ("Drei"), elsewhere the counted number.
 */
export function clipCandidates(text: string, context?: 'countdown'): string[] {
  const key = normalizeKey(text);
  if (!key) return [];
  if (/^\d{1,3}$/.test(key)) {
    const word = COUNTDOWN_WORD[Number(key)];
    if (!word) return [key];
    return context === 'countdown' ? [word, key] : [key, word];
  }
  const short = SHORT_FORM.exec(text.trim());
  return short ? [key, normalizeKey(short[1]!)] : [key];
}

export interface Progress {
  done: number;
  total: number;
  quickDone: number;
  quickTotal: number;
}

/** How many phrases have a clip. Keys that are not in the catalogue are ignored. */
export function countProgress(have: Iterable<string>): Progress {
  const keys = new Set(have);
  const progress: Progress = { done: 0, total: PHRASES.length, quickDone: 0, quickTotal: 0 };
  for (const p of PHRASES) {
    if (p.quick) progress.quickTotal++;
    if (!keys.has(p.key)) continue;
    progress.done++;
    if (p.quick) progress.quickDone++;
  }
  return progress;
}

export function groupProgress(group: PhraseGroup, have: Iterable<string>): { done: number; total: number } {
  const keys = new Set(have);
  const list = phrasesOf(group);
  return { done: list.filter((p) => keys.has(p.key)).length, total: list.length };
}

/** Phrases that still have no clip, in wizard order. 'quick' is the quick set, 'rest' everything outside it. */
export function pendingPhrases(have: Iterable<string>, scope: 'quick' | 'rest' | 'all' = 'all'): Phrase[] {
  const keys = new Set(have);
  return PHRASES.filter((p) => !keys.has(p.key) && (scope === 'all' || (scope === 'quick') === p.quick));
}
