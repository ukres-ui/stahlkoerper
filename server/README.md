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
