/** German texts of the week, month and year reports. Kept apart from de.ts on purpose. */
import type { PeriodKind } from '../domain/report';
import { dayMonth, longDay, month as monthName, num, plural } from './format';

type ByKind = Record<PeriodKind, string>;

/** Screen texts of the report sheet, the Progress button and the Home banners. */
export const rep = {
  title: 'Bericht',
  open: 'Berichte',
  openHint: 'Wochen-, Monats- und Jahresberichte ansehen',
  kinds: { week: 'Woche', month: 'Monat', year: 'Jahr' } as ByKind,
  kindLabel: 'Zeitraum wählen',
  prev: { week: 'Vorherige Woche', month: 'Voriger Monat', year: 'Voriges Jahr' } as ByKind,
  next: { week: 'Nächste Woche', month: 'Nächster Monat', year: 'Nächstes Jahr' } as ByKind,
  nextIsNow: 'Das ist der aktuelle Zeitraum',
  nowTag: 'bisher',
  nowHint: { week: 'Diese Woche bisher', month: 'Dieser Monat bisher', year: 'Dieses Jahr bisher' } as ByKind,
  weekTitle: (week: number) => `KW ${week}`,
  weekRange: (from: string, to: string) => `${from} bis ${to}`,
  yearRange: (year: number) => `Januar bis Dezember ${year}`,
  monthRange: (days: number) => plural(days, 'Tag', 'Tage'),

  /** What a delta chip compares with. */
  vs: {
    week: 'in der Vorwoche',
    month: 'im Vormonat',
    year: 'im Vorjahr',
  } as ByKind,
  vsPartial: {
    week: 'im gleichen Zeitraum der Vorwoche',
    month: 'im gleichen Zeitraum des Vormonats',
    year: 'im gleichen Zeitraum des Vorjahres',
  } as ByKind,
  deltaUp: (text: string, vs: string) => `${text} mehr als ${vs}`,
  deltaDown: (text: string, vs: string) => `${text} weniger als ${vs}`,
  deltaFlat: (vs: string) => `So viel wie ${vs}`,
  noCompare: 'Kein Vergleich möglich, davor gibt es noch keine Einträge.',

  hero: {
    pushups: 'Liegestütze',
    minutes: 'Minuten aktiv',
    xp: 'XP',
  },
  against: {
    week: 'gegenüber der Vorwoche',
    month: 'gegenüber dem Vormonat',
    year: 'gegenüber dem Vorjahr',
  } as ByKind,
  againstPartial: {
    week: 'gegenüber den gleichen Tagen der Vorwoche',
    month: 'gegenüber den gleichen Tagen des Vormonats',
    year: 'gegenüber den gleichen Tagen des Vorjahres',
  } as ByKind,
  heroSub: {
    week: 'in dieser Woche',
    month: 'in diesem Monat',
    year: 'in diesem Jahr',
  } as ByKind,

  tiles: {
    sessions: 'Einheiten',
    days: 'Trainingstage',
    planned: (done: number, planned: number) => `${num(done)} von ${num(planned)} geplanten geschafft`,
    minutes: 'Minuten aktiv',
    kcal: 'kcal verbrannt',
    bestSet: 'Bester Satz',
    pushups: 'Liegestütze',
    km: 'Kilometer',
    xp: 'XP gesammelt',
  },

  chart: {
    title: 'Verlauf',
    metric: 'Anzeigen',
    metrics: { pushups: 'Liegestütze', minutes: 'Minuten', xp: 'XP', km: 'km' },
    unit: { pushups: 'Liegestütze', minutes: 'Minuten', xp: 'XP', km: 'km' },
    best: 'Bestwert',
    summary: (title: string, total: string, best: string) =>
      `${title}: insgesamt ${total}, höchster Wert ${best}. Mit den Pfeiltasten durchgehen.`,
    sum: 'Summe',
    per: { day: 'pro Tag', month: 'pro Monat' },
    tableDay: 'Tag',
    tableMonth: 'Monat',
    future: 'noch nicht',
    none: 'nichts',
    hint: 'Tippe auf einen Balken für den genauen Wert.',
    empty: 'In diesem Zeitraum gibt es nichts zu zeigen.',
  },

  sections: {
    training: 'Training',
    endurance: 'Ausdauer',
    food: 'Essen',
    water: 'Wasser',
    body: 'Körper',
    progress: 'Fortschritt',
    highlights: 'Auffällig',
  },

  training: {
    rpe: 'Anstrengung (RPE), Schnitt',
    camera: 'Saubere Wiederholungen (Kamera)',
    cameraOf: (valid: number, total: number) => `${num(valid)} von ${num(total)}`,
    records: (n: number) => (n === 1 ? 'Ein neuer Rekord' : `${n} neue Rekorde`),
    recordLine: (reps: number, previous: number) => `Rekord am Stück: ${num(reps)} (vorher ${num(previous)})`,
    checkinsLabel: 'Ruhetage abgehakt',
    setsLabel: 'Sätze',
  },
  endurance: {
    runs: 'Läufe',
    walks: 'Spaziergänge',
    rides: 'Radfahrten',
    other: 'Sonstiges',
    minutes: 'Minuten',
    km: 'Kilometer',
    bestPaceKm: 'Schnellster Kilometer',
    bestPaceRun: 'Bestes Lauftempo',
    none: 'Keine Ausdauer-Einheit in diesem Zeitraum.',
  },
  food: {
    days: 'Tage eingetragen',
    daysOf: (n: number, of: number) => `${num(n)} von ${num(of)}`,
    kcal: 'Kalorien pro Tag, Schnitt',
    protein: 'Eiweiß pro Tag, Schnitt',
    target: (value: string) => `Ziel ${value}`,
    none: 'Kein Essen eingetragen.',
  },
  water: {
    avg: 'Wasser pro Tag, Schnitt',
    goalDays: 'Tage mit erreichtem Tagesziel',
    target: (value: string) => `Ziel ${value}`,
    targetLast: (value: string) => `Ziel zuletzt ${value}`,
    none: 'Kein Wasser eingetragen.',
  },
  body: {
    weight: 'Gewicht',
    arrow: (first: string, last: string) => `${first} auf ${last}`,
    single: 'Nur eine Messung in diesem Zeitraum.',
    change: 'Veränderung',
    none: 'Kein Gewicht eingetragen.',
  },
  progress: {
    xp: 'XP gesammelt',
    level: 'Level am Ende',
    levelUp: (n: number) => `+${n}`,
    streakLongest: 'Längste Serie',
    streakNow: 'Serie am Ende',
    streakNowCurrent: 'Serie aktuell',
    days: (n: number) => plural(n, 'Tag', 'Tage'),
    badges: 'Neue Abzeichen',
    quests: 'Tagesquests',
    challenges: 'Wochen-Herausforderungen',
    bestDay: 'Bester Tag',
    bestDayLine: (day: string, xp: number) => `${day}, ${num(xp)} XP`,
  },

  empty: {
    future: { title: 'Noch nicht dran', text: 'Dieser Zeitraum liegt in der Zukunft.' },
    beforeData: {
      title: 'Noch keine Daten',
      text: 'Hier hast du noch nichts aufgezeichnet. Ab deinem ersten Eintrag füllt sich der Bericht von selbst.',
    },
    empty: {
      title: 'Nichts eingetragen',
      text: 'In diesem Zeitraum gibt es keine Einträge. Gönn dir ruhig mal eine Pause, der nächste Bericht kommt bestimmt.',
    },
  },

  share: 'Als Bild teilen',
  shareTitle: { week: 'Wochenbericht', month: 'Monatsbericht', year: 'Jahresbericht' } as ByKind,

  banner: {
    month: 'Dein Monatsbericht ist da',
    year: 'Dein Jahresbericht ist da',
    sub: (period: string) => `Rückblick auf ${period}`,
    open: 'Ansehen',
    dismiss: 'Ausblenden',
  },
};

