/**
 * Real 3D renderer of the exercise figure (three.js). Loaded on demand as its own chunk by
 * Figure.tsx; until it is ready, or when WebGL is missing, the flat canvas drawing keeps running.
 *
 * Everything that decides how the body looks or moves lives in anatomy.ts (pure, checked by
 * scripts/simulate-figure.ts). This file only turns that data into three.js objects.
 */
import {
  ACESFilmicToneMapping,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  RingGeometry,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  WebGLRenderer,
  type Material,
} from 'three';
import type { Muscle } from '../../domain/exercises';
import type { Skeleton, Vec } from './engine';
import type { Motion, Pose, V } from './poses';
import {
  BONE_IDS,
  PART_BONES,
  PITCH_MAX,
  PITCH_MIN,
  boneMatrix,
  boneScale,
  buildBodyMeshes,
  buildMuscleMeshes,
  fitSphere,
  limbTransform,
  makeRig,
  solveRig,
  supportPlanes,
  type BoneId,
  type Frame,
  type MeshData,
  type Rig,
  type Sphere,
} from './anatomy';

export interface GLView {
  yaw: number;
  pitch: number;
  /** Multiplies the camera distance (below 1 comes closer). */
  zoom: number;
}

export interface FigureGLHooks {
  onLost(): void;
  onRestored(): void;
}

export interface FigureGL {
  readonly canvas: HTMLCanvasElement;
  /** CSS size of the canvas in pixels. */
  resize(width: number, height: number): void;
  /** `pulse` is 0..1 and drives the glow of the working muscles. */
  render(pose: Pose, s: Skeleton, timeMs: number, view: GLView, pulse: number): void;
  /** Re-read the theme colours (CSS variables, light or dark). */
  setPalette(): void;
  dispose(): void;
}

/* ---------- theme colours ---------- */

const css = (name: string, fallback: string): string => {
  if (typeof document === 'undefined') return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
};
const isLight = () => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light';

/* ---------- scene ---------- */

const VFOV = 30;
const TAU = Math.PI * 2;

export interface FigureScene {
  scene: Scene;
  fit: Sphere;
  light: DirectionalLight;
  /** Poses the rig and moves the props. No allocation. */
  update(pose: Pose, s: Skeleton, timeMs: number, pulse: number): void;
  setPalette(): void;
  dispose(): void;
}

interface DynamicContext {
  s: Skeleton;
  rig: Rig;
  timeMs: number;
}

function toGeometry(data: MeshData, withColors: boolean): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(data.positions, 3));
  g.setAttribute('normal', new BufferAttribute(data.normals, 3));
  if (withColors) g.setAttribute('color', new BufferAttribute(data.colors, 3));
  g.setIndex(new BufferAttribute(data.indices, 1));
  g.computeBoundingSphere();
  return g;
}

