/**
 * Checks the arena server (server/arena.js) with the app's real network client: two players find each other,
 * play a sprint, get the same result and opposite Elo changes; cheating is refused; ranking and league list them.
 *
 * Run: npm run simulate:arena-server
 * It starts `wrangler dev` locally on port 8791 (or uses one that already runs there) and takes about two minutes,
 * because a sprint really lasts 60 s. Not part of simulate:all: it needs wrangler and real time.
 * Against another server: ARENA_URL=https://... npm run simulate:arena-server (it only touches its own throwaway
 * accounts and removes them at the end).
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createArenaClient, type ArenaClient, type RoomEvent, type RoomHandle, type SearchEvent } from '../src/services/arena-client';
// @ts-expect-error plain JavaScript without types: the same file the server runs
import { checkSeries, cleanNick, maxRepsAt, nextElo, rankOf, weekKey } from '../server/arena-rules.js';
import { rate } from '../src/domain/arena/elo';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`);
};
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const hex = (bytes: number) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');

// ---- Rules, without a server ----

check('Elo: first duels move 20 points between equals', nextElo(1000, 1000, 1, 0) === 1020 && nextElo(1000, 1000, 0, 0) === 980);
check('Elo: K shrinks with experience', nextElo(1000, 1000, 1, 10) === 1014 && nextElo(1000, 1000, 1, 30) === 1010);
check(
  'Elo: the server steps exactly like the app, streaks included',
  [0, 12, 29, 30].every((games) => [-4, -2, 0, 2, 4].every((run) => ([[1, 'win'], [0, 'loss'], [0.5, 'draw']] as const).every(([score, outcome]) => nextElo(1234, 1300, score, games, run) === rate(1234, 1300, outcome, games, run).elo))),
);
check('Elo: never below 100', nextElo(105, 2000, 0, 0) >= 100 && nextElo(100, 100, 0, 0) === 100);
check('ranks follow the table', rankOf(799) === 'rost' && rankOf(800) === 'eisen' && rankOf(1000) === 'bronze' && rankOf(1599) === 'gold' && rankOf(1850) === 'titan' && rankOf(2150) === 'legende');
check('ISO week', weekKey(Date.UTC(2026, 11, 9, 12)) === '2026-W50' && weekKey(Date.UTC(2027, 0, 1, 12)) === '2026-W53' && weekKey(Date.UTC(2027, 0, 4, 12)) === '2027-W01');
check('week flips at midnight in Germany', weekKey(Date.UTC(2026, 11, 13, 22, 30)) === '2026-W50' && weekKey(Date.UTC(2026, 11, 13, 23, 30)) === '2026-W51');
check('nicknames: shape and block list', !!cleanNick('Eisen_Faust7').name && cleanNick('ab').error === 'length' && cleanNick('a@b.de').error === 'chars' && cleanNick('Adm1n_x').error === 'blocked' && cleanNick('0151234567').error === 'chars');
check('nicknames: bot names are taken', cleanNick('Malik.B').error === 'taken');
check('most repetitions over time', maxRepsAt(0) === 1 && maxRepsAt(60_000) === 100 && maxRepsAt(10_000) <= 20);
const human = (count: number, every: number) => Array.from({ length: count }, (_, i) => Math.round(800 + i * every + ((i * 137) % 90)));
check('a human series passes', checkSeries('sprint', human(35, 1500), [], 60_000) === undefined);
check('too fast is refused', checkSeries('sprint', Array.from({ length: 150 }, (_, i) => i * 200 + (i % 7) * 9), [], 60_000) === 'tooFast');
check('machine-even is refused', checkSeries('sprint', Array.from({ length: 30 }, (_, i) => 1000 + i * 1000), [], 60_000) === 'tooRegular');
check('longer than the format is refused', checkSeries('sprint', human(35, 1500), [], 90_000) === 'duration');
check('marathon: a pause over 6 s is refused', checkSeries('marathon', [1000, 2500, 12_000], [], 13_000) === 'idle');

// ---- Server ----

const PORT = 8791;
const url = process.env.ARENA_URL?.replace(/\/+$/, '') ?? `http://127.0.0.1:${PORT}`;
let server: ChildProcess | undefined;

async function healthy() {
  try {
    return (await fetch(`${url}/arena/v1/health`, { signal: AbortSignal.timeout(2000) })).ok;
  } catch {
    return false;
  }
}

async function startServer() {
  if (await healthy()) return true;
  if (process.env.ARENA_URL) return false;
  const state = mkdtempSync(join(tmpdir(), 'stahl-arena-'));
  server = spawn(`npx --yes wrangler dev --local --port ${PORT} --persist-to "${state}"`, { cwd: 'server', shell: true, stdio: 'ignore' });
  for (let i = 0; i < 90; i++) {
    await sleep(1000);
    if (await healthy()) return true;
  }
  return false;
}

function stopServer() {
  if (!server?.pid) return;
  // The shell started node, which started workerd: the whole tree has to go.
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
  else server.kill('SIGTERM');
}

interface Player {
  account: string;
  name: string;
  client: ArenaClient;
}

function makePlayer(tag: string): Player {
  const account = hex(32);
  return { account, name: `Sim${tag}_${hex(3)}`, client: createArenaClient({ url: () => url, account: () => account }) };
}

const search = (player: Player, format: 'sprint' | 'marathon' | 'race') =>
  new Promise<SearchEvent>((resolve) => {
    player.client.findMatch(format, 1000, (event) => {
      if (event.type !== 'searching') resolve(event);
    });
  });

interface Seat {
  handle: RoomHandle;
  events: RoomEvent[];
  wait: <T extends RoomEvent['type']>(type: T, ms?: number) => Promise<Extract<RoomEvent, { type: T }> | undefined>;
}

function sit(player: Player, room: string): Seat {
  const events: RoomEvent[] = [];
  const waiting: Array<() => void> = [];
  const handle = player.client.joinRoom(room, (event) => {
    events.push(event);
    for (const wake of waiting.splice(0)) wake();
  });
  const wait = async <T extends RoomEvent['type']>(type: T, ms = 15_000) => {
    const until = Date.now() + ms;
    for (;;) {
      const found = events.find((event) => event.type === type);
      if (found) return found as Extract<RoomEvent, { type: T }>;
      if (Date.now() > until) return undefined;
      await Promise.race([new Promise<void>((resolve) => waiting.push(resolve)), sleep(250)]);
    }
  };
  return { handle, events, wait };
}

async function main() {
  if (!(await startServer())) {
    check('server reachable', false, url);
    return;
  }
  console.log(`\nServer: ${url}`);
  const a = makePlayer('A');
  const b = makePlayer('B');
  const stranger = makePlayer('X');

  try {
    // The old sync routes still work, and they are what makes an account exist.
    for (const player of [a, b]) {
      const put = await fetch(`${url}/v1/${player.account}`, { method: 'PUT', headers: { 'If-Match': '0', 'Content-Type': 'text/plain' }, body: 'c2ltdWxhdGlvbg==' });
      const got = await fetch(`${url}/v1/${player.account}`);
      const stored = (await got.json()) as { blob?: string; version?: string };
      check(`sync: store and read a throwaway account ${player.name.slice(3, 4)}`, put.ok && got.ok && stored.blob === 'c2ltdWxhdGlvbg==' && !!stored.version);
    }
    const conflict = await fetch(`${url}/v1/${a.account}`, { method: 'PUT', headers: { 'If-Match': '0' }, body: 'eA==' });
    check('sync: a stale write is still a conflict', conflict.status === 409);

    const nobodyHome = await stranger.client.profile();
    check('no account, no arena', !nobodyHome.ok && nobodyHome.reason === 'no-account');
    const noHeader = await fetch(`${url}/arena/v1/world`);
    check('no Authorization header: 401', noHeader.status === 401);
    const foreign = await fetch(`${url}/arena/v1/health`, { headers: { Origin: 'https://example.com' } });
    check('foreign web origin: 403', foreign.status === 403);
    const lookalike = await fetch(`${url}/arena/v1/health`, { headers: { Origin: 'http://localhost.example.com' } });
    const devServer = await fetch(`${url}/arena/v1/health`, { headers: { Origin: 'http://localhost:5173' } });
    check('a look-alike of localhost is foreign, the dev server is not', lookalike.status === 403 && devServer.status === 200, `${lookalike.status}/${devServer.status}`);

    const first = await a.client.profile();
    check('new player starts at 1000 without a nickname', first.ok && first.elo === 1000 && first.nickname === null && first.rank === 'bronze' && !first.league);
    check('the account address is never returned', first.ok && !JSON.stringify(first).includes(a.account) && first.playerId.length === 24);
    await b.client.profile();

    const early = await search(a, 'sprint');
    check('no nickname: no search', early.type === 'unavailable' && early.reason === 'no-nickname');

    const rude = await a.client.setNickname('xX_Hitler_Xx');
    check('blocked nickname is refused', !rude.ok && rude.detail === 'blocked');
    const short = await a.client.checkNickname('ab');
    check('short nickname is refused on the phone already', !short.ok && short.detail === 'length');
    const named = await a.client.setNickname(a.name);
    check('nickname set', named.ok && named.nickname === a.name);
    const taken = await b.client.checkNickname(a.name.toUpperCase());
    check('same nickname in other letters is taken', !taken.ok && taken.detail === 'taken');
    await b.client.setNickname(b.name);
    const renamed = await a.client.setNickname(`${a.name}x`);
    const again = await a.client.setNickname(a.name);
    check('nickname: one change, then a day of rest', renamed.ok && !again.ok && again.detail === 'cooldown');
    a.name = `${a.name}x`;
    const optIn = await a.client.setLeague(true);
    check('league switch', optIn.ok && optIn.league);

    // Alone in the lobby: after about 10 s the server says "nobody".
    const startedAlone = Date.now();
    const alone = await search(a, 'marathon');
    const waited = Date.now() - startedAlone;
    check('alone: "nobody" after about 10 s', alone.type === 'nobody' && waited > 8000 && waited < 14_000, `${waited} ms`);

    // ---- A sprint between two players ----
    const [foundA, foundB] = await Promise.all([search(a, 'sprint'), search(b, 'sprint')]);
    const paired = foundA.type === 'found' && foundB.type === 'found' && foundA.room === foundB.room;
    check('two players find each other', paired, `${foundA.type}/${foundB.type}`);
    if (foundA.type !== 'found' || foundB.type !== 'found') return;
    check('each sees the other one', foundA.opponent.nickname === b.name && foundB.opponent.nickname === a.name && foundA.opponent.elo === 1000 && foundA.opponent.rank === 'bronze');

    const seatA = sit(a, foundA.room);
    const seatB = sit(b, foundB.room);
    const joined = await seatA.wait('joined');
    await seatB.wait('joined');
    check('room: joined, waiting for ready', joined?.phase === 'waiting' && joined.format === 'sprint' && joined.limitMs === 60_000);
    seatA.handle.ready();
    await seatB.wait('opponent-ready');
    seatB.handle.ready();
    const [countA, countB] = await Promise.all([seatA.wait('countdown'), seatB.wait('countdown')]);
    check('countdown: both get the same start', !!countA && !!countB && Math.abs(countA.startAt - countB.startAt) < 250 && countA.inMs > 3000 && countA.inMs <= 5200, `${countA?.inMs} ms, apart ${Math.abs((countA?.startAt ?? 0) - (countB?.startAt ?? 0))} ms`);
    if (!countA || !countB) return;

    seatA.handle.sendCount(1);
    await sleep(300);
    check('counting before the start is not counted', seatA.events.some((event) => event.type === 'count' && event.warn === 'early' && event.reps === 0));

    await sleep(Math.max(0, countA.startAt - Date.now()) + 150);
    const end = countA.startAt + 60_000;
    // A: about every 1.5 s, B: about every 2 s, both a little uneven like people are.
    const play = async (seat: Seat, every: number, bravoAt: number) => {
      let reps = 0;
      while (Date.now() < end - every) {
        await sleep(every + Math.round(Math.random() * 160 - 80));
        seat.handle.sendCount(++reps);
        if (reps === bravoAt) {
          seat.handle.bravo();
          // A second one right away must not count.
          seat.handle.bravo();
        }
      }
      return reps;
    };
    const [repsA, repsB] = await Promise.all([play(seatA, 1500, 6), play(seatB, 2000, 3)]);
    const [endA, endB] = await Promise.all([seatA.wait('end', 20_000), seatB.wait('end', 20_000)]);
    check('sprint ends for both', !!endA && !!endB);
    if (!endA || !endB) return;
    const bravosA = seatA.events.filter((event) => event.type === 'bravo');
    const bravosB = seatB.events.filter((event) => event.type === 'bravo');
    check('bravo: once after five repetitions, not twice in a row', bravosA.length === 2 && bravosA[0]!.ok && !bravosA[1]!.ok);
    check('bravo: not before five repetitions', bravosB.every((event) => !event.ok));
    check('server counted every repetition', endA.result.me.reps === repsA && endB.result.me.reps === repsB, `${endA.result.me.reps}/${repsA}, ${endB.result.me.reps}/${repsB}`);
    check('score is repetitions plus bravo', endA.result.me.score === repsA + 1 && endA.result.me.bravo === 1 && endB.result.me.score === repsB);
    check('both get the same result', endA.result.outcome === 'win' && endB.result.outcome === 'loss' && endA.result.endReason === 'time' && JSON.stringify(endA.result.me) === JSON.stringify(endB.result.opponent) && JSON.stringify(endA.result.opponent) === JSON.stringify(endB.result.me));
    check('Elo moves in opposite directions', endA.rated && endA.rating.delta === 20 && endB.rating.delta === -20 && endA.rating.eloAfter === 1020 && endB.rating.eloAfter === 980 && endA.opponent.delta === -20, `${endA.rating.delta}/${endB.rating.delta}`);
    check('rank comes with it', endA.rating.rank === 'bronze' && endB.rating.rank === 'eisen' && endB.rating.rankBefore === 'bronze');
    const live = seatB.events.filter((event) => event.type === 'opponent');
    check('the opponent was visible live', live.length >= repsA && live.some((event) => event.cheer), `${live.length} updates`);
    seatA.handle.leave();
    seatB.handle.leave();

    // ---- Ranking and league ----
    const world = await a.client.world();
    const placeA = world.ok ? world.entries.find((entry) => entry.me) : undefined;
    const placeB = world.ok ? world.entries.find((entry) => entry.nickname === b.name) : undefined;
    check('world ranking lists both, winner first', !!placeA && !!placeB && placeA.place < placeB.place && placeA.elo === 1020 && world.ok && world.me?.place === placeA.place);
    check('world ranking shows no account address', world.ok && !JSON.stringify(world).includes(a.account) && !JSON.stringify(world).includes(b.account));
    const league = await a.client.league();
    check('league: who takes part is listed with the push-ups of the duel', league.ok && league.league === 'bronze' && league.me?.pushups === repsA && league.entries.some((entry) => entry.me));
    check('league: who did not switch it on is not listed', league.ok && !league.entries.some((entry) => entry.nickname === b.name));
    const training = await a.client.reportPushups(40);
    check('training push-ups count for the week', training.ok && training.counted === 40 && training.weekPushups === repsA + 40);
    for (let i = 0; i < 2; i++) await a.client.reportPushups(300);
    const over = await a.client.reportPushups(300);
    check('training push-ups stop at the day limit', over.ok && over.counted === 0 && over.weekPushups === repsA + 600);
    const quiet = await b.client.reportPushups(40);
    check('league off: nothing is counted', quiet.ok && quiet.counted === 0 && quiet.reason === 'off');

    // ---- Bot duels, reported afterwards ----
    const repTimes = human(34, 1600);
    const report = { matchId: `sim-${hex(6)}`, format: 'sprint' as const, botElo: 1100, outcome: 'win' as const, repTimes, bravoTimes: [repTimes[9]!], botScore: 30, durationMs: 60_000 };
    const bot = await b.client.reportBotMatch(report);
    check('bot duel: the server computes the Elo itself', bot.ok && bot.eloBefore === 980 && bot.delta === nextElo(980, 1100, 1, 1) - 980 && bot.games === 2, bot.ok ? `${bot.delta}` : bot.detail);
    const twice = await b.client.reportBotMatch(report);
    check('bot duel: the same report counts once', twice.ok && twice.duplicate === true && twice.elo === (bot.ok ? bot.elo : -1));
    await sleep(3200);
    const cheat = await b.client.reportBotMatch({ ...report, matchId: `sim-${hex(6)}`, botElo: 2600, repTimes: Array.from({ length: 160 }, (_, i) => i * 300 + (i % 5) * 11), bravoTimes: [], botScore: 120 });
    check('bot duel: a cheated series is refused', !cheat.ok && cheat.reason === 'rejected' && cheat.detail === 'tooFast', cheat.ok ? 'accepted' : cheat.detail);
    const lie = await b.client.reportBotMatch({ ...report, matchId: `sim-${hex(6)}`, botScore: 80 });
    check('bot duel: a win with fewer points is refused', !lie.ok && lie.detail === 'result');
    const afterCheat = await b.client.profile();
    check('refused reports change nothing', afterCheat.ok && bot.ok && afterCheat.elo === bot.elo && afterCheat.games === 2);
    const far = await b.client.reportBotMatch({ ...report, matchId: `sim-${hex(6)}`, botElo: 2600 });
    check('bot duel: a far stronger bot counts as at most 400 ahead', far.ok && bot.ok && far.delta === nextElo(bot.elo, bot.elo + 400, 1, 2) - bot.elo, far.ok ? `${far.delta}` : far.detail);

    // ---- A race in which one side cheats live ----
    const [raceA, raceB] = await Promise.all([search(a, 'race'), search(b, 'race')]);
    check('second pairing (race)', raceA.type === 'found' && raceB.type === 'found');
    if (raceA.type !== 'found' || raceB.type !== 'found') return;
    const second = { a: sit(a, raceA.room), b: sit(b, raceB.room) };
    await Promise.all([second.a.wait('joined'), second.b.wait('joined')]);
    second.a.handle.ready();
    second.b.handle.ready();
    const go = await second.a.wait('countdown');
    await sleep(Math.max(0, (go?.startAt ?? Date.now()) - Date.now()) + 1200);
    second.a.handle.sendCount(1);
    second.b.handle.sendCount(24);
    const [cheatA, cheatB] = await Promise.all([second.a.wait('end', 12_000), second.b.wait('end', 12_000)]);
    check('a jump in the count ends the duel against the cheater', cheatB?.forfeit?.how === 'cheat' && cheatB.forfeit.byMe && cheatB.result.outcome === 'loss' && cheatB.result.endReason === 'forfeit' && cheatB.result.me.reps <= 3, `reps ${cheatB?.result.me.reps}`);
    check('the honest side wins it', cheatA?.result.outcome === 'win' && (cheatA?.rating.delta ?? 0) > 0 && cheatA?.forfeit?.byMe === false);
    second.a.handle.leave();
    second.b.handle.leave();

    // ---- A marathon: a backlog after a quiet connection is no cheating, and both hear who is out ----
    const [longA, longB] = await Promise.all([search(a, 'marathon'), search(b, 'marathon')]);
    check('third pairing (marathon)', longA.type === 'found' && longB.type === 'found');
    if (longA.type !== 'found' || longB.type !== 'found') return;
    const third = { a: sit(a, longA.room), b: sit(b, longB.room) };
    await Promise.all([third.a.wait('joined'), third.b.wait('joined')]);
    third.a.handle.ready();
    third.b.handle.ready();
    const start = await third.b.wait('countdown');
    await sleep(Math.max(0, (start?.startAt ?? Date.now()) - Date.now()) + 7000);
    // B delivers 14 repetitions at once (nothing arrived for 7 s), A never moves.
    third.b.handle.sendCount(14);
    const [longEndA, longEndB] = await Promise.all([third.a.wait('end', 20_000), third.b.wait('end', 20_000)]);
    check('a late backlog is counted bit by bit, not punished', longEndB?.result.endReason === 'out' && longEndB.result.outcome === 'win' && longEndB.result.me.reps === 14 && !longEndB.forfeit, `${longEndB?.result.endReason}, reps ${longEndB?.result.me.reps}`);
    check(
      'both phones learn who is out',
      !!longEndA && third.a.events.some((event) => event.type === 'count' && event.out === true) && third.b.events.some((event) => event.type === 'opponent' && event.out === true),
    );
    third.a.handle.leave();
    third.b.handle.leave();
  } finally {
    // Leave nothing behind: the players out of the ranking, the throwaway accounts out of the store.
    const gone = await Promise.all([a.client.remove(), b.client.remove()]);
    const empty = await a.client.world();
    check('players removed themselves from the ranking', gone.every((answer) => answer.ok) && empty.ok && !empty.entries.some((entry) => entry.nickname === a.name || entry.nickname === b.name));
    await a.client.remove();
    for (const player of [a, b]) await fetch(`${url}/v1/${player.account}`, { method: 'DELETE' });
    const left = await fetch(`${url}/v1/${a.account}`);
    check('throwaway accounts deleted', left.status === 404 || !!process.env.ARENA_URL, `${left.status}`);
    // Only locally: the real store may hand out a deleted entry for up to a minute, and asking would create the player again.
    if (!process.env.ARENA_URL) {
      const orphan = await a.client.profile();
      check('without the account the player cannot come back', !orphan.ok && orphan.reason === 'no-account');
    }
  }
}

main()
  .catch((error) => check('simulation ran through', false, String(error)))
  .finally(() => {
    stopServer();
    console.log(failed ? `\n${failed} check(s) failed` : '\nAll arena server checks passed');
    process.exit(failed ? 1 : 0);
  });
