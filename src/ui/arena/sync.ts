/** Keeps league week, nickname and league switch in step when the arena opens. */
import { useEffect } from 'preact/hooks';
import { arenaProfile, ensureLeagueWeek, setNickname } from '../../data/arena';
import { account } from '../../data/account';
import { appData } from '../../data/store';
import { pushupsInWeek } from '../../domain/arena/league';
import { refreshArena as refreshServer, setLeagueParticipation, setNickname as setServerNickname, reportWeekPushups } from '../../services/arena-net';

async function syncPlayer() {
  const server = await refreshServer();
  if (!server.ok) return;
  const local = arenaProfile.peek();
  // A name chosen without connection is handed in now; a new phone takes over the name from the server.
  if (!server.nickname && local.nickname) await setServerNickname(local.nickname);
  else if (server.nickname && !local.nickname) await setNickname(server.nickname);
  if (server.league !== local.leagueOptIn) await setLeagueParticipation(local.leagueOptIn);
  if (!local.leagueOptIn) return;
  // Training push-ups reach the league here. Sending only what the server is missing makes repeating it harmless.
  const missing = pushupsInWeek(appData.peek().sets, server.week) - server.weekPushups;
  if (missing > 0) await reportWeekPushups(missing);
}

export function useArenaSync() {
  const id = account.value?.id;
  useEffect(() => {
    void ensureLeagueWeek().catch(() => undefined);
  }, []);
  useEffect(() => {
    if (id) void syncPlayer().catch(() => undefined);
  }, [id]);
}
