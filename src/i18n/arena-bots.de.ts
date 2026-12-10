/** Profile texts of the bots (domain/arena/bots.ts), keyed by bot id. All people and places are made up. */
export interface BotText {
  /** Short profile line. */
  bio: string;
  /** Rough home, city and country. */
  place: string;
}

/** Shown small in every bot profile. */
export const botBadge = 'Bot';

export const arenaBots: Record<string, BotText> = {
  b01: { bio: 'Hat erst vor ein paar Wochen angefangen. Jede saubere zählt.', place: 'Kassel, Deutschland' },
  b02: { bio: 'Macht Liegestütze in der Lernpause und lacht, wenn es wackelt.', place: 'Graz, Österreich' },
  b03: { bio: 'Jahrgang 58, seit dem Ruhestand jeden Morgen auf der Matte.', place: 'Bremerhaven, Deutschland' },
  b04: { bio: 'Trainiert im Wohnzimmer, die Katze schaut skeptisch zu.', place: 'Izmir, Türkei' },
  b05: { bio: 'Fußballer, will endlich mehr Kraft im Oberkörper.', place: 'Münster, Deutschland' },
  b06: { bio: 'Am liebsten in den Bergen. Liegestütze gibt es auf dem Gipfel.', place: 'Innsbruck, Österreich' },
  b07: { bio: 'Schraubt abends an alten Mopeds, dazwischen ein paar Sätze.', place: 'Chemnitz, Deutschland' },
  b08: { bio: 'Drei feste Tage pro Woche, die lässt sie nie ausfallen.', place: 'Duisburg, Deutschland' },
  b09: { bio: 'Früher Handball, jetzt Büro. Holt sich die Form zurück.', place: 'Posen, Polen' },
  b10: { bio: 'Studiert, trainiert zwischen zwei Vorlesungen im Park.', place: 'Lyon, Frankreich' },
  b11: { bio: 'Ordentliche Technik, mag kurze Duelle nach der Schule.', place: 'Frankfurt, Deutschland' },
  b12: { bio: 'Läuferin. Liegestütze sind ihr Ausgleich nach langen Runden.', place: 'Göteborg, Schweden' },
  b13: { bio: 'Kocht gern, trainiert gern, redet beim Training zu viel.', place: 'Bologna, Italien' },
  b14: { bio: 'Ruhig und genau. Lieber eine weniger, dafür sauber.', place: 'Osaka, Japan' },
  b15: { bio: 'Skatepark am Nachmittag, Liegestütze zum Aufwärmen.', place: 'Bristol, England' },
  b16: { bio: 'Tanzt Salsa und hat mehr Ausdauer, als man denkt.', place: 'Valencia, Spanien' },
  b17: { bio: 'Vater von zwei Kindern, trainiert, wenn alle schlafen.', place: 'Mannheim, Deutschland' },
  b18: { bio: 'Kletterhalle dreimal die Woche. Die Schultern sind bereit.', place: 'Freiburg, Deutschland' },
  b19: { bio: 'Fährt bei jedem Wetter Rad und hasst es, Zweiter zu werden.', place: 'Utrecht, Niederlande' },
  b20: { bio: 'Morgens um sechs schon fertig mit dem ersten Training.', place: 'Lagos, Nigeria' },
  b21: { bio: 'Macht Kraftsport im Verein, zählt jede Wiederholung laut mit.', place: 'Kiel, Deutschland' },
  b22: { bio: 'Volleyballerin mit hartem Aufschlag und noch härterem Willen.', place: 'Split, Kroatien' },
  b23: { bio: 'Rechnet beruflich mit Zahlen, im Duell zählt nur eine.', place: 'Leicester, England' },
  b24: { bio: 'Bergbäuerin. Heuballen heben ist auch Training.', place: 'Berner Oberland, Schweiz' },
  b25: { bio: 'Hindernisläufe am Wochenende, Schlamm inklusive.', place: 'Hannover, Deutschland' },
  b26: { bio: 'Turnt seit der Grundschule, Körperspannung wie ein Brett.', place: 'Taipeh, Taiwan' },
  b27: { bio: 'Trainiert an der Stange im Park, Liegestütze nur als Dessert.', place: 'Buenos Aires, Argentinien' },
  b28: { bio: 'Crossfit jeden Tag, Pausen hält sie für ein Gerücht.', place: 'Hamburg, Deutschland' },
  b29: { bio: 'Ringer. Redet wenig, drückt viel.', place: 'Lwiw, Ukraine' },
  b30: { bio: 'Sprinterin mit Trainingsplan an der Kühlschranktür.', place: 'Dakar, Senegal' },
  b31: { bio: 'Calisthenics seit zehn Jahren, kennt jeden Park der Stadt.', place: 'Mailand, Italien' },
  b32: { bio: 'Kunstturnerin. Für sie ist das hier das Aufwärmprogramm.', place: 'Stuttgart, Deutschland' },
  b33: { bio: 'Karate seit der Kindheit. Jede Wiederholung gleich, jede sauber.', place: 'Sapporo, Japan' },
  b34: { bio: 'Holzfäller im Sommer, Eisbader im Winter.', place: 'Tromsø, Norwegen' },
  b35: { bio: 'Steht um fünf auf. Freiwillig. Jeden Tag.', place: 'Melbourne, Australien' },
  b36: { bio: 'Boxer mit eiserner Lunge, hundert am Stück sind Alltag.', place: 'Almaty, Kasachstan' },
  b37: { bio: 'Trainiert nachts, wenn die Stadt still ist.', place: 'Istanbul, Türkei' },
  b38: { bio: 'Kraftdreikämpfer. Der Boden gibt nach, er nicht.', place: 'Riga, Lettland' },
  b39: { bio: 'Hat noch kein Wochenduell ausgelassen. Kein einziges.', place: 'Tel Aviv, Israel' },
  b40: { bio: 'Macht tausend am Tag. Der Name ist kein Scherz.', place: 'Belgrad, Serbien' },
};
