/**
 * The ready-made workouts from domain/programs.ts: a few suggestions on the training page, the full list
 * with filters (#/training?id=programme) and the sheet that starts one in the workout player.
 */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { derived, profile } from '../../data/store';
import { hasCamera } from '../../domain/exercise-track/specs';
import { practiceLevel } from '../../domain/practice';
import {
  PROGRAM_GOALS,
  PROGRAM_MINUTES,
  PROGRAMS,
  program,
  type Program,
  type ProgramGoal,
  type ProgramLevel,
  type ProgramMinutes,
} from '../../domain/programs';
import { estimateMinutes } from '../../domain/workouts';
import { coach, goalName, programName, programText } from '../../i18n/coach.de';
import { equipment as equipmentText, home, training } from '../../i18n/de';
import { practice as text } from '../../i18n/practice.de';
import { href } from '../../app/router';
import { unlockAudio } from '../../services/audio';
import { unlockSpeech } from '../../services/speech';
import { Button, Chips, Empty, Page, Section, Switch } from '../components/base';
import { Sheet } from '../components/overlay';
import { Icon } from '../design/icons';
import { FigureThumb } from '../figure/Figure';
import { stepDetail, stepName } from '../workout';
import { buildAny } from '../adaptive/plan';
import { Changes } from '../adaptive/Changes';
import { useSession } from '../remember';
import '../design/practice.css';

const owned = (p: Program) => p.equipment.every((e) => profile.value.equipment.includes(e));

/** The level of this person for programs of one goal. */
function levelFor(goal: ProgramGoal): ProgramLevel {
  const d = derived.value;
  return practiceLevel(goal === 'push' ? 'push' : goal === 'core' ? 'core' : 'body', d.coreLevel, d.max);
}

/** One each for the whole body, the core and push-ups, at the person's level and about ten minutes. */
export function suggestedPrograms(): Program[] {
  return (['body', 'core', 'push'] as const).flatMap((goal) => {
    const level = levelFor(goal);
    const fitting = PROGRAMS.filter((p) => p.goal === goal && p.level === level && !p.equipment.length);
    const found = fitting.find((p) => p.minutes === 10) ?? fitting.find((p) => p.minutes === 15) ?? fitting[0];
    return found ? [found] : [];
  });
}

export function SuggestedList({ programs, onOpen, children }: { programs: Program[]; onOpen: (id: string) => void; children?: ComponentChildren }) {
  return (
    <div class="list panel">
      {programs.map((p) => (
        <button key={p.id} type="button" class="item" onClick={() => onOpen(p.id)}>
          <FigureThumb id={p.focus} size={52} />
          <span class="grow">
            <span class="item-title">{programName(p.key, p.minutes)}</span>
            <span class="item-sub">{`${goalName[p.goal]}, ${coach.minutes(p.minutes)}`}</span>
          </span>
          <Icon name="right" size={20} class="muted" />
        </button>
      ))}
      {children}
    </div>
  );
}

/** All lengths of one program family in one row: the length button is the choice. */
function Family({ lengths, mine, onOpen }: { lengths: Program[]; mine: ProgramMinutes | 0; onOpen: (id: string) => void }) {
  const first = lengths[0]!;
  const about = programText[first.key]?.about;
  return (
    <li class="px-family panel">
      <FigureThumb id={first.focus} size={64} />
      <div class="grow">
        <p class="item-title">{programText[first.key]?.name ?? first.key}</p>
        <p class="small muted">{about}</p>
        <p class="px-tags">
          <span>{coach.level[first.level - 1]}</span>
          {first.equipment.map((e) => (
            <span key={e}>{equipmentText[e]}</span>
          ))}
          {levelFor(first.goal) === first.level && <span class="px-tag-fit">{coach.forYou}</span>}
        </p>
      </div>
      <div class="px-lengths">
        {lengths.map((p) => (
          <button key={p.id} type="button" class={p.minutes === mine ? 'picked' : undefined} aria-label={programName(p.key, p.minutes)} onClick={() => onOpen(p.id)}>
            {coach.minutes(p.minutes)}
          </button>
        ))}
      </div>
    </li>
  );
}

