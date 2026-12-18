/**
 * Real 3D renderer of the exercise figure (three.js). Loaded on demand as its own chunk by
 * Figure.tsx; until it is ready, or when WebGL is missing, the flat canvas drawing keeps running.
 *
 * The body is a skinned mannequin (public/figure/body.bin, built by scripts/build-body.mjs from the
 * CC0 MakeHuman base mesh). Every frame the 16 bones of the app's own skeleton (anatomy.ts solveRig)
 * are placed on the joints the pose engine solved, so feet and hands stay where the engine puts them.
 */
import {
  ACESFilmicToneMapping,
  Bone,
  BufferAttribute,
  BoxGeometry,
  BufferGeometry,
  DataTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  RGBAFormat,
  RingGeometry,
  Scene,
  ShadowMaterial,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
  type IUniform,
  type Material,
  type Texture,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Muscle } from '../../domain/exercises';
import type { Skeleton as PoseSkeleton, Vec } from './engine';
import type { Motion, Pose, V } from './poses';
import {
  PITCH_MAX,
  PITCH_MIN,
  boneMatrix,
  fitPoints,
  fitSphere,
  limbTransform,
  makeRig,
  solveRig,
  supportPlanes,
  type BoneId,
  type Frame,
  type Rig,
  type Sphere,
} from './anatomy';
import { boneScale, glowField, parseBody, restInverse, type BodyAsset } from './body';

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
  render(pose: Pose, s: PoseSkeleton, timeMs: number, view: GLView, pulse: number): void;
  /** Re-read the theme colours (CSS variables, light or dark). */
  setPalette(): void;
  dispose(): void;
}

/* ---------- the body file ---------- */

let bodyUrl: string | null = null;
let bodyPromise: Promise<BodyAsset> | null = null;

/** Where to fetch body.bin from. The app uses the Vite base path; a plain HTML preview page can override it. */
export function setBodyUrl(url: string | null): void {
  bodyUrl = url;
  bodyPromise = null;
}

/** Fetches and parses the body once; every figure on the page shares it. */
export function loadBody(): Promise<BodyAsset> {
  if (!bodyPromise) {
    const url = bodyUrl ?? `${import.meta.env.BASE_URL}figure/body.bin`;
    bodyPromise = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`body.bin: HTTP ${r.status}`);
        return r.arrayBuffer();
      })
      .then(parseBody)
      .catch((error) => {
        bodyPromise = null;
        throw error;
      });
  }
  return bodyPromise;
}

/* ---------- theme colours ---------- */

/** A colour token as a three.js colour. Without a page (plain node) it is the grey `grey` (0 black, 1 white). */
const token = (name: string, grey: number): Color => {
  const value = typeof document === 'undefined' ? '' : getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value ? new Color(value) : new Color().setScalar(grey);
};
/** The page is white (light theme): read from the background token, so it never goes out of step with the CSS. */
const isLight = () => {
  const bg = token('--bg', 0);
  return bg.r + bg.g + bg.b > 1.5;
};

/* ---------- scene ---------- */

const VFOV = 30;
const TAU = Math.PI * 2;

export interface FigureScene {
  scene: Scene;
  fit: Sphere;
  light: DirectionalLight;
  /** Lights that follow the camera (rim and fill), so the body reads from every side. */
  aimLights(right: Vector3, up: Vector3, forward: Vector3): void;
  /** Poses the rig and moves the props. No allocation. */
  update(pose: Pose, s: PoseSkeleton, timeMs: number, pulse: number): void;
  setPalette(): void;
  setEnvironment(texture: Texture | null): void;
  dispose(): void;
}

interface DynamicContext {
  s: PoseSkeleton;
  rig: Rig;
  timeMs: number;
}

