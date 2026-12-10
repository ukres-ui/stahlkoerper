/** The short lightning "versus" screen before a duel: both profiles, the format, a tap skips it. */
import { useEffect, useRef } from 'preact/hooks';
import { stepAt, stepForElo } from '../../../domain/arena/ranks';
import { arenaFight as text } from '../../../i18n/arena-fight.de';
import { arenaStory } from '../../../i18n/arena-story.de';
import { botBadge } from '../../../i18n/arena-bots.de';
import { num } from '../../../i18n/format';
import type { MatchFormat } from '../../../domain/arena/types';
import { sounds } from '../../../services/audio';
import { haptics } from '../../../services/haptics';
import { Bolt, Crest, Face } from './art';
import type { Fighter } from './fighter';

const DURATION_MS = 3000;

export function VsIntro({ me, opp, format, note, onDone }: { me: Fighter; opp: Fighter; format: MatchFormat; note?: string; onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  const finished = useRef(false);
  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    done.current();
  };
  useEffect(() => {
    // Thunder when the names collide.
    const strike = setTimeout(() => {
      sounds.go();
      haptics.success();
    }, 420);
    const end = setTimeout(finish, note ? DURATION_MS + 900 : DURATION_MS);
    return () => {
      clearTimeout(strike);
      clearTimeout(end);
    };
  }, []);
  const rules = arenaStory.formats[format];
  return (
    <main class="fullscreen af-stage af-versus" onClick={finish}>
      <div class="af-vs-half opp">
        <Profile fighter={opp} />
      </div>
      <div class="af-vs-half me">
        <Profile fighter={me} />
      </div>
      <Bolt />
      <div class="af-vs-flash" aria-hidden="true" />
      <div class="af-vs-badge">
        <span class="af-vs-word">VS</span>
      </div>
      <div class="af-vs-format">
        <h1>{rules.name}</h1>
        <p>{note ?? rules.rule}</p>
      </div>
      <button type="button" class="af-vs-skip">
        {text.skipIntro}
      </button>
    </main>
  );
}

function Profile({ fighter }: { fighter: Fighter }) {
  const step = stepAt(fighter.step ?? stepForElo(fighter.elo));
  return (
    <div class="af-vs-profile">
      <div class="af-vs-portrait">
        {fighter.me ? <Crest step={step} /> : <Face src={fighter.image} name={fighter.name} color={fighter.color} initials={fighter.initials} />}
        {!fighter.me && (
          <span class="af-vs-crest">
            <Crest step={step} plain />
          </span>
        )}
      </div>
      <h2 class="ellipsis">{fighter.me ? text.you : fighter.name}</h2>
      <p class="af-vs-rank">
        <b>{step.label}</b>
        <span class="num">
          {num(fighter.elo)} {text.result.elo}
        </span>
      </p>
      <p class="af-vs-origin">
        {fighter.kind === 'bot' && <i class="af-bot">{botBadge}</i>}
        {fighter.kind === 'human' && !fighter.me && <i class="af-live">{text.live}</i>}
        {fighter.place}
      </p>
    </div>
  );
}
