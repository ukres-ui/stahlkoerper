/**
 * Audio helpers of the own voice pack. Pure: only arrays of samples in, arrays or bytes out, no browser APIs,
 * so `npm run simulate:voice` can check them with synthetic data.
 *
 * Pipeline for one clip: mix to mono, remove DC offset, cut the silence around the speech (keeping a few
 * milliseconds), fade the edges, normalise to a common peak, store as 16-bit PCM WAV.
 */

/** Longest clip that is kept, in milliseconds. */
export const MAX_CLIP_MS = 3000;
/** Silence kept before and after the speech. */
export const PAD_MS = 40;
/** Peak every clip is normalised to (about -2 dBFS), so all phrases are equally loud. */
export const TARGET_PEAK = 0.8;
/** Below this peak a recording counts as silent (about -40 dBFS). */
export const MIN_PEAK = 0.01;
/** Speech shorter than this is no phrase. */
export const MIN_SPEECH_MS = 50;
/** The largest gain normalising may apply, so that noise is not blown up to full volume. */
export const MAX_GAIN = 60;
/** Recordings lose their first moments: the tap on the record button makes a thump. */
export const RECORD_SKIP_MS = 120;

const FRAME_MS = 10;
/** A noise that is shorter than this and far away from the speech is a click, not speech. */
const CLICK_MS = 50;
const CLICK_GAP_MS = 150;
/** Gaps shorter than this stay inside the speech. */
const JOIN_GAP_MS = 150;

export const msToSamples = (ms: number, sampleRate: number) => Math.round((ms / 1000) * sampleRate);
export const samplesToMs = (samples: number, sampleRate: number) => Math.round((samples / sampleRate) * 1000);

export function peakOf(samples: ArrayLike<number>): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = Math.abs(samples[i]!);
    if (v > peak) peak = v;
  }
  return peak;
}

/** Root mean square of a block of samples, 0..1. */
export function rms(samples: ArrayLike<number>): number {
  if (!samples.length) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i]! * samples[i]!;
  return Math.sqrt(sum / samples.length);
}

/** Maps a level to 0..1 for a meter bar: -60 dB is empty, -6 dB is full. */
export function levelToMeter(level: number): number {
  if (level <= 0) return 0;
  const db = 20 * Math.log10(level);
  return Math.min(1, Math.max(0, (db + 60) / 54));
}

/** Averages all channels into one. */
export function mixToMono(channels: ArrayLike<number>[]): Float32Array {
  const first = channels[0];
  if (!first) return new Float32Array(0);
  const out = new Float32Array(first.length);
  for (const channel of channels) {
    const n = Math.min(out.length, channel.length);
    for (let i = 0; i < n; i++) out[i]! += channel[i]!;
  }
  if (channels.length > 1) for (let i = 0; i < out.length; i++) out[i]! /= channels.length;
  return out;
}

/** Subtracts the mean, so a constant offset does not count as sound and does not click at the edges. */
export function removeDc(samples: Float32Array): Float32Array {
  if (!samples.length) return samples;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i]!;
  const mean = sum / samples.length;
  if (Math.abs(mean) < 1e-6) return samples;
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) out[i] = samples[i]! - mean;
  return out;
}

/** RMS of consecutive blocks of `frame` samples. */
export function frameLevels(samples: Float32Array, frame: number): number[] {
  const levels: number[] = [];
  for (let start = 0; start < samples.length; start += frame) {
    levels.push(rms(samples.subarray(start, Math.min(samples.length, start + frame))));
  }
  return levels;
}

export interface SpeechRange {
  /** First sample of the speech. */
  start: number;
  /** One past the last sample of the speech. */
  end: number;
}

/**
 * Finds where the speech is. A frame counts as speech when it is clearly louder than the background noise.
 * Short gaps stay inside; a short, isolated click (the tap on the stop button) is not speech.
 */
export function findSpeech(samples: Float32Array, sampleRate: number): SpeechRange | undefined {
  const frame = Math.max(1, msToSamples(FRAME_MS, sampleRate));
  const levels = frameLevels(samples, frame);
  if (!levels.length) return undefined;
  const sorted = [...levels].sort((a, b) => a - b);
  const loudest = sorted[sorted.length - 1]!;
  if (loudest <= 0) return undefined;
  // Background noise: the quiet quarter of the frames.
  const quiet = sorted.slice(0, Math.max(1, Math.floor(sorted.length / 4)));
  const noise = quiet.reduce((a, b) => a + b, 0) / quiet.length;
  const threshold = Math.max(loudest * 0.04, noise * 2.5, 0.0012);

  // Runs of loud frames, joined over short gaps.
  const joinFrames = Math.max(1, Math.round(JOIN_GAP_MS / FRAME_MS));
  const runs: { from: number; to: number }[] = [];
  for (let i = 0; i < levels.length; i++) {
    if (levels[i]! < threshold) continue;
    const last = runs[runs.length - 1];
    if (last && i - last.to <= joinFrames) last.to = i;
    else runs.push({ from: i, to: i });
  }
  if (!runs.length) return undefined;

  // Drop clicks: very short runs with a long quiet gap to every other run. A lone run is never dropped.
  const clickFrames = Math.max(1, Math.round(CLICK_MS / FRAME_MS));
  const gapFrames = Math.max(1, Math.round(CLICK_GAP_MS / FRAME_MS));
  const kept =
    runs.length > 1
      ? runs.filter((run, i) => {
          if (run.to - run.from + 1 >= clickFrames) return true;
          const before = runs[i - 1] ? run.from - runs[i - 1]!.to : Infinity;
          const after = runs[i + 1] ? runs[i + 1]!.from - run.to : Infinity;
          return Math.min(before, after) <= gapFrames;
        })
      : runs;
  const list = kept.length ? kept : runs;
  const first = list[0]!;
  const last = list[list.length - 1]!;
  return { start: first.from * frame, end: Math.min(samples.length, (last.to + 1) * frame) };
}

