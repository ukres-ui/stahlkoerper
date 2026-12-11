/** "Meine Reise": his own way from home to a place he picked, one on foot and one by bike. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { appData } from '../../data/store';
import { tripPercent, tripProgress, weeklyMetres, type Milestone, type Place, type Trip, type TripGroup, type Trips } from '../../domain/journey';
import { tripText as text } from '../../i18n/cardio.de';
import { num } from '../../i18n/format';
import { haptics } from '../../services/haptics';
import { Button } from '../components/base';
import { confirmDialog, Sheet, toast } from '../components/overlay';
import { Icon } from '../design/icons';
import { confetti } from '../fx/confetti';
import { ArrivalSign, LeavingSign } from './Signs';
import { findWay } from './trip-api';
import { far, tripStops } from './trip-stops';
import { GUESS_KM, saveTrips, trips } from './trip-store';
import { TripMap } from './TripMap';
import { TripSetup } from './TripSetup';

/** The road at dusk while he is on the way; on arrival the painting with the finish gate. */
const road = { backgroundImage: `linear-gradient(transparent 62%, rgb(8 12 22 / 0.72)), url(${import.meta.env.BASE_URL}art/story-road.webp)` };
const painting = (name: string) => ({ backgroundImage: `url(${import.meta.env.BASE_URL}art/scene/${name}.webp), linear-gradient(170deg, #23336b, #e0622a)` });
// The gradient stands in if a painting is missing.
const finish: Record<TripGroup, { backgroundImage: string }> = { foot: painting('weekgoal'), bike: painting('kind-bike') };

const useStops = (trip: Trip): Milestone[] => useMemo(() => tripStops(trip), [trip.startedAt, trip.metres, trip.line]);

interface StagesProps {
  trip: Trip;
  group: TripGroup;
  stops: Milestone[];
  covered: number;
  onClose: () => void;
  onEnd: () => void;
}

function Stages({ trip, group, stops, covered, onClose, onEnd }: StagesProps) {
  const [busy, setBusy] = useState(false);
  const rows = [{ name: trip.from.name, at: 0 }, ...stops, { name: trip.to.name, at: trip.metres }];
  const next = rows.findIndex((r) => r.at > covered);
  const reload = async () => {
    setBusy(true);
    const way = await findWay(trip.from, trip.to, group);
    setBusy(false);
    if (way.estimated) return toast(text.reloadFailed);
    await saveTrips({ ...trips.value!, [group]: { ...trip, ...way } });
  };
  return (
    <Sheet title={text.stagesTitle(trip.from.name, trip.to.name)} onClose={onClose}>
      <div class="trip-setup">
        <TripMap trip={trip} group={group} share={covered / trip.metres} stops={stops} height={340} free />
        {trip.estimated && (
          <>
            <p class="small muted">{text.estimated}</p>
            <Button block icon="repeat" disabled={busy} onClick={() => void reload()}>
              {text.reload}
            </Button>
          </>
        )}
        {/* The goal on top, as in the other journey. */}
        <ol class="tour">
          {rows
            .map((r, i) => (
              <li key={i} class={r.at <= covered ? 'reached' : i === next ? 'next' : ''}>
                <span class="tour-dot" aria-hidden="true">
                  {r.at <= covered && <Icon name="check" size={16} />}
                </span>
                <div>
                  <b>{r.name}</b>
                  <span class="tour-km num">{i === 0 ? text.start : i === rows.length - 1 ? `${text.goal}, ${far(r.at)}` : far(r.at)}</span>
                  {i === next && <p class="small muted">{text.nextStop(far(r.at - covered), r.name)}</p>}
                </div>
              </li>
            ))
            .reverse()}
        </ol>
        <Button variant="danger" block onClick={onEnd}>
          {text.endTrip}
        </Button>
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
      {/* The painting stays free; the word and the sign stand below it. */}
      <div class="trip-finish" style={finish[group]} />
      <div ref={box} class={`trip-arrival${moment}`}>
        <p class="trip-shout">{text.arrived}</p>
        <ArrivalSign name={trip.to.name} sub={trip.to.info} />
      </div>
      <div class="trip-body">
        <p>{text.arrivedStats(far(trip.metres), days, count)}</p>
        <Button variant="primary" big block icon="flag" onClick={onNext}>
          {text.next}
        </Button>
      </div>
    </>
  );
}

