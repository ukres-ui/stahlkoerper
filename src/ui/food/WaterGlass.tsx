/** A glass that fills with every drink, with a wave on the surface. */
import { addWater, removeLastWater } from '../../data/repo';
import { NUTRITION } from '../../domain/nutrition';
import type { DayKey } from '../../domain/types';
import { food as text } from '../../i18n/de';
import { num } from '../../i18n/format';
import { sounds } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Button, IconButton } from '../components/base';
import { burstAt } from '../fx/sparks';

export function WaterGlass({ day, ml, goal }: { day: DayKey; ml: number; goal: number }) {
  const ratio = goal > 0 ? Math.min(1, ml / goal) : 0;
  const level = 108 - ratio * 96;
  const done = goal > 0 && ml >= goal;

  const add = async (event: MouseEvent) => {
    sounds.water();
    haptics.tap();
    if (!done && ml + NUTRITION.waterStepMl >= goal) {
      sounds.success();
      burstAt(event.clientX, event.clientY, 30);
    }
    await addWater(day, NUTRITION.waterStepMl);
  };

  return (
    <div class={`panel water${done ? ' done' : ''}`}>
      <svg class="glass" viewBox="0 0 80 120" aria-hidden="true">
        <defs>
          <clipPath id="glass-clip">
            <path d="M10 8 L70 8 L62 112 L18 112 Z" />
          </clipPath>
        </defs>
        <g clip-path="url(#glass-clip)">
          <g class="water-level" style={{ transform: `translateY(${level}px)` }}>
            <path class="wave back" d="M-80 4 q20 -8 40 0 t40 0 t40 0 t40 0 t40 0 V130 H-80 Z" />
            <path class="wave front" d="M-80 6 q20 8 40 0 t40 0 t40 0 t40 0 t40 0 V130 H-80 Z" />
          </g>
          {ml > 0 && (
            <g class="bubbles">
              <circle cx="30" cy="105" r="2" />
              <circle cx="46" cy="108" r="1.5" />
              <circle cx="55" cy="102" r="2.5" />
            </g>
          )}
        </g>
        <path class="glass-line" d="M10 8 L70 8 L62 112 L18 112 Z" />
      </svg>
      <div class="grow stack-s">
        <h3>{text.water}</h3>
        <p class="lead num" aria-live="polite">
          {num(ml)} / {num(goal)} ml
        </p>
        {done && <p class="good small">{text.waterDone}</p>}
        <div class="row-s">
          <Button small icon="plus" onClick={(e) => void add(e)}>
            {text.addWater}
          </Button>
          <IconButton icon="minus" label={text.removeWater} size={18} onClick={() => void removeLastWater(day)} />
        </div>
      </div>
    </div>
  );
}
