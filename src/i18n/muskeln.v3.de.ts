/** Texts of the muscle map and of the progress page with colour by meaning (version 2, wave C). */
import { diffDays } from '../domain/dates';
import type { DayKey } from '../domain/types';

/** "Heute", "gestern", "vor 4 Tagen", "vor 3 Wochen", "vor 2 Monaten", or that it never happened. */
function lastTrained(last: DayKey | undefined, today: DayKey): string {
  if (!last) return 'Noch nie trainiert';
  const days = Math.max(0, diffDays(last, today));
  if (days === 0) return 'Zuletzt heute';
  if (days === 1) return 'Zuletzt gestern';
  if (days < 14) return `Zuletzt vor ${days} Tagen`;
  if (days < 60) return `Zuletzt vor ${Math.round(days / 7)} Wochen`;
  return `Zuletzt vor ${Math.round(days / 30)} Monaten`;
}

export const muskelnV3 = {
  /** Names of the five warm steps (level 0 to 4). */
  heat: ['kalt', 'kühl', 'warm', 'heiß', 'am heißesten'] as const,
  never: 'noch nie dran',
  lastTrained,
  key: {
    title: 'So liest du die Karte',
    sub: 'Sätze in den letzten 7 Tagen',
    cold: 'kalt',
    hot: 'heiß',
    /** Under the five blocks: how many sets make a step. */
    steps: ['0', '1 bis 3', '4 bis 7', '8 bis 11', 'ab 12'] as const,
    never: 'noch nie trainiert',
    weak: 'kommt zu kurz',
    explain: 'Blau heißt: diese Woche nicht dran. Je mehr Sätze, desto wärmer, ganz oben ist es rot.',
  },
  focusTitle: 'Diese Woche',
  coldTitle: 'Noch kalt',
  listTitle: 'Alle Muskeln',
  listSub: 'Sätze in 7 Tagen',
  detailExercises: 'Übungen dafür',
  cardKey: 'kalt bis heiß',
  cardCold: 'Diese Woche war noch nichts dran, die Muskeln kühlen ab.',
  cardEmpty: 'Noch alles grau. Nach dem ersten Satz kommt Farbe rein.',
  card: {
    title: 'Deine Muskeln',
    open: 'In 3D drehen',
  },
};

export const fortschrittV3 = {
  numbers: 'Deine Zahlen',
  more: 'Im Detail',
  figs: {
    record: 'Rekord am Stück',
    total: 'Liegestütze gesamt',
    streak: 'Tage in Folge',
    week: 'Liegestütze diese Woche',
  },
  groups: {
    strength: 'Kraft',
    days: 'Trainingstage',
    muscles: 'Muskeln',
    endurance: 'Ausdauer',
    body: 'Körper',
    food: 'Essen',
    xp: 'Erfahrung',
  },
  /** Under the small body map: the same warm colours as the muscle page. */
  mapKey: { less: 'wenig', more: 'viel' },
  badgeCount: (won: number, total: number) => `${won} von ${total}`,
};
