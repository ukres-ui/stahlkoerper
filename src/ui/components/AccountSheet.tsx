/** Login or new account with name and code. The code is turned into a key on the phone, it is never sent. */
import { useState } from 'preact/hooks';
import { createAccount, lastDetail, lastReason, loginAccount, loginSaved, makeRecoveryKey, recoverAccount, serverConfigured, setSyncUrl, syncUrl, type AccountOutcome } from '../../data/account';
import { accountErrors } from '../../i18n/account-errors.de';
import { account as text, recoveryText } from '../../i18n/de';
import { codeStrength, suggestCode } from '../../services/crypto';
import { isRecoveryKey } from '../../services/recovery';
import { haptics } from '../../services/haptics';
import { sounds } from '../../services/audio';
import { Banner, Button, Field, Segmented } from './base';
import { Sheet, toast } from './overlay';
import { RecoveryKeyView } from './RecoverySheet';
import { Icon } from '../design/icons';
import '../design/settings.css';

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

type Mode = 'login' | 'create' | 'recover';
type View = { kind: 'form' } | { kind: 'key'; key: string } | { kind: 'found'; name: string; code: string };

export function AccountSheet({ initialMode, onClose }: { initialMode: 'login' | 'create'; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [view, setView] = useState<View>({ kind: 'form' });
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const fail = (outcome: Exclude<AccountOutcome, 'ok'>) => {
    haptics.warning();
    const failed = outcome === 'error' || outcome === 'offline';
    // The reason says what really happened; the plain outcome text is only the fallback.
    const reason = failed && lastReason.value ? accountErrors.reasons[lastReason.value] : undefined;
    const detail = failed && lastDetail.value ? accountErrors.detail(lastDetail.value) : '';
    setError((recoveryErrors(outcome) ?? reason ?? text.errors[outcome]) + detail);
  };
  const crash = (error: unknown) => {
    setBusy(false);
    haptics.warning();
    setError(accountErrors.crash + accountErrors.detail(error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 120) : 'unknown'));
  };
  const recoveryErrors = (outcome: AccountOutcome) => (mode === 'recover' && outcome === 'none' ? recoveryText.noKey : undefined);

  const submit = (event: Event) => {
    event.preventDefault();
    if (busy) return;
    // Whatever throws in here must end the waiting state and say so.
    run().catch(crash);
  };

  const run = async () => {
    setError('');
    if (mode === 'recover') {
      if (!isRecoveryKey(recoveryKey)) return setError(recoveryText.badKey);
      setBusy(true);
      const found = await recoverAccount(recoveryKey);
      setBusy(false);
      if (found.outcome !== 'ok') return fail(found.outcome);
      sounds.success();
      haptics.success();
      return setView({ kind: 'found', name: found.name ?? '', code: found.code ?? '' });
    }
    if (!name.trim() || !code.trim()) return setError(text.errors.missing);
    if (code.trim().length < 6) return setError(text.errors.short);
    setBusy(true);
    const outcome = await (mode === 'create' ? createAccount(name, code) : loginAccount(name, code));
    if (outcome !== 'ok') {
      setBusy(false);
      return fail(outcome);
    }
    sounds.success();
    haptics.success();
    if (!loginSaved.value) toast(accountErrors.notSaved, { duration: 9000 });
    if (mode === 'login') {
      setBusy(false);
      toast(text.doneLogin);
      return onClose();
    }
    // A new account gets its recovery key right away, while the code is still at hand.
    const made = await makeRecoveryKey(name, code);
    setBusy(false);
    if ('key' in made) return setView({ kind: 'key', key: made.key });
    toast(recoveryText.failMake, { duration: 6000 });
    onClose();
  };

  if (view.kind === 'key') {
    return (
      <Sheet title={recoveryText.title} onClose={onClose}>
        <Banner tone="good">{text.doneCreate}</Banner>
        <RecoveryKeyView keyText={view.key} onDone={onClose} />
      </Sheet>
    );
  }

  if (view.kind === 'found') {
    return (
      <Sheet title={recoveryText.foundTitle} onClose={onClose}>
        <div class="stack-s">
          <Banner tone="good">{recoveryText.foundText(view.name, view.code)}</Banner>
          <Button variant="primary" block onClick={onClose}>
            {recoveryText.done}
          </Button>
        </div>
      </Sheet>
    );
  }

  const strength = codeStrength(code);
  const title = mode === 'create' ? text.create : mode === 'recover' ? recoveryText.recoverTitle : text.login;
  return (
    <Sheet title={title} onClose={onClose}>
      <form class="stack-s" onSubmit={submit} autocomplete="off">
        {mode !== 'recover' && (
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
        )}
        {!serverConfigured() && (
          <>
            <Banner tone="warn">{text.errors.server}</Banner>
            <ServerField />
          </>
        )}

        {mode === 'recover' ? (
          <Field label={recoveryText.keyField} hint={recoveryText.keyHint}>
            <input
              class="input ac-code"
              type="text"
              autoCapitalize="characters"
              autoCorrect="off"
              autocomplete="off"
              spellcheck={false}
              maxLength={40}
              value={recoveryKey}
              onInput={(e) => setRecoveryKey(e.currentTarget.value)}
            />
          </Field>
        ) : (
          <>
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
                    try {
                      setCode(suggestCode());
                      setVisible(true);
                    } catch {
                      setError(accountErrors.reasons.insecure);
                    }
                  }}
                >
                  {text.suggest}
                </Button>
              )}
            </div>
          </>
        )}

        {mode === 'create' && code && (
          <p class={strength === 0 ? 'ac-flag' : 'ac-note'} aria-live="polite">
            {strength === 0 && <Icon name="warning" size={16} />}
            <span>{text.strength[strength]}</span>
          </p>
        )}
        {mode === 'create' && <Banner tone="warn">{text.lostWarning}</Banner>}
        {mode === 'login' && <p class="ac-note">{text.mergeNote}</p>}
        {error && <Banner tone="bad">{error}</Banner>}
        <Button variant="primary" block type="submit" disabled={busy}>
          {busy ? text.working : mode === 'create' ? text.submitCreate : mode === 'recover' ? recoveryText.recoverSubmit : text.submitLogin}
        </Button>
        {mode === 'login' && (
          <Button
            variant="quiet"
            block
            onClick={() => {
              setMode('recover');
              setError('');
            }}
          >
            {recoveryText.forgot}
          </Button>
        )}
        {mode === 'recover' && (
          <Button
            variant="quiet"
            block
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            {recoveryText.back}
          </Button>
        )}
      </form>
    </Sheet>
  );
}
