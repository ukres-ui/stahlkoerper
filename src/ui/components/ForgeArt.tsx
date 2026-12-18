/**
 * Pictures of the Schmiede (Version 2 "Tinte"): the pieces on the shelves and the calm stage that shows the look
 * being tried on. Line symbols and small shapes in the text colour; only the colour swatches of the things that are
 * sold (app colour, flame) keep their own colour, and they get it from shop.css, not from here.
 */
import type { JSX } from 'preact';
import type { ShopSlot } from '../../domain/types';
import { appV2 } from '../../i18n/app.v2.de';
import { Icon, type IconName } from '../design/icons';

export type Bench = ShopSlot | 'shield';

/** "accent-steel" is the swatch "steel", "default" stays "default". */
const swatch = (id: string) => (id === 'default' ? 'default' : id.slice(id.indexOf('-') + 1));

type Shape = 'flake' | 'dot' | 'star' | 'heart';
const CONFETTI: Record<string, Shape> = {
  default: 'flake',
  'confetti-sparks': 'dot',
  'confetti-stars': 'star',
  'confetti-hearts': 'heart',
  'confetti-gold': 'flake',
};
const SOUND_ICON: Record<string, IconName> = {
  default: 'metronome',
  'sound-arcade': 'play',
  'sound-soft': 'moon',
  'sound-forge': 'volume',
};

const STAR = 'M0-6l1.800 3.600 4 .6-2.900 2.800.7 4L0 3.100-3.600 5l.7-4-2.900-2.800 4-.6z';
const HEART = 'M0 5C-8-1-6-6-2.500-6-1-6 0-4.500 0-3.500 0-4.500 1-6 2.500-6 6-6 8-1 0 5z';
/** Quiet steps of the text colour instead of a colour per piece. */
const SHADE = [1, 0.65, 0.4, 0.8];

function Bit({ shape, x, y, r = 0, s = 1, shade }: { shape: Shape; x: number; y: number; r?: number; s?: number; shade: number }) {
  const t = `translate(${x} ${y}) rotate(${r}) scale(${s})`;
  if (shape === 'dot') return <circle transform={t} r="3.2" fill="currentColor" opacity={shade} />;
  if (shape === 'star') return <path transform={t} d={STAR} fill="currentColor" opacity={shade} />;
  if (shape === 'heart') return <path transform={t} d={HEART} fill="currentColor" opacity={shade} />;
  return <rect transform={t} x="-2.500" y="-4.500" width="5" height="9" rx="0.8" fill="currentColor" opacity={shade} />;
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
  const shape = CONFETTI[id] ?? CONFETTI.default!;
  return (
    <>
      {BITS.slice(0, count).map(([x, y, r, s], i) => (
        <g key={i} class="bit" style={{ '--i': i } as JSX.CSSProperties}>
          <Bit shape={shape} shade={SHADE[i % SHADE.length]!} x={x * spread} y={y * spread} r={r} s={s * (spread > 1 ? 1.5 : 1)} />
        </g>
      ))}
    </>
  );
}

/** One piece as it stands on a shelf. */
export function PieceArt({ id, bench, title }: { id: string; bench: Bench; title?: string }) {
  if (bench === 'accent') return <span class="piece-art sw" data-ac={swatch(id)} aria-hidden="true" />;
  if (bench === 'flame') {
    return (
      <span class="piece-art sw-flame" data-fl={swatch(id)} aria-hidden="true">
        <Icon name="flame" size={36} />
      </span>
    );
  }
  if (bench === 'confetti') {
    return (
      <svg viewBox="-34 -28 68 56" class="piece-art" aria-hidden="true">
        <ConfettiBits id={id} spread={1} count={7} />
      </svg>
    );
  }
  if (bench === 'title') {
    return (
      <span class="piece-art title-plate" aria-hidden="true">
        {title ?? '–'}
      </span>
    );
  }
  return (
    <span class="piece-art" aria-hidden="true">
      <Icon name={bench === 'sound' ? (SOUND_ICON[id] ?? 'volume') : 'shield'} size={34} />
    </span>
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

/**
 * The stage: a quiet preview of what is being tried on. The app colour shows as a swatch with a sample button, the flame in
 * its colour, the confetti as a few shapes, the title as a line of text, the sound as a symbol, the shields as a row.
 */
export function ForgeScene({ look, focus }: { look: StageLook; focus: Bench }) {
  return (
    <div class="forge-scene" data-focus={focus} aria-hidden="true">
      {focus === 'accent' && (
        <div class="fs-accent" data-ac={swatch(look.accent)}>
          <span class="fs-ring sw" />
          <span class="fs-sample">
            <span class="fs-pill">{appV2.shop.sample}</span>
            <i class="fs-line">
              <b />
            </i>
          </span>
        </div>
      )}
      {focus === 'flame' && (
        <span class="fs-flame sw-flame" data-fl={swatch(look.flame)}>
          <Icon name="flame" size={84} />
        </span>
      )}
      {focus === 'confetti' && (
        <svg class="fs-bits" viewBox="-62 -42 124 84">
          <ConfettiBits id={look.confetti} spread={1.8} />
        </svg>
      )}
      {focus === 'title' && <p class={`fs-title${look.title ? '' : ' none'}`}>{look.title ?? look.noTitle}</p>}
      {focus === 'sound' && (
        <span class="fs-sound">
          <Icon name={SOUND_ICON[look.sound] ?? 'volume'} size={72} />
        </span>
      )}
      {focus === 'shield' && (
        <ul class="fs-shields">
          {Array.from({ length: look.shieldSlots }, (_, i) => (
            <li key={i} class={i < look.shields ? 'held' : ''}>
              <Icon name="shield" size={52} />
              <span>{i < look.shields ? appV2.shop.shieldHeld : appV2.shop.shieldEmpty}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const BENCH_ICON: Record<Bench, IconName> = {
  shield: 'shield',
  accent: 'target',
  flame: 'flame',
  confetti: 'sparkles',
  title: 'medal',
  sound: 'volume',
};

export function BenchIcon({ bench, size = 24 }: { bench: Bench; size?: number }) {
  return <Icon name={BENCH_ICON[bench]} size={size} />;
}

export function LockGlyph({ size = 14 }: { size?: number }) {
  return <Icon name="lock" size={size} />;
}
