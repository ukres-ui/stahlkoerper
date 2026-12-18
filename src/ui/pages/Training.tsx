/** Programs, counting modes and the way into the exercise school (chapter 8.3). */
import { TrainingSwitch } from '../components/TrainingSwitch';
import { useState } from 'preact/hooks';
import { appData, derived, profile } from '../../data/store';
import { saveProfile } from '../../data/repo';
import { estimateMinutes } from '../../domain/workouts';
import { RECORD_PUSHUPS } from '../../domain/exercises';
import { PROGRAMS } from '../../domain/programs';
import { dayType, home, phaseName, plan as planText, planReason, training as text, wheel } from '../../i18n/de';
import { LuckyPlate } from '../fx/LuckyPlate';
import { coach } from '../../i18n/coach.de';
import { practice as practiceText } from '../../i18n/practice.de';
import { href, route } from '../../app/router';
import { Button, Chips, Page, Section, Switch } from '../components/base';
import { Sheet } from '../components/overlay';
import { Icon, type IconName } from '../design/icons';
import { FigureThumb } from '../figure/Figure';
import { stepDetail, stepName } from '../workout';
import { buildAny } from '../adaptive/plan';
import { Changes } from '../adaptive/Changes';
import { SixpackCard } from '../adaptive/SixpackCard';
import { FocusSection, stillTired } from '../adaptive/FocusSection';
import { usesDumbbells } from '../../domain/progression';
import { FOCUS, type FocusId } from '../../domain/types';
import { dyn, focusAbout, focusName } from '../../i18n/dynamic.de';
import { ProgramSheet, ProgramsPage, suggestedPrograms, SuggestedList } from '../practice/Programs';
import { keep, recall } from '../remember';

function Preview({ id, onClose }: { id: string; onClose: () => void }) {
  const d = derived.value;
  const p = profile.value;
  // Switched off once means off the next time too.
  const [warm, setWarm] = useState(() => id !== 'mobility' && recall('warmup', true));
  const [stretch, setStretch] = useState(() => id !== 'mobility' && id !== 'test' && recall('stretch', true));
  const built = buildAny(id);
  const isPush = id === 'push' || id === 'test';
  const focus: FocusId | undefined = id === 'core' ? 'sixpack' : id.startsWith('focus-') ? FOCUS.find((f) => id === `focus-${f}`) : undefined;
  const noWeights = !p.dumbbells?.fixed.length && !p.dumbbells?.sets.length && !!built?.workout.steps.some((s) => usesDumbbells(s.exerciseId));

  // Equal consecutive rounds are shown once.
  const first = built?.workout.steps.filter((s) => !s.round || s.round === 1 || built.workout.kind === 'push') ?? [];
  const rounds = built?.workout.steps[0]?.rounds;

  return (
    <Sheet title={built?.title ?? dayType.push.name} onClose={onClose}>
      {!built && <p class="warn">{home.joint}</p>}
      {built && (
        <>
          <p class="muted">
            {text.steps(built.workout.steps.length)}, {home.minutes(estimateMinutes(built.workout.steps))}
            {rounds && built.workout.kind !== 'push' ? `, ${text.rounds(rounds)}` : ''}
          </p>
          {id === 'push' && (
            <p class="small">
              {planReason[d.push.reason]} {d.push.capped ? text.capped : ''}
            </p>
          )}
          {isPush && d.push.wristFriendly && <p class="small warn">{text.wrist}</p>}
          {focus && stillTired(focus) && <p class="small warn">{focus === 'sixpack' ? dyn.sixFresh : dyn.fresh}</p>}
          <Changes targets={built.targets} />
          {noWeights && (
            <p class="small muted">
              <a href={href('einstellungen')}>{dyn.noWeights}</a>
            </p>
          )}
          {id === 'push' && (
            <div class="stack-s">
              <p class="small muted">{text.phase}</p>
              <Chips
                label={text.phase}
                scroll
                options={[{ value: -1, label: text.phaseAuto }, ...phaseName.map((name, i) => ({ value: i, label: name }))]}
                selected={[p.manualPhase ?? -1]}
                onToggle={(v) => void saveProfile({ manualPhase: v < 0 ? undefined : (v as 0 | 1 | 2 | 3 | 4) })}
              />
              <p class="tiny muted">{text.phaseHint}</p>
            </div>
          )}
          <ol class="list plain">
            {first.map((step, i) => (
              <li key={i} class="item">
                <FigureThumb id={step.exerciseId} size={52} />
                <div class="grow">
                  <p class="item-title">{stepName(step)}</p>
                  <p class="item-sub">
                    {stepDetail(step)}
                    {step.restAfter ? `, ${text.restBetween(step.restAfter)}` : ''}
                  </p>
                </div>
                <a class="icon-btn" href={href('uebungen', { id: step.exerciseId })} aria-label={text.howTo(stepName(step))}>
                  <Icon name="info" />
                </a>
              </li>
            ))}
          </ol>
          {id !== 'mobility' && (
            <div>
              <Switch
                label={text.withWarmup}
                checked={warm}
                onChange={(on) => {
                  setWarm(on);
                  keep('warmup', on);
                }}
              />
              <Switch
                label={text.withStretch}
                checked={stretch}
                onChange={(on) => {
                  setStretch(on);
                  // A test never stretches, so its switch says nothing about the other workouts.
                  if (id !== 'test') keep('stretch', on);
                }}
              />
            </div>
          )}
          <Button variant="primary" big block icon="play" href={href('player', { w: id, warm: warm ? 1 : 0, stretch: stretch ? 1 : 0 })}>
            {text.startNow}
          </Button>
        </>
      )}
    </Sheet>
  );
}

