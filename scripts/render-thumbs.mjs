// Renders still pictures of the real 3D figure. Run again after changing poses or the body:
//   node scripts/render-thumbs.mjs [--sheet sheet.png] [exerciseId ... | place]
// public/art/ex/<id>.webp      one picture of every exercise, for lists
// public/art/cam/<id>.webp     the start position as the phone sees it, for camera exercises
// public/art/cam/place-*.webp  where to put the phone for the push-up counter
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { renderInPage, root, savePictures } from './headless.mjs';

const args = process.argv.slice(2);
const sheetAt = args.indexOf('--sheet');
const sheet = sheetAt >= 0 ? resolve(args.splice(sheetAt, 2)[1]) : null;
const only = args;

/* Camera per exercise. yaw: 0 = from the side, 90 = from the head end; pitch in degrees;
   at: position in the motion in key frames (0 = start, 1 = second key pose). */
const VIEW = { yaw: 28, pitch: 11, at: 0.7 };
/* Where the standard picture does not show the exercise well. Push-ups are shown near the top, so the
   arms are visible; the hand widths need a more frontal and higher camera. */
const OVERRIDES = {
  pushup_std: { at: 0.15, yaw: 24 },
  pushup_wide: { at: 0.4, yaw: 60, pitch: 24 },
  pushup_diamond: { at: 0.3, yaw: 62, pitch: 20 },
  pushup_knee: { at: 0.2 },
  pushup_incline: { at: 0.2, yaw: 20 },
  pushup_wall: { at: 0.4, yaw: 14 },
  pushup_decline: { at: 0.2, yaw: 20 },
  pushup_archer: { at: 1, yaw: 56, pitch: 30 },
  pushup_pseudo: { at: 0.15, yaw: 10 },
  dip_chair: { at: 0.6, yaw: 20 },
  dip_bar: { at: 0.5, yaw: 42 },
  plank_reach: { at: 1, yaw: 34, pitch: 16 },
  plank_side: { yaw: 14, pitch: 14 },
  deadbug: { at: 1, yaw: 34, pitch: 30 },
  deadbug_weight: { at: 1, yaw: 34, pitch: 30 },
  hollow_hold: { yaw: 8, pitch: 10 },
  superman: { at: 1, yaw: 14, pitch: 18 },
  glute_bridge: { at: 1 },
  bridge_single: { at: 0.9 },
  ab_wheel: { at: 0.45, yaw: 22 },
  squat_jump: { at: 1.95 },
  squat_pistol_assist: { at: 0.8, yaw: 12 },
  kb_swing: { at: 1, yaw: 20 },
  row_inverted: { yaw: 14, pitch: 14 },
  db_floor_press: { at: 0.4, yaw: 40, pitch: 22 },
  db_shoulder_press: { at: 0.55, yaw: 52 },
  burpee: { at: 1, yaw: 34 },
  skater: { at: 0, yaw: 62 },
  run_easy: { at: 0, yaw: 10 },
  run_tempo: { at: 0, yaw: 20 },
  run_interval: { at: 0.1, yaw: 4 },
  walk_brisk: { at: 0, yaw: 10 },
  rope: { at: 0.34, yaw: 52 },
  mob_arm_circles: { at: 0.45, yaw: 50 },
  mob_catcow: { at: 0, yaw: 8 },
  mob_wrists: { at: 0.5, yaw: 46, pitch: 16 },
  situp: { at: 0.8, yaw: 18 },
  situp_weighted: { at: 0.7, yaw: 28, pitch: 14 },
  crunch_reverse: { at: 1, yaw: 16 },
  vup: { at: 0.95, yaw: 14 },
  flutter_kicks: { at: 0, yaw: 20 },
  heel_touch: { at: 0, yaw: 44, pitch: 34 },
  db_russian_twist: { at: 0, yaw: 52, pitch: 18 },
  db_rdl: { at: 0.9, yaw: 22 },
  db_split_squat: { at: 0.8, yaw: 24 },
  calf_raise: { at: 1.3, yaw: 10, pitch: 8 },
  db_calf_raise: { at: 1.3, yaw: 16, pitch: 8 },
  dead_hang: { yaw: 46 },
  pullup_negative: { at: 0.4, yaw: 40 },
  chinup: { at: 0.8, yaw: 40 },
  back_extension: { at: 1, yaw: 20, pitch: 16 },
  db_hammer_curl: { at: 0.7, yaw: 34 },
  db_concentration_curl: { at: 1, yaw: 48, pitch: 18 },
  db_triceps_extension: { at: 1.7, yaw: -16 },
  db_lateral_raise: { at: 1, yaw: 74 },
  db_front_raise: { at: 0.85, yaw: 28 },
  db_rear_fly: { at: 0.9, yaw: 66, pitch: 18 },
  db_shrug: { at: 1.5, yaw: 66 },
};

