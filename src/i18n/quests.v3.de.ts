/** Texts of the quests of the second version: the sheet on Heute, the cards, the weekly series. */
import type { Quest, QuestArea, QuestKind, QuestLevel } from '../domain/quest-data';
import { pyramidSteps } from '../domain/quest-pool';
import { SIDE_QUESTS } from '../domain/quest-board';
import { CHAIN_EXTRA_MAX, DAY_DONE_FUNKEN, LEVEL_FUNKEN, MAIN_FUNKEN, SERIES } from '../domain/quest-rewards';
import { GAME } from '../domain/gamification.config';
import { exerciseName } from './exercises.de';
import { focusName } from './dynamic.de';
import { WEEKDAYS_LONG, num, plural } from './format';

const whole = (v: number) => num(Math.floor(v + 1e-9));

export interface KindText {
  title: string;
  /** What exactly there is to do. */
  what: (q: Quest) => string;
  /** How far it is, as one short line. Unset: nothing to count. */
  count?: (q: Quest) => string;
}

const ratio = (q: Quest, unit = '') => `${whole(Math.min(q.progress, q.target))} / ${whole(q.target)}${unit}`;
const minutesOf = (seconds: number) => num(seconds / 60, 1);
/** "1 Minute", "1,5 Minuten" */
const minutesText = (seconds: number) => (seconds === 60 ? '1 Minute' : `${minutesOf(seconds)} Minuten`);

