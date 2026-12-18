import { IS_BETA } from '../channel';

/**
 * Address of the sync server (see server/README.md). Empty until the server is set up; it can also be entered in
 * the settings, which is stored on the phone and wins over this value.
 */
export const DEFAULT_SYNC_URL = IS_BETA ? '' : 'https://stahlkoerper-sync.stahlkoerper.workers.dev';
