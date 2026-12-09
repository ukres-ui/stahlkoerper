/**
 * Bar chart of a report: one series, thin bars with a rounded top, a direct label on the best bar,
 * readable axis labels, a table for screen readers and arrow keys instead of a pointer only.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { rep } from '../../i18n/report.de';

export interface ChartPoint {
  /** Short text under the bar; empty for bars without a label. */
  axis: string;
  /** Full description of the bar for the read-out and the table. */
  long: string;
  value: number;
  /** The value as text with its unit. */
  text: string;
  /** The bar lies in the future and is drawn as an empty slot. */
  future: boolean;
  /** The bar is today (its axis label is emphasised). */
  today: boolean;
}

const W = 340;
const H = 200;
const PAD = { left: 34, right: 8, top: 22, bottom: 26 };
const MAX_BAR = 24;
const REDUCED = () =>
  document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A round upper limit for the axis, so the ticks read 0 / 25 / 50 and never 0 / 37 / 74. */
export function niceMax(value: number): number {
  if (!(value > 0)) return 1;
  const step = 10 ** Math.floor(Math.log10(value));
  for (const factor of [1, 2, 4, 5, 10]) if (factor * step >= value) return factor * step;
  return 10 * step;
}

/** True once the chart is on screen, so the bars grow where the person can see them. */
function useInView() {
  const ref = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window) || REDUCED()) return setSeen(true);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, seen };
}

export function ReportChart({
  title,
  points,
  tableHead,
  tick,
  totalText,
  integer,
  empty,
}: {
  title: string;
  points: ChartPoint[];
  /** The sum of all bars as text with its unit. */
  totalText: string;
  /** Whole numbers only: the middle tick is left out when it would be a fraction. */
  integer: boolean;
  /** Header of the first column of the text table ("Tag" or "Monat"). */
  tableHead: string;
  /** Axis number format. */
  tick: (value: number) => string;
  empty: string;
}) {
  const { ref, seen } = useInView();
  const [active, setActive] = useState<number>();

  const values = points.map((p) => (p.future ? 0 : p.value));
  const top = Math.max(0, ...values);
  const max = niceMax(top);
  const inner = W - PAD.left - PAD.right;
  const slot = inner / Math.max(1, points.length);
  const width = Math.max(3, Math.min(MAX_BAR, slot * 0.62));
  const base = H - PAD.bottom;
  const sy = (v: number) => base - (v / max) * (base - PAD.top);
  const bestIndex = top > 0 ? values.indexOf(top) : -1;
  const shown = active !== undefined ? points[active] : undefined;
  const delay = Math.min(60, Math.round(400 / Math.max(1, points.length)));

  const move = (key: string) => {
    const last = points.length - 1;
    const now = active ?? (key === 'ArrowLeft' ? last + 1 : -1);
    const next =
      key === 'Home' ? 0 : key === 'End' ? last : Math.max(0, Math.min(last, now + (key === 'ArrowRight' ? 1 : -1)));
    setActive(next);
  };
  const pick = (event: PointerEvent) => {
    const box = (event.currentTarget as SVGElement).getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * W;
    setActive(Math.max(0, Math.min(points.length - 1, Math.floor((x - PAD.left) / slot))));
  };

  return (
    <figure ref={ref} class={`panel rep-chart${seen ? ' seen' : ''}`}>
      <figcaption>
        <h3>{title}</h3>
        <span class="rep-readout num" aria-live="polite">
          {shown ? `${shown.long}: ${shown.text}` : top > 0 ? `${rep.chart.best}: ${points[bestIndex]!.text}` : ''}
        </span>
      </figcaption>
      {top <= 0 ? (
        <div class="chart-empty">
          <p class="muted small">{empty}</p>
        </div>
      ) : (
        <>
          <div
            class="rep-plot"
            tabIndex={0}
            role="group"
            aria-label={rep.chart.summary(title, totalText, `${points[bestIndex]!.long}: ${points[bestIndex]!.text}`)}
            onKeyDown={(e) => {
              if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
                e.preventDefault();
                move(e.key);
              }
              if (e.key === 'Escape') setActive(undefined);
            }}
            onBlur={() => setActive(undefined)}
          >
            <svg class="rep-svg" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" onPointerDown={pick} onPointerMove={pick}>
              <g class="rep-grid">
                {[0, 0.5, 1]
                  .filter((f) => f !== 0.5 || !integer || Number.isInteger(max / 2))
                  .map((f) => {
                    const y = sy(max * f);
                    return (
                      <g key={f}>
                        <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} />
                        <text x={PAD.left - 6} y={y + 3.5} text-anchor="end">
                          {tick(max * f)}
                        </text>
                      </g>
                    );
                  })}
              </g>
              {points.map((p, i) => {
                const x = PAD.left + i * slot + (slot - width) / 2;
                const v = values[i]!;
                const h = base - sy(v);
                const r = Math.min(4, width / 2, h);
                return (
                  <g key={i} class={`rep-bar${active === i ? ' on' : ''}${p.future ? ' future' : ''}`}>
                    {h > 0.5 ? (
                      <path
                        class="fill"
                        style={{ '--d': `${i * delay}ms` }}
                        d={`M${x} ${base}V${base - h + r}Q${x} ${base - h} ${x + r} ${base - h}H${x + width - r}Q${x + width} ${base - h} ${x + width} ${base - h + r}V${base}Z`}
                      />
                    ) : p.future ? null : (
                      <rect class="zero" x={x} y={base - 2} width={width} height="2" rx="1" />
                    )}
                    {p.axis && (
                      <text
                        class={`rep-x${p.today ? ' now' : ''}`}
                        x={PAD.left + i * slot + slot / 2}
                        y={H - 8}
                        text-anchor="middle"
                      >
                        {p.axis}
                      </text>
                    )}
                  </g>
                );
              })}
              {bestIndex >= 0 && (
                <text
                  class="rep-best"
                  style={{ '--d': `${points.length * delay + 120}ms` }}
                  x={Math.max(PAD.left + 10, Math.min(W - PAD.right - 10, PAD.left + bestIndex * slot + slot / 2))}
                  y={sy(values[bestIndex]!) - 6}
                  text-anchor="middle"
                >
                  {tick(values[bestIndex]!)}
                </text>
              )}
            </svg>
          </div>
          <p class="tiny muted">{rep.chart.hint}</p>
          <table class="sr-only">
            <caption>{title}</caption>
            <thead>
              <tr>
                <th scope="col">{tableHead}</th>
                <th scope="col">{title}</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.long}>
                  <th scope="row">{p.long}</th>
                  <td>{p.future ? rep.chart.future : p.value > 0 ? p.text : rep.chart.none}</td>
                </tr>
              ))}
              <tr>
                <th scope="row">{rep.chart.sum}</th>
                <td>{totalText}</td>
              </tr>
            </tbody>
          </table>
        </>
      )}
    </figure>
  );
}
