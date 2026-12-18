/**
 * Year map of "Meine Reise": the road travelled this year as one thin line with the stops reached.
 * Plain SVG, no map tiles, so it works offline. The recap (H8) only imports it and renders `<YearMap year={2026} compact />`.
 * The component reads its own data and draws nothing when the year has no journey progress.
 */
import { useMemo } from 'preact/hooks';
import { appData } from '../../data/store';
import { distanceM } from '../../domain/geo';
import { lineUpTo, yearLegs, type LatLonPair, type Milestone, type Trips, type YearLeg } from '../../domain/journey';
import type { CardioLog } from '../../domain/types';
import { jahreskarte as text } from '../../i18n/ausdauer.v2.de';
import { tripText } from '../../i18n/cardio.de';
import { num } from '../../i18n/format';
import { fitLines, pathOf } from './project';
import { TOWNS } from './towns';
import { tripStops } from './trip-stops';
import { trips } from './trip-store';

export interface YearMapProps {
  year: number;
  /** Smaller drawing for a recap slide or a card. */
  compact?: boolean;
}

type Drawn = YearLeg & { line: LatLonPair[] };

/** What the year holds: all legs, the kilometres on them, and the legs that can be drawn (those with a kept line). */
export function yearSummary(data: Trips | undefined, logs: readonly CardioLog[], year: number, now = Date.now()) {
  const legs = data ? yearLegs(data, logs, year, now) : [];
  const km = legs.reduce((a, l) => a + (l.upto - l.before), 0) / 1000;
  const drawn = legs.filter((l): l is Drawn => !!l.line && l.line.length > 1);
  return { legs, km, drawn };
}

/** Importance of a town: its place in the list, big places first. */
const RANK = new Map(TOWNS.map(([name], i) => [name, i]));

const WIDTH = 340;

interface Label {
  name: string;
  x: number;
  y: number;
  rank: number;
  quiet?: boolean;
}

/** Places labels on the right of their dot (on the left near the right edge), skipping any that would overlap one already placed. */
function place(labels: Label[], limit: number): (Label & { anchor: 'start' | 'end'; tx: number })[] {
  const taken: [number, number, number, number][] = [];
  const out: (Label & { anchor: 'start' | 'end'; tx: number })[] = [];
  for (const l of [...labels].sort((a, b) => a.rank - b.rank)) {
    if (out.length >= limit) break;
    const wide = l.name.length * 6 + 4;
    const left = l.x > WIDTH * 0.62;
    const x0 = left ? l.x - 8 - wide : l.x + 8;
    const box: [number, number, number, number] = [x0, x0 + wide, l.y - 8, l.y + 6];
    if (box[0] < 2 || box[1] > WIDTH - 2) continue;
    if (taken.some((t) => box[0] < t[1] && box[1] > t[0] && box[2] < t[3] && box[3] > t[2])) continue;
    taken.push(box);
    out.push({ ...l, anchor: left ? 'end' : 'start', tx: left ? l.x - 8 : l.x + 8 });
  }
  return out;
}

