/** All settings, backup, import and deleting (chapter 4 and 12). Version 2: grouped hairline lists, like "Du". */
import type { ComponentChildren } from 'preact';
import { FEATURES } from '../../features';
import { useEffect, useState } from 'preact/hooks';
import { derived, profile } from '../../data/store';
import { getMeta, saveProfile, toggleEquipment, wipeAll } from '../../data/repo';
import { applyImport, createBackup, csvFiles, markBackupDone, previewImport, type ImportPreview } from '../../data/backup';
import { parseImport, type ParsedImport, type TableName } from '../../domain/backup';
import { energyTargets } from '../../domain/nutrition';
import { toDayKey } from '../../domain/dates';
import { EQUIPMENT, type Equipment, type Profile } from '../../domain/types';
import { account as accountSignal, logout, serverConfigured, syncNow, syncStatus } from '../../data/account';
import { account as accountText, common, recoveryText, equipment as equipmentText, errors, importer, onboarding, settings as text } from '../../i18n/de';
import { date, grams, kcal, num, time } from '../../i18n/format';
import { map as mapText } from '../../i18n/map.de';
import { href, navigate, route } from '../../app/router';
import { requestPersistence, storageInfo, textFile } from '../../services/share';
import { DEFAULT_SYNC_URL } from '../../services/sync-config';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { germanVoices, speak, unlockSpeech } from '../../services/speech';
import { VoicePackSection } from './VoicePack';
import { Banner, Button, Field, NumberInput, Page, Segmented, Stepper, Switch, TextInput } from '../components/base';
import { confirmDialog, Sheet, toast } from '../components/overlay';
import { AccountSheet, ServerField } from '../components/AccountSheet';
import { GoalSettings } from '../components/GoalSettings';
import { DumbbellSection } from '../adaptive/DumbbellSection';
import { RecoverySheet } from '../components/RecoverySheet';
import { saveFiles } from '../share/save';
import { IS_BETA } from '../../channel';
import { applyUpdate, canCheckForUpdate, checkForUpdate, updateCheckedAt, updateResult } from '../../app/update';
import { updateV3 } from '../../i18n/update.v3.de';
import { versionsText } from '../../i18n/versionen.de';
import { beta } from '../../i18n/beta.de';
import { Icon, type IconName } from '../design/icons';
import '../design/settings.css';

const save = (patch: Partial<Profile>) => void saveProfile(patch);

/** Elbow angle that has to be reached for a repetition to count. */
const DEPTH_MODES = { relaxed: 125, normal: 115, strict: 100 } as const;

async function exportBackup() {
  const backup = await createBackup();
  const file = textFile(`stahlkoerper-backup-${toDayKey(Date.now())}.json`, JSON.stringify(backup), 'application/json');
  const result = await saveFiles([file]);
  if (result === 'cancelled' || result === 'failed') return false;
  await markBackupDone();
  toast(common.saved);
  return true;
}

async function exportCsv() {
  const files = await csvFiles();
  await saveFiles(files.map((f) => textFile(f.name, f.content, 'text/csv')));
}

/** A group: a small grey title, then one hairline box with rows. */
function Group({ title, id, children }: { title?: string; id?: string; children: ComponentChildren }) {
  return (
    <section class="st-group">
      {title && <h2 class="st-title">{title}</h2>}
      <div class="st-box" id={id}>
        {children}
      </div>
    </section>
  );
}

/** Label on the left, the small field on the right. */
function Line({ label, children }: { label: string; children: ComponentChildren }) {
  return (
    <label class="st-line">
      <span class="st-label">{label}</span>
      <span class="st-ctl">{children}</span>
    </label>
  );
}

