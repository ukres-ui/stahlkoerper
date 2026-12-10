/** What the dragon screens show, read from the signals. Call it while rendering. */
import { appData, derived, profile } from '../../data/store';
import { earnedChests, openedChests } from '../../domain/loot';
import { growth, moodOf, readPet } from '../../domain/pet';
import { pet as text } from '../../i18n/pet.de';

export function petModel() {
  const d = derived.value;
  const log = profile.value.shop?.log ?? [];
  const stored = readPet(log);
  const grow = growth(d.xp.entries, stored.seen);
  const restDay =
    d.todayPlan.type === 'rest' || d.todayPlan.type === 'mobility' || appData.value.checkins.some((c) => c.day === d.today && c.kind === 'rest');
  const mood = moodOf({ stage: grow.stage, trainedToday: d.trainedToday, restDay, missed: d.missed, hour: new Date().getHours() });
  const name = stored.name ?? text.unnamed(grow.stage);
  const moodLine = mood === 'egg' && d.trainedToday ? text.mood.eggWarm() : text.mood[mood](name);
  const opened = openedChests(log);
  // The greeting first, then newest first: today's chest is the one the player is looking for.
  const closed = earnedChests(d.xp.entries, d.today)
    .filter((c) => !opened.has(c.id))
    .reverse();
  const chests = [...closed.filter((c) => c.kind === 'welcome'), ...closed.filter((c) => c.kind !== 'welcome')];
  return { d, grow, mood, moodLine, name, named: !!stored.name, chests };
}

export type PetModel = ReturnType<typeof petModel>;

export const dragonArt = (stage: number) => `${import.meta.env.BASE_URL}art/pet/dragon-${stage}.webp`;
