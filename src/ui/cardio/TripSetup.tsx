/** Planning a trip in three steps: where from, where to, and a look at the way before setting off. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { appData } from '../../data/store';
import { distanceM } from '../../domain/geo';
import { DETOUR, MIN_TRIP_M, placeQuery, roundCoord, weeklyMetres, type Place, type TripGroup } from '../../domain/journey';
import { reiseV2 } from '../../i18n/ausdauer.v2.de';
import { tripIdeas, tripText as text } from '../../i18n/cardio.de';
import { common } from '../../i18n/de';
import { num } from '../../i18n/format';
import { haptics } from '../../services/haptics';
import { Button, Chips } from '../components/base';
import { Sheet, toast } from '../components/overlay';
import { LeavingSign } from './Signs';
import { findWay, searchPlaces, type Way } from './trip-api';
import { GUESS_KM, saveTrips, trips } from './trip-store';
import { TripLine } from './TripMap';

const GROUPS: TripGroup[] = ['foot', 'bike'];

/** One request per submit; nothing is sent while typing. `onPick` answers with the reason if a place will not do. */
function Search({ purpose, label, placeholder, onPick }: { purpose: 'start' | 'goal'; label: string; placeholder: string; onPick: (p: Place) => string | void }) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hits, setHits] = useState<Place[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const pick = (place: Place) => setError(onPick(place) || '');

  // The choice appears below the field, so it is brought into view.
  useEffect(() => {
    if (hits.length) list.current?.scrollIntoView({ block: 'nearest' });
  }, [hits]);

  const search = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    setHits([]);
    const query = placeQuery(input);
    if (query === 'short') return setError(text.tooShort);
    if (query === 'address') return setError(text.addressRefused);
    setError('');
    setBusy(true);
    try {
      const places = await searchPlaces(query, purpose);
      if (!places.length) setError(purpose === 'start' ? text.notFound : text.notFoundGoal);
      else if (places.length === 1) pick(places[0]!);
      else setHits(places);
    } catch {
      setError(text.offline);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <form class="trip-search" onSubmit={(e) => void search(e)}>
        <input
          class="input"
          type="search"
          enterkeyhint="search"
          autocomplete="off"
          aria-label={label}
          placeholder={placeholder}
          value={input}
          onInput={(e) => setInput(e.currentTarget.value)}
        />
        <Button type="submit" variant="primary" disabled={busy}>
          {text.search}
        </Button>
      </form>
      {busy && (
        <p class="small muted" role="status">
          {text.searching}
        </p>
      )}
      {error && (
        <p class="small bad" role="alert">
          {error}
        </p>
      )}
      {hits.length > 0 && (
        <div class="trip-choice" ref={list}>
          <p class="small muted">{text.pickOne}</p>
          <ul class="list panel trip-hits">
            {hits.map((p) => (
              <li key={`${p.lat},${p.lon}`}>
                <button type="button" class="item" onClick={() => pick(p)}>
                  <span class="grow">
                    <span class="item-title">{p.name}</span>
                    {p.info && <span class="item-sub">{p.info}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

/** Ideas for a goal, from near to far, each with its distance in thin figures. */
function Ideas({ from, onPick }: { from: Place; onPick: (p: Place) => void }) {
  const ideas = tripIdeas
    .map((idea) => ({ idea, km: Math.round((distanceM(from, idea) * DETOUR) / 1000) }))
    .filter((x) => x.km >= 5)
    .sort((a, b) => a.km - b.km);
  return (
    <ul class="list panel waymarks">
      {ideas.map(({ idea, km }) => (
        <li key={idea.name}>
          <button type="button" class="item" onClick={() => onPick(idea)}>
            <span class="grow">
              <span class="item-title">{idea.name}</span>
              <span class="item-sub">{idea.info}</span>
            </span>
            <span class="num way-km">{text.about(km)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

interface Props {
  group: TripGroup;
  /** Goal of the trip just finished, offered as the next start. */
  arrivedIn?: Place;
  onClose: () => void;
  onStarted: (group: TripGroup) => void;
}

export function TripSetup({ group: first, arrivedIn, onClose, onStarted }: Props) {
  const home = trips.value?.home;
  const [group, setGroup] = useState(first);
  const [from, setFrom] = useState<Place>();
  const [ownStart, setOwnStart] = useState(true);
  const [to, setTo] = useState<Place>();
  const [way, setWay] = useState<Way>();
  const saving = useRef(false);
  const top = useRef<HTMLDivElement>(null);
  const old = trips.value?.[group];

  // Walking and cycling take different ways, so a change of group asks again.
  useEffect(() => {
    setWay(undefined);
    if (!from || !to) return;
    let stale = false;
    void findWay(from, to, group).then((found) => !stale && setWay(found));
    return () => {
      stale = true;
    };
  }, [from, to, group]);

  // Each step starts at the top of the sheet.
  useEffect(() => {
    top.current?.closest('.sheet')?.scrollTo({ top: 0 });
  }, [from, to]);

  const pickStart = (place: Place, own: boolean) => {
    haptics.tap();
    setOwnStart(own);
    setFrom({ ...place, lat: roundCoord(place.lat), lon: roundCoord(place.lon) });
  };
  const pickGoal = (place: Place) => {
    haptics.tap();
    if (distanceM(from!, place) < MIN_TRIP_M) return text.tooClose;
    setTo(place);
  };

  const go = async () => {
    if (!from || !to || !way || saving.current) return;
    saving.current = true;
    const data = trips.value ?? { done: [] };
    try {
      await saveTrips({ ...data, home: ownStart ? from : (data.home ?? from), [group]: { from, to, startedAt: Date.now(), ...way } });
    } catch {
      // Not stored: the button must work again.
      saving.current = false;
      toast(common.shareFailed);
      return;
    }
    haptics.success();
    onStarted(group);
    onClose();
  };

  const perWeek = weeklyMetres(appData.value.cardio, group, Date.now());

  return (
    <Sheet title={text.setupTitle} onClose={onClose}>
      <div class="trip-setup" ref={top}>
        <Chips label={text.groupLabel} options={GROUPS.map((g) => ({ value: g, label: text.group[g] }))} selected={[group]} onToggle={setGroup} />

        {!from && (
          <>
            <h3>{text.startQuestion}</h3>
            <p>{text.startHint}</p>
            {arrivedIn && (
              <Button block icon="flag" onClick={() => pickStart(arrivedIn, false)}>
                {text.startOn(arrivedIn.name)}
              </Button>
            )}
            {home && (
              <Button block icon="home" onClick={() => pickStart(home, true)}>
                {text.startHome(home.name)}
              </Button>
            )}
            <Search purpose="start" label={text.startQuestion} placeholder={text.startPlaceholder} onPick={(p) => pickStart(p, true)} />
            <p class="small muted">{text.startPrivacy}</p>
          </>
        )}

        {from && !to && (
          <>
            <div class="row between">
              <p class="small muted">{text.startIs(from.name)}</p>
              <Button small variant="quiet" onClick={() => setFrom(undefined)}>
                {text.change}
              </Button>
            </div>
            <h3>{text.goalQuestion}</h3>
            <Ideas from={from} onPick={pickGoal} />
            <p class="small muted">{reiseV2.ideasHint}</p>
            <h3>{text.ownGoal}</h3>
            <Search purpose="goal" label={text.ownGoal} placeholder={text.goalPlaceholder} onPick={pickGoal} />
          </>
        )}

        {from && to && (
          <>
            {!way ? (
              <p class="trip-wait" role="status">
                {text.routing}
              </p>
            ) : (
              <>
                <LeavingSign to={to.name} left={`${num(Math.round(way.metres / 1000))} km`} from={from.name} />
                <TripLine trip={{ from, to, startedAt: 0, ...way }} share={0} stops={[]} height={230} />
                {way.estimated && <p class="small muted">{text.estimated}</p>}
                <p>{perWeek >= 500 ? text.etaOwn(perWeek / 1000, Math.ceil(way.metres / perWeek)) : text.etaGuess(GUESS_KM[group], Math.ceil(way.metres / 1000 / GUESS_KM[group]))}</p>
                <p class="small muted">{text.counts[group]}</p>
                {old && <p class="small muted">{text.replaces(old.to.name)}</p>}
                <Button variant="primary" big block icon="play" onClick={() => void go()}>
                  {group === 'bike' ? text.goBike : text.go}
                </Button>
              </>
            )}
            <Button variant="quiet" block onClick={() => setTo(undefined)}>
              {text.otherGoal}
            </Button>
          </>
        )}
        <p class="trip-credit">{text.credit}</p>
      </div>
    </Sheet>
  );
}
