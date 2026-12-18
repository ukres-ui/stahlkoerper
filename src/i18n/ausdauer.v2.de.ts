/** Texts of the endurance pages in Version 2 "Tinte": overview, "Meine Reise" and the year map. Older wording stays in cardio.de.ts. */
import { fixed, num } from './format';

export const ausdauerV2 = {
  title: 'Ausdauer',
  go: 'Start',
  tools: 'Werkzeuge',
  learnWhere: (week: number, session: number) => `Woche ${week}, Einheit ${session} von 3`,
  learnPath: 'Lernweg ansehen',
  learnGo: 'Los',

  /** The one line on the overview that leads to "Meine Reise". */
  tripRow: {
    label: 'Meine Reise',
    to: (name: string, left: string) => `Noch ${left} bis ${name}`,
    arrived: (name: string) => `Angekommen in ${name}`,
    none: 'Wohin willst du?',
    noneSub: 'Plane eine Reise zu einem Ziel, das du dir aussuchst.',
  },

  recentSub: (day: string, time: string) => `${day}, ${time}`,
  openMap: 'Karte ansehen',
  stats: { elevation: 'Höhenmeter', speed: 'Tempo (km/h)', pace: 'Tempo (min/km)' },
};

/** "Meine Reise" as a page of its own. */
export const reiseV2 = {
  title: 'Meine Reise',
  back: 'Zurück',
  /** Unit and goal under the big number of kilometres that are left. */
  leftTo: (name: string) => `km noch bis ${name}`,
  stage: (n: number, total: number) => `Etappe ${n} von ${total}`,
  stageName: (from: string, to: string) => `${from} bis ${to}`,
  of: (done: string, total: string) => `${done} von ${total}`,
  nextPlace: (name: string, distance: string) => `Nächster Ort: ${name}, in ${distance}.`,
  nextGoal: (name: string, distance: string) => `Bis ${name} sind es noch ${distance}.`,
  empty: 'Wohin willst du?',
  emptyKicker: 'Noch keine Reise',

  stops: 'Etappen',
  start: 'Start',
  goal: 'Ziel',
  inKm: (distance: string) => `in ${distance}`,
  earlier: (n: number) => (n === 1 ? 'eine frühere Etappe' : `${num(n)} frühere Etappen`),
  later: (n: number) => (n === 1 ? 'und eine weitere Etappe' : `und ${num(n)} weitere Etappen`),
  fewer: 'Weniger zeigen',

  mapRow: 'Karte ansehen',
  mapRowSub: 'Zoomen und Orte lesen',
  yearRow: (year: number) => `Jahreskarte ${year}`,
  yearRowSub: (km: number) => `${num(km)} km auf Reisen in diesem Jahr`,
  newRow: 'Neues Ziel',
  newRowSub: 'Eine andere Reise beginnen',
  endRow: 'Reise beenden',
  endRowSub: 'Deine Aufzeichnungen bleiben erhalten',

  doneTitle: 'Schon angekommen',
  arrivedKicker: 'Am Ziel',
  mapSheet: 'Karte',
  yearSheet: (year: number) => `Jahreskarte ${year}`,
  yearEmpty: (year: number) => `In ${year} hast du noch keinen Reise-Kilometer gesammelt.`,
  ideasHint: 'Sortiert von nah nach weit.',
  /** Kilometres shown in a sentence. */
  kmWord: (km: number, digits = 0) => `${fixed(km, digits)} km`,
};

/** The year map: one thin line, the stops reached, the kilometres of the year. */
export const jahreskarte = {
  unit: (year: number) => `km in ${year}`,
  farthest: (name: string) => `Weitester Ort: ${name}`,
  start: 'Start',
  label: (km: number, year: number, farthest?: string) => `Jahreskarte ${year}: ${num(km)} Kilometer auf Reisen${farthest ? `, weitester Ort ${farthest}` : ''}`,
};
