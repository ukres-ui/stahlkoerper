/** Parked features (src/features.ts): routes lead away while off and come back when on, and no data code reads the switches. */
import { readFileSync } from 'node:fs';
import { FEATURES, FEATURE_ROUTES, routeParked, type FeatureId } from '../src/features';

let failed = 0;
function check(ok: boolean, message: string) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`);
}

const ids = Object.keys(FEATURES) as FeatureId[];
const allOn = Object.fromEntries(ids.map((id) => [id, true])) as Record<FeatureId, boolean>;
const allOff = Object.fromEntries(ids.map((id) => [id, false])) as Record<FeatureId, boolean>;

for (const path of Object.keys(FEATURE_ROUTES)) {
  check(routeParked(path, allOff), `route "${path}" is parked while its switch is off`);
  check(!routeParked(path, allOn), `route "${path}" opens again when its switch is on`);
}
for (const path of ['heute', 'training', 'arena', 'du', 'ausdauer', 'essen', 'fortschritt', 'muskeln', 'schmiede']) {
  check(!routeParked(path, allOff), `route "${path}" is never parked`);
}

// The data layer must not know about the switches: parking only hides screens, it never removes or skips data.
for (const file of ['src/data/db.ts', 'src/data/repo.ts', 'src/data/backup.ts', 'src/data/store.ts', 'src/domain/backup.ts', 'src/domain/derived.ts']) {
  check(!/features/.test(readFileSync(file, 'utf8')), `${file} does not read the feature switches`);
}

if (failed) {
  console.error(`${failed} check(s) failed`);
  process.exit(1);
}
console.log('features: all good');
