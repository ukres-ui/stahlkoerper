/** "Heute": one clear next step on top, everything else below (chapter 8.2). */
import { FEATURES } from '../../features';
import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { appData, derived, profile } from '../../data/store';
import { account as accountSignal } from '../../data/account';
import { celebrations } from '../../app/state';
import { addCheckin, addSet, clearDraft, getDraft, getMeta, setMeta } from '../../data/repo';
import { weekReport } from '../../domain/derived';
import { targetFor } from '../../domain/quests';
import { rankIndex } from '../../domain/level';
import { microSetReps, PLAN } from '../../domain/plan';
import { estimateMinutes, type Workout } from '../../domain/workouts';
import { sumEntries } from '../../domain/nutrition';
import { addDays, diffDays, weekday } from '../../domain/dates';
import { sum } from '../../domain/util';
import { buildAny } from '../adaptive/plan';
import { dyn } from '../../i18n/dynamic.de';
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
  settings,
} from '../../i18n/de';
import { GAME } from '../../domain/gamification.config';
import { MAX_SHIELDS_HELD, equippedId } from '../../domain/shop';
import { shop as shopText } from '../../i18n/shop.de';
import { longDay, num, WEEKDAYS_SHORT } from '../../i18n/format';
import { href } from '../../app/router';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { isIos, isStandalone } from '../../services/share';
import { unlockSpeech } from '../../services/speech';
import { Button, CountUp, IconButton, Meter, Section } from '../components/base';
import { Sheet, toast } from '../components/overlay';
import { Logo } from '../components/Logo';
import { GoalNotes } from '../components/GoalNotes';
import { ReportSheet } from '../components/ReportSheet';
import { ReportBanners } from '../components/ReportBanner';
import { HomeFunken } from '../components/HomeFunken';
import { Art, Icon } from '../design/icons';
import { burstAt } from '../fx/sparks';
import { confetti } from '../fx/confetti';
import { lastShown, useSeen } from '../fx/seen';
import { ArenaEntry } from '../arena/ArenaEntry';
import { AlarmCard } from '../alarm/AlarmCard';
import { ChestLine } from '../loot/ChestLine';
import { recall } from '../remember';
import { CameraPermit } from '../components/CameraPermit';
import { MuscleCard } from '../muscles/MuscleCard';
import '../design/home.css';

/** The streak glows like heated steel: hotter from a week on, white hot from a month on. */
const streakHeat = (days: number) => (days >= 30 ? ' white-hot' : days >= 7 ? ' hot' : '');

