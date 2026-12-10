/** The four small enemies of the campaign, drawn from code and idling on their stone. */
import type { JSX } from 'preact';
import type { MinionKind } from '../../domain/arena/bosses';

const delay = (s: number) => ({ animationDelay: `${s}s` }) as JSX.CSSProperties;

function Skeleton() {
  const bone = '#e9e1cc';
  const shade = '#9d937c';
  const ink = '#1a1412';
  return (
    <g class="mn-bob">
      {/* Legs */}
      <g stroke={shade} stroke-width="5.5" stroke-linecap="round" fill="none">
        <path d="M52 82 L46 93 L49 105" />
        <path d="M68 82 L74 93 L71 105" />
      </g>
      <g fill={bone}>
        <ellipse cx="46" cy="106" rx="7" ry="3.5" />
        <ellipse cx="74" cy="106" rx="7" ry="3.5" />
        <path d="M48 80 Q60 90 72 80 L68 86 Q60 92 52 86 Z" />
      </g>
      {/* Spine and ribs */}
      <g stroke={bone} stroke-width="4.2" stroke-linecap="round" fill="none">
        <path d="M60 56 V82" />
        <path d="M46 62 Q60 56 74 62" />
        <path d="M48 69 Q60 64 72 69" />
        <path d="M51 76 Q60 72 69 76" />
      </g>
      {/* Left arm hangs, right arm swings a small hammer. */}
      <path d="M46 61 L36 72 L35 85" stroke={bone} stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="35" cy="87" r="4" fill={bone} />
      <g class="mn-swing" style={{ transformOrigin: '74px 61px' }}>
        <path d="M74 61 L87 66 L93 52" stroke={bone} stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M91 58 L98 28" stroke="#7a5434" stroke-width="4" stroke-linecap="round" />
        <rect x="88" y="21" width="22" height="12" rx="2.5" transform="rotate(13 99 27)" fill="#8d9aa8" stroke={ink} stroke-width="1.6" />
        <circle cx="93" cy="50" r="4.2" fill={bone} />
      </g>
      {/* Skull */}
      <g class="mn-tilt" style={{ transformOrigin: '60px 54px' }}>
        <path d="M40 34 C40 20 49 13 60 13 C71 13 80 20 80 34 C80 41 76 44 74 46 L72 50 H48 L46 46 C44 44 40 41 40 34 Z" fill={bone} stroke={ink} stroke-width="1.6" />
        <path d="M70 16 L66 24 L71 28" stroke={shade} stroke-width="1.6" fill="none" />
        <ellipse cx="51.5" cy="33" rx="7" ry="7.5" fill={ink} />
        <ellipse cx="68.5" cy="33" rx="7" ry="7.5" fill={ink} />
        <circle class="mn-eye" cx="52.5" cy="34" r="2.8" fill="#ffb347" />
        <circle class="mn-eye" cx="67.5" cy="34" r="2.8" fill="#ffb347" />
        <path d="M60 39 L56.500 45 H63.500 Z" fill={ink} />
        <g class="mn-jaw">
          <path d="M48 51 H72 C72 58 67 61 60 61 C53 61 48 58 48 51 Z" fill={bone} stroke={ink} stroke-width="1.6" />
          <path d="M53 51 V55 M58 51 V55.500 M63 51 V55.500 M68 51 V55" stroke={ink} stroke-width="1.5" />
        </g>
      </g>
    </g>
  );
}

function Beetle({ x, y, s, d, flip }: { x: number; y: number; s: number; d: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <g class="mn-scuttle" style={delay(d)}>
        <g class="mn-legs" stroke="#2a120a" stroke-width="3.4" stroke-linecap="round" fill="none" style={delay(d)}>
          <path d="M-14 2 L-25 10 M-5 9 L-10 20 M10 9 L16 20 M16 1 L28 8 M-14 -6 L-27 -6" />
        </g>
        <path d="M15 -8 Q26 -16 31 -26 M12 -11 Q16 -22 14 -31" stroke="#2a120a" stroke-width="2" fill="none" stroke-linecap="round" />
        <circle cx="31" cy="-27" r="2.6" fill="#ffb347" />
        <circle cx="14" cy="-32" r="2.6" fill="#ffb347" />
        <ellipse cx="-2" cy="-2" rx="19" ry="14" fill="#6b1c0c" stroke="#1c0b06" stroke-width="1.8" />
        <path d="M-2 -16 C-14 -15 -21 -8 -21 -2 C-14 -4 -8 -2 -2 12 C-1 -2 -1 -9 -2 -16 Z" class="mn-shell" fill="#e0521d" />
        <path d="M-2 -16 C10 -15 17 -8 17 -2 C10 -4 4 -2 -2 12 Z" fill="#c23c14" />
        <path class="mn-glow" d="M-12 -7 L-8 -3 L-12 2 M6 -8 L3 -2 L8 3" stroke="#ffd27a" stroke-width="2" fill="none" stroke-linecap="round" />
        <circle cx="15" cy="-5" r="9" fill="#2a120a" />
        <circle class="mn-eye" cx="18.500" cy="-7" r="2.6" fill="#ffe08a" />
      </g>
    </g>
  );
}

function Beetles() {
  return (
    <g>
      <Beetle x={78} y={46} s={0.7} d={0.4} flip />
      <Beetle x={34} y={62} s={0.82} d={0.15} />
      <Beetle x={68} y={88} s={1.08} d={0} />
    </g>
  );
}

