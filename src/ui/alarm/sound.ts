/**
 * The alarm's own sound: synthesized, rising, and independent of the app's sound settings.
 * It has its own audio context, because the shared one goes to sleep after a quiet moment
 * and the iPhone only lets a tap wake audio reliably.
 */
import { profile } from '../../data/store';
import { setSoundOverMute } from '../../services/audio';
import { vibrate } from '../../services/haptics';

let ctx: AudioContext | undefined;
/** Rises while ringing. */
let ramp: GainNode | undefined;
/** Lowered while the person is busy with the task. */
let duck: GainNode | undefined;
let loop: ReturnType<typeof setInterval> | undefined;
let nextAt = 0;
let ringSince = 0;

const RAMP_SECONDS = 40;
const PHRASE_SECONDS = 1.6;

function build(): AudioContext {
  if (ctx && ctx.state !== 'closed') return ctx;
  const Ctor = typeof AudioContext !== 'undefined' ? AudioContext : (globalThis as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  ctx = new Ctor();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.ratio.value = 12;
  ramp = ctx.createGain();
  duck = ctx.createGain();
  ramp.connect(duck).connect(limiter).connect(ctx.destination);
  // A running but inaudible source keeps the context awake through the night.
  const keep = ctx.createOscillator();
  const hush = ctx.createGain();
  hush.gain.value = 0.0001;
  keep.frequency.value = 30;
  keep.connect(hush).connect(ctx.destination);
  keep.start();
  return ctx;
}

function note(out: AudioNode, freq: number, at: number, length: number, type: OscillatorType, volume: number, to?: number) {
  const c = ctx!;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + length + 0.05);
}

/** Four rising bell strikes; later a classic piercing beep joins in. */
function phrase(at: number, urgent: boolean) {
  [659, 831, 988, 1319].forEach((freq, i) => {
    note(ramp!, freq, at + i * 0.13, 0.7, 'triangle', 0.4);
    note(ramp!, freq * 2, at + i * 0.13, 0.25, 'sine', 0.15);
  });
  if (urgent) for (let i = 0; i < 4; i++) note(ramp!, 1976, at + 0.75 + i * 0.12, 0.07, 'square', 0.28);
}

/** Call from a tap: wakes the audio and makes it audible even with the mute switch on. */
export function unlockAlarmSound() {
  try {
    setSoundOverMute(true);
    const c = build();
    if (c.state !== 'running') void c.resume().catch(() => {});
  } catch {
    ctx = undefined;
  }
}

/** A short friendly signal after arming, so the volume can be judged. */
export function chime() {
  if (!ctx) return;
  const now = ctx.currentTime + 0.05;
  note(ctx.destination, 784, now, 0.35, 'triangle', 0.25);
  note(ctx.destination, 1175, now + 0.16, 0.6, 'triangle', 0.25);
}

export const soundRuns = () => ctx?.state === 'running';

export function startRinging() {
  if (loop) return;
  unlockAlarmSound();
  if (!ctx || !ramp || !duck) return;
  const c = ctx;
  const now = c.currentTime;
  ramp.gain.cancelScheduledValues(now);
  ramp.gain.setValueAtTime(0.08, now);
  ramp.gain.exponentialRampToValueAtTime(1, now + RAMP_SECONDS);
  duck.gain.cancelScheduledValues(now);
  duck.gain.setValueAtTime(1, now);
  ringSince = Date.now();
  nextAt = now + 0.05;
  const schedule = () => {
    // After a call or app switch the context may be interrupted; keep asking.
    if (c.state !== 'running') {
      void c.resume().catch(() => {});
      return;
    }
    if (nextAt < c.currentTime) nextAt = c.currentTime + 0.05;
    while (nextAt < c.currentTime + 1) {
      phrase(nextAt, Date.now() - ringSince > 20_000);
      nextAt += PHRASE_SECONDS;
      vibrate([300, 150, 300]);
    }
  };
  schedule();
  loop = setInterval(schedule, 300);
}

export function stopRinging() {
  if (!loop) return;
  clearInterval(loop);
  loop = undefined;
  // Silences the notes that are already scheduled.
  if (ctx && ramp) {
    ramp.gain.cancelScheduledValues(ctx.currentTime);
    ramp.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03);
  }
}

export function setQuiet(quiet: boolean) {
  if (ctx && duck) duck.gain.setTargetAtTime(quiet ? 0.1 : 1, ctx.currentTime, 0.25);
}

/** Morning birds, as a reward for getting up. */
export function birds() {
  if (!ctx) return;
  const start = ctx.currentTime + 0.7;
  for (let i = 0; i < 14; i++) {
    const at = start + i * 0.17 + Math.random() * 0.12;
    const freq = 2600 + Math.random() * 1400;
    note(ctx.destination, freq, at, 0.07 + Math.random() * 0.06, 'sine', 0.07, freq * (Math.random() > 0.4 ? 1.35 : 0.75));
  }
}

/** Ends everything and gives the audio session back to the setting of the app. */
export function releaseAlarmSound() {
  stopRinging();
  void ctx?.close().catch(() => {});
  ctx = undefined;
  setSoundOverMute(profile.value.soundOverMute === true);
}
