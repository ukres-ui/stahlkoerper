/** Pictures of the fight screen: portraits, rank signs, hearts and the four small enemies (all in black and white). */
import { useState } from 'preact/hooks';
import type { MinionKind } from '../../../domain/arena/bosses';
import { initialsOf } from '../../../domain/arena/bots';
import type { RankStep } from '../../../domain/arena/ranks';
import { Icon } from '../../design/icons';
import { RankCrest } from '../Crest';

/** Round portrait: the picture, or initials when there is none or it fails to load. */
export function Face({ src, name, side, initials }: { src?: string; name: string; side?: 'me' | 'opp'; initials?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span class={`af-face${side ? ` ${side}` : ''}`}>
      {src && !failed ? <img src={src} alt="" onError={() => setFailed(true)} /> : <b aria-hidden="true">{initials ?? initialsOf(name)}</b>}
    </span>
  );
}

/** Rank sign of a step, the same line drawing as in the arena. */
export function Crest({ step, size = 72, plain }: { step: RankStep; size?: number; plain?: boolean }) {
  return <RankCrest tier={step.tier.key} division={plain ? 0 : step.division} size={size} />;
}

export function Heart({ lost }: { lost?: boolean }) {
  return <Icon name="heart" size={26} filled={!lost} class={`af-heart${lost ? ' lost' : ''}`} />;
}

// ---- Small enemies ----

/**
 * A small enemy. `share` is its remaining life (0..1); swarms lose one beetle per part of it. `hit` replays the
 * flinch, `defeated` lets it fall apart.
 */
export function Minion({ kind, units = 1, share = 1, hit = 0, defeated }: { kind: MinionKind; units?: number; share?: number; hit?: number; defeated?: boolean }) {
  const alive = defeated ? 0 : Math.ceil(units * share - 0.001);
  // A swarm shows one picture per creature, up to five.
  const shown = kind === 'glutkaefer' ? Math.min(units, 5) : 1;
  return (
    <div class={`af-minion${defeated ? ' defeated' : ''}`}>
      <div key={hit} class={`af-minion-set n${shown}${hit ? ' af-flinch' : ''}`}>
        {Array.from({ length: shown }, (_, i) => (
          <img key={i} class={shown > 1 && i >= alive ? 'gone' : ''} src={`${import.meta.env.BASE_URL}art/minion/${kind}.webp`} alt="" draggable={false} />
        ))}
      </div>
    </div>
  );
}
