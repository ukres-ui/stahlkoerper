/** Shows a new recovery key once, and asks for the code before making one from the settings. */
import { useState } from 'preact/hooks';
import { makeRecoveryKey } from '../../data/account';
import { account as accountText, recoveryText as text } from '../../i18n/de';
import { sounds } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { textFile } from '../../services/share';
import { saveFiles } from '../share/save';
import { Banner, Button, Field, Switch } from './base';
import { Sheet, toast } from './overlay';

export function RecoveryKeyView({ keyText, onDone }: { keyText: string; onDone: () => void }) {
  const [kept, setKept] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(keyText);
      toast(text.copied);
    } catch {
      /* the key stays visible, it can be copied by hand */
    }
  };
  return (
    <div class="stack-s">
      <p class="small muted">{text.intro}</p>
      <p class="small">{text.yourKey}</p>
      <code class="recovery-key" aria-label={text.yourKey}>
        {keyText}
      </code>
      <Banner tone="warn">{text.writeDown}</Banner>
      <div class="row-s wrap">
        <Button small onClick={() => void copy()}>
          {text.copy}
        </Button>
        <Button small variant="quiet" icon="download" onClick={() => void saveFiles([textFile(text.fileName, text.fileText(keyText), 'text/plain')])}>
          {text.save}
        </Button>
      </div>
      <Switch label={text.saved} checked={kept} onChange={setKept} />
      <Button
        variant="primary"
        big
        block
        disabled={!kept}
        onClick={() => {
          sounds.success();
          haptics.success();
          onDone();
        }}
      >
        {text.done}
      </Button>
    </div>
  );
}

/** From the settings: needs the code again, then shows the key. */
export function RecoverySheet({ name, hasKey, onClose }: { name: string; hasKey: boolean; onClose: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [key, setKey] = useState<string>();

  const submit = async (event: Event) => {
    event.preventDefault();
    if (busy || !code.trim()) return;
    setBusy(true);
    setError('');
    const result = await makeRecoveryKey(name, code);
    setBusy(false);
    if ('key' in result) return setKey(result.key);
    haptics.warning();
    setError(result.error === 'ok' ? accountText.errors.error : accountText.errors[result.error]);
  };

  return (
    <Sheet title={text.title} onClose={onClose}>
      {key ? (
        <RecoveryKeyView keyText={key} onDone={onClose} />
      ) : (
        <form class="stack-s" onSubmit={(e) => void submit(e)} autocomplete="off">
          <p class="small muted">{text.intro}</p>
          {hasKey && <p class="small muted">{text.replaceHint}</p>}
          <Field label={text.askCode}>
            <input
              class="input"
              type="password"
              autoCapitalize="off"
              autoCorrect="off"
              autocomplete="off"
              spellcheck={false}
              value={code}
              onInput={(e) => setCode(e.currentTarget.value)}
            />
          </Field>
          {error && <Banner tone="bad">{error}</Banner>}
          <Button variant="primary" big block type="submit" disabled={busy || !code.trim()}>
            {busy ? accountText.working : hasKey ? text.replace : text.make}
          </Button>
        </form>
      )}
    </Sheet>
  );
}