/** Shader uniforms of the body: palette, the gentle pulse of working muscles. */
interface BodyUniforms {
  [name: string]: IUniform;
  uSkin: IUniform<Color>;
  uShorts: IUniform<Color>;
  uTrim: IUniform<Color>;
  uShoes: IUniform<Color>;
  uSole: IUniform<Color>;
  /** The colour of a working muscle (warm orange), flat, no glow. */
  uAccent: IUniform<Color>;
  /** The faint tint of the whole body in an endurance exercise (the blue of endurance). */
  uTint: IUniform<Color>;
  uPulse: IUniform<number>;
  uCardio: IUniform<number>;
  /** Dark edges on the light theme, so the grey body stands out from white. */
  uEdge: IUniform<number>;
}

/**
 * Body material: a normal physical material plus (1) the cavity term that shades valleys and ridges
 * of the muscles, (2) shorts and shoes drawn from signed distances, (3) working muscles painted in a flat warm colour.
 */
function patchBodyMaterial(material: MeshStandardMaterial, u: BodyUniforms): void {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nattribute vec3 aGar;\nvarying float vGlow;\nvarying vec3 vGar;\nvarying float vRestY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;\nvGar = aGar;\nvRestY = position.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vGlow;
varying vec3 vGar;
varying float vRestY;
uniform vec3 uSkin;
uniform vec3 uShorts;
uniform vec3 uTrim;
uniform vec3 uShoes;
uniform vec3 uSole;
uniform vec3 uAccent;
uniform vec3 uTint;
uniform float uPulse;
uniform float uCardio;
uniform float uEdge;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float stShorts = 1.0 - smoothstep(-0.0011, 0.0011, vGar.x);
float stShoes = 1.0 - smoothstep(-0.0011, 0.0011, vGar.y);
float stTrim = smoothstep(-0.0325, -0.0305, vGar.x) - smoothstep(-0.0225, -0.0205, vGar.x);
float stSole = 1.0 - smoothstep(0.016, 0.021, vRestY);
vec3 stBase = mix(uSkin, mix(uShorts, uTrim, clamp(stTrim, 0.0, 1.0)), stShorts);
stBase = mix(stBase, mix(uShoes, uSole, stSole), stShoes);
// Valleys darker, ridges lighter (0.5 is flat): this is what makes the muscles read.
float stCav = 0.62 + 0.76 * clamp(vGar.z, 0.0, 1.0);
vec3 stBody = stBase * stCav;
float stCloth = max(stShorts, stShoes);
// An endurance exercise tints the whole body a little in the colour of endurance.
stBody = mix(stBody, uTint * stCav, uCardio * 0.2 * (1.0 - stCloth));
// A working muscle is painted flat in its warm colour (still shaded by the cavity term, with a very gentle breath), no glow.
float stWork = smoothstep(0.1, 0.5, vGlow) * (1.0 - 0.6 * stShorts) * (1.0 - stShoes);
vec3 stWorkColor = uAccent * (0.74 + 0.26 * stCav) * (0.96 + 0.07 * uPulse);
diffuseColor.rgb = mix(stBody, stWorkColor, clamp(stWork * 0.94, 0.0, 1.0));`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float stRim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);`,
      )
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb *= 1.0 - uEdge * stRim;');
  };
  material.customProgramCacheKey = () => 'stahl-body-v4';
}

/** Soft round patch for the floor: opaque in the middle, nothing at the edge (white with a fading alpha). */
function radialTexture(): DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.min(1, Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2));
      // 1 in the middle, 0.55 at 55 percent of the radius, 0 at the edge.
      const alpha = r < 0.55 ? 1 - 0.45 * (r / 0.55) : 0.55 * (1 - (r - 0.55) / 0.45);
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(255 * alpha);
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat);
  tex.colorSpace = SRGBColorSpace;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Builds the whole scene graph (no renderer needed), so it can be checked in plain node. */
