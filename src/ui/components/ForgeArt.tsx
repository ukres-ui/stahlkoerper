/**
 * Pictures of the Schmiede (Version 2 "Tinte"): small pieces for the grid and the big try-on of the sheet. Line symbols and
 * small shapes in the text colour; only the colour swatches of the things that are sold (app colour, flame) keep their own
 * colour, and they get it from shop.css (`data-ac`, `data-fl`), not from here.
 */
import { benchOf, type Bench } from '../../domain/shop-collection';
import { itemById } from '../../domain/shop';
import { shopV3 as text } from '../../i18n/shop.v3.de';
import { Icon, type IconName } from '../design/icons';

export type { Bench };

/** "accent-steel" is the swatch "steel", "default" stays "default". */
export const swatch = (id: string) => (id === 'default' ? 'default' : id.slice(id.indexOf('-') + 1));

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
/** Titles are told apart by a small symbol; the name stands under it. */
const TITLE_ICON: Record<string, IconName> = {
  'title-smith': 'dumbbell',
  'title-ironfist': 'shield',
  'title-unstoppable': 'bolt',
  'title-legend': 'trophy',
  'title-rookie': 'person',
  'title-grinder': 'repeat',
  'title-steelbody': 'body',
  'title-machine': 'timer',
  'title-master': 'sparkles',
  'title-myth': 'star',
};
export const BENCH_ICON: Record<Bench, IconName> = {
  shield: 'shield',
  accent: 'sun',
  flame: 'flame',
  confetti: 'sparkles',
  title: 'medal',
  sound: 'volume',
};

const STAR = 'M0-6l1.800 3.600 4 .6-2.900 2.800.7 4L0 3.100-3.600 5l.7-4-2.900-2.800 4-.6z';
const HEART = 'M0 5C-8-1-6-6-2.500-6-1-6 0-4.500 0-3.500 0-4.500 1-6 2.500-6 6-6 8-1 0 5z';
/** Quiet steps of the text colour instead of a colour per piece. */
const SHADE = [1, 0.65, 0.4, 0.8];

function Bit({
  shape,
  x,
  y,
  r = 0,
  s = 1,
  shade,
}: {
  shape: Shape;
  x: number;
  y: number;
  r?: number;
  s?: number;
  shade: number;
}) {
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
        <g key={i}>
          <Bit
            shape={shape}
            shade={SHADE[i % SHADE.length]!}
            x={x * spread}
            y={y * spread}
            r={r}
            s={s * (spread > 1 ? 1.5 : 1)}
          />
        </g>
      ))}
    </>
  );
}

/** One thing as it stands in the grid, in the collection and in the recipes. */
export function ItemArt({ id, size = 'm' }: { id: string; size?: 's' | 'm' }) {
  const item = itemById(id);
  const bench = item ? benchOf(item) : 'shield';
  const small = size === 's';
  if (bench === 'accent')
    return <span class={`item-art sw${small ? ' s' : ''}`} data-ac={swatch(id)} aria-hidden="true" />;
  if (bench === 'flame') {
    return (
      <span class="item-art sw-flame" data-fl={swatch(id)} aria-hidden="true">
        <Icon name="flame" size={small ? 26 : 36} filled />
      </span>
    );
  }
  if (bench === 'confetti') {
    return (
      <svg viewBox="-34 -28 68 56" class={`item-art bits${small ? ' s' : ''}`} aria-hidden="true">
        <ConfettiBits id={id} spread={1} count={7} />
      </svg>
    );
  }
  if (bench === 'title') {
    return (
      <span class="item-art" aria-hidden="true">
        <Icon name={TITLE_ICON[id] ?? 'medal'} size={small ? 24 : 32} />
      </span>
    );
  }
  return (
    <span class="item-art" aria-hidden="true">
      <Icon name={bench === 'sound' ? (SOUND_ICON[id] ?? 'volume') : 'shield'} size={small ? 24 : 34} />
    </span>
  );
}

/** The big try-on of the sheet: the thing at a size where you can judge it. */
export function Preview({
  id,
  name,
  shields = 0,
  shieldSlots = 3,
}: {
  id: string;
  name: string;
  shields?: number;
  shieldSlots?: number;
}) {
  const item = itemById(id);
  const bench = item ? benchOf(item) : 'shield';
  return (
    <div class="preview" data-bench={bench} aria-hidden="true">
      {bench === 'accent' && (
        <div class="pv-accent" data-ac={swatch(id)}>
          <span class="pv-ring sw" />
          <span class="pv-sample">
            <span class="pv-pill">{text.sheet.sample}</span>
            <i class="pv-line">
              <b />
            </i>
          </span>
        </div>
      )}
      {bench === 'flame' && (
        <span class="pv-flame sw-flame" data-fl={swatch(id)}>
          <Icon name="flame" size={88} filled />
        </span>
      )}
      {bench === 'confetti' && (
        <svg class="pv-bits" viewBox="-62 -42 124 84">
          <ConfettiBits id={id} spread={1.8} />
        </svg>
      )}
      {bench === 'title' && <p class="pv-title">{name}</p>}
      {bench === 'sound' && (
        <span class="pv-sound">
          <Icon name={SOUND_ICON[id] ?? 'volume'} size={72} />
        </span>
      )}
      {bench === 'shield' && (
        <ul class="pv-shields">
          {Array.from({ length: shieldSlots }, (_, i) => (
            <li key={i} class={i < shields ? 'held' : ''}>
              <Icon name="shield" size={52} filled={i < shields} />
              <span>{i < shields ? text.sheet.heldShield : text.sheet.emptyShield}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function BenchIcon({ bench, size = 24 }: { bench: Bench; size?: number }) {
  return <Icon name={BENCH_ICON[bench]} size={size} />;
}
