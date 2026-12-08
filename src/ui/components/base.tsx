import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon, type IconName } from '../design/icons';
import { back } from '../../app/router';
import { common } from '../../i18n/de';
import { parseNumber } from '../../domain/util';
import { inputValue, num } from '../../i18n/format';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { burstAt } from '../fx/sparks';

type ButtonVariant = 'primary' | 'ghost' | 'quiet' | 'danger' | 'good' | 'default';

interface ButtonProps {
  children: ComponentChildren;
  onClick?: (event: MouseEvent) => void;
  href?: string;
  variant?: ButtonVariant;
  icon?: IconName;
  block?: boolean;
  big?: boolean;
  small?: boolean;
  disabled?: boolean;
  type?: 'button' | 'submit';
  label?: string;
  class?: string;
}

export function Button({ children, onClick, href, variant = 'default', icon, block, big, small, disabled, type, label, class: extra }: ButtonProps) {
  const cls = ['btn', variant !== 'default' && variant, block && 'block', big && 'big', small && 'small', extra].filter(Boolean).join(' ');
  const handle = (event: MouseEvent) => {
    unlockAudio();
    haptics.tap();
    if (variant === 'primary') burstAt(event.clientX, event.clientY);
    onClick?.(event);
  };
  const content = (
    <>
      {icon && <Icon name={icon} size={big ? 28 : 22} />}
      <span>{children}</span>
    </>
  );
  if (href && !disabled) {
    return (
      <a class={cls} href={href} onClick={handle} aria-label={label}>
        {content}
      </a>
    );
  }
  return (
    <button type={type ?? 'button'} class={cls} onClick={handle} disabled={disabled} aria-label={label}>
      {content}
    </button>
  );
}

export function IconButton({
  icon,
  label,
  onClick,
  href,
  filled,
  pressed,
  size,
}: {
  icon: IconName;
  label: string;
  onClick?: () => void;
  href?: string;
  filled?: boolean;
  pressed?: boolean;
  size?: number;
}) {
  const cls = `icon-btn${filled ? ' filled' : ''}`;
  const handle = () => {
    unlockAudio();
    onClick?.();
  };
  return href ? (
    <a class={cls} href={href} aria-label={label} onClick={handle}>
      <Icon name={icon} size={size} />
    </a>
  ) : (
    <button type="button" class={cls} aria-label={label} aria-pressed={pressed} onClick={handle}>
      <Icon name={icon} size={size} />
    </button>
  );
}

/** Scrollable page inside the tab shell. */
export function Page({
  title,
  backTo,
  actions,
  children,
  enter = true,
}: {
  title: ComponentChildren;
  backTo?: string;
  actions?: ComponentChildren;
  children: ComponentChildren;
  enter?: boolean;
}) {
  return (
    <main class={`page${enter ? ' enter' : ''}`}>
      <header class="page-head">
        {backTo && <IconButton icon="left" label={common.back} onClick={() => back(backTo)} />}
        <h1>{title}</h1>
        {actions}
      </header>
      {children}
    </main>
  );
}

