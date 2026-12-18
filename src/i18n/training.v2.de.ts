/** Texts of the Version 2 training pages (training overview, exercise school, week plan). */
export const trainingV2 = {
  /* ---------- training overview ---------- */
  start: 'Starten',
  again: 'Nochmal',
  runStart: 'Los geht’s',
  tools: 'Werkzeuge',
  minutes: (n: number) => (n === 1 ? 'etwa 1 Minute' : `etwa ${n} Minuten`),
  wegTitle: 'Weg zur 100',
  wegSub: (record: number, next: number) => (record > 0 ? `Rekord ${record}, Station ${next} ist nah` : 'Zehn Stationen bis zum Gipfel'),
  /* ---------- exercise school ---------- */
  schoolHint: 'Tippen startet die Übung. Das Info-Zeichen zeigt die Technik.',
  info: (name: string) => `${name}: Technik`,
  variants: 'Varianten',
  perfect: 'So geht die Übung perfekt',
  /* ---------- week plan ---------- */
  today: 'heute',
};
