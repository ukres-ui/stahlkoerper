/**
 * "Vom Meer zum Gipfel": every recorded kilometre moves one marker from the Danish border to the
 * Zugspitze. Pure display on top of the stored distances; nothing about counting changes.
 */

/** Rough road kilometres from the start. */
export const STOPS = [
  { id: 'flensburg', km: 0 },
  { id: 'handewitt', km: 7 },
  { id: 'tarp', km: 18 },
  { id: 'schleswig', km: 38 },
  { id: 'rendsburg', km: 68 },
  { id: 'kiel', km: 106 },
  { id: 'neumuenster', km: 140 },
  { id: 'hamburg', km: 208 },
  { id: 'lueneburg', km: 262 },
  { id: 'celle', km: 346 },
  { id: 'hannover', km: 388 },
  { id: 'goettingen', km: 511 },
  { id: 'kassel', km: 558 },
  { id: 'fulda', km: 662 },
  { id: 'wuerzburg', km: 768 },
  { id: 'nuernberg', km: 878 },
  { id: 'ingolstadt', km: 970 },
  { id: 'muenchen', km: 1050 },
  { id: 'garmisch', km: 1139 },
  { id: 'zugspitze', km: 1160 },
] as const;

export type Stop = (typeof STOPS)[number];
export type StopId = Stop['id'];

export const JOURNEY_KM: number = STOPS[STOPS.length - 1]!.km;

export const totalKm = (logs: readonly { distanceM?: number }[]) => logs.reduce((a, c) => a + (c.distanceM ?? 0), 0) / 1000;

export function journeyAt(km: number) {
  let index = 0;
  while (index + 1 < STOPS.length && STOPS[index + 1]!.km <= km) index++;
  const last = STOPS[index]!;
  const next: Stop | undefined = STOPS[index + 1];
  return {
    km,
    index,
    last,
    next,
    toNext: next ? next.km - km : 0,
    /** Share of the current leg, 0..1. */
    share: next ? Math.max(0, km - last.km) / (next.km - last.km) : 1,
  };
}

/** Places reached when the total grows from one value to another. */
export const stopsPassed = (fromKm: number, toKm: number): Stop[] => STOPS.filter((s) => s.km > fromKm && s.km <= toKm);
