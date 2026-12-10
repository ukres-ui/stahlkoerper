/** Week, month and year reports in one sheet: switch the period, step through time, compare and share. */
import type { ComponentChildren } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { appData, derived, today as todayKey } from '../../data/store';
import { weekday } from '../../domain/dates';
import {
  buildReport,
  periodOf,
  prepareReport,
  shiftPeriod,
  type Compare,
  type HighlightId,
  type PeriodKind,
  type Report,
  type SeriesPoint,
} from '../../domain/report';
import type { DayKey } from '../../domain/types';
import { periodTexts, rep } from '../../i18n/report.de';
import { dayMonth, month as monthName, num, pace, shortMonth, shortWeekday, WEEKDAYS_SHORT } from '../../i18n/format';
import { ReportChart, type ChartPoint } from '../charts/ReportChart';
import { Icon, type IconName } from '../design/icons';
import { shareReportCard } from '../share/card';
import { Button, Chips, CountUp, Empty, Section, Segmented } from './base';
import { Sheet } from './overlay';

type Metric = 'pushups' | 'minutes' | 'xp' | 'km';
const METRICS: Metric[] = ['pushups', 'minutes', 'xp', 'km'];

const HIGHLIGHT_ICON: Record<HighlightId, IconName> = {
  record: 'trophy',
  improve: 'up',
  level: 'star',
  badges: 'medal',
  consistency: 'check',
  streak: 'flame',
  quests: 'target',
  weight: 'scale',
  logging: 'food',
  bestDay: 'calendar',
  summary: 'chart',
  hintProtein: 'food',
  hintWater: 'water',
  hintEndurance: 'run',
  hintRest: 'moon',
};

/** Which kinds are finer, used when the person switches the period type. */
const FINER: Record<PeriodKind, number> = { week: 0, month: 1, year: 2 };

function Delta({ c, vs, digits = 0, unit = '' }: { c: Compare; vs: string; digits?: number; unit?: string }) {
  if (c.delta === null) return null;
  const usePct = c.pct !== null && Math.round(Math.abs(c.pct)) >= 1;
  const amount = usePct ? Math.round(Math.abs(c.pct!)) : Number(Math.abs(c.delta).toFixed(digits));
  const dir = amount === 0 ? 'flat' : c.delta > 0 ? 'up' : 'down';
  const shortText = usePct ? `${num(amount)} %` : `${num(amount, digits)}${unit}`;
  const spoken = usePct ? `${num(amount)} Prozent` : `${num(amount, digits)}${unit}`;
  const label = dir === 'flat' ? rep.deltaFlat(vs) : dir === 'up' ? rep.deltaUp(spoken, vs) : rep.deltaDown(spoken, vs);
  return (
    <span class={`rep-delta ${dir}`}>
      <Icon name={dir === 'up' ? 'up' : dir === 'down' ? 'down' : 'minus'} size={14} />
      <span aria-hidden="true">
        {dir === 'up' ? '+' : dir === 'down' ? '−' : '±'}
        {shortText}
      </span>
      <span class="sr-only">{label}</span>
    </span>
  );
}

function Tile({
  i,
  label,
  value,
  sub,
  delta,
}: {
  i: number;
  label: string;
  value: ComponentChildren;
  sub?: string;
  delta?: ComponentChildren;
}) {
  return (
    <div class="panel rep-tile" style={{ '--i': i }}>
      <span class="rep-label">{label}</span>
      <b class="rep-value">{value}</b>
      <div class="rep-tile-foot">
        {delta}
        {sub && <span class="tiny muted">{sub}</span>}
      </div>
    </div>
  );
}

function Block({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section class="panel rep-block">
      <h3>{title}</h3>
      <dl>{children}</dl>
    </section>
  );
}

function Row({
  label,
  children,
  note,
  delta,
}: {
  label: string;
  children: ComponentChildren;
  note?: string;
  delta?: ComponentChildren;
}) {
  return (
    <div class="rep-row">
      <dt>{label}</dt>
      <dd>
        <span class="rep-row-main">
          <b class="num">{children}</b>
          {delta}
        </span>
        {note && <span class="tiny muted">{note}</span>}
      </dd>
    </div>
  );
}

