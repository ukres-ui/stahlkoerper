/** Recording wizard of the own voice pack: one phrase after the other, tap to record, listen, keep or repeat. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Phrase } from '../../domain/voice-phrases';
import { voicepack as text } from '../../i18n/voicepack.de';
import { unlockAudio } from '../../services/audio';
import { MicError, makeRecordedClip, startRecording, type ClipResult, type Recording } from '../../services/voice-recorder';
import { playSamples, saveClip, stopClip } from '../../services/voicepack';
import { Banner, Button, Meter } from '../components/base';
import { haptics } from '../../services/haptics';
import '../design/voicepack.css';

const seconds = (ms: number) => (ms / 1000).toFixed(1).replace('.', ',');

/** Friendly German text for a clip that was rejected. */
export function problemText(result: Extract<ClipResult, { ok: false }>): string {
  if (result.problem === 'too-long') return result.ms ? text.problem['too-long'](seconds(result.ms)) : text.problem['too-long-file'];
  return text.problem[result.problem];
}

type Stage = 'ready' | 'starting' | 'recording' | 'processing' | 'review' | 'problem' | 'mic';

interface WizardProps {
  queue: Phrase[];
  /** A single phrase from the list: leave right after saving. */
  single?: boolean;
  /** Phrases that could come next, asked for when the queue is done. */
  more?: () => Phrase[];
  onMore?: (phrases: Phrase[]) => void;
  onExit: () => void;
}

