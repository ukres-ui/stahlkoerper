/** Drawings of the Stahl-Bilanz: things to compare with, flame, track and rings. All own SVG. */
import type { ComponentChildren, JSX } from 'preact';

/** Cut-outs inside a silhouette take the colour of the stage behind it. */
const CUT = 'var(--bg-deep)';

const wheel = (cx: number, cy: number, r: number) => (
  <>
    <circle cx={cx} cy={cy} r={r} />
    <circle cx={cx} cy={cy} r={r * 0.4} fill={CUT} />
  </>
);

/** Silhouettes in a 100 × 70 box, standing on y = 66. */
const MASS_ART: Record<string, ComponentChildren> = {
  cat: (
    <>
      <path d="M62 66C82 66 92 52 84 36c-2-4 3-7 6-3 11 16 3 35-20 35z" />
      <path d="M32 66c-4-18 3-34 18-36 15 3 24 20 20 36z" />
      <circle cx="40" cy="25" r="14" />
      <path d="M27 21 28 4l13 11zM53 21 52 4 39 15z" />
      <circle cx="35" cy="24" r="2.4" fill={CUT} />
      <circle cx="46" cy="24" r="2.4" fill={CUT} />
    </>
  ),
  dog: (
    <>
      <rect x="28" y="27" width="50" height="22" rx="11" />
      <path d="M33 42 19 17l18-6 10 18zM74 30c9-4 13-12 14-22 8 8 5 24-9 32z" />
      <path d="M31 44h8v22h-8zM42 44h7v22h-7zM62 44h7v22h-7zM71 40h8v26h-8z" />
      <circle cx="25" cy="17" r="11" />
      <rect x="6" y="16" width="20" height="10" rx="5" />
      <path d="M29 7c9-3 12 10 6 19-6-3-8-12-6-19z" stroke={CUT} stroke-width="1.5" />
      <circle cx="22" cy="14" r="2" fill={CUT} />
    </>
  ),
  piano: (
    <>
      <rect x="10" y="3" width="80" height="8" rx="2" />
      <rect x="14" y="9" width="72" height="49" rx="3" />
      <rect x="7" y="36" width="86" height="15" rx="2" />
      <rect x="13" y="40" width="74" height="8" fill="var(--text)" />
      <path d="M20 40h4v5h-4zM29 40h4v5h-4zM43 40h4v5h-4zM52 40h4v5h-4zM61 40h4v5h-4zM75 40h4v5h-4z" fill={CUT} />
      <path d="M15 55h8v11h-8zM77 55h8v11h-8zM24 16h52v14H24z" />
      <path d="M26 18h48v10H26z" fill={CUT} opacity="0.5" />
    </>
  ),
  horse: (
    <>
      <ellipse cx="58" cy="34" rx="26" ry="14" />
      <path d="M34 38 22 11l13-6 20 22zM24 9 7 25l6 7 19-11 4-14zM28 9l2-9 7 8z" />
      <path d="m37 38-7 28h7l9-24zM46 42l1 24h7l2-22zM66 43l2 23h7l-2-23zM75 38l7 28h7l-6-32z" />
      <path d="M82 27c13 0 17 16 11 30-7-6-4-17-15-21z" />
      <circle cx="21" cy="17" r="1.8" fill={CUT} />
    </>
  ),
  car: (
    <>
      <path d="M5 54V43c0-5 4-7 10-8l11-2c7-11 13-16 24-16h17c9 0 15 6 20 17 6 1 9 4 9 9v11z" />
      <path d="M33 33c4-7 8-10 15-10h5v10zM58 23h8c5 0 9 3 13 10H58z" fill={CUT} />
      <circle cx="26" cy="55" r="13" fill={CUT} />
      <circle cx="74" cy="55" r="13" fill={CUT} />
      {wheel(26, 55, 10)}
      {wheel(74, 55, 10)}
    </>
  ),
  elephant: (
    <>
      <path d="M32 18c14-14 52-12 60 12 4 10 2 20-1 24v12H78V53H63v13H50V50c-6 0-11-2-14-6z" />
      <circle cx="31" cy="28" r="18" />
      <path d="M19 27c-9 7-11 20-8 29 2 6-3 7-6 4l-4 3c4 8 20 8 20-4 0-9 1-15 8-18zM91 30c6 6 7 16 4 24l-4-1z" />
      <path d="M36 15c14-3 21 18 8 28-9-3-13-17-8-28z" fill="none" stroke={CUT} stroke-width="2.5" />
      <path d="M24 39c-1 8-6 11-11 10" fill="none" stroke="var(--text)" stroke-width="3.5" stroke-linecap="round" />
      <circle cx="24" cy="24" r="2.4" fill={CUT} />
    </>
  ),
  bus: (
    <>
      <rect x="3" y="11" width="94" height="46" rx="8" />
      <path d="M9 19h13v16H9zM26 19h13v16H26zM43 19h13v16H43zM60 19h13v16H60zM77 19h14v16H77z" fill={CUT} />
      <path d="M3 41h94v3H3z" fill={CUT} opacity="0.6" />
      <circle cx="23" cy="57" r="11" fill={CUT} />
      <circle cx="77" cy="57" r="11" fill={CUT} />
      {wheel(23, 57, 8.5)}
      {wheel(77, 57, 8.5)}
    </>
  ),
  loco: (
    <>
      <rect x="9" y="26" width="50" height="24" rx="11" />
      <rect x="55" y="12" width="34" height="38" rx="3" />
      <rect x="50" y="7" width="44" height="7" rx="2" />
      <path d="M63 19h18v14H63z" fill={CUT} />
      <path d="M19 27 16 8h16l-3 19zM37 27c0-10 14-10 14 0zM10 47 2 63h20V47zM8 47h86v7H8z" />
      {wheel(31, 58, 8)}
      {wheel(52, 58, 8)}
      {wheel(77, 55, 11)}
    </>
  ),
  whale: (
    <>
      <path d="M4 43C5 23 31 15 54 22c13 4 19 13 28 10 4-2 4-10 0-16 8 0 12 4 13 8 0-4 2-8 4-10 2 13-1 21-9 25-8 16-28 25-50 24C18 62 4 56 4 43z" />
      <path d="M8 49c18 8 40 7 58-3" fill="none" stroke={CUT} stroke-width="2" />
      <circle cx="23" cy="39" r="2.6" fill={CUT} />
      <path d="M31 17c-1-9-8-11-13-7M31 17c1-10 9-14 15-9" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
    </>
  ),
};

