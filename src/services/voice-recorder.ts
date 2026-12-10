/**
 * Microphone recording and file import for the own voice pack (browser side).
 * The pure audio work (trimming, normalising, WAV) is in voice-audio.ts.
 *
 * The microphone is recorded as raw samples through Web Audio (an AudioWorklet, or the older ScriptProcessor
 * where there is none) and stored as WAV. No MediaRecorder: the iPhone only records audio/mp4 with it, and
 * decoding that again fails too often.
 */
import { audioContext, setMicActive } from './audio';
import { MAX_CLIP_MS, RECORD_SKIP_MS, SpeechGate, encodeWav16, levelToMeter, peakOf, processClip, reduceRate, rms, type ClipProblem } from './voice-audio';

export type MicProblem =
  /** Not an https page: the browser hides the microphone. */
  | 'insecure'
  /** This browser has no microphone access or no Web Audio. */
  | 'unsupported'
  /** The user or the system said no. */
  | 'denied'
  /** No microphone found. */
  | 'missing'
  /** Another app holds the microphone, or it was taken away. */
  | 'busy'
  /** The audio engine did not start (the phone blocked it), so no samples arrive. */
  | 'blocked'
  /** Samples arrive, but they are all exactly zero: the microphone is muted by the system. */
  | 'dead'
  | 'failed';

export class MicError extends Error {
  constructor(readonly problem: MicProblem) {
    super(problem);
  }
}

type ContextClass = typeof AudioContext;

const contextClass = (): ContextClass | undefined =>
  typeof AudioContext !== 'undefined' ? AudioContext : (globalThis as unknown as { webkitAudioContext?: ContextClass }).webkitAudioContext;

/** Why recording cannot work in this browser, or undefined when it can. */
export function micSupport(): MicProblem | undefined {
  if (typeof window !== 'undefined' && window.isSecureContext === false) return 'insecure';
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || !contextClass()) return 'unsupported';
  return undefined;
}

function classify(error: unknown): MicProblem {
  const name = error instanceof DOMException || error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return 'denied';
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') return 'missing';
  if (name === 'NotReadableError' || name === 'AbortError' || name === 'TrackStartError') return 'busy';
  // iOS answers like this when the audio session does not allow recording.
  if (name === 'InvalidStateError') return 'blocked';
  return 'failed';
}

export interface RecordingResult {
  /** Mono samples, -1..1, exactly as the microphone delivered them. */
  samples: Float32Array;
  sampleRate: number;
  /** Why it ended: the tap on the button, the silence after the speech, or the time limit. */
  reason: 'manual' | 'silence' | 'limit';
}

export interface Recording {
  /** Ends the recording; `done` then delivers the result. */
  stop(): void;
  /** Throws the recording away; `done` delivers undefined. */
  cancel(): void;
  /** The recording, a problem that came up while recording, or undefined when it was cancelled. */
  done: Promise<RecordingResult | { problem: MicProblem } | undefined>;
  /** How the samples are fetched, for the simulation and for finding errors. */
  engine: 'worklet' | 'script';
}

/** Longest recording that is kept in memory, whatever the gate says. */
const HARD_LIMIT_MS = 20_000;
/** No samples after this time: the audio engine is blocked. */
const NO_DATA_MS = 2500;
/** Only exact zeros for this long: the microphone is muted. */
const DEAD_MS = 3000;

const workletUrl = () => `${import.meta.env.BASE_URL}worklets/pcm-capture.js`;

const timeout = <T>(promise: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => (clearTimeout(timer), resolve(value)),
      (error) => (clearTimeout(timer), reject(error)),
    );
  });

/** Asks for the microphone. Plain speech settings are wishes, not conditions, so no phone refuses them. */
async function askMicrophone(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: { ideal: 1 }, echoCancellation: { ideal: false }, noiseSuppression: { ideal: true }, autoGainControl: { ideal: true } },
      video: false,
    });
  } catch (error) {
    const problem = classify(error);
    if (problem === 'denied' || problem === 'missing') throw error;
    return navigator.mediaDevices.getUserMedia({ audio: true });
  }
}

