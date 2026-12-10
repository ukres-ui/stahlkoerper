/**
 * The 40 computer opponents. Ids, nicknames and Elo come from `.assets-src/bots-roster.json` (the portraits are
 * made for exactly these). Profile texts live in `src/i18n/arena-bots.de.ts`, keyed by id.
 *
 * The traits are small on purpose: nobody is "the fast starter". They only shift the model a few percent.
 */
import { hashString, seededRandom } from '../util';

export interface BotTraits {
  /** -1..1: positive starts a little quicker and fades more, negative keeps a more even pace. */
  pace: number;
  /** -1..1: positive lasts longer (marathon), negative is a touch quicker over short distances. */
  stamina: number;
  /** 0..1: likes a few longer breathers (1) or many short ones (0). */
  pauses: number;
  /** Spread of the daily form (standard deviation as a share, about 0.04 to 0.09). */
  variance: number;
  /** 0..1: how often a very clean repetition (Bravo) happens. */
  clean: number;
}

export interface Bot {
  id: string;
  /** Nickname as shown. */
  name: string;
  elo: number;
  /** Always true: the profile shows a small "Bot", and bots never appear in the world ranking. */
  isBot: true;
  /** Portrait, relative to the app root. May be missing: then draw `initials` on `color`. */
  avatar: string;
  initials: string;
  /** Background of the initials avatar. */
  color: string;
  traits: BotTraits;
}

const ROSTER: readonly (readonly [id: string, name: string, elo: number])[] = [
  ['b01', 'timo_r', 600],
  ['b02', 'hannah.lacht', 640],
  ['b03', 'WernerK58', 690],
  ['b04', 'selin.y', 730],
  ['b05', 'jannik07', 780],
  ['b06', 'Marta_wandert', 820],
  ['b07', 'dennis.garage', 860],
  ['b08', 'aylin_k', 900],
  ['b09', 'piotr.w', 940],
  ['b10', 'sophie.lmn', 980],
  ['b11', 'malik.b', 1020],
  ['b12', 'greta_laeuft', 1060],
  ['b13', 'luca.ferri', 1100],
  ['b14', 'yuki_t', 1140],
  ['b15', 'ben.skates', 1180],
  ['b16', 'carla.mdz', 1220],
  ['b17', 'hakan34', 1260],
  ['b18', 'nele.klettert', 1300],
  ['b19', 'tobias_rad', 1340],
  ['b20', 'amara.fit', 1380],
  ['b21', 'jonas.kr', 1420],
  ['b22', 'ivana_p', 1460],
  ['b23', 'raj.patel', 1500],
  ['b24', 'Frieda_Berg', 1540],
  ['b25', 'niklas.ocr', 1600],
  ['b26', 'mei.lin', 1660],
  ['b27', 'diego.barra', 1720],
  ['b28', 'svenja.wod', 1780],
  ['b29', 'oleksandr.d', 1840],
  ['b30', 'fatou.s', 1900],
  ['b31', 'marco.bars', 1960],
  ['b32', 'lina.turnt', 2020],
  ['b33', 'kenji.o', 2080],
  ['b34', 'bjorn.nord', 2150],
  ['b35', 'zoe.grind', 2220],
  ['b36', 'arman.kz', 2290],
  ['b37', 'elif.night', 2360],
  ['b38', 'viktor.iron', 2440],
  ['b39', 'noa.rise', 2520],
  ['b40', 'aleks_1000', 2600],
];

/** Muted metal and forge tones that carry white initials in the dark and the light theme. */
const COLORS = ['#8a4b2a', '#4f6272', '#7a5c2e', '#5b6b4a', '#6d4a5e', '#3f6a6a', '#7c3f33', '#56577a', '#6b6258', '#2f5d7c'] as const;

export function initialsOf(name: string): string {
  const parts = name.split(/[._\s-]+/).filter((p) => /\p{L}/u.test(p));
  const letters = parts.length >= 2 ? parts[0]![0]! + parts[1]![0]! : (parts[0] ?? name).slice(0, 2);
  return letters.toUpperCase();
}

/** Colour of the initials avatar for any name (bots and human opponents alike). */
export const avatarColor = (key: string) => COLORS[hashString(key) % COLORS.length]!;

function traitsOf(id: string): BotTraits {
  const rnd = seededRandom(hashString(`traits:${id}`));
  const spread = () => rnd() * 2 - 1;
  return {
    pace: Math.round(spread() * 100) / 100,
    stamina: Math.round(spread() * 100) / 100,
    pauses: Math.round(rnd() * 100) / 100,
    variance: Math.round((0.045 + rnd() * 0.04) * 1000) / 1000,
    clean: Math.round(rnd() * 100) / 100,
  };
}

export const BOTS: readonly Bot[] = ROSTER.map(([id, name, elo]) => ({
  id,
  name,
  elo,
  isBot: true,
  avatar: `avatars/${id}.webp`,
  initials: initialsOf(name),
  color: avatarColor(id),
  traits: traitsOf(id),
}));

export const botById = (id: string): Bot | undefined => BOTS.find((b) => b.id === id);
export const BOT_NAMES: readonly string[] = BOTS.map((b) => b.name);
