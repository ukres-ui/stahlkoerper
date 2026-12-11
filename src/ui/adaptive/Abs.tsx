/** Six plates that heat up with the sixpack level. */
import { useId } from 'preact/hooks';

/** Left half of the abs, top to bottom; the right half is the mirror image. */
const SEGMENTS = [
  'M13 7 Q29 2 46 8 L46 41 Q29 47 9 42 Q6 22 13 7 Z',
  'M10 51 Q28 47 46 52 L46 86 Q30 92 13 87 Q9 70 10 51 Z',
  'M15 96 Q30 93 46 97 L46 137 Q33 140 26 131 Q16 115 15 96 Z',
];

/** `ignite` lets the hot plates flare up one after the other. */
export function Abs({ progress, label, ignite }: { progress: number; label: string; ignite?: boolean }) {
  const uid = useId();
  // Order of filling: top left, top right, then downwards.
  const fillOf = (i: number) => Math.min(1, Math.max(0, progress * 6 - i));
  return (
    <svg class={ignite ? 'six-abs ignite' : 'six-abs'} viewBox="0 0 100 144" role="img" aria-label={label}>
      {SEGMENTS.flatMap((d, row) =>
        [0, 1].map((side) => {
          const i = row * 2 + side;
          const fill = fillOf(i);
          const id = `${uid}-${i}`;
          return (
            <g key={i} transform={side ? 'translate(100 0) scale(-1 1)' : undefined}>
              <linearGradient id={id} x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" class="six-hot-low" />
                <stop offset={fill} class="six-hot" />
                <stop offset={fill} class="six-cold" />
                <stop offset="1" class="six-cold" />
              </linearGradient>
              <path d={d} fill={`url(#${id})`} class={fill >= 1 ? 'six-seg done' : fill > 0 ? 'six-seg warm' : 'six-seg'} style={{ '--i': i }} />
            </g>
          );
        }),
      )}
    </svg>
  );
}