function Golem() {
  const ink = '#0f0c0d';
  const rock = '#4a4144';
  const hi = '#6c6064';
  const rockProps = { fill: rock, stroke: ink, 'stroke-width': 2.2, 'stroke-linejoin': 'round' as const };
  return (
    <g>
      {/* Feet stay, the rest breathes. */}
      <path d="M30 108 L35 90 L52 92 L54 108 Z" {...rockProps} />
      <path d="M90 108 L85 90 L68 92 L66 108 Z" {...rockProps} />
      <g class="mn-breathe">
        <path d="M34 54 L48 44 L74 44 L90 56 L84 86 L66 96 L48 94 L34 80 Z" {...rockProps} />
        <path d="M48 44 L74 44 L70 56 L46 58 Z" fill={hi} />
        <path class="mn-glow" d="M50 62 L60 70 L54 80 L63 90 M60 70 L72 66 L78 74" stroke="#ff7a2e" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round" />
        <path class="mn-glow" d="M50 62 L60 70 L54 80 L63 90 M60 70 L72 66 L78 74" stroke="#ffe3a0" stroke-width="1.2" fill="none" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M44 28 L56 18 L72 20 L80 34 L74 48 L50 48 L42 40 Z" {...rockProps} />
        <path d="M56 18 L72 20 L68 28 L52 28 Z" fill={hi} />
        <path d="M49 34 L58 36 L57 40 L50 39 Z" fill="#ffb347" class="mn-eye" />
        <path d="M73 34 L64 36 L65 40 L72 39 Z" fill="#ffb347" class="mn-eye" />
        <path d="M54 45 L58 43 L62 46 L66 43 L69 45" stroke={ink} stroke-width="2" fill="none" />
      </g>
      <g class="mn-float" style={delay(0)}>
        <path d="M13 60 L26 54 L36 64 L33 80 L19 83 L11 73 Z" {...rockProps} />
        <path class="mn-glow" d="M18 66 L25 70 L22 76" stroke="#ff7a2e" stroke-width="2.4" fill="none" stroke-linecap="round" />
      </g>
      <g class="mn-float" style={delay(-1.2)}>
        <path d="M107 56 L95 52 L84 61 L87 78 L101 82 L110 71 Z" {...rockProps} />
        <path class="mn-glow" d="M101 62 L95 69 L99 74" stroke="#ff7a2e" stroke-width="2.4" fill="none" stroke-linecap="round" />
      </g>
    </g>
  );
}

function Scrapper() {
  const ink = '#141a22';
  return (
    <g class="mn-hop">
      <path d="M50 90 L46 102 L38 105 M70 90 L74 102 L82 105" stroke="#58636f" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none" />
      <g class="mn-swing" style={{ transformOrigin: '38px 68px' }}>
        <path d="M38 68 L24 62 L20 50" stroke="#58636f" stroke-width="5.5" fill="none" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M13 31 a10 10 0 1 0 14 0 v9 l-7 4 -7 -4 Z" fill="#aeb9c5" stroke={ink} stroke-width="1.8" stroke-linejoin="round" />
        <rect x="17.500" y="42" width="5" height="14" rx="2" fill="#aeb9c5" stroke={ink} stroke-width="1.4" />
      </g>
      <path d="M82 68 L94 76 L96 86" stroke="#58636f" stroke-width="5.5" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M91 86 q5 -3 10 0 l-2 8 h-6 Z" fill="#aeb9c5" stroke={ink} stroke-width="1.6" />
      {/* A dented can as body. */}
      <path d="M38 40 H82 L84 58 L79 64 L84 70 L82 90 C74 95 46 95 38 90 Z" fill="#7f8f9f" stroke={ink} stroke-width="2.2" stroke-linejoin="round" />
      <path d="M38 40 H52 V92 C46 91 41 92 38 90 Z" fill="#9fb0c0" />
      <path d="M38 74 H83 V86 H38 Z" fill="#b5562a" />
      <path d="M44 80 h8 M58 80 h8 M72 80 h6" stroke="#ffd27a" stroke-width="3" stroke-linecap="round" />
      <ellipse cx="60" cy="40" rx="22" ry="7" fill="#c3cfdb" stroke={ink} stroke-width="2" />
      {/* Spring and bolt antenna */}
      <g class="mn-tilt" style={{ transformOrigin: '66px 38px' }}>
        <path d="M66 38 l-3 -5 l8 -4 l-8 -4 l8 -4" stroke="#aeb9c5" stroke-width="2.4" fill="none" />
        <path d="M66 11 l6 -4 6 4 v7 l-6 4 -6 -4 Z" fill="#e0a13a" stroke={ink} stroke-width="1.6" />
      </g>
      <circle cx="54" cy="58" r="13" fill="#2a323d" stroke="#e0a13a" stroke-width="3.5" />
      <g class="mn-blink" style={{ transformOrigin: '54px 58px' }}>
        <circle cx="54" cy="58" r="8" fill="#9ff3d0" />
        <circle cx="56" cy="58" r="3.6" fill={ink} />
        <circle cx="52" cy="55" r="2" fill="#fff" />
      </g>
      <path d="M72 52 l6 6 m0 -6 l-6 6" stroke={ink} stroke-width="3" stroke-linecap="round" />
      <path d="M56 70 q8 5 18 -1" stroke={ink} stroke-width="2.6" fill="none" stroke-linecap="round" />
    </g>
  );
}

const ART: Record<MinionKind, () => JSX.Element> = { skelett: Skeleton, glutkaefer: Beetles, golem: Golem, schrottwicht: Scrapper };

export function MinionArt({ kind, size = 96, still }: { kind: MinionKind; size?: number; still?: boolean }) {
  const Art = ART[kind];
  return (
    <svg class={`mn mn-${kind}${still ? ' still' : ''}`} width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <ellipse class="mn-shadow" cx="60" cy="108" rx="34" ry="6" fill="#000" opacity="0.45" />
      <Art />
    </svg>
  );
}
