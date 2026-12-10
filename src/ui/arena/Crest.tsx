/**
 * Rank crests, painted with Dunkelkammer. Each tier adds something (laurel, wings, crown, flames), so a higher
 * rank is recognisable by silhouette alone, not only by colour.
 */
import type { JSX } from 'preact';
import { TIERS, type Division, type TierKey } from '../../domain/arena/ranks';

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export function mix(a: string, b: string, t: number): string {
  const x = hex(a);
  const y = hex(b);
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

export const tierColor = (key: TierKey) => TIERS.find((t) => t.key === key)?.color ?? '#9aa4b0';

export const rankArt = (key: TierKey) => `${import.meta.env.BASE_URL}art/rank/${key}.webp`;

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
  const style = { width: `${size}px`, height: `${Math.round(size * 1.07)}px`, fontSize: `${Math.max(8, Math.round(size * 0.13))}px`, '--art': `url(${rankArt(tier)})`, '--tier': tierColor(tier) } as JSX.CSSProperties;
  return (
    <span
      class={`crest crest-${tier}${dim ? ' dim' : ''}${shine && !dim ? ' shine' : ''}${extra ? ` ${extra}` : ''}`}
      style={style}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <img src={rankArt(tier)} alt="" draggable={false} />
      {division > 0 && <b class="crest-div">{'I'.repeat(division)}</b>}
    </span>
  );
}
