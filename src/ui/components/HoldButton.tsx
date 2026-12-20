/** Must be held for a moment, so a recording is not stopped by accident. A white ring closes while you hold. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { haptics } from '../../services/haptics';
import { Icon, type IconName } from '../design/icons';

export function HoldButton({ label, icon, onHold, ms = 900 }: { label: string; icon: IconName; onHold: () => void; ms?: number }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef(0);
  // Leaving the screen while the ring is closing must not fire the action later.
  useEffect(() => () => clearTimeout(timer.current), []);
  const start = () => {
    setHolding(true);
    haptics.tap();
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setHolding(false);
      haptics.success();
      onHold();
    }, ms);
  };
  const cancel = () => {
    clearTimeout(timer.current);
    setHolding(false);
  };
  return (
    <button
      type="button"
      class={`hold-button${holding ? ' holding' : ''}`}
      style={{ '--hold': `${ms}ms` }}
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !e.repeat && start()}
      onKeyUp={cancel}
      aria-label={label}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="46" />
      </svg>
      <Icon name={icon} size={28} />
    </button>
  );
}