export function YearMap({ year, compact }: YearMapProps) {
  const data = trips.value;
  const logs = appData.value.cardio;
  const summary = useMemo(() => yearSummary(data, logs, year), [data, logs, year]);
  const { km, drawn } = summary;

  const art = useMemo(() => {
    if (!drawn.length) return undefined;
    const height = compact ? 230 : 330;
    const fit = fitLines(
      drawn.map((l) => l.line),
      WIDTH,
      height,
      compact ? 26 : 34,
    );
    const labels: Label[] = [];
    let farthest: { name: string; km: number } | undefined;
    const legs = drawn.map((leg) => {
      const stops: Milestone[] = tripStops({ line: leg.line, metres: leg.metres, from: leg.from, to: leg.to });
      const k1 = lineUpTo(leg.line, leg.before / leg.metres);
      const k2 = lineUpTo(leg.line, leg.upto / leg.metres);
      // The part of this year: from where he stood on 1 January to where he stands now.
      const thisYear = [k1.at(-1)!, ...leg.line.slice(k1.length - 1, k2.length - 1), k2.at(-1)!];
      const reached = stops.filter((s) => s.at <= leg.upto);
      const start = leg.line[0]!;
      const arrived = leg.upto >= leg.metres;
      for (const s of reached) {
        if (s.at <= leg.before || s.name === tripText.halfwayName) continue;
        const [x, y] = fit.at(s.lat, s.lon);
        labels.push({ name: s.name, x, y, rank: RANK.get(s.name) ?? 9999 });
        const away = distanceM({ lat: start[0], lon: start[1] }, s) / 1000;
        if (!farthest || away > farthest.km) farthest = { name: s.name, km: away };
      }
      if (arrived) {
        const goal = leg.line.at(-1)!;
        const away = distanceM({ lat: start[0], lon: start[1] }, { lat: goal[0], lon: goal[1] }) / 1000;
        if (!farthest || away > farthest.km) farthest = { name: leg.to.name, km: away };
      }
      const [sx, sy] = fit.at(...start);
      const [gx, gy] = fit.at(...leg.line.at(-1)!);
      const [ex, ey] = fit.at(...k2.at(-1)!);
      return {
        leg,
        full: pathOf(leg.line, fit),
        old: pathOf(k1, fit),
        now: pathOf(thisYear, fit),
        stops: stops.filter((s) => s.at <= leg.upto).map((s) => ({ key: s.name + s.at, at: s.at, xy: fit.at(s.lat, s.lon) })),
        start: [sx, sy] as const,
        goal: [gx, gy] as const,
        here: [ex, ey] as const,
        arrived,
      };
    });
    const startLabels: Label[] = compact && legs.length > 1 ? [] : legs.map((l) => ({ name: l.leg.from.name, x: l.start[0], y: l.start[1], rank: -1, quiet: true }));
    const placed = place([...startLabels, ...labels], compact ? 3 : 6);
    return { height, legs, placed, farthest };
  }, [drawn, compact]);

  if (!art) return null;
  const rounded = Math.round(km);
  return (
    <figure class={`ym${compact ? ' compact' : ''}`}>
      <svg class="ym-svg" viewBox={`0 0 ${WIDTH} ${art.height}`} role="img" aria-label={text.label(rounded, year, art.farthest?.name)}>
        {art.legs.map(({ leg, full, old, now, stops, start, goal, here, arrived }, i) => (
          <g key={`${leg.group}${leg.from.name}${leg.to.name}${i}`}>
            <path class="tl-ahead" d={full} />
            {leg.before > 0 && <path class="ym-old" d={old} />}
            <path class="tl-gone" d={now} />
            {stops.map((s) => (
              <circle key={s.key} class={`tl-stop passed${s.at <= leg.before ? ' old' : ''}`} cx={s.xy[0]} cy={s.xy[1]} r="3" />
            ))}
            <circle class="tl-start" cx={start[0]} cy={start[1]} r="4" />
            {arrived ? (
              <g class="tl-goal" transform={`translate(${goal[0]} ${goal[1]})`}>
                <path d="M0 0V-17M0 -17l12 4.500-12 4.500" />
              </g>
            ) : (
              <g class="tl-here" transform={`translate(${here[0]} ${here[1]})`}>
                <circle r="8.500" />
                <circle r="3.200" />
              </g>
            )}
          </g>
        ))}
        {art.placed.map((l) => (
          <text key={l.name + l.x} class={`tl-label${l.quiet ? ' quiet' : ''}`} x={l.tx} y={l.y + 4} text-anchor={l.anchor}>
            {l.name}
          </text>
        ))}
      </svg>
      <figcaption class="ym-cap">
        <p class="ym-km">
          <b class="num">{num(rounded)}</b>
          <span>{text.unit(year)}</span>
        </p>
        {art.farthest && <p class="voice ym-far">{text.farthest(art.farthest.name)}</p>}
      </figcaption>
    </figure>
  );
}
