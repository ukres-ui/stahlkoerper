/** Texts of the street map under a route. */
export const map = {
  credit: '© OpenStreetMap-Mitwirkende',
  creditUrl: 'https://www.openstreetmap.org/copyright',
  label: (km: string) => `Karte mit deiner Strecke, ${km}`,
  liveLabel: 'Karte mit deiner Position',
  offline: 'Kein Netz: Karte ohne Hintergrund',
  slow: 'ruhig',
  fast: 'schnell',
  paceLegend: 'Farbe der Linie: von ruhig bis schnell',
  unlock: 'Karte bewegen',
  lock: 'Karte feststellen',
  start: 'Start',
  finish: 'Ziel',
  km: (n: number) => `Kilometer ${n}`,
  settingLabel: 'Karte bei Läufen',
  settingHint: 'Zeigt Straßen, Wälder und Wege unter deiner Strecke. Die Kartenbilder kommen von OpenStreetMap. Aus: nur die eigene Zeichnung, ganz ohne Netz.',
  creditLink: 'openstreetmap.org/copyright',
};
