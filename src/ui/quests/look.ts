/** How a quest looks and where it gets done: symbol, area colour and the page behind it. */
import { derived, appData } from '../../data/store';
import { href } from '../../app/router';
import { tripProgress } from '../../domain/journey';
import type { Quest, QuestArea, QuestId, QuestKind, QuestLevel } from '../../domain/quest-data';
import { unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { unlockSpeech } from '../../services/speech';
import { trips } from '../cardio/trip-store';
import type { IconName } from '../design/icons';
import { recall } from '../remember';

/** The camera counter, with the variant counted last. */
const countHref = () => href('zaehler', { mode: 'camera', ex: recall('variant', 'pushup_std') });
const plankHref = () => href('ueben', { id: 'plank' });
const walkHref = () => href('lauf', { kind: derived.value.todayPlan.type === 'run' ? 'run' : 'walk' });
const mealHref = () => href('essen', { add: 1 });
const waterHref = () => href('essen', { show: 'water' });
const stretchHref = () => href('player', { w: 'mobility' });
const trainingHref = () => href('training');

interface Look {
  icon: IconName;
  to: (q: Quest) => string;
}

export const LOOK: Record<QuestKind, Look> = {
  pushTotal: { icon: 'dumbbell', to: countHref },
  pushLight: { icon: 'heart', to: countHref },
  plankTotal: { icon: 'timer', to: plankHref },
  plankHold: { icon: 'clock', to: plankHref },
  pyramid: { icon: 'peak', to: countHref },
  tempo: { icon: 'metronome', to: countHref },
  formMaster: { icon: 'camera', to: countHref },
  beatWeek: { icon: 'trophy', to: countHref },
  weakSpot: {
    icon: 'target',
    to: (q) => (q.arg?.group ? href('player', { w: q.arg.group === 'sixpack' ? 'core' : `focus-${q.arg.group}`, warm: 1, stretch: 1 }) : href('muskeln')),
  },
  recordTry: { icon: 'medal', to: countHref },
  moveMinutes: { icon: 'run', to: walkHref },
  wayKm: { icon: 'route', to: walkHref },
  longSession: { icon: 'walk', to: walkHref },
  protein: { icon: 'food', to: mealHref },
  proteinMeals: { icon: 'food', to: mealHref },
  logMeals: { icon: 'edit', to: mealHref },
  water: { icon: 'water', to: waterHref },
  waterSeries: { icon: 'repeat', to: waterHref },
  newExercise: { icon: 'sparkles', to: (q) => (q.arg?.exercise ? href('ueben', { id: q.arg.exercise }) : href('uebungen')) },
  doubleDay: { icon: 'swap', to: trainingHref },
  stretch: { icon: 'body', to: stretchHref },
  mobility: { icon: 'moon', to: stretchHref },
  weigh: { icon: 'scale', to: () => href('essen', { body: 1 }) },
  varietyDay: { icon: 'star', to: trainingHref },
  earlyBird: { icon: 'sun', to: trainingHref },
  quality: { icon: 'camera', to: countHref },
};

/** The ten quests of the first version had no area; this is the one they get when an old day is shown. */
const LEGACY_AREA: Record<QuestId, QuestArea> = {
  pushTotal: 'kraft',
  pushLight: 'kraft',
  plankTotal: 'kraft',
  moveMinutes: 'ausdauer',
  protein: 'essen',
  water: 'wasser',
  logMeals: 'essen',
  mobility: 'entdecken',
  quality: 'kraft',
  weigh: 'entdecken',
};

export const areaOf = (q: Quest): QuestArea => q.area ?? LEGACY_AREA[q.id as QuestId] ?? 'kraft';
export const levelOf = (q: Quest): QuestLevel => q.level ?? 'normal';

/** Name of the place a running trip leads to, if one runs. Quests of a distance mention it. */
export function runningTrip(): string | undefined {
  const data = trips.value;
  if (!data) return undefined;
  for (const group of ['foot', 'bike'] as const) {
    const trip = data[group];
    if (trip && tripProgress(appData.value.cardio, trip, group).arrivedAt === undefined) return trip.to.name;
  }
  return undefined;
}

/** Browsers only allow sound and voice after a tap, so the links into an activity unlock both. */
export function prime() {
  unlockAudio();
  unlockSpeech();
  haptics.tap();
}
