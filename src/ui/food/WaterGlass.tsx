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
            <path d="M11 9 L69 9 L61.5 106 Q61 111 55 111 L25 111 Q19 111 18.5 106 Z" />
          </clipPath>
          <linearGradient id="glass-water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#8fe0ff" />
            <stop offset="0.35" stop-color="#3a9df0" />
            <stop offset="1" stop-color="#1b4fb4" />
          </linearGradient>
          {/* Round glass: bright at the edges, clear in the middle. */}
          <linearGradient id="glass-body" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#cfe6ff" stop-opacity="0.28" />
            <stop offset="0.22" stop-color="#cfe6ff" stop-opacity="0.05" />
            <stop offset="0.75" stop-color="#cfe6ff" stop-opacity="0.03" />
            <stop offset="1" stop-color="#cfe6ff" stop-opacity="0.2" />
          </linearGradient>
        </defs>
        <ellipse cx="40" cy="116" rx="27" ry="3.5" fill="#000" opacity="0.35" />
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
        <path class="glass-line" fill="url(#glass-body)" d="M10 8 L70 8 L62.5 107 Q62 113 55 113 L25 113 Q18 113 17.5 107 Z" />
        <path d="M17 16 L23 98" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity="0.35" />
        <path d="M63.5 18 L61.5 42" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity="0.3" />
        <ellipse class="glass-line" cx="40" cy="8" rx="30" ry="3.5" />
      </svg>
      <div class="grow stack-s">
        <h3>{text.water}</h3>
        <p class="lead num" aria-live="polite">
          {num(ml)} / {num(goal)} ml
        </p>
        {done && <p class="good small">{text.waterDone}</p>}
        <div class="row-s">
          <Button small variant={done ? 'quiet' : undefined} icon="plus" onClick={(e) => void add(e)}>
            {text.addWater}
          </Button>
          <IconButton icon="minus" label={text.removeWater} size={18} disabled={!ml} onClick={() => void removeLastWater(day)} />
        </div>
      </div>
    </div>
  );
}
