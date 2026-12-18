/** Texts of Version 2 for "Heute" and "Weg zur 100". Older wording stays in de.ts and is used from there where it still fits. */
import { num, plural } from './format';

export const heute = {
  chapter: (n: number, name: string) => `Kapitel ${n} · ${name}`,
  trainingOf: (i: number, n: number) => `Training ${i} von ${n}`,
  start: 'Starten',
  startTest: 'Test starten',
  setsLine: (sets: number, minutes: number) => `${plural(sets, 'Satz', 'Sätze')} · ${minutes} Minuten`,
  minutesLine: (minutes: number) => `${minutes} Minuten`,
  level: (n: number) => `Lv ${n}`,
  levelLabel: (n: number, rank: string) => `Level ${n}, ${rank}`,
  goalsLabel: 'Tagesziele',
  sectionGoals: 'Deine Ziele heute',
  sectionTasks: 'Aufgaben',
  sectionMore: 'Mehr in der App',
  /** Meine Reise on the page. */
  trip: 'Meine Reise',
  tripTo: (name: string, left: string) => `${name} in ${left}`,
  tripArrived: (name: string) => `Angekommen in ${name}`,
  /** The calm list below. */
  questsRow: 'Tagesquests',
  questsOpen: (n: number) => (n === 1 ? 'Noch 1 offen' : `Noch ${n} offen`),
  questsAllDone: 'Alle geschafft',
  questsSheet: 'Tagesquests',
  countRow: 'Liegestütze zählen',
  countSub: 'Kamera, Takt oder Tippen',
  arenaRow: 'Arena',
  arenaSub: (rank: string, elo: string) => `${rank} · ${elo} Elo`,
  muscleRow: 'Deine Muskeln',
  wegRow: 'Weg zur 100',
  wegSub: (record: number, next: number | undefined, left: number) =>
    record <= 0 ? 'Noch kein gezählter Satz' : next ? `Rekord ${num(record)}, Station ${next}: noch ${num(left)}` : `Rekord ${num(record)}, du bist oben`,
  weekGoal: 'Wochenziel',
  weekLeft: (n: number) => (n === 1 ? 'Heute ist der letzte Tag' : `Noch ${n} Tage`),
  /** Daily saying. */
  quote: 'Spruch des Tages',
};

export const weg = {
  title: 'Weg zur 100',
  record: 'dein Rekord',
  recordNone: 'noch kein Rekord',
  next: (station: number) => `Nächste Station: ${station}`,
  nextLeft: (left: number) => (left === 1 ? 'noch 1 saubere Wiederholung' : `noch ${left} saubere Wiederholungen`),
  top: 'Du bist oben',
  topSub: 'Die 100 am Stück sind geschafft. Stark.',
  stations: 'Stationen',
  reached: 'erreicht',
  far: (left: number) => `noch ${left}`,
  start: 'Start',
  summit: 'Gipfel',
  attempt: 'Rekordversuch',
  attemptSub: 'Ein Satz mit Kamera, ausgeruht, so viele saubere wie möglich.',
  hint: 'Eine Station gilt, wenn du so viele saubere Wiederholungen am Stück geschafft hast.',
};
