/**
 * German voice output through the Web Speech API.
 *
 * On the iPhone the voice takes the audio focus: music from other apps (Spotify) is paused and does not
 * always come back by itself. A web page cannot start another app's music again. So there are three modes:
 * 'tones' (default) never speaks and leaves the music alone, 'key' speaks only the important announcements,
 * 'full' also counts every repetition aloud.
 */
import { setVoiceActive } from './audio';
import { clipFor, playClip, stopClip } from './voicepack';

export type SpeechMode = 'tones' | 'key' | 'full';
/** 'count' is spoken in the full mode only, 'key' also in the key mode. */
export type Priority = 'count' | 'key';

let mode: SpeechMode = 'tones';
let voice: SpeechSynthesisVoice | undefined;
let preferredName: string | undefined;
let baseRate = 1.05;
let pending = 0;
let unlocked = false;
let activeTimer: ReturnType<typeof setTimeout> | undefined;

/** True when the system voice is busy. Asked before `cancel()`, so a silent app never touches the voice at all. */
const voiceBusy = () => {
  try {
    return pending > 0 || speechSynthesis.speaking || speechSynthesis.pending;
  } catch {
    return pending > 0;
  }
};

/** The 'transient' audio session of a spoken sentence. Ends by itself: iOS sometimes never reports the end. */
function markActive(active: boolean) {
  clearTimeout(activeTimer);
  setVoiceActive(active);
  if (active) activeTimer = setTimeout(() => setVoiceActive(false), 20_000);
}

export const speechAvailable = () => typeof speechSynthesis !== 'undefined';

export function setSpeechMode(value: SpeechMode) {
  mode = value;
  // Only the system voice: a recorded clip of the own voice pack keeps playing in every mode.
  if (value === 'tones') stopSystemVoice();
}

export const speechMode = () => mode;

export function setVoicePrefs(prefs: { name?: string; rate?: number }) {
  preferredName = prefs.name || undefined;
  baseRate = Math.min(1.4, Math.max(0.8, prefs.rate ?? 1.05));
  if (speechAvailable()) pickVoice();
}

/** Voices that sound like a joke (novelty voices on the iPhone and Mac) are never chosen by themselves. */
const NOVELTY = /eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley|bubbles|bad news|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|albert|bahh|boing|cellos|fred|junior|kathy|princess|ralph|bells|hysterical/i;

function score(v: SpeechSynthesisVoice): number {
  let s = 0;
  if (/premium/i.test(v.name)) s += 40;
  if (/enhanced|erweitert/i.test(v.name)) s += 30;
  if (/siri/i.test(v.name)) s += 35;
  if (v.localService) s += 5;
  if (v.lang.replace('_', '-').toLowerCase() === 'de-de') s += 10;
  if (/anna|markus|petra|yannick|helena|viktor|katja|conrad|hedda|stefan/i.test(v.name)) s += 6;
  if (NOVELTY.test(v.name)) s -= 100;
  return s;
}

/** German voices, best first. */
export function germanVoices(): { name: string; label: string }[] {
  if (!speechAvailable()) return [];
  return speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith('de') && !NOVELTY.test(v.name))
    .sort((a, b) => score(b) - score(a))
    .map((v) => ({ name: v.name, label: `${v.name.replace(/\s*\(.*\)\s*$/, '')}${/premium|enhanced|erweitert|siri/i.test(v.name) ? ' (besser)' : ''}` }));
}

function pickVoice() {
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('de'));
  voice = (preferredName ? voices.find((v) => v.name === preferredName) : undefined) ?? [...voices].sort((a, b) => score(b) - score(a))[0];
}

if (speechAvailable()) {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
  // A page that goes to the background must not keep talking.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') {
      stopSpeaking();
      unlocked = false;
    }
  });
}

/** iOS only speaks after a first call from a user gesture. Does nothing in the tones mode: it would pause the music. */
export function unlockSpeech(force = false) {
  if (!speechAvailable() || (mode === 'tones' && !force)) return;
  // Once is enough. Every silent sentence takes the audio focus for a moment, which stops other apps' music.
  if (unlocked && !force) return;
  unlocked = true;
  const silent = new SpeechSynthesisUtterance(' ');
  silent.volume = 0;
  speechSynthesis.speak(silent);
}

const ONES = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
const TENS = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];

/** A number as German words, so every voice reads a counted number the same way. */
export function numberWord(n: number): string {
  if (n < 0 || n > 999 || !Number.isInteger(n)) return String(n);
  if (n < 20) return ONES[n]!;
  if (n < 100) {
    const ten = TENS[Math.floor(n / 10)]!;
    const one = n % 10;
    return one ? `${one === 1 ? 'ein' : ONES[one]}und${ten}` : ten;
  }
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  return `${hundreds === 1 ? 'einhundert' : `${ONES[hundreds]}hundert`}${rest ? numberWord(rest) : ''}`;
}

/** A lone number is spoken as a word. Sentences stay as they are: the voice knows the grammar. */
export function spoken(text: string): string {
  return /^\d{1,3}$/.test(text.trim()) ? numberWord(Number(text)) : text;
}

/**
 * `context: 'countdown'` marks the 3, 2, 1 of a countdown, so the own voice pack can use its countdown clips there.
 */
export function speak(text: string, options: { interrupt?: boolean; rate?: number; priority?: Priority; force?: boolean; context?: 'countdown' } = {}) {
  // A clip of the own voice pack goes first: it plays through Web Audio in every mode (the music keeps running)
  // and the system voice stays silent.
  const clip = clipFor(text, options.context);
  if (clip) {
    const interrupt = options.interrupt ?? true;
    if (interrupt && pending > 0 && speechAvailable()) {
      speechSynthesis.cancel();
      pending = 0;
      markActive(false);
    }
    void playClip(clip, { interrupt });
    return;
  }
  if (!speechAvailable()) return;
  if (!options.force && mode === 'tones') return;
  if (!options.force && mode === 'key' && options.priority === 'count') return;
  if (options.interrupt ?? true) {
    stopClip();
    if (voiceBusy()) speechSynthesis.cancel();
    pending = 0;
  }
  if (speechSynthesis.paused) speechSynthesis.resume();
  const utterance = new SpeechSynthesisUtterance(spoken(text));
  utterance.lang = voice?.lang ?? 'de-DE';
  if (voice) utterance.voice = voice;
  utterance.rate = Math.min(1.6, Math.max(0.7, (options.rate ?? 1.05) * (baseRate / 1.05)));
  const finished = () => {
    pending = Math.max(0, pending - 1);
    if (pending === 0) markActive(false);
  };
  utterance.onstart = () => markActive(true);
  utterance.onend = finished;
  utterance.onerror = finished;
  pending++;
  speechSynthesis.speak(utterance);
}

function stopSystemVoice() {
  if (!speechAvailable()) return;
  // Nothing to stop: leave the system voice alone. In the music mode it is then never touched.
  if (voiceBusy()) speechSynthesis.cancel();
  pending = 0;
  markActive(false);
}

export function stopSpeaking() {
  stopClip();
  stopSystemVoice();
}
