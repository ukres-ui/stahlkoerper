/**
 * Animated exercise figure. A real 3D model (three.js, FigureGL.ts) loaded on demand; until it is
 * ready, or whenever WebGL is missing or lost, the flat canvas drawing below keeps running.
 * Drag to look around, pinch (or Ctrl + wheel) to zoom; view, speed and pause are buttons below.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { exercise, type ExerciseId, type Muscle } from '../../domain/exercises';
import { exerciseName, muscleName } from '../../i18n/exercises.de';
import { fig } from '../../i18n/figure.de';
import { Icon } from '../design/icons';
import { activeSegments, bounds, poseAt, project, segments, skeleton, type Camera, type Projected, type Segment, type Skeleton, type Vec } from './engine';
import {
  AngleFilter,
  PITCH_MAX,
  PITCH_MIN,
  ZOOM_MAX,
  ZOOM_MIN,
  angleKinds,
  approach,
  defaultView,
  jointAngles,
  viewTargets,
  wrapPi,
  type AngleKind,
  type Angles,
  type ViewName,
  type ViewTarget,
} from './anatomy';
import type { FigureGL, FigureGLHooks, GLView } from './FigureGL';
import { MOTIONS, type Motion, type Prop } from './poses';
import './figure.css';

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

/** Mixes two "#rrggbb" token colours (t = 0 gives a, t = 1 gives b); anything else stays `a`. */
function blend(a: string, b: string, t: number): string {
  const pa = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(a);
  const pb = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(b);
  if (!pa || !pb) return a;
  const channel = (i: number) =>
    Math.round(parseInt(pa[i]!, 16) + (parseInt(pb[i]!, 16) - parseInt(pa[i]!, 16)) * t)
      .toString(16)
      .padStart(2, '0');
  return `#${channel(1)}${channel(2)}${channel(3)}`;
}

