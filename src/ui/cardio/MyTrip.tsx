/**
 * "Meine Reise": his own way from home to a place he picked, one on foot and one by bike.
 * A page of its own: a painting for the stage he is on, one big number of kilometres left, the way as a thin line,
 * and the stages as a calm timeline. `TripEntry` is the one line on the overview that leads here.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { back, href } from '../../app/router';
import { appData } from '../../data/store';
import { simplify } from '../../domain/geo';
import { tripPercent, tripProgress, weeklyMetres, type DoneTrip, type Milestone, type Place, type Trip, type TripGroup, type Trips } from '../../domain/journey';
import { ausdauerV2 as ad, reiseV2 as v2 } from '../../i18n/ausdauer.v2.de';
import { tripText as text } from '../../i18n/cardio.de';
import { common } from '../../i18n/de';
import { fixed, num } from '../../i18n/format';
import { haptics } from '../../services/haptics';
import { AreaHead } from '../components/Area';
import { Button, IconButton } from '../components/base';
import { confirmDialog, Sheet, toast } from '../components/overlay';
import { Row } from '../components/Row';
import { Icon } from '../design/icons';
import { confetti } from '../fx/confetti';
import { ArrivalSign } from './Signs';
import { findWay } from './trip-api';
import { far, tripStops } from './trip-stops';
import { GUESS_KM, saveTrips, trips } from './trip-store';
import { TripLine, TripMap } from './TripMap';
import { TripSetup } from './TripSetup';
import { YearMap, yearSummary } from './YearMap';

/** The five stage paintings, one after the other and then again; a stage always gets the same one. */
const CHAPTERS = ['wald', 'berge', 'kueste', 'stadt', 'felder'] as const;
const art = (name: string) => `${import.meta.env.BASE_URL}art/scene/${name}.webp`;
export const chapterArt = (stage: number) => art(`reise-${CHAPTERS[(Math.max(1, stage) - 1) % CHAPTERS.length]}`);
const finishArt: Record<TripGroup, string> = { foot: art('reise-stadt'), bike: art('reise-kueste') };

const useStops = (trip: Trip): Milestone[] => useMemo(() => tripStops(trip), [trip.startedAt, trip.metres, trip.line]);

/** The kilometres left as the figure of the page: whole above 100 km, one decimal below. */
const bigFar = (metres: number) => (metres >= 100_000 ? num(Math.round(metres / 1000)) : fixed(Math.max(0, metres) / 1000, 1));

/** Where he is: the stage (0 before the first stop), the stops behind him and the places of the stage. */
function stageOf(trip: Trip, stops: readonly Milestone[], covered: number) {
  const behind = stops.filter((s) => s.at <= covered).length;
  return {
    number: behind + 1,
    total: stops.length + 1,
    from: behind === 0 ? trip.from.name : stops[behind - 1]!.name,
    to: behind < stops.length ? stops[behind]!.name : trip.to.name,
  };
}

/** A copy of the way with few points, kept with a finished trip so the year map can draw it. */
const coarse = (trip: Trip) => simplify(trip.line.map(([lat, lon]) => ({ lat, lon })), Math.max(500, trip.metres / 250));

function MapSheet({ trip, stops, covered, onClose }: { trip: Trip; stops: Milestone[]; covered: number; onClose: () => void }) {
  return (
    <Sheet title={text.stagesTitle(trip.from.name, trip.to.name)} onClose={onClose}>
      <div class="trip-setup">
        <TripMap trip={trip} share={covered / trip.metres} stops={stops} height={380} free />
        <p class="trip-credit">{text.credit}</p>
      </div>
    </Sheet>
  );
}

function Arrived({ trip, group, arrivedAt, count, onNext }: { trip: Trip; group: TripGroup; arrivedAt: number; count: number; onNext: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [moment, setMoment] = useState(trip.celebrated ? '' : ' waiting');
  // Celebrated once, and only when he actually sees it.
  useEffect(() => {
    if (trip.celebrated || !box.current) return;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        seen.disconnect();
        setMoment(' drop');
        confetti({ count: 150 });
        haptics.record();
        void saveTrips({ ...trips.value!, [group]: { ...trip, celebrated: true } });
      },
      { threshold: 0.9 },
    );
    seen.observe(box.current);
    return () => seen.disconnect();
  }, [trip.startedAt]);

  const days = Math.max(1, Math.ceil((arrivedAt - trip.startedAt) / 86_400_000));
  return (
    <>
      {/* The painting stays free; the word and the name stand below it. */}
      <div class="tp-art" style={{ backgroundImage: `url(${finishArt[group]})` }} role="img" aria-label={trip.to.name} />
      <div ref={box} class={`tp-arrival${moment}`}>
        <p class="voice tp-kicker">{v2.arrivedKicker}</p>
        <h2 class="tp-shout">{text.arrived}</h2>
        <ArrivalSign name={trip.to.name} sub={trip.to.info} />
        <p class="muted">{text.arrivedStats(far(trip.metres), days, count)}</p>
      </div>
      <Button variant="primary" big block icon="flag" onClick={onNext}>
        {text.next}
      </Button>
    </>
  );
}

