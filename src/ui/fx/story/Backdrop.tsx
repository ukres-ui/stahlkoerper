/**
 * A background picture from public/art under a dark veil. While the file is missing nothing shows,
 * and the colour of the stage behind it stays.
 */
import { useState } from 'preact/hooks';

export function Backdrop({ name }: { name: string }) {
  const [state, setState] = useState<'loading' | 'on' | 'missing'>('loading');
  if (state === 'missing') return null;
  return (
    <span class={`bz-pic ${state}`} aria-hidden="true">
      <img src={`${import.meta.env.BASE_URL}art/${name}.webp`} alt="" decoding="async" onLoad={() => setState('on')} onError={() => setState('missing')} />
    </span>
  );
}
