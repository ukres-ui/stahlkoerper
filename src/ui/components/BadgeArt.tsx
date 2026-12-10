/** Generated medal graphics: an octagonal forged coin per badge. */
import type { BadgeDef, BadgeGroup } from '../../domain/badges';
import { Icon, type IconName } from '../design/icons';

const GROUP_ICON: Record<BadgeGroup, IconName> = {
  record: 'trophy',
  milestone: 'flag',
  volume: 'dumbbell',
  streak: 'flame',
  workouts: 'medal',
  core: 'target',
  endurance: 'run',
  nutrition: 'food',
  consistency: 'calendar',
  technique: 'camera',
  explorer: 'sparkles',
};

const OCTAGON = '30,4 70,4 96,30 96,70 70,96 30,96 4,70 4,30';
const INNER = '33,12 67,12 88,33 88,67 67,88 33,88 12,67 12,33';

export function BadgeArt({ badge, locked, size = 72 }: { badge: BadgeDef; locked?: boolean; size?: number }) {
  const tone = locked ? 'locked' : badge.tier;
  const id = `badge-grad-${tone}`;
  return (
    <svg class={`badge-art ${tone}`} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="var(--badge-light)" />
          <stop offset="0.5" stop-color="var(--badge-mid)" />
          <stop offset="1" stop-color="var(--badge-dark)" />
        </linearGradient>
      </defs>
      <polygon points={OCTAGON} fill={`url(#${id})`} />
      <polygon points={INNER} fill="var(--bg-deep)" opacity="0.82" />
      <polygon points={INNER} fill="none" stroke="var(--badge-light)" stroke-width="1.5" />
      <g style={{ color: 'var(--badge-light)' }}>
        {badge.family === 'mile' ? (
          <text x="50" y="62" text-anchor="middle" class="badge-number">
            {badge.threshold}
          </text>
        ) : locked ? (
          <g transform="translate(28 28)">
            <Icon name="lock" size={44} />
          </g>
        ) : (
          // The painted picture as an SVG image: an <img> would not show up inside the drawing.
          <image href={`${import.meta.env.BASE_URL}art/ic/${GROUP_ICON[badge.group]}.webp`} x="22" y="22" width="56" height="56" />
        )}
      </g>
    </svg>
  );
}