interface TimelineRow {
  name: string;
  at: number;
  kind: 'start' | 'stop' | 'goal';
}

/** The stages as a timeline, start on top. A long way shows the stretch around him and folds the rest. */
function Timeline({ trip, stops, covered }: { trip: Trip; stops: Milestone[]; covered: number }) {
  const [all, setAll] = useState(false);
  const rows: TimelineRow[] = [
    { name: trip.from.name, at: 0, kind: 'start' },
    ...stops.map((s) => ({ name: s.name, at: s.at, kind: 'stop' as const })),
    { name: trip.to.name, at: trip.metres, kind: 'goal' },
  ];
  const next = Math.max(1, rows.findIndex((r, i) => i > 0 && r.at > covered));
  const folded = rows.length > 10 && !all;
  const from = folded ? Math.max(1, next - 2) : 1;
  const to = folded ? Math.min(rows.length - 2, next + 4) : rows.length - 2;
  const before = from - 1;
  const after = rows.length - 2 - to;
  const shown = [0, ...Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i), rows.length - 1];

  const item = (index: number) => {
    const r = rows[index]!;
    const state = r.at <= covered ? 'reached' : index === next ? 'next' : 'far';
    const label = r.kind === 'start' ? v2.start : state === 'next' ? v2.inKm(far(r.at - covered)) : far(r.at);
    return (
      <li key={`${r.name}${r.at}`} class={`${state}${r.kind === 'goal' ? ' goal' : ''}`}>
        <span class="tp-dot" aria-hidden="true">
          {state === 'reached' && <Icon name="check" size={12} />}
        </span>
        <span class="tp-stop-name">
          {r.name}
          {r.kind === 'goal' && <small>{v2.goal}</small>}
        </span>
        <span class="tp-stop-km num">{label}</span>
      </li>
    );
  };
  const gap = (n: number, label: string, key: string) => (
    <li key={key} class="gap">
      <span class="tp-dot" aria-hidden="true" />
      <button type="button" class="tp-more voice" onClick={() => setAll(true)}>
        {label}
      </button>
      <span class="sr-only">{num(n)}</span>
    </li>
  );

  return (
    <section class="tp-section">
      <AreaHead tone="ausdauer">{v2.stops}</AreaHead>
      <ol class="tp-stops">
        {item(shown[0]!)}
        {folded && before > 0 && gap(before, v2.earlier(before), 'earlier')}
        {shown.slice(1, -1).map(item)}
        {folded && after > 0 && gap(after, v2.later(after), 'later')}
        {item(shown.at(-1)!)}
      </ol>
      {all && rows.length > 10 && (
        <Button small variant="quiet" onClick={() => setAll(false)}>
          {v2.fewer}
        </Button>
      )}
    </section>
  );
}

interface ActiveProps {
  trip: Trip;
  group: TripGroup;
  onSetup: () => void;
  onNext: () => void;
}

