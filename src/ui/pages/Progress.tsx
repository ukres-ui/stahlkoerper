/** Progress: key figures, curves, badges, bests and history (chapter 11). */
import { useState } from 'preact/hooks';
import { appData, derived } from '../../data/store';
import { weekReport } from '../../domain/derived';
import { weekStart } from '../../domain/dates';
import { home, ranks, progress as text, story } from '../../i18n/de';
import { num } from '../../i18n/format';
import { rankIndex } from '../../domain/level';
import { href, navigate, route } from '../../app/router';
import { Button, CountUp, IconButton, Meter, Page, Segmented } from '../components/base';
import { WeekReportSheet } from '../components/WeekReportSheet';
import { Icon } from '../design/icons';
import { Story } from '../fx/Story';
import { unlockAudio } from '../../services/audio';
import { shareRecordCard } from '../share/card';
import { ChartsTab } from '../progress/ChartsTab';
import { BadgesTab } from '../progress/BadgesTab';
import { BestsTab } from '../progress/BestsTab';
import { HistoryTab } from '../progress/HistoryTab';

type Tab = keyof typeof text.tabs;

export function ProgressPage() {
  const d = derived.value;
  const requested = route.value.params.get('tab') as Tab | null;
  const tab: Tab = requested && requested in text.tabs ? requested : 'charts';
  const [report, setReport] = useState(false);
  const [bilanz, setBilanz] = useState(false);
  const week = weekReport(appData.value, d);

  const monday = weekStart(d.today);
  let weekReps = 0;
  for (const [day, reps] of d.stats.pushByDay) if (day >= monday) weekReps += reps;

  const figures: [number, string, string?][] = [
    [d.stats.record, text.record, d.stats.record ? (d.stats.recordCamera ? text.camera : text.self) : undefined],
    [d.stats.totalPushups, text.total],
    [d.streak.current, text.streak],
    [weekReps, text.weekVolume],
  ];

  return (
    <Page title={text.title} actions={<IconButton icon="help" label={text.rules} href={href('spielregeln')} />}>
      <div class="panel level-panel">
        <div class="level-badge" aria-hidden="true">
          {d.level.level}
        </div>
        <div class="grow stack-s">
          <p class="row between">
            <span class="item-title">
              {home.level(d.level.level, ranks[rankIndex(d.level.level)]!)}
            </span>
            <span class="muted small num">{num(d.level.xp)} XP</span>
          </p>
          <Meter value={d.level.intoLevel} max={d.level.neededForLevel} tone="accent" shine label={`Level ${d.level.level}`} />
          <p class="muted tiny">{home.xpToNext(d.level.toNext)}</p>
        </div>
      </div>

      <div class="grid-2 key-figures enter">
        {figures.map(([value, label, note], i) => (
          <div key={label} class={`panel figure-card${i === 0 ? ' forged' : ''}`}>
            <b class="big-number">
              <CountUp value={value} />
            </b>
            <span>{label}</span>
            {note && (
              <span class="tiny muted row-s">
                <Icon name={d.stats.recordCamera ? 'camera' : 'tap'} size={14} />
                {note}
              </span>
            )}
          </div>
        ))}
      </div>

      <div class="grid-2">
        <Button icon="share" disabled={!d.stats.record} onClick={() => void shareRecordCard(d.stats.record, d.stats.recordCamera)}>
          {text.shareRecord}
        </Button>
        <Button icon="calendar" disabled={!week} onClick={() => setReport(true)}>
          {text.report}
        </Button>
      </div>

      {d.stats.totalPushups > 0 && (
        <Button
          block
          icon="flame"
          onClick={() => {
            unlockAudio();
            setBilanz(true);
          }}
        >
          {story.open}
        </Button>
      )}

      <Segmented
        label={text.title}
        value={tab}
        onChange={(t) => navigate('fortschritt', { tab: t }, { replace: true })}
        options={(Object.keys(text.tabs) as Tab[]).map((t) => ({ value: t, label: text.tabs[t] }))}
      />
      <div key={tab} class="tab-body">
        {tab === 'charts' && <ChartsTab />}
        {tab === 'badges' && <BadgesTab />}
        {tab === 'bests' && <BestsTab />}
        {tab === 'history' && <HistoryTab />}
      </div>
      {report && week && <WeekReportSheet week={week} onClose={() => setReport(false)} />}
      {bilanz && <Story onClose={() => setBilanz(false)} />}
    </Page>
  );
}
