/**
 * Talks to the arena on the server (server/arena.js): profile and nickname, the search for an opponent, the live
 * duel room, world ranking, weekly league. No signals and no browser-only objects in here: everything it needs is
 * passed in, so `npm run simulate:arena-server` runs this very code against a local server.
 *
 * Nothing in here throws. Every call answers with `ok: false` and a reason when the arena cannot be reached.
 */
import { BOT_NAMES } from '../domain/arena/bots';
import { nicknameIssue, tidyNickname } from '../domain/arena/fairness';
import type { TierKey } from '../domain/arena/ranks';
import type { MatchFormat, MatchResult } from '../domain/arena/types';

export type ArenaFailure =
  /** Not logged in to an account (or the account is not on the server). */
  | 'no-account'
  /** The account has no nickname yet. */
  | 'no-nickname'
  /** No connection, or the server did not answer in time. */
  | 'offline'
  /** Too many requests, or the daily limit for reported bot duels is used up. */
  | 'rate'
  /** The server understood the request and said no; `detail` says why. */
  | 'rejected'
  | 'server';

export type ArenaAnswer<T> = ({ ok: true } & T) | { ok: false; reason: ArenaFailure; detail?: string };

export interface ArenaServerProfile {
  /** Public player id. Not the account address. */
  playerId: string;
  /** null until one is chosen. */
  nickname: string | null;
  elo: number;
  rank: TierKey;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  /** Takes part in the weekly league. */
  league: boolean;
  /** Timestamp from which the nickname may be changed again, 0 when it may be changed now. */
  nicknameChangeAt: number;
  /** ISO week on the server, e.g. `2026-W50`. */
  week: string;
  weekPushups: number;
}

export type NicknameProblem = 'length' | 'chars' | 'blocked' | 'taken' | 'cooldown';

export interface WorldEntry {
  place: number;
  id: string;
  nickname: string;
  elo: number;
  rank: TierKey;
  games: number;
  me: boolean;
}
export interface WorldRanking {
  /** Everybody with a nickname and at least one rated duel. */
  total: number;
  /** The best 100. */
  entries: WorldEntry[];
  /** Own place, also outside the best 100. null before the first rated duel. */
  me: { place: number; elo: number; rank: TierKey } | null;
}

export interface LeagueEntry {
  place: number;
  id: string;
  nickname: string;
  pushups: number;
  me: boolean;
}
export interface LeagueBoard {
  week: string;
  /** The league is the rank at the first push-up of that week. */
  league: TierKey;
  participating: boolean;
  total: number;
  entries: LeagueEntry[];
  me: { place: number; pushups: number } | null;
}

export interface BotMatchReport {
  /** Any unique id of this duel (the id of the stored match). Sending it twice counts once. */
  matchId: string;
  format: MatchFormat;
  botElo: number;
  outcome: 'win' | 'draw' | 'loss';
  /** Time of every own repetition, milliseconds since the start signal. */
  repTimes: number[];
  /** Times of the repetitions that earned a Bravo extra (each one is also in `repTimes`). */
  bravoTimes: number[];
  botScore: number;
  durationMs: number;
}
export interface RatingChange {
  eloBefore: number;
  eloAfter: number;
  delta: number;
  rank: TierKey;
  rankBefore: TierKey;
}

export interface FoundOpponent {
  nickname: string;
  elo: number;
  rank: TierKey;
}
export type SearchEvent =
  | { type: 'searching'; timeoutMs: number }
  | { type: 'found'; room: string; format: MatchFormat; opponent: FoundOpponent }
  /** Nobody fitting is looking right now: take a bot. */
  | { type: 'nobody' }
  | { type: 'unavailable'; reason: ArenaFailure };
export interface MatchSearch {
  cancel: () => void;
}

