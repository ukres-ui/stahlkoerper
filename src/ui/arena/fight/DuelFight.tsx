/**
 * One duel from the opponent search to the result: search, versus screen, camera fight, record, rematch.
 * The rules sit in duel-session.ts and domain/arena; a real duel is judged by the server.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { href, navigate, setLeaveGuard } from '../../../app/router';
import { arenaProfile, arenaStanding, findBotOpponent, recordMatch, type RecordedMatch } from '../../../data/arena';
import { account } from '../../../data/account';
import { addSet } from '../../../data/repo';
import { profile } from '../../../data/store';
import { botSeed, generateBotRun } from '../../../domain/arena/bot-model';
import { botById } from '../../../domain/arena/bots';
import { splitBursts } from '../../../domain/arena/bursts';
import { duelResult } from '../../../domain/arena/formats';
import { stepAt, stepForElo } from '../../../domain/arena/ranks';
import type { MatchOpponent, MatchResult } from '../../../domain/arena/types';
import { toDayKey } from '../../../domain/dates';
import type { Rep } from '../../../domain/rep-counter';
import { arenaFight as text } from '../../../i18n/arena-fight.de';
import { arenaStory } from '../../../i18n/arena-story.de';
import { findMatch, joinRoom, reportBotMatch, type MatchSearch, type RoomEvent, type RoomHandle } from '../../../services/arena-net';
import { sounds } from '../../../services/audio';
import { haptics } from '../../../services/haptics';
import { loadPoseDetector } from '../../../services/pose';
import { speak } from '../../../services/speech';
import { Button, IconButton } from '../../components/base';
import { confirmDialog } from '../../components/overlay';
import { CameraCounter } from '../../counter/CameraCounter';
import type { FightRequest } from '../contract';
import { Crest } from './art';
import { duelReducer, mean, newDuelSession, type DuelAction, type DuelFx, type DuelSession } from './duel-session';
import { DuelHud, type HudPhase } from './DuelHud';
import { DuelResult, type DuelRating } from './DuelResult';
import { botFighter, type Fighter } from './fighter';
import { VsIntro } from './VsIntro';

type Phase = 'search' | 'versus' | 'fight' | 'result' | 'cancelled';
type EndEvent = Extract<RoomEvent, { type: 'end' }>;

interface Outcome {
  result: MatchResult;
  rating?: DuelRating;
  funken: number;
  titles: string[];
  notes: string[];
  cheer?: string;
}

/** The server cancels a real duel when one side is not ready within 25 s. */
const READY_WINDOW_MS = 25_000;
const SEARCH_CAP_MS = 11_000;

const pick = <T,>(values: readonly T[]) => values[Math.floor(Math.random() * values.length)]!;