export function MassThing({ id, width }: { id: string; width: number }) {
  return (
    <svg viewBox="0 0 100 70" width={width} height={width * 0.7} fill="currentColor" aria-hidden="true">
      {MASS_ART[id]}
    </svg>
  );
}

/** Silhouettes 100 units high, standing on y = 100. `w` is their own width. */
export const HEIGHT_ART: Record<string, { w: number; art: ComponentChildren }> = {
  giraffe: {
    w: 56,
    art: (
      <>
        <ellipse cx="35" cy="61" rx="18" ry="10" />
        <path d="M23 60 9 12l9-3 18 45zM19 64h5v36h-5zM27 66h5v34h-5zM39 66h5v34h-5zM47 62h5v38h-5zM52 58c4 6 4 14 2 20l-3-1z" />
        <ellipse cx="11" cy="11" rx="10" ry="6" transform="rotate(-18 11 11)" />
        <path d="M10 6V0h2v6zM15 5l1-5h2l-1 6z" />
        <g fill={CUT} opacity="0.55">
          <circle cx="29" cy="59" r="3" />
          <circle cx="40" cy="63" r="3.4" />
          <circle cx="42" cy="55" r="2" />
          <circle cx="23" cy="45" r="2.4" />
          <circle cx="18" cy="29" r="2" />
        </g>
      </>
    ),
  },
  house: {
    w: 100,
    art: (
      <>
        <path d="M0 48 50 0l50 48zM72 8h12v26H72z" />
        <path d="M10 46h80v54H10z" />
        <path d="M42 100V70h16v30zM19 58h15v15H19zM66 58h15v15H66z" fill={CUT} />
        <circle cx="50" cy="29" r="8" fill={CUT} />
      </>
    ),
  },
  dom: {
    w: 64,
    art: (
      <>
        <path d="M3 100V42l11-42 11 42v14h14V42L50 0l11 42v58z" />
        <path d="M21 58 32 40l11 18z" />
        <path d="M26 100V84c0-9 12-9 12 0v16zM11 52c0-6 6-6 6 0v14h-6zM47 52c0-6 6-6 6 0v14h-6zM11 76h6v14h-6zM47 76h6v14h-6z" fill={CUT} />
        <circle cx="32" cy="64" r="5" fill={CUT} />
      </>
    ),
  },
  tower: {
    w: 30,
    art: (
      <>
        <path d="M14 0h2v24h-2zM12 100l2-68h2l2 68zM5 100l7-14h6l7 14z" />
        <circle cx="15" cy="29" r="9" />
        <path d="M6.500 28h17v2.5h-17z" fill={CUT} />
        <path d="M14 4h2v4h-2zM14 13h2v4h-2z" fill={CUT} />
      </>
    ),
  },
  zugspitze: {
    w: 150,
    art: (
      <>
        <path d="M0 100 42 42l13 11L86 6l19 33 12-9 33 70z" />
        <path d="M86 6 73 26l9-3 4 7 6-8 7 6z" fill="var(--text)" />
        <path d="M85 8V0h2v8zM82.500 2h7v2h-7z" />
      </>
    ),
  },
  everest: {
    w: 160,
    art: (
      <>
        <path d="M0 100 36 52l14 10L84 0l23 38 13-6 40 68z" />
        <path d="M84 0 66 33l11-5 6 11 8-12 11 5z" fill="var(--text)" />
        <path d="M36 52 29 62l8-2 5 5 8-3z" fill="var(--text)" />
      </>
    ),
  },
};

