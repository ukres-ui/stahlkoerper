/**
 * The start position the way the camera should see it: a picture of the 3D figure (made by
 * scripts/render-thumbs.mjs). Without a picture the flat drawing from the same pose stands in.
 */
import { useState } from 'preact/hooks';
import { exercise, type ExerciseId } from '../../domain/exercises';
import type { CameraView } from '../../domain/exercise-track/spec';
import { viewPoint } from '../counter/track-profile';
import { activeSegments, segments, skeleton } from '../figure/engine';
import { MOTIONS } from '../figure/poses';

export function PoseSketch({ id, view }: { id: string; view: CameraView }) {
  const [missing, setMissing] = useState<string>();
  if (missing === id) return <PoseLines id={id} view={view} />;
  return <img class="px-sketch" src={`${import.meta.env.BASE_URL}art/cam/${id}.webp`} alt="" aria-hidden="true" draggable={false} onError={() => setMissing(id)} />;
}

function PoseLines({ id, view }: { id: string; view: CameraView }) {
  const motion = MOTIONS[id as ExerciseId] ?? MOTIONS.squat;
  const s = skeleton(motion.frames[0]!);
  const hot = activeSegments(exercise(id)?.muscles ?? []);
  const parts = segments(s).map((seg) => ({ seg, a: viewPoint(seg.from, view), b: viewPoint(seg.to, view) }));
  parts.sort((x, y) => x.a.depth + x.b.depth - (y.a.depth + y.b.depth));
  const head = viewPoint(s.head, view);
  const xs = [head.x, ...parts.flatMap((p) => [p.a.x, p.b.x])];
  const ys = [head.y - 0.12, 0, ...parts.flatMap((p) => [p.a.y, p.b.y])];
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const pad = 0.16;
  const width = Math.max(maxX - minX + pad * 2, 1.1);
  const height = -minY + pad * 1.5;
  const x0 = (minX + maxX) / 2 - width / 2;
  return (
    <svg class="px-sketch" viewBox={`${x0} ${minY - pad} ${width} ${height}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <line class="px-sketch-floor" x1={x0 + 0.05} x2={x0 + width - 0.05} y1={0.04} y2={0.04} />
      {parts.map(({ seg, a, b }) => (
        <line key={seg.name} class={hot.has(seg.name) ? 'hot' : undefined} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke-width={seg.width * 1.05} />
      ))}
      <circle cx={head.x} cy={head.y} r={0.125} />
    </svg>
  );
}
