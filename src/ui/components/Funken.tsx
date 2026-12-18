/**
 * The Funken as something you can see: the Glut-Münze (a coin of glowing steel), a counter that counts and pulses,
 * and the compact purse on the home screen. Reusable wherever Funken are shown or paid out.
 */
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { num } from '../../i18n/format';
import { Icon } from '../design/icons';

const calm = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The symbol of the Funken: the line symbol "spark" (a small four-pointed star), the same everywhere and in the text colour.
 * Only a big picture (from 96 px, for example on a story slide) keeps the painted coin made with Dunkelkammer.
 */
export function GlutCoin({ size = 28, class: extra }: { size?: number; class?: string }) {
  const cls = `glut-coin${extra ? ` ${extra}` : ''}`;
  if (size < 96) return <Icon name="spark" size={size} class={cls} />;
  return <img class={cls} src={`${import.meta.env.BASE_URL}art/funke.webp`} width={size} height={size} alt="" aria-hidden="true" draggable={false} />;
}

/** Counts from the last shown value to the new one and reports the direction of the change. */
const seen = new Map<string, number>();

function useCounted(value: number, duration: number, remember?: string): [number, 'gain' | 'spend' | ''] {
  // A remembered counter starts where it was last seen, so Funken earned elsewhere are counted in on return.
  const first = (remember ? seen.get(remember) : undefined) ?? value;
  const [shown, setShown] = useState(first);
  const [mood, setMood] = useState<'gain' | 'spend' | ''>('');
  const last = useRef(first);
  useEffect(() => {
    const begin = last.current;
    if (remember) seen.set(remember, value);
    if (begin === value) return;
    last.current = value;
    setMood(value > begin ? 'gain' : 'spend');
    const done = setTimeout(() => setMood(''), 900);
    if (calm()) {
      setShown(value);
      return () => clearTimeout(done);
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setShown(Math.round(begin + (value - begin) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(done);
    };
  }, [value, duration, remember]);
  return [shown, mood];
}

interface CounterProps {
  value: number;
  /** Coin size in px; the number scales with it. */
  size?: number;
  label?: string;
  onClick?: (event: MouseEvent) => void;
  class?: string;
  coinRef?: (el: HTMLElement | null) => void;
  /** Name under which the last shown value is kept while the counter is not on screen. */
  remember?: string;
}

/** Coin plus number. Counts when the value changes: the coin flares on a gain and dips when Funken are spent. */
export function FunkenCounter({ value, size = 28, label, onClick, class: extra, coinRef, remember }: CounterProps) {
  const [shown, mood] = useCounted(value, 800, remember);
  const style = { '--coin': `${size}px` } as JSX.CSSProperties;
  const body = (
    <>
      <span class="funken-coin" ref={coinRef}>
        <GlutCoin size={size} />
      </span>
      <span class="funken-num num">{num(shown)}</span>
    </>
  );
  const cls = `funken-counter${mood ? ` ${mood}` : ''}${extra ? ` ${extra}` : ''}`;
  return onClick ? (
    <button type="button" class={cls} style={style} onClick={onClick} aria-label={label}>
      {body}
    </button>
  ) : (
    <span class={cls} style={style} role="img" aria-label={label}>
      {body}
    </span>
  );
}

/** Heat steps of the flame level: one notch per tier, lit up to the current one. */
export function HeatPips({ level, steps = 6 }: { level: number; steps?: number }) {
  return (
    <span class="heat-pips" aria-hidden="true">
      {Array.from({ length: steps }, (_, i) => (
        <i key={i} class={i <= level ? 'on' : ''} style={{ '--i': i } as JSX.CSSProperties} />
      ))}
    </span>
  );
}

interface PurseProps {
  balance: number;
  href: string;
  /** Flame level: index, name and multiplier text. */
  tier: { index: number; name: string; mult: string };
  /** Something the balance is enough for, shown as an invitation. */
  hint?: string;
  hintLabel?: string;
  label: string;
  go: string;
}

/** Home screen: the balance as a slim forged strip that leads into the Schmiede. No bar, Funken are money, not progress. */
export function FunkenPurse({ balance, href, tier, hint, hintLabel, label, go }: PurseProps) {
  return (
    <a class={`funken-purse${hint ? ' ready' : ''}`} href={href} aria-label={label}>
      <FunkenCounter value={balance} size={34} remember="home" />
      <span class="purse-mid">
        {hint ? (
          <>
            <span class="purse-tier">{hintLabel}</span>
            <span class="purse-hint">{hint}</span>
          </>
        ) : (
          <>
            <span class="purse-tier">
              {tier.name} <b>{tier.mult}</b>
            </span>
            <HeatPips level={tier.index} />
          </>
        )}
      </span>
      <span class="purse-go">
        <AnvilGlyph size={22} />
        <span>{go}</span>
      </span>
    </a>
  );
}

/** Small anvil, the sign of the Schmiede. */
export function AnvilGlyph({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M2 6.500h4.500V5.500H21v3c-3.200.3-5.200 1.600-6 4.200V15h2.500v3.500h-11V15H9v-2.300C8.300 9.800 5.800 8.500 2 8.300z" />
    </svg>
  );
}
