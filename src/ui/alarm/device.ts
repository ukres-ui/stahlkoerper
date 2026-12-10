/** Screen wake lock and battery for the night mode, both with their real state so the screen can be honest. */
import { useEffect, useState } from 'preact/hooks';

/** True while the screen is really kept on; undefined until the first answer. */
export function useWakeLock(on: boolean): boolean | undefined {
  const [held, setHeld] = useState<boolean>();
  useEffect(() => {
    if (!on) return;
    let sentinel: WakeLockSentinel | undefined;
    let active = true;
    const request = async () => {
      if (!active || document.visibilityState !== 'visible') return;
      if (!('wakeLock' in navigator)) return setHeld(false);
      try {
        sentinel = await navigator.wakeLock.request('screen');
        if (!active) return void sentinel.release();
        setHeld(true);
      } catch {
        // Low power mode refuses.
        setHeld(false);
      }
    };
    const again = () => void request();
    again();
    document.addEventListener('visibilitychange', again);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', again);
      void sentinel?.release().catch(() => {});
    };
  }, [on]);
  return held;
}

interface BatteryLike extends EventTarget {
  level: number;
  charging: boolean;
}

/** Only some browsers tell (not the iPhone). */
export function useBattery(): { percent: number; charging: boolean } | undefined {
  const [state, setState] = useState<{ percent: number; charging: boolean }>();
  useEffect(() => {
    let battery: BatteryLike | undefined;
    const read = () => battery && setState({ percent: Math.round(battery.level * 100), charging: battery.charging });
    void (navigator as Navigator & { getBattery?: () => Promise<BatteryLike> })
      .getBattery?.()
      .then((b) => {
        battery = b;
        b.addEventListener('chargingchange', read);
        b.addEventListener('levelchange', read);
        read();
      })
      .catch(() => {});
    return () => {
      battery?.removeEventListener('chargingchange', read);
      battery?.removeEventListener('levelchange', read);
    };
  }, []);
  return state;
}

/** The clock, redrawn every second. */
export function useNow(every = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), every);
    const seen = () => setNow(Date.now());
    document.addEventListener('visibilitychange', seen);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', seen);
    };
  }, [every]);
  return now;
}
