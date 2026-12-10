/** The dragon's own little noises, computed as sample buffers and played through services/audio. */
import { audioContext, playBuffer, unlockAudio } from '../../services/audio';

type Wave = (t: number, progress: number) => number;

function make(seconds: number, wave: Wave) {
  unlockAudio();
  const ctx = audioContext();
  if (!ctx) return;
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil(seconds * rate), rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = wave(i / rate, i / data.length);
  playBuffer(buffer);
}

/** A gliding voice: the phase is summed up so the pitch can bend without clicks. */
function sliding(freq: (p: number) => number, volume: (p: number) => number, seconds: number) {
  let phase = 0;
  let last = 0;
  make(seconds, (t, p) => {
    phase += 2 * Math.PI * freq(p) * (t - last);
    last = t;
    return (Math.sin(phase) + 0.3 * Math.sin(2 * phase)) * volume(p);
  });
}

const hump = (p: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, p))) ** 0.7;

export const voice = {
  /** Two happy peeps, a little different every time. */
  chirp() {
    const base = 620 + Math.random() * 180;
    sliding(
      (p) => (p < 0.45 ? base + p * 900 : base * 1.25 + (p - 0.55) * 1100),
      (p) => 0.16 * (p < 0.45 ? hump(p / 0.45) : p < 0.55 ? 0 : hump((p - 0.55) / 0.45)),
      0.26,
    );
  },
  purr() {
    make(0.7, (t, p) => Math.sin(2 * Math.PI * 105 * t + Math.sin(2 * Math.PI * 24 * t)) * (0.55 + 0.45 * Math.sin(2 * Math.PI * 24 * t)) * 0.28 * hump(p));
  },
  /** Fire breath: noise that softens towards the end. */
  puff() {
    let smooth = 0;
    make(0.45, (_, p) => {
      smooth += (Math.random() * 2 - 1 - smooth) * (0.35 - 0.28 * p);
      return smooth * 0.55 * hump(p);
    });
  },
  knock() {
    make(0.09, (t, p) => (Math.sin(2 * Math.PI * 190 * t) + (Math.random() - 0.5) * (p < 0.15 ? 1.2 : 0)) * 0.35 * (1 - p) ** 2);
  },
  crack() {
    make(0.16, (_, p) => (Math.random() * 2 - 1) * (Math.random() < 0.18 ? 0.5 : 0.06) * (1 - p));
  },
  /** Iron hit on a chest, higher with every tap. */
  clank(step: number) {
    const f = 340 + step * 130;
    make(0.22, (t, p) => (Math.sin(2 * Math.PI * f * t) + 0.6 * Math.sin(2 * Math.PI * f * 2.76 * t) + (p < 0.06 ? Math.random() - 0.5 : 0)) * 0.17 * (1 - p) ** 3);
  },
  /** Rising swell under a ceremony. */
  swell(seconds: number) {
    sliding((p) => 140 + p * p * 720, (p) => 0.17 * p ** 1.4 * (p > 0.94 ? (1 - p) / 0.06 : 1), seconds);
  },
};