/** Black and white: the near limbs are the full ink, the far ones step back into the page colour. */
function palette(): Palette {
  const text = css('--text');
  const bg = css('--bg');
  return {
    near: text,
    mid: blend(text, bg, 0.3),
    far: blend(text, bg, 0.62),
    hot: css('--accent'),
    glow: css('--accent'),
    prop: css('--muted'),
    floor: css('--line-strong'),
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
    case 'dumbbell': {
      const mid = [0, 1, 2].map((i) => (s.handR[i]! + s.handL[i]!) / 2 + (prop.at?.[i] ?? 0));
      const end = (d: number) => [mid[0]! + prop.axis[0] * d, mid[1]! + prop.axis[1] * d, mid[2]! + prop.axis[2] * d] as const;
      l(end(-0.1), end(0.1), 0.035, colors.prop);
      for (const d of [-0.1, 0.1]) dot(ctx, to(end(d)), 0.07 * unit, colors.prop);
      break;
    }
    case 'weights':
      for (const hand of prop.one ? [s.handR] : [s.handR, s.handL]) {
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

function draw(canvas: HTMLCanvasElement, motion: Motion, hot: Set<string>, camera: Camera, time: number, s: Skeleton, colors: Palette) {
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

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Floor under the figure: two hairline ellipses instead of a soft shadow.
  const center = to([(s.pelvis[0] + s.chest[0]) / 2, 0, (s.pelvis[2] + s.chest[2]) / 2]);
  ctx.strokeStyle = colors.floor;
  ctx.lineWidth = Math.max(1, 0.008 * unit);
  for (const radius of [0.8, 0.5]) {
    ctx.beginPath();
    ctx.ellipse(center.x, center.y, radius * unit, radius * unit * 0.18, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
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

const NO_MUSCLES: readonly Muscle[] = [];
const VIEWS: readonly ViewName[] = ['side', 'front', 'top', 'free'];
const SPEEDS = [
  { key: 'half', value: 0.5 },
  { key: 'full', value: 1 },
] as const;

let reducedQuery: MediaQueryList | undefined;
/** Reduced motion: the app setting or the system setting. The query is cached, so asking costs nothing per frame. */
const reducedMotion = () =>
  document.documentElement.dataset.motion === 'reduced' || (reducedQuery ??= matchMedia('(prefers-reduced-motion: reduce)')).matches;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

interface Controller {
  goTo(name: ViewName): void;
}

export function Figure({
  id,
  height = 220,
  playing = true,
  controls,
}: {
  id: ExerciseId | string;
  height?: number;
  playing?: boolean;
  /** View, speed and pause buttons plus the muscle legend. On by default for bigger figures. */
  controls?: boolean;
}) {
  const motion = MOTIONS[id as ExerciseId] ?? MOTIONS.pushup_std;
  const muscles = exercise(id)?.muscles ?? NO_MUSCLES;
  const kinds = useMemo(() => angleKinds(muscles), [muscles]);
  const showControls = controls ?? height >= 210;
  const [mode, setMode] = useState<'2d' | 'gl'>('2d');
  const [view, setView] = useState<ViewName>('free');
  const [speed, setSpeed] = useState(1);
  const [userPaused, setUserPaused] = useState(reducedMotion);
  const stageRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const flatRef = useRef<HTMLCanvasElement>(null);
  const pillRefs = useRef<Partial<Record<AngleKind, HTMLElement | null>>>({});
  const live = useRef({ userPaused, playing, speed });
  live.current = { userPaused, playing, speed };
  const ctl = useRef<Controller | null>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const slot = slotRef.current;
    if (!stage || !slot) return;
    setMode('2d');
    setView('free');

    const hot = activeSegments(muscles);
    const goals = viewTargets(motion);
    const home = defaultView(motion);
    const readouts = kinds.map((kind) => ({ kind, el: pillRefs.current[kind] ?? null, filter: new AngleFilter(), shown: NaN }));
    const angles: Angles = { elbow: 180, knee: 180, hip: 180, line: 180 };
    const camera: Camera = { yaw: 0, pitch: 0 };
    const glView: GLView = { yaw: 0, pitch: 0, zoom: 1 };
    const box = stage.getBoundingClientRect();
    const st = {
      yaw: home.yaw,
      pitch: home.pitch,
      zoom: 1,
      goal: null as ViewTarget | null,
      zoomGoal: null as number | null,
      view: 'free' as ViewName,
      touched: false,
      sway: 0,
      // The clock of the motion. Paused from the start (reduced motion): halfway through the movement.
      t: live.current.userPaused || !live.current.playing ? motion.ms * 0.5 : 0,
      last: -1,
      w: box.width,
      h: box.height,
      dirty: true,
      visible: true,
      raf: 0,
    };
    let colors = palette();
    let gl: FigureGL | null = null;
    let glOn = false;
    let flatSized: HTMLCanvasElement | null = null;
    let cancelled = false;

    const ensure = () => {
      if (!st.raf && !cancelled && st.visible && document.visibilityState === 'visible') st.raf = requestAnimationFrame(frame);
    };
    const markDirty = () => {
      st.dirty = true;
      ensure();
    };

    const sizeFlat = (canvas: HTMLCanvasElement) => {
      const ratio = Math.min(2.5, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(st.w * ratio));
      canvas.height = Math.max(1, Math.round(st.h * ratio));
      flatSized = canvas;
      colors = palette();
    };

    const dropGL = () => {
      if (!gl) return;
      gl.dispose();
      gl = null;
      glOn = false;
      flatSized = null;
      setMode('2d');
      markDirty();
    };

    const render = (now: number, dt: number, reduced: boolean) => {
      const pose = poseAt(motion, st.t);
      const s = skeleton(pose);
      jointAngles(s, angles);
      for (const r of readouts) {
        const shown = r.filter.update(angles[r.kind], dt);
        if (shown !== r.shown && r.el) {
          r.shown = shown;
          r.el.textContent = `${shown}°`;
        }
      }
      // The camera sways a little so the depth is visible without touching.
      const sway = Math.sin(now / 3200) * 0.16 * st.sway;
      if (gl && glOn) {
        glView.yaw = st.yaw + sway;
        glView.pitch = st.pitch;
        glView.zoom = st.zoom;
        try {
          gl.render(pose, s, st.t, glView, reduced ? 0.6 : 0.5 + 0.5 * Math.sin(now / 320));
        } catch {
          dropGL();
        }
        return;
      }
      const canvas = flatRef.current;
      if (!canvas) {
        // The flat canvas is being swapped in: try again next frame.
        st.dirty = true;
        return;
      }
      if (canvas !== flatSized) sizeFlat(canvas);
      camera.yaw = st.yaw + sway;
      camera.pitch = st.pitch;
      draw(canvas, motion, hot, camera, st.t, s, colors);
    };

    const frame = (now: number) => {
      st.raf = 0;
      if (cancelled || !st.visible || document.visibilityState !== 'visible') {
        st.last = -1;
        return;
      }
      const dt = st.last < 0 ? 16 : Math.min(100, now - st.last);
      st.last = now;
      const lv = live.current;
      const paused = lv.userPaused || !lv.playing;
      const reduced = reducedMotion();
      let moving = !paused || !reduced;
      if (!paused) st.t += dt * lv.speed;
      if (st.goal) {
        st.yaw += wrapPi(st.goal.yaw - st.yaw) * (1 - Math.exp(-dt / 130));
        st.pitch = approach(st.pitch, st.goal.pitch, dt, 130);
        if (Math.abs(wrapPi(st.goal.yaw - st.yaw)) < 0.002 && Math.abs(st.goal.pitch - st.pitch) < 0.002) {
          st.yaw = st.goal.yaw;
          st.pitch = st.goal.pitch;
          st.goal = null;
        }
        moving = true;
      }
      if (st.zoomGoal !== null) {
        st.zoom = approach(st.zoom, st.zoomGoal, dt, 130);
        if (Math.abs(st.zoom - st.zoomGoal) < 0.002) {
          st.zoom = st.zoomGoal;
          st.zoomGoal = null;
        }
        moving = true;
      }
      const swayGoal = st.view === 'free' && !st.touched && !paused ? 1 : 0;
      if (st.sway !== swayGoal) {
        st.sway = approach(st.sway, swayGoal, dt, 450);
        if (Math.abs(st.sway - swayGoal) < 0.002) st.sway = swayGoal;
        moving = true;
      }
      if (moving || st.dirty) {
        st.dirty = false;
        render(now, dt, reduced);
        st.raf = requestAnimationFrame(frame);
      } else {
        // Nothing moves (paused with reduced motion): rest until something changes.
        st.last = -1;
      }
    };

    // The 3D model comes in as its own chunk. Any failure leaves the flat drawing in place.
    const hooks: FigureGLHooks = {
      onLost() {
        if (!gl) return;
        glOn = false;
        gl.canvas.style.display = 'none';
        flatSized = null;
        setMode('2d');
        markDirty();
      },
      onRestored() {
        if (!gl) return;
        gl.canvas.style.display = '';
        glOn = true;
        flatRef.current?.style.setProperty('visibility', 'hidden');
        setMode('gl');
        markDirty();
      },
    };
    void (async () => {
      try {
        const mod = await import('./FigureGL');
        if (cancelled || !mod.supported()) return;
        const g = await mod.createFigureGL(motion, muscles, hooks);
        if (cancelled) {
          g.dispose();
          return;
        }
        gl = g;
        slot.appendChild(g.canvas);
        g.resize(st.w, st.h);
        g.setPalette();
        glOn = true;
        // One 3D frame first, then the flat canvas goes away, so there is no empty moment.
        render(performance.now(), 16, reducedMotion());
        flatRef.current?.style.setProperty('visibility', 'hidden');
        setMode('gl');
        markDirty();
      } catch {
        // WebGL is not available or the chunk did not load: the flat figure stays.
      }
    })();

    const sizes = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (!r || r.width < 1 || r.height < 1) return;
      st.w = r.width;
      st.h = r.height;
      flatSized = null;
      gl?.resize(st.w, st.h);
      markDirty();
    });
    sizes.observe(stage);
    const seen = new IntersectionObserver((entries) => {
      st.visible = !!entries[0]?.isIntersecting;
      if (st.visible) markDirty();
    });
    seen.observe(stage);
    const theme = new MutationObserver(() => {
      colors = palette();
      gl?.setPalette();
      markDirty();
    });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const visibility = () => {
      if (document.visibilityState === 'visible') markDirty();
    };
    document.addEventListener('visibilitychange', visibility);

    // Touch and mouse: one finger orbits, two fingers zoom. A tap toggles pause when motion is reduced.
    const pointers = new Map<number, { x: number; y: number }>();
    let travel = 0;
    let pinch = 0;
    const spread = () => {
      const [a, b] = [...pointers.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const zoomBy = (factor: number) => {
      st.zoom = clamp(st.zoom * factor, ZOOM_MIN, ZOOM_MAX);
      st.zoomGoal = null;
      markDirty();
    };
    const down = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      stage.setPointerCapture(e.pointerId);
      if (pointers.size === 1) travel = 0;
      else pinch = spread();
    };
    const move = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      travel += Math.abs(dx) + Math.abs(dy);
      if (pointers.size >= 2) {
        const now = spread();
        if (pinch > 0 && now > 0) zoomBy(pinch / now);
        pinch = now;
        return;
      }
      if (travel < 5) return;
      st.touched = true;
      st.goal = null;
      if (st.view !== 'free') {
        st.view = 'free';
        setView('free');
      }
      st.yaw += dx * 0.012;
      st.pitch = clamp(st.pitch + dy * 0.008, PITCH_MIN, PITCH_MAX);
      markDirty();
    };
    const up = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return;
      pinch = spread();
      if (pointers.size === 0 && e.type === 'pointerup' && travel < 5 && reducedMotion()) setUserPaused((v) => !v);
    };
    const wheel = (e: WheelEvent) => {
      // Only a pinch on a trackpad (Ctrl + wheel) zooms; a plain wheel keeps scrolling the page.
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomBy(Math.exp(e.deltaY * 0.01));
    };
    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', wheel, { passive: false });

    ctl.current = {
      goTo(name) {
        st.view = name;
        st.touched = false;
        st.goal = goals[name];
        st.zoomGoal = 1;
        markDirty();
      },
    };

    ensure();
    return () => {
      cancelled = true;
      cancelAnimationFrame(st.raf);
      st.raf = 0;
      sizes.disconnect();
      seen.disconnect();
      theme.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      stage.removeEventListener('pointerdown', down);
      stage.removeEventListener('pointermove', move);
      stage.removeEventListener('pointerup', up);
      stage.removeEventListener('pointercancel', up);
      stage.removeEventListener('wheel', wheel);
      ctl.current = null;
      gl?.dispose();
      gl = null;
    };
  }, [id, motion, muscles, kinds]);

  const pick = (name: ViewName) => {
    setView(name);
    ctl.current?.goTo(name);
  };

  return (
    <div class="figure-box" data-mode={mode}>
      <div ref={stageRef} class="figure-view" style={{ height: `${height}px` }} role="img" aria-label={exerciseName(id)}>
        {mode === '2d' && <canvas ref={flatRef} class="figure" aria-hidden="true" />}
        <div ref={slotRef} class="figure-gl" />
        {kinds.length > 0 && (
          <div class="figure-hud" aria-hidden="true">
            {kinds.map((kind) => (
              <span class="figure-pill" key={kind}>
                {fig.angles[kind]}
                <b
                  ref={(el: HTMLElement | null) => {
                    pillRefs.current[kind] = el;
                  }}
                >
                  –
                </b>
              </span>
            ))}
          </div>
        )}
      </div>
      {showControls && (
        <>
          {muscles.length > 0 && (
            <ul class="figure-legend" aria-label={fig.legendLabel}>
              {muscles.map((m) => (
                <li key={m}>
                  <span class="figure-dot" aria-hidden="true" />
                  {muscleName[m]}
                </li>
              ))}
              {mode === 'gl' && (
                <li>
                  <span class="figure-dot idle" aria-hidden="true" />
                  {fig.others}
                </li>
              )}
            </ul>
          )}
          <div class="figure-controls">
            <div class="figure-group" role="group" aria-label={fig.viewLabel}>
              {VIEWS.map((v) => (
                <button key={v} type="button" class="chip figure-chip" aria-pressed={view === v} aria-label={fig.viewHints[v]} onClick={() => pick(v)}>
                  {fig.views[v]}
                </button>
              ))}
            </div>
            <div class="figure-group" role="group" aria-label={fig.speedLabel}>
              {SPEEDS.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  class="chip figure-chip"
                  aria-pressed={speed === o.value}
                  aria-label={fig.speedHints[o.key]}
                  onClick={() => setSpeed(o.value)}
                >
                  {fig.speeds[o.key]}
                </button>
              ))}
              <button
                type="button"
                class="chip figure-chip figure-play"
                aria-label={userPaused ? fig.play : fig.pause}
                onClick={() => setUserPaused((v) => !v)}
              >
                <Icon name={userPaused ? 'play' : 'pause'} size={20} />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Still picture of an exercise for lists: the 3D figure, rendered once by scripts/render-thumbs.mjs.
 * Without a picture (new exercise, file missing) the flat drawing below stands in.
 */
export function FigureThumb({ id, size = 56 }: { id: ExerciseId | string; size?: number }) {
  const [missing, setMissing] = useState<string>();
  if (missing === id || !(id in MOTIONS)) return <FigureSketch id={id} size={size} />;
  return (
    <img
      class="figure-thumb pic"
      src={`${import.meta.env.BASE_URL}art/ex/${id}.webp`}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setMissing(id)}
    />
  );
}

/** The start position drawn as SVG from the same pose data. */
function FigureSketch({ id, size }: { id: ExerciseId | string; size: number }) {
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
