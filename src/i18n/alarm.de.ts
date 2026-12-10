/** German texts of the alarm clock. */
import type { Challenge } from '../domain/alarm';
import { diffDays, toDayKey } from '../domain/dates';
import type { Weekday } from '../domain/types';
import { longDay, plural, WEEKDAYS_LONG, WEEKDAYS_SHORT } from './format';

export const alarmText = {
  title: 'Wecker',

  heroEmptyTitle: 'Noch kein Wecker',
  heroEmpty: 'Er hört erst auf, wenn die Kamera deine Liegestütze gezählt hat.',
  heroOff: 'Alle Wecker sind aus.',
  create: 'Wecker stellen',
  add: 'Neuer Wecker',
  arm: 'Nachttisch-Modus starten',
  armHint: 'Abends antippen. Dann bleibt die App offen und weckt dich.',

  honestTitle: 'So klingelt er wirklich',
  honest: [
    'Er klingelt nur, solange die App offen ist. Ist sie zu oder das iPhone gesperrt, kann eine Web-App nicht klingeln.',
    'Abends den Nachttisch-Modus starten, Ladekabel dran, Lautstärke hochdrehen, App offen lassen.',
    'Stell zusätzlich den normalen iPhone-Wecker, bis du diesem hier vertraust.',
  ],
  test: 'Testklingeln',
  calendar: 'Für Kalender',
  calendarHint: 'Die Kalender-Datei ist die Reserve: Dein iPhone-Kalender gibt zur Weckzeit einen kurzen Hinweiston, auch wenn die App zu ist.',
  calendarTitle: 'Aufstehen! (Stahlkörper-Wecker)',
  calendarBody: 'Reserve-Erinnerung zum Wecker in Stahlkörper.',
  calendarNone: 'Kein eingeschalteter Wecker für den Kalender.',

  armedLeftover: (time: string) => `Der Nachttisch-Modus wurde beendet. Der Wecker um ${time} hat nicht geklingelt.`,
  ringingLeftover: (time: string) => `Der Wecker um ${time} wurde nicht richtig ausgeschaltet. Deine Morgen-Serie beginnt neu.`,
  missed: (time: string) => `Verpasst: ${time}. Die App war zu lange nicht im Vordergrund.`,
  slept: (time: string) => `Der Wecker um ${time} hat 15 Minuten geklingelt, ohne dass jemand reagiert hat.`,
  gotIt: 'Verstanden',

  streak: (n: number) => (n === 1 ? '1 Morgen am Stück' : `${n} Morgen am Stück`),
  streakHint: 'Jeder Morgen, an dem du die Aufgabe schaffst, zählt.',

  editNew: 'Neuer Wecker',
  editOld: 'Wecker ändern',
  time: 'Weckzeit',
  repeat: 'Wiederholen',
  repeatNone: 'Kein Tag gewählt: klingelt nur einmal.',
  challenge: 'Zum Ausschalten',
  challenges: { pushups: 'Liegestütze', squats: 'Kniebeugen', math: 'Rechnen' } satisfies Record<Challenge, string>,
  amount: { pushups: 'Wie viele Liegestütze', squats: 'Wie viele Kniebeugen', math: 'Wie viele Aufgaben' } satisfies Record<Challenge, string>,
  snooze: 'Schlummern (je 5 Minuten)',
  snoozeOff: 'Aus',
  save: 'Speichern',
  remove: 'Wecker löschen',
  saved: (until: string) => `Gestellt. Klingelt ${until.replace(/\.$/, '')}.`,
  switchLabel: (time: string) => `Wecker ${time} an`,

  task: (n: number, kind: Challenge) =>
    kind === 'pushups' ? plural(n, 'Liegestütz', 'Liegestütze') : kind === 'squats' ? plural(n, 'Kniebeuge', 'Kniebeugen') : plural(n, 'Rechenaufgabe', 'Rechenaufgaben'),

  // Night
  ringsAt: (time: string) => `Klingelt um ${time}`,
  snoozing: (time: string) => `Schlummert. Klingelt wieder um ${time}.`,
  readySound: 'Ton ist an',
  readySoundTip: 'Wenn du gerade nichts gehört hast: Lautstärke hochdrehen.',
  readyWake: 'Bildschirm bleibt an',
  noWake: 'Bildschirm könnte ausgehen',
  noWakeTip: 'Stell unter Einstellungen, Anzeige & Helligkeit, die automatische Sperre auf „Nie“.',
  readyCamera: 'Kamera erlaubt',
  noCamera: 'Kamera nicht verfügbar',
  noCameraTip: 'Morgen früh wird dann gerechnet.',
  checkingCamera: 'Kamera wird geprüft',
  plug: 'Ladekabel anschließen',
  charging: (percent: number) => `Lädt, Akku ${percent} %`,
  battery: (percent: number) => `Akku ${percent} %. Ladekabel anschließen!`,
  soundCheck: 'Ton prüfen',
  dimHint: 'Display-Helligkeit ganz runter, dann stört es nicht.',
  holdOff: 'Halten zum Ausschalten',
  wasAway: (minutes: number) => `Die App war ${plural(minutes, 'Minute', 'Minuten')} im Hintergrund. Dort kann sie nicht klingeln.`,

  // Ringing
  up: 'Aufstehen!',
  testRing: 'Probealarm',
  untilQuiet: (task: string) => `${task}, dann ist Ruhe.`,
  stillNeeded: (task: string) => `Noch ${task}.`,
  start: { pushups: 'Liegestütze starten', squats: 'Kniebeugen starten', math: 'Aufgaben starten' } satisfies Record<Challenge, string>,
  snoozeButton: (left: number) => `5 Minuten schlummern (noch ${left}×)`,
  tapForSound: 'Antippen, damit man den Wecker hört',
  mathBecauseCamera: 'Kamera geht nicht? Rechnen',
  sick: 'Krank oder verletzt? Rechnen statt Sport',
  endTest: 'Test beenden',

  // Camera
  camReady: 'Ich bin in Position',
  camFailure: 'Geh zurück, dann kannst du stattdessen rechnen.',
  camStalled: 'Noch nichts gezählt. Ganz ins Bild, seitlich zum Handy, richtig tief runter.',
  camGoal: (n: number) => `Noch ${plural(n, 'Liegestütz', 'Liegestütze')}`,
  camOf: (goal: number) => `von ${goal}`,
  camGo: 'Los! Jeder schiebt die Sonne höher.',
  camNudge: 'Weiter! Die Sonne wartet.',
  camGiveUp: 'Kamera sieht mich nicht: rechnen',

  // Math
  mathTitle: 'Rechne dich wach',
  mathProgress: (done: number, goal: number) => `${done} von ${goal} richtig`,
  mathWrong: 'Falsch. Neue Aufgabe.',
  mathDelete: 'Letzte Ziffer löschen',
  mathOk: 'Prüfen',
  backToRing: 'Zurück',

  // Morning
  morning: 'Guten Morgen',
  testDone: 'Test geschafft',
  upAt: (time: string) => `Seit ${time} bist du wach.`,
  savedReps: (task: string, xp: number) => (xp > 0 ? `${task} gespeichert, +${xp} XP.` : `${task} gespeichert.`),
  solved: (task: string) => `${task} gelöst.`,
  suns: 'Deine letzten sieben Morgen',
  done: 'Fertig',
  keepArmed: (time: string) => `Für ${time} scharf lassen`,

  guardTitle: 'Wecker ausschalten?',
  guardText: 'Wenn du die Seite verlässt, klingelt er nicht.',
  guardYes: 'Ausschalten',
  guardRinging: 'Erst die Aufgabe, dann darfst du weg.',

  cardInviteTitle: 'Liegestütz-Wecker',
  cardInvite: 'Aus geht er erst nach Liegestützen.',
  cardNext: (time: string) => `Wecker ${time}`,
  cardSub: (day: string, task: string) => `${day}, ${task}`,
};

/** "Mo bis Fr", "jeden Tag", "einmal", ... */
export function daysText(days: readonly Weekday[]): string {
  const key = [...days].sort().join('');
  if (!key) return 'Einmal';
  if (key === '0123456') return 'Jeden Tag';
  if (key === '01234') return 'Mo bis Fr';
  if (key === '56') return 'Wochenende';
  return [...days].sort().map((d) => WEEKDAYS_SHORT[d]).join(', ');
}

export const weekdayName = (d: Weekday) => WEEKDAYS_LONG[d];

export function dayWord(at: number, now: number): string {
  const ahead = diffDays(toDayKey(now), toDayKey(at));
  if (ahead === 0) return 'Heute';
  if (ahead === 1) return 'Morgen';
  return longDay(at).split(',')[0]!;
}

export function untilText(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return `in ${plural(Math.round(hours / 24), 'Tag', 'Tagen')}`;
  return hours ? `in ${hours} Std. ${minutes % 60} Min.` : `in ${minutes} Min.`;
}