export function ProgramsPage() {
  const [goal, setGoal] = useSession<ProgramGoal | 'all'>('prog-goal', 'all');
  const [level, setLevel] = useSession<ProgramLevel | 0>('prog-level', 0);
  const [minutes, setMinutes] = useSession<ProgramMinutes | 0>('prog-minutes', 0);
  const [mine, setMine] = useSession('prog-mine', true);
  const [open, setOpen] = useState<string>();

  const matching = PROGRAMS.filter(
    (p) => (goal === 'all' || p.goal === goal) && (!level || p.level === level) && (!minutes || p.minutes === minutes) && (!mine || owned(p)),
  );
  const keys = new Set(matching.map((p) => p.key));

  return (
    <Page title={coach.programsTitle} backTo="training">
      <div class="px-filters">
        <Chips
          label={coach.goalLabel}
          scroll
          options={[{ value: 'all' as const, label: text.anyGoal }, ...PROGRAM_GOALS.map((g) => ({ value: g, label: goalName[g] }))]}
          selected={[goal]}
          onToggle={setGoal}
        />
        <Chips
          label={coach.timeLabel}
          scroll
          options={[{ value: 0 as const, label: text.anyTime }, ...PROGRAM_MINUTES.map((m) => ({ value: m, label: coach.minutes(m) }))]}
          selected={[minutes]}
          onToggle={setMinutes}
        />
        <Chips
          label={coach.levelLabel}
          scroll
          options={[{ value: 0 as const, label: text.anyLevel }, ...coach.level.map((name, i) => ({ value: (i + 1) as ProgramLevel, label: name }))]}
          selected={[level]}
          onToggle={setLevel}
        />
        <Switch label={coach.onlyMine} checked={mine} onChange={setMine} />
      </div>
      {!matching.length && <Empty icon="search" title={coach.noProgram} />}
      {PROGRAM_GOALS.filter((g) => matching.some((p) => p.goal === g)).map((g) => (
        <Section key={g} title={goalName[g]}>
          <ul class="stack-s">
            {[...keys]
              .map((key) => PROGRAMS.filter((p) => p.key === key))
              .filter((lengths) => lengths[0]!.goal === g)
              .map((lengths) => (
                <Family key={lengths[0]!.key} lengths={lengths} mine={minutes} onOpen={setOpen} />
              ))}
          </ul>
        </Section>
      ))}
      {open && <ProgramSheet id={open} onClose={() => setOpen(undefined)} />}
    </Page>
  );
}

export function ProgramSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const info = program(id)!;
  // The same amounts and weights the player will use.
  const { workout, targets } = buildAny(id)!;
  // Short rounds and gentle sessions start straight away; longer ones get a warm-up and a stretch.
  const long = info.minutes >= 15 && info.goal !== 'mobility';
  const [warm, setWarm] = useState(long);
  const [stretch, setStretch] = useState(long);
  const rounds = workout.steps[0]?.rounds ?? 1;
  const first = workout.steps.filter((s) => !s.round || s.round === 1);
  const camera = new Set(workout.steps.filter((s) => hasCamera(s.exerciseId)).map((s) => s.exerciseId)).size;

  return (
    <Sheet title={programName(info.key, info.minutes)} onClose={onClose}>
      <p class="muted">{programText[info.key]?.about}</p>
      <p class="px-tags">
        <span>{home.minutes(estimateMinutes(workout.steps))}</span>
        <span>{coach.level[info.level - 1]}</span>
        {rounds > 1 && <span>{text.roundsWord(rounds)}</span>}
        {camera > 0 && (
          <span class="px-tag-fit">
            <Icon name="camera" size={13} /> {coach.cameraSteps(camera)}
          </span>
        )}
      </p>
      {info.equipment.length > 0 && <p class="small warn">{`${coach.needs}: ${info.equipment.map((e) => equipmentText[e]).join(', ')}`}</p>}
      <Changes targets={targets?.filter((t) => t.change !== 'new')} limit={3} />
      <ol class="list plain">
        {first.map((step, i) => (
          <li key={i} class="item">
            <FigureThumb id={step.exerciseId} size={52} />
            <div class="grow">
              <p class="item-title">{stepName(step)}</p>
              <p class="item-sub">
                {stepDetail(step)}
                {step.restAfter ? `, ${training.restBetween(step.restAfter)}` : ''}
              </p>
            </div>
            <a class="icon-btn" href={href('uebungen', { id: step.exerciseId })} aria-label={training.howTo(stepName(step))}>
              <Icon name="info" />
            </a>
          </li>
        ))}
      </ol>
      <div>
        <Switch label={training.withWarmup} checked={warm} onChange={setWarm} />
        <Switch label={training.withStretch} checked={stretch} onChange={setStretch} />
      </div>
      <Button
        variant="primary"
        big
        block
        icon="play"
        href={href('player', { w: id, warm: warm ? 1 : 0, stretch: stretch ? 1 : 0 })}
        onClick={() => {
          unlockAudio();
          unlockSpeech();
        }}
      >
        {coach.start}
      </Button>
    </Sheet>
  );
}
