/**
 * The 3D figure of the exercise pages as a small loop, for the story. Until it is there, and without
 * WebGL, the rendered still picture of the exercise stands in.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { exercise, type ExerciseId } from '../../../domain/exercises';
import { defaultView } from '../../figure/anatomy';
import { poseAt, skeleton } from '../../figure/engine';
import { FigureThumb } from '../../figure/Figure';
import type { FigureGL } from '../../figure/FigureGL';
import { MOTIONS } from '../../figure/poses';

const calm = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Athlete({ id, width = 300, height = 170 }: { id: string; width?: number; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const slot = box.current;
    if (!slot) return;
    const motion = MOTIONS[id as ExerciseId] ?? MOTIONS.pushup_std;
    const view = { ...defaultView(motion), zoom: 1 };
    const still = calm();
    let gl: FigureGL | undefined;
    let gone = false;
    let frame = 0;
    let at = still ? motion.ms * 0.35 : 0;
    let last = 0;

    const draw = () => {
      const pose = poseAt(motion, at);
      gl?.render(pose, skeleton(pose), at, view, still ? 0.6 : 0.5 + 0.5 * Math.sin(at / 320));
    };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = last ? Math.min(80, now - last) : 16;
      last = now;
      // Holding the story holds the athlete too.
      if (slot.closest('.held')) return;
      at += dt;
      draw();
    };

    void (async () => {
      try {
        const mod = await import('../../figure/FigureGL');
        if (gone || !mod.supported()) return;
        const made = await mod.createFigureGL(motion, exercise(id)?.muscles ?? [], { onLost: () => setLive(false), onRestored: () => setLive(true) });
        if (gone) {
          made.dispose();
          return;
        }
        gl = made;
        slot.appendChild(made.canvas);
        made.resize(slot.clientWidth || width, slot.clientHeight || height);
        made.setPalette();
        draw();
        setLive(true);
        if (!still) frame = requestAnimationFrame(tick);
      } catch {
        // No 3D: the still picture stays.
      }
    })();

    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      gl?.dispose();
      setLive(false);
    };
  }, [id, width, height]);

  return (
    <div class="bz-athlete" style={{ width, aspectRatio: `${width} / ${height}` }} aria-hidden="true">
      <div ref={box} class="bz-athlete-gl" />
      {!live && <FigureThumb id={id} size={Math.round(Math.min(width, height) * 0.92)} />}
    </div>
  );
}
