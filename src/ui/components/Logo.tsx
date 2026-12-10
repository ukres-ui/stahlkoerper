/**
 * The app mark: a flame over a barbell, the same picture as the app icon (scripts/render-art.mjs).
 * Two layers, so the splash screen can drop the barbell and light the flame.
 */
export function Logo({ size = 40, animated }: { size?: number; animated?: boolean }) {
  const src = (name: string) => `${import.meta.env.BASE_URL}art/logo/${name}.webp`;
  return (
    <span class={`logo${animated ? ' forge' : ''}`} style={{ width: size, height: size }} aria-hidden="true">
      <img class="logo-flame" src={src('flame')} alt="" draggable={false} />
      <img class="logo-bar" src={src('bar')} alt="" draggable={false} />
    </span>
  );
}