const minutesOf = (seconds: number) => (seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : 0);

function valueOf(p: SeriesPoint, metric: Metric): number {
  return metric === 'pushups' ? p.pushups : metric === 'minutes' ? p.seconds / 60 : metric === 'xp' ? p.xp : p.km;
}

function textOf(value: number, metric: Metric): string {
  if (metric === 'km') return `${num(value, 1)} km`;
  if (metric === 'minutes') return `${num(minutesOf(value * 60))} ${rep.chart.unit.minutes}`;
  return `${num(Math.round(value))} ${rep.chart.unit[metric]}`;
}

function chartPoints(report: Report, metric: Metric, now: DayKey): ChartPoint[] {
  return report.series.map((p, i) => ({
    axis:
      report.kind === 'week'
        ? WEEKDAYS_SHORT[weekday(p.start)]!
        : report.kind === 'month'
          ? i % 7 === 0
            ? String(Number(p.start.slice(8)))
            : ''
          : shortMonth(p.start),
    long: report.kind === 'year' ? monthName(p.start) : `${shortWeekday(p.start)}, ${dayMonth(p.start)}`,
    value: valueOf(p, metric),
    text: textOf(valueOf(p, metric), metric),
    future: p.future,
    today: p.start <= now && now <= p.end,
  }));
}

