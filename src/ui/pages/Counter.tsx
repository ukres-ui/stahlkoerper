/** Counting a single set with camera, beat or touch (chapter 6 and 8.5). */
import { useEffect, useRef, useState } from 'preact/hooks';
import { appData, derived } from '../../data/store';
import { addSet } from '../../data/repo';
import { ALL_PUSHUPS, exercise, RECORD_PUSHUPS } from '../../domain/exercises';
import { toDayKey } from '../../domain/dates';
import { common, counter as text } from '../../i18n/de';
import { zaehler } from '../../i18n/zaehler.v2.de';
import { exerciseName } from '../../i18n/exercises.de';
import { back, href, navigate, route, setLeaveGuard } from '../../app/router';
import { busy } from '../../app/state';
import { unlockAudio } from '../../services/audio';
import { unlockSpeech } from '../../services/speech';
import { Chips, IconButton } from '../components/base';
import { confirmDialog, toast } from '../components/overlay';
import { PlateDial } from '../components/PlateDial';
import { Icon, type IconName } from '../design/icons';
import { CameraCounter } from '../counter/CameraCounter';
import { TapCounter } from '../counter/TapCounter';
import { TempoCounter } from '../counter/TempoCounter';
import { SetReview } from '../counter/SetReview';
import type { CountResult } from '../counter/types';
import { keep, recall } from '../remember';

type Mode = 'camera' | 'tempo' | 'tap';

const VARIANTS = ['pushup_std', 'pushup_wide', 'pushup_diamond', 'pushup_knee', 'pushup_incline', 'pushup_decline', 'pushup_archer', 'pushup_wall'];

/** The set with the most repetitions that has timing data. */
function ghostTimes(exerciseId: string): number[] | undefined {
  let best: number[] | undefined;
  for (const s of appData.value.sets) {
    if (s.exerciseId === exerciseId && s.repTimes && s.repTimes.length > (best?.length ?? 2)) best = s.repTimes;
  }
  return best;
}

export function CounterPage() {
  const params = route.value.params;
  const calibration = params.get('calibrate') === '1';
  const mode = (calibration ? 'camera' : params.get('mode')) as Mode | null;
  const record = params.get('record') === '1';
  const requested = params.get('ex');
  // The variant counted last is preselected, but only on the chooser, where it can be seen and changed.
  const usual = record || mode ? 'pushup_std' : recall('variant', 'pushup_std');
  const wanted = requested ?? usual;
  const exerciseId = ALL_PUSHUPS.has(wanted) ? wanted : 'pushup_std';
  const [result, setResult] = useState<CountResult>();
  const d = derived.value;
  const counted = useRef(0);
  const track = (reps: number) => {
    counted.current = reps;
  };

  useEffect(() => {
    if (!mode) return;
    busy.value = true;
    // Nothing counted yet means nothing to lose: no question.
    setLeaveGuard(async () => !counted.current || confirmDialog({ title: text.quit, text: text.quitText, danger: true }));
    return () => {
      busy.value = false;
      setLeaveGuard(undefined);
    };
  }, [mode]);

  const leave = () => {
    setLeaveGuard(undefined);
    busy.value = false;
    back(calibration ? 'einstellungen' : 'heute');
  };

  const save = async (r: CountResult) => {
    try {
      await addSet({
        day: toDayKey(Date.now()),
        at: Date.now(),
        exerciseId,
        reps: r.reps,
        source: r.source,
        isRecordAttempt: record && RECORD_PUSHUPS.has(exerciseId) ? true : undefined,
        validReps: r.validReps,
        invalidReps: r.invalidReps,
        quality: r.quality,
        minElbowAngle: r.minElbowAngle,
        bodyLineScore: r.bodyLineScore,
        repTimes: r.repTimes,
        cameraCount: r.cameraCount,
        tempoMs: r.tempoMs,
      });
    } catch (error) {
      // Nothing was stored: the review stays open and its button works again, the counted set is still there.
      toast(common.shareFailed);
      throw error;
    }
    if (!record && !calibration) keep('variant', exerciseId);
    toast(text.saved(r.reps));
    leave();
  };

  const go = (next: Mode) => {
    unlockAudio();
    unlockSpeech();
    setResult(undefined);
    keep('count-mode', next);
    navigate('zaehler', { mode: next, ex: exerciseId, record: record ? 1 : undefined }, { replace: true });
  };

  if (result) {
    return (
      <SetReview
        result={result}
        needsConfirm={record && result.source !== 'camera'}
        onSave={save}
        onDiscard={leave}
      />
    );
  }

  if (mode === 'camera') {
    return (
      <CameraCounter
        key={exerciseId}
        exerciseId={exerciseId}
        record={record}
        calibration={calibration}
        ghost={ghostTimes(exerciseId)}
        onDone={save}
        onCancel={leave}
        onFallback={go}
        onCount={track}
      />
    );
  }
  if (mode === 'tap') return <TapCounter onDone={setResult} onCancel={leave} onCount={track} />;
  if (mode === 'tempo') return <TempoCounter onDone={setResult} onCancel={leave} onCount={track} />;

  const modes: [Mode, IconName, string][] = [
    ['camera', 'camera', text.cameraAbout],
    ['tempo', 'metronome', text.tempoAbout],
    ['tap', 'tap', text.tapAbout],
  ];
  // The way of counting used last is on top and highlighted.
  const lastMode = recall<Mode>('count-mode', 'camera');
  modes.sort(([a], [b]) => Number(b === lastMode) - Number(a === lastMode));

  return (
    <main class="fullscreen">
      <header class="page-head">
        <IconButton icon="left" label={common.back} onClick={() => back('heute')} />
        <h1>{record ? text.recordTitle : text.title}</h1>
      </header>
      <div class="fs-body stack enter">
        {record && (
          <div class="center zk-record">
            <PlateDial value={d.stats.record} size={190} label={text.lastRecord(d.stats.record)}>
              <b class="plate-number display">{d.stats.record}</b>
              <Icon name="trophy" size={20} class="muted" />
            </PlateDial>
            <p class="voice">{d.stats.record ? text.lastRecord(d.stats.record) : text.recordText}</p>
            {d.stats.record > 0 && <p class="muted small">{text.recordText}</p>}
          </div>
        )}
        <div class="stack-s">
          <p class="muted small">{text.variant}</p>
          <Chips
            label={text.variant}
            scroll
            options={VARIANTS.filter((v) => !record || RECORD_PUSHUPS.has(v))
              .filter((v) => exercise(v))
              .map((v) => ({ value: v, label: exerciseName(v) }))}
            selected={[exerciseId]}
            onToggle={(v) => navigate('zaehler', { ex: v, record: record ? 1 : undefined }, { replace: true })}
          />
        </div>
        <h2>{text.chooseMode}</h2>
        <div class="list panel zk-modes">
          {modes.map(([id, icon, about]) => (
            <button key={id} type="button" class={`item${id === lastMode ? ' last' : ''}`} onClick={() => go(id)}>
              <Icon name={icon} size={26} />
              <span class="grow">
                <span class="item-title">{text.modes[id]}</span>
                <span class="item-sub">{about}</span>
                {id === lastMode && <span class="voice item-sub">{zaehler.lastUsed}</span>}
              </span>
              <Icon name="right" class="muted" />
            </button>
          ))}
        </div>
        {/* Padding only: the line stays as it looks, but a thumb can hit it (it was 22 px high). */}
        <a class="small muted center" style={{ padding: '9px 0' }} href={href('uebungen', { id: exerciseId })}>
          {text.technique(exerciseName(exerciseId))}
        </a>
      </div>
    </main>
  );
}
