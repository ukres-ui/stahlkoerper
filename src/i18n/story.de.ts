/** Texts of the "Stahl-Bilanz" story. */
import { plural } from './format';

const massThings: Record<string, [string, string]> = {
  cat: ['eine Hauskatze', 'Hauskatzen'],
  dog: ['ein großer Hund', 'große Hunde'],
  piano: ['ein Klavier', 'Klaviere'],
  horse: ['ein Pferd', 'Pferde'],
  car: ['ein Kleinwagen', 'Kleinwagen'],
  elephant: ['ein Elefant', 'Elefanten'],
  bus: ['ein Linienbus', 'Linienbusse'],
  loco: ['eine Lokomotive', 'Lokomotiven'],
  whale: ['ein Blauwal', 'Blauwale'],
};

const heights: Record<string, { like: string; name: string; to: string }> = {
  giraffe: { like: 'eine Giraffe', name: 'Giraffe', to: 'bis zum Kopf der Giraffe' },
  house: { like: 'ein Haus', name: 'Haus', to: 'bis aufs Hausdach' },
  dom: { like: 'der Kölner Dom', name: 'Kölner Dom', to: 'bis zur Spitze vom Kölner Dom' },
  tower: { like: 'der Berliner Fernsehturm', name: 'Fernsehturm', to: 'bis zur Spitze vom Berliner Fernsehturm' },
  zugspitze: { like: 'die Zugspitze', name: 'Zugspitze', to: 'bis zum Gipfel der Zugspitze' },
  everest: { like: 'der Mount Everest', name: 'Mount Everest', to: 'bis auf den Mount Everest' },
};

const plankLines: Record<number, string> = {
  0: 'Jede Sekunde mehr macht deinen Rumpf fester.',
  30: 'Länger als ein Werbespot.',
  60: 'Eine ganze Minute ohne durchzuhängen.',
  120: 'So lange, wie man Zähne putzen soll.',
  200: 'Länger als ein ganzes Lied.',
  360: 'Länger, als ein Frühstücksei kocht.',
  600: 'Über zehn Minuten. Das ist kaum zu glauben.',
};

