/**
 * "Heute" in Version 2: one calm page. Chapter line and streak on top, today's training as the hero, four rings for the
 * daily goals, the journey in one line, a few quiet rows and the saying of the day at the bottom.
 * Everything else lives in Training, Arena and Du; nothing was dropped, only moved or made smaller.
 */
import { FEATURES } from '../../features';
import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { appData, derived, profile } from '../../data/store';
import { account as accountSignal } from '../../data/account';
import { arenaCampaign, arenaRank, arenaStanding } from '../../data/arena';
import { celebrations } from '../../app/state';
import { addCheckin, addSet, clearDraft, getDraft, getMeta, setMeta } from '../../data/repo';
import { bossById } from '../../domain/arena/bosses';
import { weekReport } from '../../domain/derived';
import { targetFor } from '../../domain/quests';
import { rankIndex } from '../../domain/level';
import { microSetReps, PLAN } from '../../domain/plan';
import { estimateMinutes, type Workout } from '../../domain/workouts';
import { sumEntries } from '../../domain/nutrition';
import { addDays, diffDays, weekday } from '../../domain/dates';
import { sum } from '../../domain/util';
import { tripProgress, type TripGroup } from '../../domain/journey';
import { buildAny } from '../adaptive/plan';
import { dyn, focusName } from '../../i18n/dynamic.de';
import { LEARN_RUN_SESSIONS } from '../../domain/intervals';
import type { DayPlanType } from '../../domain/types';
import type { ChallengeId, Quest, QuestId } from '../../domain/quests';
import {
  cardio as cardioText,
  challenge as challengeText,
  common,
  dayType,
  home as text,
  phaseName,
  planReason,
  pushKind,
  quest as questText,
  ranks,
  report,
  rules,
} from '../../i18n/de';
import { GAME } from '../../domain/gamification.config';
import { shop as shopText } from '../../i18n/shop.de';
import { muscleName } from '../../i18n/exercises.de';
import { muscleText } from '../../i18n/muscles.de';
import { heute } from '../../i18n/heute.v2.de';
import { longDay, num } from '../../i18n/format';
import { href } from '../../app/router';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { isIos, isStandalone } from '../../services/share';
import { unlockSpeech } from '../../services/speech';
import { Button, CountUp, IconButton, Meter } from '../components/base';
import { Sheet, toast } from '../components/overlay';
import { GoalNotes } from '../components/GoalNotes';
import { ReportSheet } from '../components/ReportSheet';
import { ReportBanners } from '../components/ReportBanner';
import { DailyQuote } from '../components/DailyQuote';
import { Ridge, STATIONS } from '../components/Ridge';
import { Icon, type IconName } from '../design/icons';
import { burstAt } from '../fx/sparks';
import { confetti } from '../fx/confetti';
import { lastShown, useSeen } from '../fx/seen';
import { AlarmCard } from '../alarm/AlarmCard';
import { ChestLine } from '../loot/ChestLine';
import { recall } from '../remember';
import { CameraPermit } from '../components/CameraPermit';
import { MAPPED, muscleLoad } from '../muscles/load';
import { weakSpots } from '../muscles/weak';
import { far } from '../cardio/trip-stops';
import { trips } from '../cardio/trip-store';
import '../design/home.css';

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The line in the narrator voice: the chapter of the arena story once it has begun, otherwise the day. */
function chapterLine(): string {
  const rows = arenaCampaign.value;
  const begun = rows.some((s) => s.status === 'cleared' || s.attempts > 0);
  const next = rows.find((s) => s.status === 'open')?.stage;
  const boss = next ? bossById(`boss${next.chapter}`) : undefined;
  return begun && next && boss ? heute.chapter(next.chapter, boss.name) : longDay(derived.value.today);
}