function Row({ icon, title, sub, onClick, to, accent }: { icon: IconName; title: string; sub: string; onClick?: () => void; to?: string; accent?: boolean }) {
  const content = (
    <>
      <span class={`item-icon${accent ? ' accent' : ''}`}>
        <Icon name={icon} />
      </span>
      <span class="grow">
        <span class="item-title">{title}</span>
        <span class="item-sub">{sub}</span>
      </span>
      <Icon name="right" size={20} class="muted" />
    </>
  );
  return to ? (
    <a class="item" href={to}>
      {content}
    </a>
  ) : (
    <button type="button" class="item" onClick={onClick}>
      {content}
    </button>
  );
}

export function TrainingPage() {
  return route.value.params.get('id') === 'programme' ? <ProgramsPage /> : <Overview />;
}

function Overview() {
  const d = derived.value;
  const [open, setOpen] = useState<string>();
  const [lucky, setLucky] = useState(false);
  const [programId, setProgramId] = useState<string>();
  const type = d.todayPlan.type;
  const todayKey = (['push', 'core', 'body', 'hiit', 'mobility'] as const).find((t) => t === type);
  // On a full body day the first strength focus takes over.
  const strength = type === 'body' ? profile.value.focus?.find((f) => f !== 'sixpack') : undefined;
  const todayRun = strength ? `focus-${strength}` : todayKey;
  const record = d.stats.record;
  const doneToday =
    !!todayKey &&
    (appData.value.sessions.some((s) => s.day === d.today && s.templateId.startsWith(todayKey)) ||
      (todayKey === 'mobility' && appData.value.checkins.some((c) => c.day === d.today)));
  const pushVariants = [...RECORD_PUSHUPS].length;

  return (
    <Page title={text.title}>
      <TrainingSwitch />
      {todayKey && todayKey !== 'core' && (
        <button type="button" class="hero forged slim" onClick={() => setOpen(todayRun)}>
          <FigureThumb id={todayKey === 'push' ? d.push.variant : todayKey === 'hiit' ? 'burpee' : todayKey === 'body' ? 'squat' : 'mob_catcow'} size={84} />
          <span class="grow">
            <span class="hero-kicker">{doneToday ? home.doneToday : text.todays}</span>
            <span class="hero-title small-title">{strength ? focusName[strength] : dayType[todayKey].name}</span>
            <span class="muted small">{strength ? focusAbout[strength] : dayType[todayKey].about}</span>
          </span>
          <Icon name={doneToday ? 'check' : 'play'} size={28} class={doneToday ? 'good' : 'accent'} />
        </button>
      )}

      <SixpackCard planned={type === 'core' && !doneToday} onOpen={() => setOpen('core')} />

      <FocusSection onOpen={setOpen} />

      <Section title={text.programs}>
        <div class="list panel">
          <Row icon="target" accent title={text.push} sub={text.pushSub(phaseName[d.push.phase]!, d.max)} onClick={() => setOpen('push')} />
          <Row icon="trophy" title={text.maxTest} sub={text.maxTestSub(record)} onClick={() => setOpen('test')} />
          <Row icon="dumbbell" title={text.body} sub={text.bodySub} onClick={() => setOpen('body')} />
          <Row icon="bolt" title={text.hiit} sub={text.hiitSub} onClick={() => setOpen('hiit')} />
          <Row icon="heart" title={text.mobility} sub={text.mobilitySub} onClick={() => setOpen('mobility')} />
        </div>
      </Section>

      <Section title={practiceText.suggested}>
        <SuggestedList programs={suggestedPrograms()} onOpen={setProgramId}>
          <Row icon="flame" accent title={coach.programs} sub={coach.programsSub(PROGRAMS.length)} to={href('training', { id: 'programme' })} />
        </SuggestedList>
      </Section>

      <Section title={text.count}>
        <div class="list panel">
          <Row icon="camera" accent title={text.camera} sub={text.cameraSub} to={href('zaehler', { mode: 'camera' })} />
          <Row icon="metronome" title={text.tempo} sub={text.tempoSub} to={href('zaehler', { mode: 'tempo' })} />
          <Row icon="tap" title={text.tap} sub={text.tapSub} to={href('zaehler', { mode: 'tap' })} />
        </div>
      </Section>

      <div class="list panel">
        <Row icon="book" title={text.library} sub={`${text.librarySub} (${text.variants(pushVariants)})`} to={href('uebungen')} />
        <Row icon="timer" title={text.timer} sub={text.timerSub} to={href('timer')} />
        <Row icon="calendar" title={planText.title} sub={text.planSub} to={href('plan')} />
        <Row icon="sparkles" accent title={wheel.title} sub={wheel.sub} onClick={() => setLucky(true)} />
      </div>

      {open && <Preview id={open} onClose={() => setOpen(undefined)} />}
      {programId && <ProgramSheet id={programId} onClose={() => setProgramId(undefined)} />}
      {lucky && <LuckyPlate onClose={() => setLucky(false)} />}
    </Page>
  );
}
