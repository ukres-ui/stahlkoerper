import '../storage-prefix';
import { render } from 'preact';
import { IS_BETA } from '../channel';
import { beta } from '../i18n/beta.de';
import '../ui/design/tokens.css';
import '../ui/design/base.css';
import '../ui/design/components.css';
import '../ui/design/motion.css';
import '../ui/design/pages.css';
import { accountErrors } from '../i18n/account-errors.de';
import { toast } from '../ui/components/overlay';
import { db } from '../data/db';
import { migrateFromLegacy } from '../data/migrate-v2';
import { refresh } from '../data/store';
import { ensureBaseRows } from '../data/repo';
import { refreshArena } from '../data/arena';
import { startAccount } from '../data/account';
import { App } from './App';
import { Failure } from './Failure';
import { startEffects } from './effects';
import { startRouter } from './router';

const root = document.getElementById('app')!;
if (IS_BETA) {
  document.title = beta.title;
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', beta.title);
  document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', `${import.meta.env.BASE_URL}icons/beta-apple-touch-icon.png`);
  document.querySelector('link[rel="icon"]')?.setAttribute('href', `${import.meta.env.BASE_URL}icons/beta-icon-192.png`);
}

// A full storage makes a save fail deep inside some button handler, where nobody is listening. Say so (once in a
// while) instead of letting it pass unseen; the person otherwise believes the entry was saved.
let lastFullWarning = 0;
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason as { name?: string; inner?: { name?: string } } | null | undefined;
  if (reason?.name !== 'QuotaExceededError' && reason?.inner?.name !== 'QuotaExceededError') return;
  if (Date.now() - lastFullWarning < 10_000) return;
  lastFullWarning = Date.now();
  toast(accountErrors.reasons.storage, { duration: 8000 });
});

async function boot() {
  try {
    await db.open();
    // Version 2 starts by copying the data of Version 1.x once (the old database is only read).
    await migrateFromLegacy(db);
    // First the base rows and migrations, then the screens read the result.
    await ensureBaseRows();
    await refresh();
    // Arena rewards are part of the Funken balance, so they are loaded before the first screen.
    await refreshArena().catch(() => undefined);
  } catch (error) {
    render(<Failure error={error} database />, root);
    return;
  }
  startRouter();
  startEffects();
  render(<App />, root);
  void startAccount().catch(() => undefined);
}

void boot();
