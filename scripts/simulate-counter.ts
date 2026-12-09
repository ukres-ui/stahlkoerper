/**
 * Simulation of the camera counter: synthetic side-view push-ups (a lying body with noisy, sometimes hidden
 * joints) go through measure() and the rep counter the same way CameraCounter feeds them. Run: npm run simulate
 * The scenarios are assumptions about what the pose model delivers, not recordings. They catch logic errors,
 * they do not prove accuracy on a real phone.
 */
import { measure, SideSelector, checkSetup } from '../src/domain/pose-geometry';
import { RepCounter } from '../src/domain/rep-counter';

/* eslint-disable */
export interface Mods {
  measure: any;
  SideSelector: any;
  checkSetup: any;
  RepCounter: any;
}

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Scenario {
  name: string;
  expect: string;
  w?: number;
  h?: number;
  reps?: number;
  repS?: number;
  noisePx?: number;
  scale?: number;
  x0?: number; // pixel x of the ankle
  facing?: 1 | -1;
  feet?: 'seen' | 'cut';
  kneeDips?: boolean; // knee visibility is often low in a side view
  dips?: number; // chance per frame that the wrist/hip visibility collapses for one frame
  armGone?: [number, number][]; // seconds since set start where the arm is unseen
  nobody?: [number, number][]; // seconds where nothing is detected at all
  wobble?: [number, number]; // seconds where the body briefly leaves the position
  sag?: number;
  hTop?: number;
  hBot?: number;
  standing?: boolean;
  handLowDips?: boolean;
  seed?: number;
}

const U = 0.3; // upper arm (m)
const F = 0.27; // forearm (m)
const LB = 1.4; // ankle to shoulder (m)

function elbowPoint(S: [number, number], W: [number, number]): [number, number] {
  const dx = W[0] - S[0];
  const dy = W[1] - S[1];
  const d = Math.min(U + F - 1e-6, Math.hypot(dx, dy));
  const a = (U * U - F * F + d * d) / (2 * d);
  const hh = Math.sqrt(Math.max(0, U * U - a * a));
  const px = S[0] + (a * dx) / (Math.hypot(dx, dy) || 1);
  const py = S[1] + (a * dy) / (Math.hypot(dx, dy) || 1);
  const nx = -dy / (Math.hypot(dx, dy) || 1);
  const ny = dx / (Math.hypot(dx, dy) || 1);
  const c1: [number, number] = [px + nx * hh, py + ny * hh];
  const c2: [number, number] = [px - nx * hh, py - ny * hh];
  return c1[0] < c2[0] ? c1 : c2; // elbow points back towards the feet
}

