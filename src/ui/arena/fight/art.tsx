/** Drawings of the fight screen: portraits, rank crests, hearts and the four small enemies. All from code. */
import { useMemo, useState } from 'preact/hooks';
import type { MinionKind } from '../../../domain/arena/bosses';
import { initialsOf } from '../../../domain/arena/bots';
import { DIVISION_LABEL, type RankStep, type TierKey } from '../../../domain/arena/ranks';

let nextId = 0;
const useSvgId = (name: string) => useMemo(() => `af-${name}-${++nextId}`, [name]);

/** Mixes a hex colour towards white (positive) or black (negative). */
function shade(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const target = amount > 0 ? 255 : 0;
  const part = (shift: number) => {
    const c = (n >> shift) & 255;
    return Math.round(c + (target - c) * Math.abs(amount));
  };
  return `rgb(${part(16)},${part(8)},${part(0)})`;
}

/** Round portrait: the picture, or initials when there is none or it fails to load. */
export function Face({ src, name, color, side, initials }: { src?: string; name: string; color?: string; side?: 'me' | 'opp'; initials?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span class={`af-face${side ? ` ${side}` : ''}`} style={color ? { '--face': color } : undefined}>
      {src && !failed ? <img src={src} alt="" onError={() => setFailed(true)} /> : <b aria-hidden="true">{initials ?? initialsOf(name)}</b>}
    </span>
  );
}

const CREST_COLORS: Record<TierKey, string> = {
  rost: '#a5532a',
  eisen: '#7d8793',
  bronze: '#c07f40',
  silber: '#c3ccd6',
  gold: '#e8b53a',
  platin: '#8fd3d1',
  titan: '#8a99d6',
  legende: '#ff7a2e',
};

const TIER_LEVEL: Record<TierKey, number> = { rost: 0, eisen: 1, bronze: 2, silber: 3, gold: 4, platin: 5, titan: 6, legende: 7 };

