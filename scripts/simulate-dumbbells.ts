/** Checks which weights the entered dumbbells really make. Run: npm run simulate:dumbbells */
import { buildLoad, handleLoadings, oneArmLoads, twoArmLoads } from '../src/domain/dumbbells';
import type { AdjustableDumbbell, DumbbellInventory } from '../src/domain/types';

let failed = 0;
const check = (name: string, ok: boolean, detail: unknown = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail !== '' ? `  (${JSON.stringify(detail)})` : ''}`);
};
const same = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i]);

// The example from home: a pair of 2 kg and one handle of 1 kg with two plates each of 1 and 2 kg.
const heavy: AdjustableDumbbell = { handleKg: 1, handles: 1, plates: [{ kg: 1, count: 2 }, { kg: 2, count: 2 }] };
const home: DumbbellInventory = { fixed: [{ kg: 2, pair: true }], sets: [heavy] };

check('one hand: 1, 2, 3, 5 and 7 kg', same(oneArmLoads(home), [1, 2, 3, 5, 7]), oneArmLoads(home));
check('both hands: only the 2 kg pair', same(twoArmLoads(home), [2]), twoArmLoads(home));
const five = buildLoad(home, 5, 1);
check('5 kg is the handle plus one 2 kg plate on each side', five?.length === 1 && five[0]!.handleKg === 1 && five[0]!.perSide.length === 1 && five[0]!.perSide[0]!.kg === 2 && five[0]!.perSide[0]!.count === 1, five);
check('there is no second 5 kg dumbbell', buildLoad(home, 5, 2) === undefined);
check('the fixed pair is used before screwing plates', buildLoad(home, 2, 2)?.every((b) => b.handleKg === undefined) === true);

check('odd plates: three give one per side', same(oneArmLoads({ fixed: [], sets: [{ handleKg: 2, handles: 1, plates: [{ kg: 1, count: 3 }] }] }), [2, 4]));
check('a single plate cannot be used evenly', same(oneArmLoads({ fixed: [], sets: [{ handleKg: 1.5, handles: 1, plates: [{ kg: 5, count: 1 }] }] }), [1.5]));
check('quarter kilos stay exact', same(oneArmLoads({ fixed: [], sets: [{ handleKg: 0.5, handles: 1, plates: [{ kg: 1.25, count: 4 }] }] }), [0.5, 3, 5.5]));
check('the same weight is built with the fewest plates', handleLoadings({ handleKg: 1, handles: 1, plates: [{ kg: 1, count: 4 }, { kg: 2, count: 2 }] }).find((l) => l.kg === 5)?.perSide[0]?.kg === 2);

const twin: AdjustableDumbbell = { handleKg: 1, handles: 2, plates: [{ kg: 2, count: 2 }, { kg: 1, count: 4 }] };
check('two handles share the plates', same(twoArmLoads({ fixed: [], sets: [twin] }), [1, 3, 5]), twoArmLoads({ fixed: [], sets: [twin] }));
const pairFive = buildLoad({ fixed: [], sets: [twin] }, 5, 2);
check('both 5 kg dumbbells fit the stock', !!pairFive && [2, 1].every((kg) => pairFive.flatMap((b) => b.perSide).filter((p) => p.kg === kg).reduce((a, p) => a + p.count * 2, 0) <= twin.plates.find((p) => p.kg === kg)!.count), pairFive);

check('a fixed single and the handle make a pair at the same weight', twoArmLoads({ fixed: [{ kg: 3, pair: false }], sets: [heavy] }).includes(3));
check('two single fixed ones of the same weight make a pair', same(twoArmLoads({ fixed: [{ kg: 4, pair: false }, { kg: 4, pair: false }], sets: [] }), [4]));
check('nothing entered, nothing possible', !oneArmLoads(undefined).length && !oneArmLoads({ fixed: [], sets: [] }).length && !buildLoad(undefined, 2, 1));
check('a handle alone is a weight', same(oneArmLoads({ fixed: [], sets: [{ handleKg: 1, handles: 1, plates: [] }] }), [1]));

// A well stocked pair of handles (the most the app allows: six kinds of plates, twelve of each) used to need half a minute
// for the weights of one exercise, because every weight worked out all loadings again. The screens ask all the time.
const rich: DumbbellInventory = {
  fixed: [],
  sets: [{ handleKg: 1.5, handles: 2, plates: [0.5, 1.25, 2, 2.5, 5, 10].map((kg) => ({ kg, count: 12 })) }],
};
const started = Date.now();
const richOne = oneArmLoads(rich);
const richTwo = twoArmLoads(rich);
for (let i = 0; i < 20; i++) twoArmLoads(rich);
const spent = Date.now() - started;
check('a handle with many plates is worked out in seconds, not minutes', spent < 8000, `${spent} ms`);
check('and still gives the same weights for one and two hands', richOne.length > 50 && richTwo.length > 50 && richTwo.every((kg) => richOne.includes(kg)), `${richOne.length}/${richTwo.length}`);

console.log(failed ? `\n${failed} check(s) failed` : '\nall dumbbell checks passed');
if (failed) process.exit(1);
