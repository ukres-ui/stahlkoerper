// Renders the small 3D things of the app with three.js, in the glossy look of the painted icons:
//   node scripts/render-art.mjs [--sheet sheet.png]
// public/art/logo/   the app mark in two layers (flame, barbell), so both can still be animated
// public/icons/      the app icons made from the same picture
// public/art/smith/  pieces and stage props of the Schmiede, the bot and the arcade pad
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { renderInPage, root, savePictures } from './headless.mjs';

const sheetAt = process.argv.indexOf('--sheet');
const sheet = sheetAt >= 0 ? resolve(process.argv[sheetAt + 1]) : null;

/** Runs inside the page. */
async function renderAll(base, withSheet) {
  const load = (path) => import(base + path);
  const THREE = await load('@id/three');
  const { RoomEnvironment } = await load('@id/three/examples/jsm/environments/RoomEnvironment.js');
  const { RoundedBoxGeometry } = await load('@id/three/examples/jsm/geometries/RoundedBoxGeometry.js');
  const { mergeVertices } = await load('@id/three/examples/jsm/utils/BufferGeometryUtils.js');

  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(0x000000, 0);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  /** Draws `object` through a straight (orthographic) camera that shows exactly the region [x0, x1, y0, y1]. */
  const shoot = (object, [x0, x1, y0, y1], width, height, yaw = 0, pitch = 0) => {
    const scene = new THREE.Scene();
    scene.environment = environment;
    scene.environmentIntensity = 0.75;
    const w = x1 - x0;
    const h = y1 - y0;
    const reach = Math.max(w, h) * 4;
    const centre = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 0);
    const camera = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.1, reach * 4);
    const a = (yaw * Math.PI) / 180;
    const b = (pitch * Math.PI) / 180;
    camera.position.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(reach).add(centre);
    camera.lookAt(centre);
    // Warm key from the upper left, orange rim from behind, cool fill: the light of the painted icons.
    for (const [color, power, x, y, z] of [
      ['#fff1e0', 2.2, -0.7, 1, 0.9],
      ['#ff8a3d', 2.4, 1, 0.1, -0.5],
      ['#9cc4ff', 0.7, -1, -0.2, 0.4],
    ]) {
      const light = new THREE.DirectionalLight(color, power);
      light.position.set(centre.x + x * reach, centre.y + y * reach, z * reach);
      light.target.position.copy(centre);
      scene.add(light, light.target);
    }
    scene.add(object);
    renderer.setSize(width * 3, height * 3, false);
    renderer.render(scene, camera);
    const out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    const ctx = out.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, 0, 0, width, height);
    return out;
  };
  const webp = (c) => c.toDataURL('image/webp', 0.9);

  const mat = (color, metalness = 0.2, roughness = 0.35, more = {}) =>
    new THREE.MeshPhysicalMaterial({ color, metalness, roughness, clearcoat: 0.6, clearcoatRoughness: 0.2, ...more });
  const steel = mat('#cdd7e8', 0.9, 0.28);
  const iron = mat('#5b6678', 0.85, 0.38);
  const darkIron = mat('#343c4a', 0.8, 0.42);

  const add = (group, geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  const box = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 4, r ?? Math.min(w, h, d) * 0.2);
  /** A flat shape pressed out with round edges; the outline keeps its size. */
  const puff = (shape, depth, bevel) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel * 1.3, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 10, curveSegments: 40 });
    g.translate(0, 0, -depth / 2);
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    const smooth = mergeVertices(g, 1e-3);
    smooth.computeVertexNormals();
    return smooth;
  };

  /* ---------- flame ---------- */

  // The outline of the app's flame in the 512 grid of the logo (y down), as bezier segments.
  const OUTLINE = [
    [264, 58],
    [274, 120, 354, 156, 354, 254],
    [354, 316, 310, 362, 256, 362],
    [202, 362, 158, 316, 158, 258],
    [158, 218, 178, 188, 198, 170],
    [200, 202, 212, 222, 234, 232],
    [220, 170, 240, 102, 264, 58],
  ];
  const CORE = [
    [258, 232],
    [264, 260, 298, 276, 298, 318],
    [298, 344, 279, 362, 256, 362],
    [233, 362, 214, 344, 214, 320],
    [214, 300, 226, 286, 238, 278],
    [238, 292, 244, 300, 252, 304],
    [246, 278, 252, 252, 258, 232],
  ];
  /** A flat outline blown up like a cushion: smooth everywhere, and the sharp tips stay clean. */
  const cushion = (shape, radius, height) => {
    const line = shape.getPoints(48);
    const xs = line.map((p) => p.x);
    const ys = line.map((p) => p.y);
    const x0 = Math.min(...xs);
    const y0 = Math.min(...ys);
    const cell = (Math.max(...ys) - y0) / 260;
    const cols = Math.ceil((Math.max(...xs) - x0) / cell) + 1;
    const rows = Math.ceil((Math.max(...ys) - y0) / cell) + 1;
    const position = new Float32Array((cols + 1) * (rows + 1) * 3);
    const kept = new Uint8Array((cols + 1) * (rows + 1));
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const x = x0 + i * cell;
        const y = y0 + j * cell;
        let inside = false;
        let best = Infinity;
        let nx = x;
        let ny = y;
        for (let k = 0, m = line.length - 1; k < line.length; m = k++) {
          const a = line[k];
          const b = line[m];
          if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
          const d = Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
          if (d < best) {
            best = d;
            nx = a.x + t * dx;
            ny = a.y + t * dy;
          }
        }
        const at = j * (cols + 1) + i;
        const u = 1 - Math.min(best, radius) / radius;
        // Points just outside move onto the outline, so the edge is not stair-stepped.
        kept[at] = inside || best < cell * 1.5 ? 1 : 0;
        position.set([inside ? x : nx, inside ? y : ny, inside ? height * Math.sqrt(1 - u * u) : 0], at * 3);
      }
    }
    const index = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = j * (cols + 1) + i;
        const b = a + 1;
        const c = a + cols + 1;
        const d = c + 1;
        if (kept[a] && kept[b] && kept[d]) index.push(a, b, d);
        if (kept[a] && kept[d] && kept[c]) index.push(a, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  };
  const shapeOf = (list, X, Y) => {
    const shape = new THREE.Shape();
    shape.moveTo(X(list[0][0]), Y(list[0][1]));
    for (const [a, b, c, d, e, f] of list.slice(1)) shape.bezierCurveTo(X(a), Y(b), X(c), Y(d), X(e), Y(f));
    return shape;
  };
  const glowing = (geometry, bottom, top, glow) => {
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    const position = geometry.getAttribute('position');
    const colors = new Float32Array(position.count * 3);
    const low = new THREE.Color(bottom);
    const high = new THREE.Color(top);
    const c = new THREE.Color();
    for (let i = 0; i < position.count; i++) {
      c.copy(low).lerp(high, Math.pow((position.getY(i) - min.y) / (max.y - min.y), 1.1));
      colors.set([c.r, c.g, c.b], i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const material = new THREE.MeshPhysicalMaterial({ vertexColors: true, color: '#8c8c8c', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 });
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * ${glow.toFixed(2)};`);
    };
    material.customProgramCacheKey = () => `flame-${glow}`;
    return new THREE.Mesh(geometry, material);
  };
  const FLAMES = {
    default: ['#ff3d0a', '#ffab26', '#ffb52e', '#fff0a8'],
    'flame-blue': ['#1450f0', '#4cc6ff', '#7fdcff', '#f0fdff'],
    'flame-green': ['#079450', '#52ee86', '#9cf98a', '#f6ffe6'],
    'flame-violet': ['#5f20e0', '#b474ff', '#d3b0ff', '#faf2ff'],
    'flame-white': ['#a9bbe6', '#ffffff', '#e4ecff', '#ffffff'],
  };
  /** The flame in logo coordinates: 100 units of the 512 grid are 1, the middle (256, 250) is 0. */
  const flame = (id) => {
    const [a, b, c, d] = FLAMES[id];
    const X = (x) => (x - 256) / 100;
    const Y = (y) => -(y - 250) / 100;
    const group = new THREE.Group();
    group.add(glowing(cushion(shapeOf(OUTLINE, X, Y), 0.55, 0.42), a, b, 0.62));
    const core = glowing(cushion(shapeOf(CORE, X, Y), 0.3, 0.24), c, d, 0.8);
    core.position.z = 0.42;
    group.add(core);
    return group;
  };

  /* ---------- logo and app icons ---------- */

  const disc = (radius, width) => {
    const r = Math.min(radius, width) * 0.32;
    const half = width / 2;
    const profile = [new THREE.Vector2(0, -half)];
    for (let i = 0; i <= 6; i++) profile.push(new THREE.Vector2(radius - r + Math.sin((i / 6) * (Math.PI / 2)) * r, -half + r - Math.cos((i / 6) * (Math.PI / 2)) * r));
    for (let i = 0; i <= 6; i++) profile.push(new THREE.Vector2(radius - r + Math.cos((i / 6) * (Math.PI / 2)) * r, half - r + Math.sin((i / 6) * (Math.PI / 2)) * r));
    profile.push(new THREE.Vector2(0, half));
    return new THREE.LatheGeometry(profile, 56).rotateZ(Math.PI / 2);
  };
  const barbell = () => {
    const group = new THREE.Group();
    const y = -(391 - 250) / 100;
    add(group, new THREE.CylinderGeometry(0.15, 0.15, 3.5, 32).rotateZ(Math.PI / 2), steel, 0, y);
    const plate = mat('#8794aa', 0.92, 0.3);
    for (const side of [-1, 1]) {
      add(group, disc(0.57, 0.4), plate, side * 1.23, y);
      add(group, disc(0.39, 0.28), plate, side * 1.65, y);
      add(group, new THREE.TorusGeometry(0.34, 0.035, 12, 48).rotateY(Math.PI / 2), mat('#ff6b2c', 0.5, 0.3, { emissive: '#ff5c00', emissiveIntensity: 0.35 }), side * 1.0, y);
      add(group, disc(0.17, 0.12), steel, side * 1.84, y);
    }
    return group;
  };
  const LOGO = [(60 - 256) / 100, (452 - 256) / 100, -(460 - 250) / 100, -(40 - 250) / 100];
  const logoLayer = (object, width) => shoot(object, LOGO, width, Math.round((width * 420) / 392), -9, 9);

  const out = {};
  out['art/logo/flame.webp'] = webp(logoLayer(flame('default'), 392));
  out['art/logo/bar.webp'] = webp(logoLayer(barbell(), 392));
  const bigFlame = logoLayer(flame('default'), 1176);
  const bigBar = logoLayer(barbell(), 1176);
  const icon = (size, { round = true, safe = 1 } = {}) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.scale(size / 512, size / 512);
    const bg = g.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#222a37');
    bg.addColorStop(1, '#0c0f15');
    g.beginPath();
    g.roundRect(0, 0, 512, 512, round ? 112 : 0);
    g.fillStyle = bg;
    g.fill();
    g.clip();
    const glow = g.createRadialGradient(256, 240, 10, 256, 240, 250);
    glow.addColorStop(0, 'rgba(255,107,61,0.42)');
    glow.addColorStop(1, 'rgba(255,107,61,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 512, 512);
    g.translate(256, 256);
    g.scale(safe * 1.05, safe * 1.05);
    g.translate(-256, -256);
    g.shadowColor = 'rgba(0,0,0,0.5)';
    g.shadowBlur = (14 * size) / 512;
    g.shadowOffsetY = (10 * size) / 512;
    g.drawImage(bigFlame, 60, 40, 392, 420);
    g.drawImage(bigBar, 60, 40, 392, 420);
    return c.toDataURL('image/png');
  };
  out['icons/icon-192.png'] = icon(192);
  out['icons/icon-512.png'] = icon(512);
  out['icons/icon-maskable-512.png'] = icon(512, { round: false, safe: 0.8 });
  out['icons/apple-touch-icon.png'] = icon(180, { round: false });

  /* ---------- Schmiede: flames ---------- */

  const FLAME_REGION = [-1.2, 1.2, -1.28, 2.1];
  for (const id of Object.keys(FLAMES)) out[`art/smith/${id === 'default' ? 'flame-default' : id}.webp`] = webp(shoot(flame(id), FLAME_REGION, 142, 200, -10, 6));

  /* ---------- Schmiede: workpieces in the app colours ---------- */

  const ACCENTS = {
    default: '#ff6b3d',
    'accent-steel': '#4d9fe6',
    'accent-mint': '#2fcf93',
    'accent-violet': '#9a74ff',
    'accent-rose': '#ff5e9a',
    'accent-gold': '#f0b52e',
  };
  const ingot = (color) => {
    const g = box(3, 1, 1.5, 0.12).clone();
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) + 0.5;
      p.setX(i, p.getX(i) * (1 - 0.24 * t));
      p.setZ(i, p.getZ(i) * (1 - 0.36 * t));
    }
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    const smooth = mergeVertices(g, 1e-3);
    smooth.computeVertexNormals();
    const group = new THREE.Group();
    add(group, smooth, mat(color, 0.72, 0.26, { emissive: color, emissiveIntensity: 0.12, clearcoat: 1, flatShading: true }));
    return group;
  };
  for (const [id, color] of Object.entries(ACCENTS)) {
    const object = ingot(color);
    object.rotation.y = -0.38;
    out[`art/smith/ingot-${id === 'default' ? 'default' : id.slice(7)}.webp`] = webp(shoot(object, [-1.75, 1.75, -0.95, 0.85], 224, 115, 0, 24));
  }

  /* ---------- Schmiede: anvil, hammer, sign (in the coordinates of the stage drawing, y up) ---------- */

  const anvil = () => {
    const group = new THREE.Group();
    const shape = new THREE.Shape();
    const P = (x, y) => [x, -y];
    shape.moveTo(...P(176, 121));
    shape.lineTo(...P(288, 121));
    shape.lineTo(...P(288, 134));
    shape.lineTo(...P(262, 134));
    shape.bezierCurveTo(...P(250, 136), ...P(246, 145), ...P(246, 155));
    shape.lineTo(...P(246, 159));
    shape.lineTo(...P(262, 159));
    shape.lineTo(...P(264, 172));
    shape.lineTo(...P(192, 172));
    shape.lineTo(...P(194, 159));
    shape.lineTo(...P(210, 159));
    shape.lineTo(...P(210, 155));
    shape.bezierCurveTo(...P(210, 144), ...P(198, 136), ...P(176, 134));
    shape.closePath();
    const body = mat('#566275', 0.88, 0.34);
    add(group, puff(shape, 26, 3), body);
    // The round horn and the bright striking face.
    const horn = new THREE.CylinderGeometry(7.4, 0.8, 34, 32).rotateZ(-Math.PI / 2);
    add(group, horn, body, 160, -128.6);
    add(group, box(108, 3.6, 29, 1.5), mat('#aab8cc', 0.95, 0.22), 233, -121.2);
    // The block of wood it stands on, with an iron band.
    add(group, new THREE.CylinderGeometry(33, 36, 32, 40), mat('#5a3a26', 0, 0.8, { clearcoat: 0.1 }), 228, -188);
    add(group, new THREE.CylinderGeometry(30, 30, 1.4, 40), mat('#7a5233', 0, 0.85, { clearcoat: 0 }), 228, -171.6);
    for (const r of [16, 24]) add(group, new THREE.TorusGeometry(r, 0.6, 8, 48).rotateX(Math.PI / 2), mat('#4a2f1e', 0, 0.9), 228, -170.8);
    add(group, new THREE.TorusGeometry(34.6, 2, 10, 56).rotateX(Math.PI / 2), darkIron, 228, -184);
    return group;
  };
  out['art/smith/anvil.webp'] = webp(shoot(anvil(), [140, 300, -208, -104], 640, 416, 0, 10));

  const hammer = () => {
    const group = new THREE.Group();
    const wood = mat('#9a6a45', 0, 0.55);
    // Pivot at the end of the handle, handle going up.
    add(group, new THREE.CylinderGeometry(3.1, 3.8, 64, 24), wood, 0, 32);
    add(group, new THREE.CylinderGeometry(4.2, 4.2, 14, 24), mat('#4a2f1e', 0, 0.75), 0, 8);
    add(group, box(37, 17, 16, 3), mat('#8d9bb0', 0.9, 0.3), 0, 65);
    add(group, box(6, 18.6, 17.4, 2), steel, -16, 65);
    add(group, box(6, 18.6, 17.4, 2), steel, 16, 65);
    add(group, box(9, 4, 9, 1), darkIron, 0, 74.5);
    return group;
  };
  const resting = hammer();
  resting.position.set(300, -196, 0);
  resting.rotation.z = Math.atan2(14, 62);
  out['art/smith/hammer.webp'] = webp(shoot(resting, [256, 312, -204, -108], 224, 384, -12, 6));
  const upright = hammer();
  upright.rotation.y = -0.35;
  out['art/smith/hammer-big.webp'] = webp(shoot(upright, [-40, 40, -2, 78], 320, 320, 0, 10));

  const sign = (w, h, rivet = 3, edge = 3.4) => {
    const group = new THREE.Group();
    add(group, box(w - 2, h - 2, 8, 3), mat('#171d27', 0.7, 0.5));
    const rim = mat('#7d8ba2', 0.9, 0.3);
    for (const y of [h / 2 - edge * 0.65, -h / 2 + edge * 0.65]) add(group, box(w - 1, edge, 10, edge * 0.4), rim, 0, y);
    for (const x of [w / 2 - edge * 0.65, -w / 2 + edge * 0.65]) add(group, box(edge, h - 1, 10, edge * 0.4), rim, x, 0);
    const inset = edge + rivet + 1;
    for (const x of [-1, 1]) for (const y of [-1, 1]) add(group, new THREE.SphereGeometry(rivet, 20, 14), steel, x * (w / 2 - inset), y * (h / 2 - inset), 4);
    return group;
  };
  out['art/smith/sign.webp'] = webp(shoot(sign(154, 36), [-77, 77, -18, 18], 616, 144, 0, 0));
  // The little one on the shelf carries long names: thin rim and tiny rivets leave room for them.
  out['art/smith/plate.webp'] = webp(shoot(sign(58, 24, 1.1, 1.8), [-29, 29, -12, 12], 232, 96, 0, 0));

  /* ---------- Schmiede: confetti ---------- */

  const CONFETTI = {
    default: [['#ff6b3d', '#f4c257', '#74b4ec', '#eef2f7', '#4fcf9a'], 'flake'],
    'confetti-sparks': [['#ff6b3d', '#ffa15c', '#ffd27a', '#fff1c9'], 'dot'],
    'confetti-stars': [['#ffd447', '#fff2a8', '#ffb347', '#ffffff'], 'star'],
    'confetti-hearts': [['#ff6fa5', '#ff9cc2', '#ff4d8d', '#ffd1e3'], 'heart'],
    'confetti-gold': [['#f2c14e', '#ffd981', '#c99a1f', '#fff4cf'], 'flake'],
  };
  const BITS = [
    [-23, 7, -30, 1.15],
    [-13, -11, 20, 1.35],
    [0, 4, -8, 1.8],
    [13, -13, 40, 1.15],
    [23, 5, -15, 1.3],
    [-3, -21, 60, 0.95],
    [10, 17, 25, 1],
    [-15, 18, -50, 0.9],
  ];
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 3 : 6.6;
    star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  const heart = new THREE.Shape();
  heart.moveTo(0, -6);
  heart.bezierCurveTo(-10, 1, -7, 7, -3, 7);
  heart.bezierCurveTo(-1, 7, 0, 5, 0, 4);
  heart.bezierCurveTo(0, 5, 1, 7, 3, 7);
  heart.bezierCurveTo(7, 7, 10, 1, 0, -6);
  for (const [id, [colors, kind]] of Object.entries(CONFETTI)) {
    const group = new THREE.Group();
    BITS.forEach(([x, y, r, s], i) => {
      const color = colors[i % colors.length];
      const geometry = kind === 'dot' ? new THREE.SphereGeometry(3.4, 24, 18) : kind === 'star' ? puff(star, 1.6, 0.9) : kind === 'heart' ? puff(heart, 1.8, 1.4) : box(5, 9.4, 1.8, 0.7);
      const mesh = add(group, geometry, mat(color, 0.35, 0.25, { emissive: color, emissiveIntensity: kind === 'dot' ? 0.55 : 0.2, clearcoat: 1 }), x, -y, (i % 3) * 3);
      mesh.rotation.set(kind === 'flake' ? 0.5 - (i % 3) * 0.45 : 0.2, kind === 'dot' ? 0 : 0.45 - (i % 4) * 0.3, (-r * Math.PI) / 180);
      mesh.scale.setScalar(s);
    });
    out[`art/smith/${id === 'default' ? 'confetti-default' : id}.webp`] = webp(shoot(group, [-33, 33, -25, 28], 224, 180, 0, 0));
  }

  /* ---------- arcade pad (sound) and bot ---------- */

  const pad = new THREE.Group();
  const grip = new THREE.Shape();
  grip.moveTo(-14, 10);
  grip.lineTo(14, 10);
  grip.bezierCurveTo(24, 10, 28, -12, 21, -14);
  grip.bezierCurveTo(16, -15, 13, -6, 8, -5);
  grip.lineTo(-8, -5);
  grip.bezierCurveTo(-13, -6, -16, -15, -21, -14);
  grip.bezierCurveTo(-28, -12, -24, 10, -14, 10);
  add(pad, puff(grip, 5, 3), mat('#8d9bb0', 0.75, 0.32));
  add(pad, box(11, 3.8, 3, 1), darkIron, -12, 2, 5.4);
  add(pad, box(3.8, 11, 3, 1), darkIron, -12, 2, 5.4);
  for (const [x, y, color] of [
    [13, 6, '#ff5c2b'],
    [18, 2, '#3fd9a4'],
    [8, 2, '#4aa8ff'],
    [13, -2, '#ffc233'],
  ]) add(pad, new THREE.SphereGeometry(2.4, 24, 16), mat(color, 0.2, 0.2, { emissive: color, emissiveIntensity: 0.35 }), x, y, 5);
  out['art/smith/arcade.webp'] = webp(shoot(pad, [-28, 28, -24, 22], 192, 158, -14, 14));

  const bot = new THREE.Group();
  add(bot, box(40, 32, 28, 9), mat('#aab7cc', 0.85, 0.3));
  add(bot, box(32, 21, 6, 5), mat('#141b27', 0.6, 0.15), 0, -1, 13);
  const eye = mat('#ff7a33', 0, 0.2, { emissive: '#ff6a10', emissiveIntensity: 1.4 });
  for (const x of [-7.5, 7.5]) add(bot, new THREE.SphereGeometry(4, 24, 16).scale(1, 1, 0.6), eye, x, 1.5, 16);
  add(bot, box(14, 2.4, 2, 1), eye, 0, -7, 16);
  for (const side of [-1, 1]) add(bot, new THREE.CylinderGeometry(7, 7, 6, 32).rotateZ(Math.PI / 2), mat('#ff7a33', 0.55, 0.3), side * 22, -1, 0);
  add(bot, new THREE.CylinderGeometry(1.6, 1.6, 9, 16), iron, 0, 20, 0);
  add(bot, new THREE.SphereGeometry(4.2, 24, 16), eye, 0, 27, 0);
  add(bot, box(18, 5, 16, 2), darkIron, 0, -19, 0);
  out['art/smith/bot.webp'] = webp(shoot(bot, [-29, 29, -25, 33], 192, 192, -18, 10));

  let contact = null;
  if (withSheet) {
    const names = Object.keys(out);
    const cols = 6;
    const cell = 220;
    const c = document.createElement('canvas');
    c.width = cols * cell;
    c.height = Math.ceil(names.length / cols) * (cell + 18);
    const g = c.getContext('2d');
    g.fillStyle = '#1a2230';
    g.fillRect(0, 0, c.width, c.height);
    g.font = '12px sans-serif';
    for (const [i, name] of names.entries()) {
      const img = new Image();
      img.src = out[name];
      await img.decode();
      const x = (i % cols) * cell;
      const y = Math.floor(i / cols) * (cell + 18);
      const k = Math.min((cell - 12) / img.width, (cell - 12) / img.height);
      g.drawImage(img, x + (cell - img.width * k) / 2, y + (cell - img.height * k) / 2, img.width * k, img.height * k);
      g.fillStyle = '#dfe5ee';
      g.fillText(name, x + 6, y + cell + 11);
    }
    contact = c.toDataURL('image/png');
  }
  return { out, contact };
}

const { out, contact } = await renderInPage(renderAll, [!!sheet]);
const kb = savePictures(join(root, 'public'), out);
if (sheet && contact) writeFileSync(sheet, Buffer.from(contact.slice(contact.indexOf(',') + 1), 'base64'));
console.log(`${Object.keys(out).length} pictures, ${kb} KB -> public/art/logo, public/art/smith, public/icons`);
