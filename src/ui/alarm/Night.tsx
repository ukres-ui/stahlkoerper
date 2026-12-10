/** Bedside clock: nearly black, big ember digits, and the honest state of sound, screen and camera. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { alarmText as text, untilText } from '../../i18n/alarm.de';
import { longDay, time } from '../../i18n/format';
import { Icon } from '../design/icons';
import { useBattery, useNow, useWakeLock } from './device';
import { chime, soundRuns, unlockAlarmSound } from './sound';

export type CameraState = 'none' | 'checking' | 'ok' | 'failed';

export function Night({
  next,
  snoozeUntil,
  camera,
  notice,
  onOff,
}: {
  next?: number;
  snoozeUntil?: number;
  camera: CameraState;
  notice?: string;
  onOff: () => void;
}) {
  const now = useNow();
  const wake = useWakeLock(true);
  const battery = useBattery();
  /** The details step back after a while; a tap brings them up again. */
  const [touched, setTouched] = useState(0);
  const [dim, setDim] = useState(false);
  useEffect(() => {
    setDim(false);
    const timer = setTimeout(() => setDim(true), 20_000);
    return () => clearTimeout(timer);
  }, [touched, snoozeUntil, notice]);

  // The digits wander a little every minute, so nothing burns into the display.
  const minute = Math.floor(now / 60_000);
  const [hours, minutes] = time(now).split(':');
  const target = snoozeUntil ?? next;
  const sound = soundRuns();
  const trouble = !sound || wake === false || camera === 'failed';

  const touch = () => {
    unlockAlarmSound();
    setTouched((n) => n + 1);
  };

  return (
    <main class={`fullscreen al-night${dim ? ' dim' : ''}`} onClick={touch}>
      <div class="al-night-drift" style={{ translate: `${((minute % 5) - 2) * 6}px ${((minute % 7) - 3) * 9}px` }}>
        <p class="al-night-time" role="timer" aria-label={time(now)}>
          {hours}
          <span>:</span>
          {minutes}
        </p>
        <p class="al-night-date">{longDay(now)}</p>
        {target !== undefined && (
          <p class="al-night-next">
            {snoozeUntil ? text.snoozing(time(snoozeUntil)) : text.ringsAt(time(target))}
            <br />
            {untilText(target - now)}
          </p>
        )}
      </div>

      <div class="al-night-foot">
        {notice && <p class="al-night-notice">{notice}</p>}
        <ul class={`al-ready${trouble ? ' trouble' : ''}`}>
          <li class={sound ? undefined : 'bad'}>
            <Icon name={sound ? 'check' : 'warning'} size={18} />
            <span>
              {sound ? text.readySound : text.tapForSound}
              {sound && <small>{text.readySoundTip}</small>}
            </span>
          </li>
          {wake !== undefined && (
            <li class={wake ? undefined : 'bad'}>
              <Icon name={wake ? 'check' : 'warning'} size={18} />
              <span>
                {wake ? text.readyWake : text.noWake}
                {!wake && <small>{text.noWakeTip}</small>}
              </span>
            </li>
          )}
          {camera !== 'none' && (
            <li class={camera === 'failed' ? 'bad' : undefined}>
              <Icon name={camera === 'failed' ? 'warning' : camera === 'ok' ? 'check' : 'more'} size={18} />
              <span>
                {camera === 'ok' ? text.readyCamera : camera === 'failed' ? text.noCamera : text.checkingCamera}
                {camera === 'failed' && <small>{text.noCameraTip}</small>}
              </span>
            </li>
          )}
        </ul>
        <p class="al-night-power">
          <Icon name="bolt" size={18} />
          {battery ? (battery.charging ? text.charging(battery.percent) : text.battery(battery.percent)) : text.plug}
        </p>
        <p class="al-night-hint">{text.dimHint}</p>
        <div class="al-night-actions">
          <button
            type="button"
            class="al-night-test"
            aria-label={text.soundCheck}
            onClick={() => {
              unlockAlarmSound();
              chime();
            }}
          >
            <Icon name="volume" size={20} />
          </button>
          <HoldButton label={text.holdOff} onHold={onOff} />
        </div>
      </div>
    </main>
  );
}

/** Must be held for a moment, so a sleepy hand or a blanket does not switch the alarm off. */
export function HoldButton({ label, onHold }: { label: string; onHold: () => void }) {
  const [held, setHeld] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const start = () => {
    clearTimeout(timer.current);
    setHeld(true);
    timer.current = setTimeout(onHold, 1200);
  };
  const stop = () => {
    clearTimeout(timer.current);
    setHeld(false);
  };
  useEffect(() => stop, []);
  const key = (e: KeyboardEvent) => e.key === 'Enter' || e.key === ' ';
  return (
    <button
      type="button"
      class={`al-hold${held ? ' held' : ''}`}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => key(e) && !e.repeat && start()}
      onKeyUp={(e) => key(e) && stop()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span>{label}</span>
    </button>
  );
}
