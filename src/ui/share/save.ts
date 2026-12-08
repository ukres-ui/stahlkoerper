import { common } from '../../i18n/de';
import { shareFiles, type ShareResult } from '../../services/share';
import { confirmDialog, toast } from '../components/overlay';

/** Shares or saves files. If the tap has expired meanwhile, a second tap gives a fresh permission. */
export async function saveFiles(files: File[], title?: string): Promise<ShareResult> {
  const result = await shareFiles(files, title);
  if (result !== 'failed') return result;
  if (!(await confirmDialog({ title: common.shareAgain, confirm: common.save }))) return 'cancelled';
  const again = await shareFiles(files, title);
  if (again === 'failed') toast(common.shareFailed);
  return again;
}
