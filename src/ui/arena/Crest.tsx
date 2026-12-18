/**
 * Rank crests as line drawings (Version 2 "Tinte"). One hexagon shield for every rank; what is added around it tells
 * the tier apart by silhouette: chevrons for strength, a second line, a ring, wings, a star. The line is drawn in the
 * violet of the arena (--c-arena) and grows stronger with the tier, the division shows as up to three dots at the bottom.
 */
import type { JSX } from 'preact';
import type { Division, TierKey } from '../../domain/arena/ranks';

interface Look {
  /** How strong the line is drawn, in per cent (the arena colour mixed with the background). */
  level: number;
  chevrons: number;
  inner?: boolean;
  ring?: boolean;
  wings?: boolean;
  star?: boolean;
  worn?: boolean;
}

const LOOK: Record<TierKey, Look> = {
  rost: { level: 40, chevrons: 1, worn: true },
  eisen: { level: 52, chevrons: 1 },
  bronze: { level: 62, chevrons: 2 },
  silber: { level: 72, chevrons: 2, inner: true },
  gold: { level: 82, chevrons: 3, inner: true },
  platin: { level: 90, chevrons: 3, inner: true, ring: true },
  titan: { level: 96, chevrons: 3, ring: true, wings: true },
  legende: { level: 100, chevrons: 0, ring: true, wings: true, star: true },
};

const HEX = 'M32 4L57 18V48L32 64L7 48V18Z';
const INNER = 'M32 10L52 21.2V45.2L32 58L12 45.2V21.2Z';
const RING = 'M32 1.9L58.7 16.9V49L32 66.1L5.3 49V16.9Z';
const WINGS = 'M7 18L1.5 8M57 18L62.5 8M7 26L2 19M57 26L62 19';
const STAR = 'M32 20L35.4 30.6L46 34L35.4 37.4L32 48L28.6 37.4L18 34L28.6 30.6Z';

/** Chevrons stacked in the middle of the shield, centred above the division dots. */
function chevrons(count: number): string {
  const top = 32 - ((count - 1) * 8 + 7) / 2;
  return Array.from({ length: count }, (_, i) => {
    const y = top + i * 8;
    return `M21 ${y + 7}L32 ${y}L43 ${y + 7}`;
  }).join('');
}

/** Strength of a tier in per cent (also used to colour rows of the ladder). */
export const tierLevel = (key: TierKey) => LOOK[key].level;

/** Even the lowest tier stays readable: the arena colour from 60 to 100 per cent. */
const strength = (level: number) => 60 + level * 0.4;

interface CrestProps {
  tier: TierKey;
  division?: Division;
  size?: number;
  /** Not reached yet: dashed and quiet. */
  dim?: boolean;
  /** Kept for older callers (the recap): the line crests do not shine. */
  shine?: boolean;
  label?: string;
  class?: string;
}

export function RankCrest({ tier, division = 0, size = 96, dim, label, class: extra }: CrestProps) {
  const look = LOOK[tier];
  const small = size < 34;
  const stroke = Math.max(1.4, Math.min(2.6, size / 46));
  const chev = small ? Math.min(2, look.chevrons) : look.chevrons;
  const filled = division > 0 ? 4 - division : 0;
  // Inline styles on purpose: the sign is used by the recap and the fight screens, which do not load arena.css.
  const style = {
    display: 'inline-block',
    flex: 'none',
    lineHeight: 0,
    width: `${size}px`,
    height: `${Math.round(size * 1.07)}px`,
    color: `color-mix(in srgb, var(--c-arena) ${strength(look.level)}%, var(--bg))`,
    opacity: dim ? 0.45 : undefined,
  } as JSX.CSSProperties;
  return (
    <span
      class={`crest crest-${tier}${dim ? ' dim' : ''}${extra ? ` ${extra}` : ''}`}
      style={style}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg
        viewBox="0 0 64 69"
        width="100%"
        height="100%"
        overflow="visible"
        fill="none"
        stroke="currentColor"
        stroke-width={stroke}
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-dasharray={dim ? '3 3' : undefined}
      >
        {look.ring && !small && <path d={RING} stroke-opacity="0.55" vector-effect="non-scaling-stroke" />}
        <path d={HEX} vector-effect="non-scaling-stroke" stroke-dasharray={look.worn ? '6 4' : undefined} />
        {look.inner && !small && <path d={INNER} stroke-opacity="0.55" vector-effect="non-scaling-stroke" />}
        {look.wings && !small && <path d={WINGS} stroke-opacity="0.55" vector-effect="non-scaling-stroke" />}
        {chev > 0 && <path d={chevrons(chev)} vector-effect="non-scaling-stroke" />}
        {look.star && <path d={STAR} vector-effect="non-scaling-stroke" />}
        {division > 0 && !small && (
          <g class="pips" stroke-width={stroke * 0.8}>
            {[26, 32, 38].map((x, i) => (
              <circle key={x} cx={x} cy={look.star ? 54 : 54.5} r="1.7" vector-effect="non-scaling-stroke" fill={i < filled ? 'currentColor' : 'none'} />
            ))}
          </g>
        )}
      </svg>
    </span>
  );
}