function Header() {
  const d = derived.value;
  const p = profile.value;
  const [info, setInfo] = useState(false);
  const taps = useRef<number[]>([]);
  const hour = new Date().getHours();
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
  const titleId = equippedId(p.shop, 'title');
  const title = titleId === 'default' ? undefined : shopText.items[titleId]?.name;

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

  return (
    <header class="home-head">
      <button type="button" class="logo-button" onClick={egg} aria-label="Stahlkörper">
        <Logo size={38} />
      </button>
      <div class="grow">
        <h1 class="greeting">{text.greeting(p.name, hour)}</h1>
        <p class="muted small">
          {longDay(d.today)}
          {title && <span class="title-chip">{title}</span>}
        </p>
      </div>
      <button type="button" ref={chip} class={`streak${d.streak.current > 0 ? ' lit' : ''}${streakHeat(d.streak.current)}${bump ? ' bump' : ''}`} onClick={() => setInfo(true)} aria-label={`${text.streakLabel}: ${text.streak(d.streak.current)}`}>
        <Icon name="flame" size={22} filled={d.streak.current > 0} class={d.streak.current > 0 ? 'flame' : ''} />
        <span class="num">{d.streak.current}</span>
      </button>
      <IconButton icon="settings" label={settings.title} href={href('einstellungen')} />
      {info && (
        <Sheet title={text.streakLabel} onClose={() => setInfo(false)}>
          <div class="center">
            <Icon name="flame" size={72} filled class="accent flame" />
          </div>
          <p class="lead center">{d.streak.todayOpen
              ? text.streakOpen(d.streak.current)
              : d.stats.activeDays.has(d.today)
                ? text.streakDone(d.streak.current)
                : text.streakRest(d.streak.current)}</p>
          <p class="muted">{text.streakInfo(d.streak.current, d.streak.longest, d.streak.shields)}</p>
          <p class="small">
            <strong class="accent">{shopText.tiers[d.funken.tier.id]}</strong>, {shopText.mult(d.funken.tier.mult)}.{' '}
            {d.funken.next ? shopText.nextTier(shopText.tiers[d.funken.next.id], d.funken.next.from - d.streak.current) : shopText.topTier}
          </p>
          <p class="small muted">
            {shopText.weekTitle}: {shopText.weeks(d.weekStreak.current)}. {shopText.weekNow(d.weekStreak.thisWeek, d.weekStreak.target)}
          </p>
          <div class="row">
            {Array.from({ length: MAX_SHIELDS_HELD }, (_, i) => (
              <Icon key={i} name="shield" size={34} class={i < d.streak.shields ? 'steel' : 'muted'} filled={i < d.streak.shields} />
            ))}
          </div>
          <Button href={href('schmiede')} icon="bolt" block onClick={() => setInfo(false)}>
            {shopText.title}
          </Button>
          <Button href={href('spielregeln')} variant="ghost" block>
            {rules.title}
          </Button>
        </Sheet>
      )}
    </header>
  );
}

function FunkenBar() {
  return <HomeFunken />;
}

