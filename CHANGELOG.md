# Changelog

## 1.0.0 - 2026-12-08

First version, rebuilt from scratch.

- Push-up programme with five phases, workout player, exercise library with an animated figure
- Camera, tap and tempo counting
- Core, full body, HIIT and mobility sessions
- GPS runs, walks and rides, interval timer, 9 week running start, GPX import and export
- Food diary with 427 foods from BLS 4.0, barcode scan with Open Food Facts, water and weight
- XP, levels, streaks with shields, daily quests, 76 badges, forecast, weekly report, share pictures
- Week plan with swaps, vacation and calendar export
- Offline capable PWA, dark and light theme, reduced motion
- Backup, CSV export, import including data of the old prototype
- Extras: lucky plate with bonus tasks, "Stahl-Bilanz" story, ghost mode, heated streak flame
- Reviewed in two passes by reading the code; fixes for resuming workouts and runs, backup merge,
  training load after typos and weaker tests, food editing, number inputs and back navigation
- Camera and barcode files are cached from the first visit, interval timers survive a restart,
  the camera counter recovers after an interruption

- Camera counter: more accurate "full" pose model, only the arm is required for counting (cut-off feet or an
  unseen hip no longer stop it), short dropouts are bridged for 1.5 s, the camera picture is shown whole, the setup
  screen shows which joints are seen and asks for the phone to be held sideways; the top angle adapts to the plank;
  `npm run simulate` runs synthetic push-ups through the counter

- Camera counter, second round: counts when the head and shoulders drop (works from the front and back, and when the
  arm is hidden at the bottom), accepts half depth (default elbow 115 degrees, loose/normal/strict in the settings),
  counts fast repetitions (quick confirmation, tolerant top), shows the detected view and lets you pick the front or
  back camera with a reason for each; the skeleton shows face, hands and feet, is smoothed, fades lost joints and has a
  depth bar. The simulation now covers front, back, half depth, 25 repetitions in 25 seconds and 12 frames per second.

Not yet done: tests on real devices and automated tests.