export function ReportSheet({
  initial,
  onClose,
}: {
  initial?: { kind?: PeriodKind; start?: DayKey };
  onClose: () => void;
}) {
  const data = appData.value;
  const d = derived.value;
  const now = todayKey.value;
  const [view, setView] = useState(() => {
    const p = periodOf(initial?.kind ?? 'week', initial?.start ?? now);
    return { kind: p.kind, start: p.start, dir: 'none' as 'none' | 'next' | 'prev' };
  });
  const [chosen, setChosen] = useState<Metric>();

  const ctx = useMemo(() => prepareReport(data, now, d), [data, d, now]);
  const report = useMemo(() => buildReport(data, view, now, ctx), [data, ctx, view.kind, view.start, now]);

  const totals: Record<Metric, number> = useMemo(
    () => ({
      pushups: report.series.reduce((a, p) => a + p.pushups, 0),
      minutes: report.series.reduce((a, p) => a + p.seconds, 0) / 60,
      xp: report.series.reduce((a, p) => a + p.xp, 0),
      km: report.series.reduce((a, p) => a + p.km, 0),
    }),
    [report],
  );
  const available = METRICS.filter((m) => totals[m] > 0);
  const metric: Metric =
    chosen && available.includes(chosen)
      ? chosen
      : available.includes(report.hero.metric)
        ? report.hero.metric
        : (available[0] ?? 'pushups');
  const points = useMemo(() => chartPoints(report, metric, now), [report, metric, now]);

  const kind = report.kind;
  const vs = report.previous.partial ? rep.vsPartial[kind] : rep.vs[kind];
  const against = report.previous.partial ? rep.againstPartial[kind] : rep.against[kind];
  const texts = periodTexts(kind, report.start, report.end, report.label.isoWeek, report.label.year);
  const first = report.firstDay ? periodOf(kind, report.firstDay).start : undefined;
  const canPrev = !!first && report.start > first;
  const canNext = !report.isCurrent && report.start <= now;

  const go = (n: number) =>
    setView((v) => ({ kind: v.kind, start: shiftPeriod(v, n).start, dir: n > 0 ? 'next' : 'prev' }));
  const switchKind = (next: PeriodKind) => {
    if (next === view.kind) return;
    // The running period stays the running period; for the past, a finer type shows its end, a coarser one its start.
    const anchor = report.isCurrent ? now : FINER[next] < FINER[view.kind] ? report.end : report.start;
    setView({ kind: next, start: periodOf(next, anchor).start, dir: 'none' });
  };

  const t = report.training;
  const e = report.endurance;
  const p = report.progress;
  const heroCompare = report.compare[report.hero.metric];
  const tiles: { label: string; value: ComponentChildren; sub?: string; delta?: ComponentChildren }[] = [
    {
      label: rep.tiles.sessions,
      value: <CountUp value={t.sessions} />,
      delta: <Delta c={report.compare.sessions} vs={vs} />,
    },
    {
      label: rep.tiles.days,
      value: <CountUp value={t.activeDays} />,
      sub: t.plannedDays > 0 ? rep.tiles.planned(t.plannedDone, t.plannedDays) : undefined,
      delta: <Delta c={report.compare.activeDays} vs={vs} />,
    },
  ];
  if (report.hero.metric !== 'minutes') {
    tiles.push({
      label: rep.tiles.minutes,
      value: <CountUp value={t.activeMinutes} />,
      delta: <Delta c={report.compare.minutes} vs={vs} />,
    });
  }
  if (t.kcal > 0)
    tiles.push({
      label: rep.tiles.kcal,
      value: <CountUp value={t.kcal} />,
      delta: <Delta c={report.compare.kcal} vs={vs} />,
    });
  if (t.bestSet > 0) tiles.push({ label: rep.tiles.bestSet, value: <CountUp value={t.bestSet} /> });
  if (e.km > 0) {
    tiles.push({
      label: rep.tiles.km,
      value: <CountUp value={e.km} digits={1} />,
      delta: <Delta c={report.compare.km} vs={vs} digits={1} unit=" km" />,
    });
  }
  if (report.hero.metric !== 'xp')
    tiles.push({
      label: rep.tiles.xp,
      value: <CountUp value={p.xp} />,
      delta: <Delta c={report.compare.xp} vs={vs} />,
    });

  return (
    <Sheet title={rep.title} onClose={onClose}>
      <Segmented
        label={rep.kindLabel}
        value={view.kind}
        onChange={switchKind}
        options={(['week', 'month', 'year'] as PeriodKind[]).map((k) => ({ value: k, label: rep.kinds[k] }))}
      />

      <div class="rep-nav">
        <button
          type="button"
          class="icon-btn rep-step"
          aria-label={rep.prev[kind]}
          disabled={!canPrev}
          onClick={() => go(-1)}
        >
          <Icon name="left" />
        </button>
        <div class="rep-period" aria-live="polite">
          <b>{texts.title}</b>
          <span class="muted small">{texts.sub}</span>
          {report.isCurrent && <span class="rep-now">{rep.nowTag}</span>}
        </div>
        <button
          type="button"
          class="icon-btn rep-step"
          aria-label={canNext ? rep.next[kind] : rep.nextIsNow}
          disabled={!canNext}
          onClick={() => go(1)}
        >
          <Icon name="right" />
        </button>
      </div>

      <div
        key={`${view.kind}:${view.start}`}
        class={`rep-body${view.dir === 'next' ? ' slide-next' : view.dir === 'prev' ? ' slide-prev' : ''}`}
      >
        {report.status !== 'ok' ? (
          <Empty icon={report.status === 'future' ? 'calendar' : 'history'} title={rep.empty[report.status].title}>
            {rep.empty[report.status].text}
          </Empty>
        ) : (
          <>
            <div class="panel raised rep-hero" style={{ '--i': 0 }}>
              <span class="rep-label">{report.isCurrent ? rep.nowHint[kind] : rep.heroSub[kind]}</span>
              <b class="rep-hero-value">
                <CountUp value={report.hero.value} duration={900} />
              </b>
              <span class="rep-hero-label">{rep.hero[report.hero.metric]}</span>
              <div class="rep-hero-foot">
                {heroCompare.delta !== null ? (
                  <>
                    <Delta c={heroCompare} vs={vs} />
                    <span class="tiny muted">{against}</span>
                  </>
                ) : (
                  <span class="tiny muted">{rep.noCompare}</span>
                )}
              </div>
            </div>

            <div class="rep-tiles">
              {tiles.map((tile, i) => (
                <Tile key={tile.label} i={i + 1} {...tile} />
              ))}
            </div>

            {available.length > 0 && (
              <div class="stack-s rep-chart-wrap" style={{ '--i': tiles.length + 1 }}>
                {available.length > 1 && (
                  <Chips
                    label={rep.chart.metric}
                    options={available.map((m) => ({ value: m, label: rep.chart.metrics[m] }))}
                    selected={[metric]}
                    onToggle={(m) => setChosen(m)}
                  />
                )}
                <ReportChart
                  key={`${view.kind}:${view.start}:${metric}`}
                  title={`${rep.chart.metrics[metric]} ${kind === 'year' ? rep.chart.per.month : rep.chart.per.day}`}
                  points={points}
                  tableHead={kind === 'year' ? rep.chart.tableMonth : rep.chart.tableDay}
                  tick={(v) => (metric === 'km' && v < 10 ? num(v, 1) : num(Math.round(v)))}
                  totalText={textOf(totals[metric], metric)}
                  integer={metric !== 'km'}
                  empty={rep.chart.empty}
                />
              </div>
            )}

            {report.highlights.length > 0 && (
              <Section title={rep.sections.highlights}>
                <ul class="rep-highlights">
                  {report.highlights.map((h, i) => (
                    <li key={h.id} class={`rep-hl ${h.tone}`} style={{ '--i': i }}>
                      <Icon name={HIGHLIGHT_ICON[h.id]} size={22} />
                      <span>{h.text}</span>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            <Block title={rep.sections.training}>
              <Row label={rep.training.setsLabel}>{num(t.sets)}</Row>
              {t.newRecord && (
                <Row
                  label={rep.training.records(1)}
                  note={rep.training.recordLine(t.newRecord.reps, t.newRecord.previous)}
                >
                  {num(t.newRecord.reps)}
                </Row>
              )}
              {t.camera.share !== null && (
                <Row
                  label={rep.training.camera}
                  note={rep.training.cameraOf(t.camera.valid, t.camera.valid + t.camera.invalid)}
                >
                  {num(Math.round(t.camera.share * 100))} %
                </Row>
              )}
              {t.rpeAvg !== null && <Row label={rep.training.rpe}>{num(t.rpeAvg, 1)}</Row>}
              {t.checkins > 0 && <Row label={rep.training.checkinsLabel}>{num(t.checkins)}</Row>}
            </Block>

            <Block title={rep.sections.endurance}>
              {e.sessions === 0 ? (
                <p class="muted small">{rep.endurance.none}</p>
              ) : (
                <>
                  <Row label={rep.endurance.km}>{num(e.km, 1)}</Row>
                  <Row label={rep.endurance.minutes}>{num(e.minutes)}</Row>
                  {e.runs > 0 && <Row label={rep.endurance.runs}>{num(e.runs)}</Row>}
                  {e.walks > 0 && <Row label={rep.endurance.walks}>{num(e.walks)}</Row>}
                  {e.rides > 0 && <Row label={rep.endurance.rides}>{num(e.rides)}</Row>}
                  {e.other > 0 && <Row label={rep.endurance.other}>{num(e.other)}</Row>}
                  {e.bestPace && (
                    <Row label={e.bestPace.basis === 'km' ? rep.endurance.bestPaceKm : rep.endurance.bestPaceRun}>
                      {pace(e.bestPace.secPerKm)}
                    </Row>
                  )}
                </>
              )}
            </Block>

            {report.food && (
              <Block title={rep.sections.food}>
                {report.food.days === 0 ? (
                  <p class="muted small">{rep.food.none}</p>
                ) : (
                  <>
                    <Row label={rep.food.days}>{rep.food.daysOf(report.food.days, Math.max(1, report.elapsed))}</Row>
                    {report.food.avgKcal !== null && (
                      <Row
                        label={rep.food.kcal}
                        note={
                          report.food.kcalTarget ? rep.food.target(`${num(report.food.kcalTarget)} kcal`) : undefined
                        }
                        delta={<Delta c={report.compare.avgKcal} vs={vs} unit=" kcal" />}
                      >
                        {num(Math.round(report.food.avgKcal))} kcal
                      </Row>
                    )}
                    {report.food.avgProtein !== null && (
                      <Row
                        label={rep.food.protein}
                        note={rep.food.target(`${num(report.food.proteinTarget)} g`)}
                        delta={<Delta c={report.compare.avgProtein} vs={vs} unit=" g" />}
                      >
                        {num(Math.round(report.food.avgProtein))} g
                      </Row>
                    )}
                  </>
                )}
              </Block>
            )}

            {report.water.days > 0 && report.water.avgMl !== null && (
              <Block title={rep.sections.water}>
                <Row
                  label={rep.water.avg}
                  note={
                    report.water.goalMl > 0 ? (report.water.goalVaries ? rep.water.targetLast : rep.water.target)(`${num(report.water.goalMl / 1000, 1)} l`) : undefined
                  }
                  delta={<Delta c={report.compare.avgWater} vs={vs} unit=" ml" />}
                >
                  {num(report.water.avgMl / 1000, 1)} l
                </Row>
                {report.water.goalMl > 0 && <Row label={rep.water.goalDays}>{num(report.water.daysAtGoal)}</Row>}
              </Block>
            )}

            {report.body.first && report.body.last && (
              <Block title={rep.sections.body}>
                <Row label={rep.body.weight} note={report.body.delta === null ? rep.body.single : undefined}>
                  {report.body.delta === null
                    ? `${num(report.body.last.kg, 1)} kg`
                    : rep.body.arrow(num(report.body.first.kg, 1), `${num(report.body.last.kg, 1)} kg`)}
                </Row>
                {report.body.delta !== null && (
                  <Row label={rep.body.change}>
                    {report.body.delta > 0 ? '+' : report.body.delta < 0 ? '−' : '±'}
                    {num(Math.abs(report.body.delta), 1)} kg
                  </Row>
                )}
              </Block>
            )}

            <Block title={rep.sections.progress}>
              <Row label={rep.progress.xp}>{num(p.xp)}</Row>
              <Row
                label={rep.progress.level}
                note={p.levelsGained > 0 ? rep.progress.levelUp(p.levelsGained) : undefined}
              >
                {num(p.levelEnd)}
              </Row>
              <Row label={rep.progress.streakLongest}>{rep.progress.days(p.longestStreak)}</Row>
              <Row label={report.isCurrent ? rep.progress.streakNowCurrent : rep.progress.streakNow}>
                {rep.progress.days(p.currentStreak)}
              </Row>
              {p.badges.length > 0 && <Row label={rep.progress.badges}>{num(p.badges.length)}</Row>}
              {p.quests > 0 && <Row label={rep.progress.quests}>{num(p.quests)}</Row>}
              {p.challenges > 0 && <Row label={rep.progress.challenges}>{num(p.challenges)}</Row>}
              {report.bestDay && (
                <Row label={rep.progress.bestDay}>
                  {rep.progress.bestDayLine(
                    `${shortWeekday(report.bestDay.day)}, ${dayMonth(report.bestDay.day)}`,
                    report.bestDay.xp,
                  )}
                </Row>
              )}
            </Block>

            <Button
              block
              icon="share"
              onClick={() =>
                void shareReportCard({
                  title: rep.shareTitle[kind],
                  range: kind === 'week' ? `${texts.title}, ${texts.sub}` : texts.title,
                  record: d.stats.record,
                  cells: [
                    [num(t.pushups), rep.hero.pushups],
                    [num(t.activeDays), rep.tiles.days],
                    [num(t.activeMinutes), rep.tiles.minutes],
                  ],
                })
              }
            >
              {rep.share}
            </Button>
          </>
        )}
      </div>
    </Sheet>
  );
}
