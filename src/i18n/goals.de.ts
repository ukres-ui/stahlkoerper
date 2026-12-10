/** Texts of the automatic daily goals (domain/goals.ts). Neutral on purpose: goals are an orientation, never pressure. */
import type { GoalWhy, MissingField } from '../domain/goals';

type Reasons = Record<Exclude<GoalWhy, 'body'>, string> & { body: (kg: string) => string };

const moved = {
  raised: 'Leicht erhöht, weil du es zuletzt oft geschafft hast.',
  lowered: 'Etwas zurückgenommen, weil es zuletzt selten gepasst hat. Das ist okay.',
  manual: 'Von dir festgelegt.',
  legacy: 'Festes Ziel aus den Einstellungen.',
};

export const goals = {
  title: 'Deine Ziele heute',
  open: 'Warum diese Ziele?',
  names: { water: 'Wasser', protein: 'Eiweiß', kcal: 'Energie', push: 'Liegestütze nebenbei' },
  why: {
    water: { ...moved, fallback: 'Standardwert, weil dein Gewicht fehlt.', body: (kg: string) => `Aus deinem Gewicht berechnet: ${kg} kg, etwa 35 ml pro kg.` } satisfies Reasons,
    protein: { ...moved, fallback: 'Standardwert, weil dein Gewicht fehlt.', body: (kg: string) => `Aus deinem Gewicht (${kg} kg) und deinem Training berechnet.` } satisfies Reasons,
    kcal: { ...moved, fallback: 'Standardwert. Mit Gewicht, Größe und Geburtsjahr wird er persönlich.', body: () => 'Aus Gewicht, Größe, Alter und deinen Trainings der letzten Wochen berechnet.' } satisfies Reasons,
    push: { ...moved, fallback: '', body: () => 'Die Hälfte deines Rekords, an Trainingstagen ohne Liegestütz-Einheit.' } satisfies Reasons,
  },
  pushRest: 'Heute frei: Ruhetag.',
  pushPlan: 'Heute gilt dein Trainingsplan.',
  trainingBonus: (ml: number) => `Heute ist Trainingstag, deshalb sind ${ml} ml extra dabei.`,
  kcalMinor: 'Ein Richtwert, kein Limit. Dein Körper wächst noch und braucht an aktiven Tagen eher mehr.',
  activity: (days: string) => `Gerechnet mit ${days} Trainingstagen pro Woche.`,
  /** One quiet line under the rings on the home screen. */
  line: {
    raised: (name: string) => `${name} leicht erhöht, weil du es zuletzt oft geschafft hast.`,
    lowered: (name: string) => `${name} etwas zurückgenommen, weil es zuletzt selten gepasst hat.`,
    training: (ml: number) => `Wasser heute ${ml} ml höher, weil Trainingstag ist.`,
  },
  missing: { weightKg: 'dein Gewicht', heightCm: 'deine Größe', birthYear: 'dein Geburtsjahr' } satisfies Record<MissingField, string>,
  hint: (fields: string[]) => {
    const list = fields.length > 1 ? `${fields.slice(0, -1).join(', ')} und ${fields[fields.length - 1]}` : fields[0];
    return `Trag ${list} ein, dann passen die Ziele besser zu dir.`;
  },
  hintGo: 'Eintragen',
  settings: {
    auto: 'Ziele automatisch anpassen',
    autoHint: 'Wasser, Eiweiß, Energie und Tagesquests richten sich nach deinem Körper und deinem Training. Schaffst du ein Ziel oft, wächst es ein wenig. Klappt es selten, wird es wieder leichter.',
    now: (water: string, protein: string) => `Im Moment: ${water} Wasser, ${protein} Eiweiß.`,
    nowKcal: (kcal: string) => ` Energie etwa ${kcal}.`,
    waterManual: 'Dein Wasser-Ziel hast du selbst festgelegt.',
    waterAuto: 'Wieder automatisch',
    manualWins: 'Trägst du unten selbst ein Ziel ein, gilt immer deins.',
  },
  food: {
    eaten: 'kcal gegessen',
    guide: (kcal: string) => `Richtwert: ungefähr ${kcal} am Tag`,
  },
};
