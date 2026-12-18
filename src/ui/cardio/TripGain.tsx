/** After a recording: how far this outing moves him on "Meine Reise". Display only, nothing is stored here. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { appData } from '../../data/store';
import { tripPercent, tripProgress, type Trip, type TripGroup } from '../../domain/journey';
import { tripText as text } from '../../i18n/cardio.de';
import { num } from '../../i18n/format';
import { far, tripStops } from './trip-stops';
import { trips } from './trip-store';

function Gain({ trip, group, added }: { trip: Trip; group: TripGroup; added: number }) {
  const before = tripProgress(appData.value.cardio, trip, group).done;
  const after = Math.min(trip.metres, before + added);
  const stops = useMemo(() => tripStops(trip), [trip.startedAt, trip.metres, trip.line]);
  // The line starts where he was and then moves on.
  const [shown, setShown] = useState(Math.min(trip.metres, before));
  useEffect(() => {
    const timer = setTimeout(() => setShown(after), 450);
    return () => clearTimeout(timer);
  }, [after]);

  const arrived = after >= trip.metres;
  const passed = stops.filter((s) => s.at > before && s.at <= after).pop();
  const next = stops.find((s) => s.at > after);
  const goal = next ?? { name: trip.to.name, at: trip.metres };
  const headline = arrived
    ? text.arrivedIn(trip.to.name)
    : passed
      ? passed.name === text.halfwayName
        ? text.halfwayDone
        : text.reached(passed.name)
      : text.nextStop(far(goal.at - after), goal.name === text.halfwayName ? text.halfway : goal.name);

  return (
    <div class={`panel trip-gain${arrived || passed ? ' big' : ''}`}>
      <p class="small muted">{text.tripTitle(trip.to.name)}</p>
      <p class="journey-next">{headline}</p>
      <div class="trip-meter" aria-hidden="true">
        <i style={{ width: `${(shown / trip.metres) * 100}%` }} />
      </div>
      <p class="small muted num">
        {num(tripPercent(after / trip.metres), 1)} %, {text.progress(far(after), far(trip.metres))}
      </p>
    </div>
  );
}

export function TripGain({ kind, added }: { kind: 'run' | 'walk' | 'bike'; added: number }) {
  const group: TripGroup = kind === 'bike' ? 'bike' : 'foot';
  const trip = trips.value?.[group];
  // A trip he has already finished has nothing left to move.
  if (!trip || tripProgress(appData.value.cardio, trip, group).arrivedAt !== undefined) return null;
  return <Gain trip={trip} group={group} added={added} />;
}
