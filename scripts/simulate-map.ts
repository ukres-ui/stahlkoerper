/** Checks kilometre marks, pace colours and the heading of the route map. Run: npm run simulate:map */
import { Tracker, distanceM } from '../src/domain/geo';
import { bearingDeg, headingDeg, heatColor, kmMarks, pacePieces, type TimedPoint } from '../src/domain/route-map';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`);
};

/** Straight line to the north: one point every `stepM` metres, speed given per point index. */
function straight(count: number, stepM: number, speed: (i: number) => number): TimedPoint[] {
  const points: TimedPoint[] = [];
  let t = 0;
  for (let i = 0; i < count; i++) {
    if (i > 0) t += (stepM / speed(i)) * 1000;
    points.push({ lat: 47.9 + (i * stepM) / 111_195, lon: 11.2, t });
  }
  return points;
}

// 3.5 km north in 10 m steps.
const line = straight(351, 10, () => 3);
const marks = kmMarks(line);
check('three kilometre marks on 3.5 km', marks.length === 3, `${marks.length}`);
const second = marks[1]!;
const toSecond = distanceM(line[0]!, second);
check('mark 2 sits at 2000 m', Math.abs(toSecond - 2000) < 2, `${toSecond.toFixed(1)} m`);
check('marks are numbered 1, 2, 3', marks.map((m) => m.km).join() === '1,2,3');

// One long step across two kilometres gets both marks.
const jump = kmMarks([
  { lat: 47.9, lon: 11.2 },
  { lat: 47.9 + 2500 / 111_195, lon: 11.2 },
]);
check('a long step yields every mark', jump.length === 2);

// 60 km ride: marks are thinned out.
const ride = kmMarks(straight(601, 100, () => 7));
check('long routes get fewer marks', ride.length <= 14 && ride.every((m) => m.km % 5 === 0), ride.map((m) => m.km).join());
check('no marks below one kilometre', kmMarks(straight(50, 10, () => 3)).length === 0);

// First half slow (2 m/s), second half fast (4 m/s).
const mixed = straight(401, 10, (i) => (i <= 200 ? 2 : 4));
const pieces = pacePieces(mixed);
check('pieces cover the whole line', pieces[0]!.from === 0 && pieces[pieces.length - 1]!.to === mixed.length - 1);
check(
  'pieces join without holes',
  pieces.every((p, i) => i === 0 || p.from === pieces[i - 1]!.to),
);
check('at most 60 pieces', pieces.length <= 60, `${pieces.length}`);
check('slow start is cold', pieces[0]!.heat === 0, `${pieces[0]!.heat}`);
check('fast end is hot', pieces[pieces.length - 1]!.heat > 0.99, `${pieces[pieces.length - 1]!.heat}`);

// A pause in the middle must not look like a slow stretch.
const paused = straight(201, 10, () => 3).map((p, i) => (i >= 100 ? { ...p, t: p.t + 600_000, gap: i === 100 } : p));
const pausedPieces = pacePieces(paused);
check('a pause does not colour the line', pausedPieces.every((p) => p.heat === 0.5), pausedPieces.map((p) => p.heat.toFixed(2)).join(' ').slice(0, 60));
check('even pace gives one colour', pacePieces(line).every((p) => p.heat === 0.5));
check('too few points give no pieces', pacePieces(line.slice(0, 1)).length === 0);

check('bearing north', Math.abs(bearingDeg({ lat: 47, lon: 11 }, { lat: 48, lon: 11 })) < 0.01);
check('bearing east', Math.abs(bearingDeg({ lat: 47, lon: 11 }, { lat: 47, lon: 11.1 }) - 90) < 0.1);
check('bearing south-west lies between 180 and 270', (() => {
  const b = bearingDeg({ lat: 47, lon: 11 }, { lat: 46.9, lon: 10.9 });
  return b > 180 && b < 270;
})());
check('heading of a northbound run', Math.abs(headingDeg(line) ?? 99) < 0.01);
check('no heading while standing', headingDeg([line[0]!, { ...line[0]!, lat: line[0]!.lat + 0.00001 }]) === undefined);
check('colours run from blue to red', heatColor(0) === 'rgb(47,127,214)' && heatColor(1) === 'rgb(255,77,46)' && heatColor(0.5) === 'rgb(246,190,58)');

// A run at about 3.3 m/s with one reading per second. Some readings jump far away: they are thrown away and must not
// bend the points after them, otherwise the recorded distance grows with every jump.
function record(jumps: number[]) {
  const tracker = new Tracker('run');
  let truth = 0;
  let rejected = 0;
  const jumpAt = new Set(jumps);
  for (let i = 0; i < 400; i++) {
    const north = (i * 2.6) / 111_195;
    const east = (i * 2) / (111_195 * Math.cos((54.78 * Math.PI) / 180));
    const wobble = ((i * 7919) % 11) - 5; // a few metres of noise, the same every time
    const p = { lat: 54.78 + north + (wobble * 0.3) / 111_195, lon: 9.43 + east, acc: 8, t: 1_700_000_000_000 + i * 1000 };
    if (jumpAt.has(i)) p.lat += (300 + (i % 5) * 100) / 111_195;
    for (const e of tracker.add(p)) if (e.type === 'rejected' && e.reason === 'speed') rejected++;
    if (i > 0) truth += Math.hypot(2.6, 2);
  }
  return { distance: tracker.state.distanceM, truth, rejected };
}
const calm = record([]);
const spiky = record([60, 140, 230, 300]);
check('a calm run is measured within 2 percent', Math.abs(calm.distance - calm.truth) / calm.truth < 0.02, `${calm.distance.toFixed(0)} / ${calm.truth.toFixed(0)} m`);
check('a jumping reading costs exactly one rejection', spiky.rejected === 4, `${spiky.rejected}`);
check('jumps do not stretch the recorded distance', Math.abs(spiky.distance - calm.distance) < 15, `${spiky.distance.toFixed(0)} vs ${calm.distance.toFixed(0)} m`);

console.log(failed ? `\n${failed} check(s) failed` : '\nall map checks passed');
process.exit(failed ? 1 : 0);
