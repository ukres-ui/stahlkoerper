/** One consistent line icon set (24 px grid, 2 px stroke). */

const PATHS = {
  home: 'M4 11.5 12 4l8 7.5M6 10v10h12V10M10 20v-5h4v5',
  dumbbell: 'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12',
  run: 'M13.5 4.5a1.5 1.5 0 1 0 .01 0M8 21l3-6 3 2 1 4M6 11l3-3 4 1 2 3 3 1M11 15l2-6',
  food: 'M7 3v8M4.5 3v4.5A2.5 2.5 0 0 0 7 10a2.5 2.5 0 0 0 2.500-2.500V3M7 11v10M17 3c-2 1.500-3 4-3 7 0 2 1 3 3 3v8M17 3v10',
  chart: 'M4 4v16h16M8 16v-4M12 16V8M16 16v-6M20 16V6',
  settings:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 13a7.500 7.500 0 0 0 0-2l2-1.600-2-3.400-2.400 1a7.500 7.500 0 0 0-1.700-1L15 3.500h-4l-.4 2.500a7.500 7.500 0 0 0-1.700 1l-2.400-1-2 3.400L6.600 11a7.500 7.500 0 0 0 0 2l-2 1.600 2 3.400 2.400-1a7.500 7.500 0 0 0 1.700 1l.4 2.500h4l.4-2.500a7.500 7.500 0 0 0 1.700-1l2.400 1 2-3.400z',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  camera: 'M3 8h4l2-3h6l2 3h4v11H3zM12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z',
  switchCamera: 'M3 8h4l2-3h6l2 3h4v11H3zM9 12a3.200 3.200 0 0 1 5.500-1.200M15 14a3.200 3.200 0 0 1-5.500 1.200M14.700 8.800v2h-2M9.300 17.200v-2h2',
  play: 'M7 4.500v15l12-7.500z',
  pause: 'M8 5v14M16 5v14',
  stop: 'M6 6h12v12H6z',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  check: 'M5 12.500l4.500 4.500L19 7.500',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  flame: 'M12 3c1 4 6 5.500 6 11a6 6 0 0 1-12 0c0-2.500 1.200-4 2.500-5 .2 2 1 3 2.200 3.500C10 9 11 6 12 3z',
  trophy: 'M8 4h8v6a4 4 0 0 1-8 0zM8 6H4.500c0 3 1.500 5 3.800 5M16 6h3.500c0 3-1.500 5-3.800 5M12 14v3M8.500 20h7M10 17h4v3h-4z',
  shield: 'M12 3l7 3v5c0 4.500-3 8-7 10-4-2-7-5.500-7-10V6zM9 12l2 2 4-4',
  star: 'M12 3.500l2.600 5.300 5.900.9-4.300 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800L3.500 9.700l5.900-.9z',
  bolt: 'M13 2 5 13.500h6L10 22l9-12.500h-6z',
  water: 'M12 3c3.500 4.500 6 7.700 6 11a6 6 0 0 1-12 0c0-3.300 2.500-6.500 6-11z',
  barcode: 'M4 6v12M7 6v12M9.500 6v12M13 6v12M15 6v12M18 6v12M20 6v12',
  search: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500 20 20',
  share: 'M12 15V4M8 7.500 12 3.500l4 4M6 11H5v9h14v-9h-1',
  download: 'M12 4v11M7.500 11 12 15.500 16.500 11M5 20h14',
  upload: 'M12 16V5M7.500 9 12 4.500 16.500 9M5 20h14',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5',
  edit: 'M4 20h4l11-11-4-4L4 16zM13.500 6.500l4 4',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.500v.1',
  warning: 'M12 4 2.500 20h19zM12 10v4M12 17v.1',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .9-1 1.700M12 16.500v.1',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.500 2',
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
  flag: 'M6 21V4M6 4h11l-2 4 2 4H6',
  volume: 'M4 9h4l5-4v14l-5-4H4zM16.500 9a4.500 4.500 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11',
  mute: 'M4 9h4l5-4v14l-5-4H4zM17 9.500l5 5M22 9.500l-5 5',
  repeat: 'M17 3l3.500 3.500L17 10M3.500 11V9a2.500 2.500 0 0 1 2.500-2.500h14M7 21l-3.500-3.500L7 14M20.500 13v2a2.500 2.500 0 0 1-2.500 2.500H4',
  skip: 'M6 5l10 7-10 7zM18 5v14',
  rotate: 'M20 12a8 8 0 1 1-2.300-5.600M20 3v5h-5',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  medal: 'M8 3l2.500 6M16 3l-2.500 6M12 21a5.500 5.500 0 1 0 0-11 5.500 5.500 0 0 0 0 11zM12 13.500v4',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  book: 'M4 5c3-1.500 5-1 8 1 3-2 5-2.500 8-1v14c-3-1.500-5-1-8 1-3-2-5-2.500-8-1zM12 6v14',
  tap: 'M9 11V5.500a1.500 1.500 0 0 1 3 0V10l5 1.200a2 2 0 0 1 1.500 2.300L17.500 20H11l-4.500-5.500a1.600 1.600 0 0 1 2.200-2.200zM6 6.500a4.500 4.500 0 0 1 9-.5',
  metronome: 'M9 3h6l3 18H6zM12 15 17 6M7.500 15h9',
  scale: 'M5 4h14l1 16H4zM8 10a5 5 0 0 1 8 0M12 12l1.500-3',
  moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M5 5l1.800 1.800M17.200 17.200 19 19M19 5l-1.800 1.800M6.800 17.200 5 19',
  history: 'M4 12a8 8 0 1 0 2.500-5.800M4 4v4h4M12 8v4l3 2',
  mountain: 'M3 20 10 7l4 7 2-3 5 9zM8 11l2 1.500L12 10.500',
  timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.500 2M9.500 2.500h5M18.500 6.500l1.500-1.500',
  swap: 'M7 4 3.500 7.500 7 11M3.500 7.500H17M17 13l3.500 3.500L17 20M20.500 16.500H7',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
  ghost: 'M6 20V10a6 6 0 0 1 12 0v10l-2-2-2 2-2-2-2 2-2-2zM9.500 10.500h.1M14.500 10.500h.1',
  filter: 'M4 5h16l-6 7v6l-4 2v-8z',
  heart: 'M12 20S4 15 4 9.500A4 4 0 0 1 12 7a4 4 0 0 1 8 2.500C20 15 12 20 12 20z',
  sparkles: 'M10 4l1.800 4.700L16.500 10.500l-4.700 1.800L10 17l-1.800-4.700L3.500 10.500l4.700-1.800zM18 14l.9 2.100L21 17l-2.100.9L18 20l-.9-2.100L15 17l2.100-.9z',
} as const;

export type IconName = keyof typeof PATHS;

interface Props {
  name: IconName;
  size?: number;
  /** Accessible name. Without it the icon is decorative. */
  label?: string;
  filled?: boolean;
  class?: string;
  /** The painted picture even though the size is small. */
  painted?: boolean;
}

/** Names that have a painted picture (made with Dunkelkammer). It is only readable when large, so below 28 px
 * the line drawing is used; the tab bar is the one exception. */
const PAINTED = new Set<string>(['home', 'dumbbell', 'run', 'food', 'chart', 'settings', 'calendar', 'camera', 'flame', 'trophy', 'shield', 'star', 'bolt', 'water', 'barcode', 'clock', 'map', 'flag', 'target', 'medal', 'book', 'metronome', 'scale', 'moon', 'sun', 'history', 'mountain', 'timer', 'ghost', 'heart', 'sparkles', 'tap']);

/** A painted picture by name, also for things that have no line drawing (meals, alarm clock). */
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

export function Icon({ name, size = 24, label, filled, class: className, painted }: Props) {
  if (PAINTED.has(name) && (painted || size >= 28)) return <Art name={name} size={Math.round(size * 1.2)} label={label} class={className} />;
  return (
    <svg
      class={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      stroke-width="2"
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