function runScenario(m: Mods, s: Scenario) {
  const w = s.w ?? 640;
  const h = s.h ?? 480;
  const fps = 30;
  const rand = rng(s.seed ?? 7);
  const gauss = () => {
    let u = 0;
    for (let i = 0; i < 6; i++) u += rand();
    return (u - 3) / 0.7071;
  };
  const scale = s.scale ?? 300;
  const facing = s.facing ?? 1;
  const x0 = s.x0 ?? (facing === 1 ? 70 : w - 70);
  const yFloor = h * 0.8;
  const noise = s.noisePx ?? 0;
  const hTop = s.hTop ?? 0.6;
  const hBot = s.hBot ?? 0.41;
  const repS = s.repS ?? 2.4;
  const reps = s.reps ?? 10;

  // time line: 3.5 s plank (setup), 3 s countdown (no updates), reps, 2 s hold, 8 s rest (set ends by idle)
  const setupEnd = 3.5;
  const countdownEnd = setupEnd + 3;
  const repsEnd = countdownEnd + reps * repS;
  const total = repsEnd + 10;
  const heightAt = (t: number) => {
    if (t < countdownEnd || t > repsEnd) return hTop;
    const phase = (t - countdownEnd) / repS;
    return (hTop + hBot) / 2 + ((hTop - hBot) / 2) * Math.cos(2 * Math.PI * phase);
  };
  const inRange = (t: number, r?: [number, number][]) => !!r?.some(([a, b]) => t - countdownEnd >= a && t - countdownEnd <= b);

  const counter = new m.RepCounter();
  const side = new m.SideSelector();
  const events: any[] = [];
  let began = false;
  let readyAt: number | undefined;
  let setup: any;
  let ended: string | undefined;

  for (let i = 0; i * (1000 / fps) <= total * 1000; i++) {
    const tMs = i * (1000 / fps) + 5000; // start offset like performance.now()
    const t = i / fps;
    if (t > setupEnd && t < countdownEnd) continue; // countdown: the camera keeps running but the counter is not fed
    if (!began && t >= countdownEnd) {
      counter.begin(tMs);
      began = true;
    }
    let hh = heightAt(t);
    const wob = s.wobble && t - countdownEnd >= s.wobble[0] && t - countdownEnd <= s.wobble[1];
    // world positions (m), x along the floor away from the feet, y up
    let A: [number, number] = [0, 0.06];
    let S: [number, number], H: [number, number], K: [number, number], N: [number, number], W: [number, number];
    if (s.standing) {
      A = [0, 0.05];
      K = [0, 0.5];
      H = [0, 0.95];
      S = [0, 1.45];
      N = [0.03, 1.65];
      const bend = 0.5 + 0.5 * Math.cos((2 * Math.PI * (t - countdownEnd)) / repS);
      W = [0.1 + 0.3 * bend, 1.45 - 0.45 + 0.4 * bend * 0.5];
    } else {
      if (wob) hh += 0.25;
      const sinT = Math.min(0.95, (hh - 0.06) / LB);
      const cosT = Math.sqrt(1 - sinT * sinT);
      S = [A[0] + LB * cosT, A[1] + LB * sinT];
      const along = (f: number): [number, number] => [A[0] + f * LB * cosT, A[1] + f * LB * sinT];
      const sag = s.sag ?? 0;
      H = along(0.62);
      H = [H[0], H[1] - sag];
      K = along(0.32);
      K = [K[0], K[1] - sag * 0.5];
      N = [S[0] + 0.22 * cosT, S[1] + 0.22 * sinT - 0.05];
      W = [S[0] + 0.05, 0.03];
    }
    const E = elbowPoint(S, W);
    const px = (p: [number, number]) => x0 + facing * scale * p[0];
    const py = (p: [number, number]) => yFloor - scale * p[1];

    const lm: { x: number; y: number; visibility: number }[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
    const put = (idx: number, p: [number, number], v: number, dx = 0) => {
      lm[idx] = { x: (px(p) + dx + gauss() * noise) / w, y: (py(p) + gauss() * noise) / h, visibility: Math.max(0, Math.min(1, v)) };
    };
    const vis = (base: number) => base + gauss() * 0.04;
    const dip = rand() < (s.dips ?? 0);
    let armGone = inRange(t, s.armGone);
    if (s.handLowDips && t >= countdownEnd && t <= repsEnd) {
      // the hand disappears behind the body around the lowest point of every repetition
      const ph = ((t - countdownEnd) / repS) % 1;
      if (Math.abs(ph - 0.5) < 0.125) armGone = true;
    }
    const feetCut = s.feet === 'cut';
    const kneeV = s.kneeDips ? 0.2 + rand() * 0.7 : 0.9;
    // near side = left landmarks
    put(0, N, vis(0.95));
    put(11, S, armGone ? 0.1 : vis(0.95));
    put(13, E, armGone ? 0.1 : vis(0.9));
    put(15, W, armGone ? 0.1 : dip ? 0.2 : vis(0.85));
    put(23, H, dip ? 0.25 : vis(0.9));
    put(25, K, feetCut ? 0.05 : kneeV);
    put(27, A, feetCut ? 0.05 : vis(0.85));
    // far side, partly hidden
    const far = (idx: number, p: [number, number], v: number) => put(idx, p, v, 4);
    far(12, S, 0.5);
    far(14, E, 0.45);
    far(16, W, 0.4);
    far(24, H, 0.4);
    far(26, K, feetCut ? 0.05 : 0.35);
    far(28, A, feetCut ? 0.05 : 0.3);

    const nobody = inRange(t, s.nobody);
    const landmarks = nobody ? undefined : lm;
    const picked = landmarks ? side.pick(landmarks, tMs) : 'left';
    const meas = landmarks ? m.measure(landmarks, w, h, picked) : undefined;

    if (!began) {
      setup = m.checkSetup(meas);
      for (const e of counter.update(tMs, meas)) {
        events.push({ t: +t.toFixed(1), type: e.type });
        if (e.type === 'ready' && readyAt === undefined) readyAt = +t.toFixed(1);
      }
      continue;
    }
    for (const e of counter.update(tMs, meas)) {
      events.push({ t: +(t - countdownEnd).toFixed(1), type: e.type, reason: e.rep?.reason, w: e.warning, cause: e.cause });
      if (e.type === 'setEnd') ended = e.cause;
    }
    if (ended) break;
  }
  const reasons: Record<string, number> = {};
  for (const r of counter.reps) if (r.reason) reasons[r.reason] = (reasons[r.reason] ?? 0) + 1;
  const kinds = (k: string) => events.filter((e) => e.type === k).length;
  if (process.env.DEBUG_SCENARIO && s.name.startsWith(process.env.DEBUG_SCENARIO + ' ')) console.log(JSON.stringify(events));
  return {
    name: s.name,
    expect: s.expect,
    ready: readyAt,
    valid: counter.validCount,
    invalid: counter.invalidCount,
    reasons,
    lost: kinds('lost'),
    found: kinds('found'),
    warnings: events.filter((e) => e.type === 'warning').map((e) => e.w).join(',') || '-',
    end: ended ?? 'none',
    setup: setup ? `${setup.visible ? 'sicht' : '-'}/${setup.distance}/${setup.horizontal ? 'waagerecht' : '-'}` : '-',
    minElbow: counter.reps.length ? Math.min(...counter.reps.map((r: any) => r.minElbow)) : undefined,
  };
}

const REAL = { noisePx: 3, kneeDips: true, dips: 0.04 };
const SCENARIOS: Scenario[] = [
  { name: '1 sauber, quer, alles sichtbar', expect: '10', reps: 10 },
  { name: '2 realistisch (Rauschen, Knie unsicher)', expect: '10', ...REAL },
  { name: '3 wie 2, Person schaut nach links', expect: '10', ...REAL, facing: -1 },
  { name: '4 quer, Füße abgeschnitten', expect: '10', ...REAL, feet: 'cut', x0: -40 },
  { name: '5 HOCHKANT 480x640, Füße abgeschnitten', expect: '10', ...REAL, w: 480, h: 640, scale: 290, feet: 'cut', x0: -20 },
  { name: '6 Arm 1 s unsichtbar mitten im Satz', expect: '9-10', ...REAL, armGone: [[11.2, 12.2]] },
  { name: '7 Arm 2,5 s weg (echte Pause)', expect: '8-9, lost+found', ...REAL, armGone: [[10, 12.5]] },
  { name: '8 kurzes Wackeln aus der Position (0,3 s)', expect: '10', ...REAL, wobble: [10.3, 10.6] },
  { name: '9 Hüfte hängt durch (20 cm)', expect: '0 gültig (hipLow)', ...REAL, sag: 0.2 },
  { name: '10 Hüfte hängt durch, Füße abgeschnitten', expect: '10 (Körper nicht beurteilbar)', ...REAL, sag: 0.2, feet: 'cut', x0: -40 },
  { name: '11 zu flach (Ellbogen ~125 Grad)', expect: '0 gültig (tooShallow)', ...REAL, hBot: 0.5 },
  { name: '12 schnell: 20 Stück à 1,6 s', expect: '20', ...REAL, reps: 20, repS: 1.6 },
  { name: '13 langsam: 8 Stück à 4 s', expect: '8', ...REAL, reps: 8, repS: 4 },
  { name: '14 Mensch steht, Arme beugen (kein Liegestütz)', expect: '0', ...REAL, standing: true },
  { name: '15 Rauschen stark (6 px)', expect: '10', ...REAL, noisePx: 6 },
  { name: '17 Hand unten oft unsichtbar (0,6 s je Wdh.)', expect: '10', ...REAL, handLowDips: true },
  { name: '18 leichte Durchhang 8 cm (noch ok)', expect: '10', ...REAL, sag: 0.08 },
  { name: '19 Arme oben nur ~150 Grad (nie ganz gestreckt)', expect: '10', ...REAL, hTop: 0.578 },
  { name: '20 Arme oben nur ~142 Grad', expect: '10', ...REAL, hTop: 0.566 },
  { name: '21 Arme oben ~142 Grad, Füße abgeschnitten', expect: '10', ...REAL, hTop: 0.566, feet: 'cut', x0: -40 },
  { name: '16 weiter weg (Körper nur 40 % der Breite)', expect: '10', ...REAL, scale: 180, x0: 200 },
];

export function runAll(m: Mods, label: string) {
  console.log(`\n===== ${label} =====`);
  const rows = SCENARIOS.map((s) => runScenario(m, s));
  for (const r of rows) {
    console.log(
      `${r.name.padEnd(48)} erwartet ${r.expect.padEnd(26)} -> gültig ${String(r.valid).padStart(2)} ungültig ${String(r.invalid).padStart(2)} ` +
        `${JSON.stringify(r.reasons)} ready ${r.ready ?? '-'} lost ${r.lost} found ${r.found} Ende ${r.end} Warn ${r.warnings} Setup ${r.setup}`,
    );
  }
}

export function sweep(m: Mods, label: string) {
  const base: Scenario[] = [
    { name: 'realistisch quer', expect: '10', ...REAL, noisePx: 4, dips: 0.08 },
    { name: 'quer, Füße abgeschnitten', expect: '10', ...REAL, noisePx: 4, dips: 0.08, feet: 'cut', x0: -40 },
    { name: 'hochkant, Füße abgeschnitten', expect: '10', ...REAL, noisePx: 4, dips: 0.08, w: 480, h: 640, scale: 290, feet: 'cut', x0: -20 },
    { name: 'Hand unten oft weg + Rauschen 5px', expect: '10', ...REAL, noisePx: 5, dips: 0.1, handLowDips: true },
    { name: 'nach links, Rauschen 5px', expect: '10', ...REAL, noisePx: 5, dips: 0.1, facing: -1 },
  ];
  console.log(`
--- 25 Zufallsläufe je Fall: ${label} (erwartet 10 gültig) ---`);
  for (const b of base) {
    const counts: number[] = [];
    let invalid = 0;
    let lost = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const r = runScenario(m, { ...b, seed });
      counts.push(r.valid);
      invalid += r.invalid;
      lost += r.lost;
    }
    const exact = counts.filter((c) => c === 10).length;
    console.log(`${b.name.padEnd(40)} genau 10: ${String(exact).padStart(2)}/25  min ${Math.min(...counts)}  max ${Math.max(...counts)}  Ø ${(counts.reduce((a, c) => a + c, 0) / counts.length).toFixed(1)}  ungültig gesamt ${invalid}  lost gesamt ${lost}`);
  }
}

const mods: Mods = { measure, SideSelector, checkSetup, RepCounter };
runAll(mods, 'aktueller Stand');
sweep(mods, 'aktueller Stand');
