/** Offers a new version, but never in the middle of a workout (chapter 3.5). */
import { useEffect, useState } from 'preact/hooks';
import { useRegisterSW } from 'virtual:pwa-register/preact';
import { Button, IconButton } from '../ui/components/base';
import { Sheet, toast } from '../ui/components/overlay';
import { common, update as text } from '../i18n/de';
import { fullDate } from '../i18n/format';
import { versionsText, type Version } from '../i18n/versionen.de';
import { getMeta, setMeta } from '../data/repo';
import { busy } from './state';
import { navigate } from './router';
import { applyUpdate, connectUpdates, markUpdateReady, startAutoCheck } from './update';
import { versionsSince } from './versions';

export function UpdatePrompt() {
  const [whatsNew, setWhatsNew] = useState<Version[]>([]);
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
      // After every update (also a small fix) the news of the new version show once; the first start has none.
      if (seen) setWhatsNew(versionsSince(seen, __APP_VERSION__));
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
      {whatsNew.length > 0 && (
        <Sheet title={versionsText.sheetTitle(whatsNew[0]!.id)} onClose={() => setWhatsNew([])}>
          {whatsNew.map((v) => (
            <section key={v.id} class="news">
              {whatsNew.length > 1 && (
                <h3 class="news-head">
                  {v.id} <span class="muted">{fullDate(v.day)}</span>
                </h3>
              )}
              <p class="news-title">{v.title}</p>
              <ul class="bullets">
                {v.points.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </section>
          ))}
          <Button
            block
            onClick={() => {
              setWhatsNew([]);
              navigate('versionen');
            }}
          >
            {versionsText.seeAll}
          </Button>
        </Sheet>
      )}
    </>
  );
}