/** Highlight sentences. Every function gets only numbers the data really shows. */
export const highlightTexts = {
  record: (reps: number, previous: number) =>
    `Neuer Rekord am Stück: ${num(reps)} Liegestütze, ${num(reps - previous)} mehr als vorher.`,
  improve: (what: string, pct: number, value: number, previous: number, digits: number, vs: string) =>
    `${what}: ${num(Math.round(pct))} % mehr als ${vs} (${num(value, digits)} statt ${num(previous, digits)}).`,
  consistencyAll: (n: number) => `Alle ${num(n)} geplanten Trainingstage geschafft. Stark!`,
  consistencyMost: (done: number, planned: number) =>
    `${num(done)} von ${num(planned)} geplanten Trainingstagen geschafft. Das ist richtig solide.`,
  streak: (n: number) => `Deine Serie hat ${plural(n, 'Tag', 'Tage')} in Folge erreicht.`,
  level: (end: number, gained: number) =>
    gained === 1 ? `Level ${num(end)} erreicht.` : `${num(gained)} Level aufgestiegen, bis Level ${num(end)}.`,
  badges: (n: number) => (n === 1 ? 'Ein neues Abzeichen freigeschaltet.' : `${num(n)} neue Abzeichen freigeschaltet.`),
  quests: (n: number) => `${plural(n, 'Tagesquest', 'Tagesquests')} erledigt.`,
  weight: (first: number, last: number, delta: number) =>
    `Dein Gewicht ging von ${num(first, 1)} auf ${num(last, 1)} kg (${delta > 0 ? '+' : '−'}${num(Math.abs(delta), 1)} kg).`,
  logging: (days: number, of: number) => `Du hast an ${num(days)} von ${num(of)} Tagen Essen eingetragen.`,
  bestDay: (day: string, pushups: number, minutes: number, xp: number) => {
    const parts: string[] = [];
    if (pushups > 0) parts.push(`${plural(pushups, 'Liegestütz', 'Liegestützen')}`);
    if (minutes > 0) parts.push(`${plural(minutes, 'Minute', 'Minuten')} aktiv`);
    if (!parts.length) parts.push(`${num(xp)} XP`);
    return `Dein stärkster Tag war ${longDay(day)} mit ${parts.join(' und ')}.`;
  },
  summary: (days: number, minutes: number) =>
    minutes > 0
      ? `An ${plural(days, 'Tag', 'Tagen')} bewegt, zusammen ${num(minutes)} Minuten aktiv.`
      : `An ${plural(days, 'Tag', 'Tagen')} trainiert.`,
  hintProtein: (avg: number, target: number) =>
    `Eiweiß lag im Schnitt bei ${num(avg)} g, dein Ziel sind ${num(target)} g. Mit etwas mehr Eiweiß kommen deine Muskeln besser hinterher.`,
  hintWater: (avgMl: number, goalMl: number) =>
    `Beim Trinken ist noch Luft: im Schnitt ${num(avgMl / 1000, 1)} Liter, dein Ziel sind ${num(goalMl / 1000, 1)} Liter.`,
  hintEndurance: () => 'Ausdauer kam in diesem Zeitraum nicht vor. Eine lockere Runde hält Herz und Kreislauf fit.',
  hintRest: () =>
    'Du warst fast jeden Tag dran. Plane bewusst einen Ruhetag ein, dann kommen deine Muskeln besser hinterher.',
  /** Names used inside the "improve" sentence. */
  what: {
    pushups: 'Liegestütze',
    minutes: 'Aktive Minuten',
    km: 'Kilometer',
    sessions: 'Einheiten',
    activeDays: 'Trainingstage',
    xp: 'XP',
  },
};

/** Title and subtitle of a period, e.g. "KW 49" with "1. Dez. bis 7. Dez.". */
export function periodTexts(
  kind: PeriodKind,
  start: string,
  end: string,
  isoWeek: number,
  year: number,
): { title: string; sub: string } {
  if (kind === 'week') return { title: rep.weekTitle(isoWeek), sub: rep.weekRange(dayMonth(start), dayMonth(end)) };
  if (kind === 'month') return { title: monthName(start), sub: rep.monthRange(Number(end.slice(8, 10))) };
  return { title: String(year), sub: rep.yearRange(year) };
}
