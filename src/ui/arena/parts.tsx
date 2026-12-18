/** Small pieces shared by the arena screens. */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { back } from '../../app/router';
import { initialsOf } from '../../domain/arena/bots';
import { botBadge } from '../../i18n/arena-bots.de';
import { common } from '../../i18n/de';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Icon } from '../design/icons';
import { IconButton } from '../components/base';
import { burstAt } from '../fx/sparks';

export const calm = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

export const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

export const css = (vars: Record<string, string | number>) => vars as unknown as JSX.CSSProperties;

/** Press feedback of the big arena buttons: a tap sound, a buzz and a few small sparks. */
export function strike(event: MouseEvent, sparks = 12) {
  unlockAudio();
  sounds.tap();
  haptics.tap();
  if (sparks > 0) burstAt(event.clientX, event.clientY, Math.min(sparks, 6));
}

/** Only the tap sound, for buttons that already buzz by themselves. */
export function clack() {
  unlockAudio();
  sounds.tap();
}

/** Header of a room: back arrow, title, and optionally something on the right. */
export function ArenaTop({ title, fallback = 'arena', action, kicker }: { title: string; fallback?: string; action?: ComponentChildren; kicker?: string }) {
  return (
    <header class="page-head ar-top">
      <IconButton icon="left" label={common.back} onClick={() => back(fallback)} />
      <div class="grow">
        {kicker && <p class="voice ar-kicker">{kicker}</p>}
        <h1>{title}</h1>
      </div>
      {action}
    </header>
  );
}

export const BotChip = () => <span class="ar-bot-chip">{botBadge}</span>;

/** Portrait of a bot in black and white; people (and missing files) get their initials in a ring. */
export function Avatar({ src, name, seed, size = 48, class: extra }: { src?: string; name: string; seed: string; size?: number; class?: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <span class={`ar-avatar${extra ? ` ${extra}` : ''}`} data-seed={seed} style={css({ '--size': `${size}px` })}>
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
    <span class="ar-stars" role="img" aria-label={`${n} / 3`}>
      {[0, 1, 2].map((i) => (
        <Icon key={i} name="star" size={size} filled={i < n} class={i < n ? 'on' : ''} />
      ))}
    </span>
  );
}

/** The state a list is in while there is nothing to show: one line symbol, a title, a few words. */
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

/** One quiet row of a list: symbol or picture, title with a small line, something on the right, an arrow. */
export function ArenaRow({
  to,
  icon,
  lead,
  title,
  sub,
  value,
  note,
  onClick,
  children,
}: {
  to: string;
  icon?: Parameters<typeof Icon>[0]['name'];
  lead?: ComponentChildren;
  title: ComponentChildren;
  sub?: ComponentChildren;
  /** Short thing at the right edge. */
  value?: ComponentChildren;
  /** Thin line under the text (a progress line). */
  note?: ComponentChildren;
  onClick?: (event: MouseEvent) => void;
  children?: ComponentChildren;
}) {
  return (
    <li class="ar-row">
      <a href={to} onClick={onClick}>
        {lead ?? (icon && <Icon name={icon} size={24} class="ar-row-icon" />)}
        <span class="grow">
          <b>{title}</b>
          {sub && <span>{sub}</span>}
          {note}
        </span>
        {value && <span class="ar-row-value num">{value}</span>}
        <Icon name="right" size={20} class="muted" />
      </a>
      {children}
    </li>
  );
}
