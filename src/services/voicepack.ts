/**
 * The own voice pack: short clips the user recorded (or imported), kept as blobs in the `meta` table of the
 * database under `voice:<phraseKey>`. They are decoded lazily with the shared audio context and played through
 * Web Audio, which mixes with the music of other apps, unlike the system voice.
 *
 * The clips are not part of the backup or the sync (too big). "Alles löschen" removes them, because it clears
 * the whole database.
 */
import { signal } from '@preact/signals';
import { db } from '../data/db';
import { VOICE_KEY_PREFIX, clipCandidates } from '../domain/voice-phrases';
import { audioContext, playBuffer, soundIsEnabled } from './audio';

export interface StoredClip {
  blob: Blob;
  mime: string;
  /** Length of the audio in milliseconds. */
  ms: number;
  /** When it was saved. */
  at: number;
}

/** Keys of all phrases that have a clip. A new set on every change, so signals notice it. */
export const clipKeys = signal<ReadonlySet<string>>(new Set());

const buffers = new Map<string, AudioBuffer>();
const decoding = new Map<string, Promise<AudioBuffer | undefined>>();
let enabled = false;
let warmTimer: ReturnType<typeof setTimeout> | undefined;

const dbKey = (key: string) => `${VOICE_KEY_PREFIX}${key}`;

function setKeys(change: (keys: Set<string>) => void) {
  const next = new Set(clipKeys.peek());
  change(next);
  clipKeys.value = next;
}

/** Reads which clips exist (keys only, the audio stays in the database). Call once at the start of the app. */
export async function loadVoicePack(): Promise<void> {
  try {
    const stored = await db.meta.where('key').startsWith(VOICE_KEY_PREFIX).primaryKeys();
    clipKeys.value = new Set(stored.map((k) => String(k).slice(VOICE_KEY_PREFIX.length)));
  } catch {
    clipKeys.value = new Set();
  }
}

/** Switches the playback of clips on or off (from the profile). */
export function setVoicePackEnabled(on: boolean) {
  if (enabled === on) return;
  enabled = on;
  if (!on) {
    stopClip();
    return;
  }
  // Decode the clips in the background, so the first count does not wait for the database.
  clearTimeout(warmTimer);
  warmTimer = setTimeout(() => void warmClips(), 1500);
}

export const voicePackEnabled = () => enabled;

export async function readClip(key: string): Promise<StoredClip | undefined> {
  return (await db.meta.get(dbKey(key)))?.value as StoredClip | undefined;
}

export async function saveClip(key: string, blob: Blob, ms: number): Promise<void> {
  const value: StoredClip = { blob, mime: blob.type || 'audio/wav', ms, at: Date.now() };
  await db.meta.put({ key: dbKey(key), value });
  buffers.delete(key);
  setKeys((keys) => keys.add(key));
}

/** Puts a clip back that was read with readClip (undo of a delete). */
export async function restoreClip(key: string, stored: StoredClip): Promise<void> {
  await db.meta.put({ key: dbKey(key), value: stored });
  buffers.delete(key);
  setKeys((keys) => keys.add(key));
}

export async function deleteClip(key: string): Promise<void> {
  await db.meta.delete(dbKey(key));
  buffers.delete(key);
  setKeys((keys) => keys.delete(key));
}

export async function deleteAllClips(): Promise<void> {
  stopClip();
  await db.meta.where('key').startsWith(VOICE_KEY_PREFIX).delete();
  buffers.clear();
  clipKeys.value = new Set();
}

/**
 * Decodes with an offline context where possible: warming the clips at app start must not create or wake the
 * live audio context, which would take the audio session before the first tap.
 */
async function decodeStored(data: ArrayBuffer): Promise<AudioBuffer | undefined> {
  const Offline: typeof OfflineAudioContext | undefined =
    typeof OfflineAudioContext !== 'undefined' ? OfflineAudioContext : (globalThis as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (Offline) {
    try {
      return await new Offline(1, 1, 44100).decodeAudioData(data.slice(0));
    } catch {
      /* try the live context */
    }
  }
  const ctx = audioContext();
  return ctx ? ctx.decodeAudioData(data.slice(0)) : undefined;
}

async function decodeClip(key: string): Promise<AudioBuffer | undefined> {
  const cached = buffers.get(key);
  if (cached) return cached;
  let pending = decoding.get(key);
  if (!pending) {
    pending = (async () => {
      const stored = await readClip(key);
      if (!stored) return undefined;
      const buffer = await decodeStored(await stored.blob.arrayBuffer());
      if (!buffer) return undefined;
      // The clip may have been replaced or deleted while it was decoded.
      if (!clipKeys.peek().has(key)) return undefined;
      buffers.set(key, buffer);
      return buffer;
    })()
      .catch(() => undefined)
      .finally(() => decoding.delete(key));
    decoding.set(key, pending);
  }
  return pending;
}

/** Decodes all clips one after the other, so the first announcement is not late. Safe to call often. */
export async function warmClips(): Promise<void> {
  for (const key of [...clipKeys.peek()]) {
    if (!enabled) return;
    if (!buffers.has(key)) await decodeClip(key);
  }
}

/** The key of the clip that stands for this spoken text, if the voice pack is on and has one. */
export function clipFor(text: string, context?: 'countdown'): string | undefined {
  if (!enabled || !soundIsEnabled()) return undefined;
  const have = clipKeys.peek();
  return clipCandidates(text, context).find((key) => have.has(key));
}

// ---- Playback: one clip at a time ----

let current: { source: AudioBufferSourceNode; done: Promise<void> } | undefined;
/** Raised by every clip that cuts the previous one; a clip that waits or decodes drops out when it changes. */
let generation = 0;

function halt() {
  const playing = current;
  current = undefined;
  try {
    playing?.source.stop();
  } catch {
    /* already ended */
  }
}

function begin(buffer: AudioBuffer, force: boolean): boolean {
  let finish = () => {};
  const done = new Promise<void>((resolve) => (finish = resolve));
  const source = playBuffer(buffer, {
    force,
    onEnd: () => {
      if (current?.source === source) current = undefined;
      finish();
    },
  });
  if (!source) return false;
  current = { source, done };
  return true;
}

/** Stops the clip that is playing, and clips that are about to start. */
export function stopClip() {
  generation++;
  halt();
}

/**
 * Plays the clip of a phrase. A new clip cuts the previous one when `interrupt` is true (the default),
 * otherwise it starts after the running one. `force` plays also when the voice pack or the tones are off (previews).
 */
export async function playClip(key: string, options: { interrupt?: boolean; force?: boolean } = {}): Promise<boolean> {
  const interrupt = options.interrupt ?? true;
  const mine = interrupt ? ++generation : generation;
  if (interrupt) halt();
  const buffer = buffers.get(key) ?? (await decodeClip(key));
  if (!buffer || mine !== generation) return false;
  while (current) {
    await current.done;
    if (mine !== generation) return false;
  }
  return begin(buffer, options.force === true);
}

/** Plays samples that are not stored yet (the preview after a recording). */
export function playSamples(samples: Float32Array, sampleRate: number): boolean {
  const ctx = audioContext();
  if (!ctx || !samples.length) return false;
  stopClip();
  const buffer = ctx.createBuffer(1, samples.length, sampleRate);
  buffer.getChannelData(0).set(samples);
  return begin(buffer, true);
}
