/** Texts of the practice screens (one exercise at a time). Camera and program texts live in coach.de.ts. */
import { plural } from './format';

export const practice = {
  /* ---------- plan and countdown ---------- */
  startNowShort: 'Sofort los',
  autoStart: (s: number) => `Es geht in ${plural(s, 'Sekunde', 'Sekunden')} von selbst los`,
  startCamera: 'Kamera starten',
  perSide: 'je Seite',
  side: { left: 'Linke Seite', right: 'Rechte Seite' },
  /* ---------- camera setup ---------- */
  cameraSees: 'So soll die Kamera dich sehen',
  turnPhone: 'Leg das Handy quer, dann passt du ganz ins Bild.',
  jumpIn: 'Jetzt starten',
  /* ---------- during a set ---------- */
  of: (target: string) => `von ${target}`,
  goal: (text: string) => `Ziel: ${text}`,
  goalDone: 'Ziel geschafft',
  gauge: 'Tiefe',
  addRep: '+1',
  addRepLabel: 'Eine Wiederholung dazuzählen',
  removeRepLabel: 'Eine Wiederholung abziehen',
  noCamera: 'Ohne Kamera weiter',
  tapDone: 'Satz fertig',
  /* ---------- rest ---------- */
  lastSet: (n: number) => `Satz ${n} geschafft`,
  correct: 'Zahl falsch? Hier ändern',
  restSkip: 'Weiter jetzt',
  addTime: '+15 s',
  nothing: 'Nichts gezählt',
  held: (text: string) => `${text} gehalten`,
  form: (percent: number) => `Form ${percent} %`,
  /* ---------- leaving ---------- */
  quitTitle: 'Üben beenden?',
  quitText: 'Deine fertigen Sätze bleiben gespeichert.',
  quitConfirm: 'Beenden',
  quitStay: 'Weitermachen',
  /* ---------- summary ---------- */
  totalHeld: 'in guter Form gehalten',
  totalTime: 'trainiert',
  xp: (n: number) => `+${n} XP`,
  xpLabel: 'XP gesammelt',
  formLabel: 'Saubere Form',
  recordLabel: 'Dein Rekord',
  newRecord: 'Neuer Rekord!',
  longestLabel: 'Längste Strecke',
  setsLabel: 'Deine Sätze',
  setShort: (n: number) => `Satz ${n}`,
  more: 'Noch ein Satz',
  school: 'Übungsschule',
  stored: (n: number) => `${plural(n, 'Satz', 'Sätze')} gespeichert`,
  /* ---------- sheet ---------- */
  sheetTitle: 'Anpassen',
  minus: (label: string) => `${label} weniger`,
  plus: (label: string) => `${label} mehr`,
  counting: 'So zählst du',
  /* ---------- player ---------- */
  cameraSwitch: 'Kamera bei passenden Übungen',
  /* ---------- exercise school ---------- */
  cameraMark: 'Mit Kamera',
  /* ---------- programs ---------- */
  suggested: 'Für dich',
  allPrograms: 'Alle Programme',
  anyGoal: 'Jedes Ziel',
  anyTime: 'Jede Dauer',
  anyLevel: 'Jedes Level',
  stepsWord: (n: number) => plural(n, 'Schritt', 'Schritte'),
  roundsWord: (n: number) => plural(n, 'Runde', 'Runden'),
};
