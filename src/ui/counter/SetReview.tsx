/** Result of a counted set with correction, praise and one concrete tip (chapter 6.6). */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { InvalidReason, SetSummary } from '../../domain/rep-counter';
import { counter as text, invalidReason, common } from '../../i18n/de';
import { sounds } from '../../services/audio';
import { speak } from '../../services/speech';
import { Button, CountUp, Stat, Stepper } from '../components/base';
import { Icon } from '../design/icons';
import type { CountResult } from './types';

function praise(summary: SetSummary | undefined): string {
  if (!summary || !summary.valid) return text.praise.none;
  if ((summary.minElbow ?? 180) <= 85) return text.praise.deep;
  if ((summary.bodyScore ?? 0) >= 172) return text.praise.straight;
  return text.praise.steady;
}

export function SetReview({
  result,
  summary,
  needsConfirm,
  onSave,
  onDiscard,
  extra,
}: {
  result: CountResult;
  summary?: SetSummary;
  /** Record attempts without camera must be confirmed. */
  needsConfirm?: boolean;
  onSave: (result: CountResult) => void;
  onDiscard: () => void;
  extra?: ComponentChildren;
}) {
  const [reps, setReps] = useState(result.reps);
  const [correcting, setCorrecting] = useState(result.source !== 'camera');
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const tip = summary?.commonReason ? text.tip[summary.commonReason as InvalidReason] : undefined;

  useEffect(() => {
    sounds.success();
    speak(text.counted(result.reps));
  }, []);

  return (
    <main class="page enter review">
      <h1 class="center">{text.summaryTitle}</h1>
      <div class="center">
        <b class="mega accent impact">
          <CountUp value={reps} />
        </b>
        <p class="muted">{common.reps}</p>
      </div>
      {summary && (
        <>
          <div class="grid-3">
            <Stat value={<span class="good">{summary.valid}</span>} label={text.summaryValid} />
            <Stat value={<span class={summary.invalid ? 'warn' : ''}>{summary.invalid}</span>} label={text.summaryInvalid} />
            <Stat value={summary.valid - summary.manual > 0 ? <CountUp value={summary.quality} /> : '–'} label={text.summaryQuality} />
          </div>
          {summary.commonReason && <p class="center">{text.mostCommon(invalidReason[summary.commonReason])}</p>}
          {summary.manual > 0 && <p class="center small muted">{text.manualNote(summary.manual)}</p>}
        </>
      )}
      <div class="panel tone-good row">
        <Icon name="star" class="good" />
        <p>{praise(summary)}</p>
      </div>
      {tip && <div class="panel outline">{tip}</div>}

      {correcting ? (
        <div class="stack-s">
          <Stepper value={reps} onChange={setReps} label={common.reps} />
          {result.source === 'camera' && <p class="muted small">{text.correctHint}</p>}
        </div>
      ) : (
        <Button variant="quiet" icon="edit" onClick={() => setCorrecting(true)}>
          {text.correct}
        </Button>
      )}

      {needsConfirm && (
        <label class="check-row">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.currentTarget.checked)} />
          <span>
            {text.confirmSelf}
            <small class="muted"> {text.recordSelf}</small>
          </span>
        </label>
      )}

      {extra}

      <Button
        variant="primary"
        big
        block
        icon="check"
        disabled={saving || reps <= 0 || (needsConfirm && !confirmed)}
        onClick={() => {
          setSaving(true);
          onSave({ ...result, reps });
        }}
      >
        {text.saveSet}
      </Button>
      <Button variant="quiet" block onClick={onDiscard}>
        {text.discardSet}
      </Button>
    </main>
  );
}