export function buildFigureScene(motion: Motion, muscles: readonly Muscle[], body: BodyAsset): FigureScene {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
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
  const uniforms: BodyUniforms = {
    uSkin: { value: new Color() },
    uShorts: { value: new Color() },
    uTrim: { value: new Color() },
    uShoes: { value: new Color() },
    uSole: { value: new Color() },
    uAccent: { value: new Color() },
    uTint: { value: new Color() },
    uPulse: { value: 0 },
    uCardio: { value: cardio ? 1 : 0 },
    uEdge: { value: 0 },
  };
  const bodyMat = track(new MeshStandardMaterial({ roughness: 0.6, metalness: 0.0 }));
  patchBodyMaterial(bodyMat, uniforms);
  const propMat = track(new MeshStandardMaterial({ roughness: 0.55, metalness: 0.35 }));
  const darkMat = track(new MeshStandardMaterial({ roughness: 0.5, metalness: 0.5 }));
  const glassMat = track(new MeshStandardMaterial({ roughness: 0.8, metalness: 0, transparent: true, opacity: 0.32, depthWrite: false }));
  const patch = radialTexture();
  textures.add(patch);
  const discMat = track(new MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false, map: patch }));
  const ringMats = [0.34, 0.2, 0.1].map(() => track(new MeshBasicMaterial({ transparent: true, depthWrite: false })));
  const shadowMat = track(new ShadowMaterial({ opacity: 0.38, depthWrite: false }));

  /* Lights: soft sky light, one key light with the shadow (fixed in the world), rim and fill that follow the camera. */
  const hemi = new HemisphereLight(undefined, undefined, 1.0);
  scene.add(hemi);
  const keyLight = new DirectionalLight(undefined, 2.6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.012;
  keyLight.shadow.radius = 3;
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
  const rimLight = new DirectionalLight(undefined, 1.5);
  const fillLight = new DirectionalLight(undefined, 0.55);
  for (const l of [rimLight, fillLight]) {
    l.target.position.set(fit.c[0], fit.c[1], fit.c[2]);
    scene.add(l.target, l);
  }

  /* Floor: shadow only, with a soft round patch and a few fading rings. The patch stays inside the picture. */
  const floorR = Math.max(fit.r, 0.9) * 0.95;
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
  floor.add(disc, shadowFloor);
  [0.34, 0.6, 0.86].forEach((f, i) => {
    const ring = new Mesh(track(new RingGeometry(floorR * f - 0.006, floorR * f, 96)), ringMats[i]!);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.001;
    ring.renderOrder = -3;
    ring.frustumCulled = false;
    floor.add(ring);
  });
  scene.add(floor);
  for (const m of [disc, shadowFloor]) m.frustumCulled = false;

  /* Body: one skinned mesh, 16 bones posed every frame. */
  const rigGroup = new Group();
  scene.add(rigGroup);
  const bones = {} as Record<BoneId, Object3D>;
  const boneList: Bone[] = [];
  const inverses: Matrix4[] = [];
  const scratch: number[] = new Array(16).fill(0);
  for (const b of body.bones) {
    const bone = new Bone();
    bone.matrixAutoUpdate = false;
    rigGroup.add(bone);
    bones[b.id] = bone;
    boneList.push(bone);
    restInverse(b, scratch);
    inverses.push(new Matrix4().set(...(scratch as [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number])));
  }
  const geo = track(new BufferGeometry());
  geo.setAttribute('position', new BufferAttribute(body.position, 3));
  geo.setAttribute('skinIndex', new BufferAttribute(body.skinIndex, 4));
  geo.setAttribute('skinWeight', new BufferAttribute(body.skinWeight, 4, true));
  const gar = new Float32Array(body.vertices * 3);
  for (let v = 0; v < body.vertices; v++) {
    gar[v * 3] = body.cloth[v * 2]!;
    gar[v * 3 + 1] = body.cloth[v * 2 + 1]!;
    gar[v * 3 + 2] = body.cavity[v]! / 255;
  }
  geo.setAttribute('aGar', new BufferAttribute(gar, 3));
  geo.setAttribute('aGlow', new BufferAttribute(glowField(body, muscles), 1));
  geo.setIndex(new BufferAttribute(body.index, 1));
  geo.computeVertexNormals();
  const mesh = new SkinnedMesh(geo, bodyMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.bind(new Skeleton(boneList, inverses), new Matrix4());
  scene.add(mesh);
  const boneInfo = body.bones;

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
  const grip = (hand: BoneId, length: number, y = PALM_AT) => {
    const mesh = new Mesh(unitCyl, darkMat);
    mesh.scale.set(0.013, length, 0.013);
    mesh.rotation.z = Math.PI / 2;
    mesh.position.set(length / 2, y, -PALM_DEPTH);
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
      case 'dumbbell': {
        const bell = new Group();
        const [ax, ay, az] = prop.axis;
        const along = (d: number): Vec => [ax * d, ay * d, az * d];
        rod(along(-0.1), along(0.1), 0.016, darkMat, bell);
        rod(along(-0.125), along(-0.07), 0.065, darkMat, bell);
        rod(along(0.07), along(0.125), 0.065, darkMat, bell);
        propsGroup.add(bell);
        const right: Vec = [0, 0, 0];
        const left: Vec = [0, 0, 0];
        const at = prop.at ?? [0, 0, 0];
        dynamics.push((c) => {
          handPoint(c.rig.bones.handR, right);
          handPoint(c.rig.bones.handL, left);
          bell.position.set((right[0] + left[0]) / 2 + at[0], (right[1] + left[1]) / 2 + at[1], (right[2] + left[2]) / 2 + at[2]);
        });
        break;
      }
      case 'weights':
        for (const hand of prop.one ? (['handR'] as const) : (['handR', 'handL'] as const)) {
          grip(hand, 0.13);
          for (const x of [-0.085, 0.085]) {
            const head = new Mesh(unitCyl, darkMat);
            head.scale.set(0.05, 0.04, 0.05);
            head.rotation.z = Math.PI / 2;
            head.position.set(x + 0.02, PALM_AT, -PALM_DEPTH);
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
    skin: new Color(),
    shorts: new Color(),
    trim: new Color(),
    shoes: new Color(),
    sole: new Color(),
    work: new Color(),
  };
  /* The body is black and white: everything is a grey step of the heat scale. Only the working muscles are warm: flat orange
     (--warm-3), read from the page every time the theme changes. An endurance exercise tints the whole body faintly in the blue of endurance. */
  const setPalette = () => {
    const light = isLight();
    const heat = [0, 1, 2, 3, 4].map((i) => token(`--heat-${i}`, i / 4));
    const text = token('--text', light ? 0 : 1);
    if (light) {
      colors.skin.copy(heat[1]!).lerp(heat[2]!, 0.55);
      colors.shorts.copy(heat[3]!);
      colors.trim.copy(heat[2]!);
      colors.shoes.copy(heat[4]!);
      colors.sole.copy(heat[0]!);
    } else {
      colors.skin.copy(heat[2]!).lerp(heat[3]!, 0.6);
      colors.shorts.copy(heat[1]!);
      colors.trim.copy(heat[3]!);
      colors.shoes.copy(heat[0]!);
      colors.sole.copy(text).lerp(heat[3]!, 0.25);
    }
    colors.work.copy(token('--warm-3', light ? 0.2 : 0.8));
    uniforms.uTint.value.copy(token('--c-ausdauer', 0.5));
    uniforms.uSkin.value.copy(colors.skin);
    uniforms.uShorts.value.copy(colors.shorts);
    uniforms.uTrim.value.copy(colors.trim);
    uniforms.uShoes.value.copy(colors.shoes);
    uniforms.uSole.value.copy(colors.sole);
    uniforms.uAccent.value.copy(colors.work);
    uniforms.uEdge.value = light ? 0.6 : 0;
    const prop = token('--muted', 0.5);
    propMat.color.copy(prop);
    glassMat.color.copy(prop);
    darkMat.color.copy(light ? text : heat[1]!).lerp(heat[light ? 3 : 0]!, light ? 0.35 : 0);
    discMat.color.copy(token('--line', 0.2));
    discMat.opacity = light ? 0.7 : 0.6;
    ringMats.forEach((m, i) => {
      m.color.copy(token('--line-strong', 0.3));
      m.opacity = [0.7, 0.45, 0.25][i]!;
    });
    shadowMat.opacity = light ? 0.3 : 0.5;
    hemi.color.setScalar(1);
    hemi.groundColor.copy(light ? heat[2]! : heat[1]!);
    hemi.intensity = light ? 0.9 : 0.7;
    keyLight.color.setScalar(1);
    rimLight.color.setScalar(1);
    fillLight.color.setScalar(1);
    rimLight.intensity = light ? 1.0 : 1.6;
  };
  setPalette();

  const ctx: DynamicContext = { s: null as unknown as PoseSkeleton, rig, timeMs: 0 };
  const lightDirScratch = new Vector3();

  return {
    scene,
    fit,
    light: keyLight,
    setPalette,
    setEnvironment(texture) {
      scene.environment = texture;
      scene.environmentIntensity = 0.38;
    },
    aimLights(right, up, forward) {
      // Rim: behind the figure, up and to the right of the camera. Fill: at the camera, low and to the left.
      lightDirScratch.copy(forward).multiplyScalar(0.9).addScaledVector(right, 0.8).addScaledVector(up, 0.6).multiplyScalar(lightDist);
      rimLight.position.set(fit.c[0] + lightDirScratch.x, fit.c[1] + lightDirScratch.y, fit.c[2] + lightDirScratch.z);
      lightDirScratch.copy(forward).multiplyScalar(-0.8).addScaledVector(right, -0.9).addScaledVector(up, -0.1).multiplyScalar(lightDist);
      fillLight.position.set(fit.c[0] + lightDirScratch.x, fit.c[1] + lightDirScratch.y, fit.c[2] + lightDirScratch.z);
    },
    update(pose, s, timeMs, pulse) {
      solveRig(pose, s, planes, rig);
      for (const b of boneInfo) {
        const f = rig.bones[b.id];
        const bone = bones[b.id];
        boneMatrix(f, boneScale(b, f), bone.matrix.elements);
        bone.matrixWorldNeedsUpdate = true;
      }
      ctx.s = s;
      ctx.timeMs = timeMs;
      for (const fn of dynamics) fn(ctx);
      uniforms.uPulse.value = pulse;
    },
    dispose() {
      for (const gm of geometries) gm.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      mesh.skeleton.dispose();
      geometries.clear();
      materials.clear();
      textures.clear();
    },
  };
}

function set3(o: Vec, x: number, y: number, z: number): void {
  o[0] = x;
  o[1] = y;
  o[2] = z;
}

/** The middle of the palm, where a grip sits: out = wrist + fingers * PALM_AT + palm direction * PALM_DEPTH. */
const PALM_AT = 0.085;
const PALM_DEPTH = 0.022;
function handPoint(f: Frame, out: Vec): void {
  out[0] = f.o[0] + f.y[0] * PALM_AT - f.z[0] * PALM_DEPTH;
  out[1] = f.o[1] + f.y[1] * PALM_AT - f.z[1] * PALM_DEPTH;
  out[2] = f.o[2] + f.y[2] * PALM_AT - f.z[2] * PALM_DEPTH;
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

/** Share of the picture height kept free at the top, where the angle pills sit. */
const TOP_INSET = 0.09;

/** Smallest camera distance that keeps every point (with its radius) inside the picture, and where to aim. */
const FIT_RIGHT = new Vector3();
const FIT_UP = new Vector3();
const FIT_FWD = new Vector3();
function fitCamera(points: Float32Array, c: Vec, yaw: number, pitch: number, tanV: number, tanH: number, out: { dist: number; shiftRight: number; shiftUp: number }): void {
  // The camera looks from the direction (yaw, pitch) at c.
  const cp = Math.cos(pitch);
  FIT_FWD.set(-Math.sin(yaw) * cp, -Math.sin(pitch), -Math.cos(yaw) * cp);
  FIT_RIGHT.set(Math.cos(yaw), 0, -Math.sin(yaw));
  FIT_UP.crossVectors(FIT_RIGHT, FIT_FWD).negate();
  let a0 = Infinity;
  let a1 = -Infinity;
  let b0 = Infinity;
  let b1 = -Infinity;
  const n = points.length / 4;
  // First pass: where the figure is on the screen sideways and up, to centre it.
  for (let i = 0; i < n; i++) {
    const dx = points[i * 4]! - c[0];
    const dy = points[i * 4 + 1]! - c[1];
    const dz = points[i * 4 + 2]! - c[2];
    const r = points[i * 4 + 3]!;
    const a = dx * FIT_RIGHT.x + dy * FIT_RIGHT.y + dz * FIT_RIGHT.z;
    const b = dx * FIT_UP.x + dy * FIT_UP.y + dz * FIT_UP.z;
    if (a - r < a0) a0 = a - r;
    if (a + r > a1) a1 = a + r;
    if (b - r < b0) b0 = b - r;
    if (b + r > b1) b1 = b + r;
  }
  const sa = (a0 + a1) / 2;
  const sb = (b0 + b1) / 2;
  let dist = 0;
  for (let i = 0; i < n; i++) {
    const dx = points[i * 4]! - c[0];
    const dy = points[i * 4 + 1]! - c[1];
    const dz = points[i * 4 + 2]! - c[2];
    const r = points[i * 4 + 3]!;
    const a = dx * FIT_RIGHT.x + dy * FIT_RIGHT.y + dz * FIT_RIGHT.z - sa;
    const b = dx * FIT_UP.x + dy * FIT_UP.y + dz * FIT_UP.z - sb;
    const depth = dx * FIT_FWD.x + dy * FIT_FWD.y + dz * FIT_FWD.z;
    dist = Math.max(dist, (Math.abs(a) + r) / tanH - depth, (Math.abs(b) + r) / tanV - depth);
  }
  out.dist = dist;
  out.shiftRight = sa;
  out.shiftUp = sb;
}

export async function createFigureGL(motion: Motion, muscles: readonly Muscle[], hooks: FigureGLHooks): Promise<FigureGL> {
  const body = await loadBody();
  const canvas = document.createElement('canvas');
  canvas.className = 'figure';
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, failIfMajorPerformanceCaveat: true });
  let disposed = false;
  let lost = false;
  const model = buildFigureScene(motion, muscles, body);
  let environment: Texture | null = null;
  try {
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    // A soft studio environment gives the matte body a gentle ambient light and sheen.
    const pmrem = new PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    environment = pmrem.fromScene(room, 0.04).texture;
    model.setEnvironment(environment);
    room.dispose();
    pmrem.dispose();
  } catch (error) {
    model.dispose();
    renderer.dispose();
    throw error;
  }

  const camera = new PerspectiveCamera(VFOV, 1.5, 0.1, 40);
  const fit = model.fit;
  const points = fitPoints(motion);
  const tanV = Math.tan((VFOV * Math.PI) / 360);
  let aspect = 1.5;
  let width = 0;
  let height = 0;
  const framing = { dist: 3, shiftRight: 0, shiftUp: 0 };
  const lookAt = new Vector3();
  const right = new Vector3();
  const up = new Vector3();
  const forward = new Vector3();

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
      // The camera orbits the middle of the figure's whole motion and keeps all of it in the picture.
      const pitch = Math.min(PITCH_MAX, Math.max(PITCH_MIN, view.pitch));
      fitCamera(points, fit.c, view.yaw, pitch, tanV * (1 - TOP_INSET), tanV * aspect, framing);
      const dist = framing.dist * 1.03 * view.zoom;
      const cp = Math.cos(pitch);
      forward.set(-Math.sin(view.yaw) * cp, -Math.sin(pitch), -Math.cos(view.yaw) * cp);
      right.set(Math.cos(view.yaw), 0, -Math.sin(view.yaw));
      up.crossVectors(right, forward).negate();
      lookAt.set(fit.c[0], fit.c[1], fit.c[2]).addScaledVector(right, framing.shiftRight).addScaledVector(up, framing.shiftUp + TOP_INSET * tanV * dist);
      camera.position.copy(lookAt).addScaledVector(forward, -dist);
      camera.near = Math.max(0.05, dist - fit.r * 1.6);
      camera.far = dist + fit.r * 3;
      camera.updateProjectionMatrix();
      camera.lookAt(lookAt);
      model.aimLights(right, up, forward);
      renderer.render(model.scene, camera);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      model.dispose();
      environment?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
