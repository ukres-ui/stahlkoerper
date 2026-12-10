/**
 * Turns a spec plus the movement of the exercise figure into concrete numbers. The caller samples
 * one cycle of the figure, projects it the way the recommended camera sees it and passes the joints
 * in. Kept free of the figure code so the domain layer stays pure.
 */
import { readMetric, type Body, type Half } from './body';
import type { ResolvedRule, TrackProfile, TrackSpec } from './spec';

/** How much steeper or flatter than the figure a real trunk may be. */
const POSTURE_TOLERANCE = 26;

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

/**
 * `frames` is one cycle of the movement, frame 0 being the first key pose. `near` is the side of the
 * figure that faces the camera in these frames.
 */
export function deriveProfile(spec: TrackSpec, frames: Body[], near: Half): TrackProfile {
  const read = (ref: Parameters<typeof readMetric>[1]) => frames.map((f) => readMetric(f, ref, near) ?? NaN).filter((v) => !Number.isNaN(v));

  let rest = 0;
  let peak = 1;
  let peakIndex = 0;
  let restIndex = 0;
  if (spec.kind === 'reps' && spec.lead) {
    const values = frames.map((f) => readMetric(f, spec.lead!, near) ?? NaN);
    const valid = values.filter((v) => !Number.isNaN(v));
    const lo = Math.min(...valid);
    const hi = Math.max(...valid);
    if (spec.lead.combine === 'diff') {
      // Alternating legs are at rest when both sides look the same, and swing equally far to both sides.
      rest = 0;
      peak = Math.max(Math.abs(lo), Math.abs(hi));
      peakIndex = values.findIndex((v) => Math.abs(v) === peak);
      restIndex = values.reduce((best, v, i) => (Math.abs(v) < Math.abs(values[best]!) ? i : best), 0);
    } else {
      const restAt = spec.restAt ?? 'first';
      rest = restAt === 'min' ? lo : restAt === 'max' ? hi : (values[0] ?? lo);
      peak = Math.abs(hi - rest) >= Math.abs(lo - rest) ? hi : lo;
      peakIndex = values.indexOf(peak);
      restIndex = values.indexOf(rest);
    }
  }

  const trunk = read({ metric: 'trunk' });
  const posture: [number, number] = spec.posture ?? [
    Math.max(0, Math.min(...trunk) - POSTURE_TOLERANCE),
    Math.min(90, Math.max(...trunk) + POSTURE_TOLERANCE),
  ];

  const rules: ResolvedRule[] = (spec.rules ?? []).map((rule) => {
    const when = rule.when ?? 'always';
    const at = (index: number) => readMetric(frames[index]!, rule, near);
    const fromFigure = spec.kind === 'hold' ? at(0) : when === 'peak' ? at(peakIndex) : when === 'rest' ? at(restIndex) : median(read(rule));
    const center = rule.center ?? fromFigure ?? 0;
    return {
      metric: rule.metric,
      combine: rule.combine,
      min: rule.minus === undefined ? -Infinity : center - rule.minus,
      max: rule.plus === undefined ? Infinity : center + rule.plus,
      below: rule.below,
      above: rule.above,
      soft: rule.soft ?? 0,
      when,
    };
  });

  return {
    kind: spec.kind,
    view: spec.view,
    lead: spec.lead,
    rest,
    peak,
    alternating: spec.lead?.combine === 'diff',
    depth: spec.depth ?? 0.62,
    back: spec.back ?? 0.28,
    shallow: spec.shallow,
    rules,
    minRepMs: spec.minRepMs ?? 320,
    posture,
  };
}
