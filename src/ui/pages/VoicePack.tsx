/** Settings section "Eigene Stimme": progress, switch and the sheet to record, import and manage the clips. */
import { useRef, useState } from 'preact/hooks';
import { profile } from '../../data/store';
import { saveProfile } from '../../data/repo';
import { GROUPS, countProgress, groupProgress, pendingPhrases, phrasesOf, type Phrase, type PhraseGroup } from '../../domain/voice-phrases';
import { voicepack as text } from '../../i18n/voicepack.de';
import { unlockAudio } from '../../services/audio';
import { speak } from '../../services/speech';
import { micSupport, makeClip } from '../../services/voice-recorder';
import { clipKeys, deleteAllClips, deleteClip, playClip, readClip, restoreClip, saveClip } from '../../services/voicepack';
import { Banner, Button, Chips, IconButton, Meter, Section, Segmented, Switch } from '../components/base';
import { Icon } from '../design/icons';
import { confirmDialog, Sheet, toast, undoToast } from '../components/overlay';
import { VoiceWizard, problemText } from './VoiceWizard';
import '../design/voicepack.css';

type Tab = 'record' | 'list';

/** Plays the real countdown path of the app, so the user hears exactly what a workout will sound like. */
function probeCountdown() {
  unlockAudio();
  (['3', '2', '1'] as const).forEach((n, i) => setTimeout(() => speak(n, { interrupt: true, context: 'countdown' }), i * 900));
  setTimeout(() => speak('Los', { interrupt: true }), 3 * 900);
}

export function VoicePackSection() {
  const [open, setOpen] = useState(false);
  const p = profile.value;
  const progress = countProgress(clipKeys.value);
  const hasClips = progress.done > 0;
  const on = p.voicePack ?? hasClips;
  return (
    <Section title={text.title}>
      <div class="panel stack-s">
        <p class="small muted">{text.intro}</p>
        <div class="stack-s">
          <div class="row between">
            <span>{text.progress(progress.done, progress.total)}</span>
            <span class="tiny muted">{text.quickProgress(progress.quickDone, progress.quickTotal)}</span>
          </div>
          <Meter value={progress.done} max={progress.total} tone="accent" label={text.progress(progress.done, progress.total)} />
        </div>
        {hasClips && <Switch label={text.use} hint={text.useHint} checked={on} onChange={(voicePack) => void saveProfile({ voicePack })} />}
        {hasClips && on && !p.sound && <Banner tone="warn">{text.soundOff}</Banner>}
        <Button block variant={hasClips ? 'default' : 'primary'} icon="volume" onClick={() => setOpen(true)}>
          {hasClips ? text.manage : text.start}
        </Button>
        {hasClips && on && p.sound && (
          <Button small icon="play" onClick={probeCountdown}>
            {text.probe}
          </Button>
        )}
        <p class="tiny muted">{text.local}</p>
        <p class="tiny muted">{text.claude}</p>
      </div>
      {open && <VoicePackSheet onClose={() => setOpen(false)} />}
    </Section>
  );
}

function VoicePackSheet({ onClose }: { onClose: () => void }) {
  const progress = countProgress(clipKeys.value);
  const [tab, setTab] = useState<Tab>(progress.quickDone < progress.quickTotal ? 'record' : 'list');
  const [wizard, setWizard] = useState<{ queue: Phrase[]; single: boolean }>();

  const run = (queue: Phrase[], single = false) => {
    setTab('record');
    setWizard({ queue, single });
  };
  const changeTab = (next: Tab) => {
    setWizard(undefined);
    setTab(next);
  };

  return (
    <Sheet title={text.sheetTitle} onClose={onClose}>
      <Segmented
        label={text.sheetTitle}
        value={tab}
        onChange={changeTab}
        options={[
          { value: 'record', label: text.tabs.record },
          { value: 'list', label: text.tabs.list },
        ]}
      />
      {tab === 'record' &&
        (wizard ? (
          <VoiceWizard
            // A new queue starts a new wizard, also when one runs already.
            key={wizard.queue.map((q) => q.key).join()}
            queue={wizard.queue}
            single={wizard.single}
            more={() => pendingPhrases(clipKeys.value, 'all')}
            onMore={(list) => run(list)}
            onExit={() => (wizard.single ? changeTab('list') : setWizard(undefined))}
          />
        ) : (
          <Intro onStart={run} />
        ))}
      {tab === 'list' && <PhraseList onRecord={(phrase) => run([phrase], true)} />}
    </Sheet>
  );
}

