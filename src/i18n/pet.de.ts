/** Texts of the Glutdrache and the loot chests. */
import type { ChestKind } from '../domain/loot';
import type { Mood, Stage } from '../domain/pet';
import { num } from './format';

const stageNames: Record<Stage, string> = { 1: 'Glut-Ei', 2: 'Funkling', 3: 'Jungdrache', 4: 'Flammenflieger', 5: 'Glutdrache' };

const trainings = (n: number) => (n === 1 ? 'etwa 1 Training' : `etwa ${num(n)} Trainings`);

export const pet = {
  pageTitle: 'Dein Glutdrache',
  stageNames,
  stageLine: (stage: Stage) => `${stageNames[stage]}, Stufe ${stage} von 5`,
  unnamed: (stage: Stage) => (stage === 1 ? 'Dein Ei' : 'Dein Drache'),

  mood: {
    egg: () => 'Drinnen ist es warm, und es klopft leise. Jedes Training heizt weiter ein.',
    eggWarm: () => 'Dein Training hat die Schale gewärmt. Es wackelt!',
    happy: (name: string) => `${name} ist richtig zufrieden. Starkes Training heute!`,
    ready: (name: string) => `${name} wartet schon. Heute ist Trainingstag.`,
    sleepy: (name: string) => `${name} döst am Feuer. Ruhetag tut euch beiden gut.`,
    night: (name: string) => `${name} schläft tief. Psst.`,
    hungry: (name: string) => `${name} hat Kohldampf. Eine Runde Training, und der Bauch ist wieder voll.`,
    cold: (name: string) => `${name} ist etwas kühl. Ein Training bringt die Glut zurück, und die Freude ist groß.`,
  },
  moodShort: {
    egg: 'Wackelt im Nest',
    happy: 'Zufrieden',
    ready: 'Bereit fürs Training',
    sleepy: 'Döst am Feuer',
    night: 'Schläft',
    hungry: 'Hat Hunger',
    cold: 'Braucht Glut',
  } satisfies Record<Mood, string>,

  pat: (name: string) => `${name} streicheln`,
  knock: 'Am Ei anklopfen',
  sneeze: (name: string) => `Hatschi! ${name} musste niesen.`,
  knockBack: 'Von drinnen klopft es zurück!',

  nameAsk: 'Wie soll dein Drache heißen?',
  nameAskEgg: 'Gib dem Ei schon mal einen Namen',
  nameLabel: 'Name des Drachen',
  namePlaceholder: 'Name',
  nameIdeas: ['Funki', 'Ignis', 'Glutz', 'Nova'],
  nameSave: 'So heißt er',
  rename: 'Umbenennen',
  named: (name: string) => `Hallo, ${name}!`,

  growthTitle: 'Wachstum',
  toNext: (xp: number, next: Stage, n: number) =>
    next === 2 ? `Noch ${num(xp)} XP aus Training, dann schlüpft er. Das ist ${trainings(n)}.` : `Noch ${num(xp)} XP aus Training bis zum ${stageNames[next]}. Das sind ${trainings(n)}.`,
  grown: 'Ausgewachsen. Mehr Drache geht nicht, und er trainiert trotzdem gern mit.',
  readyLine: (next: Stage) => (next === 2 ? 'Es ist so weit: Er will raus!' : `Es ist so weit: Er wird zum ${stageNames[next]}!`),
  growsFrom: 'Sätze, Workouts, Ausdauer, Rekorde und Wochen-Herausforderungen lassen ihn wachsen.',
  stageLocked: (stage: Stage) => `Stufe ${stage}, noch verborgen`,
  stageSeen: (stage: Stage) => `Stufe ${stage}: ${stageNames[stage]}`,

  hatch: 'Schlüpfen lassen',
  evolve: 'Wachsen lassen',
  hatching: 'Die Schale bricht',
  evolving: 'Er fängt an zu glühen',
  hatched: (name: string) => `${name} ist geschlüpft!`,
  evolved: (name: string, stage: Stage) => `${name} ist jetzt ${stage === 5 ? 'ein Glutdrache' : `ein ${stageNames[stage]}`}!`,
  hello: 'Hallo sagen',
  again: 'Weiter wachsen',

  loot: {
    title: 'Beute-Truhen',
    waiting: (n: number) => (n === 1 ? '1 Truhe wartet auf dich' : `${n} Truhen warten auf dich`),
    none: 'Gerade ist keine Truhe offen. So holst du dir die nächste:',
    kinds: { welcome: 'Willkommenstruhe', training: 'Trainingstruhe', quest: 'Questtruhe', week: 'Wochentruhe' } satisfies Record<ChestKind, string>,
    openOne: (name: string, when: string) => `${name} ${when} öffnen`,
    openAll: 'Alle öffnen',
    today: 'heute',
    yesterday: 'gestern',
    forYou: 'für dich',

    ways: 'Nächste Truhen',
    wayTraining: 'Einmal trainieren',
    wayTrainingNote: 'Ein Workout, Ausdauer oder 20 Liegestütze',
    wayQuests: 'Alle Tagesquests schaffen',
    wayWeek: 'Wochen-Herausforderung',
    done: 'Geholt',
    of: (a: number, b: number) => `${num(a)} von ${num(b)}`,

    tap: 'Dreimal antippen!',
    tapLeft: (n: number) => (n === 1 ? 'Noch einmal!' : `Noch ${n}-mal!`),
    openNow: 'Öffnen',
    funken: (n: number) => `+${num(n)} Funken`,
    shield: 'Serien-Schild',
    shieldNote: 'Rettet einen verpassten Trainingstag.',
    titleBonus: (name: string) => `Titel „${name}“`,
    titleNote: 'Steht auf der Startseite beim Datum.',
    wear: 'Anlegen',
    worn: 'Angelegt',
    swapped: 'Den Bonus hast du schon, dafür gibt es mehr Funken.',
    next: (n: number) => `Nächste Truhe (${n})`,
    close: 'Fertig',
    allTitle: (n: number) => `${n} Truhen geöffnet`,
    shields: (n: number) => (n === 1 ? '1 Serien-Schild' : `${n} Serien-Schilde`),

    rulesTitle: 'Was ist in den Truhen?',
    rule: (kind: ChestKind, min: number, max: number, shield: number, title: number) =>
      kind === 'welcome'
        ? `Willkommenstruhe: ${min} Funken und der Titel „Schmied“, genau einmal.`
        : `${pet.loot.kinds[kind]}: ${min} bis ${max} Funken, ein Schild mit ${num(shield * 100)} % und ein Titel mit ${num(title * 100)} % Chance.`,
    honest: 'Truhen gibt es nur fürs Trainieren, nie für Geld. Der Inhalt steht fest, Neuladen ändert nichts.',
  },

  card: {
    chests: (n: number) => (n === 1 ? '1 Truhe' : `${n} Truhen`),
    label: (name: string, mood: string) => `${name}: ${mood}. Zum Drachen`,
    ready: 'Er will wachsen!',
    readyEgg: 'Das Ei wackelt!',
  },
};
