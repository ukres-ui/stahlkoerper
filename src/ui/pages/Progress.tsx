/** Progress: key figures, curves, badges, bests and history (chapter 11). Version 2: black and white, with a little colour by area. */
import { useState } from 'preact/hooks';
import { derived } from '../../data/store';
import { weekStart } from '../../domain/dates';
import { progress as text } from '../../i18n/de';
import { progressV2 } from '../../i18n/du.v2.de';
import { fortschrittV3 as v3 } from '../../i18n/muskeln.v3.de';
import { href, navigate, route } from '../../app/router';
import { Button, CountUp, IconButton, Page, Segmented } from '../components/base';
import { ReportSheet } from '../components/ReportSheet';
import { MuscleCard } from '../muscles/MuscleCard';
import { Icon, type IconName } from '../design/icons';
import { shareRecordCard } from '../share/card';
import { ChartsTab } from '../progress/ChartsTab';
import { BadgesTab } from '../progress/BadgesTab';
import { BestsTab } from '../progress/BestsTab';
import { HistoryTab } from '../progress/HistoryTab';
import { useSession } from '../remember';

type Tab = keyof typeof text.tabs;

export function ProgressPage() {
  const d = derived.value;
  const requested = route.value.params.get('tab') as Tab | null;
  // Without a tab in the address, the one looked at last comes back.
  const [last, setLast] = useSession<Tab>('progress-tab', 'charts');
  const tab: Tab = requested && requested in text.tabs ? requested : last;
  const [report, setReport] = useState(false);

  const monday = weekStart(d.today);
  let weekReps = 0;
  for (const [day, reps] of d.stats.pushByDay) if (day >= monday) weekReps += reps;

  const figures: [number, string, IconName, string?][] = [
    [d.stats.record, v3.figs.record, 'trophy', d.stats.record ? (d.stats.recordCamera ? text.camera : text.self) : undefined],
    [d.stats.totalPushups, v3.figs.total, 'dumbbell'],
    [d.streak.current, v3.figs.streak, 'flame'],
    [weekReps, v3.figs.week, 'calendar'],
  ];

  return (
    <Page
      title={<span class="pg-title">{text.title}</span>}
      backTo="du"
      actions={<IconButton icon="help" label={text.rules} href={href('spielregeln')} />}
    >
      <section class="pg-block ar-kraft">
        <h2 class="pg-h">{v3.numbers}</h2>
        <div class="panel pg-figures enter">
          {figures.map(([value, label, icon, note], i) => (
            <div key={label} class="pg-fig">
              <span class="pg-fig-label">
                <span class="pg-ico">
                  <Icon name={icon} size={16} />
                </span>
                {label}
              </span>
              <b class="display">
                <CountUp value={value} remember={`progress-${i}`} />
              </b>
              {note && (
                <span class="pg-fig-note">
                  <Icon name={d.stats.recordCamera ? 'camera' : 'tap'} size={14} />
                  {note}
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      <div class="grid-2">
        <Button variant="ghost" small icon="share" disabled={!d.stats.record} onClick={() => void shareRecordCard(d.stats.record, d.stats.recordCamera)}>
          {progressV2.share}
        </Button>
        <Button variant="ghost" small icon="calendar" onClick={() => setReport(true)}>
          {progressV2.reports}
        </Button>
      </div>

      <MuscleCard />

      <section class="pg-block">
        <h2 class="pg-h">{v3.more}</h2>
        <Segmented
          label={text.title}
          value={tab}
          onChange={(t) => {
            setLast(t);
            navigate('fortschritt', { tab: t }, { replace: true });
          }}
          options={(Object.keys(text.tabs) as Tab[]).map((t) => ({ value: t, label: text.tabs[t] }))}
        />
        <div key={tab} class="tab-body">
          {tab === 'charts' && <ChartsTab />}
          {tab === 'badges' && <BadgesTab />}
          {tab === 'bests' && <BestsTab />}
          {tab === 'history' && <HistoryTab />}
        </div>
      </section>
      {report && <ReportSheet onClose={() => setReport(false)} />}
    </Page>
  );
}
