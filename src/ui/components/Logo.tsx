/**
 * The app mark "S im Ring": a hairline circle and an S made of two round strokes (two oval bowls on top of each other).
 * Only `currentColor`, no fill, no glow. Both parts are single strokes with `pathLength=1`, so with `animated` they
 * draw themselves like ink (see `.logo.ink` in design/story.css). Without `animated` it simply stands there, finished.
 */
import '../design/story.css';

export function Logo({ size = 40, animated }: { size?: number; animated?: boolean }) {
  return (
    <svg
      class={`logo${animated ? ' ink' : ''}`}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {/* Starts at the top and runs clockwise. */}
      <circle class="logo-ring" cx="24" cy="24" r="21" pathLength={1} stroke-width="1.8" transform="rotate(-90 24 24)" />
      {/* From the upper end over the top bowl, through the middle, round the bottom bowl to the lower end. */}
      <path class="logo-s" d="M29.66 12.9A8 6.5 0 1 0 24 24A8 6.5 0 1 1 18.34 35.1" pathLength={1} stroke-width="3.4" />
    </svg>
  );
}
