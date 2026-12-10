/** German texts for everything that can go wrong with the account, one per reason (services/account-failure.ts). */
import type { FailReason } from '../services/account-failure';

export const accountErrors = {
  reasons: {
    insecure:
      'Dein Browser kann hier nicht verschlüsseln. Das passiert, wenn die App nicht über eine sichere Adresse (https) geöffnet ist oder der Browser sehr alt ist. Öffne die App über ihre normale Adresse und versuch es noch einmal.',
    crypto: 'Der Schlüssel aus Name und Code ließ sich auf diesem Gerät nicht berechnen. Schließ die App ganz, öffne sie neu und versuch es noch einmal.',
    address: 'Die Server-Adresse stimmt nicht. Sie muss mit https:// anfangen. Lass das Feld am besten leer, dann nimmt die App die eingebaute Adresse.',
    offline: 'Keine Verbindung. Versuch es mit Internet noch einmal.',
    unreachable:
      'Der Server ist von diesem Gerät aus nicht erreichbar, obwohl Internet da ist. Oft liegt das an einem Werbeblocker, einem Kinder- oder WLAN-Filter oder an iCloud Privat-Relay. Probier es mit mobilen Daten oder schalte den Blocker für diese Seite aus.',
    timeout: 'Der Server hat zu lange nicht geantwortet. Die Verbindung ist gerade sehr langsam. Versuch es gleich noch einmal.',
    origin: 'Der Server hat diese App abgelehnt. Öffne die App über ihre normale Adresse, nicht über eine Kopie oder Vorschau.',
    server: 'Der Server hat gerade ein Problem. Das liegt nicht an dir. Versuch es in ein paar Minuten noch einmal.',
    answer:
      'Statt des Servers hat etwas anderes geantwortet. Das passiert bei WLANs mit Anmeldeseite (Hotel, Schule) oder bei einer falschen Server-Adresse. Probier ein anderes Netz oder mobile Daten.',
    unreadable: 'Die Daten im Konto lassen sich mit diesem Namen und Code nicht öffnen. Prüfe beides auf Tippfehler.',
    local: 'Die Daten auf diesem Gerät ließen sich nicht lesen. Schließ die App ganz, öffne sie neu und versuch es noch einmal.',
    storage:
      'Dieses Gerät lässt gerade nichts speichern. Das passiert im privaten Modus oder wenn der Speicher voll ist. Mach etwas Platz frei oder öffne die App normal (nicht privat).',
    tooBig: 'Deine Daten sind zu groß für das Konto. Die Sicherungsdatei in den Einstellungen geht trotzdem.',
    conflict: 'Ein anderes Gerät hat gleichzeitig gespeichert. Versuch es gleich noch einmal.',
    unknown: 'Das hat nicht geklappt. Versuch es gleich noch einmal.',
  } satisfies Record<FailReason, string>,
  /** The app threw something nobody expected. Shown with the technical note. */
  crash: 'Da ist etwas Unerwartetes schiefgegangen. Schließ die App ganz, öffne sie neu und versuch es noch einmal.',
  notSaved:
    'Du bist angemeldet, aber dieses Gerät konnte die Anmeldung nicht speichern (privater Modus oder Speicher voll). Nach dem Schließen der App musst du dich neu anmelden.',
  /** The small technical note behind the text, to tell failures apart when asking for help. */
  detail: (note: string) => ` (Hinweis für die Fehlersuche: ${note})`,
};