export function DuelFight({ request, onAgain }: { request: Extract<FightRequest, { kind: 'duel' }>; onAgain: () => void }) {
  const { format } = request;
  const [me] = useState<Fighter>(() => {
    const standing = arenaStanding.peek();
    const name = arenaProfile.peek().nickname || profile.peek().name || text.you;
    return { kind: 'human', me: true, id: 'me', name, elo: standing.elo, step: standing.step };
  });
  const [phase, setPhase] = useState<Phase>(request.opponent === 'search' ? 'search' : 'versus');
  const [opp, setOpp] = useState<Fighter>();
  const [note, setNote] = useState<string>();
  const [session, setSession] = useState<DuelSession>();
  const [startAt, setStartAt] = useState<number>();
  const [now, setNow] = useState(() => performance.now());
  const [ready, setReady] = useState(false);
  const [readyBy, setReadyBy] = useState<number>();
  const [bravo, setBravo] = useState(0);
  const [oppBravo, setOppBravo] = useState(0);
  const [banner, setBanner] = useState<string>();
  const [stamp, setStamp] = useState<string>();
  const [outcome, setOutcome] = useState<Outcome>();
  const [cancelled, setCancelled] = useState('');

  const sessionRef = useRef<DuelSession>();
  const oppRef = useRef<Fighter>();
  oppRef.current = opp;
  const startRef = useRef<number>();
  startRef.current = startAt;
  const room = useRef<RoomHandle>();
  const search = useRef<MatchSearch>();
  const ended = useRef(false);
  const alive = useRef(true);
  /** Resolves a pending "give up" once the server has answered. */
  const endWaiter = useRef<() => void>();
  const skipSearch = useRef<() => void>();
  const searchStart = useRef(performance.now());

  const clockMs = () => (startRef.current === undefined ? -1 : performance.now() - startRef.current);

  const dispatch = (action: DuelAction) => {
    const current = sessionRef.current;
    if (!current || ended.current) return;
    const step = duelReducer(current, action);
    if (step.session === current) return;
    sessionRef.current = step.session;
    setSession(step.session);
    step.fx.forEach(react);
  };

  const react = (fx: DuelFx) => {
    if (fx === 'bravo') {
      setBravo((n) => n + 1);
      sounds.success();
      haptics.success();
      speak(text.hud.bravo, { priority: 'key' });
    } else if (fx === 'oppBravo') setOppBravo((n) => n + 1);
    else if (fx === 'askBravo') room.current?.bravo();
    else if (fx === 'leadLost') haptics.warning();
    else if (fx === 'meOut') {
      room.current?.out();
      sounds.rest();
      haptics.warning();
    } else if (fx === 'oppOut') {
      sounds.badge();
      speak(text.hud.oppOut(oppRef.current?.name ?? ''), { priority: 'key' });
    } else if (fx === 'end' && !sessionRef.current?.online) void finishBot();
  };

  const saveFailure = (result: MatchResult) => {
    if (!alive.current) return;
    setOutcome({ result, funken: 0, titles: [], notes: [text.result.saveFailed] });
    setPhase('result');
  };

  const present = (recorded: RecordedMatch, result: MatchResult, extra: string[]) => {
    const rated = recorded.record.ranked && !recorded.flagged;
    const notes = [...extra];
    if (recorded.flagged) notes.push(text.result.flagged);
    else if (!rated) notes.push(text.result.unrated);
    if (!recorded.flagged && result.me.reps > 0) notes.push(text.result.saved(result.me.reps));
    const lines = text.result.cheer;
    const close = Math.abs(result.me.score - result.opponent.score) <= 1;
    const against = oppRef.current;
    setOutcome({
      result,
      rating: rated ? { eloBefore: recorded.before.elo, eloAfter: recorded.after.elo, stepBefore: recorded.before.step, stepAfter: recorded.after.step } : undefined,
      funken: recorded.funken,
      titles: recorded.newTitles.map((id) => arenaStory.titles[id] ?? id),
      notes,
      cheer: against?.kind === 'bot' ? text.result.botSays(against.name, pick(close ? lines.close : result.outcome === 'win' ? lines.won : lines.lost)) : undefined,
    });
    setPhase('result');
  };

  /** Stamps the end over the camera, stores the duel and moves on once both are done. */
  const finish = (result: MatchResult, stampText: string, store: () => Promise<RecordedMatch>, notes: string[] = []) => {
    if (ended.current) return;
    ended.current = true;
    setLeaveGuard(undefined);
    setBanner(undefined);
    setStamp(stampText);
    if (result.outcome === 'loss') sounds.rest();
    else sounds.success();
    haptics.success();
    const pause = new Promise((resolve) => setTimeout(resolve, 1700));
    Promise.all([store(), pause]).then(
      ([recorded]) => alive.current && present(recorded, result, notes),
      () => saveFailure(result),
    );
    endWaiter.current?.();
  };

  const stampFor = (result: MatchResult) =>
    result.endReason === 'forfeit' ? text.stamp.forfeit : result.endReason === 'target' ? text.stamp.target : result.endReason === 'time' ? text.stamp.time : result.endReason === 'cap' ? text.stamp.cap : text.stamp.out;

  const finishBot = () => {
    const current = sessionRef.current;
    const against = oppRef.current;
    const result = current && duelResult(current.duel, 0);
    if (!current || !against || !result) return;
    const opponent: MatchOpponent = { kind: 'bot', id: against.id, name: against.name, elo: against.elo };
    const { repTimes, bravoTimes, qualities } = current;
    finish(result, stampFor(result), async () => {
      const recorded = await recordMatch({ result, opponent, repTimes, bravoTimes, quality: mean(qualities) });
      // Keeps the world ranking and the weekly league up to date; without an account it simply does nothing.
      if (account.value && !recorded.flagged) {
        void reportBotMatch({
          matchId: recorded.record.id,
          format,
          botElo: against.elo,
          outcome: result.outcome,
          repTimes,
          bravoTimes,
          botScore: result.opponent.score,
          durationMs: result.durationMs,
        });
      }
      return recorded;
    });
  };

  const finishOnline = (end: EndEvent) => {
    const current = sessionRef.current;
    if (!current) return;
    const { repTimes, bravoTimes, qualities } = current;
    const opponent: MatchOpponent = { kind: 'human', id: end.opponent.id, name: end.opponent.nickname, elo: end.opponent.eloBefore };
    const stored = oppRef.current && { ...oppRef.current, id: end.opponent.id, elo: end.opponent.eloBefore };
    if (stored) setOpp(stored);
    finish(end.result, stampFor(end.result), () =>
      recordMatch({
        result: end.result,
        opponent,
        id: end.room,
        ranked: end.rated,
        server: end.rated ? { delta: end.rating.delta, eloAfter: end.rating.eloAfter } : undefined,
        repTimes: [...repTimes],
        bravoTimes: [...bravoTimes],
        quality: mean(qualities),
      }),
    );
  };

  /** Connection gone: no result to store, but the push-ups were real. */
  const keepPushups = async () => {
    const current = sessionRef.current;
    if (!current?.repTimes.length || startRef.current === undefined) return;
    const startedAt = Date.now() - clockMs();
    const quality = mean(current.qualities);
    for (const b of splitBursts(current.repTimes)) {
      const at = Math.round(startedAt + b.endMs);
      await addSet({ day: toDayKey(at), at, exerciseId: 'pushup_std', reps: b.reps, validReps: b.reps, invalidReps: 0, source: 'camera', repTimes: b.repTimes, ...(quality !== undefined ? { quality: Math.round(quality) } : {}) });
    }
  };

  const cancel = (reason: string) => {
    if (ended.current) return;
    ended.current = true;
    setLeaveGuard(undefined);
    room.current?.leave();
    const c = text.cancelled;
    setCancelled(reason === 'lost' ? c.lost : reason === 'not ready' ? c.notReady : reason === 'left' ? c.left : reason === 'empty' ? c.empty : c.other);
    setPhase('cancelled');
    endWaiter.current?.();
  };

  const onRoom = (event: RoomEvent) => {
    if (!alive.current) return;
    if (event.type === 'countdown') setStartAt(performance.now() + event.inMs);
    else if (event.type === 'joined') {
      if (event.startAt !== undefined && event.phase === 'run') setStartAt(performance.now() + (event.startAt - Date.now()));
      setBanner(undefined);
      // After a reconnect: take over what happened in between.
      for (const who of ['me', 'opp'] as const) {
        const side = who === 'me' ? event.me : event.opponent;
        dispatch({ type: 'remote', who, atMs: Math.max(0, clockMs()), reps: side.reps, bravo: side.bravo, out: side.out });
      }
    } else if (event.type === 'opponent') dispatch({ type: 'remote', who: 'opp', atMs: Math.max(0, clockMs()), reps: event.reps, bravo: event.bravo, out: event.out });
    else if (event.type === 'count') dispatch({ type: 'remote', who: 'me', atMs: Math.max(0, clockMs()), reps: event.reps, bravo: event.bravo, out: event.out });
    else if (event.type === 'bravo') dispatch({ type: 'remote', who: 'me', atMs: Math.max(0, clockMs()), reps: event.reps, bravo: event.bravo });
    else if (event.type === 'opponent-away') setBanner(text.hud.away(oppRef.current?.name ?? ''));
    else if (event.type === 'opponent-back') setBanner(undefined);
    else if (event.type === 'connection') {
      if (event.state === 'reconnecting') setBanner(text.hud.reconnect);
      else if (event.state === 'connected') setBanner(undefined);
      else if (!ended.current) {
        void keepPushups();
        cancel('lost');
      }
    } else if (event.type === 'end') finishOnline(event);
    else if (event.type === 'cancelled') cancel(event.reason);
  };

  // The room and the clock call back long after they were set up: always reach the newest closures.
  const tick = (atMs: number) => dispatch({ type: 'tick', atMs });
  const handlers = useRef({ room: onRoom, tick });
  handlers.current = { room: onRoom, tick };

  // Finding the opponent. Runs once: a rematch remounts the whole component.
  useEffect(() => {
    alive.current = true;
    // The model is large: start loading now so the fight does not begin with a spinner.
    void loadPoseDetector().catch(() => undefined);
    const timers: ReturnType<typeof setTimeout>[] = [];
    /** A bot is chosen once: a tap on "Gleich gegen einen Bot" must not be followed by the delayed fallback. */
    let botChosen = false;

    const useBot = (why?: string) => {
      if (botChosen) return;
      botChosen = true;
      const bot = (request.botId ? botById(request.botId) : undefined) ?? findBotOpponent();
      sessionRef.current = newDuelSession(format, generateBotRun(bot, format, botSeed(bot.id, Date.now())));
      setSession(sessionRef.current);
      setOpp(botFighter(bot));
      setNote(why);
      setPhase('versus');
    };

    if (request.opponent === 'bot') useBot();
    else {
      const begun = performance.now();
      let done = false;
      const fallback = (why: string) => {
        if (done) return;
        done = true;
        search.current?.cancel();
        // A search that fails at once should still be readable, not a flash.
        timers.push(setTimeout(() => useBot(why), Math.max(0, 1600 - (performance.now() - begun))));
      };
      search.current = findMatch(format, me.elo, (event) => {
        if (done) return;
        if (event.type === 'found') {
          done = true;
          sessionRef.current = newDuelSession(format, undefined, true);
          setSession(sessionRef.current);
          setOpp({ kind: 'human', id: event.room, name: event.opponent.nickname, elo: event.opponent.elo });
          setReadyBy(performance.now() + READY_WINDOW_MS);
          room.current = joinRoom(event.room, (e) => handlers.current.room(e));
          setPhase('versus');
          haptics.success();
        } else if (event.type === 'nobody') fallback(text.why.nobody);
        else if (event.type === 'unavailable') {
          fallback(event.reason === 'no-account' ? text.why.account : event.reason === 'no-nickname' ? text.why.nickname : event.reason === 'offline' ? text.why.offline : text.why.other);
        }
      });
      timers.push(setTimeout(() => fallback(text.why.nobody), SEARCH_CAP_MS));
      skipSearch.current = () => {
        done = true;
        search.current?.cancel();
        useBot();
      };
    }

    return () => {
      alive.current = false;
      timers.forEach(clearTimeout);
      search.current?.cancel();
      room.current?.leave();
      setLeaveGuard(undefined);
    };
  }, []);

  // The clock of the fight.
  useEffect(() => {
    if (phase !== 'fight' && phase !== 'search') return;
    const timer = setInterval(() => {
      setNow(performance.now());
      const at = clockMs();
      if (at >= 0) handlers.current.tick(at);
    }, 100);
    return () => clearInterval(timer);
  }, [phase]);

  const giveUp = async () => {
    if (ended.current) return;
    const current = sessionRef.current;
    if (!current?.online) return dispatch({ type: 'forfeit', atMs: Math.max(0, clockMs()) });
    // Wait for the server to book the forfeit, so it is stored here too.
    const answered = new Promise<void>((resolve) => {
      endWaiter.current = resolve;
      setTimeout(resolve, 3000);
    });
    room.current?.giveUp();
    await answered;
    if (!ended.current) {
      void keepPushups();
      cancel('lost');
    }
  };

  const live = phase === 'fight' && startAt !== undefined && now >= startAt && !ended.current;
  const askQuit = () => confirmDialog({ title: text.quit.title, text: text.quit.text, confirm: text.quit.confirm, cancel: text.quit.cancel, danger: true });

  useEffect(() => {
    if (!live) return;
    setLeaveGuard(async () => {
      const ok = await askQuit();
      if (ok) await giveUp();
      return ok;
    });
    return () => setLeaveGuard(undefined);
  }, [live]);

  const toArena = () => navigate('arena', undefined, { replace: true });

  const exit = async () => {
    if (!live) return toArena();
    if ((await askQuit()) && !ended.current) await giveUp();
  };

  if (phase === 'search') {
    const left = Math.max(0, Math.ceil((SEARCH_CAP_MS - 1000 - (now - searchStart.current)) / 1000));
    return <Searching me={me} format={arenaStory.formats[format].name} seconds={left} onBot={() => skipSearch.current?.()} onCancel={toArena} />;
  }

  if (phase === 'versus' && opp) return <VsIntro me={me} opp={opp} format={format} note={note} onDone={() => setPhase('fight')} />;

  if (phase === 'cancelled') {
    return (
      <main class="fullscreen af-stage af-message">
        <h1>{text.cancelled.title}</h1>
        <p>{cancelled}</p>
        <Button variant="primary" icon="repeat" onClick={onAgain}>
          {text.cancelled.searchAgain}
        </Button>
        <Button variant="ghost" href={href('arena')}>
          {text.toArena}
        </Button>
      </main>
    );
  }

  if (phase === 'result' && outcome && opp) {
    return (
      <DuelResult
        result={outcome.result}
        me={me}
        opp={opp}
        rating={outcome.rating}
        funken={outcome.funken}
        titles={outcome.titles}
        notes={outcome.notes}
        cheer={outcome.cheer}
        onAgain={onAgain}
        onArena={toArena}
      />
    );
  }

  if (!session || !opp) return <main class="fullscreen af-stage" />;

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
        failureNote: text.camera.duelFailure,
        stalledText: text.camera.stalled,
        onReady: () => {
          setReady(true);
          if (sessionRef.current?.online) room.current?.ready();
          // A bot is always ready: three seconds, then go.
          else setStartAt((at) => at ?? performance.now() + 3200);
        },
        onRep: (rep: Rep) => {
          if (ended.current) return;
          dispatch({ type: 'rep', rep });
          const mine = sessionRef.current;
          if (mine?.online) room.current?.sendCount(mine.repTimes.length);
        },
        onExit: () => void exit(),
        overlay: (
          <DuelHud
            session={session}
            me={me}
            opp={opp}
            phase={hudPhase}
            atMs={atMs}
            ready={ready}
            readyLeft={readyBy !== undefined && startAt === undefined ? Math.max(0, Math.ceil((readyBy - now) / 1000)) : undefined}
            bravo={bravo}
            oppBravo={oppBravo}
            banner={banner ?? (session.online && hudPhase === 'run' && atMs >= session.duel.rules.timeLimitMs ? text.hud.waitResult : undefined)}
            stamp={stamp}
          />
        ),
      }}
    />
  );
}

function Searching({ me, format, seconds, onBot, onCancel }: { me: Fighter; format: string; seconds: number; onBot: () => void; onCancel: () => void }) {
  return (
    <main class="fullscreen af-stage af-search">
      <header class="page-head">
        <IconButton icon="close" label={text.search.cancel} onClick={onCancel} />
        <span class="grow" />
        <span class="af-search-format">{format}</span>
      </header>
      <div class="af-search-body">
        <div class="af-radar" aria-hidden="true">
          <i />
          <i />
          <i />
          <Crest step={stepAt(me.step ?? stepForElo(me.elo))} size={84} />
        </div>
        <h1>{text.search.title}</h1>
        <p>{text.search.sub}</p>
        <p class="af-search-left num" role="timer">
          {text.search.left(seconds)}
        </p>
      </div>
      <Button variant="ghost" block onClick={onBot}>
        {text.search.bot}
      </Button>
    </main>
  );
}
