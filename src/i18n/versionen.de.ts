/** Version overview: what came with which version and when (Einstellungen → Versionen, and the news sheet after an update). */
import type { DayKey } from '../domain/types';

export interface Version {
  /** 2.0.2 */
  id: string;
  /** Day of the release. */
  day: DayKey;
  /** One line that says what the version was about. */
  title: string;
  /** What changed, in simple words. */
  points: readonly string[];
}

export const versionsText = {
  title: 'Versionen',
  intro: 'Was seit dem Start dazugekommen ist, die neueste Version zuerst.',
  installed: 'Installiert',
  /** Link in the settings. */
  link: 'Versionen ansehen',
  /** News sheet after an update. */
  sheetTitle: (version: string) => `Neu in Version ${version}`,
  seeAll: 'Alle Versionen ansehen',
  /** Sheet that is cut short because more than two versions came in one go. */
  more: 'Dazu kommt noch mehr aus früheren Versionen.',
};

/** Newest first. Add a new entry at the top with every release; the id must match package.json. */
export const versions: readonly Version[] = [
  {
    id: '2.0.2',
    day: '2026-12-20',
    title: 'Versionen im Blick',
    points: [
      'Neue Seite „Versionen“ in den Einstellungen: Du siehst, was mit welcher Version und an welchem Tag dazugekommen ist.',
      'Nach jedem Update zeigt dir die App kurz, was neu ist, auch bei kleinen Fehlerbehebungen.',
      'Hast du mehrere Versionen auf einmal übersprungen, siehst du die Neuigkeiten von den letzten beiden.',
    ],
  },
  {
    id: '2.0.1',
    day: '2026-12-20',
    title: 'Fehlerbehebung',
    points: [
      'Untere Leiste: Der Strich unter dem aktiven Tab sitzt jetzt auch auf iPad, im Querformat und am Computer genau auf dem Tab. Das Symbol springt am Ende nicht mehr, und beim Drücken gibt es eine kleine Rückmeldung.',
      'Daten: „Alles ersetzen“ beim Import holt keine alten Daten mehr zurück. „Alle Daten löschen“ hängt nicht mehr, wenn ein alter Tab offen ist. Speicherfehler werden gemeldet statt verschluckt.',
      'Kamera und Wege: Die Kamera geht nach schnellem Wechseln wieder aus. Der Zähler hört wegen eines einzelnen schlechten Bildes nicht mehr auf. Die Speichern-Knöpfe bleiben nach einem Fehler benutzbar. Kurze UPC-E-Barcodes werden erkannt.',
      'Regeln: Hantel-Gewichte frieren die App nicht mehr ein, auch mit sehr vielen Scheiben. GPS-Ausreißer machen die Strecke nicht mehr zu lang. Ein Look wird auch mit zwei Geräten nur einmal bezahlt. Die Essenssuche findet Namen mit Akzent, zum Beispiel „Crème fraîche“ mit „creme“.',
      'Arena und Üben: Ein Bot wird nur einmal gewählt, der Spitznamen-Check hängt nicht mehr, der Versus-Bildschirm passt auf kleine Handys, und der Tipp-Zähler geht auch mit der Tastatur.',
      'Oberfläche: Texte und Knöpfe passen jetzt auch auf sehr schmalen Handys. Aus „1 Wiederholungen“ wird „1 Wiederholung“. Die Spielregeln erklären die neuen Quests und das Schmieden.',
    ],
  },
  {
    id: '2.0.0',
    day: '2026-12-18',
    title: 'Stahlkörper 2: neuer Look',
    points: [
      'Neues Aussehen „Tinte“: Schwarz-Weiß mit einer Farbe für jeden Bereich. Orange steht für Kraft, Blau für Ausdauer, Grün für Essen, Türkis für Wasser, Violett für Arena, Gold für Funken und Pink für Entdecken.',
      'Neues Logo und eine neue Startanimation.',
      'Heute ist übersichtlicher: Jeder Ring hat seine eigene Farbe, die Überschriften sind kurz, die Schrift ist heller. Es gibt vier Tabs: Heute, Training, Arena und Du.',
      'Neue Quests: eine Hauptquest und eine Auswahl aus 25 Arten, drei Schwierigkeiten, eine Wochen-Reihe und eine Tagesrunde.',
      'Die Muskelkarte zeigt, wie warm jeder Muskel ist: von Blau (kalt) bis Rot (heiß).',
      'Schmiede und Shop sind neu: ein Ziel mit Fortschritt, acht Rezepte zum Schmieden und eine Sammlung.',
      'Der Tracker prüft die Form bei mehr Übungen und sagt dir, wie du das Handy hinstellst.',
      'Jeden Tag ein Spruch mit Quelle, auch von Sportlern.',
      'In den Einstellungen kannst du nach Updates suchen. Die App sucht auch von selbst.',
      'Deine Daten werden beim ersten Start in eine neue Datenbank kopiert. Die alte bleibt unverändert als Sicherung auf dem Gerät.',
    ],
  },
  {
    id: '1.4.0',
    day: '2026-12-11',
    title: 'Meine Reise und ein Training, das mitwächst',
    points: [
      '„Meine Reise“ unter Ausdauer: von deinem Ort zu einem Wunschziel, getrennt für Fuß und Rad.',
      'Hanteln eintragen (Einstellungen, Geräte): Die App rechnet aus, welche Gewichte du bauen kannst.',
      'Das Training wächst mit. Sag am Ende „Zu leicht“, „Passt“ oder „Zu schwer“.',
      'Sixpack in 12 Leveln und 22 neue Übungen, auch für Bizeps, Rücken und Klimmzüge.',
      'Die Muskelkarte zeigt gestreift, was zu kurz kommt, mit einem Knopf zum Aufholen.',
      'Viele kleine Animationen, und Knöpfe fühlen sich beim Drücken an.',
    ],
  },
  {
    id: '1.3.1',
    day: '2026-12-10',
    title: 'Aufgeräumt',
    points: [
      'Der Drache ist wieder weg. Die Truhen mit Beute liegen jetzt in der Schmiede.',
      'Das Wochenziel startet gleich die passende Aktivität.',
      'Gemalte Symbole gibt es nur noch groß, wo sie gut aussehen.',
      'Neues Symbol für Heute und ein neues Bild für das Wochenziel.',
    ],
  },
  {
    id: '1.3.0',
    day: '2026-12-10',
    title: 'Wecker, Muskelkarte und neue Startseiten',
    points: [
      'Ein Liegestütz-Wecker.',
      'Ein Glut-Drache mit Beute-Truhen (in 1.3.1 wieder entfernt, die Truhen blieben).',
      'Eine 3D-Muskelkarte.',
      'Neue Seiten für Heute und für Ausdauer.',
      'Gemalte Symbole und 3D-Übungsbilder überall.',
      'Klügere Voreinstellungen und weniger Fragen, die sich wiederholen.',
    ],
  },
  {
    id: '1.2.1',
    day: '2026-12-10',
    title: 'Schnelle Korrektur',
    points: [
      'Gemalte Rang-Wappen sowie kleine Gegner und Tagesbilder.',
      'Eine Karte mit Orten in deiner Nähe.',
      'Die installierte iPhone-App fragt nicht mehr ständig nach der Kamera.',
      '„Schon gespeichert“ statt doppelt speichern.',
      'Der 3D-Knopf ist jetzt gut zu sehen, und es gibt Abkürzungen zu den Quests.',
    ],
  },
  {
    id: '1.2.0',
    day: '2026-12-10',
    title: 'Die Arena',
    points: [
      'Duell-Arena mit Bots, Bossen, Rängen und einer Liga.',
      'Eine größere Stahl-Bilanz mit einem Bild zum Teilen.',
      'Neue Münze und neue Hintergründe.',
      'Die Qualität der Wiederholungen wird fairer bewertet.',
      'Viele kleine Angleichungen, damit alles ähnlich aussieht und sich ähnlich bedient.',
    ],
  },
  {
    id: '1.1.0',
    day: '2026-12-10',
    title: 'Konto, Stimme, Karte und Schmiede',
    points: [
      'Ein Konto mit Name und Code: Deine Daten sind verschlüsselt auf jedem Gerät da. Mit einem Wiederherstellungsschlüssel kommst du wieder rein, falls du etwas vergisst.',
      'Funken und die Schmiede: Aus XP werden Funken, mit denen du Schilde für die Serie und Looks kaufst.',
      'Eine eigene Stimme aufnehmen. Musik aus anderen Apps läuft weiter.',
      'Besserer Barcode-Scanner: Mengen in ml, Wasser und eigene Produkte.',
      'Eine Karte mit Straßen und Wäldern.',
      'Tagesziele, die zu Alter, Gewicht und Fortschritt passen.',
      'Übungen starten direkt mit Kamera-Coaching.',
      'Ein echter 3D-Körper für die Figur und ein Zähler, der toleranter zählt.',
      'Eine Wochen-Serie und eine kleine Feier bei Serien-Meilensteinen.',
    ],
  },
  {
    id: '1.0.0',
    day: '2026-12-08',
    title: 'Die erste Version',
    points: [
      'Liegestütz-Programm in fünf Phasen, Trainings-Player und Übungsbibliothek mit animierter Figur.',
      'Zählen mit der Kamera, mit Tippen oder im Takt.',
      'Core, Ganzkörper, HIIT und Mobility.',
      'GPS-Läufe, Spaziergänge und Radtouren, Intervall-Timer und ein 9-Wochen-Laufstart.',
      'Essenstagebuch mit 427 Lebensmitteln, Barcode-Scanner, Wasser und Gewicht.',
      'XP, Level, Serien mit Schilden, Tagesquests, 76 Abzeichen, Wochenbericht und Bilder zum Teilen.',
      'Wochenplan mit Tauschen, Urlaub und Kalender-Export.',
      'Funktioniert ohne Internet, dunkel und hell, mit Backup und Export.',
    ],
  },
];
