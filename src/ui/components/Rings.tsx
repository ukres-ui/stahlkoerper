/** Concentric daily goal rings. Every ring also appears as text next to it. */
export interface Ring {
  label: string;
  value: number;
  max: number;
  color: string;
  text: string;
}

export function Rings({ rings, size = 132 }: { rings: Ring[]; size?: number }) {
  const stroke = 11;
  const gap = 3;
  return (
    <div class="rings">
      <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
        {rings.map((ring, i) => {
          const r = 54 - i * (stroke + gap);
          const length = 2 * Math.PI * r;
          const ratio = ring.max > 0 ? Math.min(1, ring.value / ring.max) : 0;
          return (
            <g key={ring.label} transform="rotate(-90 60 60)">
              <circle cx="60" cy="60" r={r} fill="none" stroke={ring.color} stroke-width={stroke} opacity="0.17" />
              <circle
                class="ring-fill"
                cx="60"
                cy="60"
                r={r}
                fill="none"
                stroke={ring.color}
                stroke-width={stroke}
                stroke-linecap="round"
                stroke-dasharray={`${length} ${length}`}
                stroke-dashoffset={length * (1 - ratio)}
                style={{ opacity: ratio > 0 ? 1 : 0, animationDelay: `${i * 90}ms`, '--len': length }}
              />
            </g>
          );
        })}
      </svg>
      <dl class="ring-legend">
        {rings.map((ring) => (
          <div key={ring.label}>
            <dt>
              <i style={{ background: ring.color }} />
              {ring.label}
            </dt>
            <dd class="num">{ring.text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
