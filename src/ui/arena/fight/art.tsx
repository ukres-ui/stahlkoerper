/** Pictures of the fight screen: portraits, rank crests, hearts and the four small enemies. */
import { rankArt } from '../Crest';
import { useState } from 'preact/hooks';
import type { MinionKind } from '../../../domain/arena/bosses';
import { initialsOf } from '../../../domain/arena/bots';
import { DIVISION_LABEL, type RankStep } from '../../../domain/arena/ranks';

/** Round portrait: the picture, or initials when there is none or it fails to load. */
export function Face({ src, name, color, side, initials }: { src?: string; name: string; color?: string; side?: 'me' | 'opp'; initials?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span class={`af-face${side ? ` ${side}` : ''}`} style={color ? { '--face': color } : undefined}>
      {src && !failed ? <img src={src} alt="" onError={() => setFailed(true)} /> : <b aria-hidden="true">{initials ?? initialsOf(name)}</b>}
    </span>
  );
}

/** Crest of a rank, the same picture as in the arena. */
export function Crest({ step, plain }: { step: RankStep; plain?: boolean }) {
  return (
    <span class={`af-crest tier-${step.tier.key}`} aria-hidden="true">
      <img src={rankArt(step.tier.key)} alt="" draggable={false} />
      {!plain && step.division !== 0 && <b class="af-crest-num">{DIVISION_LABEL[step.division]}</b>}
    </span>
  );
}

const HEART = 'M32 57 C10 42 4 31 4 21 C4 11 11 5 19 5 C25 5 30 8 32 14 C34 8 39 5 45 5 C53 5 60 11 60 21 C60 31 54 42 32 57 Z';

export function Heart({ lost }: { lost?: boolean }) {
  return (
    <svg class={`af-heart${lost ? ' lost' : ''}`} viewBox="0 0 64 62" aria-hidden="true">
      <path d={HEART} class="af-heart-body" />
      {lost ? <path d="M33 12 L26 28 L37 33 L29 52" class="af-heart-crack" /> : <path d="M12 22 C12 15 17 11 22 12" class="af-heart-shine" />}
    </svg>
  );
}

/** Jagged bolt along the seam of the versus screen: across in portrait, downwards in landscape. */
export function Bolt() {
  return (
    <svg class="af-bolt" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polyline class="across" pathLength="1" points="104,47.5 83,50.6 87,52 62,49 66,52.4 41,48.2 45,51.6 22,49.2 25,51.8 -4,52.5" />
      <polyline class="down" pathLength="1" points="52.5,-4 49.4,17 48,13 51,38 47.6,34 51.8,59 48.4,55 50.8,78 48.2,75 47.5,104" />
    </svg>
  );
}

export function Hammer() {
  return (
    <svg class="af-hammer" viewBox="0 0 120 120" aria-hidden="true">
      <rect x="54" y="44" width="12" height="72" rx="5" fill="#7a4a28" />
      <rect x="57" y="48" width="3" height="62" rx="1.5" fill="#a56a3c" />
      <path d="M20 18 H96 L108 28 V44 L96 54 H20 Q14 54 14 48 V24 Q14 18 20 18 Z" fill="#8d98a8" />
      <path d="M20 22 H94 L103 30 H20 Z" fill="#cdd6e2" />
      <path d="M20 46 H100 L96 50 H20 Z" fill="#4b5563" />
    </svg>
  );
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
