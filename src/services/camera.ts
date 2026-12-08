export type Facing = 'user' | 'environment';

export type CameraError = 'denied' | 'missing' | 'busy' | 'unsupported' | 'failed';

export class CameraFailure extends Error {
  readonly reason: CameraError;
  constructor(reason: CameraError) {
    super(reason);
    this.reason = reason;
  }
}

export async function openCamera(facing: Facing, width = 640, height = 480): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraFailure('unsupported');
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: facing }, width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: 30 } },
    });
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'NotAllowedError' || name === 'SecurityError') throw new CameraFailure('denied');
    if (name === 'NotFoundError' || name === 'OverconstrainedError') throw new CameraFailure('missing');
    if (name === 'NotReadableError' || name === 'AbortError') throw new CameraFailure('busy');
    throw new CameraFailure('failed');
  }
}

export function closeCamera(stream: MediaStream | undefined) {
  stream?.getTracks().forEach((t) => t.stop());
}

export async function attach(video: HTMLVideoElement, stream: MediaStream): Promise<void> {
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  await video.play();
}

/** Toggles the torch where the device offers it (not on iPhone Safari). */
export async function setTorch(stream: MediaStream, on: boolean): Promise<boolean> {
  const track = stream.getVideoTracks()[0];
  const capabilities = track?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
  if (!track || !capabilities?.torch) return false;
  try {
    await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
    return true;
  } catch {
    return false;
  }
}

/** Calls `onFrame` for every new video frame. Returns a stop function. */
export function frameLoop(video: HTMLVideoElement, onFrame: (timeMs: number) => void): () => void {
  let running = true;
  let handle = 0;
  const useVideoCallback = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
  const tick = () => {
    if (!running) return;
    if (video.readyState >= 2) onFrame(performance.now());
    schedule();
  };
  const schedule = () => {
    handle = useVideoCallback ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
  };
  schedule();
  return () => {
    running = false;
    if (useVideoCallback) video.cancelVideoFrameCallback(handle);
    else cancelAnimationFrame(handle);
  };
}
