# Camera push-up counter

Files: `services/pose.ts` (MediaPipe), `domain/pose-geometry.ts` (angles), `domain/rep-counter.ts` (state machine),
`ui/counter/CameraCounter.tsx` (screen).

MediaPipe Pose Landmarker (full model, more reliable for a person lying sideways than lite) runs in the browser. Model and WebAssembly files are served by the app itself.
Only the 33 joint points are used; images are never stored or sent.

## Measurements per frame

| Value | Meaning |
|---|---|
| elbow | angle shoulder, elbow, wrist. 180 = straight arm |
| body | angle shoulder, hip, ankle (knee if the ankle is hidden). 180 = straight. Unknown when hip or feet are not seen |
| hipOffset | distance of the hip from the shoulder-foot line in torso lengths, positive = sagging |
| trunk | angle of the body axis against the floor |
| headDrop | how far the nose hangs below the body line |

The side facing the camera is chosen automatically and only changes after one stable second. Elbow and body angle are
smoothed with a One-Euro filter.

## State machine

`idle` -> `ready` (plank held for 1.5 s) -> `up` -> `descending` -> `bottom` -> `ascending` -> `up`

## Thresholds (defaults)

| Rule | Value |
|---|---|
| arms straight (top) | elbow above 155 degrees |
| movement starts | elbow below 140 degrees |
| counts as an attempt | deepest point below 135 degrees |
| full depth | elbow at most 100 degrees |
| body line | at least 160 degrees |
| out of position | body axis steeper than 35 degrees |
| repetition time | 0.6 s to 8 s |
| confirmation | 2 frames |
| set ends | 6 s without a repetition, or 2 s out of position |
| out of sight | the arm (shoulder, elbow, wrist) unseen for 1.5 s |
| out of position | for 0.5 s before an attempt is dropped |
| same warning | at most every 4 s |

Depth and top angle can be changed in the settings or set by calibration (at least 3 repetitions):
`up = median(top) - 8` (145 to 165), `depth = median(bottom) + 10` (90 to 110).

An attempt that is not deep enough, not extended, too slow or with a broken body line is shown as invalid with a
reason. Only valid repetitions count for records. The user can correct the number after the set; the camera count is
kept next to it.

## Quality score (0 to 100)

Depth up to 35, extension up to 20, body line up to 30, even tempo up to 15.

## Setup check

Arm and torso seen, body length (nose to ankle) between 35 % and 95 % of the picture width with the feet inside the
picture, body roughly horizontal. Only the arm is needed for counting: when hip or feet are not seen, the body line
is not judged (no form warnings, no "hip too low") instead of stopping the count. The setup screen lists which joints
are currently seen. The camera picture is shown whole (no cropping) so it matches what the detection sees. Holding
the phone upright shows a narrow slice: landscape fits a lying body much better.

## Recording for diagnosis

The counter can record joint points (never images) and save them as JSON. `recordingDetector` in `services/pose.ts`
can replay such a file for development and future tests.

## Simulation

`npm run simulate` feeds synthetic push-ups (noisy joints, hidden knee or wrist, cut-off feet, upright phone, sagging
hips, shallow or fast repetitions, a standing person) through the same code path as the screen and prints the counts.
The scenarios are assumptions about the pose model, not recordings, so they find logic errors but do not measure
accuracy.

The top angle adapts: while the plank is held, the median elbow angle sets "arms straight" for this set (never above
the configured value, at least 138 degrees). The plank itself needs an elbow of at least `upAngle - 15`.

## Not verified

The thresholds follow the brief and geometry. **Accuracy has not been measured with real recordings yet.**
