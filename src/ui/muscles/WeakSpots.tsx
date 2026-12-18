/** What was neglected over the last weeks, each with a workout one tap away. */
import { appData, derived } from '../../data/store';
import type { Muscle } from '../../domain/exercises';
import { diffDays } from '../../domain/dates';
import { dyn, focusName } from '../../i18n/dynamic.de';
import { muscleName } from '../../i18n/exercises.de';
import { href } from '../../app/router';
import { unlockAudio } from '../../services/audio';
import { unlockSpeech } from '../../services/speech';
import { WEAK, type WeakSpot } from './weak';
import '../design/muscles.css';

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function reason(spot: WeakSpot, today: string) {
  if (!spot.last) return dyn.weakNever;
  return spot.sets === 0 || diffDays(spot.last, today) >= WEAK.days ? dyn.weakZero : dyn.weakFew(spot.sets);
}

export function WeakSpots({ spots, striped, onShow }: { spots: WeakSpot[] | undefined; striped: boolean; onShow: (muscle: Muscle) => void }) {
  const today = derived.value.today;
  // Nobody needs this before the first set.
  if (!appData.value.sets.length) return null;
  return (
    <section class="panel stack-s mm-weak" aria-label={dyn.weakTitle}>
      <div class="row between mm-weak-head">
        <h2>{dyn.weakTitle}</h2>
        {striped && !!spots?.length && <span class="mm-legend tiny">{dyn.weakLegend}</span>}
      </div>
      {!spots ? (
        <p class="small muted">{dyn.weakEarly}</p>
      ) : !spots.length ? (
        <p class="small good">{dyn.weakNone}</p>
      ) : (
        <ul>
          {spots.map((spot) => (
            <li key={spot.group}>
              <button type="button" class="mm-weak-name" onClick={() => onShow(spot.muscles[0]!)}>
                <b>{focusName[spot.group]}</b>
                <small>
                  {reason(spot, today)}
                  {spot.muscles.length > 1 && `: ${spot.muscles.map((m) => capital(muscleName[m])).join(', ')}`}
                </small>
              </button>
              <a
                class="mm-start"
                href={href('player', { w: spot.group === 'sixpack' ? 'core' : `focus-${spot.group}`, warm: 1, stretch: 1 })}
                onClick={() => {
                  unlockAudio();
                  unlockSpeech();
                }}
                aria-label={dyn.weakStartName(focusName[spot.group])}
              >
                {dyn.weakStart}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
