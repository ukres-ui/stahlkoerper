/** Drawings of the Schmiede: the pieces on the shelves and the stage with hearth, anvil and hammer. All own SVG. */
import type { JSX } from 'preact';
import type { ShopSlot } from '../../domain/types';

export type Bench = ShopSlot | 'shield';

/** Colours of the looks. They mirror the tokens in shop.css (accent, flame) and fx/confetti.ts. */
export const ACCENT_SWATCH: Record<string, string> = {
  default: '#ff6b3d',
  'accent-steel': '#5aa9ee',
  'accent-mint': '#3fd9a4',
  'accent-violet': '#a98bff',
  'accent-rose': '#ff6fa5',
  'accent-gold': '#f2c14e',
};
export const FLAME_SWATCH: Record<string, string> = {
  default: '#ffa15c',
  'flame-blue': '#4aa8ff',
  'flame-green': '#4fe08a',
  'flame-violet': '#b48cff',
  'flame-white': '#f4f8ff',
};
const CONFETTI: Record<string, { colors: string[]; shape: 'flake' | 'dot' | 'star' | 'heart' }> = {
  default: { colors: ['#ff6b3d', '#f4c257', '#74b4ec', '#eef2f7', '#4fcf9a'], shape: 'flake' },
  'confetti-sparks': { colors: ['#ff6b3d', '#ffa15c', '#ffd27a', '#fff1c9'], shape: 'dot' },
  'confetti-stars': { colors: ['#ffd447', '#fff2a8', '#ffb347', '#ffffff'], shape: 'star' },
  'confetti-hearts': { colors: ['#ff6fa5', '#ff9cc2', '#ff4d8d', '#ffd1e3'], shape: 'heart' },
  'confetti-gold': { colors: ['#f2c14e', '#ffd981', '#c99a1f', '#fff4cf'], shape: 'flake' },
};
const WAVES: Record<string, string> = {
  default: 'M9 24h7l4-9 6 18 6-13 4 4h11',
  'sound-arcade': 'M8 29h7V17h8v15h8V19h8v10h9',
  'sound-soft': 'M8 24c4.500-11 9-11 13.500 0s9 11 13.500 0c2-5 5-7 12-3',
  'sound-forge': 'M8 25h5l3-17 5 31 5-22 4 14 4-9 3 5h10',
};

const FLAME_OUT = 'M0-78c4 16 24 26 24 50a24 24 0 0 1-48 0c0-11 5-18 11-23 1 8 4 13 9 15C-5-50-3-66 0-78z';
const SHIELD = 'M0-14l12 5v8c0 8-5 14-12 17-7-3-12-9-12-17v-8z';
const STAR = 'M0-6l1.800 3.600 4 .6-2.900 2.800.7 4L0 3.100-3.600 5l.7-4-2.900-2.800 4-.6z';
const HEART = 'M0 5C-8-1-6-6-2.500-6-1-6 0-4.500 0-3.500 0-4.500 1-6 2.500-6 6-6 8-1 0 5z';

function Bit({ shape, color, x, y, r = 0, s = 1 }: { shape: 'flake' | 'dot' | 'star' | 'heart'; color: string; x: number; y: number; r?: number; s?: number }) {
  const t = `translate(${x} ${y}) rotate(${r}) scale(${s})`;
  if (shape === 'dot') return <circle transform={t} r="3.2" fill={color} />;
  if (shape === 'star') return <path transform={t} d={STAR} fill={color} />;
  if (shape === 'heart') return <path transform={t} d={HEART} fill={color} />;
  return <rect transform={t} x="-2.500" y="-4.500" width="5" height="9" rx="0.8" fill={color} />;
}

const BITS: readonly (readonly [x: number, y: number, r: number, s: number])[] = [
  [-22, 6, -30, 1],
  [-12, -12, 20, 1.15],
  [0, 2, 0, 1.3],
  [12, -14, 40, 1],
  [22, 4, -15, 1.1],
  [-4, -24, 60, 0.9],
  [8, 16, 25, 0.9],
  [-16, 18, -50, 0.85],
  [24, -22, 10, 0.8],
];

export function ConfettiBits({ id, spread = 1, count = 9 }: { id: string; spread?: number; count?: number }) {
  const look = CONFETTI[id] ?? CONFETTI.default!;
  return (
    <>
      {BITS.slice(0, count).map(([x, y, r, s], i) => (
        <g key={i} class="bit" style={{ '--i': i } as JSX.CSSProperties}>
          <Bit shape={look.shape} color={look.colors[i % look.colors.length]!} x={x * spread} y={y * spread} r={r} s={s * (spread > 1 ? 1.5 : 1)} />
        </g>
      ))}
    </>
  );
}

