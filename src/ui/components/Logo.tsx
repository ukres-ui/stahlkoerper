/** The app mark: a flame over a barbell, same shapes as the app icon. */
export function Logo({ size = 40, animated }: { size?: number; animated?: boolean }) {
  return (
    <svg class={`logo${animated ? ' forge' : ''}`} width={size} height={size} viewBox="60 40 392 420" aria-hidden="true">
      <path
        class="logo-flame"
        fill="var(--accent)"
        d="M264 58c10 62 90 98 90 196 0 62-44 108-98 108s-98-46-98-104c0-40 20-70 40-88 2 32 14 52 36 62-14-62 6-130 30-174z"
      />
      <path
        class="logo-core"
        fill="var(--accent-hot)"
        d="M258 232c6 28 40 44 40 86 0 26-19 44-42 44s-42-18-42-42c0-20 12-34 24-42 0 14 6 22 14 26-6-26 0-52 6-72z"
      />
      <g class="logo-bar" fill="var(--text)">
        <rect x="92" y="374" width="328" height="34" rx="12" />
        <rect class="logo-plate left" x="112" y="334" width="42" height="114" rx="14" />
        <rect class="logo-plate left" x="76" y="352" width="30" height="78" rx="11" />
        <rect class="logo-plate right" x="358" y="334" width="42" height="114" rx="14" />
        <rect class="logo-plate right" x="406" y="352" width="30" height="78" rx="11" />
      </g>
    </svg>
  );
}
