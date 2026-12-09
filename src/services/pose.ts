/**
 * Pose detection with MediaPipe, loaded only when the camera counter opens. Model and
 * WebAssembly files come from this app itself; camera images never leave the device.
 *
 * The package version is pinned to 0.10.34 on purpose: newer releases send usage
 * statistics to Google (see docs/decisions/0003-pose-library.md).
 */
import type { Landmark } from '../domain/pose-geometry';

export interface PoseDetector {
  /** Returns the 33 landmarks of one person, or undefined when nobody is visible. */
  detect(video: HTMLVideoElement, timeMs: number): Landmark[] | undefined;
  close(): void;
  readonly delegate: 'GPU' | 'CPU' | 'REPLAY';
}

const base = import.meta.env.BASE_URL;

let loading: Promise<PoseDetector> | undefined;

async function create(): Promise<PoseDetector> {
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
  const fileset = await FilesetResolver.forVisionTasks(`${base}mediapipe/wasm`);
  const options = (delegate: 'GPU' | 'CPU') => ({
    baseOptions: { modelAssetPath: `${base}models/pose_landmarker_full.task`, delegate },
    runningMode: 'VIDEO' as const,
    numPoses: 1,
    // A person lying sideways is an unusual pose: accept weaker detections instead of dropping them.
    minPoseDetectionConfidence: 0.35,
    minPosePresenceConfidence: 0.35,
    minTrackingConfidence: 0.35,
  });
  let delegate: 'GPU' | 'CPU' = 'GPU';
  let landmarker;
  try {
    landmarker = await PoseLandmarker.createFromOptions(fileset, options('GPU'));
  } catch {
    delegate = 'CPU';
    landmarker = await PoseLandmarker.createFromOptions(fileset, options('CPU'));
  }
  let lastTime = 0;
  return {
    delegate,
    detect(video, timeMs) {
      // The video mode needs strictly increasing timestamps.
      lastTime = Math.max(lastTime + 1, Math.round(timeMs));
      const result = landmarker.detectForVideo(video, lastTime);
      return result.landmarks[0];
    },
    close() {
      loading = undefined;
      try {
        landmarker.close();
      } catch {
        /* the graphics context is already gone */
      }
    },
  };
}

export function loadPoseDetector(): Promise<PoseDetector> {
  loading ??= create().catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

/** A recorded landmark sequence for diagnostics and development. */
export interface PoseRecording {
  version: 1;
  width: number;
  height: number;
  frames: { t: number; lm: [number, number, number][] | null }[];
}

export function recordingDetector(recording: PoseRecording): PoseDetector {
  let start: number | undefined;
  return {
    delegate: 'REPLAY',
    detect(_video, timeMs) {
      start ??= timeMs;
      const t = timeMs - start;
      let frame = recording.frames[0];
      for (const f of recording.frames) {
        if (f.t > t) break;
        frame = f;
      }
      return frame?.lm?.map(([x, y, visibility]) => ({ x, y, visibility }));
    },
    close() {},
  };
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** Collects landmarks (never images) so a set can be replayed later. */
export function createRecorder(width: number, height: number) {
  const recording: PoseRecording = { version: 1, width, height, frames: [] };
  let start: number | undefined;
  return {
    add(timeMs: number, landmarks: Landmark[] | undefined) {
      start ??= timeMs;
      if (recording.frames.length >= 6000) return;
      recording.frames.push({
        t: Math.round(timeMs - start),
        lm: landmarks ? landmarks.map((p) => [round3(p.x), round3(p.y), round3(p.visibility ?? 0)]) : null,
      });
    },
    result: () => recording,
  };
}