/** One piece as it stands on a shelf. */
export function PieceArt({ id, bench, title }: { id: string; bench: Bench; title?: string }) {
  if (bench === 'accent') {
    const c = ACCENT_SWATCH[id] ?? ACCENT_SWATCH.default!;
    return (
      <svg viewBox="0 0 64 44" class="piece-art" aria-hidden="true">
        <ellipse cx="32" cy="39" rx="26" ry="4" fill={c} opacity="0.28" />
        <path d="M7 22h50l-6 16H13z" fill={c} />
        <path d="M7 22h50l-6 16H13z" fill="#000" opacity="0.28" />
        <path d="M15 10h34l8 12H7z" fill={c} />
        <path d="M17 12h30l1.500 2.500H15.500z" fill="#fff" opacity="0.55" />
      </svg>
    );
  }
  if (bench === 'flame') {
    const c = FLAME_SWATCH[id] ?? FLAME_SWATCH.default!;
    return (
      <svg viewBox="0 0 64 44" class="piece-art" aria-hidden="true">
        <ellipse cx="32" cy="40" rx="16" ry="3" fill={c} opacity="0.35" />
        <g transform="translate(32 41) scale(0.5)">
          <path d={FLAME_OUT} fill={c} />
          <path d={FLAME_OUT} transform="translate(0 -3) scale(0.56)" fill="#fff" opacity="0.6" />
        </g>
      </svg>
    );
  }
  if (bench === 'confetti') {
    return (
      <svg viewBox="0 0 64 44" class="piece-art" aria-hidden="true">
        <g transform="translate(32 25) scale(0.82)">
          <ConfettiBits id={id} count={7} />
        </g>
      </svg>
    );
  }
  if (bench === 'title') {
    return (
      <svg viewBox="0 0 64 44" class="piece-art" aria-hidden="true">
        <path d="M14 4v8M50 4v8" stroke="#6d7c90" stroke-width="2" stroke-dasharray="2.500 2" />
        <rect x="3" y="12" width="58" height="24" rx="3" fill="#2a323f" stroke="#55647a" />
        <circle cx="8" cy="17" r="1.300" fill="#8796ab" />
        <circle cx="56" cy="17" r="1.300" fill="#8796ab" />
        <text x="32" y="29" text-anchor="middle" class="plate-text" textLength={title && title.length > 9 ? 48 : undefined} lengthAdjust="spacingAndGlyphs">
          {title ?? '–'}
        </text>
      </svg>
    );
  }
  if (bench === 'sound') {
    return (
      <svg viewBox="0 0 64 44" class="piece-art" aria-hidden="true">
        <rect x="6" y="6" width="52" height="32" rx="6" fill="#222b37" stroke="#3d4a5c" />
        <path d={WAVES[id] ?? WAVES.default} transform="translate(4 -2)" fill="none" stroke="#74b4ec" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 44" class="piece-art" aria-hidden="true">
      <g transform="translate(32 21) scale(1.25)">
        <path d={SHIELD} fill="#74b4ec" />
        <path d="M0-14l12 5v8c0 8-5 14-12 17z" fill="#000" opacity="0.2" />
        <path d="M-5 0l3.500 3.500L5-3.500" fill="none" stroke="#0d1620" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round" />
      </g>
    </svg>
  );
}

export interface StageLook {
  accent: string;
  flame: string;
  confetti: string;
  sound: string;
  title?: string;
  noTitle: string;
  shields: number;
  shieldSlots: number;
}

const SPOT: Record<Bench, readonly [number, number, number]> = {
  flame: [72, 150, 78],
  accent: [232, 120, 74],
  title: [243, 32, 82],
  shield: [346, 96, 54],
  confetti: [230, 82, 70],
  sound: [262, 112, 76],
};

/**
 * The stage: hearth with the streak flame, anvil with the workpiece in the app colour, the title as a sign,
 * the shields on the wall. Always dark, also in the light theme: a forge is lit by its fire.
 */
export function ForgeScene({ look, focus }: { look: StageLook; focus: Bench }) {
  const accent = ACCENT_SWATCH[look.accent] ?? ACCENT_SWATCH.default!;
  const flame = FLAME_SWATCH[look.flame] ?? FLAME_SWATCH.default!;
  const [sx, sy, sr] = SPOT[focus];
  return (
    <svg class="forge-scene" viewBox="0 0 390 236" data-focus={focus} aria-hidden="true">
      <defs>
        <linearGradient id="fsSteel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#7c8da3" />
          <stop offset="0.25" stop-color="#4b596c" />
          <stop offset="1" stop-color="#1f2630" />
        </linearGradient>
        <radialGradient id="fsSpot">
          <stop offset="0" stop-color="#fff" stop-opacity="0.16" />
          <stop offset="1" stop-color="#fff" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="fsFire">
          <stop offset="0" stop-color={flame} stop-opacity="0.55" />
          <stop offset="1" stop-color={flame} stop-opacity="0" />
        </radialGradient>
        <linearGradient id="fsCore" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fff" stop-opacity="0.45" />
          <stop offset="1" stop-color="#000" stop-opacity="0.25" />
        </linearGradient>
        <radialGradient id="fsHot">
          <stop offset="0" stop-color={accent} stop-opacity="0.7" />
          <stop offset="1" stop-color={accent} stop-opacity="0" />
        </radialGradient>
        <pattern id="fsBrick" width="46" height="24" patternUnits="userSpaceOnUse">
          <path d="M0 0h46M0 12h46M12 0v12M35 12v12" stroke="#fff" stroke-opacity="0.035" stroke-width="1" fill="none" />
        </pattern>
        <filter id="fsBlur" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>

      <rect width="390" height="200" fill="url(#fsBrick)" />
      <rect y="200" width="390" height="36" fill="#080a0e" />
      <path d="M0 200h390" stroke="#2a3441" />
      <circle class="fs-spot" cx={sx} cy={sy} r={sr} fill="url(#fsSpot)" />

      {/* Hearth */}
      <g class="fs-esse">
        <circle class="fs-fireglow" cx="72" cy="160" r="96" fill="url(#fsFire)" />
        <path d="M24 0h96l-8 56H32z" fill="#171d26" stroke="#2b3644" />
        <rect x="18" y="56" width="108" height="144" rx="3" fill="#1c232d" stroke="#2b3644" />
        <path d="M18 92h18M108 92h18M18 128h14M112 128h14M18 164h16M110 164h16M54 56v14M90 56v14" stroke="#2b3644" />
        <path d="M38 190v-70a34 34 0 0 1 68 0v70z" fill="#05070a" />
        <path d="M38 190v-70a34 34 0 0 1 68 0v70" fill="none" stroke="#3a4658" stroke-width="2" />
        <ellipse cx="72" cy="186" rx="30" ry="12" fill={flame} opacity="0.4" filter="url(#fsBlur)" />
        <g class="fs-flame" transform="translate(72 190)">
          <g class="fs-flame-a">
            <path d={FLAME_OUT} transform="scale(0.98)" fill={flame} />
          </g>
          <g class="fs-flame-b">
            <path d={FLAME_OUT} transform="translate(0 -2) scale(0.62)" fill="#fff" opacity="0.45" />
            <path d={FLAME_OUT} transform="translate(0 -3) scale(0.34)" fill="#fff" opacity="0.85" />
          </g>
        </g>
        <g fill="#2c1a12">
          <circle cx="54" cy="190" r="7" />
          <circle cx="68" cy="192" r="8" />
          <circle cx="84" cy="191" r="7" />
          <circle cx="95" cy="192" r="5" />
        </g>
        <g fill={flame} opacity="0.9">
          <circle cx="58" cy="188" r="1.600" />
          <circle cx="72" cy="190" r="2" />
          <circle cx="86" cy="188" r="1.500" />
        </g>
        <rect x="30" y="194" width="84" height="8" rx="1.500" fill="#2e3947" />
        <g class="fs-embers" fill={flame}>
          <circle cx="60" cy="150" r="1.600" />
          <circle cx="80" cy="140" r="1.300" />
          <circle cx="70" cy="120" r="1.800" />
          <circle cx="88" cy="160" r="1.200" />
        </g>
        <ellipse cx="72" cy="212" rx="78" ry="9" fill={flame} opacity="0.14" />
      </g>

      {/* Title sign */}
      <g class="fs-sign">
        <path d="M186 0v15M300 0v15" stroke="#5d6c80" stroke-width="2" stroke-dasharray="3 2" />
        <rect x="166" y="14" width="154" height="36" rx="3" fill="#252d39" stroke="#55647a" stroke-width="1.500" />
        <rect x="170" y="18" width="146" height="28" rx="2" fill="none" stroke="#000" stroke-opacity="0.35" />
        <circle cx="174" cy="22" r="1.800" fill="#8796ab" />
        <circle cx="312" cy="22" r="1.800" fill="#8796ab" />
        <circle cx="174" cy="42" r="1.800" fill="#8796ab" />
        <circle cx="312" cy="42" r="1.800" fill="#8796ab" />
        <text x="243" y="39" text-anchor="middle" class={`sign-text${look.title ? '' : ' none'}`}>
          {look.title ?? look.noTitle}
        </text>
      </g>

      {/* Shields on the wall */}
      <g class="fs-shields">
        <path d="M312 70h68" stroke="#3d4a5c" stroke-width="3" stroke-linecap="round" />
        {Array.from({ length: look.shieldSlots }, (_, i) => {
          const x = 322 + i * 24;
          const held = i < look.shields;
          return (
            <g key={i} transform={`translate(${x} 92)`} class={held ? 'held' : ''}>
              <path d="M0-22v8" stroke="#5d6c80" stroke-width="1.500" />
              <path d={SHIELD} transform="scale(0.8)" fill={held ? '#74b4ec' : 'none'} stroke={held ? '#b9dcf8' : '#3d4a5c'} stroke-width="1.500" stroke-dasharray={held ? undefined : '3 3'} />
              {held && <path d="M0-11v22" stroke="#0d1620" stroke-opacity="0.35" stroke-width="1.500" />}
            </g>
          );
        })}
      </g>

      {/* Anvil with the workpiece */}
      <g class="fs-anvil">
        <ellipse cx="228" cy="204" rx="62" ry="7" fill="#000" opacity="0.5" />
        <path d="M198 172h60l5 30h-70z" fill="#3a2a1f" />
        <path d="M206 178v20M222 176v24M240 177v22M251 180v16" stroke="#241811" stroke-width="1.500" />
        <ellipse cx="228" cy="172" rx="30" ry="5" fill="#4d3929" />
        <path
          d="M146 127c14-6 24-6 32-6h110v13h-26c-12 2-16 11-16 21v4h16v13h-68v-13h16v-4c0-11-10-20-32-21-12 0-24-3-32-7z"
          fill="url(#fsSteel)"
          stroke="#10141a"
        />
        <path d="M180 122.500h107" stroke="#c5d2e2" stroke-opacity="0.75" stroke-width="1.500" stroke-linecap="round" />
        <circle class="fs-hot" cx="231" cy="110" r="56" fill="url(#fsHot)" />
        <g class="fs-piece">
          <path d="M186 120.500l9-15h70l11 15z" fill={accent} />
          <path d="M186 120.500l9-15h70l11 15z" fill="url(#fsCore)" />
          <path d="M198 107.500h64l1.500 2.500h-67z" fill="#fff" opacity="0.7" />
        </g>
      </g>

      {/* Sound rings */}
      <g class="fs-rings" fill="none" stroke="#9fd0fb" stroke-width="2.500" stroke-linecap="round">
        <path d="M292 100a16 16 0 0 1 0 26" />
        <path d="M301 92a27 27 0 0 1 0 42" />
        <path d="M310 84a38 38 0 0 1 0 58" />
      </g>

      {/* Confetti of the chosen kind */}
      <g class="fs-bits" transform="translate(230 88)">
        <ConfettiBits id={look.confetti} spread={1.800} />
      </g>

      {/* Hammer, resting against the block until something is forged */}
      <g class="fs-hammer">
        <path d="M300 196l-14-62" stroke="#6b4a33" stroke-width="6" stroke-linecap="round" />
        <path d="M300 196l-14-62" stroke="#8a6447" stroke-width="2" stroke-linecap="round" transform="translate(-1.500 0)" />
        <path d="M266 128l36-8 4 17-36 8z" fill="url(#fsSteel)" stroke="#10141a" />
        <path d="M268 129.500l33-7.300" stroke="#c5d2e2" stroke-opacity="0.6" stroke-width="1.500" />
      </g>
      <circle class="fs-flash" cx="234" cy="116" r="70" fill="url(#fsHot)" />
    </svg>
  );
}

const BENCH_ICON: Record<Bench, JSX.Element> = {
  shield: <path d="M12 3l7.500 3v5.500c0 4.500-3 8-7.500 9.500-4.500-1.500-7.500-5-7.500-9.500V6z" />,
  accent: <path d="M7 6h10l4 6-3 7H6l-3-7z" />,
  flame: <path d="M12 2.500c1 4.500 6.500 6 6.500 12a6.500 6.500 0 0 1-13 0c0-2.800 1.300-4.500 2.800-5.600.2 2.200 1 3.400 2.400 3.900C10.500 9.500 11.300 6 12 2.500z" />,
  confetti: <path d="M12 3l1.600 4.400L18 9l-4.400 1.600L12 15l-1.600-4.400L6 9l4.400-1.600zM5 14l.9 2.100L8 17l-2.100.9L5 20l-.9-2.100L2 17l2.100-.9zM19 13.500l.8 1.700 1.700.8-1.700.8-.8 1.700-.8-1.700-1.700-.8 1.700-.8z" />,
  title: <path d="M3 8h18v10H3zM6 8V4M18 8V4M7 12.500h10M9 15h6" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" />,
  sound: <path d="M3 13h3l2.500-6 3.500 12 3-9 2 3h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />,
};

export function BenchIcon({ bench, size = 22 }: { bench: Bench; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {BENCH_ICON[bench]}
    </svg>
  );
}

export function LockGlyph({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7 10V8a5 5 0 0 1 10 0v2h2v11H5V10zm2.500 0h5V8a2.500 2.500 0 0 0-5 0z" />
    </svg>
  );
}
