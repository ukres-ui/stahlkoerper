/**
 * Texts of the arena in Version 2 "Tinte": new or shorter wording next to arena.de.ts, arena-fight.de.ts and the story files.
 * Nicknames are the only thing about other players that ever shows up here.
 */
import { num, plural } from './format';

export const arenaV2 = {
  you: 'Du',

  hub: {
    kicker: 'Kämpfen, aufsteigen, Bosse besiegen',
    toNext: (points: number, label: string) => `noch ${num(points)} bis ${label}`,
    versus: 'gegen',
    unknown: 'Gegner',
    searching: 'wird gesucht',
    start: 'Kampf starten',
    duelNote: 'Spieler oder Bots. Zählt für deinen Rang.',
    bossLine: (depth: number, left: number) => `Tiefe ${depth} · noch ${plural(left, 'Sieg', 'Siege')}`,
    botsSub: (n: number) => `${n} Bots, vom Anfänger bis zum Profi`,
    lastDuel: (outcome: string, score: string) => `Letzter Kampf: ${outcome}, ${score}`,
    noDuel: 'Noch kein Kampf',
    titlesSub: (n: number) => `${n} verdient, trag einen unter deinem Namen`,
    noTitles: 'Noch keiner verdient',
  },

  world: {
    title: 'Weltrangliste',
    count: (n: number) => `${num(n)} Spieler`,
    all: 'Alle ansehen',
    yourPlace: 'Dein Platz',
    ofTotal: (n: number) => `von ${num(n)} Spielern`,
    topThree: 'Die ersten drei',
    period: 'Zeitraum',
    periodAll: 'Gesamt',
    periodWeek: 'Diese Woche',
    weekNote: 'Deine Liga, gezählt werden die Liegestütze dieser Woche.',
  },
};