/** Builds the whole scene graph (no renderer, no DOM needed), so it can be checked in plain node. */
export function buildFigureScene(motion: Motion, muscles: readonly Muscle[]): FigureScene {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const track = <T extends BufferGeometry | Material>(x: T): T => {
    if ((x as BufferGeometry).isBufferGeometry) geometries.add(x as BufferGeometry);
    else materials.add(x as Material);
    return x;
  };

  const scene = new Scene();
  const fit = fitSphere(motion);
  const planes = supportPlanes(motion);
  const rig = makeRig();
  const working = new Set<Muscle>(muscles);
  const cardio = working.has('cardio');

  /* Materials. */
  const bodyMat = track(new MeshStandardMaterial({ roughness: 0.62, metalness: 0.02, vertexColors: true }));
  const idleMat = track(new MeshStandardMaterial({ roughness: 0.5, metalness: 0.04, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  const workMat = track(new MeshStandardMaterial({ roughness: 0.42, metalness: 0.05, emissiveIntensity: 0.4, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  const propMat = track(new MeshStandardMaterial({ roughness: 0.55, metalness: 0.35 }));
  const darkMat = track(new MeshStandardMaterial({ roughness: 0.5, metalness: 0.5, color: 0x2a2f38 }));
  const glassMat = track(new MeshStandardMaterial({ roughness: 0.8, metalness: 0, transparent: true, opacity: 0.32, depthWrite: false }));
  const discMat = track(new MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }));
  const ringMat = track(new MeshBasicMaterial({ transparent: true, opacity: 0.7, depthWrite: false }));
  const gridMat = track(new LineBasicMaterial({ transparent: true, opacity: 0.4, depthWrite: false }));
  const shadowMat = track(new ShadowMaterial({ opacity: 0.38, depthWrite: false }));

  /* Lights: soft sky light from above and one key light with a soft shadow on the floor. */
  const hemi = new HemisphereLight(0xffffff, 0x445066, 1.9);
  scene.add(hemi);
  const keyLight = new DirectionalLight(0xffffff, 2.8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.014;
  keyLight.shadow.radius = 3;
  // The key light stays in the world (from the upper front right of the default view), so the shadow does not move when you orbit.
  const reach = Math.max(fit.r, 0.8) * 1.2;
  const lightAz = ((motion.yaw ?? 20) * Math.PI) / 180 + 0.45;
  const lightEl = 0.95;
  const lightDist = reach * 4;
  keyLight.position.set(
    fit.c[0] + Math.sin(lightAz) * Math.cos(lightEl) * lightDist,
    fit.c[1] + Math.sin(lightEl) * lightDist,
    fit.c[2] + Math.cos(lightAz) * Math.cos(lightEl) * lightDist,
  );
  const sc = keyLight.shadow.camera;
  sc.left = -reach;
  sc.right = reach;
  sc.top = reach;
  sc.bottom = -reach;
  sc.near = reach * 2;
  sc.far = reach * 6;
  sc.updateProjectionMatrix();
  keyLight.target.position.set(fit.c[0], fit.c[1], fit.c[2]);
  scene.add(keyLight.target);
  scene.add(keyLight);

  /* Floor: shadow only, with a faint plate, ring and polar grid. */
  const floorR = Math.max(fit.r, 0.9) * 1.1;
  const floor = new Group();
  floor.position.set(fit.c[0], 0, fit.c[2]);
  const disc = new Mesh(track(new CircleGeometry(floorR, 72)), discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.renderOrder = -4;
  const shadowFloor = new Mesh(track(new CircleGeometry(floorR, 72)), shadowMat);
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.y = 0.002;
  shadowFloor.receiveShadow = true;
  shadowFloor.renderOrder = -1;
  const ring = new Mesh(track(new RingGeometry(floorR - 0.012, floorR, 96)), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.001;
  ring.renderOrder = -3;
  const gridPos: number[] = [];
  for (let k = 1; k <= 3; k++) {
    const r = (floorR * k) / 4;
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU;
      const b = ((i + 1) / 72) * TAU;
      gridPos.push(Math.cos(a) * r, 0, Math.sin(a) * r, Math.cos(b) * r, 0, Math.sin(b) * r);
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    gridPos.push(Math.cos(a) * floorR * 0.25, 0, Math.sin(a) * floorR * 0.25, Math.cos(a) * floorR * 0.75, 0, Math.sin(a) * floorR * 0.75);
  }
  const gridGeo = track(new BufferGeometry());
  gridGeo.setAttribute('position', new Float32BufferAttribute(gridPos, 3));
  const grid = new LineSegments(gridGeo, gridMat);
  grid.position.y = 0.001;
  grid.renderOrder = -2;
  floor.add(disc, grid, ring, shadowFloor);
  scene.add(floor);
  for (const m of [disc, shadowFloor, ring, grid]) m.frustumCulled = false;

  /* Bones: one object per bone, posed every frame; the meshes hang on them with a fixed offset. */
  const rigGroup = new Group();
  scene.add(rigGroup);
  const bones = {} as Record<BoneId, Object3D>;
  for (const id of BONE_IDS) {
    const o = new Object3D();
    o.matrixAutoUpdate = false;
    rigGroup.add(o);
    bones[id] = o;
  }
  const hang = (id: BoneId, geo: BufferGeometry, mat: Material, cast: boolean): Mesh => {
    const mesh = new Mesh(geo, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    bones[id].add(mesh);
    return mesh;
  };

  const parts = buildBodyMeshes();
  const g = {
    lower: track(toGeometry(parts.lower, true)),
    upper: track(toGeometry(parts.upper, true)),
    neck: track(toGeometry(parts.neck, true)),
    head: track(toGeometry(parts.head, true)),
    upperArm: track(toGeometry(parts.upperArm, true)),
    foreArm: track(toGeometry(parts.foreArm, true)),
    handR: track(toGeometry(parts.handR, true)),
    handL: track(toGeometry(parts.handL, true)),
    thigh: track(toGeometry(parts.thigh, true)),
    shin: track(toGeometry(parts.shin, true)),
    foot: track(toGeometry(parts.foot, true)),
  };
  hang('lower', g.lower, bodyMat, true);
  hang('upper', g.upper, bodyMat, true);
  hang('neck', g.neck, bodyMat, true);
  hang('head', g.head, bodyMat, true);
  for (const s of ['R', 'L'] as const) {
    hang(`upperArm${s}`, g.upperArm, bodyMat, true);
    hang(`foreArm${s}`, g.foreArm, bodyMat, true);
    hang(`hand${s}`, s === 'R' ? g.handR : g.handL, bodyMat, true);
    hang(`thigh${s}`, g.thigh, bodyMat, true);
    hang(`shin${s}`, g.shin, bodyMat, true);
    hang(`foot${s}`, g.foot, bodyMat, true);
  }

  /* Muscles: slightly bigger shapes on the bones. Working ones glow in the accent colour. */
  for (const m of buildMuscleMeshes()) {
    const geo = track(toGeometry(m.data, false));
    const mat = working.has(m.muscle) ? workMat : idleMat;
    for (const id of PART_BONES[m.bone]) hang(id, geo, mat, false);
  }

  /* Props. */
  const propsGroup = new Group();
  scene.add(propsGroup);
  const dynamics: ((ctx: DynamicContext) => void)[] = [];
  const unitCyl = track(new CylinderGeometry(1, 1, 1, 12, 1));
  unitCyl.translate(0, 0.5, 0);
  const matrixScratch: number[] = new Array(16).fill(0);

  const rod = (a: V, b: V, radius: number, mat: Material = propMat, parent: Object3D = propsGroup): Mesh => {
    const mesh = new Mesh(unitCyl, mat);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    limbTransform(a, b, radius, matrixScratch);
    mesh.matrix.fromArray(matrixScratch);
    mesh.matrixWorldNeedsUpdate = true;
    parent.add(mesh);
    return mesh;
  };
  const place = (mesh: Mesh, a: V, b: V, radius: number) => {
    limbTransform(a, b, radius, mesh.matrix.elements);
    mesh.matrixWorldNeedsUpdate = true;
  };
  const block = (w: number, h: number, d: number, x: number, y: number, z: number, mat: Material = propMat, parent: Object3D = propsGroup): Mesh => {
    const mesh = new Mesh(track(new BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = mat !== glassMat;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  };
  const ball = (r: number, x: number, y: number, z: number, mat: Material = propMat, parent: Object3D = propsGroup): Mesh => {
    const mesh = new Mesh(track(new SphereGeometry(r, 18, 12)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  };
  /** A grip across the palm (along the local x of a hand bone). */
  const grip = (hand: BoneId, length: number, y = 0.055) => {
    const mesh = new Mesh(unitCyl, darkMat);
    mesh.scale.set(0.013, length, 0.013);
    mesh.rotation.z = Math.PI / 2;
    mesh.position.set(length / 2, y, -0.015);
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    bones[hand].add(mesh);
  };

  for (const prop of motion.props ?? []) {
    switch (prop.type) {
      case 'box':
        block(prop.w, prop.h, prop.d ?? 0.5, prop.x, prop.h / 2, 0);
        break;
      case 'wall': {
        const behind = (motion.frames[0]?.p[0] ?? 0) < prop.x ? 0.03 : -0.03;
        block(0.05, 2.1, 1.5, prop.x + behind, 1.05, 0, glassMat);
        rod([prop.x, 0, -0.75], [prop.x, 2.1, -0.75], 0.012);
        rod([prop.x, 0, 0.75], [prop.x, 2.1, 0.75], 0.012);
        break;
      }
      case 'bar':
        rod([prop.x, prop.y, -0.75], [prop.x, prop.y, 0.75], 0.017);
        for (const z of [-0.75, 0.75]) {
          rod([prop.x, 0, z], [prop.x, prop.y, z], 0.02);
          rod([prop.x, 0.01, z], [prop.x, 0.03, z], 0.1);
        }
        break;
      case 'rails':
        for (const z of [-0.3, 0.3]) {
          rod([prop.x - 0.25, prop.y, z], [prop.x + 0.25, prop.y, z], 0.02);
          rod([prop.x, 0, z], [prop.x, prop.y, z], 0.0125);
          rod([prop.x, 0.01, z], [prop.x, 0.03, z], 0.09);
        }
        break;
      case 'weights':
        for (const hand of ['handR', 'handL'] as const) {
          grip(hand, 0.13);
          for (const x of [-0.085, 0.085]) {
            const head = new Mesh(unitCyl, darkMat);
            head.scale.set(0.05, 0.04, 0.05);
            head.rotation.z = Math.PI / 2;
            head.position.set(x + 0.02, 0.055, -0.015);
            head.updateMatrix();
            head.matrixAutoUpdate = false;
            head.castShadow = true;
            head.frustumCulled = false;
            bones[hand].add(head);
          }
        }
        break;
      case 'wheel': {
        const wheel = new Group();
        const tire = new Mesh(track(new CylinderGeometry(0.11, 0.11, 0.07, 28).rotateX(Math.PI / 2)), darkMat);
        const hub = new Mesh(track(new CylinderGeometry(0.035, 0.035, 0.09, 16).rotateX(Math.PI / 2)), propMat);
        const axle = new Mesh(track(new CylinderGeometry(0.011, 0.011, 0.34, 10).rotateX(Math.PI / 2)), propMat);
        const mark = new Mesh(track(new BoxGeometry(0.02, 0.09, 0.074)), propMat);
        mark.position.set(0, 0.07, 0);
        for (const m of [tire, hub, axle, mark]) {
          m.castShadow = true;
          m.frustumCulled = false;
          wheel.add(m);
        }
        wheel.position.set(0, 0.11, 0);
        propsGroup.add(wheel);
        dynamics.push((c) => {
          const x = (c.s.handR[0] + c.s.handL[0]) / 2;
          wheel.position.x = x;
          wheel.rotation.z = -x / 0.11;
        });
        break;
      }
      case 'band': {
        const strapR = rod(prop.anchor, prop.anchor, 0.008, propMat);
        const strapL = rod(prop.anchor, prop.anchor, 0.008, propMat);
        ball(0.04, prop.anchor[0], prop.anchor[1], prop.anchor[2]);
        grip('handR', 0.1);
        grip('handL', 0.1);
        const grabR: Vec = [0, 0, 0];
        const grabL: Vec = [0, 0, 0];
        dynamics.push((c) => {
          handPoint(c.rig.bones.handR, grabR);
          place(strapR, grabR, prop.anchor, 0.008);
          handPoint(c.rig.bones.handL, grabL);
          place(strapL, grabL, prop.anchor, 0.008);
        });
        break;
      }
      case 'rope': {
        const segments: Mesh[] = [];
        for (let i = 0; i < 16; i++) {
          const m = rod([0, 0, 0], [0, 0.1, 0], 0.011, darkMat);
          segments.push(m);
        }
        grip('handR', 0.12);
        grip('handL', 0.12);
        const pts: Vec[] = Array.from({ length: segments.length + 1 }, () => [0, 0, 0] as Vec);
        dynamics.push((c) => {
          const swing = (c.timeMs / 640) * TAU;
          const cx = c.s.pelvis[0] + Math.sin(swing) * 0.9;
          const cy = c.s.pelvis[1] - Math.cos(swing) * 1.25;
          const n = segments.length;
          for (let i = 0; i <= n; i++) {
            const t = i / n;
            const u = 1 - t;
            const p = pts[i]!;
            p[0] = u * u * c.s.handR[0] + 2 * u * t * cx + t * t * c.s.handL[0];
            p[1] = u * u * c.s.handR[1] + 2 * u * t * cy + t * t * c.s.handL[1];
            p[2] = u * u * c.s.handR[2] + t * t * c.s.handL[2];
          }
          for (let i = 0; i < n; i++) place(segments[i]!, pts[i]!, pts[i + 1]!, 0.011);
        });
        break;
      }
      case 'bike': {
        for (const x of [-0.45, 0.68]) {
          const tyre = new Mesh(track(new TorusGeometry(0.31, 0.017, 8, 40)), darkMat);
          tyre.position.set(x, 0.32, 0);
          tyre.castShadow = true;
          tyre.frustumCulled = false;
          propsGroup.add(tyre);
          rod([x, 0.32, -0.04], [x, 0.32, 0.04], 0.03);
        }
        rod([-0.45, 0.32, 0], [0.2, 0.38, 0], 0.017);
        rod([0.2, 0.38, 0], [-0.16, 0.82, 0], 0.017);
        rod([-0.45, 0.32, 0], [-0.16, 0.82, 0], 0.017);
        rod([0.2, 0.38, 0], [0.54, 0.98, 0], 0.017);
        rod([0.54, 0.98, 0], [0.68, 0.32, 0], 0.017);
        rod([-0.16, 0.82, 0], [-0.16, 0.86, 0], 0.014);
        block(0.22, 0.045, 0.13, -0.16, 0.87, 0);
        rod([0.54, 0.98, -0.24], [0.54, 0.98, 0.24], 0.014);
        const crankR = rod([0.2, 0.38, 0.1], [0.2, 0.2, 0.1], 0.013, darkMat);
        const crankL = rod([0.2, 0.38, -0.1], [0.2, 0.2, -0.1], 0.013, darkMat);
        const hubR: Vec = [0.2, 0.38, 0.1];
        const hubL: Vec = [0.2, 0.38, -0.1];
        const pedal: Vec = [0, 0, 0];
        dynamics.push((c) => {
          const r = c.rig.bones.footR;
          set3(pedal, r.o[0], r.o[1] - 0.03, 0.1);
          place(crankR, hubR, pedal, 0.013);
          const l = c.rig.bones.footL;
          set3(pedal, l.o[0], l.o[1] - 0.03, -0.1);
          place(crankL, hubL, pedal, 0.013);
        });
        break;
      }
      case 'rower': {
        block(1.25, 0.05, 0.1, -0.075, 0.24, 0);
        block(0.06, 0.05, 0.3, -0.62, 0.07, 0);
        block(0.06, 0.05, 0.3, 0.5, 0.07, 0);
        rod([-0.62, 0.07, 0], [-0.62, 0.24, 0], 0.02);
        block(0.04, 0.4, 0.34, 0.52, 0.22, 0);
        const seat = block(0.3, 0.04, 0.26, 0, 0.29, 0);
        const chain = rod([0.78, 0.5, 0], [0.78, 0.5, 0], 0.006, darkMat);
        ball(0.025, 0.78, 0.5, 0);
        grip('handR', 0.12);
        grip('handL', 0.12);
        const end: Vec = [0, 0, 0];
        const handle: Vec = [0.78, 0.5, 0];
        dynamics.push((c) => {
          seat.position.x = c.s.pelvis[0];
          handPoint(c.rig.bones.handR, end);
          place(chain, end, handle, 0.006);
        });
        break;
      }
      case 'kettlebell': {
        const bell = new Group();
        const body = new Mesh(track(new SphereGeometry(0.1, 24, 16)), darkMat);
        const handle = new Mesh(track(new TorusGeometry(0.05, 0.013, 8, 20)), darkMat);
        handle.rotation.y = Math.PI / 2;
        handle.position.y = 0.11;
        for (const m of [body, handle]) {
          m.castShadow = true;
          m.frustumCulled = false;
          bell.add(m);
        }
        propsGroup.add(bell);
        dynamics.push((c) => {
          bell.position.set((c.s.handR[0] + c.s.handL[0]) / 2, (c.s.handR[1] + c.s.handL[1]) / 2 - 0.16, (c.s.handR[2] + c.s.handL[2]) / 2);
        });
        break;
      }
    }
  }

  /* Colours from the theme. */
  const colors = {
    body: new Color(),
    idle: new Color(),
    work: new Color(),
    steel: new Color(),
  };
  const setPalette = () => {
    const light = isLight();
    colors.body.set(light ? '#8794a8' : '#b9c4d3');
    colors.steel.set(css('--steel', light ? '#1e6fb8' : '#74b4ec'));
    colors.idle.copy(colors.body).lerp(colors.steel, light ? 0.16 : 0.2).multiplyScalar(light ? 0.95 : 0.9);
    colors.work.set(css('--accent', '#ff6b3d'));
    bodyMat.color.copy(colors.body);
    idleMat.color.copy(colors.idle);
    workMat.color.copy(colors.work);
    workMat.emissive.copy(colors.work);
    propMat.color.set(css('--steel-dim', '#3b5f80'));
    glassMat.color.set(css('--steel-dim', '#3b5f80'));
    discMat.color.set(css('--line', '#2d3745'));
    ringMat.color.set(css('--line-strong', '#3d4a5c'));
    gridMat.color.set(css('--line-strong', '#3d4a5c'));
    shadowMat.opacity = light ? 0.3 : 0.5;
    hemi.color.set(light ? '#ffffff' : '#dfe9ff');
    hemi.groundColor.set(light ? '#9aa6b8' : '#3b4658');
    keyLight.color.set(light ? '#fff6ec' : '#ffeedd');
  };
  setPalette();

  const ctx: DynamicContext = { s: null as unknown as Skeleton, rig, timeMs: 0 };

  return {
    scene,
    fit,
    light: keyLight,
    setPalette,
    update(pose, s, timeMs, pulse) {
      solveRig(pose, s, planes, rig);
      for (const id of BONE_IDS) {
        const f = rig.bones[id];
        const bone = bones[id];
        boneMatrix(f, boneScale(id, f), bone.matrix.elements);
        bone.matrixWorldNeedsUpdate = true;
      }
      ctx.s = s;
      ctx.timeMs = timeMs;
      for (const fn of dynamics) fn(ctx);
      workMat.emissiveIntensity = 0.22 + 0.55 * pulse;
      if (cardio) {
        bodyMat.emissive.copy(colors.work).multiplyScalar(0.07 + 0.1 * pulse);
      }
    },
    dispose() {
      for (const gm of geometries) gm.dispose();
      for (const m of materials) m.dispose();
      geometries.clear();
      materials.clear();
    },
  };
}

function set3(o: Vec, x: number, y: number, z: number): void {
  o[0] = x;
  o[1] = y;
  o[2] = z;
}

/** The middle of the palm, where a grip sits: out = hand origin + fingers * 0.055 + palm direction * 0.015. */
function handPoint(f: Frame, out: Vec): void {
  out[0] = f.o[0] + f.y[0] * 0.055 - f.z[0] * 0.015;
  out[1] = f.o[1] + f.y[1] * 0.055 - f.z[1] * 0.015;
  out[2] = f.o[2] + f.y[2] * 0.055 - f.z[2] * 0.015;
}

/* ---------- renderer ---------- */

let probed: boolean | undefined;

/** True when a WebGL 2 context can be created without a software fallback. */
export function supported(): boolean {
  if (probed !== undefined) return probed;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    probed = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    probed = false;
  }
  return probed;
}

export async function createFigureGL(motion: Motion, muscles: readonly Muscle[], hooks: FigureGLHooks): Promise<FigureGL> {
  const canvas = document.createElement('canvas');
  canvas.className = 'figure';
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, failIfMajorPerformanceCaveat: true });
  let disposed = false;
  let lost = false;
  const model = buildFigureScene(motion, muscles);
  try {
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  } catch (error) {
    model.dispose();
    renderer.dispose();
    throw error;
  }

  const camera = new PerspectiveCamera(VFOV, 1.5, 0.1, 40);
  const fit = model.fit;
  const halfV = (VFOV * Math.PI) / 360;
  let aspect = 1.5;
  let width = 0;
  let height = 0;

  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    if (!disposed) hooks.onLost();
  };
  const onRestored = () => {
    lost = false;
    if (!disposed) hooks.onRestored();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  // Compile the shaders in the background first (when the browser can), so the first frame does not hitch.
  try {
    camera.position.set(fit.c[0] + 3, fit.c[1] + 1, fit.c[2] + 3);
    camera.lookAt(fit.c[0], fit.c[1], fit.c[2]);
    await renderer.compileAsync(model.scene, camera);
  } catch {
    // Compiling happens on the first render anyway.
  }

  return {
    canvas,
    resize(w, h) {
      if (disposed) return;
      width = Math.max(1, Math.round(w));
      height = Math.max(1, Math.round(h));
      aspect = width / height;
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(width, height, false);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
    setPalette() {
      model.setPalette();
    },
    render(pose, s, timeMs, view, pulse) {
      if (disposed || lost || width === 0) return;
      model.update(pose, s, timeMs, pulse);
      // The camera orbits the middle of the bounding sphere of the whole motion.
      const halfH = Math.atan(Math.tan(halfV) * aspect);
      const dist = ((fit.r * 1.06) / Math.sin(Math.min(halfV, halfH))) * view.zoom;
      const pitch = Math.min(PITCH_MAX, Math.max(PITCH_MIN, view.pitch));
      const cp = Math.cos(pitch);
      camera.position.set(fit.c[0] + Math.sin(view.yaw) * cp * dist, fit.c[1] + Math.sin(pitch) * dist, fit.c[2] + Math.cos(view.yaw) * cp * dist);
      camera.near = Math.max(0.05, dist - fit.r * 1.6);
      camera.far = dist + fit.r * 3;
      camera.updateProjectionMatrix();
      camera.lookAt(fit.c[0], fit.c[1], fit.c[2]);
      renderer.render(model.scene, camera);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      model.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
