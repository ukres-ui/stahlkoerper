/** New texts of the "Du" area and of the progress and muscle pages (Version 2). */
import { num } from './format';

/** "Beine", "Beine und Rücken", "Beine, Rücken und Arme". */
const list = (names: string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}`);

export const duV2 = {
  level: (n: number, rank: string) => `Level ${n} · ${rank}`,
  xpTo: (xp: number, next: number) => `${num(xp)} XP bis Level ${next}`,
  ringLabel: (n: number, percent: number) => `Level ${n}, ${percent} Prozent bis zum nächsten Level`,
  funkenLabel: (n: number) => `${num(n)} Funken, zur Schmiede`,
  bilanz: {
    title: 'Deine Stahl-Bilanz',
    open: 'Recap ansehen',
    days: (n: number) => `${n} von 7 Tagen`,
    chart: (parts: string) => `Letzte sieben Tage: ${parts}`,
    rest: 'Pause',
    done: 'trainiert',
  },
  food: {
    today: (eaten: number, goal?: number) => (goal ? `${num(eaten)} von ${num(goal)} kcal heute` : `${num(eaten)} kcal heute`),
    barcode: 'Barcode',
    barcodeLabel: 'Barcode scannen',
  },
  muscles: {
    missing: (names: string[]) => `Noch zu wenig: ${list(names)}`,
  },
  weg: {
    title: 'Weg zur 100',
    none: 'Zehn Stationen bis zur 100',
    sub: (record: number, next: number) => `Rekord ${num(record)}, nächste Station ${next}`,
    done: 'Du hast die 100 geschafft',
  },
};

export const progressV2 = {
  recap: 'Recap ansehen',
  share: 'Rekord teilen',
  reports: 'Berichte',
};

export const musclesV2 = {
  title: 'Deine Muskeln',
  scaleCold: 'kalt',
  scaleHot: 'leuchtet',
  weakAria: 'Schwachpunkte sind gestreift',
};
