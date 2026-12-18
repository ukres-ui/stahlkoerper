/** Drawings of the Stahl-Bilanz: things to compare with, a ring and a running track. Pictures run in grey (see story.css), the rest is own SVG. */
import type { ComponentChildren, JSX } from 'preact';

export function MassThing({ id, width }: { id: string; width: number }) {
  return <img class="bz-thing" src={`${import.meta.env.BASE_URL}art/mass/${id}.webp`} width={width} height={width * 0.7} alt="" aria-hidden="true" draggable={false} />;
}

const tall = (id: string, w: number) => ({
  w,
  art: <image href={`${import.meta.env.BASE_URL}art/mass/${id}.webp`} width={w} height={100} preserveAspectRatio="xMidYMax meet" />,
});

/** Pictures 100 units high, standing on y = 100. `w` is their own width. */
export const HEIGHT_ART: Record<string, { w: number; art: ComponentChildren }> = {
  giraffe: tall('giraffe', 64),
  house: tall('house', 108),
  dom: tall('dom', 66),
  tower: tall('tower', 42),
  zugspitze: tall('zugspitze', 100),
  everest: tall('everest', 134),
};

/** A hairline circle that fills up to `ratio`, in the text colour (white on black, black on white). */
export function Ring({ ratio, size, children }: { ratio: number; size: number; children?: ComponentChildren }) {
  const filled = Math.max(0.015, Math.min(1, ratio));
  return (
    <div class="bz-ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="56" fill="none" stroke="var(--line-strong)" stroke-width="0.8" />
        <circle
          class="bz-ring-fill"
          cx="60"
          cy="60"
          r="56"
          fill="none"
          stroke="var(--text)"
          stroke-width="1.6"
          stroke-linecap="round"
          pathLength={1}
          style={{ strokeDashoffset: 1 - filled } as JSX.CSSProperties}
          transform="rotate(-90 60 60)"
        />
      </svg>
      <div class="bz-ring-in">{children}</div>
    </div>
  );
}

/** A running track with a runner going one lap. */
export function Track({ children }: { children: ComponentChildren }) {
  return (
    <div class="bz-track">
      <svg viewBox="0 0 320 170" aria-hidden="true">
        {[0, 14, 28].map((inset) => (
          <rect key={inset} class="lane" x={8 + inset} y={8 + inset} width={304 - 2 * inset} height={154 - 2 * inset} rx={77 - inset} />
        ))}
        <rect class="trail" x="22" y="22" width="276" height="126" rx="63" pathLength={100} />
        <rect class="runner" x="22" y="22" width="276" height="126" rx="63" pathLength={100} />
      </svg>
      <div class="bz-track-in">{children}</div>
    </div>
  );
}
