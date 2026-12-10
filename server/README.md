# Sync-Server für Stahlkörper

Ein winziger Server (Cloudflare Worker + KV-Speicher, kostenlos). Er speichert pro Konto **einen verschlüsselten Klumpen**
und sonst nichts. Name und Code des Kontos verlassen das Handy nie.

## Einrichten (einmalig, etwa 5 Minuten)

1. Doppelklick auf `Sync-Server einrichten.bat`.
2. Im Browser bei Cloudflare einloggen oder gratis registrieren.
3. Das Skript legt den Speicher an, lädt den Server hoch und trägt die Adresse in `src/services/sync-config.ts` ein.
4. App neu bauen und ausliefern (oder die Adresse in der App unter Einstellungen > Konto eintragen).

## Wie es funktioniert

- `GET /v1/<id>` liefert den gespeicherten Klumpen, `PUT /v1/<id>` speichert ihn.
- `<id>` ist ein Hash aus Name und Code (64 Hex-Zeichen), der Schlüssel zum Entschlüsseln ein zweiter, unabhängiger Hash.
- Jeder Stand hat ein zufälliges Versions-Zeichen. Wer schreiben will, muss den bisherigen Stand mitschicken (`If-Match`).
  Hat inzwischen ein anderes Gerät geschrieben, kommt `409`, und das Gerät legt beide Stände zusammen.
- Die App legt Zeilen per Zeit zusammen: die neuere Version einer Zeile gewinnt, nichts geht verloren.

## Grenzen (ehrlich)

- Wer Name **und** Code errät, kann die Daten lesen und überschreiben. Der Code ist das Passwort: lang und ungewöhnlich wählen.
  Der Server kann Fehlversuche nicht zählen, weil er Name und Code nie sieht; geraten wird auf dem eigenen Rechner.
- Gelöschte Einträge können von einem anderen Gerät zurückkommen (zusammengelegt wird per Vereinigung).
- KV ist nicht streng gleichzeitig: bei zwei Schreibvorgängen im selben Augenblick kann einer verlorengehen. Die App merkt es beim nächsten
  Abgleich und legt beide Stände zusammen.
- Gratis-Grenzen bei Cloudflare: etwa 1000 Schreibvorgänge pro Tag. Die App schreibt höchstens alle paar Sekunden nach Änderungen.
- Die Herkunfts-Prüfung (`ALLOWED_ORIGIN`) schützt nur vor fremden Webseiten, nicht vor Skripten.

# Arena: Live-Duelle, Weltrangliste, Wochenliga

Seit Dezember 2026 kann derselbe Server auch Duelle zwischen zwei echten Spielern. Alles läuft im **kostenlosen**
Cloudflare-Paket (Durable Objects mit SQLite, WebSockets mit Ruhezustand). Dateien: `arena.js` (Server-Teile),
`arena-rules.js` (reine Regeln: Elo, Ränge, Formate, Plausibilität, Spitznamen, Wochen). Die Prüfung einer gemeldeten
Wiederholungs-Zeitreihe, die Elo-Schritte und die Bot-Namen sind die Dateien der App selbst
(`../src/domain/arena/plausibility.ts`, `elo.ts`, `bots.ts`); `wrangler deploy` bündelt sie mit, deshalb immer aus dem ganzen
Projekt heraus hochladen, nicht nur aus einer Kopie dieses Ordners.

## Die drei Objekte

- `Ranking` (eins für alle): Spieler mit öffentlicher Id, Spitzname, Elo, Kampfzahl; Wochen-Liegestütze je ISO-Woche und Liga;
  rechnet jede Elo-Änderung selbst.
- `Lobby` (eins für alle): wer gerade einen Gegner sucht. Gepaart wird je Format nach Elo-Nähe; der erlaubte Abstand wächst
  mit der Wartezeit (120 Punkte + 100 je Sekunde). Nach 10 s ohne Gegner meldet der Server "niemand da".
- `Room` (eins je Duell): beide bereit, Countdown mit Server-Zeit (5 s), Zählerstände, Bravo, Aufgabe, Verbindungsabbruch
  (15 s Zeit zum Wiederkommen), Ende. Der Raum prüft jeden Stand und fragt `Ranking` nach der Elo-Änderung.

## Wer ist wer

Die App schickt ihre Konto-Adresse (dieselbe geheime Adresse wie bei `/v1/<id>`) im Kopf `Authorization: Bearer <id>`.
Der Server prüft einmal, dass es das Konto im Speicher gibt, und macht daraus mit einem geheimen Salz (HMAC-SHA-256) eine
**öffentliche Spieler-Id** (24 Hex-Zeichen). Die Konto-Adresse wird in der Arena weder gespeichert noch ausgegeben.
Das Salz ist das Secret `ARENA_SALT`, falls gesetzt (`npx wrangler secret put ARENA_SALT`); sonst erzeugt `Ranking` es einmal
und behält es. **Nicht nachträglich setzen oder ändern:** dann bekämen alle Spieler eine neue Id und fingen bei 1000 an.

WebSockets können im Browser keine Köpfe mitschicken. Dafür holt die App ein Ticket (`POST /arena/v1/ticket`, 3 Minuten
gültig, vom Server signiert) und gibt es im Feld `Sec-WebSocket-Protocol` mit, nie in der Adresse.

## Routen (alle unter `/arena/v1/`)

