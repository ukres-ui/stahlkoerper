/** Texts of "Nach Updates suchen" in the settings. */
import { time } from './format';

export const updateV3 = {
  title: 'Updates',
  check: 'Nach Updates suchen',
  checking: 'Suche läuft …',
  apply: 'Jetzt aktualisieren',
  upToDate: (version: string) => `Du hast die neueste Version (${version}).`,
  ready: 'Eine neue Version ist bereit. Deine Daten bleiben, die App lädt sich einmal neu.',
  offline: 'Du bist offline. Verbinde dich mit dem Internet und suche dann nochmal.',
  error: 'Das Suchen hat nicht geklappt. Versuche es später nochmal.',
  unsupported: 'In diesem Browser lädt sich die App nicht von selbst. Öffne sie neu, um die neueste Version zu bekommen.',
  idle: (version: string) => `Installiert: Version ${version}.`,
  lastChecked: (at: number) => `Zuletzt geprüft um ${time(at)} Uhr.`,
};