/** Cuts the silence at both ends and keeps `padMs` of it. Returns undefined when there is no speech. */
export function trimSilence(samples: Float32Array, sampleRate: number, padMs = PAD_MS): Float32Array | undefined {
  const range = findSpeech(samples, sampleRate);
  if (!range) return undefined;
  const pad = msToSamples(padMs, sampleRate);
  const start = Math.max(0, range.start - pad);
  const end = Math.min(samples.length, range.end + pad);
  return samples.slice(start, end);
}

/** Short linear fades at both ends, so a cut inside a sound does not click. */
export function fadeEdges(samples: Float32Array, sampleRate: number, ms = 5): Float32Array {
  const out = Float32Array.from(samples);
  const n = Math.min(msToSamples(ms, sampleRate), Math.floor(out.length / 2));
  for (let i = 0; i < n; i++) {
    const g = i / n;
    out[i]! *= g;
    out[out.length - 1 - i]! *= g;
  }
  return out;
}

/** Scales the clip so that its loudest sample is `target`. Returns the scaled copy and the gain used. */
export function normalizePeak(samples: Float32Array, target = TARGET_PEAK, maxGain = MAX_GAIN): { samples: Float32Array; gain: number } {
  const peak = peakOf(samples);
  if (peak <= 0) return { samples: Float32Array.from(samples), gain: 1 };
  const gain = Math.min(target / peak, maxGain);
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) out[i] = Math.max(-1, Math.min(1, samples[i]! * gain));
  return { samples: out, gain };
}

export type ClipProblem = 'silent' | 'too-short' | 'too-long';

export type ProcessedClip =
  | { ok: true; samples: Float32Array; sampleRate: number; ms: number; gain: number }
  | { ok: false; problem: ClipProblem; ms?: number };

export interface ProcessOptions {
  /** Drops the first milliseconds (the tap on the record button). Only for fresh recordings. */
  skipStartMs?: number;
  maxMs?: number;
  padMs?: number;
  targetPeak?: number;
}

/** The whole pipeline for one recording or imported file. */
export function processClip(channels: ArrayLike<number>[], sampleRate: number, options: ProcessOptions = {}): ProcessedClip {
  let mono = mixToMono(channels);
  const skip = msToSamples(options.skipStartMs ?? 0, sampleRate);
  if (skip > 0) mono = mono.slice(Math.min(skip, mono.length));
  if (peakOf(mono) < MIN_PEAK) return { ok: false, problem: 'silent' };
  const trimmed = trimSilence(removeDc(mono), sampleRate, options.padMs ?? PAD_MS);
  if (!trimmed) return { ok: false, problem: 'silent' };
  const ms = samplesToMs(trimmed.length, sampleRate);
  if (ms - 2 * (options.padMs ?? PAD_MS) < MIN_SPEECH_MS) return { ok: false, problem: 'too-short', ms };
  if (ms > (options.maxMs ?? MAX_CLIP_MS)) return { ok: false, problem: 'too-long', ms };
  const faded = fadeEdges(trimmed, sampleRate);
  if (peakOf(faded) < MIN_PEAK) return { ok: false, problem: 'silent', ms };
  const { samples, gain } = normalizePeak(faded, options.targetPeak ?? TARGET_PEAK);
  return { ok: true, samples, sampleRate, ms, gain };
}

/** Clips are stored with at least this sample rate. Plenty for a voice, and half the size of a 48 kHz recording. */
export const STORE_RATE = 22050;

/**
 * Lowers the sample rate by a whole factor (48000 to 24000, 96000 to 24000, 44100 to 22050), with a low-pass
 * filter first so high tones do not fold back as noise. Rates that are already low stay as they are.
 */
