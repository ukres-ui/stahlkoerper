/** The balance of the day as thin rings in white steps (outside in: energy, protein, carbs, fat) with a quiet legend. */
import { appV2 } from '../../i18n/app.v2.de';
import { num } from '../../i18n/format';

export interface Ring {
  key: string;
  label: string;
  value: number;
  /** Nothing to stay under: the ring shows only its dotted track. */
  goal?: number;
  /** What the legend says at the right ("850 / 2.090 kcal"). */
  text: string;
  /** Far over the goal: the one place a ring turns to the warning colour. */
  over?: boolean;
}

/** Four white steps, from the outside in. */
const STEPS = [1, 0.7, 0.45, 0.25];

export function NutritionRings({ rings }: { rings: Ring[] }) {
  const four = rings.length > 3;
  const radii = four ? [68, 54, 40, 26] : [66, 48, 30];
  const stroke = four ? 9 : 12;
  const spoken = rings.map((r) => appV2.food.ringPart(r.label, Math.round(r.value), r.goal ? Math.round(r.goal) : undefined)).join(', ');
  return (
    <div class="fd-rings">
      <div class="fd-dial" role="img" aria-label={appV2.food.ringsLabel(spoken)}>
        <svg viewBox="0 0 160 160" aria-hidden="true">
          {rings.map((r, i) => {
            const ratio = r.goal ? Math.min(1, Math.max(0, r.value / r.goal)) : 0;
            return (
              <g key={r.key} style={{ '--o': STEPS[i] }}>
                <circle cx="80" cy="80" r={radii[i]} class={`fd-track${r.goal ? '' : ' free'}`} stroke-width={stroke} />
                <circle
                  cx="80"
                  cy="80"
                  r={radii[i]}
                  class={`fd-fill${r.over ? ' over' : ''}`}
                  stroke-width={stroke}
                  pathLength="100"
                  stroke-dasharray="100"
                  stroke-dashoffset={100 * (1 - ratio)}
                  visibility={ratio > 0 ? undefined : 'hidden'}
                  transform="rotate(-90 80 80)"
                />
              </g>
            );
          })}
        </svg>
      </div>
      <ul class="fd-legend">
        {rings.map((r, i) => (
          <li key={r.key} style={{ '--o': STEPS[i] }}>
            <i class="fd-dot" aria-hidden="true" />
            <span class="fd-leg-name">{r.label}</span>
            <b class="fd-leg-val num">{r.text}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "850 / 2.090 kcal", or only "850 g" when there is no goal. */
export const ringText = (value: number, goal: number | undefined, unit: string) => (goal ? `${num(value)} / ${num(goal)} ${unit}` : `${num(value)} ${unit}`);