export interface RoomSide {
  reps: number;
  bravo: number;
  score: number;
}
export type RoomEvent =
  | {
      type: 'joined';
      format: MatchFormat;
      phase: 'waiting' | 'run' | 'closing' | 'done' | 'cancelled';
      /** Start signal on this phone's clock (Date.now() scale), undefined before both are ready. */
      startAt?: number;
      limitMs: number;
      target?: number;
      idleMs?: number;
      me: RoomSide & { ready: boolean; out: boolean };
      opponent: RoomSide & FoundOpponent & { ready: boolean; away: boolean; out: boolean };
    }
  | { type: 'opponent-ready' }
  /** Both are ready. `startAt` is on this phone's clock; `inMs` is how long until then. */
  | { type: 'countdown'; startAt: number; inMs: number }
  /** New count of the opponent. `cheer` when it came with a Bravo, `out` when the opponent is eliminated (marathon). */
  | ({ type: 'opponent'; cheer: boolean; out?: boolean } & RoomSide)
  /** What the server has counted for me so far, sent when it differs from what was sent. `warn` after an implausible
   * count, `out` when the server has eliminated me (marathon). */
  | ({ type: 'count'; warn?: 'early' | 'jump'; out?: boolean } & RoomSide)
  /** Answer to bravo(): granted or not. */
  | ({ type: 'bravo'; ok: boolean } & RoomSide)
  | { type: 'opponent-away'; graceMs: number }
  | { type: 'opponent-back' }
  | { type: 'connection'; state: 'connected' | 'reconnecting' | 'lost' }
  | {
      type: 'end';
      room: string;
      /** From my view, in the shape the app stores. */
      result: MatchResult;
      /** False when the server could not store the result: the duel changes no rating. */
      rated: boolean;
      rating: RatingChange;
      opponent: { id: string; nickname: string } & RatingChange;
      /** Only when somebody gave up, left or was thrown out. */
      forfeit?: { how: 'giveup' | 'left' | 'cheat'; byMe: boolean };
    }
  /** The duel never started (somebody was not ready or left during the countdown). No rating change. */
  | { type: 'cancelled'; reason: string };

export interface RoomHandle {
  /** I am in position. The countdown starts when both said so. */
  ready: () => void;
  /** My total of real repetitions so far. Call after every counted repetition. */
  sendCount: (reps: number) => void;
  /** Asks for the Bravo extra after a very clean repetition; the answer comes as a `bravo` event. */
  bravo: () => void;
  /** Marathon: my pause was too long, I am out. */
  out: () => void;
  giveUp: () => void;
  /** Closes the connection without giving up (after the end, or when the screen is left). */
  leave: () => void;
  /** Server time on this phone, for clocks that both players see alike. */
  serverNow: () => number;
}

export interface ArenaDeps {
  /** Address of the sync server, empty when none is set. */
  url: () => string;
  /** The account address, undefined when not logged in. Only ever sent to the server in a header. */
  account: () => string | undefined;
  fetchImpl?: typeof fetch;
  socketImpl?: typeof WebSocket;
}

const PROTOCOL = 'stahl-arena';
const HTTP_TIMEOUT_MS = 8000;
/** The server gives the opponent 15 s to come back. */
const RECONNECT_MS = 13_000;

/** Quick check on the phone with the app's own rule; the server checks again and knows which names are taken. */
export function nicknameProblem(name: string): NicknameProblem | undefined {
  const lower = tidyNickname(name).toLowerCase();
  if (BOT_NAMES.some((bot) => bot.toLowerCase() === lower)) return 'taken';
  const issue = nicknameIssue(name);
  if (!issue) return /^\d+$/.test(tidyNickname(name)) ? 'chars' : undefined;
  return issue === 'short' || issue === 'long' ? 'length' : issue === 'chars' ? 'chars' : 'blocked';
}

type Json = Record<string, unknown>;

