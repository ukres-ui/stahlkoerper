/** The virtual tour: all kilometres as one trip from Flensburg to the Zugspitze. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { appData } from '../../data/store';
import { journeyAt, STOPS, totalKm } from '../../domain/journey';
import { cardioUi as text, journeyStops } from '../../i18n/cardio.de';
import { Button } from '../components/base';
import { Sheet } from '../components/overlay';
import { Icon } from '../design/icons';
import { Art } from '../design/icons';

/** The leg between the last and the next place with the runner on it. */
export function LegBar({ km, from }: { km: number; from?: number }) {
  const at = journeyAt(km);
  const start = from === undefined ? at.share : journeyAt(from).index === at.index ? journeyAt(from).share : 0;
  const [share, setShare] = useState(start);
  useEffect(() => {
    const timer = setTimeout(() => setShare(at.share), 250);
    return () => clearTimeout(timer);
  }, [at.share]);
  return (
    <div class="leg">
      <div class="leg-line">
        <i style={{ width: `${share * 100}%` }} />
        <span class="leg-runner" style={{ left: `${share * 100}%` }}>
          <Art name="run" size={34} />
        </span>
      </div>
      <div class="leg-ends">
        <span>{journeyStops[at.last.id].name}</span>
        {at.next && <span>{journeyStops[at.next.id].name}</span>}
      </div>
    </div>
  );
}

function Tour({ km }: { km: number }) {
  const at = journeyAt(km);
  const here = useRef<HTMLLIElement>(null);
  useEffect(() => {
    here.current?.scrollIntoView({ block: 'center' });
  }, []);
  // The summit on top: the trip goes upwards.
  return (
    <ol class="tour">
      {[...STOPS].reverse().map((s) => {
        const reached = s.km <= km;
        const next = s.id === at.next?.id;
        return (
          <li key={s.id} ref={s.id === at.last.id ? here : undefined} class={reached ? 'reached' : next ? 'next' : ''}>
            <span class="tour-dot" aria-hidden="true">
              {reached && <Icon name="check" size={16} />}
            </span>
            <div>
              <b>{journeyStops[s.id].name}</b>
              <span class="tour-km num">{text.journeyAt(s.km)}</span>
              {s.id === at.last.id && <span class="tour-here">{text.journeyHere}</span>}
              <p class="small muted">{reached ? journeyStops[s.id].fact : next ? text.journeyNext(at.toNext, journeyStops[s.id].name) : text.journeyLocked}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function Journey() {
  const km = totalKm(appData.value.cardio);
  const at = journeyAt(km);
  const [open, setOpen] = useState(false);
  return (
    <section class="journey">
      <div class="journey-art" style={{ backgroundImage: `url(${import.meta.env.BASE_URL}art/story-peak.webp)` }}>
        <h3>{text.journey}</h3>
        <p class="num">{text.journeyTotal(km)}</p>
      </div>
      <div class="journey-body">
        <p class="journey-next">{at.next ? text.journeyNext(at.toNext, journeyStops[at.next.id].name) : text.journeyDone}</p>
        <LegBar km={km} />
        <p class="small muted">{text.journeySub}</p>
        <Button block icon="map" onClick={() => setOpen(true)}>
          {text.journeyOpen}
        </Button>
      </div>
      {open && (
        <Sheet title={text.journey} onClose={() => setOpen(false)}>
          <Tour km={km} />
        </Sheet>
      )}
    </section>
  );
}