export const kinds: Record<QuestKind, KindText> = {
  pushTotal: { title: 'Liegestütze sammeln', what: (q) => `${num(q.target)} Liegestütze, über den Tag verteilt`, count: (q) => ratio(q) },
  pushLight: { title: 'Lockere Liegestütze', what: (q) => `${num(q.target)} lockere Liegestütze in kleinen Sätzen`, count: (q) => ratio(q) },
  plankTotal: {
    title: 'Plank-Zeit',
    what: (q) => `${minutesText(q.target)} Plank, in Sätzen gesammelt`,
    count: (q) => `${minutesOf(Math.min(q.progress, q.target))} / ${minutesOf(q.target)} min`,
  },
  plankHold: { title: 'Plank am Stück', what: (q) => `${num(q.target)} Sekunden Plank in einem Satz`, count: (q) => ratio(q, ' s') },
  pyramid: {
    title: 'Pyramide',
    what: (q) => `Sätze mit ${pyramidSteps(q.arg?.step ?? 1, q.arg?.height ?? 2).join(' – ')} Wiederholungen, einer nach dem anderen`,
    count: (q) => `Stufe ${whole(Math.min(q.progress, q.target))} von ${whole(q.target)}`,
  },
  tempo: {
    title: 'Tempo-Satz',
    what: (q) => `${num(q.target)} saubere Liegestütze in unter ${num(q.arg?.seconds ?? 60)} Sekunden, von der Kamera gezählt`,
    count: (q) => ratio(q),
  },
  formMaster: {
    title: 'Form-Meister',
    what: (q) => `Ein Kamera-Satz mit mindestens ${num(q.arg?.reps ?? 5)} Wiederholungen und ${num(q.target)} % Form`,
    count: (q) => (q.progress > 0 ? `Beste Form heute: ${num(q.progress)} %` : 'Noch kein Satz'),
  },
  beatWeek: {
    title: 'Schlag deinen Wochentag',
    what: (q) => `${num(q.target)} Liegestütze: dein bester ${WEEKDAYS_LONG[q.arg?.weekday ?? 0]} hatte ${num(q.arg?.reference ?? 0)}`,
    count: (q) => ratio(q),
  },
  weakSpot: {
    title: 'Schwachstelle',
    what: (q) => `${plural(q.target, 'Satz', 'Sätze')} für ${q.arg?.group ? focusName[q.arg.group] : 'einen Muskel'}, da war zuletzt wenig los`,
    count: (q) => ratio(q),
  },
  recordTry: {
    title: 'Rekordjagd',
    what: (q) => `Mehr als ${num(q.arg?.reference ?? 0)} in einem Satz: ein neuer Rekord`,
    count: (q) => `Bester Satz heute: ${num(q.progress)}`,
  },
  moveMinutes: { title: 'In Bewegung', what: (q) => `${num(q.target)} Minuten Bewegung: Training, Laufen, Gehen oder Rad`, count: (q) => ratio(q, ' min') },
  wayKm: {
    title: 'Wegpunkt',
    what: (q) => `${num(q.target, 1)} km laufen, gehen oder Rad fahren`,
    count: (q) => `${num(Math.min(q.progress, q.target), 1)} / ${num(q.target, 1)} km`,
  },
  longSession: { title: 'Lange Einheit', what: (q) => `${num(q.target)} Minuten am Stück unterwegs: Laufen, Gehen oder Rad`, count: (q) => ratio(q, ' min') },
  protein: { title: 'Eiweiß tanken', what: (q) => `${num(q.target)} g Eiweiß essen`, count: (q) => ratio(q, ' g') },
  proteinMeals: {
    title: 'Eiweiß verteilen',
    what: (q) => `In ${num(q.target)} Mahlzeiten je mindestens ${num(q.arg?.portion ?? 15)} g Eiweiß`,
    count: (q) => ratio(q),
  },
  logMeals: { title: 'Mahlzeiten eintragen', what: (q) => `${num(q.target)} Mahlzeiten eintragen`, count: (q) => ratio(q) },
  water: {
    title: 'Genug trinken',
    what: (q) => `${num(q.target / 1000, 2)} Liter trinken`,
    count: (q) => `${num(Math.min(q.progress, q.target) / 1000, 2)} / ${num(q.target / 1000, 2)} l`,
  },
  waterSeries: {
    title: 'Wasser-Serie',
    what: (q) => `${num(q.target)} Mal über den Tag trinken, jedes Mal mindestens ${num(q.arg?.portion ?? 150)} ml`,
    count: (q) => ratio(q),
  },
  newExercise: {
    title: 'Neue Übung',
    what: (q) => {
      const tip = q.arg?.exercise ? `, zum Beispiel ${exerciseName(q.arg.exercise)}` : '';
      return q.target > 1 ? `${plural(q.target, 'Übung', 'Übungen')}, die du noch nie gemacht hast${tip}` : `Eine Übung, die du noch nie gemacht hast${tip}`;
    },
    count: (q) => ratio(q),
  },
  doubleDay: {
    title: 'Doppelschlag',
    what: (q) => `Kraft und Ausdauer am selben Tag: ${plural(q.arg?.sets ?? 1, 'Satz', 'Sätze')} und ${num(q.arg?.minutes ?? 5)} Minuten Bewegung`,
    count: (q) => {
      const [strength, cardio] = [q.parts?.find((p) => p.key === 'strength'), q.parts?.find((p) => p.key === 'cardio')];
      return strength && cardio ? `Kraft ${strength.progress} / ${strength.target} · Ausdauer ${cardio.progress} / ${cardio.target} min` : ratio(q);
    },
  },
  stretch: {
    title: 'Dehnen',
    what: (q) => `${minutesText(q.target)} dehnen`,
    count: (q) => `${minutesOf(Math.min(q.progress, q.target))} / ${minutesOf(q.target)} min`,
  },
  quality: { title: 'Saubere Form', what: () => 'Ein sauberer Kamera-Satz ab 5 Wiederholungen' },
  mobility: { title: 'Beweglich bleiben', what: () => 'Ein Mobility-Training machen oder den Ruhetag abhaken' },
  weigh: { title: 'Auf die Waage', what: () => 'Dein Gewicht eintragen' },
  varietyDay: {
    title: 'Bunter Mix',
    what: (q) => `Übungen aus ${num(q.target)} Bereichen machen, zum Beispiel Push, Core, Beine oder Ausdauer`,
    count: (q) => ratio(q),
  },
  earlyBird: { title: 'Frühstarter', what: (q) => `Am Wochenende vor ${num(q.arg?.hour ?? 11)} Uhr in Bewegung kommen` },
};