/** Label (and hint) on top, a wide control below. */
function Block({ label, hint, children }: { label: string; hint?: string; children: ComponentChildren }) {
  return (
    <div class="st-block">
      <div class="st-text">
        <span class="st-label">{label}</span>
        {hint && <span class="st-hint">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function ImportSheet({ parsed, onClose }: { parsed: ParsedImport; onClose: () => void }) {
  const [preview, setPreview] = useState<ImportPreview>();
  const [working, setWorking] = useState(false);
  useEffect(() => {
    void previewImport(parsed).then(setPreview);
  }, [parsed]);

  const run = async (mode: 'merge' | 'replace') => {
    if (mode === 'replace' && !(await confirmDialog({ title: importer.replace, text: importer.replaceConfirm, danger: true, confirm: importer.replace }))) return;
    setWorking(true);
    try {
      await applyImport(parsed, mode);
    } catch {
      // The import is one transaction, so nothing was changed (storage full, database busy): let the buttons work again.
      setWorking(false);
      haptics.warning();
      toast(errors.title);
      return;
    }
    toast(importer.done);
    sounds.success();
    onClose();
    navigate('heute', undefined, { replace: true });
  };

  return (
    <Sheet title={importer.title} onClose={onClose}>
      <p class="lead">{importer.kind[parsed.kind]}</p>
      {parsed.kind === 'prototype' && <Banner>{importer.prototypeNote}</Banner>}
      {!preview ? (
        <div class="spinner" />
      ) : (
        <>
          <ul class="im-list">
            {(Object.entries(preview.counts) as [TableName, number][]).map(([name, count]) => (
              <li key={name}>
                <span class="grow">{importer.tables[name]}</span>
                <span class="num">{num(count)}</span>
              </li>
            ))}
          </ul>
          {preview.duplicates > 0 && <p class="muted small">{importer.duplicates(preview.duplicates)}</p>}
          {parsed.skipped > 0 && <Banner tone="warn">{importer.skipped(parsed.skipped)}</Banner>}
          <Button variant="primary" block disabled={working} onClick={() => void run('merge')}>
            {importer.merge}
          </Button>
          <Button variant="danger" block disabled={working} onClick={() => void run('replace')}>
            {importer.replace}
          </Button>
        </>
      )}
    </Sheet>
  );
}

function AccountSection() {
  const [sheet, setSheet] = useState<'login' | 'create'>();
  const [recovery, setRecovery] = useState(false);
  const who = accountSignal.value;
  const status = syncStatus.value;
  const when = who?.syncedAt ? `${date(who.syncedAt)}, ${time(who.syncedAt)}` : '';
  const statusText =
    status === 'syncing' ? accountText.status.syncing : status === 'offline' ? accountText.status.offline : status === 'error' ? accountText.status.error : when ? accountText.status.last(when) : accountText.status.never;
  if (IS_BETA) {
    return (
      <Group title={accountText.title}>
        <div class="st-row">
          <p class="st-hint">{beta.account}</p>
        </div>
      </Group>
    );
  }
  return (
    <Group title={accountText.title}>
      {who ? (
        <div class="st-row">
          <p class="st-name">{accountText.loggedIn(who.name)}</p>
          <p class="st-hint" aria-live="polite">
            {statusText}
          </p>
          {who.recovery ? (
            <p class="st-hint">{recoveryText.statusYes}</p>
          ) : (
            <p class="st-flag">
              <Icon name="warning" size={16} />
              <span>{recoveryText.statusNo}</span>
            </p>
          )}
          <div class="st-actions">
            <Button small icon="repeat" disabled={status === 'syncing'} onClick={() => void syncNow()}>
              {accountText.syncNow}
            </Button>
            <Button small icon="lock" onClick={() => setRecovery(true)}>
              {who.recovery ? recoveryText.replace : recoveryText.make}
            </Button>
            <Button
              small
              variant="quiet"
              onClick={async () => {
                if (await confirmDialog({ title: accountText.logoutTitle, text: accountText.logoutText, confirm: accountText.logout })) void logout();
              }}
            >
              {accountText.logout}
            </Button>
          </div>
        </div>
      ) : (
        <div class="st-row">
          <p class="st-hint">{accountText.intro}</p>
          {!serverConfigured() && <Banner tone="warn">{accountText.serverMissing}</Banner>}
          <div class="st-actions">
            <Button variant="primary" onClick={() => setSheet('login')}>
              {accountText.login}
            </Button>
            <Button variant="ghost" onClick={() => setSheet('create')}>
              {accountText.create}
            </Button>
          </div>
        </div>
      )}
      {/* The built-in address needs no input; a field for it would only be a puzzle. */}
      {(!DEFAULT_SYNC_URL || !serverConfigured()) && (
        <div class="st-row">
          <ServerField />
        </div>
      )}
      {sheet && <AccountSheet initialMode={sheet} onClose={() => setSheet(undefined)} />}
      {recovery && who && <RecoverySheet name={who.name} hasKey={who.recovery} onClose={() => setRecovery(false)} />}
    </Group>
  );
}

/** "Nach Updates suchen": looks for a new version and installs it on a tap, so nobody has to relaunch the app. */
function UpdateSection() {
  const result = updateResult.value;
  const checkedAt = updateCheckedAt.value;
  const supported = canCheckForUpdate();
  const line =
    result === 'checking'
      ? updateV3.checking
      : result === 'ready'
        ? updateV3.ready
        : result === 'offline'
          ? updateV3.offline
          : result === 'error' || (!supported && result === 'idle')
            ? supported
              ? updateV3.error
              : updateV3.unsupported
            : result === 'upToDate'
              ? updateV3.upToDate(__APP_VERSION__)
              : updateV3.idle(__APP_VERSION__);
  return (
    <Group title={updateV3.title}>
      <div class="st-row">
        <p class="st-hint" aria-live="polite">
          {line}
        </p>
        {checkedAt && result !== 'ready' && <p class="st-hint">{updateV3.lastChecked(checkedAt)}</p>}
        <div class="st-actions">
          {result === 'ready' ? (
            <Button variant="primary" icon="download" onClick={() => void applyUpdate()}>
              {updateV3.apply}
            </Button>
          ) : (
            <Button small icon="repeat" disabled={result === 'checking' || !supported} onClick={() => void checkForUpdate()}>
              {updateV3.check}
            </Button>
          )}
        </div>
      </div>
      <Link icon="history" label={versionsText.link} to={href('versionen')} />
    </Group>
  );
}

function DataSection({ openImport }: { openImport: boolean }) {
  const [lastBackup, setLastBackup] = useState<number>();
  const [storage, setStorage] = useState<{ usedMb: number; persisted: boolean }>();
  const [pasted, setPasted] = useState('');
  const [parsed, setParsed] = useState<ParsedImport>();
  const [error, setError] = useState('');

  const reload = () => {
    void getMeta<number>('lastBackup').then(setLastBackup);
    void storageInfo().then(setStorage);
  };

  useEffect(() => {
    void requestPersistence().then(reload);
    if (openImport) document.getElementById('data')?.scrollIntoView({ behavior: 'smooth' });
    if (route.value.params.get('backup')) document.getElementById('data')?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const read = (content: string) => {
    const result = parseImport(content);
    if ('error' in result) {
      setError(importer.errors[result.error]);
      haptics.warning();
      return;
    }
    setError('');
    setParsed(result);
  };

  const wipe = async () => {
    if (!(await confirmDialog({ title: text.wipeTitle, text: text.wipeText, confirm: text.wipeConfirm, danger: true }))) return;
    if (!(await confirmDialog({ title: text.wipeSecond, confirm: text.wipeConfirm, danger: true }))) return;
    try {
      // Log out first: the sync must not push the emptied data to the account or pull the old data back while this runs.
      await logout();
      await wipeAll();
    } catch {
      haptics.warning();
      toast(errors.title);
      return;
    }
    navigate('heute');
    location.reload();
  };

  return (
    <Group title={text.data} id="data">
      <div class="st-row">
        <p class="st-hint">{lastBackup ? text.lastBackup(date(toDayKey(lastBackup))) : text.neverBackup}</p>
        <Button variant="primary" block icon="download" onClick={() => void exportBackup().then(reload)}>
          {text.export}
        </Button>
        <Button variant="ghost" block icon="download" onClick={() => void exportCsv()}>
          {text.exportCsv}
        </Button>
        <label class="btn ghost block file-button">
          <Icon name="upload" size={22} />
          <span>{text.import}</span>
          <input
            type="file"
            accept=".json,application/json,text/plain"
            class="sr-only"
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              if (file) void file.text().then(read);
              e.currentTarget.value = '';
            }}
          />
        </label>
      </div>
      <details class="st-fold st-row" open={openImport}>
        <summary>{text.importPaste}</summary>
        <div class="stack-s">
          <textarea class="input" rows={4} value={pasted} aria-label={text.importPaste} onInput={(e) => setPasted(e.currentTarget.value)} />
          <Button small disabled={!pasted.trim()} onClick={() => read(pasted)}>
            {text.importRead}
          </Button>
        </div>
      </details>
      {error && (
        <div class="st-row">
          <Banner tone="warn">{error}</Banner>
        </div>
      )}
      <div class="st-row">
        {storage && <p class="st-hint">{text.storage(num(storage.usedMb, 1), storage.persisted)}</p>}
        <Button variant="danger" block icon="trash" onClick={() => void wipe()}>
          {text.wipe}
        </Button>
      </div>
      {parsed && <ImportSheet parsed={parsed} onClose={() => setParsed(undefined)} />}
    </Group>
  );
}

function Link({ icon, label, to }: { icon: IconName; label: string; to: string }) {
  return (
    <a class="st-link" href={to}>
      <Icon name={icon} size={24} />
      <span class="grow">{label}</span>
      <Icon name="right" size={20} class="muted" />
    </a>
  );
}

export function SettingsPage() {
  const p = profile.value;
  const targets = energyTargets({ ...p, kcalTargetOverride: undefined, proteinTargetOverride: undefined });
  const year = new Date().getFullYear();
  // With automatic goals the stepper starts at the calculated value; touching it makes the goal manual.
  const manualGoals = p.autoGoals === false;
  const waterShown = manualGoals || p.waterManual ? p.waterGoalMl : derived.value.goals.waterMl;

  const toggle = (item: Equipment) => {
    haptics.tap();
    void toggleEquipment(item);
  };

  return (
    <Page title={<span class="pg-title">{text.title}</span>} backTo="heute">
      <AccountSection />

      <Group title={text.profile}>
        <Line label={text.name}>
          <TextInput value={p.name} onCommit={(name) => save({ name: name.trim() })} label={text.name} />
        </Line>
        <Line label={onboarding.birthYear}>
          <NumberInput value={p.birthYear} onChange={(birthYear) => save({ birthYear })} min={1900} max={year - 5} integer label={onboarding.birthYear} />
        </Line>
        <Line label={onboarding.height}>
          <NumberInput value={p.heightCm} onChange={(heightCm) => save({ heightCm })} unit="cm" min={100} max={250} integer label={onboarding.height} />
        </Line>
        <Line label={onboarding.weight}>
          <NumberInput value={p.weightKg} onChange={(weightKg) => save({ weightKg })} unit="kg" min={30} max={300} label={onboarding.weight} />
        </Line>
        <Block label={onboarding.sex}>
          <Segmented
            label={onboarding.sex}
            value={p.sex}
            onChange={(sex) => save({ sex })}
            options={[
              { value: 'w', label: onboarding.sexW },
              { value: 'm', label: onboarding.sexM },
              { value: 'x', label: onboarding.sexX },
            ]}
          />
        </Block>
      </Group>

      <Group title={text.training}>
        <Line label={text.startMax}>
          <NumberInput value={p.startMaxPushups || undefined} onChange={(v) => save({ startMaxPushups: v ?? 0 })} integer min={0} max={300} label={text.startMax} />
        </Line>
        <Block label={text.wrist}>
          <Segmented
            label={text.wrist}
            value={p.wristPain}
            onChange={(wristPain) => save({ wristPain })}
            options={(['none', 'mild', 'joint'] as const).map((v) => ({ value: v, label: text.wristOptions[v] }))}
          />
        </Block>
        {FEATURES.microSets && <Switch label={text.micro} hint={text.microHint} checked={p.microSets} onChange={(microSets) => save({ microSets })} />}
        <Link icon="calendar" label={text.days} to={href('plan')} />
        <Block label={text.equipment} hint={onboarding.equipHint}>
          <div class="st-gear" role="group" aria-label={text.equipment}>
            {EQUIPMENT.map((item) => (
              <button key={item} type="button" aria-pressed={p.equipment.includes(item)} onClick={() => toggle(item)}>
                <Icon name={p.equipment.includes(item) ? 'check' : 'plus'} size={16} />
                <span>{equipmentText[item]}</span>
              </button>
            ))}
          </div>
        </Block>
      </Group>
      {(p.equipment.includes('dumbbells') || !!p.dumbbells) && <DumbbellSection />}

      <Group title={text.body}>
        <Switch label={text.food} hint={text.foodHint} checked={p.foodEnabled} onChange={(foodEnabled) => save({ foodEnabled })} />
        <GoalSettings />
        {!targets.minor && (
          <Block label={text.calorieMode}>
            <Segmented
              label={text.calorieMode}
              value={p.calorieMode}
              onChange={(calorieMode) => save({ calorieMode })}
              options={(['cut', 'maintain', 'build'] as const).map((v) => ({ value: v, label: text.modes[v] }))}
            />
          </Block>
        )}
        {manualGoals && (
          <Line label={text.proteinPerKg}>
            <NumberInput value={p.proteinPerKg} onChange={(v) => save({ proteinPerKg: v ?? 1.8 })} unit="g" min={1.6} max={2.2} label={text.proteinPerKg} />
          </Line>
        )}
        {manualGoals && targets.kcal !== undefined && (
          <div class="st-row">
            <p class="st-hint">{text.calculated(kcal(targets.kcal), grams(targets.protein))}</p>
          </div>
        )}
        {!targets.minor && (
          <Line label={text.kcalOverride}>
            <NumberInput value={p.kcalTargetOverride} onChange={(kcalTargetOverride) => save({ kcalTargetOverride })} unit="kcal" min={800} max={7000} integer label={text.kcalOverride} />
          </Line>
        )}
        <Line label={text.proteinOverride}>
          <NumberInput value={p.proteinTargetOverride} onChange={(proteinTargetOverride) => save({ proteinTargetOverride })} unit="g" min={30} max={350} integer label={text.proteinOverride} />
        </Line>
        <div class="st-row">
          <p class="st-hint">{text.overrideHint}</p>
        </div>
        <Block label={text.credit}>
          <Segmented
            label={text.credit}
            value={p.trainingCredit}
            onChange={(trainingCredit) => save({ trainingCredit })}
            options={(['none', 'half', 'all'] as const).map((v) => ({ value: v, label: text.creditOptions[v] }))}
          />
        </Block>
        <div class="st-line">
          <div class="st-text">
            <span class="st-label">{text.water}</span>
            <span class="st-hint">{num(waterShown)} ml</span>
          </div>
          <Stepper value={waterShown} min={1000} max={6000} step={250} label={text.water} onChange={(waterGoalMl) => save({ waterGoalMl, waterManual: true })} />
        </div>
        <Switch label={text.offLookup} hint={text.offHint} checked={p.offLookup} onChange={(offLookup) => save({ offLookup })} />
      </Group>

      <Group title={text.app}>
        <Block label={text.theme}>
          <Segmented
            label={text.theme}
            value={p.theme}
            onChange={(theme) => save({ theme })}
            options={(['dark', 'light', 'auto'] as const).map((v) => ({ value: v, label: text.themes[v] }))}
          />
        </Block>
        <Switch
          label={text.sound}
          checked={p.sound}
          onChange={(sound) => {
            save({ sound });
            if (sound) {
              unlockAudio();
              setTimeout(() => sounds.success(), 80);
            }
          }}
        />
        {p.sound && (
          <Switch label={text.soundOverMute} hint={text.soundOverMuteHint} checked={p.soundOverMute === true} onChange={(soundOverMute) => save({ soundOverMute })} />
        )}
        <Block label={text.speech} hint={text.speechHint}>
          <Segmented
            label={text.speech}
            value={p.speechMode ?? 'tones'}
            onChange={(speechMode) => {
              save({ speechMode, speech: speechMode !== 'tones' });
              if (speechMode !== 'tones') {
                unlockSpeech(true);
                setTimeout(() => speak(text.voiceSample, { force: true }), 80);
              }
            }}
            options={(['tones', 'key', 'full'] as const).map((v) => ({ value: v, label: text.speechModes[v] }))}
          />
        </Block>
        {(p.speechMode ?? 'tones') !== 'tones' && (
          <div class="st-row">
            <Field label={text.voice}>
              <select class="input" value={p.voiceName ?? ''} onChange={(e) => save({ voiceName: e.currentTarget.value || undefined })}>
                <option value="">{text.voiceAuto}</option>
                {germanVoices().map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.label}
                  </option>
                ))}
              </select>
            </Field>
            <Segmented
              label={text.voiceRate}
              value={(p.speechRate ?? 1.05) < 1 ? 'slow' : (p.speechRate ?? 1.05) > 1.12 ? 'fast' : 'normal'}
              onChange={(v) => save({ speechRate: v === 'slow' ? 0.92 : v === 'fast' ? 1.22 : 1.05 })}
              options={(['slow', 'normal', 'fast'] as const).map((v) => ({ value: v, label: text.voiceRates[v] }))}
            />
            <div class="st-actions">
              <Button small icon="volume" onClick={() => setTimeout(() => speak(text.voiceSample, { force: true }), 150)}>
                {text.voiceTest}
              </Button>
            </div>
            <p class="st-hint">{text.voiceTip}</p>
          </div>
        )}
        <Switch label={text.haptics} hint={text.hapticsHint} checked={p.haptics} onChange={(v) => save({ haptics: v })} />
        <Switch label={text.coach} checked={p.coach} onChange={(coach) => save({ coach })} />
        <Switch label={text.reducedMotion} checked={p.reducedMotion} onChange={(reducedMotion) => save({ reducedMotion })} />
        <Switch label={mapText.settingLabel} hint={mapText.settingHint} checked={!p.mapOff} onChange={(on) => save({ mapOff: !on, mapTiles: on })} />
      </Group>

      {FEATURES.voicePack && <VoicePackSection />}

      <Group title={text.camera}>
        <Switch label={text.autoEnd} hint={text.autoEndHint} checked={p.autoEndSet} onChange={(autoEndSet) => save({ autoEndSet })} />
        <Block label={text.depth} hint={text.depthHint(p.depthAngle)}>
          <Segmented
            label={text.depth}
            value={p.depthAngle >= 120 ? 'relaxed' : p.depthAngle >= 108 ? 'normal' : 'strict'}
            onChange={(mode) => save({ depthAngle: DEPTH_MODES[mode] })}
            options={(['relaxed', 'normal', 'strict'] as const).map((v) => ({ value: v, label: text.depthModes[v] }))}
          />
        </Block>
        <Link icon="target" label={text.calibrate} to={href('zaehler', { calibrate: 1 })} />
        <Link icon="info" label={text.cameraLimits} to={href('infos')} />
      </Group>

      <DataSection openImport={route.value.params.get('import') === '1'} />

      <UpdateSection />
      <Group title={text.info}>
        <Link icon="help" label={text.rules} to={href('spielregeln')} />
        <Link icon="info" label={text.about} to={href('infos')} />
        <Link icon="lock" label={text.privacy} to={href('datenschutz')} />
        {FEATURES.designLink && <Link icon="sparkles" label={text.design} to={href('design')} />}
      </Group>
      <p class="st-version">{text.version(__APP_VERSION__, __BUILD_DATE__)}</p>
    </Page>
  );
}
