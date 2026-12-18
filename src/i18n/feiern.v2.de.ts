/**
 * Texte von Version 2 für Startanimation, Feier-Momente, Recap (Stahl-Bilanz) und Teilen-Karten.
 * Älterer Wortlaut bleibt in de.ts und story.de.ts und wird dort weiter benutzt, wo er noch passt.
 */
import { num } from './format';

export const feiern = {
  splash: { name: 'Stahlkörper', tag: 'Dein Weg zur 100' },

  celebrate: {
    record: 'Neuer Rekord',
    recordLine: (n: number, old: number) => `Vorher waren es ${num(old)}. Jetzt stehen ${num(n)} da.`,
    firstRecord: (n: number) => `${num(n)} saubere Liegestütze. Ab hier geht es aufwärts.`,
    camera: 'Von der Kamera gezählt',
    self: 'Selbst gezählt',
    level: 'Level-Aufstieg',
    levelOf: 'Level',
    levelLine: (rank: string) => `Du bist jetzt ${rank}.`,
    badge: (n: number) => (n === 1 ? 'Neues Abzeichen' : `${num(n)} neue Abzeichen`),
    more: (n: number) => `und ${num(n)} weitere`,
    xp: (n: number) => `+${num(n)} XP`,
    continue: 'Weiter',
  },

  recap: {
    kicker: 'Stahl-Bilanz',
    /** The record poster. */
    recordNew: 'Neuer Rekord',
    recordFresh: 'Frisch geknackt. Das gehört dir.',
    recordUnit: 'saubere Wiederholungen am Stück',
    recordTop: 'Die 100 sind geschafft. Du bist oben.',
    /** The year map. */
    year: {
      head: (year: number) => `Deine Reise ${year}`,
    },
    sparks: 'Funken',
    unit: { kg: 'kg', t: 't', m: 'm', km: 'km', min: 'min', xp: 'XP', elo: 'Elo' },
    level: 'Level',
    cold: 'Noch ist hier alles leer.',
  },

  /** Entry card on the progress page. */
  entry: {
    kicker: 'Dein Rückblick',
  },

  /** Texts that are drawn on the share cards. */
  card: {
    recordKicker: 'Rekord am Stück',
    recordUnit: 'saubere Liegestütze',
    recordLine: (camera: boolean) => (camera ? 'Von der Kamera gezählt.' : 'Selbst gezählt.'),
    weekKicker: 'Meine Woche',
    weekUnit: 'Liegestütze',
    weekLine: 'Dranbleiben zählt.',
    storyKicker: (name: string) => name,
    storyLine: (rank: string) => rank,
    tickLabel: '100',
  },
};
