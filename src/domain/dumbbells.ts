/**
 * Which weights the dumbbells at home can really make. Pure.
 * An adjustable handle is only ever loaded evenly: the same plates on both sides.
 */
import type { AdjustableDumbbell, DumbbellInventory, Plate } from './types';

/** Plates on EACH side of one handle. */
export interface Loading {
  kg: number;
  perSide: Plate[];
}

/** How to put together the dumbbells for one load. `handleKg` is missing for fixed ones. */
export interface Build {
  handleKg?: number;
  perSide: Plate[];
}

export const LIMITS = { plateKinds: 6, platesPerKind: 12, maxKg: 60 } as const;

export const emptyInventory = (): DumbbellInventory => ({ fixed: [], sets: [] });

const exact = (v: number) => Math.round(v * 100) / 100;
const platesOn = (l: Loading) => l.perSide.reduce((a, p) => a + p.count, 0);

/**
 * The same handle is asked again and again (every exercise, every redraw, every weight). Working out all loadings of a
 * well stocked handle takes a long time (six kinds of plates make over a hundred thousand), so the small results worked out
 * for a set (the weights, the twin loadings) are kept, by what the set contains. The long list of all loadings is not
 * kept: it is big, and while someone edits the plates every change would leave one behind. Everything kept is only read.
 */
const KEPT = new Map<string, unknown>();
function kept<T>(set: AdjustableDumbbell, what: string, make: () => T): T {
  const key = `${what}|${set.handleKg}|${set.handles}|${set.plates.map((p) => `${p.kg}x${p.count}`).join(',')}`;
  if (KEPT.has(key)) return KEPT.get(key) as T;
  const value = make();
  if (KEPT.size >= 12) KEPT.delete(KEPT.keys().next().value as string);
  KEPT.set(key, value);
  return value;
}

/** Plate weights of a set with how many of each fit on one side. */
function perSideStock(set: AdjustableDumbbell): Plate[] {
  const byKg = new Map<number, number>();
  for (const p of set.plates) if (p.kg > 0 && p.count > 0) byKg.set(exact(p.kg), (byKg.get(exact(p.kg)) ?? 0) + p.count);
  return [...byKg]
    .sort((a, b) => b[0] - a[0])
    .slice(0, LIMITS.plateKinds)
    .map(([kg, count]) => ({ kg, count: Math.floor(Math.min(count, LIMITS.platesPerKind) / 2) }))
    .filter((p) => p.count > 0);
}

/** Every even way to load one handle. */
function allLoadings(set: AdjustableDumbbell): Loading[] {
  let out: Loading[] = [{ kg: exact(set.handleKg), perSide: [] }];
  for (const plate of perSideStock(set)) {
    out = out.flatMap((l) =>
      Array.from({ length: plate.count + 1 }, (_, n) =>
        n ? { kg: exact(l.kg + 2 * n * plate.kg), perSide: [...l.perSide, { kg: plate.kg, count: n }] } : l,
      ),
    );
  }
  return out.filter((l) => l.kg > 0 && l.kg <= LIMITS.maxKg);
}

/** Each possible weight of one handle, with the fewest plates, lightest first. */
export function handleLoadings(set: AdjustableDumbbell): Loading[] {
  return [
    ...kept(set, 'handle', () => {
      const best = new Map<number, Loading>();
      for (const l of allLoadings(set)) {
        const old = best.get(l.kg);
        if (!old || platesOn(l) < platesOn(old)) best.set(l.kg, l);
      }
      return [...best.values()].sort((a, b) => a.kg - b.kg);
    }),
  ];
}

/** Two handles of one set at the same weight, sharing the plates. */
function twins(set: AdjustableDumbbell): Map<number, [Loading, Loading]> {
  return kept(set, 'twins', () => findTwins(set));
}

function findTwins(set: AdjustableDumbbell): Map<number, [Loading, Loading]> {
  const stock = new Map(perSideStock(set).map((p) => [p.kg, p.count]));
  const byKg = new Map<number, Loading[]>();
  for (const l of allLoadings(set)) byKg.set(l.kg, [...(byKg.get(l.kg) ?? []), l]);
  const out = new Map<number, [Loading, Loading]>();
  const fits = (a: Loading, b: Loading) =>
    [...stock].every(([kg, count]) => (a.perSide.find((p) => p.kg === kg)?.count ?? 0) + (b.perSide.find((p) => p.kg === kg)?.count ?? 0) <= count);
  for (const [kg, list] of byKg) {
    const sorted = [...list].sort((a, b) => platesOn(a) - platesOn(b));
    for (const a of sorted) {
      const b = sorted.find((x) => fits(a, x));
      if (b) {
        out.set(kg, [a, b]);
        break;
      }
    }
  }
  return out;
}

const ascending = (values: Iterable<number>) => [...new Set(values)].sort((a, b) => a - b);

/** Weights one hand can hold. */
export function oneArmLoads(inv: DumbbellInventory | undefined): number[] {
  if (!inv) return [];
  const fixed = inv.fixed.filter((f) => f.kg > 0 && f.kg <= LIMITS.maxKg).map((f) => exact(f.kg));
  return ascending([...fixed, ...inv.sets.flatMap((s) => handleLoadings(s).map((l) => l.kg))]);
}

/** The dumbbells to use for `count` hands at once, or undefined when that is not possible. */
export function buildLoad(inv: DumbbellInventory | undefined, kg: number, count: 1 | 2): Build[] | undefined {
  if (!inv) return undefined;
  const want = exact(kg);
  const found: Build[] = [];
  // Fixed ones first: nothing to screw on.
  for (const f of inv.fixed) {
    if (exact(f.kg) !== want) continue;
    for (let i = 0; i < (f.pair ? 2 : 1) && found.length < count; i++) found.push({ perSide: [] });
  }
  for (const set of inv.sets) {
    if (found.length >= count) break;
    const handleKg = exact(set.handleKg);
    const two = set.handles === 2 && count - found.length === 2 ? twins(set).get(want) : undefined;
    if (two) {
      found.push(...two.map((l) => ({ handleKg, perSide: l.perSide })));
      continue;
    }
    const one = handleLoadings(set).find((l) => l.kg === want);
    if (one) found.push({ handleKg, perSide: one.perSide });
  }
  return found.length >= count ? found.slice(0, count) : undefined;
}

/** Weights both hands can hold at the same time (one each). */
export function twoArmLoads(inv: DumbbellInventory | undefined): number[] {
  return oneArmLoads(inv).filter((kg) => !!buildLoad(inv, kg, 2));
}
