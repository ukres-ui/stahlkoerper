/** Last line of defence: crashed screens and an unavailable database. Data stays exportable. */
import { Button } from '../ui/components/base';
import { Icon } from '../ui/design/icons';
import { createBackup, markBackupDone } from '../data/backup';
import { errors } from '../i18n/de';
import { download, shareFiles, textFile } from '../services/share';
import { toDayKey } from '../domain/dates';

async function exportAll() {
  const backup = await createBackup();
  const file = textFile(`stahlkoerper-${toDayKey(new Date())}.json`, JSON.stringify(backup), 'application/json');
  const result = await shareFiles([file], 'Stahlkörper Backup');
  // The share sheet refused: fall back to a download, without counting it as a safe backup.
  if (result === 'failed') download(file);
  else if (result !== 'cancelled') await markBackupDone();
}

export function Failure({ error, database }: { error: unknown; database?: boolean }) {
  return (
    <main class="page center">
      <Icon name="warning" size={48} class="warn" />
      <h1>{database ? errors.dbTitle : errors.title}</h1>
      <p class="muted">{database ? errors.dbText : errors.text}</p>
      <Button variant="primary" block onClick={() => location.reload()}>
        {errors.reload}
      </Button>
      {!database && (
        <Button variant="ghost" block icon="download" onClick={() => void exportAll()}>
          {errors.export}
        </Button>
      )}
      <details class="small muted">
        <summary>{errors.details}</summary>
        <pre class="error-detail">{error instanceof Error ? `${error.name}: ${error.message}\n${error.stack ?? ''}` : String(error)}</pre>
      </details>
    </main>
  );
}