/** Runs inside the page: builds the scene for each picture and returns them as data URLs. */
async function renderAll(base, VIEW, OVERRIDES, only, withSheet) {
  const load = (path) => import(base + path);
  const three = await load('@id/three');
  const { RoomEnvironment } = await load('@id/three/examples/jsm/environments/RoomEnvironment.js');
  const { RoundedBoxGeometry } = await load('@id/three/examples/jsm/geometries/RoundedBoxGeometry.js');
  const { buildFigureScene, loadBody } = await load('src/ui/figure/FigureGL.ts');
  const { fitPoints } = await load('src/ui/figure/anatomy.ts');
  const { poseAt, skeleton } = await load('src/ui/figure/engine.ts');
  const { MOTIONS } = await load('src/ui/figure/poses.ts');
  const { exercise } = await load('src/domain/exercises.ts');
  const { TRACK_SPECS } = await load('src/domain/exercise-track/specs.ts');

  const canvas = document.createElement('canvas');
  const renderer = new three.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = three.SRGBColorSpace;
  renderer.toneMapping = three.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = three.PCFShadowMap;
  renderer.setClearColor(0x000000, 0);
  const pmrem = new three.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const body = await loadBody();
  // A stronger accent than on screen: in a small still picture the working muscles must stand out.
  document.documentElement.style.setProperty('--accent', '#ff5c00');

  /** The posed figure with its equipment, ready to be pictured. */
  const scene = (id, motion, time) => {
    const pose = poseAt(motion, time);
    const s = skeleton(pose);
    const model = buildFigureScene(motion, exercise(id)?.muscles ?? [], body);
    model.setEnvironment(environment);
    model.scene.traverse((o) => {
      // The thin floor rings are only noise in a small picture.
      if (o.geometry?.type === 'RingGeometry') o.visible = false;
      // Black dumbbells and ropes vanish on the dark tile: lighter steel here.
      if (o.material?.color?.getHex() === 0x2a2f38) o.material.color.set('#8fa6c4');
    });
    model.update(pose, s, time, 1);
    return { model, pose, s };
  };

  /** Points (x, y, z, radius) of the body in this pose and of the equipment around it. */
  const around = (motion, pose, s) => {
    const points = [];
    const single = fitPoints({ ms: motion.ms, frames: [pose] });
    for (let i = 0; i < single.length; i += 4) points.push([single[i], single[i + 1], single[i + 2], single[i + 3] * 0.9]);
    const add = (x, y, z, r = 0.04) => points.push([x, y, z, r]);
    for (const p of motion.props ?? []) {
      if (p.type === 'box') for (const dx of [-0.5, 0.5]) for (const dz of [-0.5, 0.5]) for (const y of [0, p.h]) add(p.x + dx * p.w, y, dz * Math.min(0.6, p.d ?? 0.5), 0.01);
      // Room above the bar, so the hands are not cut off.
      if (p.type === 'bar') for (const z of [-0.45, 0.45]) add(p.x, p.y, z), add(p.x, Math.max(p.y, s.handR[1]) + 0.2, z * 0.5);
      if (p.type === 'rails') for (const x of [-0.25, 0.25]) add(p.x + x, p.y, 0.3), add(p.x + x, 0.2, 0.3);
      if (p.type === 'band') add(...p.anchor, 0.06);
      if (p.type === 'bike') for (const x of [-0.76, 0.99]) add(x, 0, 0);
      if (p.type === 'rower') add(-0.68, 0.05, 0), add(0.8, 0.5, 0);
      if (p.type === 'wheel') add((s.handR[0] + s.handL[0]) / 2 + 0.11, 0, 0);
      if (p.type === 'kettlebell') add(s.handR[0], s.handR[1] - 0.28, 0, 0.12);
      if (p.type === 'rope') add(s.pelvis[0] + 0.4, 0.05, 0);
    }
    return points;
  };

  /** Renders from the direction (yaw, pitch), zoomed so that all points fill a width x height picture. */
  const shoot = (model, points, yawDeg, pitchDeg, width, height, pad = 1.04) => {
    const lo = [0, 1, 2].map((k) => Math.min(...points.map((p) => p[k])));
    const hi = [0, 1, 2].map((k) => Math.max(...points.map((p) => p[k])));
    const centre = new three.Vector3(...[0, 1, 2].map((k) => (lo[k] + hi[k]) / 2));
    const yaw = (yawDeg * Math.PI) / 180;
    const pitch = (pitchDeg * Math.PI) / 180;
    const forward = new three.Vector3(-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    const right = new three.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const up = new three.Vector3().crossVectors(right, forward).negate();
    const W = width * 3;
    const H = height * 3;
    const camera = new three.PerspectiveCamera(22, W / H, 0.5, 40);
    camera.position.copy(centre).addScaledVector(forward, -9);
    camera.lookAt(centre);
    camera.updateMatrixWorld();

    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const [x, y, z, r] of points) {
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const p = new three.Vector3(x, y, z).addScaledVector(right, a * r).addScaledVector(up, b * r).project(camera);
        const px = ((p.x + 1) / 2) * W;
        const py = ((1 - p.y) / 2) * H;
        x0 = Math.min(x0, px);
        x1 = Math.max(x1, px);
        y0 = Math.min(y0, py);
        y1 = Math.max(y1, py);
      }
    }
    const zoom = Math.max((x1 - x0) / W, (y1 - y0) / H) * pad;
    camera.setViewOffset(W, H, (x0 + x1) / 2 - (W * zoom) / 2, (y0 + y1) / 2 - (H * zoom) / 2, W * zoom, H * zoom);
    renderer.setSize(W, H, false);
    model.aimLights(right, up, forward);
    renderer.render(model.scene, camera);

    const small = document.createElement('canvas');
    small.width = width;
    small.height = height;
    const ctx = small.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, 0, 0, width, height);
    return small.toDataURL('image/webp', 0.86);
  };

  const out = {};
  const wanted = (id) => !only.length || only.includes(id);

  for (const [id, motion] of Object.entries(MOTIONS)) {
    if (!wanted(id)) continue;
    const view = { ...VIEW, yaw: motion.yaw ?? VIEW.yaw, ...OVERRIDES[id] };
    // A held position (two frames that only differ in breathing) is shown as it is.
    const [a, b] = motion.frames;
    const held = motion.frames.length === 2 && a.p === b.p && a.h === b.h && a.f === b.f && a.bend === b.bend;
    const time = ((held ? 0 : view.at) / motion.frames.length) * motion.ms;
    const { model, pose, s } = scene(id, motion, time);
    out[`ex/${id}.webp`] = shoot(model, around(motion, pose, s), view.yaw, view.pitch, 256, 256, view.pad);
    model.dispose();

    const spec = TRACK_SPECS[id];
    if (spec) {
      const start = scene(id, motion, 0);
      // Same directions as the tracker sees the figure: side camera on its right, front camera ahead.
      // A frame post right in front of the lens would hide the body: look a little past it.
      const turn = motion.props?.some((p) => p.type === 'bar') && spec.view === 'side' ? 16 : 0;
      out[`cam/${id}.webp`] = shoot(start.model, around(motion, start.pose, start.s), spec.view === 'front' ? 90 : turn, 6, 320, 320, 1.06);
      start.model.dispose();
    }
  }

  /* Where the phone belongs for the push-up counter: the figure, the phone on the floor and what it sees. */
  const places = wanted('place')
    ? [
        ['side', [0.1, 0.1, 1.7], 36, 20],
        ['front', [1.9, 0.1, 0], 18, 18],
      ]
    : [];
  for (const [kind, lens, yaw, pitch] of places) {
    const motion = MOTIONS.pushup_std;
    const { model, pose, s } = scene('pushup_std', motion, 0);
    const [lx, ly, lz] = lens;
    const aim = new three.Vector3(0, 0.3, 0);

    // The phone is drawn larger than life, so it is easy to spot. We mostly see its back with the lenses.
    const phone = new three.Group();
    const part = (w, h, d, material, x = 0, y = 0, z = 0) => {
      const mesh = new three.Mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(w, h, d) * 0.45), material);
      mesh.position.set(x, y, z);
      phone.add(mesh);
    };
    const orange = new three.MeshStandardMaterial({ color: '#ff7a33', metalness: 0.45, roughness: 0.3, emissive: '#ff5c00', emissiveIntensity: 0.25 });
    const dark = new three.MeshStandardMaterial({ color: '#141a24', metalness: 0.7, roughness: 0.2 });
    const glass = new three.MeshStandardMaterial({ color: '#0d1420', emissive: '#4aa8ff', emissiveIntensity: 0.8, roughness: 0.2 });
    part(0.58, 0.29, 0.05, orange);
    part(0.52, 0.24, 0.008, glass, 0, 0, 0.027);
    part(0.16, 0.2, 0.012, dark, 0.18, 0, -0.027);
    for (const y of [0.045, -0.045]) {
      const ring = new three.Mesh(new three.TorusGeometry(0.03, 0.009, 12, 24), new three.MeshStandardMaterial({ color: '#dfe7f2', metalness: 0.9, roughness: 0.25 }));
      ring.position.set(0.18, y, -0.036);
      phone.add(ring);
    }
    phone.position.set(lx, ly + 0.05, lz);
    // The screen side looks at the athlete.
    phone.lookAt(aim.x, ly + 0.05, aim.z);
    model.scene.add(phone);

    // The view of the camera: a soft pyramid from the lens around the whole body.
    const across = new three.Vector3(aim.x - lx, 0, aim.z - lz).normalize().cross(new three.Vector3(0, 1, 0));
    const half = kind === 'side' ? 1.12 : 0.5;
    const corners = [
      [-half, 0.01],
      [half, 0.01],
      [half, 0.92],
      [-half, 0.92],
    ].map(([w, h]) => new three.Vector3(aim.x, h, aim.z).addScaledVector(across, w));
    const tip = new three.Vector3(lx, ly, lz);
    const faces = [];
    const edges = [];
    for (let i = 0; i < 4; i++) {
      faces.push(tip, corners[i], corners[(i + 1) % 4]);
      edges.push(tip, corners[i], corners[i], corners[(i + 1) % 4]);
    }
    model.scene.add(
      new three.Mesh(
        new three.BufferGeometry().setFromPoints(faces),
        new three.MeshBasicMaterial({ color: '#4aa8ff', transparent: true, opacity: 0.06, side: three.DoubleSide, depthWrite: false }),
      ),
      new three.LineSegments(new three.BufferGeometry().setFromPoints(edges), new three.LineBasicMaterial({ color: '#6fbcff', transparent: true, opacity: 0.55 })),
    );

    const points = around(motion, pose, s);
    points.push([lx, ly + 0.05, lz, 0.32]);
    for (const c of corners) points.push([c.x, c.y, c.z, 0.01]);
    out[`cam/place-${kind}.webp`] = shoot(model, points, yaw, pitch, 640, 320, 1.04);
    model.dispose();
  }

  let contact = null;
  if (withSheet) {
    const names = Object.keys(out).filter((n) => only.length || !n.startsWith('ex/'));
    const cols = 6;
    const cell = 240;
    const c = document.createElement('canvas');
    c.width = cols * cell;
    c.height = Math.ceil(names.length / cols) * (cell + 18);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0f1319';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.font = '12px sans-serif';
    for (const [i, name] of names.entries()) {
      const img = new Image();
      img.src = out[name];
      await img.decode();
      const x = (i % cols) * cell;
      const y = Math.floor(i / cols) * (cell + 18);
      ctx.fillStyle = '#1a2230';
      ctx.fillRect(x + 3, y + 3, cell - 6, cell - 6);
      const w = cell - 6;
      const h = (w * img.height) / img.width;
      ctx.drawImage(img, x + 3, y + 3 + (w - h) / 2, w, h);
      ctx.fillStyle = '#dfe5ee';
      ctx.fillText(name.replace('.webp', ''), x + 6, y + cell + 11);
    }
    contact = c.toDataURL('image/png');
  }
  return { out, contact };
}

const { out, contact } = await renderInPage(renderAll, [VIEW, OVERRIDES, only, !!sheet]);
const kb = savePictures(join(root, 'public/art'), out);
if (sheet && contact) writeFileSync(sheet, Buffer.from(contact.slice(contact.indexOf(',') + 1), 'base64'));
console.log(`${Object.keys(out).length} pictures, ${kb} KB -> public/art/ex, public/art/cam`);
