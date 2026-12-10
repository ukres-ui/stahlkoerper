/**
 * Rank crests drawn from code. Each tier adds something (bars, laurel, wings, crown, blades, flames), so a
 * higher rank is recognisable by silhouette alone, not only by colour.
 */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { TIERS, type Division, type TierKey } from '../../domain/arena/ranks';

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export function mix(a: string, b: string, t: number): string {
  const x = hex(a);
  const y = hex(b);
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

export const tierColor = (key: TierKey) => TIERS.find((t) => t.key === key)?.color ?? '#9aa4b0';

const SHIELDS: Record<TierKey, string> = {
  // Dented and nicked on purpose.
  rost: 'M28 30 L58 23 L92 30 L95 50 L87 55 L96 63 L87 94 L60 113 L33 94 L25 64 L33 57 L25 44 Z',
  eisen: 'M24 27 H96 V62 C96 88 80 104 60 115 C40 104 24 88 24 62 Z',
  bronze: 'M60 19 L96 31 V64 C96 90 80 106 60 117 C40 106 24 90 24 64 V31 Z',
  silber: 'M60 20 C70 28 84 30 95 28 C99 62 92 96 60 117 C28 96 21 62 25 28 C36 30 50 28 60 20 Z',
  gold: 'M60 22 C70 29 84 31 96 29 C100 63 90 97 60 118 C30 97 20 63 24 29 C36 31 50 29 60 22 Z',
  platin: 'M60 16 L97 37 V84 L60 119 L23 84 V37 Z',
  titan: 'M36 22 H84 L99 36 L94 43 L102 58 L91 91 L60 119 L29 91 L18 58 L26 43 L21 36 Z',
  legende: 'M60 18 C72 30 86 24 98 34 C100 68 90 98 60 119 C30 98 20 68 22 34 C34 24 48 30 60 18 Z',
};

/** Feathers of the right wing; the left one is the mirror image. */
const FEATHERS = [
  'M84 44 C100 38 112 30 119 16 C121 34 112 48 94 54 Z',
  'M88 57 C102 54 113 50 121 40 C120 55 110 65 93 68 Z',
  'M88 71 C101 70 109 68 117 62 C113 76 103 83 89 83 Z',
  'M84 85 C94 87 102 85 108 81 C103 92 93 97 80 95 Z',
];

const BLADES = ['M86 34 L120 14 L103 46 Z', 'M95 54 L121 57 L96 70 Z', 'M90 78 L114 97 L83 91 Z'];

const CROWN = 'M40 27 L42 7 L52 17 L60 2 L68 17 L78 7 L80 27 Z';

const FLAMES =
  'M60 0 C70 12 66 20 76 24 C84 27 87 17 85 10 C99 22 105 40 101 56 C111 53 113 45 111 36 C124 58 119 94 96 110 C78 123 42 123 24 110 C1 94 -4 58 9 36 C7 47 11 55 19 57 C14 40 21 22 35 10 C33 20 37 29 45 25 C55 20 50 12 60 0 Z';

const mirrored = 'matrix(-1 0 0 1 120 0)';

function Both({ children }: { children: JSX.Element[] | JSX.Element }) {
  return (
    <>
      <g>{children}</g>
      <g transform={mirrored}>{children}</g>
    </>
  );
}

function Back({ tier, id, light, dark }: { tier: TierKey; id: string; light: string; dark: string }) {
  const metal = `url(#${id}w)`;
  const edge = { fill: metal, stroke: dark, 'stroke-width': 1.6, 'stroke-linejoin': 'round' as const };
  const wing = (picks: number[]) => (
    <g class="crest-wing">
      <Both>
        {picks.map((i) => (
          <path key={i} d={FEATHERS[i]!} {...edge} />
        ))}
      </Both>
    </g>
  );
  switch (tier) {
    case 'eisen':
      return (
        <g stroke={dark} stroke-width="1.5">
          <rect x="53" y="-2" width="14" height="132" rx="4" transform="rotate(48 60 66)" fill={metal} />
          <rect x="53" y="-2" width="14" height="132" rx="4" transform="rotate(-48 60 66)" fill={metal} />
        </g>
      );
    case 'bronze':
      return (
        <Both>
          <g>
            {[0, 1, 2, 3, 4].map((i) => (
              <path
                key={i}
                d="M0 0 C6-7 15-7 19-2 C13 4 5 4 0 0Z"
                transform={`translate(${86 + [10, 12, 9, 3, -7][i]!} ${50 + i * 14}) rotate(${-48 + i * 22})`}
                {...edge}
              />
            ))}
          </g>
        </Both>
      );
    case 'silber':
      return wing([1, 2]);
    case 'gold':
      return wing([0, 1, 2]);
    case 'platin':
      return wing([0, 1, 2, 3]);
    case 'titan':
      return (
        <g class="crest-wing">
          <Both>
            {BLADES.map((d) => (
              <path key={d} d={d} {...edge} />
            ))}
          </Both>
        </g>
      );
    case 'legende':
      return (
        <>
          <g class="crest-flames">
            <path d={FLAMES} fill={`url(#${id}f)`} />
          </g>
          {wing([0, 1, 2, 3])}
          <circle class="crest-halo" cx="60" cy="66" r="57" fill="none" stroke={light} stroke-width="1.2" stroke-dasharray="2 9" opacity="0.8" />
        </>
      );
    default:
      return null;
  }
}

/** Anvil and hammer, the sign of the forge. */
function Emblem({ tier, light, dark }: { tier: TierKey; light: string; dark: string }) {
  if (tier === 'legende') {
    return (
      <g>
        <path class="crest-core" d="M60 36 C64 50 80 55 80 72 C80 85 71 93 60 93 C49 93 40 85 40 72 C40 64 45 59 49 55 C50 63 53 66 58 68 C55 56 56 46 60 36 Z" fill="#fff1c4" stroke={dark} stroke-width="2.4" />
        <path d="M60 66 C63 72 69 75 69 80 C69 86 65 89 60 89 C55 89 51 86 51 80 C51 75 57 72 60 66 Z" fill="#ff7a2e" />
      </g>
    );
  }
  return (
    <g fill={dark} stroke={light} stroke-width="1.4" stroke-linejoin="round">
      <g transform="rotate(-30 64 49)">
        <rect x="60.5" y="47" width="6" height="21" rx="2" />
        <rect x="51" y="37" width="25" height="12" rx="2.5" />
      </g>
      <path d="M35 61 H83 V67 C74 68 70 72 68 77 V80 H76 V89 H44 V80 H52 V77 C50 71 45 68 35 66 Z" />
    </g>
  );
}

let crestSeq = 0;

interface CrestProps {
  tier: TierKey;
  division?: Division;
  size?: number;
  /** Not reached yet: grey and quiet. */
  dim?: boolean;
  /** Moving shine over the metal. Only for the large ones. */
  shine?: boolean;
  label?: string;
  class?: string;
}

export function RankCrest({ tier, division = 0, size = 96, dim, shine, label, class: extra }: CrestProps) {
  const [id] = useState(() => `crest${++crestSeq}`);
  const base = tierColor(tier);
  const hi = mix(base, '#ffffff', 0.62);
  const light = mix(base, '#ffffff', 0.34);
  const low = mix(base, '#000000', 0.42);
  const dark = mix(base, '#000000', 0.74);
  const shield = SHIELDS[tier];
  const fine = size >= 56;
  return (
    <svg
      class={`crest crest-${tier}${dim ? ' dim' : ''}${extra ? ` ${extra}` : ''}`}
      width={size}
      height={size * 1.07}
      viewBox="-3 -3 126 134"
      overflow="visible"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <linearGradient id={`${id}r`} x1="0.15" y1="0" x2="0.75" y2="1">
          <stop offset="0" stop-color={hi} />
          <stop offset="0.45" stop-color={base} />
          <stop offset="1" stop-color={low} />
        </linearGradient>
        <linearGradient id={`${id}i`} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stop-color={mix(base, '#000000', 0.1)} />
          <stop offset="1" stop-color={mix(base, '#000000', 0.6)} />
        </linearGradient>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color={light} />
          <stop offset="1" stop-color={low} />
        </linearGradient>
        <linearGradient id={`${id}f`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stop-color="#c9300c" />
          <stop offset="0.55" stop-color="#ff7a2e" />
          <stop offset="1" stop-color="#ffd27a" />
        </linearGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#fff" stop-opacity="0" />
          <stop offset="0.5" stop-color="#fff" stop-opacity="0.55" />
          <stop offset="1" stop-color="#fff" stop-opacity="0" />
        </linearGradient>
        <clipPath id={`${id}c`}>
          <path d={shield} />
        </clipPath>
      </defs>

      <Back tier={tier} id={id} light={light} dark={dark} />
      {/* Drop edge gives the plate thickness. */}
      <path d={shield} transform="translate(0 4)" fill={dark} />
      <path d={shield} fill={`url(#${id}r)`} stroke={dark} stroke-width="2" stroke-linejoin="round" />
      <path d={shield} transform="translate(60 68) scale(0.8) translate(-60 -68)" fill={`url(#${id}i)`} stroke={dark} stroke-width="2.4" stroke-linejoin="round" />
      <path d={shield} transform="translate(60 68) scale(0.73) translate(-60 -68)" fill="none" stroke={light} stroke-opacity="0.45" stroke-width="1.4" />
      {tier === 'rost' && (
        <g fill={dark} opacity="0.55">
          {[
            [42, 40, 3], [47, 45, 1.6], [79, 84, 3.4], [73, 90, 1.5], [77, 44, 2], [45, 92, 2.2], [82, 52, 1.3],
          ].map(([x, y, r]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
          ))}
        </g>
      )}
      <Emblem tier={tier} light={light} dark={dark} />
      {fine &&
        (tier === 'eisen' || tier === 'rost' || tier === 'bronze' || tier === 'titan') &&
        [
          [33, 36],
          [87, 36],
          [60, 107],
        ].map(([x, y]) => (
          <g key={`${x}-${y}`}>
            <circle cx={x} cy={y! + 1} r="3.4" fill={dark} />
            <circle cx={x} cy={y} r="2.8" fill={light} />
          </g>
        ))}
      {(tier === 'gold' || tier === 'legende' || tier === 'platin') && (
        <g>
          <path d={CROWN} transform={tier === 'platin' ? 'translate(60 18) scale(0.72) translate(-60 -20)' : 'translate(0 -1)'} fill={`url(#${id}r)`} stroke={dark} stroke-width="1.8" stroke-linejoin="round" />
          {tier !== 'platin' && <circle cx="60" cy="19" r="3.6" fill="#ff5a3c" stroke={dark} stroke-width="1.2" />}
        </g>
      )}
      {shine && !dim && (
        <g clip-path={`url(#${id}c)`}>
          <g transform="rotate(22 60 66)">
            <rect class="crest-shine" x="-20" y="-30" width="30" height="200" fill={`url(#${id}s)`} />
          </g>
        </g>
      )}
      {division > 0 && (
        <g>
          <path d="M43 103 H77 L85 113 L77 123 H43 L35 113 Z" fill={`url(#${id}r)`} stroke={dark} stroke-width="2" stroke-linejoin="round" />
          {Array.from({ length: division }, (_, i) => (
            <rect key={i} x={60 - (division * 8 - 3) / 2 + i * 8} y="107.5" width="5" height="11" rx="1" fill={dark} />
          ))}
        </g>
      )}
    </svg>
  );
}
