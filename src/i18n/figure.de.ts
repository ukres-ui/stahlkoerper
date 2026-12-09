/** German texts of the 3D exercise figure. Kept apart from de.ts on purpose. */
export type ViewName = 'side' | 'front' | 'top' | 'free';
export type AngleName = 'elbow' | 'knee' | 'hip' | 'line';

export const fig = {
  viewLabel: 'Ansicht',
  views: { side: 'Seite', front: 'Vorne', top: 'Oben', free: 'Frei' } as Record<ViewName, string>,
  viewHints: {
    side: 'Von der Seite ansehen',
    front: 'Von vorne ansehen',
    top: 'Von oben ansehen',
    free: 'Frei drehen, ziehen zum Drehen',
  } as Record<ViewName, string>,
  speedLabel: 'Tempo',
  speeds: { half: '0,5×', full: '1×' },
  speedHints: { half: 'Tempo 0,5×, halbe Geschwindigkeit', full: 'Tempo 1×, normale Geschwindigkeit' },
  play: 'Abspielen',
  pause: 'Pause',
  legendLabel: 'Arbeitende Muskeln',
  others: 'Übrige Muskeln',
  angles: { elbow: 'Ellbogen', knee: 'Knie', hip: 'Hüfte', line: 'Körperlinie' } as Record<AngleName, string>,
  anglesLabel: 'Gelenkwinkel',
};
