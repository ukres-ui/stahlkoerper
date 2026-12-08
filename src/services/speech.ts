/** German voice output through the Web Speech API. */

let enabled = true;
let voice: SpeechSynthesisVoice | undefined;

export const speechAvailable = () => typeof speechSynthesis !== 'undefined';

export function setSpeechEnabled(value: boolean) {
  enabled = value;
  if (!value && speechAvailable()) speechSynthesis.cancel();
}

function pickVoice() {
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('de'));
  voice = voices.find((v) => /anna|petra|markus|viktor|helena|premium|enhanced/i.test(v.name)) ?? voices[0];
}

if (speechAvailable()) {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}

/** iOS only speaks after a first call from a user gesture. */
export function unlockSpeech() {
  if (!speechAvailable() || !enabled) return;
  const silent = new SpeechSynthesisUtterance(' ');
  silent.volume = 0;
  speechSynthesis.speak(silent);
}

export function speak(text: string, options: { interrupt?: boolean; rate?: number } = {}) {
  if (!enabled || !speechAvailable()) return;
  if (options.interrupt ?? true) speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'de-DE';
  if (voice) utterance.voice = voice;
  utterance.rate = options.rate ?? 1.05;
  speechSynthesis.speak(utterance);
}

export function stopSpeaking() {
  if (speechAvailable()) speechSynthesis.cancel();
}
