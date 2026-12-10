/** The figure from the exercise pages as a small looping drawing, for the story. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { exercise, type ExerciseId } from '../../../domain/exercises';
import { activeSegments, bounds, poseAt, project, segments, skeleton, type Camera } from '../../figure/engine';
import { MOTIONS } from '../../figure/poses';

const calm = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Athlete({ id, width = 300, height = 170 }: { id: string; width?: number; height?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const motion = MOTIONS[id as ExerciseId] ?? MOTIONS.pushup_std;
  const camera: Camera = useMemo(() => ({ yaw: ((motion.yaw ?? 14) * Math.PI) / 180, pitch: 0.1 }), [motion]);
  const box = useMemo(() => bounds(motion, camera), [motion, camera]);
  const hot = useMemo(() => activeSegments(exercise(id)?.muscles ?? []), [id]);
  // Standing still (reduced motion) it shows the start position.
  const [time, setTime] = useState(0);

  useEffect(() => {
    if (calm()) return;
    let frame = 0;
    let at = 0;
    let last = performance.now();
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(80, now - last);
      last = now;
      // Holding the story holds the athlete too.
      if (ref.current?.closest('.held')) return;
      at += dt;
      setTime(at);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [motion]);

  const body = skeleton(poseAt(motion, time));
  const head = project(body.head, camera);
  const parts = segments(body)
    .map((seg) => ({ seg, a: project(seg.from, camera), b: project(seg.to, camera) }))
    .sort((x, y) => x.a.depth + x.b.depth - (y.a.depth + y.b.depth));
  const pad = 0.08;

  return (
    <svg
      ref={ref}
      class="bz-athlete"
      width={width}
      height={height}
      viewBox={`${box.minX - pad} ${box.minY - pad} ${box.maxX - box.minX + 2 * pad} ${box.maxY - box.minY + 2 * pad}`}
      aria-hidden="true"
    >
      <line class="floor" x1={box.minX - pad} x2={box.maxX + pad} y1={box.maxY - 0.04} y2={box.maxY - 0.04} />
      {parts.map(({ seg, a, b }) => (
        <line key={seg.name} class={hot.has(seg.name) ? 'hot' : 'limb'} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke-width={seg.width} />
      ))}
      <circle class="skull" cx={head.x} cy={head.y} r={0.12} />
    </svg>
  );
}