export function reduceRate(samples: Float32Array, sampleRate: number, minRate = STORE_RATE): { samples: Float32Array; sampleRate: number } {
  const factor = Math.floor(sampleRate / minRate);
  if (factor < 2 || !samples.length) return { samples, sampleRate };
  // Windowed sinc, cut a little below the new half rate.
  const half = 8 * factor;
  const cutoff = 0.45 / factor;
  const taps = new Float32Array(2 * half + 1);
  let sum = 0;
  for (let i = -half; i <= half; i++) {
    const x = 2 * Math.PI * cutoff * i;
    const sinc = i === 0 ? 1 : Math.sin(x) / x;
    const window = 0.5 + 0.5 * Math.cos((Math.PI * i) / (half + 1));
    taps[i + half] = sinc * window;
    sum += taps[i + half]!;
  }
  const out = new Float32Array(Math.floor(samples.length / factor));
  for (let j = 0; j < out.length; j++) {
    const centre = j * factor;
    const from = Math.max(0, centre - half);
    const to = Math.min(samples.length - 1, centre + half);
    let value = 0;
    for (let i = from; i <= to; i++) value += samples[i]! * taps[i - centre + half]!;
    out[j] = value / sum;
  }
  return { samples: out, sampleRate: sampleRate / factor };
}

/** 16-bit PCM mono WAV, 44 byte header. Plays everywhere, whatever codec the recorder used. */
export function encodeWav16(samples: Float32Array, sampleRate: number): Uint8Array {
  const dataBytes = samples.length * 2;
  const bytes = new Uint8Array(44 + dataBytes);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  text(36, 'data');
  view.setUint32(40, dataBytes, true);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]!));
    view.setInt16(44 + i * 2, Math.round(v < 0 ? v * 32768 : v * 32767), true);
  }
  return bytes;
}

export interface WavHeader {
  channels: number;
  sampleRate: number;
  bits: number;
  format: number;
  dataBytes: number;
}

/** Reads the header of a PCM WAV file. Undefined when it is no WAV file. */
export function readWavHeader(bytes: Uint8Array): WavHeader | undefined {
  if (bytes.length < 44) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE' || tag(12) !== 'fmt ' || tag(36) !== 'data') return undefined;
  return {
    format: view.getUint16(20, true),
    channels: view.getUint16(22, true),
    sampleRate: view.getUint32(24, true),
    bits: view.getUint16(34, true),
    dataBytes: view.getUint32(40, true),
  };
}

/** Reads the samples of a 16-bit PCM mono WAV file (as written by encodeWav16) back to floats. */
export function decodeWav16(bytes: Uint8Array): { samples: Float32Array; sampleRate: number } | undefined {
  const header = readWavHeader(bytes);
  if (!header || header.format !== 1 || header.bits !== 16 || header.channels !== 1) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = Math.min(header.dataBytes, bytes.length - 44) >> 1;
  const samples = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const v = view.getInt16(44 + i * 2, true);
    samples[i] = v < 0 ? v / 32768 : v / 32767;
  }
  return { samples, sampleRate: header.sampleRate };
}

export interface GateState {
  /** Speech has been heard at least once. */
  heard: boolean;
  /** Time of silence since the last speech, in ms. */
  silentMs: number;
  /** The recording should stop now. */
  done: boolean;
}

export interface GateOptions {
  /** Silence after speech that ends the recording. */
  silenceMs?: number;
  /** Speech must last this long in total before it counts as heard. */
  minSpeechMs?: number;
  /** The first moments are used to measure the background noise. */
  calibrationMs?: number;
  /** The recording ends in any case after this time. */
  maxMs?: number;
}

/**
 * Decides when a recording ends by itself: about 1.5 seconds of silence after speech was heard.
 * Feed it the level (RMS, 0..1) of every short block together with the block's duration.
 */
export class SpeechGate {
  private readonly silenceMs: number;
  private readonly minSpeechMs: number;
  private readonly calibrationMs: number;
  private readonly maxMs: number;
  private elapsed = 0;
  private readonly noise: number[] = [];
  private threshold = 0.02;
  private speechMs = 0;
  private heard = false;
  private silentMs = 0;

  constructor(options: GateOptions = {}) {
    this.silenceMs = options.silenceMs ?? 1500;
    this.minSpeechMs = options.minSpeechMs ?? 120;
    this.calibrationMs = options.calibrationMs ?? 250;
    this.maxMs = options.maxMs ?? 15000;
  }

  push(level: number, dtMs: number): GateState {
    this.elapsed += dtMs;
    if (this.elapsed <= this.calibrationMs) {
      // The median, so that the thump of the tap on the record button does not raise the threshold.
      this.noise.push(level);
      const sorted = [...this.noise].sort((a, b) => a - b);
      this.threshold = Math.min(0.08, Math.max(0.02, sorted[Math.floor(sorted.length / 2)]! * 3));
    } else if (level >= this.threshold) {
      this.speechMs += dtMs;
      this.silentMs = 0;
      if (this.speechMs >= this.minSpeechMs) this.heard = true;
    } else {
      this.silentMs += dtMs;
    }
    const done = (this.heard && this.silentMs >= this.silenceMs) || this.elapsed >= this.maxMs;
    return { heard: this.heard, silentMs: this.silentMs, done };
  }
}
