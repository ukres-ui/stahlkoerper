/** Keeps the screen on during training. Returns a release function. */
export function keepScreenOn(): () => void {
  let sentinel: WakeLockSentinel | undefined;
  let active = true;

  const request = async () => {
    if (!active || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
    try {
      sentinel = await navigator.wakeLock.request('screen');
      if (!active) void sentinel.release();
    } catch {
      /* low battery mode refuses the request */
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
