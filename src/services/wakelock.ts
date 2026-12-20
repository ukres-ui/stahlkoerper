/** Keeps the screen on during training. Returns a release function. */
export function keepScreenOn(): () => void {
  let sentinel: WakeLockSentinel | undefined;
  let active = true;
  let asking = false;

  const request = async () => {
    // One request at a time, and none while a lock is still held: a second sentinel would never be let go of.
    if (!active || asking || (sentinel && !sentinel.released) || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
    asking = true;
    try {
      const granted = await navigator.wakeLock.request('screen');
      if (active) sentinel = granted;
      else void granted.release().catch(() => {});
    } catch {
      /* low battery mode refuses the request */
    } finally {
      asking = false;
    }
  };
  const onVisibility = () => void request();

  void request();
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    active = false;
    document.removeEventListener('visibilitychange', onVisibility);
    void sentinel?.release().catch(() => {});
  };
}
