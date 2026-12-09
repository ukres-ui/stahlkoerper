/** Login or new account with name and code. The code is turned into a key on the phone, it is never sent. */
import { useState } from 'preact/hooks';
import { createAccount, loginAccount, serverConfigured, setSyncUrl, syncUrl, type AccountOutcome } from '../../data/account';
import { account as text } from '../../i18n/de';
import { codeStrength, suggestCode } from '../../services/crypto';
import { haptics } from '../../services/haptics';
import { sounds } from '../../services/audio';
import { Banner, Button, Field, Segmented } from './base';
import { Sheet, toast } from './overlay';

export function ServerField() {
  const [value, setValue] = useState(syncUrl.value);
  return (
    <Field label={text.server} hint={text.serverHint}>
      <input
        class="input"
        type="url"
        inputMode="url"
        autoCapitalize="off"
        autoCorrect="off"
        spellcheck={false}
        placeholder="https://…workers.dev"
        value={value}
        onInput={(e) => setValue(e.currentTarget.value)}
        onBlur={() => void setSyncUrl(value.replace(/\/+$/, ''))}
      />
    </Field>
  );
}

export function AccountSheet({ initialMode, onClose }: { initialMode: 'login' | 'create'; onClose: () => void }) {
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    if (!name.trim() || !code.trim()) return setError(text.errors.missing);
    if (code.trim().length < 6) return setError(text.errors.short);
    setError('');
    setBusy(true);
    const outcome: AccountOutcome = await (mode === 'create' ? createAccount(name, code) : loginAccount(name, code));
    setBusy(false);
    if (outcome === 'ok') {
      sounds.success();
      haptics.success();
      toast(mode === 'create' ? text.doneCreate : text.doneLogin);
      onClose();
      return;
    }
    haptics.warning();
    setError(text.errors[outcome]);
  };

  const strength = codeStrength(code);
  return (
    <Sheet title={mode === 'create' ? text.create : text.login} onClose={onClose}>
      <form class="stack-s" onSubmit={(e) => void submit(e)} autocomplete="off">
        <Segmented
          label={text.title}
          value={mode}
          onChange={(m) => {
            setMode(m);
            setError('');
          }}
          options={[
            { value: 'login', label: text.login },
            { value: 'create', label: text.create },
          ]}
        />
        {!serverConfigured() && (
          <>
            <Banner tone="warn">{text.errors.server}</Banner>
            <ServerField />
          </>
        )}
        <Field label={text.name} hint={text.nameHint}>
          <input
            class="input"
            type="text"
            autoCapitalize="words"
            autoCorrect="off"
            autocomplete="off"
            maxLength={60}
            value={name}
            onInput={(e) => setName(e.currentTarget.value)}
          />
        </Field>
        <Field label={text.code} hint={mode === 'create' ? text.codeHint : undefined}>
          <input
            class="input"
            type={visible ? 'text' : 'password'}
            autoCapitalize="off"
            autoCorrect="off"
            autocomplete="off"
            spellcheck={false}
            maxLength={80}
            value={code}
            onInput={(e) => setCode(e.currentTarget.value)}
          />
        </Field>
        <div class="row-s wrap">
          <Button small variant="quiet" onClick={() => setVisible(!visible)}>
            {visible ? text.hide : text.show}
          </Button>
          {mode === 'create' && (
            <Button
              small
              onClick={() => {
                setCode(suggestCode());
                setVisible(true);
              }}
            >
              {text.suggest}
            </Button>
          )}
        </div>
        {mode === 'create' && code && <p class={`small ${strength === 0 ? 'warn' : 'muted'}`}>{text.strength[strength]}</p>}
        {mode === 'create' && <Banner tone="warn">{text.lostWarning}</Banner>}
        {mode === 'login' && <p class="small muted">{text.mergeNote}</p>}
        {error && (
          <Banner tone="bad">{error}</Banner>
        )}
        <Button variant="primary" big block type="submit" disabled={busy}>
          {busy ? text.working : mode === 'create' ? text.submitCreate : text.submitLogin}
        </Button>
      </form>
    </Sheet>
  );
}