export const story = {
  open: 'Deine Stahl-Bilanz ansehen',
  title: 'Stahl-Bilanz',
  entryReps: (n: string) => `${n} Liegestütze, deine Rekorde und mehr zum Zeigen`,
  entryData: 'Alles, was du geschafft hast, zum Zeigen',
  entryEmpty: 'Wartet auf deinen ersten Satz',
  next: 'Weiter',
  hint: 'Tippen blättert, Halten macht Pause.',

  intro: {
    head: (name: string) => (name ? `${name}, das hast du geschmiedet.` : 'Das hast du geschmiedet.'),
    days: (n: number) => (n === 1 ? 'Trainingstag' : 'Trainingstage'),
    since: (day: string) => `seit dem ${day}`,
  },
  reps: {
    head: 'Liegestütze insgesamt',
    variants: (n: number) => `${n} verschiedene Varianten ausprobiert`,
    camera: (n: string) => `${n} davon hat die Kamera gezählt`,
  },
  mass: {
    head: 'So viel hast du weggedrückt',
    compare: (value: number, shown: string, id: string) => {
      const [one, many] = massThings[id]!;
      return value < 1.05 ? `So viel wie ${one} wiegt.` : `So viel wie ${shown} ${many} wiegen.`;
    },
    more: (n: string) => `und ${n} weitere`,
    note: (kg: string, assumed: boolean) =>
      assumed ? `Geschätzt mit angenommenen ${kg} kg Körpergewicht.` : `Geschätzt mit deinem Gewicht von ${kg} kg.`,
  },
  height: {
    head: 'So hoch hast du dich gedrückt',
    compare: (value: number, shown: string, id: string) =>
      value < 1.05 ? `So hoch wie ${heights[id]!.like}.` : `${shown}-mal so hoch wie ${heights[id]!.like}.`,
    goal: (m: string, id: string) => `Noch ${m} m ${heights[id]!.to}.`,
    name: (id: string) => heights[id]!.name,
    you: 'Du',
    note: 'Gerechnet mit 30 cm pro Wiederholung.',
  },
  record: {
    head: 'Dein Rekord am Stück',
    toGo: (n: number) => `Noch ${n} bis zur 100.`,
    done: '100 geknackt. Du bist ein Stahlkörper.',
    camera: 'Von der Kamera gezählt',
    self: 'Selbst gezählt',
    of: 'von 100',
  },
  day: {
    head: 'Dein stärkster Tag',
    unit: 'Liegestütze',
    caption: 'Deine letzten Tage mit Liegestützen',
  },
  streak: {
    head: 'Deine längste Serie',
    unit: (n: number) => (n === 1 ? 'Tag am Stück' : 'Tage am Stück'),
    now: (n: number) => (n > 0 ? `Gerade läuft: ${plural(n, 'Tag', 'Tage')}.` : 'Heute kann die nächste Serie starten.'),
    weeks: (n: number) => `Beste Wochenserie: ${plural(n, 'Woche', 'Wochen')}`,
    grid: 'Die letzten 5 Wochen',
  },
  cardio: {
    head: 'Ausdauer',
    unit: 'unterwegs',
    laps: 'Runden auf dem Sportplatz',
    marathon: (n: string) => (n === '1' ? 'Das ist ein ganzer Marathon.' : `Das sind ${n} Marathons.`),
    toMarathon: (n: string) => `Noch ${n} km bis zu einer ganzen Marathonstrecke.`,
    minutes: (n: string) => `${n} Minuten in Bewegung`,
    longest: 'Längster Lauf',
    fastest: 'Schnellster Kilometer',
  },
  plank: {
    head: 'So lange hast du gehalten',
    line: (step: number) => plankLines[step]!,
  },
  favourite: {
    head: 'Deine Lieblingsübung',
    sets: (n: number) => `${plural(n, 'Satz', 'Sätze')}. So viele wie von keiner anderen.`,
  },
  muscles: {
    head: 'Diese Muskeln hast du geschmiedet',
    top: (name: string, n: number) => `Am meisten: ${name}, ${plural(n, 'Satz', 'Sätze')}`,
    count: (n: number, of: number) => `${n} von ${of} Muskelgruppen trainiert`,
  },
  month: {
    head: (current: string, previous: string) => `${current} gegen ${previous}`,
    pushups: 'Liegestütze',
    days: 'Trainingstage',
    minutes: 'Minuten',
    km: 'Kilometer',
    more: (pct: string) => `${pct} % mehr Liegestütze. Stark.`,
    ahead: 'Du liegst vorn.',
    behind: (n: string) => `Noch ${n} Liegestütze, dann bist du wieder gleichauf.`,
    even: 'Gleichauf. Ein Satz mehr, und du liegst vorn.',
    steady: 'Dranbleiben zählt.',
    partial: 'Verglichen bis zum selben Tag im Monat.',
  },
  level: {
    head: 'Dein Level',
    toNext: (xp: string, level: number) => `Noch ${xp} XP bis Level ${level}`,
  },
  badges: {
    head: 'Deine Abzeichen',
    of: (n: number) => `von ${n} gesammelt`,
  },
  funken: {
    head: 'Funken verdient',
    balance: (n: string) => `${n} liegen noch in deinem Beutel.`,
  },
  arena: {
    head: 'In der Arena',
    elo: 'Elo',
    wins: (w: string, played: string) => `${w} von ${played} Duellen gewonnen`,
    streak: (n: number) => `Beste Siegesserie: ${n}`,
  },
  bosses: {
    head: (n: number, of: number) => `${n} von ${of} Bossen besiegt`,
    stages: (n: number, of: number) => `${n} von ${of} Stufen der Kampagne geschafft`,
  },
  goal: {
    head: 'Dein nächstes Ziel',
    unit: 'am Stück',
    toGo: (n: number) => `Noch ${plural(n, 'Liegestütz', 'Liegestütze')} mehr als heute.`,
    badge: 'Fast geschafft',
    of: (a: string, b: string) => `${a} von ${b}`,
  },
  end: {
    head: 'Weiter schmieden.',
    share: 'Bild teilen',
    done: 'Fertig',
    alt: 'Deine Stahl-Bilanz als Bild',
  },
  card: {
    title: 'Stahl-Bilanz',
    who: (name: string) => (name ? name : 'Mein Training'),
    level: (n: number, rank: string) => `Level ${n}, ${rank}`,
    reps: 'Liegestütze',
    record: 'Rekord am Stück',
    streak: 'Tage längste Serie',
    mass: 'weggedrückt',
    badges: 'Abzeichen',
    km: 'Kilometer',
    plank: 'längster Plank',
    days: 'Trainingstage',
    arena: (rank: string, elo: string) => `Arena: ${rank}, ${elo} Elo`,
  },
  empty: {
    head: 'Noch ist der Amboss kalt.',
    text: 'Mach deinen ersten Satz. Ab dann wächst hier deine Stahl-Bilanz.',
    soon: 'Das wartet auf dich',
    items: {
      mass: 'Wie viel du weggedrückt hast, gemessen in Elefanten',
      height: 'Wie hoch du dich gedrückt hast, bis zum Kölner Dom und weiter',
      streak: 'Deine längste Serie',
      badges: 'Level, Abzeichen und Funken',
      card: 'Deine eigene Stahlkarte zum Teilen',
    },
    train: 'Zum Training',
  },
};
