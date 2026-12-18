/** The level as a thin ring: how far you are to the next level, with the level number in the middle. */
import { duV2 } from '../../i18n/du.v2.de';

export function LevelRing({ level, ratio, size = 72 }: { level: number; ratio: number; size?: number }) {
  const share = Math.min(1, Math.max(0, ratio));
  return (
    <span class="lvl-ring" style={{ width: `${size}px`, height: `${size}px` }} role="img" aria-label={duV2.ringLabel(level, Math.round(share * 100))}>
      <svg viewBox="0 0 72 72" aria-hidden="true">
        <circle class="track" cx="36" cy="36" r="32" />
        <circle class="arc" cx="36" cy="36" r="32" pathLength="100" style={{ strokeDasharray: `${Math.max(1.5, share * 100)} 100` }} />
      </svg>
      <b class="display">{level}</b>
    </span>
  );
}