export function VoiceWizard({ queue, single, more, onMore, onExit }: WizardProps) {
  const [index, setIndex] = useState(0);
  const [stage, setStage] = useState<Stage>('ready');
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(false);
  const [clip, setClip] = useState<Extract<ClipResult, { ok: true }>>();
  const [message, setMessage] = useState('');
  const [saved, setSaved] = useState(0);
  const recording = useRef<Recording>();
  const alive = useRef(true);
  const keeping = useRef(false);

  useEffect(
    () => () => {
      alive.current = false;
      recording.current?.cancel();
      stopClip();
    },
    [],
  );

  const phrase = queue[index];

  const start = async () => {
    unlockAudio();
    haptics.tap();
    stopClip();
    keeping.current = false;
    setStage('starting');
    setMessage('');
    setClip(undefined);
    setLevel(0);
    setHeard(false);
    try {
      const active = await startRecording((value, speech) => {
        setLevel(value);
        setHeard(speech);
      });
      recording.current = active;
      if (!alive.current) return active.cancel();
      setStage('recording');
      const result = await active.done;
      recording.current = undefined;
      if (!alive.current) return;
      if (!result) return setStage('ready');
      if ('problem' in result) {
        haptics.warning();
        setMessage(text.noMic[result.problem]);
        setStage('mic');
        return;
      }
      setStage('processing');
      const made = makeRecordedClip(result.samples, result.sampleRate);
      if (!made.ok) {
        haptics.warning();
        setMessage(problemText(made));
        setStage('problem');
        return;
      }
      setClip(made);
      setStage('review');
      playSamples(made.samples, made.sampleRate);
    } catch (error) {
      recording.current = undefined;
      if (!alive.current) return;
      haptics.warning();
      setMessage(text.noMic[error instanceof MicError ? error.problem : 'failed']);
      setStage('mic');
    }
  };

  const next = () => {
    stopClip();
    setClip(undefined);
    setMessage('');
    setStage('ready');
    if (single) onExit();
    else setIndex((i) => i + 1);
  };

  const keep = async () => {
    // A double tap while the clip is written would count it twice and jump over the next phrase.
    if (!clip || !phrase || keeping.current) return;
    keeping.current = true;
    try {
      await saveClip(phrase.key, clip.blob, clip.ms);
    } catch {
      keeping.current = false;
      haptics.warning();
      setMessage(text.saveFailed);
      setStage('problem');
      return;
    }
    // Stays set until the next recording starts: the review buttons are still on screen for a moment.
    haptics.success();
    setSaved((n) => n + 1);
    next();
  };

  const again = () => {
    stopClip();
    setClip(undefined);
    setMessage('');
    setStage('ready');
  };

  if (!phrase) {
    const rest = more?.() ?? [];
    return (
      <div class="vp-body">
        <div class="panel raised vp-card">
          <p class="vp-say">{text.wizard.done}</p>
          <p class="muted">{saved > 0 ? text.wizard.doneText(saved) : text.wizard.doneNone}</p>
        </div>
        <div class="stack-s">
          {rest.length > 0 && onMore && (
            <Button variant="primary" block onClick={() => onMore(rest)}>
              {text.wizard.more(rest.length)}
            </Button>
          )}
          <Button variant={rest.length > 0 ? 'ghost' : 'primary'} block onClick={onExit}>
            {text.wizard.close}
          </Button>
        </div>
      </div>
    );
  }

  const busy = stage === 'starting' || stage === 'processing';
  const hint = {
    ready: text.wizard.tapToRecord,
    starting: text.wizard.starting,
    recording: heard ? text.wizard.heard : text.wizard.listening,
    processing: text.wizard.processing,
    review: text.wizard.review,
    problem: text.wizard.tapToRecord,
    mic: text.wizard.tapToRecord,
  }[stage];

  return (
    <div class="vp-body">
      {!single && (
        <div class="stack-s">
          <span class="small muted">{text.wizard.step(index + 1, queue.length)}</span>
          <Meter value={index} max={queue.length} tone="accent" label={text.wizard.step(index + 1, queue.length)} />
        </div>
      )}

      <div class="panel raised vp-card" aria-live="polite">
        <p class="tiny muted">{text.groups[phrase.group]}</p>
        <p class="small muted">{text.wizard.say}</p>
        <p class={`vp-say${phrase.say.length > 22 ? ' long' : ''}`}>{phrase.say}</p>
        {phrase.group === 'count' && <p class="muted">{phrase.key}</p>}
        <p class="small muted">{text.tones[phrase.tone]}</p>
        {text.notes[phrase.key] && <p class="tiny muted">{text.notes[phrase.key]}</p>}
      </div>

      {(stage === 'problem' || stage === 'mic') && (
        <Banner tone={stage === 'mic' ? 'bad' : 'warn'}>{message}</Banner>
      )}

      <div class="stack-s vp-controls">
        {stage !== 'review' && (
          <>
            <div class={`vp-level${heard ? ' heard' : ''}`} aria-hidden="true">
              <i style={{ transform: `scaleX(${stage === 'recording' ? level : 0})` }} />
            </div>
            <button
              type="button"
              class={`vp-rec${stage === 'recording' ? ' on' : ''}`}
              aria-label={stage === 'recording' ? text.wizard.stopLabel : text.wizard.recordLabel}
              disabled={busy}
              onClick={() => (stage === 'recording' ? recording.current?.stop() : void start())}
            >
              <span />
            </button>
            <p class="small muted center">{hint}</p>
          </>
        )}

        {stage === 'review' && clip && (
          <>
            <p class="small muted center">
              {hint} {text.wizard.length(seconds(clip.ms))}
            </p>
            <Button variant="primary" block big onClick={() => void keep()}>
              {text.wizard.keep}
            </Button>
            <div class="grid-2">
              <Button icon="play" onClick={() => playSamples(clip.samples, clip.sampleRate)}>
                {text.wizard.listen}
              </Button>
              <Button icon="repeat" onClick={again}>
                {text.wizard.again}
              </Button>
            </div>
          </>
        )}

        {!single && stage !== 'recording' && stage !== 'processing' && stage !== 'starting' && (
          <Button variant="quiet" block icon="skip" onClick={next}>
            {text.wizard.skip}
          </Button>
        )}
        {single && stage !== 'recording' && stage !== 'processing' && stage !== 'starting' && (
          <Button variant="quiet" block onClick={onExit}>
            {text.wizard.close}
          </Button>
        )}
      </div>
    </div>
  );
}
