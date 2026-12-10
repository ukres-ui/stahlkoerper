/**
 * The Funken as something you can see: the Glut-Münze (a coin of glowing steel), a counter that counts and pulses,
 * and the compact purse on the home screen. Reusable wherever Funken are shown or paid out.
 */
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { num } from '../../i18n/format';

let coinSeq = 0;

const calm = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The coin itself. Colours are fixed: the currency looks the same whatever accent colour is equipped. */
export function GlutCoin({ size = 28, class: extra }: { size?: number; class?: string }) {
  const [id] = useState(() => `gc${++coinSeq}`);
  return (
    <svg class={`glut-coin${extra ? ` ${extra}` : ''}`} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}a`} cx="42%" cy="36%" r="70%">
          <stop offset="0" stop-color="#ffe9ad" />
          <stop offset="0.38" stop-color="#ffab45" />
          <stop offset="0.78" stop-color="#ee5a24" />
          <stop offset="1" stop-color="#a02c0c" />
        </radialGradient>
        <radialGradient id={`${id}b`} cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="#fff6d6" stop-opacity="0.95" />
          <stop offset="0.55" stop-color="#ffc45e" stop-opacity="0.5" />
          <stop offset="1" stop-color="#ff8a3d" stop-opacity="0" />
        </radialGradient>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#6a4a35" />
          <stop offset="1" stop-color="#22140d" />
        </linearGradient>
      </defs>
      {/* Scorched rim with hammer marks */}
      <circle cx="24" cy="24" r="22.5" fill={`url(#${id}c)`} />
      <g stroke="#120a06" stroke-width="1.6" stroke-linecap="round" opacity="0.7">
        {Array.from({ length: 16 }, (_, i) => {
          const a = (Math.PI * 2 * i) / 16;
          return <line key={i} x1={24 + Math.cos(a) * 19.6} y1={24 + Math.sin(a) * 19.6} x2={24 + Math.cos(a) * 21.8} y2={24 + Math.sin(a) * 21.8} />;
        })}
      </g>
      <circle cx="24" cy="24" r="17.5" fill={`url(#${id}a)`} />
      <circle class="glut-coin-glow" cx="24" cy="24" r="17.5" fill={`url(#${id}b)`} />
      <circle cx="24" cy="24" r="17.5" fill="none" stroke="#ffd595" stroke-opacity="0.55" stroke-width="1" />
      {/* The spark: a four-point star with a small companion */}
      <path d="M24 10.5c1 6.6 2.4 9.4 9.5 11.5-7.100 2.100-8.500 4.900-9.500 11.500-1-6.600-2.400-9.400-9.500-11.500 7.100-2.100 8.500-4.900 9.500-11.500z" fill="#fff8e1" />
      <path d="M33.200 28.500c.4 2.300.9 3.200 3.300 4-2.400.8-2.900 1.700-3.300 4-.4-2.300-.9-3.200-3.300-4 2.400-.8 2.900-1.700 3.300-4z" fill="#fff8e1" opacity="0.85" />
      <path d="M11.500 17.500a14 14 0 0 1 9-7.600" fill="none" stroke="#fff" stroke-opacity="0.45" stroke-width="1.6" stroke-linecap="round" />
    </svg>
  );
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
