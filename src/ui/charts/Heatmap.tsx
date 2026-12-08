/** One square per day for the last year; one hue, darker to brighter with more training. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { addDays, weekStart, fromDayKey } from '../../domain/dates';
import type { DayKey } from '../../domain/types';
import { progress as text } from '../../i18n/de';
import { date, shortMonth } from '../../i18n/format';
import { ChartCard } from './Charts';

export function Heatmap({ today, values, describe }: { today: DayKey; values: Map<DayKey, number>; describe: (value: number) => string }) {
  const [active, setActive] = useState<DayKey>();
  const scroller = useRef<HTMLDivElement>(null);
  const weeks = 53;
  const start = addDays(weekStart(today), -7 * (weeks - 1));

  const sorted = [...values.values()].filter((v) => v > 0).sort((a, b) => a - b);
  const at = (share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 1;
  const steps = [at(0.25), at(0.5), at(0.8)];
  const level = (v: number) => (v <= 0 ? 0 : v <= steps[0]! ? 1 : v <= steps[1]! ? 2 : v <= steps[2]! ? 3 : 4);

  const cells: { day: DayKey; week: number; row: number; value: number }[] = [];
  const months: { week: number; label: string }[] = [];
  let lastMonth = -1;
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const day = addDays(start, w * 7 + d);
      if (day > today) break;
      if (d === 0) {
        const month = fromDayKey(day).getMonth();
        if (month !== lastMonth) {
          if (w < weeks - 2) months.push({ week: w, label: shortMonth(day) });
          lastMonth = month;
        }
      }
      cells.push({ day, week: w, row: d, value: values.get(day) ?? 0 });
    }
  }

  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, []);

  const current = active ?? today;
  return (
    <ChartCard
      title={text.heatmap}
      hint=""
      empty={false}
      readout={`${describe(values.get(current) ?? 0)}, ${date(current)}`}
      rows={cells.filter((c) => c.value > 0).map((c) => [date(c.day), describe(c.value)])}
      footer={
        <p class="heat-legend tiny muted" aria-hidden="true">
          {text.heatLess}
          {[0, 1, 2, 3, 4].map((l) => (
            <i key={l} class={`heat-${l}`} />
          ))}
          {text.heatMore}
        </p>
      }
    >
      <div class="heat-scroll" ref={scroller}>
        <svg width={weeks * 14} height={7 * 14 + 16} role="img" aria-label={text.heatmap}>
          {months.map((m) => (
            <text key={m.week} class="chart-x" x={m.week * 14} y={10}>
              {m.label}
            </text>
          ))}
          {cells.map((c) => (
            <rect
              key={c.day}
              class={`heat-${level(c.value)}${c.day === current ? ' on' : ''}`}
              x={c.week * 14}
              y={16 + c.row * 14}
              width={12}
              height={12}
              rx={3}
              style={{ animationDelay: `${c.week * 9}ms` }}
              onPointerDown={() => setActive(c.day)}
            />
          ))}
        </svg>
      </div>
    </ChartCard>
  );
}
