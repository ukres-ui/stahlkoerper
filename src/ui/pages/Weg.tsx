/**
 * Weg zur 100: the record as a big thin number, the next station, and the ten stations as a timeline.
 * The big picture on top is painted later (art/weg100.webp); until it exists the ink mountain in the frame stands in.
 */
import { derived } from '../../data/store';
import { back, href } from '../../app/router';
import { common, progress as progressText } from '../../i18n/de';
import { month, num } from '../../i18n/format';
import { weg } from '../../i18n/heute.v2.de';
import { Button, IconButton } from '../components/base';
import { Ridge, STATIONS } from '../components/Ridge';
import { Icon } from '../design/icons';
import '../design/weg.css';

type State = 'reached' | 'next' | 'far';

/** The same sentence as on the chart page: when the 100 might come. */
function forecastLine(): string | undefined {
  const f = derived.value.forecast;
  const months = (days: number) => progressText.months(days / 30.44);
  if (f.status === 'ok') {
    return progressText.forecastRange(f.earlyDay ? month(f.earlyDay) : months(f.early ?? 0), f.lateDay ? month(f.lateDay) : months(f.late ?? 0));
  }
  if (f.status === 'reached') return progressText.forecastReached;
  if (f.status === 'noTrend') return progressText.forecastNone;
  if (f.status === 'tooFar') return progressText.forecastFar;
  if (f.status === 'stale') return progressText.forecastStale;
  return progressText.forecastFew;
}

export function WegPage() {
  const record = derived.value.stats.record;
  const next = STATIONS.find((s) => s > record);
  const art = `${import.meta.env.BASE_URL}art/weg100.webp`;
  const line = forecastLine();
  const stateOf = (n: number): State => (record >= n ? 'reached' : n === next ? 'next' : 'far');

  return (
    <main class="page wg enter">
      <header class="page-head">
        <IconButton icon="left" label={common.back} onClick={() => back('training')} />
        <h1>{weg.title}</h1>
      </header>

      <div class="wg-frame">
        <Ridge record={record} variant="large" />
        <div class="wg-paint" style={{ backgroundImage: `url(${art})` }} aria-hidden="true" />
      </div>

      <section class="wg-figures" aria-label={weg.title}>
        <div class="wg-record">
          <b class="num">{num(record)}</b>
          <span>{record > 0 ? weg.record : weg.recordNone}</span>
        </div>
        <div class="wg-next">
          {next ? (
            <>
              <p class="voice">{weg.next(next)}</p>
              <span>{weg.nextLeft(next - record)}</span>
            </>
          ) : (
            <>
              <p class="voice">{weg.top}</p>
              <span>{weg.topSub}</span>
            </>
          )}
        </div>
      </section>

      <section class="wg-section">
        <h2>{weg.stations}</h2>
        {/* The summit on top, the start at the bottom: the way goes up. */}
        <ol class="wg-stops">
          {[...STATIONS].reverse().map((n) => {
            const state = stateOf(n);
            return (
              <li key={n} class={state}>
                <span class="wg-dot" aria-hidden="true">
                  {state === 'reached' && <Icon name="check" size={12} />}
                </span>
                <span class="wg-stop-name num">
                  {n}
                  {n === 100 && <small>{weg.summit}</small>}
                </span>
                <span class="wg-stop-state">{state === 'reached' ? weg.reached : weg.far(n - record)}</span>
              </li>
            );
          })}
          <li class="reached">
            <span class="wg-dot" aria-hidden="true" />
            <span class="wg-stop-name">
              <small>{weg.start}</small>
            </span>
          </li>
        </ol>
        {line && <p class="wg-forecast voice">{line}</p>}
        <p class="wg-hint">{weg.hint}</p>
      </section>

      <section class="wg-attempt">
        <p class="muted small">{weg.attemptSub}</p>
        <Button variant="primary" block icon="target" href={href('zaehler', { record: 1 })}>
          {weg.attempt}
        </Button>
      </section>
    </main>
  );
}