export const quests = {
  sheet: 'Tagesquests',
  rowTitle: 'Tagesquests',
  rowMain: (title: string) => `Hauptquest: ${title}`,
  rowAllDone: 'Alles geschafft',
  intro: 'Such dir aus, worauf du Lust hast. Alles ist freiwillig, ein verpasster Tag kostet nichts.',
  summaryWord: 'geschafft',
  mainHead: 'Hauptquest',
  offersHead: 'Zur Auswahl',
  weekHead: 'Diese Woche',
  areas: { kraft: 'Kraft', ausdauer: 'Ausdauer', essen: 'Essen', wasser: 'Wasser', entdecken: 'Entdecken' } as Record<QuestArea, string>,
  levels: { easy: 'Leicht', normal: 'Normal', hard: 'Hart' } as Record<QuestLevel, string>,
  done: 'Geschafft',
  xp: (xp: number) => `+${xp} XP`,
  funken: (n: number) => (n === 1 ? '+1 Funke' : `+${num(n)} Funken`),
  todayEarned: (n: number) => `Heute schon verdient: ${n === 1 ? '1 Funke' : `${num(n)} Funken`}.`,
  /** The line under the list: what a finished day adds, and the chain. */
  dayBonus: (n: number) => `Schaffst du heute alles, gibt es ${num(n)} ${n === 1 ? 'Funke' : 'Funken'} extra.`,
  dayBonusDone: (n: number) => `Alles geschafft: ${num(n)} ${n === 1 ? 'Funke' : 'Funken'} extra.`,
  chain: (days: number) => `Kette: ${plural(days, 'Tag', 'Tage')} in Folge`,
  chainHint: 'Jeder Tag in Folge bringt einen Funken mehr. Ein verpasster Tag setzt nur die Kette zurück, sonst kostet er nichts.',
  series: 'Wochen-Reihe',
  seriesWhat: `Schaffe die Hauptquest an ${SERIES.stages[SERIES.stages.length - 1]} Tagen dieser Woche`,
  seriesStage: (i: number) => `Stufe ${i}`,
  seriesCount: (days: number) => `${Math.min(days, SERIES.stages[SERIES.stages.length - 1]!)} von ${SERIES.stages[SERIES.stages.length - 1]} Tagen geschafft`,
  seriesPays: (stage: number, funken: number) => `Stufe ${stage}: ${funken === 1 ? '1 Funke' : `${funken} Funken`}`,
  seriesDone: 'Reihe geschafft',
  /** The wording of a trip that is running, added to the quest of a distance. */
  journey: (to: string) => `Jeder Kilometer bringt dich weiter nach ${to}`,
  beatWeekTitle: (weekday: number) => `Schlag deinen ${WEEKDAYS_LONG[weekday] ?? 'Tag'}`,
};

/** The title of a quest as shown: most are fixed, "Schlag deinen ..." names the weekday. */
export const titleOf = (q: Quest): string => (q.id === 'beatWeek' && q.arg?.weekday !== undefined ? quests.beatWeekTitle(q.arg.weekday) : kinds[q.id].title);

const wordOf = (n: number) => ['null', 'eine', 'zwei', 'drei', 'vier', 'fünf', 'sechs'][n] ?? String(n);
const funkenOf = (n: number) => (n === 1 ? '1 Funke' : `${n} Funken`);

/** The quest part of the Spielregeln page. The numbers come from the rules themselves, so the text cannot drift. */
export const questRules = {
  title: 'Tagesquests',
  lines: [
    `Jeden Tag gibt es eine Hauptquest und ${wordOf(SIDE_QUESTS.training)} weitere zur Auswahl (an Ruhetagen ${wordOf(SIDE_QUESTS.rest)}). Alles ist freiwillig, ein verpasster Tag kostet nichts.`,
    `Jede geschaffte Quest bringt ${GAME.xp.quest} XP. Dazu gibt es Funken: Leicht ${LEVEL_FUNKEN.easy}, Normal ${LEVEL_FUNKEN.normal}, Hart ${LEVEL_FUNKEN.hard}. Die Hauptquest zahlt ${MAIN_FUNKEN} Funken mehr.`,
    `Schaffst du alle Quests eines Tages, gibt es ${funkenOf(DAY_DONE_FUNKEN)} extra, dazu 1 mehr für jeden Tag in Folge (bis zu ${CHAIN_EXTRA_MAX} mehr).`,
    `Wochen-Reihe: Die Hauptquest an ${SERIES.stages[0]}, ${SERIES.stages[1]} und ${SERIES.stages[2]} Tagen einer Woche bringt ${SERIES.funken[0]}, ${SERIES.funken[1]} und ${SERIES.funken[2]} Funken.`,
  ],
};
