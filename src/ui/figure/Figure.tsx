/** Animated 3D exercise figure on a canvas. Drag sideways to look around it. */
import { useEffect, useRef } from 'preact/hooks';
import { exercise, type ExerciseId } from '../../domain/exercises';
import { exerciseName } from '../../i18n/exercises.de';
import { activeSegments, bounds, poseAt, project, segments, skeleton, type Camera, type Projected, type Segment, type Skeleton, type Vec } from './engine';
import { MOTIONS, type Motion, type Prop } from './poses';

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

interface Palette {
  near: string;
  far: string;
  mid: string;
  hot: string;
  glow: string;
  prop: string;
  floor: string;
}

function palette(): Palette {
  const light = document.documentElement.dataset.theme === 'light';
  return {
    near: light ? '#46566c' : '#c9d5e4',
    mid: light ? '#5b6b82' : '#a9b8cb',
    far: light ? '#94a2b6' : '#5d6e85',
    hot: css('--accent'),
    glow: css('--accent-hot'),
    prop: css('--steel-dim'),
    floor: css('--line'),
  };
}

type ToScreen = (p: Vec | readonly [number, number, number]) => Projected;

function line(ctx: CanvasRenderingContext2D, a: Projected, b: Projected, width: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function dot(ctx: CanvasRenderingContext2D, p: Projected, radius: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawProp(ctx: CanvasRenderingContext2D, prop: Prop, s: Skeleton, to: ToScreen, unit: number, colors: Palette, time: number) {
  ctx.lineCap = 'round';
  const l = (a: readonly [number, number, number], b: readonly [number, number, number], w: number, c = colors.prop) =>
    line(ctx, to(a), to(b), w * unit, c);
  switch (prop.type) {
    case 'box': {
      const d = (prop.d ?? 0.5) / 2;
      const x0 = prop.x - prop.w / 2;
      const x1 = prop.x + prop.w / 2;
      const corners = (y: number) =>
        [
          [x0, y, -d],
          [x1, y, -d],
          [x1, y, d],
          [x0, y, d],
        ] as const;
      for (const c of corners(0)) l(c, [c[0], prop.h, c[2]], 0.028);
      const top = corners(prop.h).map((c) => to(c));
      ctx.fillStyle = colors.prop;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      top.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }
    case 'wall': {
      const pts = [
        to([prop.x, 0, -0.7]),
        to([prop.x, 2.1, -0.7]),
        to([prop.x, 2.1, 0.7]),
        to([prop.x, 0, 0.7]),
      ];
      ctx.fillStyle = colors.prop;
      ctx.globalAlpha = 0.18;
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      l([prop.x, 0, -0.7], [prop.x, 2.1, -0.7], 0.02);
      l([prop.x, 0, 0.7], [prop.x, 2.1, 0.7], 0.02);
      break;
    }
    case 'bar':
      l([prop.x, prop.y, -0.75], [prop.x, prop.y, 0.75], 0.045);
      l([prop.x, prop.y, -0.75], [prop.x, 0, -0.75], 0.02);
      l([prop.x, prop.y, 0.75], [prop.x, 0, 0.75], 0.02);
      break;
    case 'rails':
      for (const z of [-0.3, 0.3]) {
        l([prop.x - 0.25, prop.y, z], [prop.x + 0.25, prop.y, z], 0.04);
        l([prop.x, prop.y, z], [prop.x, 0, z], 0.025);
      }
      break;
    case 'weights':
      for (const hand of [s.handR, s.handL]) {
        l([hand[0], hand[1], hand[2] - 0.1], [hand[0], hand[1], hand[2] + 0.1], 0.035, colors.prop);
        dot(ctx, to([hand[0], hand[1], hand[2] - 0.11]), 0.06 * unit, colors.prop);
        dot(ctx, to([hand[0], hand[1], hand[2] + 0.11]), 0.06 * unit, colors.prop);
      }
      break;
    case 'wheel': {
      const c = to([(s.handR[0] + s.handL[0]) / 2, 0.12, 0]);
      ctx.strokeStyle = colors.prop;
      ctx.lineWidth = 0.05 * unit;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 0.11 * unit, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'band':
      l(s.handR, prop.anchor, 0.02);
      l(s.handL, prop.anchor, 0.02);
      dot(ctx, to(prop.anchor), 0.045 * unit, colors.prop);
      break;
    case 'rope': {
      const swing = (time / 640) * Math.PI * 2;
      const a = to(s.handR);
      const b = to(s.handL);
      const under = to([s.pelvis[0] + Math.sin(swing) * 0.9, s.pelvis[1] - Math.cos(swing) * 1.25, 0]);
      ctx.strokeStyle = colors.prop;
      ctx.lineWidth = 0.022 * unit;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(under.x, under.y, b.x, b.y);
      ctx.stroke();
      break;
    }
    case 'bike': {
      ctx.strokeStyle = colors.prop;
      ctx.lineWidth = 0.032 * unit;
      for (const x of [-0.45, 0.68]) {
        const c = to([x, 0.32, 0]);
        ctx.beginPath();
        ctx.arc(c.x, c.y, 0.31 * unit, 0, Math.PI * 2);
        ctx.stroke();
      }
      l([-0.45, 0.32, 0], [0.2, 0.38, 0], 0.03);
      l([0.2, 0.38, 0], [-0.16, 0.82, 0], 0.03);
      l([-0.45, 0.32, 0], [-0.16, 0.82, 0], 0.03);
      l([0.2, 0.38, 0], [0.54, 0.98, 0], 0.03);
      l([0.54, 0.98, 0], [0.68, 0.32, 0], 0.03);
      l([-0.25, 0.84, 0], [-0.07, 0.84, 0], 0.045);
      break;
    }
    case 'rower':
      l([-0.7, 0.24, 0], [0.55, 0.24, 0], 0.04);
      l([0.5, 0.02, 0], [0.5, 0.42, 0], 0.05);
      l(s.handR, [0.78, 0.5, 0], 0.016);
      break;
    case 'kettlebell': {
      const mid = to([(s.handR[0] + s.handL[0]) / 2, (s.handR[1] + s.handL[1]) / 2 - 0.1, 0]);
      dot(ctx, mid, 0.11 * unit, colors.prop);
      break;
    }
  }
}

function draw(canvas: HTMLCanvasElement, motion: Motion, hot: Set<string>, camera: Camera, time: number, colors: Palette) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const box = bounds(motion, camera);
  const unit = Math.min(w / (box.maxX - box.minX), h / (box.maxY - box.minY)) * 0.9;
  const offsetX = w / 2 - ((box.minX + box.maxX) / 2) * unit;
  const offsetY = h / 2 - ((box.minY + box.maxY) / 2) * unit;
  const to: ToScreen = (p) => {
    const s = project(p, camera);
    return { x: s.x * unit + offsetX, y: s.y * unit + offsetY, depth: s.depth };
  };

  const s = skeleton(poseAt(motion, time));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Floor shadow under the figure.
  const center = to([(s.pelvis[0] + s.chest[0]) / 2, 0, (s.pelvis[2] + s.chest[2]) / 2]);
  const gradient = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, 0.8 * unit);
  gradient.addColorStop(0, 'rgba(0,0,0,0.35)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.scale(1, 0.18);
  ctx.translate(-center.x, -center.y);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(center.x, center.y, 0.8 * unit, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  line(ctx, to([box.minX - 0.1, 0, 0]), to([box.maxX + 0.1, 0, 0]), Math.max(1, 0.012 * unit), colors.floor);

  for (const prop of motion.props ?? []) {
    if (prop.type === 'box' || prop.type === 'wall' || prop.type === 'bike' || prop.type === 'rower') {
      drawProp(ctx, prop, s, to, unit, colors, time);
    }
  }

  const projected = segments(s).map((segment: Segment) => {
    const a = to(segment.from);
    const b = to(segment.to);
    return { segment, a, b, depth: (a.depth + b.depth) / 2 };
  });
  const head = to(s.head);
  const items: { depth: number; paint: () => void }[] = projected.map(({ segment, a, b, depth }) => ({
    depth,
    paint: () => {
      const active = hot.has(segment.name);
      const base = depth < -0.06 ? colors.far : depth > 0.06 ? colors.near : colors.mid;
      if (active) {
        const pulse = 0.55 + 0.45 * Math.sin(time / 320);
        ctx.shadowColor = colors.hot;
        ctx.shadowBlur = (10 + 14 * pulse) * (w / 600);
        line(ctx, a, b, segment.width * unit, colors.hot);
        ctx.shadowBlur = 0;
        line(ctx, a, b, segment.width * unit * 0.35, colors.glow);
      } else {
        line(ctx, a, b, segment.width * unit, base);
      }
    },
  }));
  items.push({
    depth: head.depth,
    paint: () => {
      dot(ctx, head, 0.12 * unit, colors.mid);
      dot(ctx, { ...head, x: head.x - 0.025 * unit, y: head.y - 0.03 * unit }, 0.05 * unit, colors.near);
    },
  });
  for (const [hand, other] of [
    [s.handR, s.footR],
    [s.handL, s.footL],
  ] as const) {
    const a = to(hand);
    const b = to(other);
    items.push({ depth: a.depth + 0.001, paint: () => dot(ctx, a, 0.045 * unit, colors.near) });
    items.push({ depth: b.depth + 0.001, paint: () => dot(ctx, b, 0.055 * unit, colors.near) });
  }
  items.sort((a, b) => a.depth - b.depth).forEach((item) => item.paint());

  for (const prop of motion.props ?? []) {
    if (prop.type !== 'box' && prop.type !== 'wall' && prop.type !== 'bike' && prop.type !== 'rower') {
      drawProp(ctx, prop, s, to, unit, colors, time);
    }
  }
}

const reducedMotion = () =>
  document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Figure({ id, height = 220, playing = true }: { id: ExerciseId | string; height?: number; playing?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const motion = MOTIONS[id as ExerciseId] ?? MOTIONS.pushup_std;
  const drag = useRef({ active: false, x: 0, y: 0, yaw: ((motion.yaw ?? 20) * Math.PI) / 180, pitch: 0.16, touched: false });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    drag.current.yaw = ((motion.yaw ?? 20) * Math.PI) / 180;
    drag.current.pitch = 0.16;
    drag.current.touched = false;
    const hot = activeSegments(exercise(id)?.muscles ?? []);
    let colors = palette();
    let frame = 0;
    let visible = true;
    let paused = !playing || reducedMotion();
    const start = performance.now();

    const resize = () => {
      const ratio = Math.min(2.5, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      colors = palette();
      render(performance.now());
    };
    const render = (now: number) => {
      // The camera sways a little so the depth is visible without touching.
      const sway = drag.current.touched || paused ? 0 : Math.sin((now - start) / 3200) * 0.16;
      const time = paused ? motion.ms * 0.5 : now - start;
      draw(canvas, motion, hot, { yaw: drag.current.yaw + sway, pitch: drag.current.pitch }, time, colors);
    };
    const loop = (now: number) => {
      if (visible && document.visibilityState === 'visible') render(now);
      frame = requestAnimationFrame(loop);
    };

    const observer = new IntersectionObserver((entries) => (visible = !!entries[0]?.isIntersecting));
    observer.observe(canvas);
    const sizes = new ResizeObserver(resize);
    sizes.observe(canvas);

    const down = (e: PointerEvent) => {
      drag.current.active = true;
      drag.current.x = e.clientX;
      drag.current.y = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d.active) return;
      d.touched = true;
      d.yaw += (e.clientX - d.x) * 0.012;
      d.pitch = Math.min(0.9, Math.max(-0.05, d.pitch + (e.clientY - d.y) * 0.006));
      d.x = e.clientX;
      d.y = e.clientY;
      if (paused) render(performance.now());
    };
    const up = () => (drag.current.active = false);
    const toggle = () => {
      if (reducedMotion()) {
        paused = !paused;
        render(performance.now());
      }
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('click', toggle);

    resize();
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      sizes.disconnect();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('click', toggle);
    };
  }, [id, playing, motion]);

  return (
    <canvas
      ref={ref}
      class="figure"
      style={{ height: `${height}px` }}
      role="img"
      aria-label={exerciseName(id)}
    />
  );
}

/** Still picture of the start position for lists, drawn as SVG from the same pose data. */
export function FigureThumb({ id, size = 56 }: { id: ExerciseId | string; size?: number }) {
  const motion = MOTIONS[id as ExerciseId] ?? MOTIONS.pushup_std;
  const camera: Camera = { yaw: ((motion.yaw ?? 14) * Math.PI) / 180, pitch: 0.1 };
  const hot = activeSegments(exercise(id)?.muscles ?? []);
  const box = bounds(motion, camera);
  const span = Math.max(box.maxX - box.minX, box.maxY - box.minY);
  const cx = (box.minX + box.maxX) / 2;
  const cy = (box.minY + box.maxY) / 2;
  const s = skeleton(motion.frames[motion.frames.length > 1 ? 1 : 0]!);
  const head = project(s.head, camera);
  const parts = segments(s)
    .map((seg) => ({ seg, a: project(seg.from, camera), b: project(seg.to, camera) }))
    .sort((x, y) => x.a.depth + x.b.depth - (y.a.depth + y.b.depth));
  return (
    <svg class="figure-thumb" width={size} height={size} viewBox={`${cx - span / 2} ${cy - span / 2} ${span} ${span}`} aria-hidden="true">
      {parts.map(({ seg, a, b }) => (
        <line
          key={seg.name}
          x1={a.x}
          y1={a.y}
          x2={b.x}
          y2={b.y}
          stroke={hot.has(seg.name) ? 'var(--accent)' : 'var(--muted)'}
          stroke-width={seg.width}
          stroke-linecap="round"
        />
      ))}
      <circle cx={head.x} cy={head.y} r={0.12} fill="var(--muted)" />
    </svg>
  );
}
