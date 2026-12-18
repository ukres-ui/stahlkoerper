/**
 * One line icon set for Version 2: 24 px grid, 1.6 px stroke, round ends, no fills.
 * Rule for every symbol: it must be readable at 24 px without a label. Detail that disappears at that size is cut.
 * Painted pictures (made with Dunkelkammer) are kept for big illustrations only and come through `Art`.
 */

const PATHS = {
  /* ---- navigation: the four tabs ---- */
  /** Heute: sun. */
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  /** Training: dumbbell. */
  dumbbell: 'M6.5 7.5v9M3.5 10v4M17.5 7.5v9M20.5 10v4M6.5 12h11',
  /** Arena: two crossed swords. */
  arena: 'M14 17L3.5 6.5v-3h3L17 14M12.5 18.5l6-6M15.5 15.5L20 20M18.5 21l2.5-2.5M10 17L20.5 6.5v-3h-3L7 14M11.5 18.5l-6-6M8.5 15.5L4 20M5.5 21L3 18.5',
  /** Du: head and shoulders. */
  person: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20.5c1-4.2 3.8-6 7.5-6s6.5 1.8 7.5 6',

  /* ---- places and things ---- */
  home: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5',
  run: 'M14.5 3a1.6 1.6 0 1 0 .01 0M13 8l-2 6 3.5 2.5-1 4M11 14l-3 3.5-3.5-.5M13 8l3.5 2.5 2-1.5M13 8l-3.5 1.5L7.5 12',
  walk: 'M12 3a1.6 1.6 0 1 0 .01 0M12 7.5V14M12 9l-3 4M12 9l3 3.5M12 14l-2.5 6M12 14l3 6',
  bike: 'M6 12.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM18 12.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM6 16.5l4-7h5l3 7M10 9.5l2.5 7M15 9.5l-1-3h2.5M10 9.5H8',
  food: 'M6 3v5a3 3 0 0 0 6 0V3M9 3v18M17 21V3c-2.5 1.5-3.5 4.5-3.5 8H17',
  chart: 'M4 4v16h16M8 16v-5M12 16V7M16 16v-8',
  pulse: 'M3 12h4l2.5-6 4 12 2.5-6H21',
  body: 'M12 3.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM5 10c2.3 1.1 4.6 1.6 7 1.6s4.7-.5 7-1.6M12 11.5V16M12 16l-3 5M12 16l3 5',
  route: 'M6 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM18 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM8 17h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7',
  peak: 'M3 19L9.5 8l3.5 6 2-3L21 19zM15 11V5l3 1.5-3 1.5',
  mountain: 'M3 19L10 7l4 7 2-3 5 8zM8 11.5l2 1.5 2-2',
  map: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
  flag: 'M6 21V4M6 4h11l-2 4 2 4H6',
  podium: 'M3 20h18M3 20v-6h5.500v6M8.500 20V10h7v10M15.500 20v-8H21v8M12 3.500l.9 1.800 2 .3-1.450 1.400.350 2-1.800-.950-1.800.950.350-2L9.100 5.600l2-.3z',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3.5v4M16 3.5v4',
  history: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4M12 8v4l3 2',
  book: 'M4 5c3-1.500 5-1 8 1 3-2 5-2.500 8-1v14c-3-1.500-5-1-8 1-3-2-5-2.500-8-1zM12 6v14',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',

  /* ---- awards and rewards ---- */
  flame: 'M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.2 2-4 0 2 1 3 2 3 0-3-1-5 1-9z',
  spark: 'M12 3l2 6 6 3-6 3-2 6-2-6-6-3 6-3z',
  sparkles: 'M10 4l1.8 4.7L16.5 10.5l-4.700 1.800L10 17l-1.800-4.700L3.500 10.500l4.700-1.800zM18 14l.9 2.100L21 17l-2.100.9L18 20l-.9-2.100L15 17l2.100-.9z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v1.5A3 3 0 0 0 8 10.5M16 6h3v1.5a3 3 0 0 1-3 3M12 13v4M8.5 20h7M10 17h4',
  medal: 'M8 3l2.500 6M16 3l-2.500 6M12 21a5.500 5.500 0 1 0 0-11 5.500 5.500 0 0 0 0 11zM12 13v4',
  shield: 'M12 3l7 3v5c0 4.500-3 8-7 10-4-2-7-5.500-7-10V6zM9 12l2 2 4-4',
  star: 'M12 3.500l2.600 5.300 5.900.9-4.300 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800L3.500 9.700l5.900-.9z',
  bolt: 'M13 2L5 13.500h6L10 22l9-12.500h-6z',
  water: 'M12 3.500c3 4 6 6.800 6 10.500a6 6 0 0 1-12 0c0-3.700 3-6.500 6-10.500z',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16.500a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9zM12 12.500a.5.5 0 1 0 0-1 .5.5 0 0 0 0 1z',
  heart: 'M12 20S4 15 4 9.500A4 4 0 0 1 12 7a4 4 0 0 1 8 2.500C20 15 12 20 12 20z',
  quote: 'M5 17v-4a5 5 0 0 1 5-5M5 13h4v4H5zM14 17v-4a5 5 0 0 1 5-5M14 13h4v4h-4z',

  /* ---- tools and actions ---- */
  camera: 'M4 8h3l1.500-2.500h7L17 8h3v11H4zM12 17a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z',
  switchCamera: 'M4 8h3l1.500-2.500h7L17 8h3v11H4zM9.500 13.500a2.700 2.700 0 0 1 4.600-1.200M14.500 14.500a2.700 2.700 0 0 1-4.600 1.200M14.200 10.200v2.100h-2.100M9.800 17.800v-2.100h2.100',
  barcode: 'M4 6v12M7 6v12M10.500 6v12M14 6v12M17 6v12M20 6v12',
  play: 'M7 4.500v15l12-7.500z',
  pause: 'M8 5v14M16 5v14',
  stop: 'M6 6h12v12H6z',
  close: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  check: 'M5 12.500l4.500 4.500L19 7.500',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  search: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500L20 20',
  share: 'M12 15V4M8 7.500l4-4 4 4M6 11H5v9h14v-9h-1',
  download: 'M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14',
  upload: 'M12 16V5M7.500 9l4.500-4.500L16.500 9M5 20h14',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.500 6.500l4 4',
  filter: 'M4 5h16l-6 7v6l-4 2v-8z',
  swap: 'M7 4L3.500 7.500 7 11M3.500 7.500H17M17 13l3.500 3.500L17 20M20.500 16.500H7',
  repeat: 'M17 3l3.500 3.500L17 10M3.500 11V9A2.500 2.500 0 0 1 6 6.500h14M7 21l-3.500-3.500L7 14M20.500 13v2a2.500 2.500 0 0 1-2.500 2.500H4',
  skip: 'M6 5l10 7-10 7zM18 5v14',
  rotate: 'M20 12a8 8 0 1 1-2.300-5.600M20 3v5h-5',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  tap: 'M9 11V5.500a1.500 1.500 0 0 1 3 0V10l5 1.200a2 2 0 0 1 1.500 2.300L17.500 20H11l-4.500-5.500a1.600 1.600 0 0 1 2.200-2.200z',

  /* ---- status, time, sound ---- */
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.500v.01',
  warning: 'M12 4L2.500 20h19zM12 10v4M12 17v.01',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .9-1 1.700M12 16.500v.01',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.500 2',
  timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.500 2M9.500 2.500h5M18.500 6.500L20 5',
  metronome: 'M9 3h6l3 18H6zM12 15L17 6M7.500 15h9',
  scale: 'M5 4h14l1 16H4zM8 10a5 5 0 0 1 8 0M12 12l1.500-3',
  moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z',
  volume: 'M4 9h4l5-4v14l-5-4H4zM16.500 9a4.500 4.500 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11',
  mute: 'M4 9h4l5-4v14l-5-4H4zM17 9.500l5 5M22 9.500l-5 5',
  ghost: 'M6 20V10a6 6 0 0 1 12 0v10l-2-2-2 2-2-2-2 2-2-2zM9.500 10.500h.01M14.500 10.500h.01',
} as const;

export type IconName = keyof typeof PATHS;

/** Every symbol name, for the style guide page. */
export const ICON_NAMES = Object.keys(PATHS) as IconName[];

interface Props {
  name: IconName;
  size?: number;
  /** Accessible name. Without it the icon is decorative. */
  label?: string;
  filled?: boolean;
  class?: string;
  /** Kept so older callers compile; line icons are used everywhere now. */
  painted?: boolean;
}

/** A painted picture by name, for big illustrations and things that have no line drawing (meals, alarm clock). */
export function Art({ name, size = 28, label, class: className }: { name: string; size?: number; label?: string; class?: string }) {
  return (
    <img
      class={`ic3d${className ? ` ${className}` : ''}`}
      src={`${import.meta.env.BASE_URL}art/ic/${name}.webp`}
      width={size}
      height={size}
      alt={label ?? ''}
      aria-hidden={label ? undefined : true}
      draggable={false}
    />
  );
}

export function Icon({ name, size = 24, label, filled, class: className }: Props) {
  return (
    <svg
      class={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
