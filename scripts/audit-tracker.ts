/**
 * Inventory of the tracker: for every exercise, how it is done in the app (own push-up counter, generic camera,
 * tapping, clock), from which side the phone should stand, and whether the exercise figure has a motion.
 * Run: npm run audit:tracker  (prints a table, changes nothing)
 */
import { EXERCISES } from '../src/domain/exercises';
import { TRACK_SPECS, practiceMode, trackSpec } from '../src/domain/exercise-track/specs';
import { noTrackerReason, trackSetup } from '../src/domain/exercise-track/setup';
import { exerciseName } from '../src/i18n/exercises.de';
import { MOTIONS } from '../src/ui/figure/poses';

const rows = EXERCISES.map((e) => {
  const mode = practiceMode(e.id);
  const spec = trackSpec(e.id);
  return {
    id: e.id,
    family: e.family,
    measure: e.measure,
    mode,
    view: mode === 'pushup' ? 'side' : (spec?.view ?? '-'),
    kind: spec?.kind ?? '-',
    motion: e.id in MOTIONS ? 'yes' : 'NO',
  };
});

const pad = (s: string, n: number) => s.padEnd(n);
console.log(pad('id', 26) + pad('family', 10) + pad('measure', 9) + pad('mode', 8) + pad('view', 6) + pad('kind', 6) + 'figure');
for (const r of rows) console.log(pad(r.id, 26) + pad(r.family, 10) + pad(r.measure, 9) + pad(r.mode, 8) + pad(r.view, 6) + pad(r.kind, 6) + r.motion);

const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
console.log(
  `\nexercises ${rows.length}: push-up counter ${count((r) => r.mode === 'pushup')}, generic camera ${count((r) => r.mode === 'camera')}, tap ${count((r) => r.mode === 'tap')}, clock ${count((r) => r.mode === 'timer')}`,
);
console.log(`specs ${Object.keys(TRACK_SPECS).length}, motions ${Object.keys(MOTIONS).length}`);
console.log('\nwithout camera:');
for (const r of rows.filter((x) => x.mode === 'tap' || x.mode === 'timer')) console.log(`  ${r.id} (${r.family}, ${r.measure}, ${r.mode}, figure ${r.motion})`);

if (process.argv.includes('--md')) {
  const modeText: Record<string, string> = { pushup: 'Kamera (Liegestütz-Zähler)', camera: 'Kamera', tap: 'Tippen', timer: 'Uhr' };
  const spotText = { floor: 'Handy auf den Boden', chest: 'Handy auf Brusthöhe' };
  const viewText = { side: 'von der Seite', front: 'von vorne' };
  const lines = ['| Übung | Art | So zählt die App | Handy | Grund ohne Kamera |', '|---|---|---|---|---|'];
  for (const r of rows) {
    const setup = trackSetup(r.id);
    const phone = r.mode === 'pushup' ? 'Handy seitlich auf den Boden' : setup ? `${spotText[setup.spot]}, ${viewText[setup.view]}` : '';
    lines.push(`| ${exerciseName(r.id)} | ${r.measure === 'reps' ? 'Wiederholungen' : 'Zeit'} | ${modeText[r.mode]} | ${phone} | ${noTrackerReason(r.id) ?? ''} |`);
  }
  console.log('\n' + lines.join('\n'));
}