const FLAME = 'M0-78c4 16 24 26 24 50a24 24 0 0 1-48 0c0-11 5-18 11-23 1 8 4 13 9 15C-5-50-3-66 0-78z';

export function Flame({ size }: { size: number }) {
  return (
    <svg class="bz-flame" viewBox="-30 -82 60 82" width={size * 0.73} height={size} aria-hidden="true">
      <path d={FLAME} fill="var(--accent)" />
      <path d={FLAME} transform="translate(0 -6) scale(0.62) translate(0 -2)" fill="var(--accent-hot)" class="bz-flame-mid" />
      <path d={FLAME} transform="translate(0 -7) scale(0.32)" fill="#fff1c4" class="bz-flame-core" />
    </svg>
  );
}

/** A circle that fills up to `ratio`. */
export function Ring({ ratio, size, tone = 'var(--accent)', children }: { ratio: number; size: number; tone?: string; children?: ComponentChildren }) {
  const filled = Math.max(0.015, Math.min(1, ratio));
  return (
    <div class="bz-ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="52" fill="none" stroke="var(--line)" stroke-width="9" />
        <circle
          class="bz-ring-fill"
          cx="60"
          cy="60"
          r="52"
          fill="none"
          stroke={tone}
          stroke-width="9"
          stroke-linecap="round"
          pathLength={1}
          style={{ strokeDashoffset: 1 - filled, color: tone } as JSX.CSSProperties}
          transform="rotate(-90 60 60)"
        />
      </svg>
      <div class="bz-ring-in">{children}</div>
    </div>
  );
}

/** A running track with a runner going round. */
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