/** Waits until the context runs. A context made in the tap usually runs at once; after the permission question it may need a push. */
async function wake(ctx: AudioContext): Promise<boolean> {
  for (let attempt = 0; attempt < 8 && ctx.state !== 'running'; attempt++) {
    try {
      await timeout(ctx.resume(), 400);
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }
  return ctx.state === 'running';
}

interface Capture {
  node: AudioNode;
  engine: 'worklet' | 'script';
  stop(): void;
}

/** The node that hands over the raw samples: an AudioWorklet, or a ScriptProcessor where that is missing or fails. */
async function createCapture(ctx: AudioContext, onChunk: (chunk: Float32Array) => void): Promise<Capture> {
  if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
    try {
      await timeout(ctx.audioWorklet.addModule(workletUrl()), 4000);
      const node = new AudioWorkletNode(ctx, 'pcm-capture', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        channelCount: 1,
        channelCountMode: 'explicit',
        channelInterpretation: 'speakers',
      });
      node.port.onmessage = (event: MessageEvent) => {
        if (event.data instanceof Float32Array) onChunk(event.data);
      };
      return {
        node,
        engine: 'worklet',
        stop: () => {
          try {
            node.port.postMessage('stop');
            node.port.onmessage = null;
          } catch {
            /* already gone */
          }
        },
      };
    } catch {
      /* offline without the file, or an old browser: the ScriptProcessor does the same job */
    }
  }
  if (typeof ctx.createScriptProcessor !== 'function') throw new MicError('unsupported');
  const node = ctx.createScriptProcessor(2048, 1, 1);
  node.onaudioprocess = (event) => {
    // A copy: the browser reuses the buffer for the next block.
    onChunk(new Float32Array(event.inputBuffer.getChannelData(0)));
  };
  return {
    node,
    engine: 'script',
    stop: () => {
      node.onaudioprocess = null;
    },
  };
}