function Active({ trip, group, onSetup, onNext }: { trip: Trip; group: TripGroup; onSetup: () => void; onNext: () => void }) {
  const logs = appData.value.cardio;
  const at = tripProgress(logs, trip, group);
  const stops = useStops(trip);
  const [open, setOpen] = useState(false);

  if (at.arrivedAt !== undefined) return <Arrived trip={trip} group={group} arrivedAt={at.arrivedAt} count={at.count} onNext={onNext} />;

  const next = stops.find((s) => s.at > at.covered);
  const perWeek = weeklyMetres(logs, group, Date.now());

  const end = async () => {
    // The stage sheet closes first, so the question is not hidden behind it.
    setOpen(false);
    const ok = await confirmDialog({ title: text.endTitle(trip.to.name), text: text.endText, confirm: text.endTrip, cancel: text.keep, danger: true });
    if (ok) await saveTrips({ ...trips.value!, [group]: undefined });
  };

  return (
    <>
      <div class="trip-art" style={road}>
        <LeavingSign to={trip.to.name} left={far(at.left)} from={trip.from.name} />
      </div>
      <TripMap trip={trip} group={group} share={at.share} stops={stops} height={260} />
      <div class="trip-body">
        <p class="journey-next">
          {next ? text.nextStop(far(next.at - at.covered), next.name === text.halfwayName ? text.halfway : next.name) : text.nextStop(far(at.left), trip.to.name)}
        </p>
        <div class="trip-figures">
          <b class="num">{num(tripPercent(at.share), 1)} %</b>
          <span class="small num">{text.progress(far(at.covered), far(trip.metres))}</span>
        </div>
        <div class="trip-meter" aria-hidden="true">
          <i style={{ width: `${at.share * 100}%` }} />
        </div>
        <p class="small muted">
          {perWeek >= 500 ? text.etaOwn(perWeek / 1000, Math.ceil(at.left / perWeek)) : text.etaGuess(GUESS_KM[group], Math.ceil(at.left / 1000 / GUESS_KM[group]))}
        </p>
        {at.count === 0 && <p class="small muted">{text.counts[group]}</p>}
        <Button block icon="map" onClick={() => setOpen(true)}>
          {text.open}
        </Button>
        <Button block variant="quiet" onClick={onSetup}>
          {text.newGoal}
        </Button>
      </div>
      {open && <Stages trip={trip} group={group} stops={stops} covered={at.covered} onClose={() => setOpen(false)} onEnd={() => void end()} />}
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

export function MyTrip() {
  const data = trips.value;
  const [picked, setPicked] = useState<TripGroup>();
  const [setup, setSetup] = useState<{ arrivedIn?: Place }>();
  // Decided once, so the card does not jump over while something changes.
  const first = useRef<TripGroup>();
  if (!data) return null;
  first.current ??= firstGroup(data);
  const group = picked ?? first.current;
  const trip = data[group];
  const done = data.done.filter((d) => d.group === group);

  const next = async () => {
    if (!trip) return;
    const arrivedAt = tripProgress(appData.value.cardio, trip, group).arrivedAt ?? Date.now();
    const finished = { group, from: trip.from.name, to: trip.to.name, metres: trip.metres, startedAt: trip.startedAt, arrivedAt };
    setPicked(group);
    setSetup({ arrivedIn: trip.to });
    await saveTrips({ ...data, done: [...data.done, finished], [group]: undefined });
  };

  return (
    <section class="section">
      <div class="section-head">
        <h3>{text.title}</h3>
        <div class="trip-switch" role="group" aria-label={text.groupLabel}>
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
      </div>
      <div class="trip-card" key={group}>
        {trip ? (
          <Active trip={trip} group={group} onSetup={() => setSetup({})} onNext={() => void next()} />
        ) : (
          <>
            <div class="trip-art" style={road}>
              <LeavingSign to={text.emptyTitle} from={text.emptyFrom} />
            </div>
            <div class="trip-body">
              <p>{text.emptySub[group]}</p>
              <Button variant="primary" big block icon="map" onClick={() => setSetup({})}>
                {text.plan}
              </Button>
            </div>
          </>
        )}
        {done.length > 0 && (
          <div class="trip-done">
            <p class="small muted">{text.done}</p>
            <ul>
              {done.map((d) => (
                <li key={d.startedAt}>{d.to}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {setup && <TripSetup group={group} arrivedIn={setup.arrivedIn} onClose={() => setSetup(undefined)} onStarted={setPicked} />}
    </section>
  );
}
