/** Result of one counted set, however it was counted. */
export interface CountResult {
  reps: number;
  source: 'camera' | 'tempo' | 'tap';
  validReps?: number;
  invalidReps?: number;
  quality?: number;
  minElbowAngle?: number;
  bodyLineScore?: number;
  repTimes?: number[];
  /** What the camera saw before a manual correction. */
  cameraCount?: number;
  tempoMs?: number;
}