function LevelBar() {
  const { level } = derived.value;
  return (
    <a class="levelbar" href={href('fortschritt', { tab: 'badges' })}>
      <div class="row between">
        <strong>{text.level(level.level, ranks[rankIndex(level.level)]!)}</strong>
        <span class="muted small">{text.xpToNext(level.toNext)}</span>
      </div>
      <Meter value={level.intoLevel} max={level.neededForLevel} tone="accent" shine label={text.xpToNext(level.toNext)} />
    </a>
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

/** Each kind of day has its own painted picture. */
function heroArt() {
  const { type, vacation } = derived.value.todayPlan;
  const art: Record<string, string> = { push: 'hero-push', core: 'hero-core', run: 'hero-run', body: 'hero-full', hiit: 'hero-hiit', mobility: 'hero-mob' };
  return (!vacation && art[type]) || 'hero-rest';
}

function Hero({ title, kicker, children, actions }: { title: string; kicker: string; children?: ComponentChildren; actions?: ComponentChildren }) {
  return (
    <section class="hero forged with-art">
      <div class="hero-art" aria-hidden="true" style={{ backgroundImage: `url(${import.meta.env.BASE_URL}art/${heroArt()}.webp)` }} />
      <div class="hero-body">
        <p class="hero-kicker">{kicker}</p>
        <h2 class="hero-title">{title}</h2>
        {children}
        <div class="stack-s">{actions}</div>
      </div>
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
    <div ref={ref} class={`done-mark ${look}`}>
      <Icon name="check" size={54} />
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

  if (d.todayPlan.vacation) {
    return (
      <Hero kicker={text.today} title={dayType.rest.name} actions={<Button href={href('plan')}>{text.openPlan}</Button>}>
        <p>{text.vacation}</p>
      </Hero>
    );
  }

  if (done) {
    return (
      <Hero
        kicker={name}
        title={type === 'rest' ? text.restCheckedIn : text.doneToday}
        actions={
          <Button href={href('training')} variant="ghost" block>
            {text.trainAgain}
          </Button>
        }
      >
        <DoneMark day={d.today} />
        <p>{text.streakDone(d.streak.current)}</p>
      </Hero>
    );
  }

  if (type === 'rest') {
    return (
      <Hero
        kicker={text.today}
        title={text.restTitle}
        actions={
          <>
            <Button
              variant="primary"
              big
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
              <Button href={href('player', { w: 'mobility' })}>{text.mobility}</Button>
              <Button href={href('lauf', { kind: 'walk' })}>{text.walk}</Button>
            </div>
          </>
        }
      >
        <p>{text.restText}</p>
      </Hero>
    );
  }

  if (type === 'run') {
    const session = Math.min(LEARN_RUN_SESSIONS, plan.runSessionsDone + 1);
    return (
      <Hero
        kicker={text.today}
        title={name}
        actions={
          <>
            <Button variant="primary" big block icon="play" href={href('ausdauer')}>
              {common.start}
            </Button>
          </>
        }
      >
        <p>{dayType.run.about}</p>
        <p class="muted small">
          {cardioText.learn}: {cardioText.learnSub(plan.runWeek, session)}
        </p>
      </Hero>
    );
  }

  if (type === 'push' && d.push.blocked) {
    return (
      <Hero kicker={text.today} title={name} actions={<Button href={href('player', { w: 'core' })}>{dayType.core.name}</Button>}>
        <p class="warn">{text.joint}</p>
      </Hero>
    );
  }

  // The same growing workout the player starts, so name and minutes match.
  const built = type === 'push' ? undefined : buildAny(type);

  if (type === 'push') {
    const test = d.push.kind === 'test';
    return (
      <Hero
        kicker={`${name}, ${phaseName[d.push.phase]}`}
        title={pushKind[d.push.kind].name}
        actions={
          <>
            <Button variant="primary" big block icon="play" href={href('player', { w: test ? 'test' : 'push' })}>
              {test ? text.startTest : text.startTraining}
            </Button>
          </>
        }
      >
        {test ? (
          <p>{pushKind.test.about}</p>
        ) : (
          <>
            <ol class="set-chips" aria-label={text.sets(d.push.targets.length)}>
              {d.push.targets.map((t, i) => (
                <li key={i} style={{ animationDelay: `${i * 40}ms` }}>
                  {t}
                  {d.push.amrapLast && i === d.push.targets.length - 1 ? '+' : ''}
                </li>
              ))}
            </ol>
            <p class="muted small">
              {text.totalReps(d.push.total)}, {text.minutes(d.push.estMinutes)}. {planReason[d.push.reason]}
            </p>
          </>
        )}
        {d.push.tooSoon && <p class="warn small">{text.tooSoon}</p>}
      </Hero>
    );
  }

  return (
    <Hero
      kicker={text.today}
      title={type === 'core' && built ? built.title : name}
      actions={
        <Button variant="primary" big block icon="play" href={href('player', { w: type })}>
          {text.startTraining}
        </Button>
      }
    >
      <p>{dayType[type].about}</p>
      {built && (
        <p class="muted small">
          {text.minutes(minutesOf(built.workout))}
          {built.targets?.some((t) => t.change === 'up') && <span class="accent">. {dyn.harder}</span>}
        </p>
      )}
      {d.needsRest && <p class="warn small">{text.needsRest}</p>}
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
  color: string;
  art: string;
  to: string;
  /** No target today (rest from push-ups): shown, but not counted. */
  free?: boolean;
}

/** Arc of a circle around (100, 100); 0 degrees is 12 o'clock, clockwise. */
function arc(from: number, to: number, r: number) {
  const at = (deg: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(100 + r * Math.cos(a)).toFixed(2)} ${(100 + r * Math.sin(a)).toFixed(2)}`;
  };
  return `M${at(from)} A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${at(to)}`;
}

/** Where each goal sits on the ring: next to its corner. */
const ARCS: Record<Goal['key'], [number, number]> = { push: [270, 360], move: [0, 90], water: [90, 180], protein: [180, 270] };

/** Once per day and goal: a small party when the ring shows a goal as reached for the first time. */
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
      // First the ring fills, then the news light up.
      timer = window.setTimeout(() => {
        void setMeta(store, [...before, ...news, ...(crown ? ['all'] : [])]);
        setFresh(news);
        setCrowned(crown);
        sounds.success();
        haptics.success();
        for (const name of news) {
          const box = ring.current?.querySelector(`.at-${name} .hm-goal-art`)?.getBoundingClientRect();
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

function GoalRing({ goals, day }: { goals: Goal[]; day: string }) {
  const counted = goals.filter((g) => !g.free);
  const met = counted.filter((g) => g.value >= g.max).map((g) => g.key);
  const reached = met.length;
  const all = counted.length > 0 && reached === counted.length;
  const two = goals.length === 2;
  // The ring lies below the fold: it fills when it comes into view, starting from what was seen last.
  const [ref, seen] = useSeen<HTMLDivElement>(0.6);
  const memory = (name: string) => `ring-${day}-${name}`;
  const shown = (name: string, value: number) => (seen ? value : (lastShown.get(memory(name)) ?? 0));
  const { fresh, crowned } = useGoalMoment(ref, seen, day, met, all);
  useEffect(() => {
    if (seen) for (const g of goals) lastShown.set(memory(g.key), g.value);
  });
  return (
    <div ref={ref} class={`hm-ring${two ? ' two' : ''}${all ? ' all' : ''}${crowned ? ' crowned' : ''}`}>
      <div class="hm-ring-dial">
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="98" class="hm-plate" />
          <circle cx="100" cy="100" r="70" class="hm-plate-ticks" pathLength="240" />
          <circle cx="100" cy="100" r="62" class="hm-plate-core" />
          {goals.map((g, i) => {
            const [a0, a1] = two ? (g.key === 'push' ? [180, 360] : [0, 180]) : ARCS[g.key];
            const ratio = g.max > 0 ? Math.min(1, shown(g.key, g.value) / g.max) : 0;
            const d = arc(a0! + 7, a1! - 7, 84);
            const tip = ((a0! + 7 + (a1! - a0! - 14) * ratio - 90) * Math.PI) / 180;
            return (
              <g key={g.key} style={{ '--c': g.color, '--delay': `${i * 130}ms` }}>
                <path d={d} class={`hm-track${g.free ? ' free' : ''}`} />
                <path d={d} class="hm-fill" pathLength="100" stroke-dashoffset={100 * (1 - ratio)} visibility={ratio > 0 ? undefined : 'hidden'} />
                {/* Keyed by the fill, so the dot waits for the arc again after every change. */}
                {ratio > 0 && ratio < 1 && <circle key={ratio} class="hm-tip" cx={100 + 84 * Math.cos(tip)} cy={100 + 84 * Math.sin(tip)} r="3.2" />}
              </g>
            );
          })}
        </svg>
        <div class="hm-ring-mid">
          {all ? (
            <>
              <Art name="trophy" size={50} />
              <span>{text.goalsAll}</span>
            </>
          ) : (
            <>
              <b class="num">
                <CountUp value={shown('reached', reached)} remember={memory('reached')} />
                <small>/{counted.length}</small>
              </b>
              <span>{text.goalsDone}</span>
            </>
          )}
        </div>
      </div>
      {goals.map((g) => (
        <a key={g.key} class={`hm-goal at-${g.key}${!g.free && g.value >= g.max ? ' met' : ''}${fresh.includes(g.key) ? ' fresh' : ''}`} href={g.to} style={{ '--c': g.color }}>
          <span class="hm-goal-art">
            <Art name={g.art} size={34} />
            <i>
              <Icon name="check" size={12} />
            </i>
          </span>
          <span class="hm-goal-label">{g.label}</span>
          <b class="num">
            {g.count !== undefined && <CountUp value={shown(`${g.key}-n`, g.count)} digits={g.digits} duration={900} remember={memory(`${g.key}-n`)} />}
            {g.unit}
          </b>
        </a>
      ))}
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
      color: 'var(--accent)',
      count: pushGoal || pushToday ? pushToday : undefined,
      unit: pushGoal ? ` / ${num(pushGoal)}` : pushToday ? '' : text.noPushGoal,
      art: 'dumbbell',
      to: href('zaehler'),
      free: !pushGoal,
    },
    {
      key: 'move',
      label: text.goalMove,
      value: minutes,
      max: moveGoal,
      color: 'var(--green)',
      count: minutes,
      unit: ` / ${moveGoal} min`,
      art: 'run',
      to: href('ausdauer'),
    },
  ];
  if (p.foodEnabled) {
    goals.push({
      key: 'protein',
      label: text.goalProtein,
      value: protein,
      max: proteinGoal,
      color: 'var(--yellow)',
      count: protein,
      unit: ` / ${num(proteinGoal)} g`,
      art: 'food',
      to: href('essen'),
    });
    goals.push({
      key: 'water',
      label: text.goalWater,
      value: water,
      max: waterGoal,
      color: 'var(--steel)',
      count: water / 1000,
      digits: 1,
      unit: ` / ${num(waterGoal / 1000, 1)} l`,
      art: 'water',
      to: href('essen', { show: 'water' }),
    });
  }
  return (
    <Section title={text.goals}>
      <div class="panel hm-goals-panel">
        <GoalRing key={d.today} goals={goals} day={d.today} />
        <GoalNotes food={p.foodEnabled} pushPlan={pushDay} />
      </div>
    </Section>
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
        variant="good"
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

/** Two shortcuts near the top: down to the quests, and straight into this week's challenge. */
function Jumps() {
  const d = derived.value;
  const c = d.challenge;
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return (
    <div class="hm-jumps">
      <button type="button" class="hm-jump" onClick={() => go('quests')}>
        <Art name="target" size={28} />
        <span>{text.quests}</span>
        <b class="num">
          {d.quests.filter((q) => q.done).length}/{d.quests.length}
        </b>
      </button>
      <a class="hm-jump" href={CHALLENGE_TO[c.id]()} onClick={prime}>
        <Art name="trophy" size={28} />
        <span>{text.jumpWeek}</span>
        <b class="num">{Math.min(100, Math.round((c.progress / c.target) * 100))} %</b>
      </a>
    </div>
  );
}

/** The two things a push-up fan does most, as big keys that sink when pressed. */
function Actions() {
  const press = (event: MouseEvent) => {
    unlockAudio();
    haptics.tap();
    burstAt(event.clientX, event.clientY);
  };
  return (
    <div class="hm-actions">
      <a class="hm-action count" href={href('zaehler')} onClick={press}>
        <Art name="camera" size={58} />
        <span>{text.countSet}</span>
      </a>
      <a class="hm-action record" href={href('zaehler', { record: 1 })} onClick={press}>
        <Art name="trophy" size={58} />
        <span>{text.recordTry}</span>
      </a>
    </div>
  );
}

/** Picture, colour group and the place where each quest gets done. */
const QUEST_LOOK: Record<QuestId, { art: string; care?: boolean; to: () => string }> = {
  pushTotal: { art: 'dumbbell', to: countHref },
  pushLight: { art: 'bolt', to: countHref },
  plankTotal: { art: 'timer', to: () => href('ueben', { id: 'plank' }) },
  moveMinutes: { art: 'run', to: () => href('lauf', { kind: derived.value.todayPlan.type === 'run' ? 'run' : 'walk' }) },
  protein: { art: 'food', care: true, to: () => href('essen', { add: 1 }) },
  water: { art: 'water', care: true, to: () => href('essen', { show: 'water' }) },
  logMeals: { art: 'lunch', care: true, to: () => href('essen', { add: 1 }) },
  mobility: { art: 'moon', to: () => href('player', { w: 'mobility' }) },
  quality: { art: 'camera', to: countHref },
  weigh: { art: 'scale', care: true, to: () => href('essen', { body: 1 }) },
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

function QuestCard({ quest, day }: { quest: Quest; day: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  // 'wait': done but not yet looked at, so the seal is still to come.
  const [claim, setClaim] = useState<'wait' | 'play' | 'seen'>();
  const look = QUEST_LOOK[quest.id];
  const ratio = quest.target > 0 ? Math.min(1, quest.progress / quest.target) : 0;

  useEffect(() => {
    setClaim(undefined);
    if (!quest.done) return;
    const key = `quest-claimed-${day}-${quest.id}`;
    let observer: IntersectionObserver | undefined;
    let gone = false;
    void getMeta<boolean>(key).then((seen) => {
      if (gone) return;
      if (seen) return setClaim('seen');
      setClaim('wait');
      // The stamp lands when the card is really on screen.
      observer = new IntersectionObserver(
        ([entry]) => {
          if (!entry?.isIntersecting) return;
          observer?.disconnect();
          setClaim('play');
          void setMeta(key, true);
          const box = ref.current!.getBoundingClientRect();
          setTimeout(() => {
            burstAt(box.left + box.width / 2, box.top + box.height * 0.35, 18);
            sounds.success();
          }, 260);
        },
        { threshold: 0.9 },
      );
      observer.observe(ref.current!);
    });
    return () => {
      gone = true;
      observer?.disconnect();
    };
  }, [quest.done, quest.id, day]);

  const count = questCount(quest);
  return (
    <a ref={ref} class={`hm-quest${look.care ? ' care' : ''}${quest.done ? ' done' : ''}${claim ? ` ${claim}` : ''}`} href={look.to()} onClick={prime}>
      <span class="hm-medal">
        <svg viewBox="0 0 72 72" aria-hidden="true">
          <circle cx="36" cy="36" r="32" class="hm-medal-track" />
          <circle cx="36" cy="36" r="32" class="hm-medal-fill" pathLength="100" stroke-dashoffset={100 * (1 - ratio)} visibility={ratio > 0 ? undefined : 'hidden'} transform="rotate(-90 36 36)" />
        </svg>
        <Art name={look.art} size={48} />
        {quest.done && (
          <i class="hm-seal" aria-hidden="true">
            <Icon name="check" size={20} />
          </i>
        )}
      </span>
      <span class="hm-quest-text">{questText[quest.id](quest.target)}</span>
      {count && !quest.done && <span class="hm-quest-count num">{count}</span>}
      {quest.done && <span class="hm-quest-count ok">{text.questDone}</span>}
      <span class="hm-quest-xp num">{text.xpGain(GAME.xp.quest)}</span>
    </a>
  );
}

function Quests() {
  const d = derived.value;
  const done = d.quests.filter((q) => q.done).length;
  const all = done === d.quests.length;
  return (
    <section class="section hm-quests-section" id="quests">
      <div class="section-head">
        <h3>{text.quests}</h3>
        <span class="hm-pips" aria-label={`${done}/${d.quests.length}`}>
          {d.quests.map((q, i) => (
            <i key={q.id} class={i < done ? 'on' : ''} />
          ))}
        </span>
      </div>
      <div class="hm-quests">
        {d.quests.map((q) => (
          <QuestCard key={`${d.today}-${q.id}`} quest={q} day={d.today} />
        ))}
      </div>
      {all && <p class="hm-quests-all">{text.questsAll(GAME.xp.quest * d.quests.length)}</p>}
    </section>
  );
}

function Challenge() {
  const d = derived.value;
  const c = d.challenge;
  const name = challengeText[c.id](c.target);
  const ratio = c.target > 0 ? Math.min(1, c.progress / c.target) : 0;
  // Training days come in whole steps; the other goals get quarters.
  const steps = c.id === 'weekDays' ? c.target : 4;
  const art = `url(${import.meta.env.BASE_URL}art/scene/week.webp)`;
  return (
    <a id="wochenziel" class={`hm-week-goal${c.done ? ' done' : ''}`} style={{ '--art': art }} href={CHALLENGE_TO[c.id]()} onClick={prime}>
      <div class="hm-banner-top">
        <p class="hm-banner-name">{text.challenge}</p>
        <span class="hm-xp-tag num">{text.xpGain(GAME.xp.weeklyChallenge)}</span>
      </div>
      <p class="hm-week-title">{name}</p>
      <div class="hm-bar-row">
        <div class="hm-bar" style={{ '--steps': steps }} role="progressbar" aria-label={name} aria-valuemin={0} aria-valuemax={Math.round(c.target)} aria-valuenow={Math.round(Math.min(c.progress, c.target))}>
          <i style={{ width: `${ratio * 100}%` }} />
        </div>
        <Art name="trophy" size={40} class="hm-bar-prize" />
      </div>
      <p class="hm-week-foot num">
        <b>{c.id === 'weekPlank' ? `${num(c.progress / 60, 1)} / ${num(c.target / 60)} min` : `${num(c.progress, c.id === 'weekKm' ? 1 : 0)} / ${num(c.target)}`}</b>
        <span>{c.done ? text.questDone : text.daysLeft(7 - weekday(d.today))}</span>
      </p>
      <span class="hm-week-go">
        <Icon name="play" size={18} filled />
        {text.keepGoing}
      </span>
    </a>
  );
}

/** Camps of the level map, from the valley to the summit: one for the start and one per milestone. */
const CAMPS: [number, number][] = [
  [20, 184],
  [92, 170],
  [166, 184],
  [244, 172],
  [310, 134],
  [236, 110],
  [160, 124],
  [82, 110],
  [34, 62],
  [134, 40],
  [268, 42],
];
const STOPS: readonly number[] = [0, ...GAME.milestones];

/** Smooth curve from camp i to the next (Catmull-Rom as a cubic). */
function leg(i: number): [number, number][] {
  const p = (k: number) => CAMPS[Math.max(0, Math.min(CAMPS.length - 1, k))]!;
  const [a, b, c, e] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
  return [b, [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6], [c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6], c];
}
const legPath = (i: number) => {
  const [a, b, c, e] = leg(i);
  return `M${a} C${b} ${c} ${e}`;
};
const onLeg = (i: number, t: number): [number, number] => {
  const [a, b, c, e] = leg(i);
  const u = 1 - t;
  const mix = (k: 0 | 1) => u * u * u * a![k] + 3 * u * u * t * b![k] + 3 * u * t * t * c![k] + t * t * t * e![k];
  return [mix(0), mix(1)];
};

function Road() {
  const d = derived.value;
  const record = d.stats.record;
  const camp = STOPS.reduce((best, stop, i) => (record >= stop ? i : best), 0);
  const part = camp < STOPS.length - 1 ? (record - STOPS[camp]!) / (STOPS[camp + 1]! - STOPS[camp]!) : 0;
  const [x, y] = part > 0 ? onLeg(camp, part) : CAMPS[camp]!;
  const art = `url(${import.meta.env.BASE_URL}art/scene/road100.webp)`;
  // The way is drawn when it comes into view, and only when there is a record not shown yet.
  const [ref, seen] = useSeen<HTMLAnchorElement>(0.35);
  const [known] = useState(() => lastShown.get('road'));
  const play = known !== record;
  return (
    <Section title={text.road}>
      <a ref={ref} class={`hm-road${play ? (seen ? ' play' : ' wait') : ''}`} href={href('fortschritt')}>
        <div class="hm-road-art" style={{ '--art': art }}>
          <b class="hm-road-record">
            <CountUp value={seen || !play ? record : (known ?? 0)} duration={900} remember="road" />
          </b>
          <span>{record > 0 ? text.record : text.noRecord}</span>
          <strong>{record >= 100 ? text.goalReached : d.nextMilestone ? text.nextMilestone(d.nextMilestone, d.nextMilestone - record) : ''}</strong>
        </div>
        <svg class="hm-map" viewBox="0 0 340 208" role="img" aria-label={`${text.climb}: ${record} / 100`}>
          <path class="hm-hill far" d="M0 208 V150 L56 96 L92 128 L168 58 L214 104 L282 18 L340 82 V208 Z" />
          <path class="hm-hill near" d="M0 208 V190 L70 142 L130 188 L214 134 L276 176 L340 140 V208 Z" />
          {CAMPS.slice(1).map((_, i) => (
            <g key={i}>
              <path class="hm-trail" d={legPath(i)} />
              {(i < camp || (i === camp && part > 0)) && <path class="hm-walked" d={legPath(i)} pathLength="100" stroke-dasharray={`${i < camp ? 100 : part * 100} 100`} style={{ animationDelay: `${i * 70}ms` }} />}
            </g>
          ))}
          {CAMPS.map(([cx, cy], i) => {
            const stop = STOPS[i]!;
            const reached = record >= stop;
            const top = stop === 100;
            if (!i) return <circle key={stop} class="hm-start" cx={cx} cy={cy} r="5" />;
            return (
              <g key={stop} class={`hm-camp${reached ? ' reached' : ''}${i === camp + 1 ? ' next' : ''}${top ? ' top' : ''}`}>
                {i === camp + 1 && <circle class="hm-camp-pulse" cx={cx} cy={cy} r={top ? 19 : 14} />}
                <circle class="hm-camp-dot" cx={cx} cy={cy} r={top ? 19 : 14} />
                <text x={cx} y={cy + 4.5} text-anchor="middle">
                  {stop}
                </text>
                {top && <image href={`${import.meta.env.BASE_URL}art/ic/trophy.webp`} x={cx + 18} y={cy - 28} width="40" height="40" />}
              </g>
            );
          })}
          <g class="hm-you" style={{ transform: `translate(${x}px, ${y - (camp > 0 && part === 0 ? 14 : 4)}px)` }}>
            <g class="hm-you-hop">
              <path d="M0 0 C-3 -7 -13 -11 -13 -21 A13 13 0 1 1 13 -21 C13 -11 3 -7 0 0 Z" />
              <text y="-17" text-anchor="middle">
                {text.you}
              </text>
            </g>
          </g>
        </svg>
      </a>
    </Section>
  );
}

/** What each kind of day looks like in the week strip. */
const DAY_ART: Record<DayPlanType, string> = { push: 'dumbbell', core: 'shield', body: 'bolt', hiit: 'flame', run: 'run', mobility: 'sparkles', rest: 'moon' };

function Week() {
  const d = derived.value;
  return (
    <Section
      title={text.week}
      action={
        <a class="small tap-link" href={href('plan')}>
          {text.weekPlanLink}
        </a>
      }
    >
      <a class="hm-week" href={href('plan')}>
        {d.week.map((day) => {
          const trained = d.stats.activeDays.has(day.day);
          const past = day.day < d.today;
          const planned = day.type !== 'rest' && day.type !== 'mobility';
          const status = trained ? 'done' : day.day === d.today ? 'today' : past && planned ? 'missed' : planned ? 'planned' : 'rest';
          return (
            <div key={day.day} class={`hm-day ${status}${day.day === d.today ? ' current' : ''}`}>
              <span class="hm-day-name">{WEEKDAYS_SHORT[weekday(day.day)]}</span>
              <span class="hm-day-mark">
                <Art name={DAY_ART[day.type]} size={28} />
                {trained && (
                  <i>
                    <Icon name="check" size={11} />
                  </i>
                )}
              </span>
              <span class="hm-day-type">{dayType[day.type].short}</span>
            </div>
          );
        })}
      </a>
    </Section>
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
      <div class="panel row between tone-accent">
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
    <main class="page home enter">
      <Header />
      <CameraPermit />
      <LevelBar />
      <FunkenBar />
      {FEATURES.chestLine && <ChestLine />}
      <Banners />
      <Report />
      <ReportBanners />
      <TodayHero />
      <Jumps />
      <ArenaEntry />
      {FEATURES.alarm && <AlarmCard />}
      <Actions />
      {FEATURES.microSets && <MicroSets />}
      <MuscleCard />
      <Goals />
      <Quests />
      <Challenge />
      <Week />
      <Road />
    </main>
  );
}
