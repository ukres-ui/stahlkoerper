/**
 * The arena on the server: live duels between two real players, the world ranking and the weekly league.
 * Three Durable Objects (SQLite-backed, free plan), all sockets with the hibernation API:
 *
 *   Ranking  one object: players (public id, nickname, Elo), weekly push-ups, all Elo maths.
 *   Lobby    one object: people who look for an opponent, paired by Elo; the range grows while they wait.
 *   Room     one object per duel: ready, countdown, counts, bravo, end. It checks every count and asks Ranking for the Elo.
 *
 * Who is who: the app sends its account address (the same secret it uses for /v1/<id>) in the Authorization header.
 * The server turns it into a public player id with a keyed hash and never stores or returns the address.
 * Sockets cannot send headers from a browser, so they carry a short-lived ticket in the subprotocol field instead.
 */
/* global Headers, Request, Response, TextEncoder, URL, WebSocketPair, crypto */
import { DurableObject } from 'cloudflare:workers';
import {
  BRAVO_EVERY_MS, BRAVO_EVERY_REPS, BURST, FORMATS, MAX_JUMP, MIN_REP_GAP_MS, NICK_CHANGE_MS, START_ELO,
  checkSeries, cleanNick, dayKey, isFormat, maxRepsAt, nextElo, nickKey, rankOf, runAfter, weekKey,
} from './arena-rules.js';

const PROTOCOL = 'stahl-arena';
const TICKET_MS = 3 * 60_000;
const MAX_JSON = 16_384;
const SEARCH_MS = 10_000;
const READY_MS = 25_000;
const COUNTDOWN_MS = 5_000;
const AWAY_MS = 15_000;
/** Messages may be this late and still count (mobile networks). */
const GRACE_MS = 800;
const IDLE_GRACE_MS = 1_500;
const CLEANUP_MS = 5 * 60_000;
const BOT_FIGHTS_PER_DAY = 40;
const BOT_GAIN_PER_DAY = 120;
const BOT_ELO_AHEAD = 400;
const TRAINING_PER_DAY = 600;
const REQUESTS_PER_MINUTE = 90;

// ---------------------------------------------------------------------------------------------------------------
// HTTP entry (called from worker.js for every path below /arena/v1/)
// ---------------------------------------------------------------------------------------------------------------

const ranking = (env) => env.RANKING.get(env.RANKING.idFromName('global'));

let saltCache;
/** The secret for player ids and tickets: the ARENA_SALT secret when set, otherwise made once and kept in Ranking. */
async function salt(env) {
  if (env.ARENA_SALT) return env.ARENA_SALT;
  saltCache ??= await ranking(env).salt();
  return saltCache;
}

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text)));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

const playerId = async (env, account) => (await hmac(await salt(env), `player:${account}`)).slice(0, 24);

async function makeTicket(env, pid) {
  const body = `${pid}.${Date.now() + TICKET_MS}`;
  return `${body}.${(await hmac(await salt(env), `ticket:${body}`)).slice(0, 40)}`;
}

async function readTicket(env, request) {
  const offered = (request.headers.get('Sec-WebSocket-Protocol') || '').split(',').map((part) => part.trim());
  const ticket = offered.find((part) => /^[0-9a-f]{24}\.\d{13}\.[0-9a-f]{40}$/.test(part));
  if (!ticket || !offered.includes(PROTOCOL)) return undefined;
  const [pid, expires, signature] = ticket.split('.');
  if (Number(expires) < Date.now()) return undefined;
  const good = (await hmac(await salt(env), `ticket:${pid}.${expires}`)).slice(0, 40);
  // Same length, compared without an early exit.
  let diff = 0;
  for (let i = 0; i < good.length; i++) diff |= good.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0 ? pid : undefined;
}

