/** Offers a new version, but never in the middle of a workout (chapter 3.5). */
import { useEffect, useState } from 'preact/hooks';
import { useRegisterSW } from 'virtual:pwa-register/preact';
import { Button, IconButton } from '../ui/components/base';
import { Sheet, toast } from '../ui/components/overlay';
import { common, update as text } from '../i18n/de';
import { getMeta, setMeta } from '../data/repo';
import { busy } from './state';
import { applyUpdate, connectUpdates, isNewRelease, markUpdateReady, startAutoCheck } from './update';

export function UpdatePrompt() {
  const [whatsNew, setWhatsNew] = useState(false);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // A phone app often stays open or sleeps for days: look for updates at the start, when the app comes back to the
      // front, when the connection returns and every hour (all in update.ts), and let the settings ask for it by hand.
      connectUpdates(registration, updateServiceWorker);
      startAutoCheck();
    },
  });

  useEffect(() => {
    if (needRefresh) markUpdateReady();
  }, [needRefresh]);

  useEffect(() => {
    if (!offlineReady) return;
    toast(text.offlineReady);
    setOfflineReady(false);
  }, [offlineReady, setOfflineReady]);

  useEffect(() => {
    void getMeta<string>('seenVersion').then((seen) => {
      // Only a new release has news; a fix release (2.0.0 to 2.0.1) must not show the old notes again.
      if (seen && isNewRelease(seen, __APP_VERSION__)) setWhatsNew(true);
      if (seen !== __APP_VERSION__) void setMeta('seenVersion', __APP_VERSION__);
    });
  }, []);

  return (
    <>
      {needRefresh && !busy.value && (
        <div class="update-bar" role="status">
          <span class="grow">{text.ready}</span>
          <Button small variant="primary" onClick={() => void applyUpdate()}>
            {text.apply}
          </Button>
          <IconButton icon="close" label={common.close} onClick={() => setNeedRefresh(false)} />
        </div>
      )}
      {whatsNew && (
        <Sheet title={text.whatsNew} onClose={() => setWhatsNew(false)}>
          <ul class="bullets">
            {text.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  );
}
