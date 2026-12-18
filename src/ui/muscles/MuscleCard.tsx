/** Entry to the muscle map: a still 3D picture of your own heat (cold blue to hot red), front and back. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { appData, derived } from '../../data/store';
import { muscleName } from '../../i18n/exercises.de';
import { muscleText as text } from '../../i18n/muscles.de';
import { muskelnV3 as v3 } from '../../i18n/muskeln.v3.de';
import { focusName } from '../../i18n/dynamic.de';
import { href } from '../../app/router';
import { Icon } from '../design/icons';
import { heatOf, MAPPED, muscleLoad } from './load';
import { weakSpots } from './weak';
import '../design/muscles.css';

/** Pictures stay for the session, so going back and forth does not render again. */
const cache = new Map<string, string>();

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function MuscleCard() {
  const d = derived.value;
  const load = muscleLoad(appData.value.sets, d.stats.implausibleSets, d.today);
  const levels = Object.fromEntries(MAPPED.map((m) => [m, heatOf(load[m])]));
  const key = `${document.documentElement.dataset.theme ?? ''}:${MAPPED.map((m) => heatOf(load[m])).join(',')}`;
  const ref = useRef<HTMLAnchorElement>(null);
  const [shot, setShot] = useState(cache.get(key));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const ready = cache.get(key);
    if (ready) {
      setShot(ready);
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    // Only when the card comes close, and after the page has settled: the 3D parts are not small.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        timer = setTimeout(() => {
          void import('./muscleScene')
            .then((m) => m.snapshotMuscles(levels, 188, 184))
            .then((url) => {
              cache.set(key, url);
              if (!cancelled) setShot(url);
            })
            .catch(() => !cancelled && setFailed(true));
        }, 350);
      },
      { rootMargin: '200px' },
    );
    observer.observe(ref.current!);
    return () => {
      cancelled = true;
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [key]);

  const hottest = MAPPED.filter((m) => load[m].level >= 2)
    .sort((a, b) => load[b].sets - load[a].sets)
    .slice(0, 2)
    .map((m) => capital(muscleName[m]));
  const any = MAPPED.some((m) => load[m].level > 0);
  const ever = MAPPED.some((m) => load[m].last);
  // A neglected group matters more than what is already glowing.
  const weak = weakSpots(appData.value.sets, d.stats.implausibleSets, d.today)?.[0];

  return (
    <a class="mc-card" ref={ref} href={href('muskeln')}>
      <span class="mc-text">
        <strong>{v3.card.title}</strong>
        <span class="mc-sub">{weak ? text.cardWeak(focusName[weak.group]) : hottest.length ? text.cardHot(hottest) : any ? text.cardWarm : ever ? v3.cardCold : v3.cardEmpty}</span>
        <span class="mc-key" role="img" aria-label={v3.cardKey}>
          <small>{v3.key.cold}</small>
          <i />
          <small>{v3.key.hot}</small>
        </span>
        <span class="mc-go">
          {v3.card.open}
          <Icon name="right" size={18} />
        </span>
      </span>
      <span class="mc-figures" aria-hidden="true">
        {shot ? <img src={shot} alt="" width={188} height={184} /> : failed ? <Icon name="body" size={72} class="muted" /> : <i class="mc-wait" />}
      </span>
    </a>
  );
}
