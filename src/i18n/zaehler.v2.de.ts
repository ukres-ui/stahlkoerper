/** Texts of the counter, the workout player, the timer and the exercise practice in Version 2 ("Tinte"). */

export const zaehler = {
  /** The big number of the camera counter. */
  cleanReps: 'saubere Wiederholungen',
  /** Three thin readings under the number: what the camera measured in the last repetition. */
  values: {
    depth: 'Tiefe',
    back: 'Rücken',
    pace: 'Tempo',
  },
  /** Title line at the top of the camera counter: exercise and, when known, which set. */
  line: (name: string, sub?: string) => (sub ? `${name}, ${sub}` : name),
  /** Added to the caption when a set has a target. */
  goalSuffix: (n: number) => `, Ziel ${n}`,
  /** The tap counter and the beat counter. */
  tempoLabel: 'Sekunden pro Wiederholung',
  tempoCounted: 'Wiederholungen',
  /** Marks the way of counting that was used last. */
  lastUsed: 'zuletzt benutzt',
};
