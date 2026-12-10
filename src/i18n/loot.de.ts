/** Texts of the loot chests. */
import type { ChestKind } from '../domain/loot';
import { num } from './format';

const kinds: Record<ChestKind, string> = { welcome: 'Willkommenstruhe', training: 'Trainingstruhe', quest: 'Questtruhe', week: 'Wochentruhe' };

export const loot = {
  title: 'Beute-Truhen',
  count: (n: number) => (n === 1 ? '1 ungeöffnete Truhe' : `${num(n)} ungeöffnete Truhen`),
  waiting: (n: number) => (n === 1 ? '1 Truhe wartet auf dich' : `${n} Truhen warten auf dich`),
  homeLine: (n: number) => (n === 1 ? '1 Truhe wartet in der Schmiede' : `${num(n)} Truhen warten in der Schmiede`),
  none: 'Gerade ist keine Truhe offen. Trainier, dann kommt die nächste.',
  kinds,
  openOne: (name: string, when: string) => `${name} ${when} öffnen`,
  openAll: 'Alle öffnen',
  today: 'heute',
  yesterday: 'gestern',
  forYou: 'für dich',

  moreTitle: 'So bekommst du Truhen',
  wayTraining: 'Einmal trainieren',
  wayTrainingNote: 'Ein Workout, Ausdauer oder 20 Liegestütze',
  wayQuests: 'Alle Tagesquests schaffen',
  wayWeek: 'Wochen-Herausforderung',
  done: 'Geholt',
  of: (a: number, b: number) => `${num(a)} von ${num(b)}`,

  tap: 'Dreimal antippen!',
  tapLeft: (n: number) => (n === 1 ? 'Noch einmal!' : `Noch ${n}-mal!`),
  openNow: 'Öffnen',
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

  rule: (kind: ChestKind, min: number, max: number, shield: number, title: number) =>
    kind === 'welcome'
      ? `Willkommenstruhe: ${min} Funken und der Titel „Schmied“, genau einmal.`
      : `${kinds[kind]}: ${min} bis ${max} Funken, ein Schild mit ${num(shield * 100)} % und ein Titel mit ${num(title * 100)} % Chance.`,
  honest: 'Truhen gibt es nur fürs Trainieren, nie für Geld. Der Inhalt steht fest, Neuladen ändert nichts.',
};
