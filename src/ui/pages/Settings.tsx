/** All settings, backup, import and deleting (chapter 4 and 12). */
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
import { account as accountText, common, recoveryText, equipment as equipmentText, importer, onboarding, settings as text } from '../../i18n/de';
import { date, grams, kcal, num, time } from '../../i18n/format';
import { map as mapText } from '../../i18n/map.de';
import { href, navigate, route } from '../../app/router';
import { requestPersistence, storageInfo, textFile } from '../../services/share';
import { DEFAULT_SYNC_URL } from '../../services/sync-config';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { germanVoices, speak, unlockSpeech } from '../../services/speech';
import { VoicePackSection } from './VoicePack';
import { Banner, Button, Field, NumberInput, Page, Section, Segmented, Stepper, Switch, TextInput } from '../components/base';
import { confirmDialog, Sheet, toast } from '../components/overlay';
import { AccountSheet, ServerField } from '../components/AccountSheet';
import { GoalSettings } from '../components/GoalSettings';
import { DumbbellSection } from '../adaptive/DumbbellSection';
import { RecoverySheet } from '../components/RecoverySheet';
import { saveFiles } from '../share/save';
import { Icon, type IconName } from '../design/icons';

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

function ImportSheet({ parsed, onClose }: { parsed: ParsedImport; onClose: () => void }) {
  const [preview, setPreview] = useState<ImportPreview>();
  const [working, setWorking] = useState(false);
  useEffect(() => {
    void previewImport(parsed).then(setPreview);
  }, [parsed]);

  const run = async (mode: 'merge' | 'replace') => {
    if (mode === 'replace' && !(await confirmDialog({ title: importer.replace, text: importer.replaceConfirm, danger: true, confirm: importer.replace }))) return;
    setWorking(true);
    await applyImport(parsed, mode);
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
          <ul class="list">
            {(Object.entries(preview.counts) as [TableName, number][]).map(([name, count]) => (
              <li key={name} class="item">
                <span class="grow">{importer.tables[name]}</span>
                <span class="item-value">{num(count)}</span>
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
  return (
    <Section title={accountText.title}>
      <div class="panel stack-s">
        {who ? (
          <>
            <p class="item-title">{accountText.loggedIn(who.name)}</p>
            <p class={`small ${status === 'error' ? 'warn' : 'muted'}`} aria-live="polite">
              {statusText}
            </p>
            <p class={`small ${who.recovery ? 'muted' : 'warn'}`}>{who.recovery ? recoveryText.statusYes : recoveryText.statusNo}</p>
            <div class="row-s wrap">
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
          </>
        ) : (
          <>
            <p class="small muted">{accountText.intro}</p>
            {!serverConfigured() && <Banner tone="warn">{accountText.serverMissing}</Banner>}
            <div class="row-s wrap">
              <Button variant="primary" onClick={() => setSheet('login')}>
                {accountText.login}
              </Button>
              <Button onClick={() => setSheet('create')}>{accountText.create}</Button>
            </div>
          </>
        )}
        {/* The built-in address needs no input; a field for it would only be a puzzle. */}
        {(!DEFAULT_SYNC_URL || !serverConfigured()) && <ServerField />}
      </div>
      {sheet && <AccountSheet initialMode={sheet} onClose={() => setSheet(undefined)} />}
      {recovery && who && <RecoverySheet name={who.name} hasKey={who.recovery} onClose={() => setRecovery(false)} />}
    </Section>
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
    await wipeAll();
    navigate('heute');
    location.reload();
  };

  return (
    <Section title={text.data}>
      <div class="panel stack-s" id="data">
        <p class="small muted">{lastBackup ? text.lastBackup(date(toDayKey(lastBackup))) : text.neverBackup}</p>
        <Button variant="primary" block icon="download" onClick={() => void exportBackup().then(reload)}>
          {text.export}
        </Button>
        <Button block icon="download" onClick={() => void exportCsv()}>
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
        <details open={openImport}>
          <summary class="small muted">{text.importPaste}</summary>
          <div class="stack-s">
            <textarea class="input" rows={4} value={pasted} aria-label={text.importPaste} onInput={(e) => setPasted(e.currentTarget.value)} />
            <Button small disabled={!pasted.trim()} onClick={() => read(pasted)}>
              {text.importRead}
            </Button>
          </div>
        </details>
        {error && <Banner tone="warn">{error}</Banner>}
        {storage && <p class="tiny muted">{text.storage(num(storage.usedMb, 1), storage.persisted)}</p>}
        <Button variant="danger" block icon="trash" onClick={() => void wipe()}>
          {text.wipe}
        </Button>
      </div>
      {parsed && <ImportSheet parsed={parsed} onClose={() => setParsed(undefined)} />}
    </Section>
  );
}

function Link({ icon, label, to }: { icon: IconName; label: string; to: string }) {
  return (
    <a class="item" href={to}>
      <span class="item-icon">
        <Icon name={icon} size={20} />
      </span>
      <span class="grow item-title">{label}</span>
      <Icon name="right" size={18} class="muted" />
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
    <Page title={text.title} backTo="heute">
      <AccountSection />

      <Section title={text.profile}>
        <div class="panel stack-s">
          <Field label={text.name}>
            <TextInput value={p.name} onCommit={(name) => save({ name: name.trim() })} label={text.name} />
          </Field>
          <div class="grid-2">
            <Field label={onboarding.birthYear}>
              <NumberInput value={p.birthYear} onChange={(birthYear) => save({ birthYear })} min={1900} max={year - 5} integer label={onboarding.birthYear} />
            </Field>
            <Field label={onboarding.height}>
              <NumberInput value={p.heightCm} onChange={(heightCm) => save({ heightCm })} unit="cm" min={100} max={250} integer label={onboarding.height} />
            </Field>
            <Field label={onboarding.weight}>
              <NumberInput value={p.weightKg} onChange={(weightKg) => save({ weightKg })} unit="kg" min={30} max={300} label={onboarding.weight} />
            </Field>
          </div>
          <p class="small muted">{onboarding.sex}</p>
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
        </div>
      </Section>

      <Section title={text.training}>
        <div class="panel stack-s">
          <Field label={text.startMax}>
            <NumberInput value={p.startMaxPushups || undefined} onChange={(v) => save({ startMaxPushups: v ?? 0 })} integer min={0} max={300} label={text.startMax} />
          </Field>
          <p class="small muted">{text.wrist}</p>
          <Segmented
            label={text.wrist}
            value={p.wristPain}
            onChange={(wristPain) => save({ wristPain })}
            options={(['none', 'mild', 'joint'] as const).map((v) => ({ value: v, label: text.wristOptions[v] }))}
          />
          {FEATURES.microSets && <Switch label={text.micro} hint={text.microHint} checked={p.microSets} onChange={(microSets) => save({ microSets })} />}
          <a class="small tap-link" href={href('plan')}>
            {text.days}
          </a>
        </div>
        <h3>{text.equipment}</h3>
        <p class="small muted">{onboarding.equipHint}</p>
        <div class="gear-grid">
          {EQUIPMENT.map((item) => (
            <button key={item} type="button" class="gear" aria-pressed={p.equipment.includes(item)} onClick={() => toggle(item)}>
              <Icon name={p.equipment.includes(item) ? 'check' : 'plus'} size={18} />
              <span>{equipmentText[item]}</span>
            </button>
          ))}
        </div>
        {(p.equipment.includes('dumbbells') || !!p.dumbbells) && <DumbbellSection />}
      </Section>

      <Section title={text.body}>
        <div class="panel stack-s">
          <Switch label={text.food} hint={text.foodHint} checked={p.foodEnabled} onChange={(foodEnabled) => save({ foodEnabled })} />
          <GoalSettings />
          {!targets.minor && (
            <>
              <p class="small muted">{text.calorieMode}</p>
              <Segmented
                label={text.calorieMode}
                value={p.calorieMode}
                onChange={(calorieMode) => save({ calorieMode })}
                options={(['cut', 'maintain', 'build'] as const).map((v) => ({ value: v, label: text.modes[v] }))}
              />
            </>
          )}
          {manualGoals && (
            <Field label={text.proteinPerKg}>
              <NumberInput value={p.proteinPerKg} onChange={(v) => save({ proteinPerKg: v ?? 1.8 })} unit="g" min={1.6} max={2.2} label={text.proteinPerKg} />
            </Field>
          )}
          {manualGoals && targets.kcal !== undefined && <p class="small">{text.calculated(kcal(targets.kcal), grams(targets.protein))}</p>}
          <div class="grid-2">
            {!targets.minor && (
              <Field label={text.kcalOverride}>
                <NumberInput value={p.kcalTargetOverride} onChange={(kcalTargetOverride) => save({ kcalTargetOverride })} unit="kcal" min={800} max={7000} integer label={text.kcalOverride} />
              </Field>
            )}
            <Field label={text.proteinOverride}>
              <NumberInput value={p.proteinTargetOverride} onChange={(proteinTargetOverride) => save({ proteinTargetOverride })} unit="g" min={30} max={350} integer label={text.proteinOverride} />
            </Field>
          </div>
          <p class="tiny muted">{text.overrideHint}</p>
          <p class="small muted">{text.credit}</p>
          <Segmented
            label={text.credit}
            value={p.trainingCredit}
            onChange={(trainingCredit) => save({ trainingCredit })}
            options={(['none', 'half', 'all'] as const).map((v) => ({ value: v, label: text.creditOptions[v] }))}
          />
          <div class="row between">
            <span>
              {text.water}
              <small class="muted"> {num(waterShown)} ml</small>
            </span>
            <Stepper value={waterShown} min={1000} max={6000} step={250} label={text.water} onChange={(waterGoalMl) => save({ waterGoalMl, waterManual: true })} />
          </div>
          <Switch label={text.offLookup} hint={text.offHint} checked={p.offLookup} onChange={(offLookup) => save({ offLookup })} />
        </div>
      </Section>

      <Section title={text.app}>
        <div class="panel stack-s">
          <p class="small muted">{text.theme}</p>
          <Segmented
            label={text.theme}
            value={p.theme}
            onChange={(theme) => save({ theme })}
            options={(['dark', 'light', 'auto'] as const).map((v) => ({ value: v, label: text.themes[v] }))}
          />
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
            <Switch
              label={text.soundOverMute}
              hint={text.soundOverMuteHint}
              checked={p.soundOverMute === true}
              onChange={(soundOverMute) => save({ soundOverMute })}
            />
          )}
          <div class="stack-s">
            <span>
              {text.speech}
              <small class="muted block">{text.speechHint}</small>
            </span>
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
            {(p.speechMode ?? 'tones') !== 'tones' && (
              <>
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
                <Button small icon="volume" onClick={() => setTimeout(() => speak(text.voiceSample, { force: true }), 150)}>
                  {text.voiceTest}
                </Button>
                <p class="tiny muted">{text.voiceTip}</p>
              </>
            )}
          </div>
          <Switch label={text.haptics} hint={text.hapticsHint} checked={p.haptics} onChange={(v) => save({ haptics: v })} />
          <Switch label={text.coach} checked={p.coach} onChange={(coach) => save({ coach })} />
          <Switch label={text.reducedMotion} checked={p.reducedMotion} onChange={(reducedMotion) => save({ reducedMotion })} />
          <Switch label={mapText.settingLabel} hint={mapText.settingHint} checked={!p.mapOff} onChange={(on) => save({ mapOff: !on, mapTiles: on })} />
        </div>
      </Section>

      {FEATURES.voicePack && <VoicePackSection />}

      <Section title={text.camera}>
        <div class="panel stack-s">
          <Switch label={text.autoEnd} hint={text.autoEndHint} checked={p.autoEndSet} onChange={(autoEndSet) => save({ autoEndSet })} />
          <div class="stack-s">
            <span>
              {text.depth}
              <small class="muted block">{text.depthHint(p.depthAngle)}</small>
            </span>
            <Segmented
              label={text.depth}
              value={p.depthAngle >= 120 ? 'relaxed' : p.depthAngle >= 108 ? 'normal' : 'strict'}
              onChange={(mode) => save({ depthAngle: DEPTH_MODES[mode] })}
              options={(['relaxed', 'normal', 'strict'] as const).map((v) => ({ value: v, label: text.depthModes[v] }))}
            />
          </div>
          <Button block icon="target" href={href('zaehler', { calibrate: 1 })}>
            {text.calibrate}
          </Button>
          <a class="small tap-link" href={href('infos')}>
            {text.cameraLimits}
          </a>
        </div>
      </Section>

      <DataSection openImport={route.value.params.get('import') === '1'} />

      <Section title={text.info}>
        <div class="list panel">
          <Link icon="help" label={text.rules} to={href('spielregeln')} />
          <Link icon="info" label={text.about} to={href('infos')} />
          <Link icon="lock" label={text.privacy} to={href('datenschutz')} />
          {FEATURES.designLink && <Link icon="sparkles" label={text.design} to={href('design')} />}
        </div>
        <p class="tiny muted center">{text.version(__APP_VERSION__, __BUILD_DATE__)}</p>
      </Section>
    </Page>
  );
}
