# Changelog

## Unreleased

- 2.0.2: new page "Versionen" in the settings (what came with which version and when, newest first, installed one marked) and the news sheet now opens after every update, also after a fix release, with a link to the overview. The texts live in `src/i18n/versionen.de.ts`: add an entry at the top with every release.
- 2.0.1: fix release, nothing new. Tab bar: the mark under the active tab now sits exactly on the tab on wide screens, the icon no longer jumps at the end of its hop, press feedback. Data: "replace all" on import no longer brings old 1.x data back, "delete all data" no longer hangs with another tab open, update check no longer doubles its timers, saving errors are reported instead of silent. Camera: camera light stays on after fast switching fixed, wake lock leak, one bad frame no longer stops the counter, buttons stay usable after a save error, short UPC-E barcodes accepted. Rules: dumbbell weights no longer freeze the app with many plates, GPS jumps no longer inflate the distance, a look is paid once across two devices, accents in food search, journey percent rounding. Arena: bot picked twice, nickname check, small screens. Layout fixes at 320 to 375 px width, plural forms, rules page knows the new quests and forging.
- 2.0.0: new look "Tinte" (black and white with one colour per area), new logo and opening animation, new Today screen (rings in their own colours), new quests (main quest, choice of 25 types, difficulty, weekly series), muscle map from cold blue to hot red, new forge and shop (goal, recipes, collection), tracker with phone set-up for 69 exercises, daily sayings with sources, "Nach Updates suchen" in the settings, update check by itself, and a copy of the old data into a new database (the old one stays untouched).
- 1.4.0: personal journey from your town to a destination (running and cycling), dumbbell inventory with buildable weights, adaptive training with easy/fine/hard feedback, sixpack levels, 22 new exercises, weak spots on the muscle map, small animations and press feedback on iOS.
- 1.3.1: dragon removed, chests moved to the forge, weekly challenge starts its activity, painted icons only at large sizes, new home tab icon and weekly goal picture.
- 1.3.0: push-up alarm clock, ember dragon with loot chests, 3D muscle map, new home and endurance screens, painted icons and 3D exercise pictures everywhere, smarter defaults and fewer repeated questions.
- Hotfix 1.2.1: painted rank crests, small enemies and day pictures, nearby map, no repeated camera prompt in the installed iPhone app, "already saved" instead of saving twice, visible 3D button, shortcuts to quests.
- Update 2: duel arena with bots, bosses, ranks and league, expanded Stahl-Bilanz with a shareable card, new coin and backgrounds, consistency fixes, fairer repetition quality score.
- Update 1 of the night work: account creation hardened with readable errors, own-voice recording as WAV, music keeps playing, better barcode amounts (ml, water, own products), map with streets and forests, daily goals follow age, weight and progress, new Funken display and forge shop, exercises can be started directly with camera coaching.
- Exercise figure rebuilt: a real human body (MakeHuman base mesh, CC0) animated by a skeleton instead of primitive shapes; shorts and shoes, soft muscle glow per region, the figure fills the stage, floor disc no longer clipped. New asset public/figure/body.bin (430 KB, cached for offline use), built by scripts/build-body.mjs.
- Account: the error message now names the cause, and the server address built into the app always wins over one saved on the phone.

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

- Voice and music: voice announcements are off by default ("Nur Töne"), so music from other apps keeps playing; the
  modes "Wichtiges" and "Alles" speak announcements or every count. The best German voice is picked by itself (premium and
  Siri voices first, no novelty voices), voice and speed can be chosen, numbers are spoken as words. The audio session
  is "ambient" for tones and "transient" while speaking, the audio engine is released after idle so other apps get the
  audio focus back. A chip in the workout and the counter switches the mode with one tap.
- Account with name and code: the code is turned into an address and a key on the phone (PBKDF2, 310 000 rounds), the
  data is compressed and encrypted (AES-GCM) before it is sent, the server only stores one blob per account
  (`server/`, a Cloudflare Worker with KV). Login on a new device pulls everything, changes are saved automatically a few
  seconds after they happen, and when the app is opened again; two devices are merged row by row, the newer row wins.
  `npm run simulate:sync` checks keys, encryption and the merge against a fake server.
- Workout summary: shows how many repetitions of the plan were done, how many counted cleanly, what the rating changes
  for the next session of this kind (same rules as the planner), and what the training adds to the food budget.

- Counter: "+1" and "-1" buttons while counting save a rep the camera missed (such reps are marked as self counted and do not feed the quality score), and a hint appears when nothing is counted for a while.
- Recovery key for the account: a random key (24 characters) restores name and code if you forget them. It is created together with a new account, shown once, and can be replaced in the settings. The server keeps it as an encrypted note, a new key deletes the old one.
- Funken and the Schmiede: XP turn into Funken (about one per 8 XP), multiplied by the flame level of the streak (Glut, Flamme, Feuer, Lohe, Weißglut, Esse: x1 up to x2) and with one-time bonuses at streak milestones. They buy streak shields (three at most) and looks: app colours, flame colours, confetti styles, titles and sound packs. The balance is computed from the history like XP, only purchases are stored and merged between phones.
- Weekly streak (weeks in a row with enough training days), "+N Funken" after a workout, a celebration at streak milestones, small movements (streak chip hops, bolt flashes, bought cards are stamped, tab icon hops, a hidden spark shower in the Schmiede).