function Active({ trip, group, onSetup, onNext }: ActiveProps) {
  const logs = appData.value.cardio;
  const at = tripProgress(logs, trip, group);
  const stops = useStops(trip);
  const [sheet, setSheet] = useState<'map' | 'year'>();
  const [busy, setBusy] = useState(false);
  const year = new Date().getFullYear();
  const summary = useMemo(() => yearSummary(trips.value, logs, year), [trips.value, logs, year]);

  if (at.arrivedAt !== undefined) return <Arrived trip={trip} group={group} arrivedAt={at.arrivedAt} count={at.count} onNext={onNext} />;

  const next = stops.find((s) => s.at > at.covered);
  const stage = stageOf(trip, stops, at.covered);
  const perWeek = weeklyMetres(logs, group, Date.now());
  const toNext = next ? next.at - at.covered : at.left;
  const halfway = next?.name === text.halfwayName;

  const end = async () => {
    const ok = await confirmDialog({ title: text.endTitle(trip.to.name), text: text.endText, confirm: text.endTrip, cancel: text.keep, danger: true });
    if (ok) await saveTrips({ ...trips.value!, [group]: undefined });
  };
  const reload = async () => {
    setBusy(true);
    const way = await findWay(trip.from, trip.to, group);
    setBusy(false);
    if (way.estimated) return toast(text.reloadFailed);
    await saveTrips({ ...trips.value!, [group]: { ...trip, ...way } });
  };

  return (
    <>
      <div class="tp-art" style={{ backgroundImage: `url(${chapterArt(stage.number)})` }} role="img" aria-label={v2.stageName(stage.from, stage.to)} />
      <section class="tp-leg">
        <p class="voice tp-kicker">{v2.stage(stage.number, stage.total)}</p>
        <h2>{v2.stageName(stage.from, stage.to)}</h2>
      </section>

      <section class="tp-figure">
        <p class="tp-big">
          <b class="num">{bigFar(at.left)}</b>
        </p>
        <p class="tp-unit">{v2.leftTo(trip.to.name)}</p>
        <div class="tp-meter" role="progressbar" aria-label={text.tripTitle(trip.to.name)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(at.share * 100)}>
          <i style={{ width: `${at.share * 100}%` }} />
        </div>
        <p class="tp-sub num">
          <span>{v2.of(far(at.covered), far(trip.metres))}</span>
          <span>{num(tripPercent(at.share), 1)} %</span>
        </p>
      </section>

      <section class="tp-lines">
        <p class="voice tp-next">{halfway ? text.nextStop(far(toNext), text.halfway) : next ? v2.nextPlace(next.name, far(toNext)) : v2.nextGoal(trip.to.name, far(toNext))}</p>
        <p class="small muted">
          {perWeek >= 500 ? text.etaOwn(perWeek / 1000, Math.ceil(at.left / perWeek)) : text.etaGuess(GUESS_KM[group], Math.ceil(at.left / 1000 / GUESS_KM[group]))}
        </p>
        {at.count === 0 && <p class="small muted">{text.counts[group]}</p>}
      </section>

      <section class="tp-map">
        <TripLine trip={trip} share={at.share} stops={stops} height={230} />
        {trip.estimated && (
          <div class="tp-estimated">
            <p class="small muted">{text.estimated}</p>
            <Button small variant="quiet" icon="repeat" disabled={busy} onClick={() => void reload()}>
              {text.reload}
            </Button>
          </div>
        )}
      </section>

      <Timeline trip={trip} stops={stops} covered={at.covered} />

      <div class="list panel">
        <Row icon="map" tone="ausdauer" title={v2.mapRow} sub={v2.mapRowSub} onClick={() => setSheet('map')} />
        {summary.drawn.length > 0 && <Row icon="route" tone="ausdauer" title={v2.yearRow(year)} sub={v2.yearRowSub(Math.round(summary.km))} onClick={() => setSheet('year')} />}
        <Row icon="flag" tone="ausdauer" title={v2.newRow} sub={v2.newRowSub} onClick={onSetup} />
        <Row icon="close" tone="neutral" title={v2.endRow} sub={v2.endRowSub} onClick={() => void end()} />
      </div>

      {sheet === 'map' && <MapSheet trip={trip} stops={stops} covered={at.covered} onClose={() => setSheet(undefined)} />}
      {sheet === 'year' && (
        <Sheet title={v2.yearSheet(year)} onClose={() => setSheet(undefined)}>
          <YearMap year={year} />
        </Sheet>
      )}
    </>
  );
}

/** An arrival not celebrated yet comes first, then the trip he has; walking if both or none. */
function firstGroup(data: Trips): TripGroup {
  const arrived = (['foot', 'bike'] as const).find((g) => {
    const trip = data[g];
    return trip && !trip.celebrated && tripProgress(appData.value.cardio, trip, g).arrivedAt !== undefined;
  });
  return arrived ?? (!data.foot && data.bike ? 'bike' : 'foot');
}

/** Nothing planned for this kind yet. */
function Empty({ group, year, onPlan, onYear }: { group: TripGroup; year: number; onPlan: () => void; onYear?: () => void }) {
  return (
    <>
      <div class="tp-art" style={{ backgroundImage: `url(${art('reise-berge')})` }} aria-hidden="true" />
      <section class="tp-leg">
        <p class="voice tp-kicker">{v2.emptyKicker}</p>
        <h2>{v2.empty}</h2>
        <p class="muted">{text.emptySub[group]}</p>
      </section>
      <Button variant="primary" big block icon="map" onClick={onPlan}>
        {text.plan}
      </Button>
      {onYear && (
        <div class="list panel">
          <Row icon="route" tone="ausdauer" title={v2.yearRow(year)} onClick={onYear} />
        </div>
      )}
    </>
  );
}

