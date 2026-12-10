/**
 * The arena connection of this phone: the client from arena-client.ts, tied to the logged-in account, plus two
 * signals the screens can watch. No user interface in here.
 *
 * Everything answers "not available" instead of throwing: without an account, without a nickname, without a
 * connection the screens simply fall back to bots.
 */
import { signal } from '@preact/signals';
import { account, syncUrl } from '../data/account';
import type { MatchFormat } from '../domain/arena/types';
import {
  createArenaClient,
  type ArenaAnswer,
  type ArenaServerProfile,
  type BotMatchReport,
  type MatchSearch,
  type RoomEvent,
  type RoomHandle,
  type SearchEvent,
} from './arena-client';

export * from './arena-client';

const client = createArenaClient({ url: () => syncUrl.value, account: () => account.value?.id });

/** The own player as the server knows it. undefined: not asked yet, not logged in, or not reachable. */
export const arenaProfile = signal<ArenaServerProfile | undefined>(undefined);
/** Whether the last request reached the server. undefined before the first one. */
export const arenaReachable = signal<boolean | undefined>(undefined);

let checkedAt = 0;
let checkedFor: string | undefined;
let checking: Promise<ArenaAnswer<ArenaServerProfile>> | undefined;

const browserOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;

/** Takes over what an answer says about the connection and, when it carries one, the fresh profile. */
function note<T>(answer: ArenaAnswer<T>): ArenaAnswer<T> {
  if (answer.ok) {
    arenaReachable.value = true;
    const profile = answer as unknown as Partial<ArenaServerProfile>;
    if (typeof profile.playerId === 'string' && typeof profile.elo === 'number') {
      arenaProfile.value = { ...arenaProfile.value, ...(profile as ArenaServerProfile) };
    }
  } else if (answer.reason === 'offline') {
    arenaReachable.value = false;
  } else if (answer.reason === 'no-account') {
    arenaProfile.value = undefined;
  } else {
    // The server answered, even if with a no.
    arenaReachable.value = true;
  }
  return answer;
}

/** Asks the server for the own player (and so finds out whether the arena is reachable). Several calls share one request. */
export function refreshArena(): Promise<ArenaAnswer<ArenaServerProfile>> {
  const id = account.value?.id;
  if (!id) {
    arenaProfile.value = undefined;
    checkedFor = undefined;
    return Promise.resolve({ ok: false, reason: 'no-account' });
  }
  checking ??= (async () => {
    try {
      const answer = note(await client.profile());
      checkedAt = Date.now();
      checkedFor = id;
      return answer;
    } finally {
      checking = undefined;
    }
  })();
  return checking;
}

/**
 * True when a duel against a real person is possible right now: logged in, nickname chosen, server reachable.
 * Reads signals, so a component that calls it re-renders when the answer changes. It never waits: the first call
 * starts a check in the background and answers false until that came back.
 */
export function arenaOnline(): boolean {
  const id = account.value?.id;
  const profile = arenaProfile.value;
  const reachable = arenaReachable.value;
  if (!id || !browserOnline()) return false;
  if (checkedFor !== id || Date.now() - checkedAt > 60_000) void refreshArena();
  return checkedFor === id && reachable === true && !!profile?.nickname;
}

/** Whether a nickname would be accepted (shape, block list, taken, change once a day). */
export const checkNickname = async (name: string) => note(await client.checkNickname(name));
export const setNickname = async (name: string) => note(await client.setNickname(name));
/** Switches the weekly league on or off for this player. */
export const setLeagueParticipation = async (on: boolean) => note(await client.setLeague(on));

export const fetchWorldRanking = async () => note(await client.world());
export const fetchLeague = async (week: 'current' | 'previous' = 'current') => note(await client.league(week));

/** Reports a finished bot duel so the server Elo (world ranking) and the weekly push-ups follow. */
export const reportBotMatch = async (report: BotMatchReport) => note(await client.reportBotMatch(report));
/** Reports push-ups from normal training for the weekly league. */
export async function reportWeekPushups(count: number) {
  const answer = note(await client.reportPushups(count));
  if (answer.ok && arenaProfile.value) arenaProfile.value = { ...arenaProfile.value, week: answer.week, weekPushups: answer.weekPushups };
  return answer;
}

/** Removes the own player from world ranking and league (the account itself stays). */
export async function deleteArenaPlayer() {
  const answer = note(await client.remove());
  if (answer.ok) {
    arenaProfile.value = undefined;
    checkedFor = undefined;
  }
  return answer;
}

/**
 * Looks for a human opponent. Events: `searching`, then exactly one of `found`, `nobody` (take a bot) or
 * `unavailable`. `elo` is the number the app shows; the server pairs by its own.
 */
export function findMatch(format: MatchFormat, elo: number, onEvent: (event: SearchEvent) => void): MatchSearch {
  if (!account.value?.id || !browserOnline()) {
    // Answer later, like a real search would, so callers can rely on getting the handle first.
    const timer = setTimeout(() => onEvent({ type: 'unavailable', reason: account.value?.id ? 'offline' : 'no-account' }), 0);
    return { cancel: () => clearTimeout(timer) };
  }
  return client.findMatch(format, elo, (event) => {
    if (event.type === 'unavailable' && event.reason === 'offline') arenaReachable.value = false;
    onEvent(event);
  });
}

/** Enters the room of a found duel, see RoomHandle and RoomEvent. After the `end` event the server profile is refreshed. */
export function joinRoom(room: string, onEvent: (event: RoomEvent) => void): RoomHandle {
  return client.joinRoom(room, (event) => {
    if (event.type === 'end') {
      const profile = arenaProfile.value;
      if (profile && event.rated) arenaProfile.value = { ...profile, elo: event.rating.eloAfter, rank: event.rating.rank, games: profile.games + 1 };
      void refreshArena();
    }
    onEvent(event);
  });
}