async function readJson(request) {
  if (Number(request.headers.get('Content-Length') || 0) > MAX_JSON) return undefined;
  const text = await request.text();
  if (text.length > MAX_JSON) return undefined;
  try {
    const value = JSON.parse(text || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/** True when an account with this address exists in the sync store. Only read once per player. */
async function accountExists(env, account) {
  const { value } = await env.DATA.getWithMetadata(account, { type: 'stream' });
  if (value === null) return false;
  await value.cancel();
  return true;
}

export async function handleArena(request, env, path, reply) {
  const method = request.method;
  if (path === 'health' && method === 'GET') return reply({ ok: true, now: Date.now() });

  // Sockets: a ticket instead of the account address.
  const socket = path.match(/^(lobby\/(sprint|marathon|race)|room\/([0-9a-f-]{36}))$/);
  if (socket) {
    if (request.headers.get('Upgrade') !== 'websocket') return reply({ error: 'upgrade' }, 426);
    const pid = await readTicket(env, request);
    if (!pid) return reply({ error: 'ticket' }, 401);
    if ((await ranking(env).enter(pid)) === 'limited') return reply({ error: 'rate' }, 429);
    const who = await ranking(env).identity(pid);
    if (!who) return reply({ error: 'no player' }, 401);
    if (!who.nick) return reply({ error: 'no nickname' }, 403);
    const headers = new Headers(request.headers);
    headers.set('X-Arena-Identity', encodeURIComponent(JSON.stringify(who)));
    const stub = socket[2] ? env.LOBBY.get(env.LOBBY.idFromName('global')) : env.ROOM.get(env.ROOM.idFromName(socket[3]));
    return stub.fetch(new Request(request, { headers }));
  }

  const account = (request.headers.get('Authorization') || '').match(/^Bearer ([0-9a-f]{64})$/)?.[1];
  if (!account) return reply({ error: 'auth' }, 401);
  const pid = await playerId(env, account);
  const board = ranking(env);
  const state = await board.enter(pid);
  if (state === 'limited') return reply({ error: 'rate' }, 429);

  if (path === 'me' && method === 'POST') {
    if (state === 'unknown') {
      if (!(await accountExists(env, account))) return reply({ error: 'no account' }, 403);
      await board.create(pid);
    }
    return reply(await board.profile(pid));
  }
  if (path === 'me' && method === 'DELETE') {
    await board.remove(pid);
    return reply({ deleted: true });
  }
  if (state === 'unknown') return reply({ error: 'no player' }, 401);

  if (path === 'world' && method === 'GET') return reply(await board.world(pid));
  if (path === 'league' && method === 'GET') {
    const previous = new URL(request.url).searchParams.get('week') === 'previous';
    return reply(await board.league(pid, previous));
  }
  if (method !== 'POST') return reply({ error: 'not found' }, 404);
  const body = await readJson(request);
  if (!body) return reply({ error: 'bad body' }, 400);

  if (path === 'nickname') {
    const result = await board.setNick(pid, body.nickname, body.check === true);
    return reply(result, result.error ? 422 : 200);
  }
  if (path === 'settings') return reply(await board.setLeague(pid, body.league === true));
  if (path === 'ticket') {
    const who = await board.identity(pid);
    if (!who?.nick) return reply({ error: 'no nickname' }, 403);
    return reply({ ticket: await makeTicket(env, pid), now: Date.now(), expiresIn: TICKET_MS });
  }
  if (path === 'bot-match') {
    const result = await board.botMatch(pid, body);
    return reply(result, result.error ? (result.error === 'rate' || result.error === 'limit' ? 429 : 422) : 200);
  }
  if (path === 'pushups') {
    const result = await board.pushups(pid, body.count);
    return reply(result, result.error ? 422 : 200);
  }
  return reply({ error: 'not found' }, 404);
}

// ---------------------------------------------------------------------------------------------------------------
// Ranking
// ---------------------------------------------------------------------------------------------------------------

export class Ranking extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    /** Requests per player in the current minute; lost when the object sleeps, which only resets the count. */
    this.hits = new Map();
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS players (
        pid TEXT PRIMARY KEY, nick TEXT, nick_key TEXT, nick_at INTEGER NOT NULL DEFAULT 0,
        elo INTEGER NOT NULL, games INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0,
        losses INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0, league INTEGER NOT NULL DEFAULT 0,
        run INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL,
        bot_day TEXT NOT NULL DEFAULT '', bot_count INTEGER NOT NULL DEFAULT 0, bot_gain INTEGER NOT NULL DEFAULT 0, bot_last INTEGER NOT NULL DEFAULT 0,
        train_day TEXT NOT NULL DEFAULT '', train_count INTEGER NOT NULL DEFAULT 0
      );
      CREATE UNIQUE INDEX IF NOT EXISTS players_nick ON players (nick_key) WHERE nick_key IS NOT NULL;
      CREATE INDEX IF NOT EXISTS players_elo ON players (elo DESC);
      CREATE TABLE IF NOT EXISTS weekly (
        week TEXT NOT NULL, pid TEXT NOT NULL, league TEXT NOT NULL, pushups INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (week, pid)
      );
      CREATE INDEX IF NOT EXISTS weekly_board ON weekly (week, league, pushups DESC);
      CREATE TABLE IF NOT EXISTS bot_log (pid TEXT NOT NULL, match_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (pid, match_id));
    `);
    // The column came after the first upload: an existing table gets it once, a new one has it already.
    try {
      this.sql.exec('ALTER TABLE players ADD COLUMN run INTEGER NOT NULL DEFAULT 0');
    } catch {
      // Already there.
    }
  }

  row(pid) {
    return this.sql.exec('SELECT * FROM players WHERE pid = ?', pid).toArray()[0];
  }

  salt() {
    const found = this.sql.exec("SELECT value FROM meta WHERE key = 'salt'").toArray()[0];
    if (found) return found.value;
    const value = [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    this.sql.exec("INSERT INTO meta (key, value) VALUES ('salt', ?)", value);
    return value;
  }

  /** Counts the request and says whether this player is known. */
  enter(pid) {
    const minute = Math.floor(Date.now() / 60_000);
    const hit = this.hits.get(pid);
    if (hit && hit.minute === minute) {
      if (++hit.count > REQUESTS_PER_MINUTE) return 'limited';
    } else {
      if (this.hits.size > 5_000) this.hits.clear();
      this.hits.set(pid, { minute, count: 1 });
    }
    return this.row(pid) ? 'known' : 'unknown';
  }

  create(pid) {
    this.sql.exec('INSERT OR IGNORE INTO players (pid, elo, created_at) VALUES (?, ?, ?)', pid, START_ELO, Date.now());
  }

  /** What a lobby or room may know about a player. */
  identity(pid) {
    const player = this.row(pid);
    return player ? { pid, nick: player.nick, elo: player.elo, games: player.games } : null;
  }

  weekPushups(pid, week) {
    return this.sql.exec('SELECT pushups FROM weekly WHERE week = ? AND pid = ?', week, pid).toArray()[0]?.pushups ?? 0;
  }

  profile(pid) {
    const player = this.row(pid);
    if (!player) return { error: 'no player' };
    const now = Date.now();
    const week = weekKey(now);
    return {
      playerId: pid,
      nickname: player.nick,
      elo: player.elo,
      rank: rankOf(player.elo),
      games: player.games,
      wins: player.wins,
      losses: player.losses,
      draws: player.draws,
      league: player.league === 1,
      // 0 when the name may be changed now.
      nicknameChangeAt: player.nick && player.nick_at + NICK_CHANGE_MS > now ? player.nick_at + NICK_CHANGE_MS : 0,
      week,
      weekPushups: this.weekPushups(pid, week),
      now,
    };
  }

  setNick(pid, raw, checkOnly) {
    const player = this.row(pid);
    const cleaned = cleanNick(raw);
    if (cleaned.error) return { error: cleaned.error };
    const key = nickKey(cleaned.name);
    const owner = this.sql.exec('SELECT pid FROM players WHERE nick_key = ?', key).toArray()[0];
    if (owner && owner.pid !== pid) return { error: 'taken' };
    const now = Date.now();
    // Changing only the letter case of the own name is free.
    const changes = player.nick !== null && player.nick_key !== key;
    if (changes && player.nick_at + NICK_CHANGE_MS > now) return { error: 'cooldown', nicknameChangeAt: player.nick_at + NICK_CHANGE_MS };
    if (checkOnly) return { ok: true, nickname: cleaned.name };
    if (player.nick !== cleaned.name) {
      this.sql.exec('UPDATE players SET nick = ?, nick_key = ?, nick_at = ? WHERE pid = ?', cleaned.name, key, changes ? now : player.nick_at || 0, pid);
    }
    return this.profile(pid);
  }

  setLeague(pid, on) {
    this.sql.exec('UPDATE players SET league = ? WHERE pid = ?', on ? 1 : 0, pid);
    return this.profile(pid);
  }

  /** Push-ups for the weekly league. The league of a week is the rank at the first push-up of that week. */
  addWeekly(player, count, now) {
    if (player.league !== 1 || count <= 0) return;
    this.sql.exec(
      'INSERT INTO weekly (week, pid, league, pushups) VALUES (?, ?, ?, ?) ON CONFLICT (week, pid) DO UPDATE SET pushups = pushups + excluded.pushups',
      weekKey(now), player.pid, rankOf(player.elo), count,
    );
  }

  applyResult(player, theirElo, score, now, cap) {
    let elo = nextElo(player.elo, theirElo, score, player.games, player.run);
    if (cap !== undefined) elo = Math.min(elo, player.elo + Math.max(0, cap));
    this.sql.exec(
      'UPDATE players SET elo = ?, games = games + 1, wins = wins + ?, losses = losses + ?, draws = draws + ?, run = ? WHERE pid = ?',
      elo, score === 1 ? 1 : 0, score === 0 ? 1 : 0, score === 0.5 ? 1 : 0, runAfter(player.run, score), player.pid,
    );
    return { eloBefore: player.elo, eloAfter: elo, delta: elo - player.elo, rank: rankOf(elo), rankBefore: rankOf(player.elo), games: player.games + 1 };
  }

  /** Result of a live duel, called by the room. `scoreA` is 1, 0.5 or 0 from the view of player a. */
  recordMatch({ a, b, scoreA }) {
    const now = Date.now();
    const first = this.row(a.pid);
    const second = this.row(b.pid);
    if (!first || !second) return null;
    const result = { a: this.applyResult(first, second.elo, scoreA, now), b: this.applyResult(second, first.elo, 1 - scoreA, now) };
    this.addWeekly(first, a.reps, now);
    this.addWeekly(second, b.reps, now);
    // Old weeks are of no use to anybody ('YYYY-Www' sorts as text).
    this.sql.exec('DELETE FROM weekly WHERE week < ?', weekKey(now - 60 * 86_400_000));
    return result;
  }

  /**
   * A fight against a bot, played on the phone and reported afterwards. The server cannot see it, so it only
   * accepts what is believable and limits how much such fights can move the Elo (see README, "Grenzen").
   */
  botMatch(pid, body) {
    const player = this.row(pid);
    const now = Date.now();
    const { format, botElo, outcome, repTimes, botScore, durationMs, matchId } = body;
    const bravoTimes = body.bravoTimes ?? [];
    if (!isFormat(format) || !Number.isInteger(botElo) || botElo < 300 || botElo > 3_000) return { error: 'invalid' };
    if (!['win', 'loss', 'draw'].includes(outcome) || !Number.isInteger(botScore) || botScore < 0 || botScore > 600) return { error: 'invalid' };
    if (typeof matchId !== 'string' || !/^[A-Za-z0-9-]{8,40}$/.test(matchId)) return { error: 'invalid' };
    if (this.sql.exec('SELECT 1 FROM bot_log WHERE pid = ? AND match_id = ?', pid, matchId).toArray().length) {
      const profile = this.profile(pid);
      return { ...profile, duplicate: true, delta: 0, eloBefore: profile.elo, eloAfter: profile.elo, rankBefore: profile.rank };
    }
    const doubt = checkSeries(format, repTimes, bravoTimes, durationMs);
    if (doubt) return { error: 'implausible', detail: doubt };
    const mine = repTimes.length + bravoTimes.length;
    if (outcome === 'win' && mine <= botScore) return { error: 'implausible', detail: 'result' };
    if (outcome === 'draw' && mine !== botScore) return { error: 'implausible', detail: 'result' };
    // A sprint lasts its whole minute and a race is won at the goal: a win that ended earlier did not happen.
    const rules = FORMATS[format];
    if (outcome !== 'loss' && format !== 'marathon' && durationMs < rules.limitMs - 1_500 && !(rules.target && mine >= rules.target)) {
      return { error: 'implausible', detail: 'result' };
    }

    const today = dayKey(now);
    const count = player.bot_day === today ? player.bot_count : 0;
    const gain = player.bot_day === today ? player.bot_gain : 0;
    if (count >= BOT_FIGHTS_PER_DAY) return { error: 'limit' };
    if (now - player.bot_last < 3_000) return { error: 'rate' };

    // A bot far above the own Elo would be a shortcut to the top, and wins against bots only lift so far per day.
    const result = this.applyResult(player, Math.min(botElo, player.elo + BOT_ELO_AHEAD), outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0, now, BOT_GAIN_PER_DAY - gain);
    this.sql.exec(
      'UPDATE players SET bot_day = ?, bot_count = ?, bot_gain = ?, bot_last = ? WHERE pid = ?',
      today, count + 1, gain + Math.max(0, result.delta), now, pid,
    );
    this.sql.exec('INSERT INTO bot_log (pid, match_id, at) VALUES (?, ?, ?)', pid, matchId, now);
    this.sql.exec('DELETE FROM bot_log WHERE at < ?', now - 3 * 86_400_000);
    this.addWeekly(player, repTimes.length, now);
    return { ...this.profile(pid), ...result };
  }

  /** Push-ups from normal training for the weekly league, with a ceiling per day. */
  pushups(pid, count) {
    if (!Number.isInteger(count) || count < 1 || count > 300) return { error: 'invalid' };
    const player = this.row(pid);
    const now = Date.now();
    const week = weekKey(now);
    if (player.league !== 1) return { counted: 0, reason: 'off', week, weekPushups: this.weekPushups(pid, week) };
    const today = dayKey(now);
    const used = player.train_day === today ? player.train_count : 0;
    const counted = Math.min(count, TRAINING_PER_DAY - used);
    if (counted > 0) {
      this.sql.exec('UPDATE players SET train_day = ?, train_count = ? WHERE pid = ?', today, used + counted, pid);
      this.addWeekly(player, counted, now);
    }
    return { counted, reason: counted < count ? 'day limit' : undefined, week, weekPushups: this.weekPushups(pid, week) };
  }

  world(pid) {
    const top = this.sql
      .exec('SELECT pid, nick, elo, games FROM players WHERE nick IS NOT NULL AND games > 0 ORDER BY elo DESC, (pid = ?) DESC, games DESC, pid LIMIT 100', pid)
      .toArray();
    const me = this.row(pid);
    const listed = me.nick !== null && me.games > 0;
    const ahead = listed ? this.sql.exec('SELECT COUNT(*) AS n FROM players WHERE nick IS NOT NULL AND games > 0 AND elo > ?', me.elo).one().n : 0;
    return {
      total: this.sql.exec('SELECT COUNT(*) AS n FROM players WHERE nick IS NOT NULL AND games > 0').one().n,
      entries: top.map((player, index) => ({
        place: index + 1, id: player.pid, nickname: player.nick, elo: player.elo, rank: rankOf(player.elo), games: player.games, me: player.pid === pid,
      })),
      me: listed ? { place: ahead + 1, elo: me.elo, rank: rankOf(me.elo) } : null,
      now: Date.now(),
    };
  }

  league(pid, previous) {
    const now = Date.now();
    const week = weekKey(previous ? now - 7 * 86_400_000 : now);
    const me = this.row(pid);
    const mine = this.sql.exec('SELECT league, pushups FROM weekly WHERE week = ? AND pid = ?', week, pid).toArray()[0];
    const league = mine?.league ?? rankOf(me.elo);
    const visible = 'FROM weekly w JOIN players p ON p.pid = w.pid WHERE w.week = ? AND w.league = ? AND p.league = 1 AND p.nick IS NOT NULL';
    const top = this.sql.exec(`SELECT w.pid, p.nick, w.pushups ${visible} ORDER BY w.pushups DESC, (w.pid = ?) DESC, w.pid LIMIT 100`, week, league, pid).toArray();
    const listed = !!mine && me.league === 1 && me.nick !== null;
    return {
      week,
      league,
      participating: me.league === 1,
      total: this.sql.exec(`SELECT COUNT(*) AS n ${visible}`, week, league).one().n,
      entries: top.map((entry, index) => ({ place: index + 1, id: entry.pid, nickname: entry.nick, pushups: entry.pushups, me: entry.pid === pid })),
      me: listed ? { place: this.sql.exec(`SELECT COUNT(*) AS n ${visible} AND w.pushups > ?`, week, league, mine.pushups).one().n + 1, pushups: mine.pushups } : null,
      now,
    };
  }

  /** Removes everything about one player. Only reachable with that player's own account address. */
  remove(pid) {
    this.sql.exec('DELETE FROM players WHERE pid = ?', pid);
    this.sql.exec('DELETE FROM weekly WHERE pid = ?', pid);
    this.sql.exec('DELETE FROM bot_log WHERE pid = ?', pid);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Sockets, shared
// ---------------------------------------------------------------------------------------------------------------

function identityOf(request) {
  try {
    return JSON.parse(decodeURIComponent(request.headers.get('X-Arena-Identity') || ''));
  } catch {
    return undefined;
  }
}

const send = (socket, message) => {
  try {
    socket.send(JSON.stringify(message));
  } catch {
    // The socket is gone; its close event does the rest.
  }
};
const shut = (socket, code, reason) => {
  try {
    socket.close(code, reason);
  } catch {
    // Already closed.
  }
};
const parse = (raw) => {
  if (typeof raw !== 'string' || raw.length > 300) return undefined;
  try {
    const value = JSON.parse(raw);
    return value && typeof value === 'object' ? value : undefined;
  } catch {
    return undefined;
  }
};
const upgraded = (client) => new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': PROTOCOL } });

// ---------------------------------------------------------------------------------------------------------------
// Lobby
// ---------------------------------------------------------------------------------------------------------------

/** Elo distance that is still a fair match after this long: close at first, almost anybody at the end. */
const searchRange = (waitedMs) => 120 + waitedMs * 0.1;

export class Lobby extends DurableObject {
  async fetch(request) {
    const who = identityOf(request);
    const format = new URL(request.url).pathname.split('/').pop();
    if (!who || !isFormat(format)) return new Response('bad request', { status: 400 });
    const { 0: client, 1: server } = new WebSocketPair();
    // A second search of the same player replaces the first.
    for (const other of this.ctx.getWebSockets()) if (other.deserializeAttachment()?.pid === who.pid) shut(other, 4001, 'replaced');
    this.ctx.acceptWebSocket(server);
    const now = Date.now();
    server.serializeAttachment({ pid: who.pid, nick: who.nick, elo: who.elo, format, at: now });
    send(server, { t: 'searching', now, timeoutMs: SEARCH_MS });
    await this.pair();
    if ((await this.ctx.storage.getAlarm()) === null && this.waiting().length) await this.ctx.storage.setAlarm(now + 1_000);
    return upgraded(client);
  }

  waiting() {
    return this.ctx
      .getWebSockets()
      .map((socket) => ({ socket, ...socket.deserializeAttachment() }))
      .filter((entry) => entry.pid && !entry.done && entry.socket.readyState === 1);
  }

  async pair() {
    const now = Date.now();
    const open = this.waiting().sort((x, y) => x.at - y.at);
    const taken = new Set();
    const pairs = [];
    for (const seeker of open) {
      if (taken.has(seeker.socket)) continue;
      let best;
      for (const other of open) {
        if (other === seeker || taken.has(other.socket) || other.format !== seeker.format || other.pid === seeker.pid) continue;
        const distance = Math.abs(other.elo - seeker.elo);
        // The one who waited longer decides how far apart is acceptable.
        if (distance > searchRange(now - Math.min(seeker.at, other.at))) continue;
        if (!best || distance < Math.abs(best.elo - seeker.elo)) best = other;
      }
      if (!best) continue;
      taken.add(seeker.socket).add(best.socket);
      pairs.push([seeker, best]);
    }
    // Marked before the first await: a new searcher or the alarm may pair again while rooms are being opened.
    for (const entry of pairs.flat()) entry.socket.serializeAttachment({ pid: entry.pid, done: true });
    for (const pair of pairs) await this.meet(pair);
  }

  /** Opens the room for two searchers and tells both. */
  async meet(pair) {
    const room = crypto.randomUUID();
    const { format } = pair[0];
    try {
      const players = await Promise.all(pair.map((entry) => this.env.RANKING.get(this.env.RANKING.idFromName('global')).identity(entry.pid)));
      if (players.some((player) => !player)) throw new Error('player gone');
      await this.env.ROOM.get(this.env.ROOM.idFromName(room)).open({ room, format, players });
      players.forEach((player, index) => {
        const opponent = players[1 - index];
        send(pair[index].socket, { t: 'found', room, format, opponent: { nickname: opponent.nick, elo: opponent.elo, rank: rankOf(opponent.elo) } });
        shut(pair[index].socket, 1000, 'found');
      });
    } catch {
      for (const entry of pair) shut(entry.socket, 1011, 'no room');
    }
  }

  async alarm() {
    const now = Date.now();
    for (const entry of this.waiting()) {
      if (now - entry.at < SEARCH_MS) continue;
      entry.socket.serializeAttachment({ pid: entry.pid, done: true });
      send(entry.socket, { t: 'nobody' });
      shut(entry.socket, 1000, 'nobody');
    }
    await this.pair();
    if (this.waiting().length) await this.ctx.storage.setAlarm(Date.now() + 1_000);
  }

  webSocketMessage(socket, raw) {
    const message = parse(raw);
    if (message?.t === 'ping') send(socket, { t: 'pong', c: message.c, s: Date.now() });
    if (message?.t === 'cancel') shut(socket, 1000, 'cancelled');
  }

  webSocketClose(socket, code) {
    shut(socket, code === 1005 || code === 1006 ? 1000 : code, 'bye');
  }

  webSocketError(socket) {
    shut(socket, 1011, 'error');
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Room
// ---------------------------------------------------------------------------------------------------------------

const score = (player) => player.reps + player.bravo;

export class Room extends DurableObject {
  async load() {
    if (this.state === undefined) this.state = (await this.ctx.storage.get('state')) ?? null;
    return this.state;
  }

  /** Stored after every change: a hibernated object would otherwise forget the last repetitions. */
  save() {
    return this.ctx.storage.put('state', this.state);
  }

  /** Called by the lobby when two players were paired. */
  async open({ room, format, players }) {
    const now = Date.now();
    this.state = {
      room,
      format,
      createdAt: now,
      phase: 'waiting',
      startAt: 0,
      endAt: 0,
      cleanupAt: 0,
      alarmAt: 0,
      result: null,
      players: players.map((player) => ({
        pid: player.pid, nick: player.nick, elo: player.elo,
        ready: false, reps: 0, bravo: 0, tokens: 1, tokenAt: 0, syncedAt: 0, lastRepAt: 0, lastBravoAt: 0, bravoReps: 0, strikes: 0, outAt: 0, awayAt: 0, seen: false,
      })),
    };
    await this.save();
    await this.wake(now + READY_MS);
  }

  /** Moves the alarm only when it has to fire earlier; a late deadline is picked up when the alarm fires. */
  async wake(at) {
    const state = this.state;
    if (state.alarmAt && state.alarmAt <= at && state.alarmAt > Date.now()) return;
    state.alarmAt = at;
    await this.ctx.storage.setAlarm(at);
  }

  sockets(pid) {
    return this.ctx.getWebSockets().filter((socket) => socket.deserializeAttachment()?.pid === pid && socket.readyState === 1);
  }

  tell(player, message) {
    for (const socket of this.sockets(player.pid)) send(socket, message);
  }

  view(state, index) {
    const me = state.players[index];
    const opponent = state.players[1 - index];
    const rules = FORMATS[state.format];
    return {
      t: 'hello',
      now: Date.now(),
      format: state.format,
      phase: state.phase,
      startAt: state.startAt,
      limitMs: rules.limitMs,
      target: rules.target ?? null,
      idleMs: rules.idleMs ?? null,
      me: { reps: me.reps, bravo: me.bravo, ready: me.ready, out: me.outAt > 0 },
      opponent: {
        nickname: opponent.nick, elo: opponent.elo, rank: rankOf(opponent.elo),
        reps: opponent.reps, bravo: opponent.bravo, ready: opponent.ready, away: opponent.awayAt > 0 || !opponent.seen, out: opponent.outAt > 0,
      },
    };
  }

  async fetch(request) {
    const who = identityOf(request);
    const state = await this.load();
    if (!who || !state) return new Response('gone', { status: 404 });
    const index = state.players.findIndex((player) => player.pid === who.pid);
    if (index < 0) return new Response('not yours', { status: 403 });
    const { 0: client, 1: server } = new WebSocketPair();
    for (const other of this.sockets(who.pid)) shut(other, 4001, 'replaced');
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ pid: who.pid });
    const me = state.players[index];
    const wasAway = me.awayAt > 0;
    me.awayAt = 0;
    me.seen = true;
    send(server, this.view(state, index));
    if (state.phase === 'done') send(server, this.endView(state, index));
    if (state.phase === 'cancelled') send(server, { t: 'cancelled', reason: state.result?.reason ?? 'gone' });
    if (wasAway) this.tell(state.players[1 - index], { t: 'opponent-back' });
    await this.save();
    return upgraded(client);
  }

  async webSocketMessage(socket, raw) {
    const message = parse(raw);
    const state = await this.load();
    if (!message || !state) return;
    const now = Date.now();
    if (message.t === 'ping') return send(socket, { t: 'pong', c: message.c, s: now });
    const pid = socket.deserializeAttachment()?.pid;
    const index = state.players.findIndex((player) => player.pid === pid);
    if (index < 0) return;
    const me = state.players[index];
    const opponent = state.players[1 - index];

    if (message.t === 'ready' && state.phase === 'waiting' && !me.ready) {
      me.ready = true;
      this.tell(opponent, { t: 'opponent-ready' });
      if (opponent.ready) {
        state.phase = 'run';
        state.startAt = now + COUNTDOWN_MS;
        state.endAt = state.startAt + FORMATS[state.format].limitMs;
        for (const player of state.players) player.tokenAt = state.startAt;
        for (const player of state.players) this.tell(player, { t: 'countdown', startAt: state.startAt, now });
        state.alarmAt = 0;
        await this.wake(this.nextDeadline(state));
      }
      return this.save();
    }
    if (state.phase !== 'run') return;

    // Giving up during the countdown is the same as leaving: the duel never started.
    if (message.t === 'giveup') return now < state.startAt ? this.cancel('left') : this.finish('forfeit', index, 'giveup');
    let changed = false;
    if (message.t === 'rep') changed = this.rep(state, me, opponent, message.n, now);
    else if (message.t === 'bravo') changed = this.bravo(state, me, opponent, now);
    else if (message.t === 'out' && state.format === 'marathon' && now >= state.startAt && !me.outAt) {
      me.outAt = now;
      this.announceOut(state, me);
      changed = true;
    } else return;

    if (me.strikes >= 3) return this.finish('forfeit', index, 'cheat');
    await this.check(now);
    if (changed && this.state?.phase === 'run') await this.save();
  }

  /** Marathon: both phones learn who is out, so the other one knows which score to pass. */
  announceOut(state, out) {
    for (const player of state.players) this.tell(player, { t: player === out ? 'ack' : 'opponent', reps: out.reps, bravo: out.bravo, out: true });
  }

  /** One count message. `claimed` is the phone's total; the server credits what is physically possible so far. */
  rep(state, me, opponent, claimed, now) {
    const elapsed = now - state.startAt;
    if (!Number.isInteger(claimed) || claimed <= me.reps || me.outAt) return false;
    // Not a strike: a phone with a clock that runs ahead is not a cheater. It just does not count yet.
    if (elapsed < -150) {
      this.tell(me, { t: 'ack', reps: me.reps, bravo: me.bravo, warn: 'early' });
      return false;
    }
    if (elapsed > FORMATS[state.format].limitMs + GRACE_MS) return false;
    let wanted = claimed - me.reps;
    let warn;
    // A jump is only suspicious when it does not fit into the time since the server last agreed with the phone:
    // after a dropped connection an honest player arrives with a whole backlog at once.
    const possible = Math.floor(Math.max(0, now - (me.syncedAt || state.startAt)) / MIN_REP_GAP_MS) + BURST;
    if (wanted > MAX_JUMP && wanted > possible) {
      me.strikes++;
      wanted = 1;
      warn = 'jump';
    }
    // One token per 350 ms, a few may pile up while the network stalls.
    me.tokens = Math.min(BURST, me.tokens + Math.max(0, now - me.tokenAt) / MIN_REP_GAP_MS);
    me.tokenAt = now;
    let allowed = Math.min(wanted, Math.floor(me.tokens), maxRepsAt(Math.max(0, elapsed)) - me.reps);
    const target = FORMATS[state.format].target;
    const top = target ?? FORMATS[state.format].scoreCap;
    if (top) allowed = Math.min(allowed, top - score(me));
    if (allowed > 0) {
      me.reps += allowed;
      me.tokens -= allowed;
      me.lastRepAt = now;
      this.tell(opponent, { t: 'opponent', reps: me.reps, bravo: me.bravo });
    }
    // Only said when the server is behind the phone, so the phone knows to send its total again.
    if (me.reps !== claimed) this.tell(me, { t: 'ack', reps: me.reps, bravo: me.bravo, warn });
    else me.syncedAt = now;
    return allowed > 0 || warn !== undefined;
  }

  bravo(state, me, opponent, now) {
    const fine =
      now >= state.startAt && !me.outAt && me.bravo < FORMATS[state.format].bravoCap &&
      // The phone keeps the exact spacing; the network may bring two messages a little closer together.
      me.reps - me.bravoReps >= BRAVO_EVERY_REPS && now - me.lastBravoAt >= BRAVO_EVERY_MS - GRACE_MS;
    if (fine) {
      me.bravo++;
      me.bravoReps = me.reps;
      me.lastBravoAt = now;
      this.tell(opponent, { t: 'opponent', reps: me.reps, bravo: me.bravo, cheer: true });
    }
    this.tell(me, { t: 'bravo', ok: fine, reps: me.reps, bravo: me.bravo });
    return fine;
  }

  /** Marathon: the moment a player is out unless another repetition comes. */
  idleDeadline(state, player) {
    const rules = FORMATS[state.format];
    return player.lastRepAt ? player.lastRepAt + rules.idleMs : state.startAt + rules.startGraceMs;
  }

  nextDeadline(state) {
    const rules = FORMATS[state.format];
    const times = [state.endAt + GRACE_MS];
    for (const player of state.players) {
      if (player.awayAt) times.push(player.awayAt + AWAY_MS);
      if (rules.idleMs && !player.outAt) times.push(this.idleDeadline(state, player) + IDLE_GRACE_MS);
    }
    return Math.max(Date.now() + 50, Math.min(...times));
  }

  /** Looks whether the duel is over, by the rules of its format (the same as duelTick/duelRep in the app). */
  async check(now) {
    const state = this.state;
    if (state.phase !== 'run') return;
    const rules = FORMATS[state.format];
    const [first, second] = state.players;
    for (let index = 0; index < 2; index++) {
      const player = state.players[index];
      if (player.awayAt && now - player.awayAt >= AWAY_MS) {
        // Both gone: the one who left first loses.
        const other = state.players[1 - index];
        const loser = other.awayAt && other.awayAt < player.awayAt ? 1 - index : index;
        return now < state.startAt ? this.cancel('left') : this.finish('forfeit', loser, 'left');
      }
    }
    if (now < state.startAt) return;
    if (rules.target && (score(first) >= rules.target || score(second) >= rules.target)) return this.finish('target', score(first) >= rules.target ? 1 : 0);
    if (rules.idleMs) {
      for (const player of state.players) {
        const deadline = this.idleDeadline(state, player);
        if (!player.outAt && now - deadline >= IDLE_GRACE_MS) {
          player.outAt = deadline;
          this.announceOut(state, player);
        }
      }
      if (rules.scoreCap && (score(first) >= rules.scoreCap || score(second) >= rules.scoreCap)) return this.finish('cap', undefined);
      if (first.outAt && second.outAt) return this.finish('out', undefined);
      // The one still in wins as soon as the score of the one who is out is passed.
      if (first.outAt && score(second) > score(first)) return this.finish('out', 0);
      if (second.outAt && score(first) > score(second)) return this.finish('out', 1);
    }
    if (now >= state.endAt + (rules.target || rules.idleMs ? 0 : GRACE_MS)) return this.finish('time', undefined);
  }

  async cancel(reason) {
    const state = this.state;
    if (state.phase === 'done' || state.phase === 'cancelled' || state.phase === 'closing') return;
    state.phase = 'cancelled';
    state.result = { reason };
    state.cleanupAt = Date.now() + 60_000;
    for (const player of state.players) this.tell(player, { t: 'cancelled', reason });
    for (const socket of this.ctx.getWebSockets()) shut(socket, 1000, 'cancelled');
    state.alarmAt = 0;
    await this.wake(state.cleanupAt);
    await this.save();
  }

  /** Ends the duel. `loser` is a player index, or undefined when the scores decide. `detail` says how a forfeit happened. */
  async finish(reason, loser, detail) {
    const state = this.state;
    if (state.phase !== 'run') return;
    const [first, second] = state.players;
    // Nobody did anything: not a fight, nothing to rate.
    if (first.reps === 0 && second.reps === 0 && (reason === 'time' || reason === 'out')) return this.cancel('empty');
    // Other events may arrive while Ranking answers; they must not end the duel a second time.
    state.phase = 'closing';
    const now = Date.now();
    const scoreA = loser === 0 ? 0 : loser === 1 ? 1 : score(first) > score(second) ? 1 : score(first) < score(second) ? 0 : 0.5;
    let rated = null;
    try {
      rated = await this.env.RANKING.get(this.env.RANKING.idFromName('global')).recordMatch({
        a: { pid: first.pid, reps: first.reps },
        b: { pid: second.pid, reps: second.reps },
        scoreA,
      });
    } catch {
      // The duel still ends for both; it just does not count.
    }
    state.phase = 'done';
    state.result = { reason, detail, loser, scoreA, rated, durationMs: Math.max(0, Math.min(now, state.endAt) - state.startAt) };
    state.cleanupAt = now + CLEANUP_MS;
    for (let index = 0; index < 2; index++) this.tell(state.players[index], this.endView(state, index));
    state.alarmAt = 0;
    await this.wake(state.cleanupAt);
    await this.save();
  }

  /** The end from the view of one player. `result` has the shape of MatchResult in src/domain/arena/types.ts. */
  endView(state, index) {
    const { reason, detail, loser, scoreA, rated, durationMs } = state.result;
    const mine = index === 0 ? scoreA : 1 - scoreA;
    const side = (player) => ({
      reps: player.reps,
      bravo: player.bravo,
      score: score(player),
      ...(player.outAt ? { outAtMs: player.outAt - state.startAt } : {}),
      ...(reason === 'target' && score(player) >= FORMATS[state.format].target ? { finishedAtMs: durationMs } : {}),
    });
    const rating = (player, elo) => ({
      eloBefore: elo?.eloBefore ?? player.elo, eloAfter: elo?.eloAfter ?? player.elo, delta: elo?.delta ?? 0,
      rank: elo?.rank ?? rankOf(player.elo), rankBefore: elo?.rankBefore ?? rankOf(player.elo),
    });
    const me = state.players[index];
    const opponent = state.players[1 - index];
    const myRating = rated?.[index === 0 ? 'a' : 'b'];
    return {
      t: 'end',
      room: state.room,
      // False when the result could not be stored: the duel is over but changes nothing.
      rated: !!rated,
      result: {
        format: state.format,
        durationMs,
        me: side(me),
        opponent: side(opponent),
        outcome: mine === 1 ? 'win' : mine === 0 ? 'loss' : 'draw',
        endReason: reason,
      },
      // Only for a forfeit: 'giveup' | 'left' | 'cheat', and whether the reader was the one.
      forfeit: reason === 'forfeit' ? { how: detail, byMe: loser === index } : undefined,
      me: { ...rating(me, myRating), games: myRating?.games },
      opponent: { id: opponent.pid, nickname: opponent.nick, ...rating(opponent, rated?.[index === 0 ? 'b' : 'a']) },
    };
  }

  async alarm() {
    const state = await this.load();
    if (!state) return;
    const now = Date.now();
    state.alarmAt = 0;
    if (state.phase === 'waiting') {
      if (now >= state.createdAt + READY_MS) await this.cancel('not ready');
      else await this.wake(state.createdAt + READY_MS);
    } else if (state.phase === 'run') {
      await this.check(now);
      if (this.state.phase === 'run') {
        await this.save();
        await this.wake(this.nextDeadline(state));
      }
    } else if (state.phase === 'closing') {
      // Ranking is still answering; finish() sets the next alarm.
      await this.wake(now + 2_000);
    } else if (now >= state.cleanupAt) {
      for (const socket of this.ctx.getWebSockets()) shut(socket, 1000, 'over');
      await this.ctx.storage.deleteAll();
      this.state = null;
    } else {
      await this.wake(state.cleanupAt);
    }
  }

  async webSocketClose(socket, code) {
    shut(socket, code === 1005 || code === 1006 ? 1000 : code, 'bye');
    const state = await this.load();
    const pid = socket.deserializeAttachment()?.pid;
    if (!state || !pid) return;
    // A newer socket of the same player took over: nobody left.
    if (this.sockets(pid).some((other) => other !== socket)) return;
    const index = state.players.findIndex((player) => player.pid === pid);
    if (index < 0 || (state.phase !== 'waiting' && state.phase !== 'run')) return;
    const now = Date.now();
    // Before the start nobody is punished for leaving; the other one simply searches again.
    if (state.phase === 'waiting' || now < state.startAt) return this.cancel('left');
    state.players[index].awayAt = now;
    this.tell(state.players[1 - index], { t: 'opponent-away', graceMs: AWAY_MS });
    await this.wake(now + AWAY_MS);
    await this.save();
  }

  async webSocketError(socket) {
    await this.webSocketClose(socket, 1011);
  }
}
