/** The weekly league: opt-in switch, the table of the week (real players when online, bots otherwise) and rewards. */
import { useEffect, useState } from 'preact/hooks';
import { href } from '../../app/router';
import { account } from '../../data/account';
import {
  arenaLeagueResults,
  arenaLeagueRows,
  arenaProfile,
  arenaRank,
  currentLeague,
  saveLeagueServerResult,
  setLeagueOptIn,
} from '../../data/arena';
import { appData, today } from '../../data/store';
import { botById } from '../../domain/arena/bots';
import { isoWeekKey, leagueReward, rankLeague, weekDays, weekSpan, type LeagueTable } from '../../domain/arena/league';
import { TIERS } from '../../domain/arena/ranks';
import { fetchLeague, setLeagueParticipation, type LeagueBoard } from '../../services/arena-net';
import { arenaUi as text } from '../../i18n/arena.de';
import { dayMonth, num } from '../../i18n/format';
import { Switch } from '../components/base';
import { GlutCoin } from '../components/Funken';
import { RankCrest, tierColor } from './Crest';
import { ArenaTop, Avatar, BotChip, css, Hollow } from './parts';

/** The server's table of this week, and once a week the final result of the last one. */
function useServerLeague(on: boolean) {
  const id = account.value?.id;
  const [board, setBoard] = useState<LeagueBoard>();
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!id || !on) return setBoard(undefined);
    let live = true;
    void fetchLeague('current').then((answer) => live && setBoard(answer.ok ? answer : undefined));
    void fetchLeague('previous').then((answer) => {
      if (!answer.ok || !answer.me) return;
      if (arenaLeagueRows.peek().find((r) => r.id === answer.week)?.server) return;
      const { place, pushups } = answer.me;
      void saveLeagueServerResult(answer.week, answer.league, { place, size: answer.total, reps: pushups, funken: leagueReward(place, answer.total, pushups) });
    });
    return () => {
      live = false;
    };
  }, [id, on, round]);
  return { board, reload: () => setRound((r) => r + 1) };
}

function tableOf(board: LeagueBoard | undefined): LeagueTable | undefined {
  if (!board?.participating) return currentLeague();
  const mine = board.entries.find((e) => e.me)?.id ?? 'me';
  return rankLeague(
    board.week,
    board.league,
    board.entries.map((e) => ({ id: e.id, name: e.nickname, reps: e.pushups })),
    mine,
    Date.now(),
  );
}

function Rows({ table }: { table: LeagueTable }) {
  const leader = Math.max(1, table.entries[0]?.reps ?? 1);
  return (
    <ol class="ar-table">
      {table.entries.map((e, i) => {
        const bot = e.isBot ? botById(e.id) : undefined;
        const name = e.me ? e.name || text.league.you : e.name;
        return (
          <li key={e.id} class={`${e.me ? 'me ' : ''}${e.place <= 3 && e.reps > 0 ? `m${e.place}` : ''}`} style={css({ '--i': Math.min(i, 12), '--f': e.reps / leader })}>
            <b class="ar-place num">{e.place}</b>
            <Avatar src={bot?.avatar} name={name} seed={e.id} size={38} />
            <span class="grow">
              <span class="ar-table-name">
                <span class="ellipsis">{name}</span>
                {e.isBot && <BotChip />}
              </span>
              <span class="ar-table-bar" aria-hidden="true">
                <i />
              </span>
            </span>
            <strong class="num">{num(e.reps)}</strong>
          </li>
        );
      })}
    </ol>
  );
}

function Rewards() {
  // The amounts come from the same rule that pays them.
  const size = 12;
  const rows: [string, number, string][] = [
    [text.league.first, leagueReward(1, size, 1), 'm1'],
    [text.league.second, leagueReward(2, size, 1), 'm2'],
    [text.league.third, leagueReward(3, size, 1), 'm3'],
    [text.league.upperHalf, leagueReward(4, size, 1), ''],
    [text.league.takePart, leagueReward(size, size, 1), ''],
  ];
  return (
    <section>
      <h2 class="ar-h">{text.league.rewards}</h2>
      <ul class="ar-rewards">
        {rows.map(([label, funken, medal]) => (
          <li key={label} class={medal}>
            <GlutCoin size={medal ? 34 : 26} />
            <strong class="num">{num(funken)}</strong>
            <span>{label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Past() {
  const results = arenaLeagueResults.value.slice(0, 6);
  if (!results.length) return null;
  return (
    <section>
      <h2 class="ar-h">{text.league.past}</h2>
      <ul class="ar-past">
        {results.map((r) => {
          const days = weekDays(r.weekKey);
          return (
            <li key={r.weekKey}>
              <RankCrest tier={r.tier} size={34} />
              <span class="grow">
                <strong class="num">
                  {dayMonth(days.start)} bis {dayMonth(days.end)}
                </strong>
                <span class="num">{text.league.pastLine(r.place, r.size, r.reps)}</span>
              </span>
              <span class="ar-past-pay num">
                <GlutCoin size={18} />
                {num(r.funken)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function LeagueView() {
  void arenaLeagueRows.value;
  void appData.value.sets;
  const optIn = arenaProfile.value.leagueOptIn;
  const named = !!arenaProfile.value.nickname;
  const { board, reload } = useServerLeague(optIn);
  const table = optIn ? tableOf(board) : undefined;
  const tierKey = table?.tier ?? arenaRank.value.step.tier.key;
  const tier = TIERS.find((t) => t.key === tierKey)!;
  const ends = table?.endsInMs ?? Math.max(0, weekSpan(isoWeekKey(today.value)).endMs - Date.now());
  const days = Math.floor(ends / 86_400_000);
  const hours = Math.floor((ends % 86_400_000) / 3_600_000);

  const toggle = async (on: boolean) => {
    await setLeagueOptIn(on);
    if (account.peek()) {
      await setLeagueParticipation(on);
      reload();
    }
  };

  return (
    <div class="ar-profile" style={css({ '--metal': tierColor(tierKey) })}>
      <ArenaTop title={text.nav.league} />
      <section class="ar-banner">
        <RankCrest tier={tierKey} size={104} shine={optIn} dim={!optIn} />
        <div>
          <h2>{text.league.leagueOf(tier.name)}</h2>
          <p class="num">{ends > 0 ? text.league.endsIn(text.league.left(days, hours)) : text.league.over}</p>
        </div>
      </section>

      <div class="ar-optin">
        <Switch label={text.league.join} hint={text.league.joinHint} checked={optIn} onChange={(on) => void toggle(on)} />
      </div>

      {!optIn ? (
        <Hollow art={<RankCrest tier={tierKey} size={96} dim />} title={text.league.offTitle}>
          {text.league.off}
        </Hollow>
      ) : !table ? null : (
        <section>
          <p class="ar-source small muted">{table.source === 'server' ? text.league.online : text.league.local}</p>
          {!named && account.value && (
            <a class="ar-hint" href={href('arena', { view: 'name' })}>
              {text.league.needName}
            </a>
          )}
          {table.entries.length ? <Rows table={table} /> : <p class="ar-hint">{text.league.empty}</p>}
        </section>
      )}

      <Rewards />
      <Past />
    </div>
  );
}
