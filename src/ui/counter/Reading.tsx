/** One thin reading: a small label, a number and a 2 px line that fills as far as the value goes. */
export function Reading({ label, value, fill }: { label: string; value: string; fill: number }) {
  return (
    <div class="zk-reading">
      <dt>{label}</dt>
      <dd class="num">{value}</dd>
      <i aria-hidden="true">
        <b style={{ transform: `scaleX(${Math.max(0, Math.min(1, Number.isFinite(fill) ? fill : 0))})` }} />
      </i>
    </div>
  );
}
