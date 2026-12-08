/** Offers a new version, but never in the middle of a workout (chapter 3.5). */
import { useEffect, useState } from 'preact/hooks';
import { useRegisterSW } from 'virtual:pwa-register/preact';
import { Button, IconButton } from '../ui/components/base';
import { Sheet, toast } from '../ui/components/overlay';
import { common, update as text } from '../i18n/de';
import { getMeta, setMeta } from '../data/repo';
import { busy } from './state';

export function UpdatePrompt() {
  const [whatsNew, setWhatsNew] = useState(false);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // A phone app often stays open for days: look for updates now and then.
      if (registration) setInterval(() => void registration.update().catch(() => {}), 60 * 60 * 1000);
    },
  });

  useEffect(() => {
    if (!offlineReady) return;
    toast(text.offlineReady);
    setOfflineReady(false);
  }, [offlineReady, setOfflineReady]);

  useEffect(() => {
    void getMeta<string>('seenVersion').then((seen) => {
      if (seen && seen !== __APP_VERSION__) setWhatsNew(true);
      if (seen !== __APP_VERSION__) void setMeta('seenVersion', __APP_VERSION__);
    });
  }, []);

  return (
    <>
      {needRefresh && !busy.value && (
        <div class="update-bar" role="status">
          <span class="grow">{text.ready}</span>
          <Button small variant="primary" onClick={() => void updateServiceWorker(true)}>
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
