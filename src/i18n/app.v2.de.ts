/** New texts of Onboarding, Settings, Food, Scanner, Schmiede and the information pages (Version 2, "Tinte"). */
import { num } from './format';

export const appV2 = {
  onboarding: {
    kicker: 'Willkommen',
    step: (n: number, total: number) => `Schritt ${n} von ${total}`,
    bigGoal: '100',
    bigGoalLine: 'Liegestütze am Stück',
    goalSub: 'Dazu Bauch, Ausdauer und ein robuster Körper.',
    doneKicker: 'Fertig',
  },
  food: {
    ringsLabel: (parts: string) => `Tagesbilanz: ${parts}`,
    ringPart: (label: string, value: number, goal?: number) => (goal ? `${label} ${num(value)} von ${num(goal)}` : `${label} ${num(value)}`),
  },
  info: {
    aboutTitle: 'Über Stahlkörper',
  },
  shop: {
    sample: 'Beispiel',
    shieldHeld: 'Schild da',
    shieldEmpty: 'Platz frei',
  },
};
