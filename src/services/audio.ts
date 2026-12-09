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

/** True while the tones are switched on in the settings. Recorded voice clips follow the same switch. */
export const soundIsEnabled = () => enabled;

/** The shared context (created on first use), for decoding and playing short clips of the own voice pack. */
export function audioContext(): AudioContext | undefined {
  try {
    context ??= new AudioContext();
    return context;
  } catch {
    return undefined;
  }
}

/** Gives the audio session back to the music of other apps, for example after the microphone was used. */
export function restoreAudioSession() {
  applySession();
  scheduleIdle();
}

/**
 * Plays a decoded clip once. Like a tone it mixes with music of other apps ('ambient' session), wakes the context
 * from its idle sleep and lets it fall asleep again later. `force` plays even when the tones are off (previews).
 * Returns the source, so the caller can stop it; undefined when nothing was started.
 */
export function playBuffer(buffer: AudioBuffer, options: { gain?: number; force?: boolean; onEnd?: () => void } = {}): AudioBufferSourceNode | undefined {
  if (!enabled && !options.force) return undefined;
  const ctx = audioContext();
  if (!ctx) return undefined;
  try {
    applySession();
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = options.gain ?? 1;
    source.buffer = buffer;
    source.connect(gain).connect(ctx.destination);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      options.onEnd?.();
    };
    source.start();
    scheduleIdle();
    return source;
  } catch {
    return undefined;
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

/** Sound looks from the Schmiede: they reshape the same tones instead of bringing audio files. */
interface Pack {
  wave?: OscillatorType;
  pitch: number;
  length: number;
  volume: number;
}
const PACKS: Record<string, Pack> = {
  default: { pitch: 1, length: 1, volume: 1 },
  arcade: { wave: 'square', pitch: 1.5, length: 0.7, volume: 0.55 },
  soft: { wave: 'sine', pitch: 0.85, length: 1.3, volume: 0.85 },
  forge: { wave: 'sawtooth', pitch: 0.5, length: 1.4, volume: 0.6 },
};
let pack: Pack = PACKS.default!;
export function setSoundPack(id: string) {
  pack = PACKS[id] ?? PACKS.default!;
}
/** Plays a short jingle in the given pack, whatever pack is equipped. */
export function previewSound(id: string) {
  unlockAudio();
  const keep = pack;
  pack = PACKS[id] ?? PACKS.default!;
  play([
    { freq: 523, length: 0.12 },
    { freq: 659, start: 0.12, length: 0.12 },
    { freq: 784, start: 0.24, length: 0.12 },
    { freq: 1046, start: 0.36, length: 0.3 },
  ]);
  pack = keep;
}

function play(tones: Tone[]) {
  if (!enabled || !context) return;
  if (context.state !== 'running') void context.resume();
  const now = context.currentTime;
  for (const tone of tones) {
    const osc = context.createOscillator();
    const gain = context.createGain();
    const start = now + (tone.start ?? 0);
    const length = tone.length * pack.length;
    osc.type = pack.wave ?? tone.type ?? 'sine';
    osc.frequency.setValueAtTime(tone.freq * pack.pitch, start);
    if (tone.to) osc.frequency.exponentialRampToValueAtTime(tone.to * pack.pitch, start + length);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime((tone.volume ?? 0.25) * pack.volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(context.destination);
    osc.start(start);
    osc.stop(start + length + 0.02);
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