function Intro({ onStart }: { onStart: (queue: Phrase[]) => void }) {
  const have = clipKeys.value;
  const progress = countProgress(have);
  const quick = pendingPhrases(have, 'quick');
  const rest = pendingPhrases(have, 'rest');
  const problem = micSupport();
  return (
    <div class="vp-body">
      <div class="stack-s">
        <div class="row between">
          <span>{text.progress(progress.done, progress.total)}</span>
          <span class="tiny muted">{text.quickProgress(progress.quickDone, progress.quickTotal)}</span>
        </div>
        <Meter value={progress.done} max={progress.total} tone="accent" label={text.progress(progress.done, progress.total)} />
      </div>

      {problem && <Banner tone="warn">{text.noMic[problem]}</Banner>}

      <div class="stack-s">
        {quick.length > 0 && (
          <Button variant="primary" block big disabled={problem !== undefined} onClick={() => onStart(quick)}>
            {progress.quickDone === 0 ? text.startQuick(quick.length) : text.continueQuick(quick.length)}
          </Button>
        )}
        {rest.length > 0 && (
          <Button variant={quick.length > 0 ? 'ghost' : 'primary'} block disabled={problem !== undefined} onClick={() => onStart(rest)}>
            {text.startRest(rest.length)}
          </Button>
        )}
        {quick.length === 0 && rest.length === 0 && <Banner tone="good">{text.allDone}</Banner>}
        {quick.length > 0 && <p class="tiny muted">{text.quickHint}</p>}
      </div>

      <div class="panel stack-s">
        <h3>{text.tipsTitle}</h3>
        <ul class="vp-tips small">
          {text.tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
        <p class="tiny muted">{text.musicHint}</p>
      </div>

      <p class="tiny muted">{text.claude}</p>
      <p class="tiny muted">{text.local}</p>
    </div>
  );
}

function PhraseList({ onRecord }: { onRecord: (phrase: Phrase) => void }) {
  const have = clipKeys.value;
  const [group, setGroup] = useState<PhraseGroup>('countdown');
  const [message, setMessage] = useState<{ tone: 'warn' | 'good'; text: string }>();
  const [working, setWorking] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const target = useRef<Phrase>();

  const choose = (phrase: Phrase) => {
    target.current = phrase;
    input.current?.click();
  };

  const importFile = async (file: File) => {
    const phrase = target.current;
    if (!phrase) return;
    setWorking(true);
    setMessage(undefined);
    let made: Awaited<ReturnType<typeof makeClip>>;
    try {
      made = await makeClip(file, false);
    } catch {
      made = { ok: false, problem: 'unreadable' };
    } finally {
      setWorking(false);
    }
    if (!made.ok) {
      setMessage({ tone: 'warn', text: problemText(made) });
      return;
    }
    try {
      await saveClip(phrase.key, made.blob, made.ms);
    } catch {
      // A full phone or the private mode: say so instead of ending without a word.
      setMessage({ tone: 'warn', text: text.saveFailed });
      return;
    }
    setMessage({ tone: 'good', text: `${text.list.saved}: ${phrase.say}` });
    void playClip(phrase.key, { force: true });
  };

  const remove = async (phrase: Phrase) => {
    const stored = await readClip(phrase.key);
    await deleteClip(phrase.key);
    undoToast(text.list.removed, async () => {
      if (stored) await restoreClip(phrase.key, stored);
    });
  };

  const removeAll = async () => {
    if (!(await confirmDialog({ title: text.list.removeAllTitle, text: text.list.removeAllText, confirm: text.list.removeAllConfirm, danger: true }))) return;
    await deleteAllClips();
    toast(text.list.removed);
  };

  return (
    <div class="vp-body">
      <Chips
        label={text.sheetTitle}
        scroll
        selected={[group]}
        onToggle={setGroup}
        options={GROUPS.map((g) => {
          const done = groupProgress(g, have);
          return { value: g, label: `${text.groups[g]} ${text.list.groupCount(done.done, done.total)}` };
        })}
      />
      <p class="small muted">{text.groupHints[group]}</p>
      {message && <Banner tone={message.tone}>{message.text}</Banner>}
      {working && <p class="small muted">{text.list.importing}</p>}

      <div class="list">
        {phrasesOf(group).map((phrase) => {
          const recorded = have.has(phrase.key);
          return (
            <div class="vp-row" key={phrase.key}>
              <div class="row-s">
                <span class={`vp-mark${recorded ? ' done' : ''}`} aria-hidden="true">
                  {recorded && <Icon name="check" size={16} />}
                </span>
                <div class="grow">
                  <span class="item-title">
                    {phrase.say}
                    {phrase.group === 'count' && <small class="muted"> {text.list.count} {phrase.key}</small>}
                  </span>
                  <span class="item-sub" style={{ display: 'block' }}>
                    {recorded ? text.list.recorded : text.list.missing}, {text.tones[phrase.tone]}
                  </span>
                  {text.notes[phrase.key] && <span class="tiny muted" style={{ display: 'block' }}>{text.notes[phrase.key]}</span>}
                </div>
              </div>
              <div class="row-s wrap vp-actions">
                {recorded && <IconButton icon="play" label={text.list.play(phrase.say)} onClick={() => void playClip(phrase.key, { force: true })} />}
                <Button small icon="volume" onClick={() => onRecord(phrase)} disabled={micSupport() !== undefined}>
                  {recorded ? text.list.rerecord : text.list.record}
                </Button>
                <Button small icon="upload" label={text.list.fileLabel(phrase.say)} onClick={() => choose(phrase)} disabled={working}>
                  {text.list.file}
                </Button>
                {recorded && <IconButton icon="trash" label={text.list.remove(phrase.say)} onClick={() => void remove(phrase)} />}
              </div>
            </div>
          );
        })}
      </div>

      <input
        ref={input}
        type="file"
        accept="audio/*"
        class="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (file) void importFile(file);
        }}
      />

      <p class="tiny muted">{text.claude}</p>
      {have.size > 0 && (
        <Button variant="danger" block icon="trash" onClick={() => void removeAll()}>
          {text.list.removeAll}
        </Button>
      )}
    </div>
  );
}
