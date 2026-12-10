/** Texts of the endurance pages: start cards, weekly goal, journey, learn-to-run path, cheers and records. */
import { JOURNEY_KM, type StopId } from '../domain/journey';
import { fixed, num } from './format';

export const cardioUi = {
  startLabel: 'Aufzeichnung starten',
  startSub: { run: 'Strecke, Tempo, Rekorde', walk: 'Raus an die Luft', bike: 'Weiter, schneller' },

  weekGoal: 'Wochenziel',
  goalOf: (km: number) => `von ${num(km)} km`,
  goalLeft: (km: number) => `Noch ${fixed(km, 1)} km bis zur Fahne.`,
  goalDone: 'Fahne erreicht! Ruhetage gehören auch dazu.',
  goalLess: 'Wochenziel kleiner',
  goalMore: 'Wochenziel größer',
  goalLabel: (done: string, goal: number) => `Wochenziel: ${done} von ${num(goal)} Kilometern`,
  weekMinutes: (m: number) => `${num(m)} Minuten in Bewegung`,

  journey: 'Vom Meer zum Gipfel',
  journeySub: 'Jeder Kilometer bringt dich weiter: Laufen, Gehen und Rad.',
  journeyTotal: (km: number) => `${fixed(km, 1)} km von ${num(JOURNEY_KM)} km`,
  journeyNext: (km: number, name: string) => `Noch ${fixed(km, km < 10 ? 1 : 0)} km bis ${name}`,
  journeyDone: 'Du stehst auf der Zugspitze!',
  journeyOpen: 'Ganze Reise ansehen',
  journeyLocked: 'Komm hierher, um mehr zu erfahren.',
  journeyAt: (km: number) => `km ${num(km)}`,
  journeyHere: 'Du bist hier',

  pathLabel: (week: number) => `Lernweg, du bist in Woche ${week} von 9`,
  pathSession: (n: number) => `${n} von 3 Einheiten dieser Woche geschafft`,
  pathLongest: 'Die Zahl unter jeder Station: so lange läufst du dort am Stück.',

  timersSub: 'Tabata, HIIT, Seil und Pyramide',
  manualSub: 'Schwimmen, Seil, Strecke ohne Handy',

  mapRoutes: 'Deine Strecken',
  mapNoRoutes: 'Noch keine Strecke. Zeichne eine auf, dann liegt sie hier auf der Karte.',
  mapExpand: 'Karte groß',
  mapExpandLabel: 'Karte im Vollbild erkunden',
  mapAll: 'Alle Strecken',
  mapView: 'Ansehen',
  mapLocate: 'Standort zeigen',
  mapReplay: 'Strecke nochmal abspielen',

  nextKm: (metres: number, km: number) => `Noch ${num(metres)} m bis Kilometer ${km}`,
  cheers: ['Stark!', 'Läuft bei dir!', 'Weiter so!', 'Klasse!', 'Du ziehst durch!'],
  cheerKm: (km: number) => `Kilometer ${km}`,
  cheerSplit: (time: string) => `in ${time}`,
  cheerGoal: 'Wochenziel geschafft!',
  cheerCity: (name: string) => `${name} erreicht!`,
  cheerCitySay: (name: string) => `Auf deiner Reise hast du ${name} erreicht.`,

  newRecord: 'Neuer Rekord',
  records: { distance: 'Längste Strecke', km: 'Schnellster Kilometer', pace: 'Bestes Tempo im Schnitt', time: 'Längste Zeit' },
  firstRecording: 'Deine erste Aufzeichnung. Ab jetzt jagst du dich selbst.',
  progress: 'Dein Fortschritt',
  plusKm: (km: number) => `+${fixed(km, 2)} km`,

  timerPick: 'Such dir deine Runde',
  timerRounds: (rounds: number, work: number, rest: number) => `${rounds} Runden, ${work} s Gas, ${rest} s Pause`,
  timerPyramid: '30, 45, 60, 45 und 30 Sekunden Gas',
  timerBeginner: (rounds: number) => `${rounds} mal 1 Minute laufen, 90 s gehen`,
  timerDoneSub: 'Puls oben, Aufgabe erledigt.',
  roundsDone: 'Runden',
};

export const journeyStops: Record<StopId, { name: string; fact: string }> = {
  flensburg: { name: 'Flensburg', fact: 'Start am Hafen, ganz oben an der dänischen Grenze.' },
  handewitt: { name: 'Handewitt', fact: 'Raus aus der Stadt, zwischen Wiesen und Knicks.' },
  tarp: { name: 'Tarp', fact: 'Hier schlängelt sich die Treene durch die Landschaft.' },
  schleswig: { name: 'Schleswig', fact: 'Nebenan lag Haithabu, eine große Stadt der Wikinger.' },
  rendsburg: { name: 'Rendsburg', fact: 'Unter der Eisenbahnbrücke schwebt eine Fähre über den Kanal.' },
  kiel: { name: 'Kiel', fact: 'Hier mündet der Nord-Ostsee-Kanal in die Ostsee.' },
  neumuenster: { name: 'Neumünster', fact: 'Mitten in Schleswig-Holstein. Der Norden ist fast geschafft.' },
  hamburg: { name: 'Hamburg', fact: 'Eine Stadt mit mehr als 2000 Brücken.' },
  lueneburg: { name: 'Lüneburg', fact: 'Früher mit Salz reich geworden.' },
  celle: { name: 'Celle', fact: 'Eine Altstadt voller bunter Fachwerkhäuser.' },
  hannover: { name: 'Hannover', fact: 'Ein roter Strich auf dem Boden führt dich durch die Stadt.' },
  goettingen: { name: 'Göttingen', fact: 'Das Gänseliesel gilt als meistgeküsste Figur der Welt.' },
  kassel: { name: 'Kassel', fact: 'Oben auf dem Berg wacht der Herkules.' },
  fulda: { name: 'Fulda', fact: 'Berühmt für den großen Barockdom.' },
  wuerzburg: { name: 'Würzburg', fact: 'Die Residenz hat eines der größten Deckenbilder der Welt.' },
  nuernberg: { name: 'Nürnberg', fact: 'Lebkuchen und eine Kaiserburg.' },
  ingolstadt: { name: 'Ingolstadt', fact: 'Hier fließt die Donau.' },
  muenchen: { name: 'München', fact: 'Im Eisbach surfen Leute mitten in der Stadt.' },
  garmisch: { name: 'Garmisch', fact: 'Die Alpen sind da. Ab jetzt geht es bergauf.' },
  zugspitze: { name: 'Zugspitze', fact: '2962 Meter. Höher geht es in Deutschland nicht.' },
};