export function Section({ title, action, children }: { title?: string; action?: ComponentChildren; children: ComponentChildren }) {
  return (
    <section class="section">
      {(title || action) && (
        <div class="section-head">
          {title && <h3>{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Banner({
  tone = 'info',
  children,
  icon,
  action,
}: {
  tone?: 'info' | 'warn' | 'bad' | 'good';
  children: ComponentChildren;
  icon?: IconName;
  action?: ComponentChildren;
}) {
  const fallback: Record<string, IconName> = { info: 'info', warn: 'warning', bad: 'warning', good: 'check' };
  return (
    <div class={`banner ${tone === 'info' ? '' : tone}`} role={tone === 'bad' ? 'alert' : undefined}>
      <Icon name={icon ?? fallback[tone]!} size={20} />
      <div class="grow stack-s">
        <div>{children}</div>
        {action}
      </div>
    </div>
  );
}

export function Empty({ icon, title, children, action }: { icon: IconName; title: string; children?: ComponentChildren; action?: ComponentChildren }) {
  return (
    <div class="empty">
      <Icon name={icon} size={44} class="floating" />
      <h3>{title}</h3>
      {children && <p class="small">{children}</p>}
      {action}
    </div>
  );
}

export function Meter({ value, max, tone, shine, label }: { value: number; max: number; tone?: 'accent' | 'good' | 'steel' | 'warn'; shine?: boolean; label: string }) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div
      class={['meter', tone, shine && 'shine'].filter(Boolean).join(' ')}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      aria-valuenow={Math.round(Math.min(value, max))}
    >
      <i style={{ transform: `scaleX(${ratio})` }} />
    </div>
  );
}

export function Stat({ value, label }: { value: ComponentChildren; label: string }) {
  return (
    <div class="stat">
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

/** Counts up to the value; used for the large numbers. */
export function CountUp({ value, digits = 0, duration = 700 }: { value: number; digits?: number; duration?: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(0);
  useEffect(() => {
    if (document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(value);
      from.current = value;
      return;
    }
    const start = performance.now();
    const begin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      const current = begin + (value - begin) * eased;
      from.current = current;
      setShown(t === 1 ? value : current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);
  return <span class="num">{num(digits ? shown : Math.round(shown), digits)}</span>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ComponentChildren }) {
  return (
    <label class="field">
      <span>{label}</span>
      {children}
      {hint && <small class="hint">{hint}</small>}
    </label>
  );
}

export function TextInput(props: { value: string; onCommit: (v: string) => void; placeholder?: string; label?: string; maxLength?: number }) {
  const [value, setValue] = useState(props.value);
  useEffect(() => setValue(props.value), [props.value]);
  return (
    <input
      class="input"
      type="text"
      value={value}
      placeholder={props.placeholder}
      aria-label={props.label}
      maxLength={props.maxLength ?? 80}
      onInput={(e) => setValue(e.currentTarget.value)}
      onBlur={() => props.onCommit(value.trim())}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
}

/** Decimal input that accepts a German comma. `onChange` receives undefined for an empty field. */
export function NumberInput({
  value,
  onChange,
  unit,
  placeholder,
  label,
  min = 0,
  max,
  integer,
  autoFocus,
}: {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  unit?: string;
  placeholder?: string;
  label?: string;
  min?: number;
  max?: number;
  integer?: boolean;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState(inputValue(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(inputValue(value));
  }, [value]);

  const interpret = (raw: string) => {
    const parsed = parseNumber(raw);
    if (parsed === undefined) return undefined;
    const clamped = Math.min(max ?? Infinity, Math.max(min, parsed));
    return integer ? Math.round(clamped) : clamped;
  };
  const input = (
    <input
      class="input"
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      autoComplete="off"
      value={text}
      placeholder={placeholder}
      aria-label={label}
      autoFocus={autoFocus}
      onFocus={(e) => {
        focused.current = true;
        e.currentTarget.select();
      }}
      onInput={(e) => {
        setText(e.currentTarget.value);
        const next = interpret(e.currentTarget.value);
        if (next !== undefined || !e.currentTarget.value) onChange(next);
      }}
      onBlur={() => {
        focused.current = false;
        const next = interpret(text);
        setText(inputValue(next));
        onChange(next);
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
  return unit ? (
    <div class="input-unit">
      {input}
      <em>{unit}</em>
    </div>
  ) : (
    input
  );
}

export function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label class="switch-row">
      <span class="grow">
        <span class="item-title">{label}</span>
        {hint && <span class="item-sub" style={{ display: 'block' }}>{hint}</span>}
      </span>
      <span class="switch">
        <input
          type="checkbox"
          role="switch"
          checked={checked}
          onChange={(e) => {
            unlockAudio();
            sounds.tap();
            onChange(e.currentTarget.checked);
          }}
        />
        <i />
      </span>
    </label>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  return (
    <div class="segmented" role="group" aria-label={label}>
      <i style={{ width: `calc((100% - 8px) / ${options.length})`, translate: `${index * 100}% 0` }} />
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chips<T extends string | number>({
  options,
  selected,
  onToggle,
  label,
  scroll,
}: {
  options: { value: T; label: string }[];
  selected: readonly T[];
  onToggle: (v: T) => void;
  label: string;
  scroll?: boolean;
}) {
  return (
    <div class={`chips${scroll ? ' scroll' : ''}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          class="chip"
          aria-pressed={selected.includes(o.value)}
          onClick={() => {
            unlockAudio();
            haptics.tap();
            onToggle(o.value);
          }}
        >
          {selected.includes(o.value) && <Icon name="check" size={16} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({
  value,
  onChange,
  min = 0,
  max = 999,
  step = 1,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const set = (v: number) => onChange(Math.min(max, Math.max(min, v)));
  return (
    <div class="stepper" role="group" aria-label={label}>
      <button
        type="button"
        aria-label={common.less}
        onClick={() => {
          haptics.tap();
          set(value - step);
        }}
      >
        <Icon name="minus" size={30} />
      </button>
      <input
        class="num"
        type="text"
        inputMode="numeric"
        aria-label={label}
        value={text}
        onFocus={(e) => e.currentTarget.select()}
        onInput={(e) => {
          setText(e.currentTarget.value);
          const n = parseNumber(e.currentTarget.value);
          if (n !== undefined) set(Math.round(n));
        }}
        onBlur={() => setText(String(value))}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <button
        type="button"
        aria-label={common.more}
        onClick={() => {
          haptics.tap();
          set(value + step);
        }}
      >
        <Icon name="plus" size={30} />
      </button>
    </div>
  );
}

export type DivProps = JSX.HTMLAttributes<HTMLDivElement>;
