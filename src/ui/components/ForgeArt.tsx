/**
 * Pictures of the Schmiede: the pieces on the shelves and the stage with hearth, anvil and hammer.
 * The 3D things come from scripts/render-art.mjs, shield and icons are the painted ones.
 */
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
const SOUNDS: Record<string, string> = {
  default: 'ic/metronome',
  'sound-arcade': 'smith/arcade',
  'sound-soft': 'ic/moon',
  'sound-forge': 'smith/anvil',
};

const art = (path: string) => `${import.meta.env.BASE_URL}art/${path}.webp`;
const ingotArt = (id: string) => art(`smith/ingot-${ACCENT_SWATCH[id] ? id.replace('accent-', '') : 'default'}`);
const flameArt = (id: string) => art(`smith/${id !== 'default' && FLAME_SWATCH[id] ? id : 'flame-default'}`);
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
  if (bench === 'title') {
    return (
      <svg viewBox="0 0 64 44" class="piece-art" aria-hidden="true">
        <path d="M14 4v8M50 4v8" stroke="#6d7c90" stroke-width="2" stroke-dasharray="2.500 2" />
        <image href={art('smith/plate')} x="3" y="12" width="58" height="24" />
        <text x="32" y="29" text-anchor="middle" class="plate-text" textLength={title && title.length > 9 ? 44 : undefined} lengthAdjust="spacingAndGlyphs">
          {title ?? '–'}
        </text>
      </svg>
    );
  }
  const src =
    bench === 'accent'
      ? ingotArt(id)
      : bench === 'flame'
        ? flameArt(id)
        : bench === 'confetti'
          ? art(`smith/${id !== 'default' && CONFETTI[id] ? id : 'confetti-default'}`)
          : bench === 'sound'
            ? art(SOUNDS[id] ?? SOUNDS.default!)
            : art('ic/shield');
  return <img class="piece-art" src={src} alt="" aria-hidden="true" draggable={false} />;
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
        <radialGradient id="fsSpot">
          <stop offset="0" stop-color="#fff" stop-opacity="0.16" />
          <stop offset="1" stop-color="#fff" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="fsFire">
          <stop offset="0" stop-color={flame} stop-opacity="0.55" />
          <stop offset="1" stop-color={flame} stop-opacity="0" />
        </radialGradient>
        <radialGradient id="fsHot">
          <stop offset="0" stop-color={accent} stop-opacity="0.7" />
          <stop offset="1" stop-color={accent} stop-opacity="0" />
        </radialGradient>
        <filter id="fsBlur" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>

      {/* Workshop painted with Dunkelkammer; the hearth in it sits where the drawn flames are */}
      <image href={`${import.meta.env.BASE_URL}art/forge.webp`} x="0" y="-48" width="390" height="293" preserveAspectRatio="none" />
      <circle class="fs-spot" cx={sx} cy={sy} r={sr} fill="url(#fsSpot)" />

      {/* Hearth */}
      <g class="fs-esse">
        <circle class="fs-fireglow" cx="84" cy="128" r="84" fill="url(#fsFire)" />
        <g class="fs-flame" transform="translate(84 152)">
          <image class="fs-flame-a" href={flameArt(look.flame)} x="-23" y="-62" width="46" height="65" />
        </g>
        <g class="fs-embers" fill={flame} transform="translate(12 -34)">
          <circle cx="60" cy="150" r="1.600" />
          <circle cx="80" cy="140" r="1.300" />
          <circle cx="70" cy="120" r="1.800" />
          <circle cx="88" cy="160" r="1.200" />
        </g>
        <ellipse cx="84" cy="206" rx="78" ry="9" fill={flame} opacity="0.14" />
      </g>

      {/* Title sign */}
      <g class="fs-sign">
        <path d="M186 0v15M300 0v15" stroke="#5d6c80" stroke-width="2" stroke-dasharray="3 2" />
        <image href={art('smith/sign')} x="166" y="14" width="154" height="36" />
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
              <image href={art('ic/shield')} x="-14" y="-15" width="28" height="28" opacity={held ? 1 : 0.2} />
            </g>
          );
        })}
      </g>

      {/* Anvil with the workpiece */}
      <g class="fs-anvil">
        <ellipse cx="228" cy="203" rx="52" ry="7" fill="#000" opacity="0.5" />
        <image href={art('smith/anvil')} x="140" y="104" width="160" height="104" />
        <circle class="fs-hot" cx="231" cy="110" r="56" fill="url(#fsHot)" />
        <image class="fs-piece" href={ingotArt(look.accent)} x="196" y="85" width="72" height="37" />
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
        <image href={art('smith/hammer')} x="256" y="108" width="56" height="96" />
      </g>
      <circle class="fs-flash" cx="234" cy="116" r="70" fill="url(#fsHot)" />
    </svg>
  );
}

const BENCH_ICON: Record<Bench, string> = {
  shield: 'ic/shield',
  accent: 'smith/ingot-default',
  flame: 'ic/flame',
  confetti: 'ic/sparkles',
  title: 'ic/medal',
  sound: 'ic/metronome',
};

export function BenchIcon({ bench, size = 30 }: { bench: Bench; size?: number }) {
  return <img class="bench-art" src={art(BENCH_ICON[bench])} width={size} height={size} alt="" aria-hidden="true" draggable={false} />;
}

export function LockGlyph({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7 10V8a5 5 0 0 1 10 0v2h2v11H5V10zm2.500 0h5V8a2.500 2.500 0 0 0-5 0z" />
    </svg>
  );
}
