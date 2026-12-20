/** Result of a counted set with correction, praise and one concrete tip (chapter 6.6). */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { InvalidReason, SetSummary } from '../../domain/rep-counter';
import { counter as text, invalidReason, common } from '../../i18n/de';
import { sounds } from '../../services/audio';
import { speak } from '../../services/speech';
import { Button, CountUp, Stepper } from '../components/base';
import type { CountResult } from './types';
import { Reading } from './Reading';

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
  /** May hand back the promise of the saving: when it fails, the button works again. */
  onSave: (result: CountResult) => void | Promise<unknown>;
  onDiscard: () => void;
  extra?: ComponentChildren;
}) {
  const [reps, setReps] = useState(result.reps);
  const [correcting, setCorrecting] = useState(result.source !== 'camera');
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const tip = summary?.commonReason ? text.tip[summary.commonReason as InvalidReason] : undefined;
  const seen = summary ? summary.valid - summary.manual > 0 : false;

  useEffect(() => {
    sounds.success();
    speak(text.counted(result.reps));
  }, []);

  return (
    <main class="page enter review">
      <h1 class="center">{text.summaryTitle}</h1>
      <div class="center zk-hero">
        <b class="zk-bignum display">
          <CountUp value={reps} />
        </b>
        <p class="zk-caption">{common.reps}</p>
      </div>
      {summary && (
        <>
          <dl class="zk-values">
            <Reading label={text.summaryValid} value={String(summary.valid)} fill={summary.valid + summary.invalid ? summary.valid / (summary.valid + summary.invalid) : 0} />
            <Reading label={text.summaryInvalid} value={String(summary.invalid)} fill={summary.valid + summary.invalid ? summary.invalid / (summary.valid + summary.invalid) : 0} />
            <Reading label={text.summaryQuality} value={seen ? String(summary.quality) : '–'} fill={seen ? summary.quality / 100 : 0} />
          </dl>
          {summary.commonReason && <p class="center small">{text.mostCommon(invalidReason[summary.commonReason])}</p>}
          {summary.manual > 0 && <p class="center small muted">{text.manualNote(summary.manual)}</p>}
        </>
      )}
      <p class="voice zk-praise center">{praise(summary)}</p>
      {tip && <p class="center small muted">{tip}</p>}

      {correcting ? (
        <div class="stack-s">
          <Stepper value={reps} onChange={setReps} label={common.reps} />
          {result.source === 'camera' && <p class="muted small center">{text.correctHint}</p>}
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
        block
        disabled={saving || reps <= 0 || (needsConfirm && !confirmed)}
        onClick={() => {
          setSaving(true);
          // A saving that fails (full phone) must not leave the button dead.
          void Promise.resolve()
            .then(() => onSave({ ...result, reps }))
            .catch(() => setSaving(false));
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