export function createArenaClient(deps: ArenaDeps) {
  const base = () => deps.url().trim().replace(/\/+$/, '');

  async function call<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: Json, retried = false): Promise<ArenaAnswer<T>> {
    const account = deps.account();
    if (!base() || !account) return { ok: false, reason: 'no-account' };
    const request = deps.fetchImpl ?? fetch;
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), HTTP_TIMEOUT_MS);
    try {
      const response = await request(`${base()}/arena/v1/${path}`, {
        method,
        headers: { Authorization: `Bearer ${account}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: abort.signal,
        cache: 'no-store',
      });
      const data = ((await response.json().catch(() => ({}))) ?? {}) as Json;
      const error = typeof data.error === 'string' ? data.error : '';
      if (response.ok) return { ok: true, ...(data as T) };
      // The server does not know this account as a player yet: introduce it once, then ask again.
      if (response.status === 401 && error === 'no player' && !retried) {
        const known = await call<ArenaServerProfile>('POST', 'me', undefined, true);
        return known.ok ? call<T>(method, path, body, true) : known;
      }
      if (response.status === 401 || error === 'no account') return { ok: false, reason: 'no-account' };
      if (error === 'no nickname') return { ok: false, reason: 'no-nickname' };
      if (response.status === 429) return { ok: false, reason: 'rate', detail: error };
      if (response.status === 422) return { ok: false, reason: 'rejected', detail: typeof data.detail === 'string' ? data.detail : error };
      return { ok: false, reason: 'server', detail: `${response.status} ${error}`.trim() };
    } catch {
      return { ok: false, reason: 'offline' };
    } finally {
      clearTimeout(timer);
    }
  }

  /** Opens a socket with a fresh ticket. The ticket travels in the subprotocol field, never in the address. */
  async function connect(path: string): Promise<ArenaAnswer<{ socket: WebSocket }>> {
    const ticket = await call<{ ticket: string }>('POST', 'ticket', {});
    if (!ticket.ok) return ticket;
    const Socket = deps.socketImpl ?? (typeof WebSocket === 'undefined' ? undefined : WebSocket);
    if (!Socket) return { ok: false, reason: 'offline' };
    try {
      return { ok: true, socket: new Socket(`${base().replace(/^http/, 'ws')}/arena/v1/${path}`, [PROTOCOL, ticket.ticket]) };
    } catch {
      return { ok: false, reason: 'offline' };
    }
  }

  const read = (event: MessageEvent): Json | undefined => {
    try {
      const value: unknown = JSON.parse(String(event.data));
      return value && typeof value === 'object' ? (value as Json) : undefined;
    } catch {
      return undefined;
    }
  };

  /**
   * Looks for a human opponent. The server pairs by its own Elo of the player; `elo` (the number the app shows)
   * is not sent. Events: searching, then found or nobody. Never more than one `found`/`nobody`/`unavailable`.
   */
  function findMatch(format: MatchFormat, _elo: number, onEvent: (event: SearchEvent) => void): MatchSearch {
    let socket: WebSocket | undefined;
    let settled = false;
    let guard: ReturnType<typeof setTimeout> | undefined;
    const settle = (event: SearchEvent | undefined) => {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      try {
        socket?.close(1000);
      } catch {
        // Not open yet or already closed.
      }
      if (event) onEvent(event);
    };

    void (async () => {
      const opened = await connect(`lobby/${format}`);
      if (settled) return opened.ok ? opened.socket.close() : undefined;
      if (!opened.ok) return settle({ type: 'unavailable', reason: opened.reason });
      socket = opened.socket;
      // The server answers after 10 s at the latest; this only covers a connection that hangs.
      guard = setTimeout(() => settle({ type: 'nobody' }), 15_000);
      socket.onmessage = (event) => {
        const message = read(event);
        if (message?.t === 'searching') onEvent({ type: 'searching', timeoutMs: Number(message.timeoutMs) || 10_000 });
        else if (message?.t === 'found') settle({ type: 'found', room: String(message.room), format: message.format as MatchFormat, opponent: message.opponent as FoundOpponent });
        else if (message?.t === 'nobody') settle({ type: 'nobody' });
      };
      socket.onclose = () => settle({ type: 'unavailable', reason: 'offline' });
      socket.onerror = () => settle({ type: 'unavailable', reason: 'offline' });
    })();

    return { cancel: () => settle(undefined) };
  }

  /** Enters the room of a found duel. Reconnects on its own for a few seconds when the connection drops. */
  function joinRoom(room: string, onEvent: (event: RoomEvent) => void): RoomHandle {
    let socket: WebSocket | undefined;
    let over = false;
    let left = false;
    /** Server clock minus this phone's clock. */
    let offset = 0;
    let bestTrip = Infinity;
    let mine = 0;
    let counted = 0;
    let wantsReady = false;
    let lostSince = 0;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (run: () => void, ms: number) => {
      const timer = setTimeout(() => {
        timers.delete(timer);
        run();
      }, ms);
      timers.add(timer);
    };
    const local = (serverTime: number) => serverTime - offset;
    const side = (value: unknown): RoomSide => {
      const from = (value ?? {}) as Json;
      const reps = Number(from.reps) || 0;
      const bravo = Number(from.bravo) || 0;
      return { reps, bravo, score: reps + bravo };
    };
    const push = (message: Json) => {
      if (socket?.readyState !== 1) return false;
      try {
        socket.send(JSON.stringify(message));
        return true;
      } catch {
        return false;
      }
    };
    // While the server is behind (network stall, burst limit), the total is sent again until it has caught up.
    const resend = setInterval(() => {
      // Optimistic like sendCount: the server answers with an `ack` when it is still behind.
      if (!over && mine > counted && push({ t: 'rep', n: mine })) counted = mine;
    }, 700);
    const stop = () => {
      over = true;
      clearInterval(resend);
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    };

    function handle(message: Json, receivedAt: number) {
      switch (message.t) {
        case 'pong': {
          const sent = Number(message.c);
          const trip = receivedAt - sent;
          // The quickest round trip gives the best estimate of the clock difference.
          if (trip >= 0 && trip < bestTrip) {
            bestTrip = trip;
            offset = Number(message.s) - (sent + trip / 2);
          }
          return;
        }
        case 'hello': {
          if (bestTrip === Infinity) offset = Number(message.now) - receivedAt;
          const me = (message.me ?? {}) as Json;
          const opponent = (message.opponent ?? {}) as Json;
          counted = Number(me.reps) || 0;
          const startAt = Number(message.startAt) || 0;
          onEvent({
            type: 'joined',
            format: message.format as MatchFormat,
            phase: message.phase as 'waiting',
            startAt: startAt ? local(startAt) : undefined,
            limitMs: Number(message.limitMs),
            target: typeof message.target === 'number' ? message.target : undefined,
            idleMs: typeof message.idleMs === 'number' ? message.idleMs : undefined,
            me: { ...side(me), ready: me.ready === true, out: me.out === true },
            opponent: {
              ...side(opponent),
              nickname: String(opponent.nickname ?? ''),
              elo: Number(opponent.elo) || 0,
              rank: opponent.rank as TierKey,
              ready: opponent.ready === true,
              away: opponent.away === true,
              out: opponent.out === true,
            },
          });
          // After a reconnect: say again what the server may have missed.
          if (wantsReady && me.ready !== true) push({ t: 'ready' });
          if (mine > counted) push({ t: 'rep', n: mine });
          return;
        }
        case 'opponent-ready':
          return onEvent({ type: 'opponent-ready' });
        case 'countdown': {
          const startAt = local(Number(message.startAt));
          return onEvent({ type: 'countdown', startAt, inMs: Math.max(0, startAt - Date.now()) });
        }
        case 'opponent':
          return onEvent({ type: 'opponent', cheer: message.cheer === true, ...(message.out === true ? { out: true } : {}), ...side(message) });
        case 'ack':
          counted = Number(message.reps) || 0;
          return onEvent({ type: 'count', warn: message.warn as 'early' | 'jump' | undefined, ...(message.out === true ? { out: true } : {}), ...side(message) });
        case 'bravo':
          return onEvent({ type: 'bravo', ok: message.ok === true, ...side(message) });
        case 'opponent-away':
          return onEvent({ type: 'opponent-away', graceMs: Number(message.graceMs) || 0 });
        case 'opponent-back':
          return onEvent({ type: 'opponent-back' });
        case 'cancelled':
          stop();
          return onEvent({ type: 'cancelled', reason: String(message.reason ?? '') });
        case 'end': {
          stop();
          const rating = (message.me ?? {}) as unknown as RatingChange;
          return onEvent({
            type: 'end',
            room: String(message.room),
            result: message.result as MatchResult,
            rated: message.rated === true,
            rating: { eloBefore: rating.eloBefore, eloAfter: rating.eloAfter, delta: rating.delta, rank: rating.rank, rankBefore: rating.rankBefore },
            opponent: message.opponent as { id: string; nickname: string } & RatingChange,
            forfeit: message.forfeit as { how: 'giveup'; byMe: boolean } | undefined,
          });
        }
      }
    }

    function dropped() {
      if (over || left) return;
      const now = Date.now();
      if (!lostSince) {
        lostSince = now;
        onEvent({ type: 'connection', state: 'reconnecting' });
      }
      if (now - lostSince > RECONNECT_MS) {
        stop();
        return onEvent({ type: 'connection', state: 'lost' });
      }
      later(() => void open(), 700);
    }

    async function open() {
      if (over || left) return;
      const opened = await connect(`room/${room}`);
      if (over || left) return opened.ok ? opened.socket.close() : undefined;
      // Not being let in (no account, no nickname) does not get better by trying again.
      if (!opened.ok && opened.reason !== 'offline' && opened.reason !== 'server' && opened.reason !== 'rate') {
        stop();
        return onEvent({ type: 'connection', state: 'lost' });
      }
      if (!opened.ok) return dropped();
      const current = opened.socket;
      socket = current;
      let alive = true;
      const gone = () => {
        if (!alive) return;
        alive = false;
        if (socket === current) dropped();
      };
      current.onopen = () => {
        if (lostSince) onEvent({ type: 'connection', state: 'connected' });
        lostSince = 0;
        for (const wait of [0, 250, 800, 2500]) later(() => current === socket && push({ t: 'ping', c: Date.now() }), wait);
      };
      current.onmessage = (event) => {
        const message = read(event);
        if (message) handle(message, Date.now());
      };
      current.onclose = (event) => {
        // Another device of the same account took the seat: taking it back would only throw that one out again.
        if (event?.code === 4001 && socket === current && !over && !left) {
          stop();
          return onEvent({ type: 'connection', state: 'lost' });
        }
        gone();
      };
      current.onerror = gone;
    }

    void open();

    return {
      ready: () => {
        wantsReady = true;
        push({ t: 'ready' });
      },
      sendCount: (reps) => {
        if (over || !Number.isInteger(reps) || reps <= mine) return;
        mine = reps;
        // The server stays silent when it counted exactly this; an `ack` corrects `counted` otherwise.
        if (push({ t: 'rep', n: reps })) counted = reps;
      },
      bravo: () => void push({ t: 'bravo' }),
      out: () => void push({ t: 'out' }),
      giveUp: () => void push({ t: 'giveup' }),
      leave: () => {
        left = true;
        stop();
        try {
          socket?.close(1000);
        } catch {
          // Already closed.
        }
      },
      serverNow: () => Date.now() + offset,
    };
  }

  return {
    /** Cheap "is the server there" without an account. */
    async reachable(): Promise<boolean> {
      if (!base()) return false;
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), HTTP_TIMEOUT_MS);
      try {
        return (await (deps.fetchImpl ?? fetch)(`${base()}/arena/v1/health`, { signal: abort.signal, cache: 'no-store' })).ok;
      } catch {
        return false;
      } finally {
        clearTimeout(timer);
      }
    },
    /** The own player on the server; the first call creates it (Elo 1000, no nickname). */
    profile: () => call<ArenaServerProfile>('POST', 'me'),
    /** Whether a nickname would be accepted. `detail` is a NicknameProblem. */
    async checkNickname(name: string): Promise<ArenaAnswer<{ nickname: string }>> {
      const problem = nicknameProblem(name);
      if (problem) return { ok: false, reason: 'rejected', detail: problem };
      return call<{ nickname: string }>('POST', 'nickname', { nickname: tidyNickname(name), check: true });
    },
    /** Sets the nickname (free the first time, then once a day). `detail` is a NicknameProblem. */
    async setNickname(name: string): Promise<ArenaAnswer<ArenaServerProfile>> {
      const problem = nicknameProblem(name);
      if (problem) return { ok: false, reason: 'rejected', detail: problem };
      return call<ArenaServerProfile>('POST', 'nickname', { nickname: tidyNickname(name) });
    },
    setLeague: (on: boolean) => call<ArenaServerProfile>('POST', 'settings', { league: on }),
    world: () => call<WorldRanking>('GET', 'world'),
    league: (week: 'current' | 'previous' = 'current') => call<LeagueBoard>('GET', `league?week=${week}`),
    /** A finished duel against a bot. The server checks it and moves its own Elo; `detail` says why it refused. */
    reportBotMatch: (report: BotMatchReport) => call<ArenaServerProfile & RatingChange & { duplicate?: boolean }>('POST', 'bot-match', { ...report }),
    /** Push-ups from normal training for the weekly league (the server stops at 600 a day). */
    async reportPushups(count: number) {
      type Counted = { counted: number; reason?: 'off' | 'day limit'; week: string; weekPushups: number };
      // The server takes at most 300 in one report.
      let rest = count;
      let counted = 0;
      for (;;) {
        const part = Math.min(rest, 300);
        const answer = await call<Counted>('POST', 'pushups', { count: part });
        if (!answer.ok) return answer;
        counted += answer.counted;
        rest -= part;
        if (rest <= 0 || !answer.counted) return { ...answer, counted };
      }
    },
    /** Removes the own player from ranking and league. */
    remove: () => call<{ deleted: boolean }>('DELETE', 'me'),
    findMatch,
    joinRoom,
  };
}

export type ArenaClient = ReturnType<typeof createArenaClient>;