function Head() {
  const d = derived.value;
  const [info, setInfo] = useState(false);
  const taps = useRef<number[]>([]);
  // The chip hops when the streak is higher than last time it was shown, also after coming back from a training.
  const chip = useRef<HTMLButtonElement>(null);
  const [bump, setBump] = useState(false);
  // Behind a celebration nobody would see it.
  const covered = celebrations.value.length > 0;
  useEffect(() => {
    if (covered) return;
    const current = d.streak.current;
    const timers: number[] = [];
    let gone = false;
    void getMeta<number>('streakShown').then((before) => {
      if (gone || before === current) return;
      // A first start or a broken streak is nothing to celebrate.
      if (before === undefined || current < before) {
        void setMeta('streakShown', current);
        return;
      }
      // After the opening picture, once the page stands still.
      timers.push(
        window.setTimeout(
          () => {
            void setMeta('streakShown', current);
            setBump(true);
            const box = chip.current?.getBoundingClientRect();
            if (box) burstAt(box.left + box.width / 2, box.top + box.height / 2, 16);
            timers.push(window.setTimeout(() => setBump(false), 1400));
          },
          document.querySelector('.splash') ? 1650 : 450,
        ),
      );
    });
    return () => {
      gone = true;
      timers.forEach(clearTimeout);
      setBump(false);
    };
  }, [d.streak.current, covered]);

  // Seven quick taps on the chapter line: the old forge joke.
  const egg = () => {
    const now = performance.now();
    taps.current = [...taps.current.filter((t) => now - t < 3000), now];
    haptics.tap();
    if (taps.current.length < 7) return;
    taps.current = [];
    unlockAudio();
    sounds.record();
    toast(text.egg);
    for (let i = 0; i < 16; i++) {
      setTimeout(() => burstAt(30 + Math.random() * (innerWidth - 60), 80 + Math.random() * (innerHeight * 0.6), 18), i * 130);
    }
  };

  const rank = ranks[rankIndex(d.level.level)]!;
  return (
    <header class="hd-head">
      <button type="button" class="hd-chapter voice" onClick={egg}>
        {chapterLine()}
      </button>
      <a class="hd-level" href={href('du')} aria-label={heute.levelLabel(d.level.level, rank)}>
        {heute.level(d.level.level)}
      </a>
      <button type="button" ref={chip} class={`hd-streak${d.streak.current > 0 ? ' lit' : ''}${bump ? ' bump' : ''}`} onClick={() => setInfo(true)} aria-label={`${text.streakLabel}: ${text.streak(d.streak.current)}`}>
        <Icon name="flame" size={20} filled={d.streak.current > 0} />
        <span class="num">{d.streak.current}</span>
      </button>
      {info && (
        <Sheet title={text.streakLabel} onClose={() => setInfo(false)}>
          <div class="hd-sheet-flame">
            <Icon name="flame" size={64} filled />
          </div>
          <p class="lead center">
            {d.streak.todayOpen ? text.streakOpen(d.streak.current) : d.stats.activeDays.has(d.today) ? text.streakDone(d.streak.current) : text.streakRest(d.streak.current)}
          </p>
          <p class="muted">{text.streakInfo(d.streak.current, d.streak.longest, d.streak.shields)}</p>
          <p class="small">
            <strong>{shopText.tiers[d.funken.tier.id]}</strong>, {shopText.mult(d.funken.tier.mult)}.{' '}
            {d.funken.next ? shopText.nextTier(shopText.tiers[d.funken.next.id], d.funken.next.from - d.streak.current) : shopText.topTier}
          </p>
          <p class="small muted">
            {shopText.weekTitle}: {shopText.weeks(d.weekStreak.current)}. {shopText.weekNow(d.weekStreak.thisWeek, d.weekStreak.target)}
          </p>
          <div class="row">
            {Array.from({ length: 3 }, (_, i) => (
              <Icon key={i} name="shield" size={34} class={i < d.streak.shields ? '' : 'muted'} filled={i < d.streak.shields} />
            ))}
          </div>
          <div class="stack-s">
            <p class="small">{text.level(d.level.level, rank)}</p>
            <Meter value={d.level.intoLevel} max={d.level.neededForLevel} label={text.xpToNext(d.level.toNext)} />
            <p class="small muted">{text.xpToNext(d.level.toNext)}</p>
          </div>
          <Button href={href('schmiede')} icon="bolt" block onClick={() => setInfo(false)}>
            {shopText.title}
          </Button>
          <Button href={href('spielregeln')} variant="ghost" block onClick={() => setInfo(false)}>
            {rules.title}
          </Button>
        </Sheet>
      )}
    </header>
  );
}

function useBanners() {
  const [draft, setDraft] = useState<'player' | 'run' | 'counter' | 'timer'>();
  const [install, setInstall] = useState(false);
  const [backup, setBackup] = useState(false);
  const entries = appData.value.sets.length + appData.value.sessions.length + appData.value.cardio.length;
  useEffect(() => {
    void (async () => {
      for (const id of ['player', 'run', 'timer'] as const) {
        const stored = await getDraft<{ raw?: unknown[] }>(id);
        // A recording without a single position has nothing to resume.
        if (stored && (id !== 'run' || stored.raw?.length)) {
          setDraft(id);
          break;
        }
      }
      if (!isStandalone() && !(await getMeta('installDismissed'))) setInstall(true);
      const last = await getMeta<number>('lastBackup');
      const snooze = (await getMeta<number>('backupSnooze')) ?? 0;
      const old = last ? Date.now() - last > 30 * 86_400_000 : entries >= 15;
      setBackup(old && Date.now() > snooze);
    })();
  }, [entries]);
  // An account that syncs is a backup already: no need to ask for a file.
  const synced = accountSignal.value?.syncedAt;
  const covered = !!synced && Date.now() - synced < 7 * 86_400_000;
  return { draft, setDraft, install, setInstall, backup: backup && !covered, setBackup };
}

