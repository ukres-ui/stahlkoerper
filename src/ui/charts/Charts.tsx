/**
 * Own SVG charts: one series per chart, a recessive grid, tap or hover for exact values,
 * a table for screen readers and a helpful empty state.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { progress as text } from '../../i18n/de';

export interface Point {
  /** Position on the x axis, e.g. a day number. */
  x: number;
  y: number;
  label: string;
  text: string;
}

export interface Band {
  x: number;
  low: number;
  mid: number;
  high: number;
}

const W = 340;
const H = 180;
const PAD = { left: 30, right: 10, top: 12, bottom: 22 };

function niceMax(value: number): number {
  if (value <= 0) return 1;
  const step = 10 ** Math.floor(Math.log10(value));
  for (const factor of [1, 2, 2.5, 5, 10]) if (factor * step >= value) return factor * step;
  return 10 * step;
}

/** Draws the chart only once it scrolls into view, so the line is seen being drawn. */
function useReveal() {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return setShown(true);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, shown };
}

export function ChartCard({
  title,
  empty,
  hint,
  readout,
  rows,
  children,
  footer,
}: {
  title: string;
  empty: boolean;
  hint: string;
  readout?: string;
  rows: [string, string][];
  children: ComponentChildren;
  footer?: ComponentChildren;
}) {
  const { ref, shown } = useReveal();
  return (
    <figure ref={ref} class={`chart panel${shown ? ' shown' : ''}`}>
      <figcaption>
        <h3>{title}</h3>
        <span class="chart-readout num" aria-live="polite">
          {readout}
        </span>
      </figcaption>
      {empty ? (
        <div class="chart-empty">
          <p>{text.chartEmpty}</p>
          <p class="muted small">{hint}</p>
        </div>
      ) : (
        <>
          {children}
          {footer}
          <table class="sr-only">
            <caption>{title}</caption>
            <tbody>
              {rows.slice(-30).map(([label, value]) => (
                <tr key={label + value}>
                  <th scope="row">{label}</th>
                  <td>{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </figure>
  );
}

function Grid({ max, min, format }: { max: number; min: number; format: (v: number) => string }) {
  return (
    <g class="chart-grid">
      {[0, 0.5, 1].map((f) => {
        const y = PAD.top + (1 - f) * (H - PAD.top - PAD.bottom);
        return (
          <g key={f}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} />
            <text x={PAD.left - 5} y={y + 3.5} text-anchor="end">
              {format(min + (max - min) * f)}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function LineChart({
  title,
  hint,
  points,
  band,
  goal,
  goalLabel,
  tone = 'accent',
  format = (v) => String(Math.round(v)),
  fromZero = true,
  footer,
}: {
  title: string;
  hint: string;
  points: Point[];
  band?: Band[];
  goal?: number;
  goalLabel?: string;
  tone?: 'accent' | 'steel';
  format?: (v: number) => string;
  fromZero?: boolean;
  footer?: ComponentChildren;
}) {
  const [active, setActive] = useState<number>();
  const all = [...points.map((p) => p.y), ...(band ?? []).map((b) => b.high), ...(goal ? [goal] : [])];
  const rawMin = Math.min(...points.map((p) => p.y));
  const min = fromZero || !points.length ? 0 : Math.floor(rawMin * 0.97);
  const max = fromZero ? niceMax(Math.max(1, ...all)) : Math.ceil(Math.max(...all, min + 1) * 1.01);
  const xs = [...points.map((p) => p.x), ...(band ?? []).map((b) => b.x)];
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs, x0 + 1);
  const sx = (x: number) => (points.length === 1 && !band?.length ? (PAD.left + W - PAD.right) / 2 : PAD.left + ((x - x0) / (x1 - x0)) * (W - PAD.left - PAD.right));
  const sy = (y: number) => PAD.top + (1 - (y - min) / (max - min)) * (H - PAD.top - PAD.bottom);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`).join('');
  const area = points.length > 1 ? `${line}L${sx(points[points.length - 1]!.x)} ${sy(min)}L${sx(points[0]!.x)} ${sy(min)}Z` : '';

  const pick = (event: PointerEvent) => {
    const box = (event.currentTarget as SVGElement).getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * W;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(sx(points[i]!.x) - x) < Math.abs(sx(points[best]!.x) - x)) best = i;
    setActive(best);
  };
  const current = active !== undefined ? points[active] : points[points.length - 1];

  return (
    <ChartCard
      title={title}
      hint={hint}
      empty={!points.length}
      readout={current ? `${current.text}, ${current.label}` : undefined}
      rows={points.map((p) => [p.label, p.text])}
      footer={footer}
    >
      <svg class={`chart-svg ${tone}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} onPointerDown={pick} onPointerMove={pick}>
        <Grid max={max} min={min} format={format} />
        {band && band.length > 1 && (
          <g class="chart-band">
            <path
              d={`${band.map((b, i) => `${i ? 'L' : 'M'}${sx(b.x)} ${sy(Math.min(max, b.high))}`).join('')}${[...band]
                .reverse()
                .map((b) => `L${sx(b.x)} ${sy(Math.min(max, b.low))}`)
                .join('')}Z`}
            />
            <path class="mid" d={band.map((b, i) => `${i ? 'L' : 'M'}${sx(b.x)} ${sy(Math.min(max, b.mid))}`).join('')} />
          </g>
        )}
        {goal !== undefined && (
          <g class="chart-goal">
            <line x1={PAD.left} x2={W - PAD.right} y1={sy(goal)} y2={sy(goal)} />
            <text x={W - PAD.right} y={sy(goal) - 4} text-anchor="end">
              {goalLabel}
            </text>
          </g>
        )}
        {area && <path class="chart-area" d={area} />}
        <path class="chart-line" d={line} pathLength="1" />
        {points.length <= 24 &&
          points.map((p, i) => <circle key={i} class="chart-dot" cx={sx(p.x)} cy={sy(p.y)} r="4" style={{ animationDelay: `${(i / points.length) * 700}ms` }} />)}
        {current && (
          <g class="chart-cursor">
            <line x1={sx(current.x)} x2={sx(current.x)} y1={PAD.top} y2={H - PAD.bottom} />
            <circle cx={sx(current.x)} cy={sy(current.y)} r="6" />
          </g>
        )}
        <text class="chart-x" x={PAD.left} y={H - 5}>
          {points[0]?.label}
        </text>
        {points.length > 1 && (
          <text class="chart-x" x={W - PAD.right} y={H - 5} text-anchor="end">
            {points[points.length - 1]!.label}
          </text>
        )}
      </svg>
    </ChartCard>
  );
}

export interface Bar {
  label: string;
  value: number;
  text: string;
  /** Short note below the bar, e.g. a deload week. */
  mark?: string;
}

export function BarChart({
  title,
  hint,
  bars,
  tone = 'accent',
  goal,
  format = (v) => String(Math.round(v)),
}: {
  title: string;
  hint: string;
  bars: Bar[];
  tone?: 'accent' | 'steel';
  goal?: number;
  format?: (v: number) => string;
}) {
  const [active, setActive] = useState<number>();
  const max = niceMax(Math.max(1, goal ?? 0, ...bars.map((b) => b.value)));
  const inner = W - PAD.left - PAD.right;
  const slot = inner / Math.max(1, bars.length);
  const width = Math.max(1.5, Math.min(26, slot - 2));
  const base = H - PAD.bottom;
  const sy = (v: number) => PAD.top + (1 - v / max) * (base - PAD.top);
  const current = active !== undefined ? bars[active] : bars[bars.length - 1];
  const empty = !bars.some((b) => b.value > 0);

  return (
    <ChartCard
      title={title}
      hint={hint}
      empty={empty}
      readout={current ? `${current.text}, ${current.label}` : undefined}
      rows={bars.filter((b) => b.value > 0).map((b) => [b.label, b.text])}
    >
      <svg class={`chart-svg ${tone}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        <Grid max={max} min={0} format={format} />
        {goal !== undefined && goal > 0 && (
          <g class="chart-goal">
            <line x1={PAD.left} x2={W - PAD.right} y1={sy(goal)} y2={sy(goal)} />
          </g>
        )}
        {bars.map((b, i) => {
          const x = PAD.left + i * slot + (slot - width) / 2;
          const h = base - sy(b.value);
          const r = Math.min(4, width / 2, h);
          return (
            <g key={i} class={`chart-bar${b === current ? ' on' : ''}`} onPointerDown={() => setActive(i)} onPointerEnter={() => setActive(i)}>
              <rect class="hit" x={PAD.left + i * slot} y={PAD.top} width={slot} height={base - PAD.top} />
              {h > 0.5 && (
                <path
                  class="fill"
                  d={`M${x} ${base}V${base - h + r}Q${x} ${base - h} ${x + r} ${base - h}H${x + width - r}Q${x + width} ${base - h} ${x + width} ${base - h + r}V${base}Z`}
                  style={{ animationDelay: `${(i / bars.length) * 450}ms` }}
                />
              )}
              {b.mark && <circle class="chart-mark" cx={x + width / 2} cy={base + 6} r="2.5" />}
            </g>
          );
        })}
        <text class="chart-x" x={PAD.left} y={H - 3}>
          {bars[0]?.label}
        </text>
        <text class="chart-x" x={W - PAD.right} y={H - 3} text-anchor="end">
          {bars[bars.length - 1]?.label}
        </text>
      </svg>
    </ChartCard>
  );
}