function join(chunks: Float32Array[], total: number): Float32Array {
  const out = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/**
 * Starts the microphone. Call it directly from the tap on the record button (iOS only allows audio then);
 * nothing asks for the microphone before that tap.
 * `onLevel` gets the loudness 0..1 for a meter and whether speech was heard. The recording ends by itself
 * about 1.5 seconds after the speech. The microphone track is stopped the moment the recording ends and the
 * audio session goes back to 'ambient', so the music of other apps can come back.
 */
export async function startRecording(onLevel: (level: number, heard: boolean) => void): Promise<Recording> {
  const unsupported = micSupport();
  if (unsupported) throw new MicError(unsupported);
  const Context = contextClass()!;

  // Before the permission question: with an 'ambient' session the iPhone gives no microphone at all.
  setMicActive(true);

  // Made in the tap: after the permission question the tap is too old for iOS to start a new audio context.
  // A context of its own, so the shared one for the tones is not pulled into the recording session.
  let ctx: AudioContext | undefined;
  try {
    ctx = new Context();
    void ctx.resume().catch(() => {});
  } catch {
    ctx = undefined;
  }

  let stream: MediaStream | undefined;
  let capture: Capture | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let mute: GainNode | undefined;
  const timers: { watchdog?: ReturnType<typeof setTimeout> } = {};
  let released = false;

  /** Gives everything back. The microphone track first: the orange dot of the iPhone goes out at once. */
  const release = () => {
    if (released) return;
    released = true;
    clearTimeout(timers.watchdog);
    try {
      stream?.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
    } catch {
      /* already stopped */
    }
    capture?.stop();
    try {
      source?.disconnect();
      capture?.node.disconnect();
      mute?.disconnect();
    } catch {
      /* already disconnected */
    }
    const closing = ctx;
    const back = () => setMicActive(false);
    // The session goes back to 'ambient' once the recording context is gone, and again a moment later:
    // the system needs a moment to let go of the microphone.
    if (closing && closing.state !== 'closed') void closing.close().then(back, back);
    else back();
    setTimeout(back, 600);
  };

  try {
    stream = await askMicrophone();
  } catch (error) {
    release();
    throw new MicError(classify(error));
  }

  const chunks: Float32Array[] = [];
  let total = 0;
  let peak = 0;
  let finished = false;
  let cancelled = false;
  let settle: (value: RecordingResult | { problem: MicProblem } | undefined) => void = () => {};
  const done = new Promise<RecordingResult | { problem: MicProblem } | undefined>((resolve) => (settle = resolve));
  const gate = new SpeechGate();
  let sampleRate = 48000;

  const finish = (reason: RecordingResult['reason'], problem?: MicProblem) => {
    if (finished) return;
    finished = true;
    release();
    if (cancelled) settle(undefined);
    else if (problem) settle({ problem });
    else if (!total) settle({ problem: 'blocked' });
    else if (peak === 0) settle({ problem: 'dead' });
    else settle({ samples: join(chunks, total), sampleRate, reason });
  };

  const onChunk = (chunk: Float32Array) => {
    if (finished || !chunk.length) return;
    chunks.push(chunk);
    total += chunk.length;
    peak = Math.max(peak, peakOf(chunk));
    const level = rms(chunk);
    const state = gate.push(level, (chunk.length / sampleRate) * 1000);
    try {
      onLevel(levelToMeter(level), state.heard);
    } catch {
      /* the meter must never end a recording */
    }
    const ms = (total / sampleRate) * 1000;
    if (peak === 0 && ms >= DEAD_MS) finish('limit', 'dead');
    else if (state.done) finish(state.heard ? 'silence' : 'limit');
    else if (ms >= HARD_LIMIT_MS) finish('limit');
  };

  try {
    ctx ??= new Context();
    if (!(await wake(ctx))) throw new MicError('blocked');
    sampleRate = ctx.sampleRate;
    source = ctx.createMediaStreamSource(stream);
    capture = await createCapture(ctx, onChunk);
    // The graph must end in the output to be pulled at all; the gain of zero keeps the microphone off the speaker.
    mute = ctx.createGain();
    mute.gain.value = 0;
    source.connect(capture.node);
    capture.node.connect(mute);
    mute.connect(ctx.destination);
  } catch (error) {
    release();
    throw error instanceof MicError ? error : new MicError(classify(error) === 'failed' ? 'blocked' : classify(error));
  }

  // The microphone was taken away (a call, another app): keep what was said so far.
  for (const track of stream.getAudioTracks()) track.onended = () => finish('manual', total ? undefined : 'busy');
  timers.watchdog = setTimeout(() => {
    if (!total) finish('limit', 'blocked');
  }, NO_DATA_MS);

  return {
    stop: () => finish('manual'),
    cancel: () => {
      cancelled = true;
      finish('manual');
    },
    done,
    engine: capture.engine,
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

/** The finished clip as a mono 16-bit WAV, at a sample rate that keeps the file small. */
function storedClip(processed: Float32Array, rate: number, ms: number): ClipResult {
  const { samples, sampleRate } = reduceRate(processed, rate);
  const wav = encodeWav16(samples, sampleRate);
  return { ok: true, blob: new Blob([wav as BlobPart], { type: 'audio/wav' }), ms, samples, sampleRate };
}

/**
 * Turns the samples of a fresh recording into the stored clip: drop the tap on the button, cut the silence
 * before and after the speech, normalise, and write a mono 16-bit WAV.
 */
export function makeRecordedClip(samples: Float32Array, sampleRate: number): ClipResult {
  const result = processClip([samples], sampleRate, { skipStartMs: RECORD_SKIP_MS });
  if (!result.ok) return { ok: false, problem: result.problem, ms: result.ms };
  return storedClip(result.samples, result.sampleRate, result.ms);
}

/**
 * Turns an imported file (or any encoded audio) into the stored clip: decode, trim the silence, normalise, WAV.
 * `fresh` marks audio that starts with the tap on a record button (its first moments are dropped).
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
  return storedClip(result.samples, result.sampleRate, result.ms);
}