function Banners() {
  const d = derived.value;
  const { draft, setDraft, install, setInstall, backup, setBackup } = useBanners();
  const shielded = d.streak.shieldedDays[d.streak.shieldedDays.length - 1];
  return (
    <>
      {draft && (
        <div class="banner">
          <Icon name="history" size={20} />
          <div class="grow stack-s">
            <div>{text.resumeDraft}</div>
            <div class="row-s wrap">
              <Button
                small
                variant="primary"
                href={href(draft === 'run' ? 'lauf' : draft === 'timer' ? 'timer' : 'player', { resume: 1 })}
                onClick={() => unlockSpeech()}
              >
                {text.resume}
              </Button>
              <Button
                small
                variant="quiet"
                onClick={() => {
                  void clearDraft(draft);
                  setDraft(undefined);
                }}
              >
                {text.discard}
              </Button>
            </div>
          </div>
        </div>
      )}
      {d.missed >= 2 && !d.trainedToday && (
        <div class="banner">
          <Icon name="calendar" size={20} />
          <div class="grow stack-s">
            <div>{text.missed(d.missed)}</div>
            <Button small href={href('plan')}>
              {text.openPlan}
            </Button>
          </div>
        </div>
      )}
      {shielded && diffDays(shielded, d.today) <= 1 && (
        <div class="banner good">
          <Icon name="shield" size={20} />
          <div>{text.shieldUsed}</div>
        </div>
      )}
      {d.stats.implausibleSets.size > 0 && (
        <a class="banner warn" href={href('fortschritt', { tab: 'history' })}>
          <Icon name="warning" size={20} />
          <div>{text.implausible(d.stats.implausibleSets.size)}</div>
        </a>
      )}
      {backup && (
        <div class="banner">
          <Icon name="download" size={20} />
          <div class="grow stack-s">
            <div>{text.backupDue}</div>
            <div class="row-s wrap">
              <Button small href={href('einstellungen', { backup: 1 })}>
                {text.backupNow}
              </Button>
              <Button
                small
                variant="quiet"
                onClick={() => {
                  void setMeta('backupSnooze', Date.now() + 7 * 86_400_000);
                  setBackup(false);
                }}
              >
                {text.installLater}
              </Button>
            </div>
          </div>
        </div>
      )}
      {install && (
        <div class="banner">
          <Icon name="download" size={20} />
          <div class="grow stack-s">
            <strong>{text.installTitle}</strong>
            <div class="small">{isIos() ? text.installIos : text.installOther}</div>
            <Button
              small
              variant="quiet"
              onClick={() => {
                void setMeta('installDismissed', true);
                setInstall(false);
              }}
            >
              {text.installLater}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

function todayDone(type: DayPlanType): boolean {
  const d = derived.value;
  const data = appData.value;
  const sessions = data.sessions.filter((s) => s.day === d.today);
  const checkin = data.checkins.some((c) => c.day === d.today);
  switch (type) {
    case 'run':
      return data.cardio.some((c) => c.day === d.today);
    case 'rest':
      return checkin || d.trainedToday;
    case 'mobility':
      return checkin || sessions.some((s) => s.templateId === 'mobility');
    default:
      return sessions.some((s) => s.templateId.startsWith(type));
  }
}

/** "Training 3 von 5": where today stands among the training days of this week. */
function trainingNumber(): string | undefined {
  const d = derived.value;
  const planned = d.week.filter((day) => day.type !== 'rest' && day.type !== 'mobility' && !day.vacation);
  const index = planned.findIndex((day) => day.day === d.today);
  return index >= 0 ? heute.trainingOf(index + 1, planned.length) : undefined;
}

function Hero({ kicker, title, sub, children, actions }: { kicker?: string; title: string; sub?: string; children?: ComponentChildren; actions?: ComponentChildren }) {
  const record = derived.value.stats.record;
  return (
    <section class="hd-hero">
      <div class="hd-ridge">
        <Ridge record={record} variant="small" />
      </div>
      {kicker && <p class="hd-kicker voice">{kicker}</p>}
      <h1 class="hd-title">{title}</h1>
      {sub && <p class="hd-sub">{sub}</p>}
      {children}
      {actions && <div class="hd-actions">{actions}</div>}
    </section>
  );
}

/** The tick of a finished day draws itself once; afterwards it simply stands there. */
function DoneMark({ day }: { day: string }) {
  const [ref, seen] = useSeen<HTMLDivElement>(0.6);
  const [look, setLook] = useState<'wait' | 'fresh' | 'calm'>('wait');
  const covered = celebrations.value.length > 0;
  useEffect(() => {
    if (!seen || covered) return;
    let timer: number | undefined;
    void getMeta<string>('doneCheered').then((last) => {
      if (last === day) return setLook('calm');
      void setMeta('doneCheered', day);
      setLook('fresh');
      timer = window.setTimeout(() => {
        const box = ref.current?.getBoundingClientRect();
        if (box) burstAt(box.left + box.width / 2, box.top + box.height / 2, 18);
      }, 620);
    });
    return () => clearTimeout(timer);
  }, [seen, covered, day]);
  return (
    <div ref={ref} class={`hd-done ${look}`}>
      <Icon name="check" size={40} />
    </div>
  );
}

const minutesOf = (w: Workout) => estimateMinutes(w.steps);

function TodayHero() {
  const d = derived.value;
  const plan = appData.value.plan;
  const type = d.todayPlan.type;
  const done = todayDone(type);
  const name = dayType[type].name;
  const number = trainingNumber();
  const kicker = number ?? text.today;

  if (d.todayPlan.vacation) {
    return (
      <Hero kicker={text.today} title={dayType.rest.name} sub={text.vacation} actions={<Button href={href('plan')} variant="ghost" block>{text.openPlan}</Button>} />
    );
  }

  if (done) {
    return (
      <Hero
        kicker={name}
        title={type === 'rest' ? text.restCheckedIn : text.doneToday}
        sub={text.streakDone(d.streak.current)}
        actions={
          <Button href={href('training')} variant="ghost" block>
            {text.trainAgain}
          </Button>
        }
      >
        <DoneMark day={d.today} />
      </Hero>
    );
  }

  if (type === 'rest') {
    return (
      <Hero
        kicker={text.today}
        title={text.restTitle}
        sub={text.restText}
        actions={
          <>
            <Button
              variant="primary"
              block
              icon="moon"
              onClick={() => {
                void addCheckin(d.today, 'rest');
                sounds.success();
              }}
            >
              {text.restCheckin}
            </Button>
            <div class="grid-2">
              <Button href={href('player', { w: 'mobility' })} variant="ghost">
                {text.mobility}
              </Button>
              <Button href={href('lauf', { kind: 'walk' })} variant="ghost">
                {text.walk}
              </Button>
            </div>
          </>
        }
      />
    );
  }

  if (type === 'run') {
    const session = Math.min(LEARN_RUN_SESSIONS, plan.runSessionsDone + 1);
    return (
      <Hero
        kicker={kicker}
        title={name}
        sub={dayType.run.about}
        actions={
          <Button variant="primary" block icon="play" href={href('ausdauer')}>
            {heute.start}
          </Button>
        }
      >
        <p class="hd-note voice">
          {cardioText.learn}: {cardioText.learnSub(plan.runWeek, session)}
        </p>
      </Hero>
    );
  }

  if (type === 'push' && d.push.blocked) {
    return (
      <Hero
        kicker={text.today}
        title={name}
        actions={
          <Button href={href('player', { w: 'core' })} variant="ghost" block>
            {dayType.core.name}
          </Button>
        }
      >
        <p class="hd-warn">{text.joint}</p>
      </Hero>
    );
  }

  // The same growing workout the player starts, so name and minutes match.
  const built = type === 'push' ? undefined : buildAny(type);

  if (type === 'push') {
    const test = d.push.kind === 'test';
    const count = d.push.targets.length;
    return (
      <Hero
        kicker={number ? `${phaseName[d.push.phase]} · ${number}` : `${name}, ${phaseName[d.push.phase]}`}
        title={pushKind[d.push.kind].name}
        sub={test ? pushKind.test.about : heute.setsLine(count, d.push.estMinutes)}
        actions={
          <Button variant="primary" block icon="play" href={href('player', { w: test ? 'test' : 'push' })}>
            {test ? heute.startTest : heute.start}
          </Button>
        }
      >
        {!test && (
          <ol class={`hd-sets${count > 6 ? ' dense' : count > 4 ? ' mid' : ''}`} aria-label={text.sets(count)}>
            {d.push.targets.map((t, i) => (
              <li key={i} style={{ animationDelay: `${i * 40}ms` }}>
                <span class="num">{t}</span>
                {d.push.amrapLast && i === count - 1 && <sup>+</sup>}
              </li>
            ))}
          </ol>
        )}
        {!test && <p class="hd-note voice">{planReason[d.push.reason]}</p>}
        {d.push.tooSoon && <p class="hd-warn">{text.tooSoon}</p>}
      </Hero>
    );
  }

  const harder = built?.targets?.some((t) => t.change === 'up');
  return (
    <Hero
      kicker={kicker}
      title={type === 'core' && built ? built.title : name}
      sub={built ? `${dayType[type].about} · ${heute.minutesLine(minutesOf(built.workout))}` : dayType[type].about}
      actions={
        <Button variant="primary" block icon="play" href={href('player', { w: type })}>
          {heute.start}
        </Button>
      }
    >
      {harder && <p class="hd-note voice">{dyn.harder}</p>}
      {d.needsRest && <p class="hd-warn">{text.needsRest}</p>}
    </Hero>
  );
}

interface Goal {
  key: 'push' | 'move' | 'protein' | 'water';
  label: string;
  value: number;
  max: number;
  /** The number that counts up and what stands behind it; without a number `unit` stands alone. */
  count?: number;
  digits?: number;
  unit: string;
  to: string;
  /** No target today (rest from push-ups): shown, but not counted. */
  free?: boolean;
}

/** Four white steps for the four rings, from the outside in. */
/** One colour per goal, so a ring says at a glance what it is (the colours are the area colours of tokens.css). */
const GOAL_COLOUR: Record<'push' | 'move' | 'protein' | 'water', string> = {
  push: 'var(--c-kraft)',
  move: 'var(--c-ausdauer)',
  protein: 'var(--c-essen)',
  water: 'var(--c-wasser)',
};

/** Once per day and goal: a small party when the rings show a goal as reached for the first time. */
function useGoalMoment(ring: RefObject<HTMLDivElement>, seen: boolean, day: string, met: string[], all: boolean) {
  const [fresh, setFresh] = useState<string[]>([]);
  const [crowned, setCrowned] = useState(false);
  const names = met.join(',');
  const covered = celebrations.value.length > 0;
  useEffect(() => {
    if (!seen || covered || !names) return;
    const store = `goals-cheered-${day}`;
    let timer: number | undefined;
    let gone = false;
    void getMeta<string[]>(store).then((before = []) => {
      const news = names.split(',').filter((k) => !before.includes(k));
      const crown = all && !before.includes('all');
      if (gone || (!news.length && !crown)) return;
      // First the rings fill, then the news light up.
      timer = window.setTimeout(() => {
        void setMeta(store, [...before, ...news, ...(crown ? ['all'] : [])]);
        setFresh(news);
        setCrowned(crown);
        sounds.success();
        haptics.success();
        for (const name of news) {
          const box = ring.current?.querySelector(`.at-${name} .hd-leg-dot`)?.getBoundingClientRect();
          if (box) burstAt(box.left + box.width / 2, box.top + box.height / 2, 14);
        }
        if (crown) confetti({ count: 70, origin: 'center', durationMs: 1800 });
      }, 1100);
    });
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [seen, covered, day, names, all]);
  return { fresh, crowned };
}

function GoalRings({ goals, day }: { goals: Goal[]; day: string }) {
  const counted = goals.filter((g) => !g.free);
  const met = counted.filter((g) => g.value >= g.max).map((g) => g.key);
  const reached = met.length;
  const all = counted.length > 0 && reached === counted.length;
  // Rings lie below the first screen part: they fill when they come into view, starting from what was seen last.
  const [ref, seen] = useSeen<HTMLDivElement>(0.6);
  const memory = (name: string) => `ring-${day}-${name}`;
  const shown = (name: string, value: number) => (seen ? value : (lastShown.get(memory(name)) ?? 0));
  const { fresh, crowned } = useGoalMoment(ref, seen, day, met, all);
  useEffect(() => {
    if (seen) for (const g of goals) lastShown.set(memory(g.key), g.value);
  });
  // Two rings get more room each than four.
  const wide = goals.length <= 2;
  const radii = wide ? [64, 44] : [68, 54, 40, 26];
  const stroke = wide ? 12 : 9;
  return (
    <div ref={ref} class={`hd-rings${all ? ' all' : ''}${crowned ? ' crowned' : ''}`}>
      <div class="hd-rings-dial">
        <svg viewBox="0 0 160 160" aria-hidden="true">
          {goals.map((g, i) => {
            const ratio = g.max > 0 ? Math.min(1, shown(g.key, g.value) / g.max) : 0;
            return (
              <g key={g.key} style={{ '--c': GOAL_COLOUR[g.key] }}>
                <circle cx="80" cy="80" r={radii[i]} class={`hd-track${g.free ? ' free' : ''}`} stroke-width={stroke} />
                <circle
                  cx="80"
                  cy="80"
                  r={radii[i]}
                  class="hd-fill"
                  stroke-width={stroke}
                  pathLength="100"
                  stroke-dasharray="100"
                  stroke-dashoffset={100 * (1 - ratio)}
                  visibility={ratio > 0 ? undefined : 'hidden'}
                  transform="rotate(-90 80 80)"
                />
              </g>
            );
          })}
        </svg>
        <div class="hd-rings-mid">
          {all ? (
            <Icon name="check" size={wide ? 34 : 24} />
          ) : (
            <b class="num">
              <CountUp value={shown('reached', reached)} remember={memory('reached')} />
              <small>/{counted.length}</small>
            </b>
          )}
        </div>
      </div>
      <div class="hd-legend" role="list" aria-label={heute.goalsLabel}>
        {goals.map((g) => (
          <a key={g.key} role="listitem" class={`hd-leg at-${g.key}${!g.free && g.value >= g.max ? ' met' : ''}${fresh.includes(g.key) ? ' fresh' : ''}`} href={g.to} style={{ '--c': GOAL_COLOUR[g.key] }}>
            <i class="hd-leg-dot" aria-hidden="true" />
            <span class="hd-leg-name">{g.label}</span>
            {!g.free && g.value >= g.max && <Icon name="check" size={14} class="hd-leg-check" />}
            <b class="hd-leg-val num">
              {g.count !== undefined && <CountUp value={shown(`${g.key}-n`, g.count)} digits={g.digits} duration={900} remember={memory(`${g.key}-n`)} />}
              {g.unit}
            </b>
          </a>
        ))}
      </div>
    </div>
  );
}

function Goals() {
  const d = derived.value;
  const p = profile.value;
  const data = appData.value;
  const pushToday = d.stats.pushByDay.get(d.today) ?? 0;
  const pushDay = d.todayPlan.type === 'push' && !d.push.blocked;
  // Push-up days follow the plan, other training days get a small extra goal that grows with the best set.
  const pushGoal = pushDay ? d.push.total : d.todayPlan.vacation ? 0 : d.goals.pushups;
  const minutes =
    (sum(data.sessions.filter((s) => s.day === d.today).map((s) => s.activeSeconds)) +
      sum(data.cardio.filter((c) => c.day === d.today).map((c) => c.movingSeconds))) /
    60;
  const water = sum(data.water.filter((w) => w.day === d.today).map((w) => w.ml));
  const protein = sumEntries(data.food.filter((f) => f.day === d.today)).protein;
  // The same number the movement quest asks for, so the screen never names two goals.
  const moveGoal = targetFor('moveMinutes', { max: d.max, dayType: d.todayPlan.type, foodEnabled: p.foodEnabled, goals: d.goals }, data);
  const proteinGoal = d.goals.proteinG;
  const waterGoal = d.goals.waterMl;

  const goals: Goal[] = [
    {
      key: 'push',
      label: text.goalPush,
      value: pushGoal ? pushToday : pushToday > 0 ? 1 : 0,
      max: pushGoal || 1,
      count: pushGoal || pushToday ? pushToday : undefined,
      unit: pushGoal ? ` / ${num(pushGoal)}` : pushToday ? '' : text.noPushGoal,
      to: href('zaehler'),
      free: !pushGoal,
    },
    {
      key: 'move',
      label: text.goalMove,
      value: minutes,
      max: moveGoal,
      count: minutes,
      unit: ` / ${moveGoal} min`,
      to: href('ausdauer'),
    },
  ];
  if (p.foodEnabled) {
    goals.push({
      key: 'protein',
      label: text.goalProtein,
      value: protein,
      max: proteinGoal,
      count: protein,
      unit: ` / ${num(proteinGoal)} g`,
      to: href('essen'),
    });
    goals.push({
      key: 'water',
      label: text.goalWater,
      value: water,
      max: waterGoal,
      count: water / 1000,
      digits: 1,
      unit: ` / ${num(waterGoal / 1000, 1)} l`,
      to: href('essen', { show: 'water' }),
    });
  }
  return (
    <section class="hd-goals" aria-label={heute.goalsLabel}>
      <h2 class="hd-section">{heute.sectionGoals}</h2>
      <GoalRings key={d.today} goals={goals} day={d.today} />
      <GoalNotes food={p.foodEnabled} pushPlan={pushDay} />
    </section>
  );
}

/** "Meine Reise": one line with the way left and a hairline of progress, when a trip is running. */
function TripLine() {
  const data = trips.value;
  if (!data) return null;
  const logs = appData.value.cardio;
  const found = (['foot', 'bike'] as TripGroup[]).flatMap((group) => {
    const trip = data[group];
    return trip ? [{ group, trip, at: tripProgress(logs, trip, group) }] : [];
  });
  // A trip still on the way first, an arrival the second choice.
  const pick = found.find((f) => f.at.arrivedAt === undefined) ?? found[0];
  if (!pick) return null;
  const arrived = pick.at.arrivedAt !== undefined;
  const line = arrived ? heute.tripArrived(pick.trip.to.name) : heute.tripTo(pick.trip.to.name, far(pick.at.left));
  return (
    <a class="hd-trip" href={href('ausdauer', { reise: 1 })}>
      <Icon name="route" size={24} />
      <span class="hd-trip-main">
        <span class="hd-trip-text">
          {heute.trip} · {line}
        </span>
        <span class="hd-line" role="progressbar" aria-label={heute.trip} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pick.at.share * 100)}>
          <i style={{ width: `${pick.at.share * 100}%` }} />
        </span>
      </span>
      <Icon name="right" size={20} class="muted" />
    </a>
  );
}

function MicroSets() {
  const d = derived.value;
  const [count, setCount] = useState<number>();
  const key = `micro-${d.today}`;
  useEffect(() => {
    void getMeta<number>(key).then((v) => setCount(v ?? 0));
  }, [key]);
  const reps = microSetReps(d.max);
  if (!profile.value.microSets || d.max < 2 || count === undefined || count >= PLAN.microPerDay) return null;
  return (
    <div class="panel row between">
      <div>
        <p>{text.micro(reps)}</p>
        <p class="muted small">
          {count} / {PLAN.microPerDay}
        </p>
      </div>
      <Button
        small
        variant="primary"
        onClick={async () => {
          await addSet({ day: d.today, at: Date.now(), exerciseId: 'pushup_std', reps, source: 'manual' });
          await setMeta(key, count + 1);
          setCount(count + 1);
          sounds.success();
        }}
      >
        {text.microDone}
      </Button>
    </div>
  );
}

/** The camera counter with the variant counted last. */
const countHref = () => href('zaehler', { mode: 'camera', ex: recall('variant', 'pushup_std') });

/** Today's training, started right away; the overview when there is none (rest day or already done). */
function trainingHref() {
  const d = derived.value;
  const { type, vacation } = d.todayPlan;
  if (vacation || type === 'rest' || todayDone(type)) return href('training');
  if (type === 'run') return href('lauf');
  if (type === 'push') return href('player', { w: d.push.blocked ? 'core' : d.push.kind === 'test' ? 'test' : 'push' });
  return href('player', { w: type });
}

const CHALLENGE_TO: Record<ChallengeId, () => string> = {
  weekPushups: countHref,
  weekPlank: () => href('ueben', { id: 'plank' }),
  weekKm: () => href('lauf'),
  weekDays: trainingHref,
  weekMinutes: trainingHref,
};

/** Browsers only allow sound and voice after a tap, so the links into an activity unlock both. */
function prime() {
  unlockAudio();
  unlockSpeech();
  haptics.tap();
}

/** Symbol and the place where each quest gets done. */
const QUEST_LOOK: Record<QuestId, { icon: IconName; to: () => string }> = {
  pushTotal: { icon: 'dumbbell', to: countHref },
  pushLight: { icon: 'bolt', to: countHref },
  plankTotal: { icon: 'timer', to: () => href('ueben', { id: 'plank' }) },
  moveMinutes: { icon: 'run', to: () => href('lauf', { kind: derived.value.todayPlan.type === 'run' ? 'run' : 'walk' }) },
  protein: { icon: 'food', to: () => href('essen', { add: 1 }) },
  water: { icon: 'water', to: () => href('essen', { show: 'water' }) },
  logMeals: { icon: 'food', to: () => href('essen', { add: 1 }) },
  mobility: { icon: 'moon', to: () => href('player', { w: 'mobility' }) },
  quality: { icon: 'camera', to: countHref },
  weigh: { icon: 'scale', to: () => href('essen', { body: 1 }) },
};

function questCount(q: Quest): string | undefined {
  const done = Math.min(q.progress, q.target);
  switch (q.id) {
    case 'water':
      return `${num(done / 1000, 2)} / ${num(q.target / 1000, 2)} l`;
    case 'plankTotal':
      return `${num(done / 60, 1)} / ${num(q.target / 60, 1)} min`;
    case 'protein':
      return `${num(Math.floor(done))} / ${num(q.target)} g`;
    case 'mobility':
    case 'quality':
    case 'weigh':
      return undefined;
    default:
      return `${num(Math.floor(done))} / ${num(q.target)}`;
  }
}

/** A quest done for the first time gets its small party once the row is on screen; the same keys as before. */
function useQuestSeal(row: RefObject<HTMLElement>) {
  const d = derived.value;
  const doneIds = d.quests.filter((q) => q.done).map((q) => q.id);
  const names = doneIds.join(',');
  const covered = celebrations.value.length > 0;
  const [seenRef, seen] = useSeen<HTMLDivElement>(0.8);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (!seen || covered || !names) return;
    let timer: number | undefined;
    let gone = false;
    void (async () => {
      const news: string[] = [];
      for (const id of names.split(',')) {
        const key = `quest-claimed-${d.today}-${id}`;
        if (!(await getMeta<boolean>(key))) {
          news.push(id);
          void setMeta(key, true);
        }
      }
      if (gone || !news.length) return;
      setFresh(true);
      timer = window.setTimeout(() => {
        const box = row.current?.getBoundingClientRect();
        if (box) burstAt(box.left + box.width / 2, box.top + box.height / 2, 14);
        sounds.success();
        haptics.success();
        timer = window.setTimeout(() => setFresh(false), 1400);
      }, 260);
    })();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [seen, covered, d.today, names]);
  return { seenRef, fresh };
}

function QuestSheet({ onClose }: { onClose: () => void }) {
  const d = derived.value;
  const done = d.quests.filter((q) => q.done).length;
  return (
    <Sheet title={heute.questsSheet} onClose={onClose}>
      <div class="hd-quests">
        {d.quests.map((q) => {
          const look = QUEST_LOOK[q.id];
          const count = questCount(q);
          return (
            <a key={q.id} class={`hd-quest${q.done ? ' done' : ''}`} href={look.to()} onClick={() => { prime(); onClose(); }}>
              <span class="hd-quest-mark">
                <Icon name={q.done ? 'check' : look.icon} size={22} />
              </span>
              <span class="hd-quest-text">{questText[q.id](q.target)}</span>
              {count && !q.done && <span class="hd-quest-count num">{count}</span>}
              {q.done && <span class="hd-quest-count">{text.questDone}</span>}
            </a>
          );
        })}
      </div>
      {done === d.quests.length && <p class="muted small">{text.questsAll(GAME.xp.quest * d.quests.length)}</p>}
    </Sheet>
  );
}

interface RowProps {
  icon: IconName;
  title: string;
  sub?: string;
  to?: string;
  onClick?: () => void;
  trailing?: ComponentChildren;
  below?: ComponentChildren;
  class?: string;
  /** The colour of the area this row belongs to (see --c-* in tokens.css). */
  tone?: 'kraft' | 'ausdauer' | 'essen' | 'arena' | 'funken' | 'warm';
  rowRef?: RefObject<HTMLElement>;
}

/** One quiet line: symbol, title, a small line below, an arrow. */
function HdRow({ icon, title, sub, to, onClick, trailing, below, class: extra, tone, rowRef }: RowProps) {
  const body = (
    <>
      <Icon name={icon} size={24} class="hd-row-icon" />
      <span class="hd-row-main">
        <span class="hd-row-title">{title}</span>
        {sub && <span class="hd-row-sub">{sub}</span>}
        {below}
      </span>
      {trailing}
      <Icon name="right" size={20} class="hd-row-arrow" />
    </>
  );
  const cls = `hd-row${tone ? ` tone-${tone}` : ''}${extra ? ` ${extra}` : ''}`;
  return to ? (
    <a class={cls} href={to} onClick={onClick} ref={rowRef as RefObject<HTMLAnchorElement>}>
      {body}
    </a>
  ) : (
    <button type="button" class={cls} onClick={onClick} ref={rowRef as RefObject<HTMLButtonElement>}>
      {body}
    </button>
  );
}

function QuestRow() {
  const d = derived.value;
  const [open, setOpen] = useState(false);
  const row = useRef<HTMLButtonElement>(null);
  const { seenRef, fresh } = useQuestSeal(row);
  const done = d.quests.filter((q) => q.done).length;
  const left = d.quests.length - done;
  return (
    <div ref={seenRef}>
      <HdRow
        rowRef={row}
        class={fresh ? 'fresh' : undefined}
        icon="target"
        tone="kraft"
        title={heute.questsRow}
        sub={left > 0 ? heute.questsOpen(left) : heute.questsAllDone}
        onClick={() => setOpen(true)}
        trailing={
          <span class="hd-pips" role="img" aria-label={`${done}/${d.quests.length}`}>
            {d.quests.map((q, i) => (
              <i key={q.id} class={i < done ? 'on' : ''} />
            ))}
          </span>
        }
      />
      {open && <QuestSheet onClose={() => setOpen(false)} />}
    </div>
  );
}

function WeekGoalRow() {
  const d = derived.value;
  const c = d.challenge;
  const name = challengeText[c.id](c.target);
  const ratio = c.target > 0 ? Math.min(1, c.progress / c.target) : 0;
  const figures = c.id === 'weekPlank' ? `${num(c.progress / 60, 1)} / ${num(c.target / 60)} min` : `${num(c.progress, c.id === 'weekKm' ? 1 : 0)} / ${num(c.target)}`;
  return (
    <HdRow
      icon="trophy"
      tone="funken"
      title={name}
      sub={`${heute.weekGoal} · ${figures} · ${c.done ? text.questDone : heute.weekLeft(7 - weekday(d.today))}`}
      to={CHALLENGE_TO[c.id]()}
      onClick={prime}
      below={
        <span class="hd-line" role="progressbar" aria-label={name} aria-valuemin={0} aria-valuemax={Math.round(c.target)} aria-valuenow={Math.round(Math.min(c.progress, c.target))}>
          <i style={{ width: `${ratio * 100}%` }} />
        </span>
      }
    />
  );
}

/** The line of the muscle card: what is too little, otherwise what glows. */
function muscleSub(): string {
  const d = derived.value;
  const load = muscleLoad(appData.value.sets, d.stats.implausibleSets, d.today);
  const hottest = MAPPED.filter((m) => load[m].level >= 2)
    .sort((a, b) => load[b].sets - load[a].sets)
    .slice(0, 2)
    .map((m) => capital(muscleName[m]));
  const any = MAPPED.some((m) => load[m].level > 0);
  // A neglected group matters more than what is already glowing.
  const weak = weakSpots(appData.value.sets, d.stats.implausibleSets, d.today)?.[0];
  return weak ? muscleText.cardWeak(focusName[weak.group]) : hottest.length ? muscleText.cardHot(hottest) : any ? muscleText.cardWarm : muscleText.cardEmpty;
}

function Rows() {
  const d = derived.value;
  const { step } = arenaRank.value;
  const record = d.stats.record;
  const nextStation = STATIONS.find((s) => s > record);
  return (
    <>
      <h2 class="hd-section">{heute.sectionTasks}</h2>
      <div class="hd-list">
        <QuestRow />
        <WeekGoalRow />
      </div>
      <h2 class="hd-section">{heute.sectionMore}</h2>
      <div class="hd-list">
        <HdRow icon="camera" tone="kraft" title={heute.countRow} sub={heute.countSub} to={href('zaehler')} onClick={() => { unlockAudio(); haptics.tap(); }} />
        <HdRow icon="arena" tone="arena" title={heute.arenaRow} sub={heute.arenaSub(step.label, num(arenaStanding.value.elo))} to={href('arena')} />
        <HdRow icon="body" tone="warm" title={heute.muscleRow} sub={muscleSub()} to={href('muskeln')} />
        <HdRow icon="mountain" tone="kraft" title={heute.wegRow} sub={heute.wegSub(record, nextStation, nextStation ? nextStation - record : 0)} to={href('weg')} />
      </div>
    </>
  );
}

function Report() {
  const d = derived.value;
  const [seen, setSeen] = useState<string>();
  const [open, setOpen] = useState(false);
  const week = weekReport(appData.value, d);
  useEffect(() => {
    void getMeta<string>('reportSeen').then((v) => setSeen(v ?? ''));
  }, []);
  if (!week || seen === undefined || weekday(d.today) > 2 || (seen === addDays(week.to, 1) && !open)) return null;
  return (
    <>
      <div class="panel row between">
        <div class="grow">
          <p class="lead">{text.report}</p>
          <p class="muted small">
            {num(week.pushups)} {report.pushups as string}
          </p>
        </div>
        <Button
          small
          onClick={() => {
            setOpen(true);
            void setMeta('reportSeen', addDays(week.to, 1));
            setSeen(addDays(week.to, 1));
          }}
        >
          {text.reportOpen}
        </Button>
        <IconButton
          icon="close"
          label={common.close}
          onClick={() => {
            void setMeta('reportSeen', addDays(week.to, 1));
            setSeen(addDays(week.to, 1));
          }}
        />
      </div>
      {open && <ReportSheet initial={{ kind: 'week', start: week.from }} onClose={() => setOpen(false)} />}
    </>
  );
}

export function HomePage() {
  return (
    <main class="page hd enter">
      <Head />
      <CameraPermit />
      <Banners />
      <Report />
      <ReportBanners />
      <TodayHero />
      <Goals />
      <TripLine />
      {FEATURES.chestLine && <ChestLine />}
      {FEATURES.alarm && <AlarmCard />}
      {FEATURES.microSets && <MicroSets />}
      <Rows />
      <DailyQuote />
    </main>
  );
}
