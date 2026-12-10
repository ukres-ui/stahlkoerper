import { render } from 'preact';
import '../ui/design/tokens.css';
import '../ui/design/base.css';
import '../ui/design/components.css';
import '../ui/design/motion.css';
import '../ui/design/pages.css';
import { db } from '../data/db';
import { refresh } from '../data/store';
import { ensureBaseRows } from '../data/repo';
import { refreshArena } from '../data/arena';
import { startAccount } from '../data/account';
import { App } from './App';
import { Failure } from './Failure';
import { startEffects } from './effects';
import { startRouter } from './router';

const root = document.getElementById('app')!;

async function boot() {
  try {
    await db.open();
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
