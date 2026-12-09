/**
 * Microphone recording and file import for the own voice pack (browser side).
 * The pure audio work (trimming, normalising, WAV) is in voice-audio.ts.
 */
import { restoreAudioSession, audioContext } from './audio';
import { MAX_CLIP_MS, RECORD_SKIP_MS, SpeechGate, encodeWav16, levelToMeter, processClip, rms, type ClipProblem } from './voice-audio';

export type MicProblem = 'insecure' | 'unsupported' | 'denied' | 'missing' | 'busy' | 'failed';

export class MicError extends Error {
  constructor(readonly problem: MicProblem) {
    super(problem);
  }
}

/** Formats iOS Safari (audio/mp4) and the other browsers can record, best first. */
const MIME_TYPES = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];

export function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return undefined;
  return MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
}

/** Why recording cannot work in this browser, or undefined when it can. */
export function micSupport(): MicProblem | undefined {
  if (typeof window !== 'undefined' && window.isSecureContext === false) return 'insecure';
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return 'unsupported';
  return undefined;
}

function classify(error: unknown): MicProblem {
  const name = error instanceof DOMException || error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return 'denied';
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') return 'missing';
  if (name === 'NotReadableError' || name === 'AbortError' || name === 'TrackStartError') return 'busy';
  return 'failed';
}

export interface RecordingResult {
  blob: Blob;
  /** Why it ended: the tap on the button, the silence after the speech, or the time limit. */
  reason: 'manual' | 'silence' | 'limit';
}

export interface Recording {
  /** Ends the recording; `done` then delivers the result. */
  stop(): void;
  /** Throws the recording away; `done` delivers undefined. */
  cancel(): void;
  done: Promise<RecordingResult | undefined>;
}

const METER_STEP_MS = 50;

/**
 * Starts the microphone. Call it directly from the tap on the record button (iOS only allows audio then).
 * `onLevel` gets the loudness 0..1 for a meter and whether speech was heard. The recording ends by itself
 * about 1.5 seconds after the speech. All microphone tracks are stopped at the end and the audio session goes
 * back to 'ambient', so the music of other apps can come back.
 */
export async function startRecording(onLevel: (level: number, heard: boolean) => void): Promise<Recording> {
  const unsupported = micSupport();
  if (unsupported) throw new MicError(unsupported);

  // Made before the permission question: after it the tap is too old for iOS to allow a new audio context.
  let meter: AudioContext | undefined;
  try {
    meter = new AudioContext();
    void meter.resume().catch(() => {});
  } catch {
    meter = undefined;
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (error) {
    void meter?.close().catch(() => {});
    restoreAudioSession();
    throw new MicError(classify(error));
  }

  const mime = pickMimeType();
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    void meter?.close().catch(() => {});
    restoreAudioSession();
    throw new MicError('unsupported');
  }

  const chunks: Blob[] = [];
  let reason: RecordingResult['reason'] = 'manual';
  let cancelled = false;
  let finished = false;
  let timer: ReturnType<typeof setInterval> | undefined;

  const cleanup = () => {
    if (finished) return;
    finished = true;
    clearInterval(timer);
    stream.getTracks().forEach((track) => track.stop());
    void meter?.close().catch(() => {});
    restoreAudioSession();
  };

  const stop = () => {
    if (recorder.state === 'inactive') return;
    try {
      recorder.stop();
    } catch {
      cleanup();
    }
  };

  const done = new Promise<RecordingResult | undefined>((resolve) => {
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      cleanup();
      const type = recorder.mimeType || mime || 'audio/mp4';
      resolve(cancelled || !chunks.length ? undefined : { blob: new Blob(chunks, { type }), reason });
    };
    recorder.onerror = () => {
      cleanup();
      resolve(undefined);
    };
  });

  // Loudness meter and automatic stop.
  if (meter) {
    try {
      const analyser = meter.createAnalyser();
      analyser.fftSize = 1024;
      meter.createMediaStreamSource(stream).connect(analyser);
      const block = new Float32Array(analyser.fftSize);
      const gate = new SpeechGate();
      let last = performance.now();
      timer = setInterval(() => {
        const now = performance.now();
        analyser.getFloatTimeDomainData(block);
        const level = rms(block);
        const state = gate.push(level, now - last);
        last = now;
        onLevel(levelToMeter(level), state.heard);
        if (state.done) {
          reason = state.heard ? 'silence' : 'limit';
          stop();
        }
      }, METER_STEP_MS);
    } catch {
      /* no meter: the recording still works, it ends with the tap */
    }
  }
  if (!timer) {
    // Without a meter the recording ends after 15 seconds at the latest.
    timer = setInterval(() => {
      reason = 'limit';
      stop();
    }, 15000);
  }

  recorder.start();

  return {
    stop,
    cancel: () => {
      cancelled = true;
      if (recorder.state === 'inactive') cleanup();
      else stop();
    },
    done,
  };
}

// ---- Decoding and processing ----

export type DecodeProblem = 'unreadable' | 'too-big';

export interface Decoded {
  channels: Float32Array[];
  sampleRate: number;
}

/** Files above this size are no short clips. */
export const MAX_FILE_BYTES = 8 * 1024 * 1024;

/** Decodes any audio the browser understands to float samples. The context is private, the music is not disturbed. */
export async function decodeBlob(blob: Blob): Promise<Decoded> {
  const data = await blob.arrayBuffer();
  const Offline: typeof OfflineAudioContext | undefined =
    typeof OfflineAudioContext !== 'undefined' ? OfflineAudioContext : (globalThis as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  let audio: AudioBuffer;
  try {
    if (!Offline) throw new Error('no offline context');
    audio = await new Offline(1, 1, 44100).decodeAudioData(data.slice(0));
  } catch {
    const ctx = audioContext();
    if (!ctx) throw new Error('unreadable');
    audio = await ctx.decodeAudioData(data.slice(0));
  }
  const channels: Float32Array[] = [];
  for (let i = 0; i < audio.numberOfChannels; i++) channels.push(audio.getChannelData(i));
  return { channels, sampleRate: audio.sampleRate };
}

export type ClipResult =
  | { ok: true; blob: Blob; ms: number; samples: Float32Array; sampleRate: number }
  | { ok: false; problem: ClipProblem | DecodeProblem; ms?: number };

/**
 * Turns a recording or an imported file into the stored clip: decode, trim the silence, normalise, WAV.
 * `fresh` marks a recording from the microphone (its first moments are dropped, the tap on the button).
 */
export async function makeClip(blob: Blob, fresh: boolean): Promise<ClipResult> {
  if (blob.size > MAX_FILE_BYTES) return { ok: false, problem: 'too-big' };
  let decoded: Decoded;
  try {
    decoded = await decodeBlob(blob);
  } catch {
    return { ok: false, problem: 'unreadable' };
  }
  // A long file is no clip: look at its length before doing any work on it.
  const lengthMs = (decoded.channels[0]?.length ?? 0) / decoded.sampleRate * 1000;
  if (!fresh && lengthMs > MAX_CLIP_MS * 20) return { ok: false, problem: 'too-long' };
  const result = processClip(decoded.channels, decoded.sampleRate, { skipStartMs: fresh ? RECORD_SKIP_MS : 0 });
  if (!result.ok) return { ok: false, problem: result.problem, ms: result.ms };
  const wav = encodeWav16(result.samples, result.sampleRate);
  return { ok: true, blob: new Blob([wav as BlobPart], { type: 'audio/wav' }), ms: result.ms, samples: result.samples, sampleRate: result.sampleRate };
}