/** Crest of a rank: a forged shield with an anvil; higher tiers get rivets, wings, a gem and flames. */
export function Crest({ step, plain }: { step: RankStep; plain?: boolean }) {
  const id = useSvgId('crest');
  const color = CREST_COLORS[step.tier.key];
  const level = TIER_LEVEL[step.tier.key];
  const metal = `url(#${id}-m)`;
  return (
    <svg class={`af-crest tier-${step.tier.key}`} viewBox="0 0 160 160" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-m`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stop-color={shade(color, 0.55)} />
          <stop offset="0.45" stop-color={color} />
          <stop offset="1" stop-color={shade(color, -0.45)} />
        </linearGradient>
        <linearGradient id={`${id}-f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#2a3342" />
          <stop offset="1" stop-color="#0b0f15" />
        </linearGradient>
      </defs>
      {level >= 7 && (
        <path class="af-crest-flame" d="M80 4 C90 18 86 24 96 30 C98 22 104 20 104 12 C118 28 122 42 112 56 L48 56 C38 42 42 28 56 12 C56 22 62 24 64 30 C74 24 70 16 80 4 Z" fill={metal} />
      )}
      {level >= 4 && (
        <g fill={metal} opacity="0.92">
          <path d="M32 52 L2 42 L12 62 L4 66 L18 78 L12 84 L34 92 Z" />
          <path d="M128 52 L158 42 L148 62 L156 66 L142 78 L148 84 L126 92 Z" />
        </g>
      )}
      <path d="M80 22 L132 40 L126 100 Q118 132 80 154 Q42 132 34 100 L28 40 Z" fill={metal} stroke={shade(color, -0.6)} stroke-width="3" stroke-linejoin="round" />
      <path d="M80 33 L121 48 L116 98 Q109 123 80 141 Q51 123 44 98 L39 48 Z" fill={`url(#${id}-f)`} />
      {/* Anvil: horn to the left, waist, base. */}
      <path d="M48 68 H108 V77 Q96 78 91 83 Q88 87 89 92 L101 99 V106 H59 V99 L72 92 Q72 86 67 83 Q53 80 48 68 Z" fill={metal} />
      <path d="M52 70.5 H105" stroke={shade(color, 0.75)} stroke-width="2.5" stroke-linecap="round" fill="none" />
      {level >= 2 &&
        [
          [50, 52],
          [110, 52],
          [80, 130],
        ].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="3" fill={metal} />)}
      {level >= 5 && <path d="M80 40 L89 50 L80 62 L71 50 Z" fill={shade(color, 0.7)} stroke={shade(color, -0.3)} stroke-width="1.5" />}
      {!plain && step.division !== 0 && (
        <text x="80" y="125" text-anchor="middle" class="af-crest-num" fill={shade(color, 0.6)}>
          {DIVISION_LABEL[step.division]}
        </text>
      )}
    </svg>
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

function Skeleton() {
  const bone = '#e4dccb';
  const dark = '#8f8672';
  return (
    <svg viewBox="0 0 200 200" class="af-minion-art skelett" aria-hidden="true">
      <g stroke={bone} stroke-width="10" stroke-linecap="round" fill="none">
        <g class="part leg-l">
          <path d="M90 138 L74 160 L70 184" />
          <path d="M70 186 H58" stroke-width="8" />
          <circle cx="74" cy="160" r="3" stroke={dark} stroke-width="3" />
        </g>
        <g class="part leg-r">
          <path d="M110 138 L128 158 L132 184" />
          <path d="M132 186 H146" stroke-width="8" />
          <circle cx="128" cy="158" r="3" stroke={dark} stroke-width="3" />
        </g>
        <g class="part arm-l">
          <path d="M76 90 L54 108 L56 136" stroke-width="9" />
          <path d="M56 136 l-7 9 M56 136 l1 11 M56 136 l8 8" stroke-width="4" />
        </g>
        <g class="part arm-r">
          <path d="M164 106 L182 38" stroke="#7a4a28" stroke-width="7" />
          <path d="M162 34 L196 44 L192 62 L158 52 Z" fill="#7d6f66" stroke="#a5532a" stroke-width="3" stroke-linejoin="round" />
          <path d="M124 90 L152 100 L170 80" stroke-width="9" />
          <circle cx="170" cy="80" r="6" fill={bone} stroke="none" />
        </g>
      </g>
      <g class="part ribs" fill="none" stroke={bone} stroke-width="6.5" stroke-linecap="round">
        <path d="M100 84 V134" stroke-width="9" stroke-dasharray="7 3" />
        <path d="M97 93 C76 90 70 100 74 108" />
        <path d="M103 93 C124 90 130 100 126 108" />
        <path d="M97 105 C80 103 74 112 78 119" />
        <path d="M103 105 C120 103 126 112 122 119" />
        <path d="M97 117 C86 116 82 122 85 128" />
        <path d="M103 117 C114 116 118 122 115 128" />
        <path d="M76 88 Q100 78 124 88" stroke-width="8" />
        <path d="M84 134 Q100 146 116 134" stroke-width="10" />
      </g>
      <g class="part skull">
        <path d="M100 18 C76 18 66 34 68 50 C69 60 76 64 80 66 L82 74 H118 L120 66 C124 64 131 60 132 50 C134 34 124 18 100 18 Z" fill={bone} />
        <path d="M74 36 C78 26 88 22 98 22" stroke="#fff8ea" stroke-width="4" fill="none" stroke-linecap="round" />
        <ellipse cx="87" cy="49" rx="9.5" ry="10.5" fill="#14100c" />
        <ellipse cx="113" cy="49" rx="9.5" ry="10.5" fill="#14100c" />
        <circle class="glow" cx="88" cy="50" r="3.6" fill="#ff8a3d" />
        <circle class="glow" cx="112" cy="50" r="3.6" fill="#ff8a3d" />
        <path d="M100 58 L95 66 H105 Z" fill="#14100c" />
        <path d="M112 22 L107 31 L114 36" stroke={dark} stroke-width="2.5" fill="none" />
        <g class="part jaw">
          <path d="M82 76 H118 L113 88 Q100 94 87 88 Z" fill={bone} />
          <path d="M90 76 v6 M97 76 v7 M104 76 v7 M111 76 v6" stroke="#5d5444" stroke-width="2.5" />
        </g>
      </g>
    </svg>
  );
}

function Golem() {
  const id = useSvgId('golem');
  const rock = `url(#${id})`;
  return (
    <svg viewBox="0 0 200 200" class="af-minion-art golem" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stop-color="#687283" />
          <stop offset="0.5" stop-color="#3b424f" />
          <stop offset="1" stop-color="#1a1e26" />
        </linearGradient>
      </defs>
      <g stroke="#0d1016" stroke-width="3" stroke-linejoin="round" fill={rock}>
        <g class="part leg-l">
          <path d="M66 142 L92 146 L90 176 L96 188 H56 L60 174 Z" />
        </g>
        <g class="part leg-r">
          <path d="M108 146 L134 142 L140 174 L146 188 H106 L110 176 Z" />
        </g>
        <g class="part ribs">
          <path d="M50 84 L80 58 L124 56 L154 82 L142 138 L112 154 L82 152 L58 134 Z" />
          <path d="M80 58 L96 92 L50 84 Z" fill="#6f7a8c" opacity="0.55" stroke="none" />
          <path d="M124 56 L154 82 L118 96 Z" fill="#7d889a" opacity="0.45" stroke="none" />
        </g>
        <g class="part arm-l">
          <path d="M56 72 L30 78 L20 108 L40 118 L58 100 Z" />
          <path d="M22 112 L40 120 L40 142 L18 140 Z" />
          <path d="M8 144 L36 138 L50 156 L42 180 L14 182 L4 164 Z" />
        </g>
        <g class="part arm-r">
          <path d="M144 70 L172 78 L182 108 L162 118 L144 98 Z" />
          <path d="M178 112 L160 120 L160 142 L182 140 Z" />
          <path d="M192 144 L164 138 L150 156 L158 180 L186 182 L196 164 Z" />
        </g>
        <g class="part skull">
          <path d="M80 34 L106 24 L128 40 L124 66 L86 70 L74 52 Z" />
          <path d="M80 34 L106 24 L102 44 Z" fill="#7d889a" opacity="0.5" stroke="none" />
          <path class="glow" d="M84 47 L96 50 L95 56 L85 54 Z" fill="#ffb347" stroke="none" />
          <path class="glow" d="M108 50 L120 45 L119 53 L109 56 Z" fill="#ffb347" stroke="none" />
        </g>
      </g>
      <g class="af-cracks glow" fill="none" stroke="#ff7a2e" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M100 74 L94 96 L108 108 L98 132 L104 148" />
        <path d="M94 96 L72 104 L66 122" />
        <path d="M108 108 L130 104 L138 118" />
        <path d="M24 150 L34 162 L30 174" />
        <path d="M176 150 L168 164 L176 174" />
      </g>
    </svg>
  );
}

function Beetle({ x, y, turn, dead, delay }: { x: number; y: number; turn: number; dead: boolean; delay: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn})`}>
      {dead ? (
        <g class="af-splat">
          <ellipse rx="26" ry="13" fill="#2a1206" />
          <ellipse rx="15" ry="6" fill="#ff7a2e" opacity="0.8" />
          <path d="M-30 -6 L-22 -3 M28 -10 L20 -5 M24 12 L18 7 M-22 12 L-16 7" stroke="#ff9a4d" stroke-width="3" stroke-linecap="round" />
        </g>
      ) : (
        <g class="af-bug" style={{ animationDelay: `${delay}ms` }}>
          <path d="M-18 -8 L-32 -16 M-20 2 L-35 3 M-17 12 L-30 22 M18 -8 L32 -16 M20 2 L35 3 M17 12 L30 22" stroke="#1d0d06" stroke-width="4.5" stroke-linecap="round" fill="none" />
          <path d="M-7 -27 Q-12 -38 -20 -38 M7 -27 Q12 -38 20 -38" stroke="#6a3018" stroke-width="3" stroke-linecap="round" fill="none" />
          <ellipse cy="-22" rx="11" ry="9" fill="#1f0f08" />
          <circle cx="-5" cy="-25" r="3" fill="#ffd27a" />
          <circle cx="5" cy="-25" r="3" fill="#ffd27a" />
          <ellipse cy="3" rx="22" ry="25" fill="#5a2210" stroke="#1d0d06" stroke-width="3" />
          <ellipse cx="-8" cy="-6" rx="7" ry="10" fill="#b4501f" opacity="0.7" />
          <path class="glow" d="M0 -20 L-2 -4 L2 6 L0 27" stroke="#ffb347" stroke-width="3.5" fill="none" stroke-linecap="round" />
          <circle class="glow" cx="-9" cy="12" r="3.5" fill="#ff8a3d" />
          <circle class="glow" cx="10" cy="4" r="2.8" fill="#ff8a3d" />
        </g>
      )}
    </g>
  );
}

const SWARM: readonly (readonly [x: number, y: number, turn: number])[] = [
  [100, 100, 0],
  [46, 76, -24],
  [154, 72, 22],
  [56, 150, 14],
  [146, 148, -16],
  [100, 42, 8],
];

function Beetles({ units, alive }: { units: number; alive: number }) {
  return (
    <svg viewBox="0 0 200 200" class="af-minion-art glutkaefer" aria-hidden="true">
      {SWARM.slice(0, units).map(([x, y, turn], i) => (
        <Beetle key={i} x={x} y={y} turn={turn} dead={i >= alive} delay={i * -170} />
      ))}
    </svg>
  );
}

function Imp() {
  return (
    <svg viewBox="0 0 200 200" class="af-minion-art schrottwicht" aria-hidden="true">
      <g stroke="#0d1016" stroke-width="3" stroke-linejoin="round">
        <g class="part leg-l" fill="none" stroke="#9eabbc" stroke-width="5">
          <path d="M84 150 L94 156 L76 162 L94 168 L76 174 L86 180" />
          <path d="M92 183 H64 L68 192 H92 Z" fill="#6b4a32" stroke="#0d1016" stroke-width="3" />
        </g>
        <g class="part leg-r" fill="none" stroke="#9eabbc" stroke-width="5">
          <path d="M116 150 L106 156 L124 162 L106 168 L124 174 L114 180" />
          <path d="M108 183 H136 L132 192 H108 Z" fill="#6b4a32" stroke="#0d1016" stroke-width="3" />
        </g>
        <g class="part arm-l" fill="none" stroke="#74808f" stroke-width="6" stroke-linecap="round">
          <path d="M72 120 Q44 118 40 142" />
          <circle cx="40" cy="146" r="8" fill="#c07f40" stroke="#0d1016" stroke-width="3" />
        </g>
        <g class="part arm-r" fill="none" stroke="#74808f" stroke-width="6" stroke-linecap="round">
          <path d="M128 118 Q154 112 158 90" />
          <path d="M156 92 L172 48" stroke="#c3ccd6" stroke-width="9" />
          <path d="M160 40 C158 24 176 18 186 28 L176 32 L176 40 L186 42 C182 54 164 54 160 40 Z" fill="#c3ccd6" stroke="#0d1016" stroke-width="3" />
          <circle cx="158" cy="90" r="8" fill="#c07f40" stroke="#0d1016" stroke-width="3" />
        </g>
        <g class="part ribs">
          <rect x="70" y="106" width="60" height="48" rx="9" fill="#8b5636" />
          <path d="M70 118 H130 M70 142 H130" stroke="#5a3620" />
          <rect x="84" y="122" width="32" height="16" rx="3" fill="#e0a44a" />
          <path d="M90 130 H110" stroke="#5a3620" />
        </g>
        <g class="part skull">
          <g fill="#c07f40">
            <circle cx="42" cy="66" r="21" />
            <circle cx="158" cy="66" r="21" />
            <circle cx="42" cy="66" r="8" fill="#1a1e26" />
            <circle cx="158" cy="66" r="8" fill="#1a1e26" />
          </g>
          <path d="M100 22 C68 22 52 42 52 68 C52 94 72 110 100 110 C128 110 148 94 148 68 C148 42 132 22 100 22 Z" fill="#7d8793" />
          <path d="M60 52 C66 34 82 28 100 28" stroke="#d5dde8" stroke-width="5" fill="none" stroke-linecap="round" />
          <path d="M100 22 L106 6 L114 10" stroke="#9eabbc" stroke-width="5" fill="none" stroke-linecap="round" />
          <circle class="glow" cx="115" cy="10" r="5" fill="#ff6470" stroke="none" />
          <circle cx="80" cy="62" r="15" fill="#11161d" />
          <circle cx="122" cy="60" r="10.5" fill="#11161d" />
          <circle class="glow" cx="83" cy="63" r="7" fill="#ffd447" stroke="none" />
          <circle class="glow" cx="121" cy="61" r="4.5" fill="#ffd447" stroke="none" />
          <path d="M66 43 L94 50 M134 44 L112 48" stroke="#2b323d" stroke-width="6" stroke-linecap="round" />
          <path d="M72 84 Q100 106 130 80 L124 92 L116 86 L110 97 L101 90 L92 98 L86 88 L76 92 Z" fill="#11161d" />
          <g fill="#5c6675" stroke="none">
            <circle cx="62" cy="80" r="3.5" />
            <circle cx="139" cy="78" r="3.5" />
            <circle cx="100" cy="40" r="3.5" />
          </g>
        </g>
      </g>
    </svg>
  );
}

/**
 * A small enemy. `share` is its remaining life (0..1); swarms lose one beetle per part of it. `hit` replays the
 * flinch, `defeated` lets it fall apart.
 */
export function Minion({ kind, units = 1, share = 1, hit = 0, defeated }: { kind: MinionKind; units?: number; share?: number; hit?: number; defeated?: boolean }) {
  const alive = defeated ? 0 : Math.ceil(units * share - 0.001);
  return (
    <div class={`af-minion${defeated ? ' defeated' : ''}`}>
      <div key={hit} class={hit ? 'af-flinch' : ''}>
        {kind === 'skelett' ? <Skeleton /> : kind === 'golem' ? <Golem /> : kind === 'glutkaefer' ? <Beetles units={units} alive={alive} /> : <Imp />}
      </div>
    </div>
  );
}