| Route | Zweck |
| --- | --- |
| `GET health` | Erreichbar? Ohne Anmeldung. |
| `POST me` | Eigenen Spieler lesen; legt ihn beim ersten Mal an (Elo 1000, kein Spitzname, Liga aus). |
| `DELETE me` | Eigenen Spieler aus Rangliste und Liga löschen. Es gibt keine Route, die fremde Spieler löscht. |
| `POST nickname` `{nickname, check?}` | Spitzname prüfen oder setzen: 3 bis 16 Zeichen, Buchstaben/Ziffern/`._-`, Sperrliste, eindeutig, das erste Setzen frei, danach eine Änderung pro Tag. |
| `POST settings` `{league}` | Wochenliga an/aus. |
| `POST ticket` | Ticket für einen WebSocket. |
| `GET lobby/<format>` (WebSocket) | Gegner suchen: `searching`, dann `found` (Raum, Gegner-Spitzname, Elo, Rang) oder `nobody`. |
| `GET room/<raum>` (WebSocket) | Das Duell. |
| `GET world` | Weltrangliste: beste 100 und der eigene Platz. Nur Spieler mit Spitzname und mindestens einem gewerteten Kampf. |
| `GET league?week=current\|previous` | Wochenliga der eigenen Rangstufe: beste 100 und der eigene Platz. |
| `POST bot-match` | Einen Kampf gegen einen Bot melden (siehe Grenzen). |
| `POST pushups` `{count}` | Trainings-Liegestütze für die Wochenliga, höchstens 600 am Tag. |

Die Herkunfts-Prüfung ist dieselbe wie bei den Sync-Routen. Anfragen sind auf 16 KB begrenzt, Socket-Nachrichten auf 300 Zeichen,
jeder Spieler auf 90 Anfragen pro Minute.

## Was der Server prüft

- Live-Duell: Der Stand kommt als Gesamtzahl. Gutgeschrieben wird höchstens eine Wiederholung je 420 ms (bis zu 6 dürfen sich
  nach einem Netz-Hänger stauen), höchstens etwa 100 pro Minute, nichts vor dem Startsignal, nichts nach dem Ende.
  Ein Sprung um mehr als 12 auf einmal, der auch nicht in die Zeit seit dem letzten übereinstimmenden Stand passt, ist eine
  Verwarnung; bei der dritten ist das Duell für den Springer verloren. (Wer nach einem Funkloch nachliefert, wird nicht bestraft.)
- Bravo: höchstens alle 5 Wiederholungen und alle 8 s (0,8 s Netz-Spielraum), mit der Obergrenze des Formats (Sprint 4,
  Marathon 6, Wettlauf 3).
- Elo wie in der App (`../src/domain/arena/elo.ts`, wird mitgebündelt): in den ersten 30 Kämpfen zählt ab dem dritten Sieg
  (oder der dritten Niederlage) in Folge der Schritt doppelt.
- Formate wie in der App: Sprint 60 s; Marathon raus nach 6 s Pause (10 s bis zur ersten), Ende wenn beide raus sind oder
  der Verbliebene vorbeizieht, spätestens nach 10 min oder bei 150 Punkten; Wettlauf bis 25, höchstens 4 min.
- Haben beide null Wiederholungen, zählt das Duell nicht. Wer vor dem Start geht, bricht es ohne Wertung ab.

## Grenzen (ehrlich)

- **Ein Handy kann immer lügen.** Der Server sieht keine Kamera, nur Zahlen. Er verhindert Unmögliches (zu schnell, zu viel,
  Sprünge, maschinengleichmäßig), nicht Erfundenes im glaubwürdigen Tempo.
- **Bot-Kämpfe** finden nur auf dem Handy statt und werden danach gemeldet (Bot-Elo, Format, eigene Zeitreihe, Ergebnis). Der Server
  prüft die Zeitreihe (ein Sprint-Sieg braucht die volle Minute, ein früher Wettlauf-Sieg die 25), rechnet die Elo selbst und
  begrenzt den Schaden: höchstens 40 gemeldete Bot-Kämpfe am Tag, ein Bot zählt
  höchstens als 400 Punkte stärker als man selbst, Bot-Siege heben die Server-Elo um höchstens 120 Punkte pro Tag, jede Meldung
  zählt einmal. Die Zahl in der Weltrangliste (Server-Elo) kann deshalb etwas von der Zahl in der App abweichen.
- Wer Name und Code eines Kontos kennt, kann auch dessen Arena-Spieler benutzen (wie bei den Daten).
- Zwei Konten derselben Person könnten sich gegenseitig Punkte zuschieben; dagegen gibt es keine Sperre.
- Der Zähler für Anfragen pro Minute lebt im Arbeitsspeicher und fängt nach einer Ruhepause des Objekts neu an.
- Die Sperrliste für Spitznamen fängt das Offensichtliche, nicht alles.
- Gratis-Grenzen bei Cloudflare (Stand Ende 2026): etwa 100 000 Anfragen an Durable Objects pro Tag und 100 000 geschriebene Zeilen
  pro Tag. Ein Duell braucht grob 100 bis 200 davon; das reicht für einige hundert Duelle am Tag. Ist die Grenze erreicht,
  antwortet die Arena bis Mitternacht (UTC) mit Fehlern, und die App spielt gegen Bots weiter. Es entstehen keine Kosten.

## Lokal prüfen

`npm run simulate:arena-server` (im Projektordner). Das Skript startet `wrangler dev --local` auf Port 8791, lässt zwei
Spieler mit dem echten Netz-Code der App einen Sprint und einen Wettlauf spielen und prüft Rangliste, Liga, Bot-Meldungen und
Schummel-Abwehr. Dauer etwa zwei Minuten (ein Sprint dauert wirklich 60 s), deshalb nicht in `simulate:all`.
Gegen den echten Server: `ARENA_URL=https://… npm run simulate:arena-server`; es benutzt nur eigene Wegwerf-Konten und löscht sie wieder.
