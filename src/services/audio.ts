/** Synthesized sounds, no audio files. iOS needs a user gesture before the first sound. */

let context: AudioContext | undefined;
let enabled = true;
let overMute = false;
let voiceActive = false;
let idleTimer: ReturnType<typeof setTimeout> | undefined;

export function setSoundEnabled(value: boolean) {
  enabled = value;
}

/**
 * 'playback' is audible despite the iPhone mute switch but pauses music from other apps,
 * so it is only used when the user asks for it.
 */
export function setSoundOverMute(value: boolean) {
  overMute = value;
  applySession();
}

/**
 * Tells the system how this page uses audio. 'ambient' mixes with music from other apps (Spotify, Apple Music)
 * instead of stopping it. While the voice speaks, 'transient' asks to lower the music for a moment, not to stop it.
 * Browsers without the AudioSession API ignore this.
 */
function applySession() {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = voiceActive ? 'transient' : overMute ? 'playback' : 'ambient';
  } catch {
    /* not supported */
  }
}

/** Called by the speech service while a sentence is spoken. */
export function setVoiceActive(active: boolean) {
  if (voiceActive === active) return;
  voiceActive = active;
  applySession();
}

/**
 * An audio context that keeps running holds on to the audio focus of the phone, so music of other apps
 * does not come back. After a quiet moment the context is paused; the next sound wakes it again.
 */
function scheduleIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (context?.state === 'running') void context.suspend().catch(() => {});
  }, overMute ? 2500 : 20000);
}

/** Call from a tap handler. Safe to call often. */
export function unlockAudio() {
  applySession();
  try {
    context ??= new AudioContext();
    if (context.state !== 'running') void context.resume();
  } catch {
    context = undefined;
  }
}

interface Tone {
  freq: number;
  start?: number;
  length: number;
  type?: OscillatorType;
  volume?: number;
  to?: number;
}

function play(tones: Tone[]) {
  if (!enabled || !context) return;
  if (context.state !== 'running') void context.resume();
  const now = context.currentTime;
  for (const tone of tones) {
    const osc = context.createOscillator();
    const gain = context.createGain();
    const start = now + (tone.start ?? 0);
    osc.type = tone.type ?? 'sine';
    osc.frequency.setValueAtTime(tone.freq, start);
    if (tone.to) osc.frequency.exponentialRampToValueAtTime(tone.to, start + tone.length);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(tone.volume ?? 0.25, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.length);
    osc.connect(gain).connect(context.destination);
    osc.start(start);
    osc.stop(start + tone.length + 0.02);
  }
  scheduleIdle();
}

export const sounds = {
  tap: () => play([{ freq: 520, length: 0.05, type: 'triangle', volume: 0.12 }]),
  /** Rises slightly with every rep so a set feels like it builds up. */
  rep: (n: number) => play([{ freq: 440 * 2 ** ((n % 12) / 24), length: 0.09, type: 'triangle', volume: 0.3 }]),
  invalid: () => play([{ freq: 196, to: 150, length: 0.18, type: 'sawtooth', volume: 0.12 }]),
  tick: () => play([{ freq: 660, length: 0.07, volume: 0.2 }]),
  go: () => play([{ freq: 988, length: 0.35, type: 'square', volume: 0.14 }]),
  rest: () => play([{ freq: 440, length: 0.2 }, { freq: 330, start: 0.18, length: 0.3 }]),
  success: () =>
    play([
      { freq: 523, length: 0.16, type: 'triangle' },
      { freq: 659, start: 0.12, length: 0.16, type: 'triangle' },
      { freq: 784, start: 0.24, length: 0.32, type: 'triangle' },
    ]),
  /** Hammer on anvil followed by a fanfare. */
  record: () =>
    play([
      { freq: 1318, length: 0.5, type: 'triangle', volume: 0.2 },
      { freq: 1975, length: 0.35, volume: 0.1 },
      { freq: 523, start: 0.22, length: 0.18, type: 'square', volume: 0.1 },
      { freq: 659, start: 0.38, length: 0.18, type: 'square', volume: 0.1 },
      { freq: 784, start: 0.54, length: 0.18, type: 'square', volume: 0.1 },
      { freq: 1046, start: 0.7, length: 0.6, type: 'square', volume: 0.12 },
    ]),
  badge: () => play([{ freq: 880, length: 0.14, type: 'triangle' }, { freq: 1175, start: 0.12, length: 0.4, type: 'triangle' }]),
  warning: () => play([{ freq: 311, length: 0.12, type: 'square', volume: 0.1 }, { freq: 311, start: 0.18, length: 0.12, type: 'square', volume: 0.1 }]),
  water: () => play([{ freq: 700, to: 1400, length: 0.12, volume: 0.15 }]),
};
