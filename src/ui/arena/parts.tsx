/** Small pieces shared by the arena screens. */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { back } from '../../app/router';
import { avatarColor, initialsOf } from '../../domain/arena/bots';
import { botBadge } from '../../i18n/arena-bots.de';
import { common } from '../../i18n/de';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Icon } from '../design/icons';
import { burstAt } from '../fx/sparks';

export const calm = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

export const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

export const css = (vars: Record<string, string | number>) => vars as unknown as JSX.CSSProperties;

/** Press feedback of the big arena buttons: a clank, a buzz and a few sparks. */
export function strike(event: MouseEvent, sparks = 12) {
  unlockAudio();
  sounds.tap();
  haptics.tap();
  burstAt(event.clientX, event.clientY, sparks);
}

export function ArenaTop({ title, fallback = 'arena', action }: { title: string; fallback?: string; action?: ComponentChildren }) {
  return (
    <header class="ar-top">
      <button type="button" class="ar-round" onClick={() => back(fallback)} aria-label={common.back}>
        <Icon name="left" />
      </button>
      <h1>{title}</h1>
      {action}
    </header>
  );
}

export const BotChip = () => <span class="ar-bot-chip">{botBadge}</span>;

/** Portrait of a bot; people (and missing files) get their initials on a coloured plate. */
export function Avatar({ src, name, seed, size = 48, ring, class: extra }: { src?: string; name: string; seed: string; size?: number; ring?: string; class?: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <span class={`ar-avatar${extra ? ` ${extra}` : ''}`} style={css({ '--size': `${size}px`, '--ring': ring ?? 'var(--line-strong)', background: avatarColor(seed) })}>
      {src && !broken ? (
        <img src={asset(src)} alt="" width={size} height={size} loading="lazy" decoding="async" onError={() => setBroken(true)} />
      ) : (
        <b aria-hidden="true">{initialsOf(name || '?')}</b>
      )}
    </span>
  );
}

/** Counts from `from` to `value`; shows the final number at once with reduced motion. */
export function useRoll(value: number, from?: number, duration = 900, delay = 0): number {
  const [shown, setShown] = useState(() => (calm() ? value : (from ?? value)));
  const current = useRef(shown);
  useEffect(() => {
    const begin = current.current;
    if (begin === value) return;
    if (calm()) {
      current.current = value;
      setShown(value);
      return;
    }
    let frame = 0;
    let start: number | undefined;
    const tick = (now: number) => {
      start ??= now + delay;
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      current.current = Math.round(begin + (value - begin) * (1 - (1 - t) ** 3));
      setShown(current.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration, delay]);
  return shown;
}

export function Stars({ n, size = 16 }: { n: number; size?: number }) {
  return (
    <span class="ar-stars" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <Icon key={i} name="star" size={size} filled={i < n} class={i < n ? 'on' : ''} />
      ))}
    </span>
  );
}

/** The state a list is in while there is nothing to show. */
export function Hollow({ art, title, children, action }: { art: ComponentChildren; title: string; children?: ComponentChildren; action?: ComponentChildren }) {
  return (
    <div class="ar-hollow">
      <div class="ar-hollow-art">{art}</div>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