export function MyTrip() {
  const data = trips.value;
  const [picked, setPicked] = useState<TripGroup>();
  const [setup, setSetup] = useState<{ arrivedIn?: Place }>();
  const [yearOpen, setYearOpen] = useState(false);
  // Decided once, so the page does not jump over while something changes.
  const first = useRef<TripGroup>();
  const year = new Date().getFullYear();
  const logs = appData.value.cardio;
  const summary = useMemo(() => yearSummary(data, logs, year), [data, logs, year]);

  const group = picked ?? (data ? (first.current ??= firstGroup(data)) : 'foot');
  const trip = data?.[group];
  const done = data?.done.filter((d) => d.group === group) ?? [];

  const next = async () => {
    if (!data || !trip) return;
    const arrivedAt = tripProgress(logs, trip, group).arrivedAt ?? Date.now();
    const finished: DoneTrip = { group, from: trip.from.name, to: trip.to.name, metres: trip.metres, startedAt: trip.startedAt, arrivedAt, line: coarse(trip) };
    setPicked(group);
    setSetup({ arrivedIn: trip.to });
    await saveTrips({ ...data, done: [...data.done, finished], [group]: undefined });
  };

  return (
    <main class="page tp enter">
      <header class="page-head">
        <IconButton icon="left" label={common.back} onClick={() => back('ausdauer')} />
        <h1>{v2.title}</h1>
      </header>
      <div class="tp-switch" role="group" aria-label={text.groupLabel}>
        {(['foot', 'bike'] as const).map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={g === group}
            onClick={() => {
              haptics.tap();
              setPicked(g);
            }}
          >
            {text.group[g]}
          </button>
        ))}
      </div>

      {data && (
        <div class="tp-body" key={group}>
          {trip ? (
            <Active trip={trip} group={group} onSetup={() => setSetup({})} onNext={() => void next()} />
          ) : (
            <Empty group={group} year={year} onPlan={() => setSetup({})} onYear={summary.drawn.length ? () => setYearOpen(true) : undefined} />
          )}
          {done.length > 0 && (
            <section class="tp-done">
              <p class="small muted">{v2.doneTitle}</p>
              <ul>
                {done.map((d) => (
                  <li key={d.startedAt}>{d.to}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {setup && <TripSetup group={group} arrivedIn={setup.arrivedIn} onClose={() => setSetup(undefined)} onStarted={setPicked} />}
      {yearOpen && (
        <Sheet title={v2.yearSheet(year)} onClose={() => setYearOpen(false)}>
          <YearMap year={year} />
        </Sheet>
      )}
    </main>
  );
}

/** The one line on the overview: the way that is left and a hairline of progress, or an invitation to plan a trip. */
export function TripEntry() {
  const data = trips.value;
  const logs = appData.value.cardio;
  const found = (['foot', 'bike'] as TripGroup[]).flatMap((group) => {
    const trip = data?.[group];
    return trip ? [{ group, trip, at: tripProgress(logs, trip, group) }] : [];
  });
  // A trip still on the way first, an arrival the second choice.
  const pick = found.find((f) => f.at.arrivedAt === undefined) ?? found[0];
  const stops = useMemo(() => (pick ? tripStops(pick.trip) : []), [pick?.trip]);
  if (!data) return null;

  const arrived = pick?.at.arrivedAt !== undefined;
  const stage = pick ? stageOf(pick.trip, stops, pick.at.covered).number : 1;
  return (
    <a class="ad-trip" href={href('ausdauer', { reise: 1 })}>
      {pick ? (
        <span class="ad-trip-thumb" style={{ backgroundImage: `url(${arrived ? finishArt[pick.group] : chapterArt(stage)})` }} aria-hidden="true" />
      ) : (
        <span class="ad-trip-thumb empty" aria-hidden="true">
          <Icon name="route" size={24} />
        </span>
      )}
      <span class="ad-trip-main">
        <span class="ad-trip-label voice">{ad.tripRow.label}</span>
        <span class="ad-trip-text">
          {pick ? (arrived ? ad.tripRow.arrived(pick.trip.to.name) : ad.tripRow.to(pick.trip.to.name, far(pick.at.left))) : ad.tripRow.none}
        </span>
        {pick ? (
          <span class="ad-line" role="progressbar" aria-label={ad.tripRow.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pick.at.share * 100)}>
            <i style={{ width: `${pick.at.share * 100}%` }} />
          </span>
        ) : (
          <span class="small muted">{ad.tripRow.noneSub}</span>
        )}
      </span>
      <Icon name="right" size={20} class="muted" />
    </a>
  );
}
