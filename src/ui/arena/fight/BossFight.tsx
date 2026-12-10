/** One stage of the campaign: story, camera fight with health bar and phases, result. Rules: domain/arena/campaign. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { navigate, setLeaveGuard } from '../../../app/router';
import { arenaCampaign, arenaCampaignRows, ensureLeagueWeek, recordFight } from '../../../data/arena';
import { isCleanRep } from '../../../domain/arena/bravo';
import { stageById, type Stage } from '../../../domain/arena/bosses';
import { fightGiveUp, fightOver, fightRep, fightSummary, fightTick, startFight, nextStage, type FightEvent, type FightState } from '../../../domain/arena/campaign';
import type { Rep } from '../../../domain/rep-counter';
import { arenaFight as text } from '../../../i18n/arena-fight.de';
import { arenaStory } from '../../../i18n/arena-story.de';
import { reportWeekPushups } from '../../../services/arena-net';
import { sounds, unlockAudio } from '../../../services/audio';
import { haptics } from '../../../services/haptics';
import { loadPoseDetector } from '../../../services/pose';
import { speak } from '../../../services/speech';
import { Button } from '../../components/base';
import { confirmDialog } from '../../components/overlay';
import { CameraCounter } from '../../counter/CameraCounter';
import { BossResult } from './BossResult';
import { BossHud, BossIntro, enemyName, type BossHudProps } from './BossViews';
import type { HudPhase } from './DuelHud';
import { mean } from './duel-session';

type Phase = 'intro' | 'fight' | 'result';

interface Booking {
  funken: number;
  title?: string;
  note?: string;
}

const toArena = () => navigate('arena', undefined, { replace: true });

export function BossFight({ stageId, onAgain }: { stageId: string; onAgain: () => void }) {
  const stage = stageById(stageId);
  const progress = arenaCampaign.peek().find((p) => p.stage.id === stageId);
  if (!stage || !progress || progress.status === 'locked') {
    return (
      <main class="fullscreen af-stage af-message">
        <p>{stage ? text.boss.locked : text.broken}</p>
        <Button variant="primary" onClick={toArena}>
          {text.toArena}
        </Button>
      </main>
    );
  }
  return <Fight stage={stage} attempts={progress.attempts} onAgain={onAgain} />;
}

function Fight({ stage, attempts, onAgain }: { stage: Stage; attempts: number; onAgain: () => void }) {
  const [phase, setPhase] = useState<Phase>('intro');
  const [fight, setFight] = useState<FightState>(() => startFight(stage.encounter));
  const [startAt, setStartAt] = useState<number>();
  const [now, setNow] = useState(() => performance.now());
  const [ready, setReady] = useState(false);
  const [hit, setHit] = useState<BossHudProps['hit']>();
  const [heal, setHeal] = useState<BossHudProps['heal']>();
  const [strike, setStrike] = useState(0);
  const [phaseShown, setPhaseShown] = useState(0);
  const [stamp, setStamp] = useState<string>();
  const [booking, setBooking] = useState<Booking>();
  const [lostBy, setLostBy] = useState<'hearts' | 'time' | 'quit'>();

  const fightRef = useRef(fight);
  const startRef = useRef<number>();
  startRef.current = startAt;
  const repTimes = useRef<number[]>([]);
  const qualities = useRef<number[]>([]);
  const ended = useRef(false);
  const alive = useRef(true);
  const ids = useRef(0);

  const clockMs = () => (startRef.current === undefined ? -1 : performance.now() - startRef.current);

  const apply = (state: FightState, events: FightEvent[]) => {
    fightRef.current = state;
    setFight(state);
    for (const event of events) {
      if (event.type === 'hit') {
        setHit({ id: ++ids.current, damage: event.damage, clean: event.clean });
        setHeal(undefined);
      } else if (event.type === 'heal') {
        setHeal({ id: ++ids.current, amount: event.amount });
        setHit(undefined);
        sounds.invalid();
      } else if (event.type === 'strike') {
        setStrike((n) => n + 1);
        sounds.warning();
        haptics.record();
        speak(text.boss.struck, { priority: 'count' });
      } else if (event.type === 'phase') {
        setPhaseShown((n) => n + 1);
        sounds.badge();
        haptics.success();
        speak(arenaStory.phases[event.phase.key]?.name ?? '', { priority: 'key' });
      }
    }
    if (fightOver(state)) void finish(state, state.status === 'won' ? undefined : state.lostBy);
  };

  const finish = async (state: FightState, lost: 'hearts' | 'time' | 'quit' | undefined) => {
    if (ended.current) return;
    ended.current = true;
    setLeaveGuard(undefined);
    setLostBy(lost);
    setStamp(state.status === 'won' ? text.stamp.won : lost === 'time' ? text.stamp.time : lost === 'quit' ? text.stamp.forfeit : text.stamp.lost);
    const pause = new Promise((resolve) => setTimeout(resolve, 1900));
    let result: Booking;
    try {
      // Opens the league week first: recordFight cannot do that inside its own transaction (arenaMatches is not in it).
      await ensureLeagueWeek().catch(() => undefined);
      const recorded = await recordFight(stage.id, state, { repTimes: repTimes.current, quality: mean(qualities.current) });
      result = {
        funken: recorded?.funken ?? 0,
        title: recorded?.title ? (arenaStory.titles[recorded.title] ?? recorded.title) : undefined,
        note: state.reps > 0 ? text.result.saved(state.reps) : undefined,
      };
      // Counts for the weekly league (duels get there through their own report). Without an account it does nothing.
      if (state.reps > 0) void reportWeekPushups(state.reps).catch(() => undefined);
    } catch {
      result = { funken: 0, note: text.result.saveFailed };
    }
    await pause;
    if (!alive.current) return;
    setBooking(result);
    setPhase('result');
  };

  useEffect(() => {
    alive.current = true;
    void loadPoseDetector().catch(() => undefined);
    return () => {
      alive.current = false;
      setLeaveGuard(undefined);
    };
  }, []);

  // The fight clock: strikes, heals, breaks and the time limit happen even when nothing is counted.
  const tick = useRef(() => {});
  tick.current = () => {
    setNow(performance.now());
    const at = clockMs();
    if (at < 0 || ended.current) return;
    const step = fightTick(fightRef.current, at);
    apply(step.state, step.events);
  };
  useEffect(() => {
    if (phase !== 'fight') return;
    const timer = setInterval(() => tick.current(), 100);
    return () => clearInterval(timer);
  }, [phase]);

  const live = phase === 'fight' && startAt !== undefined && now >= startAt && !ended.current;
  const askQuit = () => confirmDialog({ title: text.quit.bossTitle, text: text.quit.bossText, confirm: text.quit.bossConfirm, cancel: text.quit.cancel, danger: true });
  const giveUp = () => {
    if (ended.current) return;
    const state = fightGiveUp(fightRef.current, Math.max(0, clockMs()));
    fightRef.current = state;
    setFight(state);
    void finish(state, 'quit');
  };

  useEffect(() => {
    if (!live) return;
    setLeaveGuard(async () => {
      const ok = await askQuit();
      if (ok) giveUp();
      return ok;
    });
    return () => setLeaveGuard(undefined);
  }, [live]);

  if (phase === 'intro') {
    return (
      <BossIntro
        stage={stage}
        attempts={attempts}
        onClose={toArena}
        onStart={() => {
          unlockAudio();
          setPhase('fight');
        }}
      />
    );
  }

  if (phase === 'result' && booking) {
    const state = fightRef.current;
    const frontier = state.status === 'won' ? nextStage(arenaCampaignRows.value) : undefined;
    // The same stage again means the win was not stored: then there is nothing further to go to.
    const next = frontier && frontier.id !== stage.id ? frontier : undefined;
    return (
      <BossResult
        stage={stage}
        summary={fightSummary(state)}
        lostBy={lostBy}
        hpLeft={state.hp}
        funken={booking.funken}
        title={booking.title}
        note={booking.note}
        onNext={next ? () => navigate('kampf', { kind: 'boss', stage: next.id }, { replace: true }) : undefined}
        finished={state.status === 'won' && !frontier}
        onAgain={onAgain}
        onArena={toArena}
      />
    );
  }

  const atMs = startAt === undefined ? -1 : now - startAt;
  const hudPhase: HudPhase = stamp ? 'over' : startAt === undefined ? 'setup' : atMs < 0 ? 'countdown' : 'run';

  return (
    <CameraCounter
      exerciseId="pushup_std"
      onDone={() => undefined}
      onCancel={toArena}
      onFallback={() => undefined}
      arena={{
        startAt,
        readyLabel: text.camera.ready,
        failureNote: text.camera.bossFailure,
        stalledText: text.camera.stalled,
        onReady: () => {
          setReady(true);
          const line = stage.bossId ? arenaStory.bosses[stage.bossId]?.taunt : enemyName(stage);
          if (line) speak(line, { priority: 'key' });
          setStartAt((at) => at ?? performance.now() + 3200);
        },
        onRep: (rep: Rep) => {
          if (ended.current) return;
          repTimes.current.push(rep.atMs);
          qualities.current.push(rep.quality);
          const step = fightRep(fightRef.current, rep.atMs, isCleanRep(rep));
          apply(step.state, step.events);
        },
        onExit: () => {
          if (!live) return toArena();
          void askQuit().then((ok) => ok && giveUp());
        },
        overlay: <BossHud stage={stage} fight={fight} phase={hudPhase} atMs={atMs} ready={ready} hit={hit} heal={heal} strike={strike} phaseShown={phaseShown} stamp={stamp} />,
      }}
    />
  );
}
