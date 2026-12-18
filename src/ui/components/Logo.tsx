/**
 * The app mark: a progress ring (thin track, a thicker arc that has nearly come round, a dot at its end) and an S
 * painted as one brush stroke. Only `currentColor`, no glow. With `animated` the arc and then the S draw themselves
 * like ink (see `.logo.ink` in design/story.css); without it the mark simply stands there, finished.
 * The geometry is generated, see scripts/make-logo.mjs.
 */
import { useRef } from 'preact/hooks';
import '../design/story.css';
import { LOGO_ARC, LOGO_ARC_WIDTH, LOGO_DOT, LOGO_DOT_R, LOGO_RING, LOGO_S, LOGO_S_CENTRE, LOGO_TRACK_OPACITY, LOGO_TRACK_WIDTH } from './logo-art';

let counter = 0;

export function Logo({ size = 40, animated }: { size?: number; animated?: boolean }) {
  const ref = useRef<string>();
  if (!ref.current) ref.current = `logo-mask-${++counter}`;
  const id = ref.current;
  return (
    <svg class={`logo${animated ? ' ink' : ''}`} width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true">
      <defs>
        {/* The brush S is revealed along its centre line, so it can be drawn like ink. */}
        <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="48" height="48">
          <path class="logo-reveal" d={LOGO_S_CENTRE} stroke="white" stroke-width="9" pathLength={1} />
        </mask>
      </defs>
      <circle class="logo-track" cx="24" cy="24" r={LOGO_RING} stroke-width={LOGO_TRACK_WIDTH} stroke-opacity={LOGO_TRACK_OPACITY} />
      <path class="logo-ring" d={LOGO_ARC} stroke-width={LOGO_ARC_WIDTH} pathLength={1} />
      <circle class="logo-dot" cx={LOGO_DOT[0]} cy={LOGO_DOT[1]} r={LOGO_DOT_R} fill="currentColor" stroke="none" />
      <path class="logo-s" d={LOGO_S} fill="currentColor" stroke="none" mask={`url(#${id})`} />
    </svg>
  );
}
