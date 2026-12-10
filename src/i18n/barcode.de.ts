/** Texts for scanned products: amounts, quick choices, water and the quick own product. */
import { num } from './format';

type Unit = 'g' | 'ml';

/** "330 ml", "1,5 l", "250 g", "1,2 kg". */
export function amountText(value: number, unit: Unit = 'g'): string {
  if (value >= 1000) return `${num(value / 1000, 2)} ${unit === 'ml' ? 'l' : 'kg'}`;
  return `${num(value, value < 10 ? 1 : 0)} ${unit}`;
}

export const barcode = {
  pickLabel: 'Wie viel?',
  wholePack: 'Ganze Packung',
  wholeBottle: 'Ganze Flasche',
  onePortion: '1 Portion',
  oneGlass: '1 Glas',
  custom: 'Eigene Menge',
  customHint: 'selbst eintippen',
  multipack: (count: number, each: string) => `${num(count)} × ${each}`,
  packLine: (amount: string) => `Packung ${amount}`,
  per100: (unit: Unit) => `je 100 ${unit}`,

  waterFound: 'Wasser erkannt. Ein Tipp, und es zählt für dein Wasserziel.',
  countWater: (amount: string) => `${amount} als Wasser zählen`,
  waterAdded: (amount: string) => `${amount} Wasser gezählt`,
  asMeal: 'Lieber bei einer Mahlzeit eintragen',
  asWater: 'Doch als Wasser zählen',

  newTitle: 'Neues Produkt',
  newLead: 'Das kennt die Datenbank noch nicht. Leg es kurz an, dann erkennt der Scanner es ab jetzt sofort.',
  incompleteLead: 'Zu diesem Produkt fehlen die Nährwerte. Trag sie kurz von der Packung ein.',
  offLead: 'Online-Abfragen sind aus. Leg das Produkt kurz selbst an, dann erkennt der Scanner es ab jetzt sofort.',
  offlineLead: 'Kein Netz. Leg es kurz selbst an oder scanne später noch einmal.',
  name: 'Name',
  namePlaceholder: 'z. B. Apfelschorle',
  kind: 'Was ist es?',
  kindFood: 'Essen (g)',
  kindDrink: 'Getränk (ml)',
  kcalPer100: (unit: Unit) => `Kalorien je 100 ${unit}`,
  proteinPer100: (unit: Unit) => `Eiweiß je 100 ${unit}`,
  packSize: 'Inhalt der Packung',
  packHint: 'steht vorn auf der Packung',
  saveAndGo: 'Speichern und eintragen',
  allValues: 'Alle Nährwerte eintragen',
  needName: 'Gib dem Produkt einen Namen.',
  needKcal: 'Trag die Kalorien ein. Bei Wasser einfach 0.',
  created: 'Gespeichert. Beim nächsten Scan ist es sofort da.',
  createQuick: 'Produkt selbst anlegen',
  known: 'Von dir angelegt',
};
