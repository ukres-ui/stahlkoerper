/** A line glass that fills with every drink: the level rises, a thin line marks the surface. */
import { addWater, removeLastWater } from '../../data/repo';
import { NUTRITION } from '../../domain/nutrition';
import type { DayKey } from '../../domain/types';
import { food as text } from '../../i18n/de';
import { num } from '../../i18n/format';
import { sounds } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Button, IconButton } from '../components/base';
import { Icon } from '../design/icons';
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
    <div class={`panel water tone-wasser${done ? ' done' : ''}`}>
      <svg class="glass" viewBox="0 0 80 120" aria-hidden="true">
        <defs>
          <clipPath id="glass-clip">
            <path d="M11 9 L69 9 L61.5 106 Q61 111 55 111 L25 111 Q19 111 18.5 106 Z" />
          </clipPath>
        </defs>
        <g clip-path="url(#glass-clip)">
          <g class="water-level" style={{ transform: `translateY(${level}px)` }}>
            <path class="wave" d="M-80 6 q20 8 40 0 t40 0 t40 0 t40 0 t40 0 V130 H-80 Z" />
            <path class="wave-line" d="M-80 6 q20 8 40 0 t40 0 t40 0 t40 0 t40 0" />
          </g>
        </g>
        <path class="glass-line" d="M10 8 L70 8 L62.5 107 Q62 113 55 113 L25 113 Q18 113 17.5 107 Z" />
      </svg>
      <div class="grow stack-s">
        <h3 class="sr-only">{text.water}</h3>
        <p class="water-num num" aria-live="polite">
          <span class="display">{num(ml)}</span>
          <span class="muted"> / {num(goal)} ml</span>
        </p>
        {done && (
          <p class="small water-done">
            <Icon name="check" size={16} /> {text.waterDone}
          </p>
        )}
        <div class="row-s">
          <Button small variant={done ? 'quiet' : 'ghost'} icon="plus" onClick={(e) => void add(e)}>
            {text.addWater}
          </Button>
          <IconButton icon="minus" label={text.removeWater} size={18} disabled={!ml} onClick={() => void removeLastWater(day)} />
        </div>
      </div>
    </div>
  );
}
