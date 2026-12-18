/**
 * The 3D muscle map: the figure's body in its rest pose, each muscle region coloured by how much it
 * was trained. No skinning needed, the rest mesh is already a standing man.
 */
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  CircleGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NormalBlending,
  PerspectiveCamera,
  PMREMGenerator,
  Raycaster,
  RGBAFormat,
  RingGeometry,
  Scene,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
  type IUniform,
  type Texture,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Muscle } from '../../domain/exercises';
import type { BodyAsset } from '../figure/body';
import { loadBody } from '../figure/FigureGL';
import { MAPPED, type Level } from './load';

export type Levels = Partial<Record<Muscle, Level>>;

const GLOW = [0, 0.04, 0.1, 0.22, 0.36] as const;
const VFOV = 26;
const CENTER_Y = 0.855;
/** Camera distance that keeps the whole body with its arms inside the picture. */
const distanceFor = (aspect: number) => {
  const tan = Math.tan((VFOV * Math.PI) / 360);
  return Math.max(0.94 / tan, 0.62 / (tan * aspect));
};

interface Regions {
  /** Index into MAPPED of the strongest muscle per vertex, or 255. */
  owner: Uint8Array;
  /** 1 on the rim between two regions: drawn as a dark seam so neighbours stay apart. */
  seam: Float32Array;
}

function regionsOf(body: BodyAsset): Regions {
  const owner = new Uint8Array(body.vertices).fill(255);
  const best = new Uint8Array(body.vertices);
  MAPPED.forEach((m, k) => {
    const mask = body.masks[m];
    if (!mask) return;
    for (let i = 0; i < mask.index.length; i++) {
      const v = mask.index[i]!;
      if (mask.value[i]! > 70 && mask.value[i]! > best[v]!) {
        best[v] = mask.value[i]!;
        owner[v] = k;
      }
    }
  });
  const seam = new Float32Array(body.vertices);
  for (let t = 0; t < body.index.length; t += 3) {
    const a = body.index[t]!;
    const b = body.index[t + 1]!;
    const c = body.index[t + 2]!;
    if (owner[a] !== owner[b] || owner[b] !== owner[c]) seam[a] = seam[b] = seam[c] = 1;
  }
  return { owner, seam };
}

interface Uniforms {
  [name: string]: IUniform;
  uSkin: IUniform<Color>;
  uShorts: IUniform<Color>;
  uShoes: IUniform<Color>;
  uSel: IUniform<Color>;
  uWeak: IUniform<Color>;
  uPulse: IUniform<number>;
  uIgnite: IUniform<number>;
  /** 1 while a muscle is chosen: everything else steps back, so the choice shows whatever its heat is. */
  uDim: IUniform<number>;
  /** Light rim on the dark theme. */
  uRim: IUniform<number>;
  /** Dark edges on the light theme, so the grey body stands out from white. */
  uEdge: IUniform<number>;
}

function patch(material: MeshStandardMaterial, u: Uniforms): void {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aGar;\nattribute vec3 aTint;\nattribute vec3 aMix;\nattribute float aSel;\nattribute float aWeak;\nvarying float vWeak;\nvarying vec3 vSpot;\nvarying vec3 vGar;\nvarying vec3 vTint;\nvarying vec3 vMix;\nvarying float vSel;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGar = aGar;\nvTint = aTint;\nvMix = aMix;\nvSel = aSel;\nvWeak = aWeak;\nvSpot = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGar;\nvarying vec3 vTint;\nvarying vec3 vMix;\nvarying float vSel;\nvarying float vWeak;\nvarying vec3 vSpot;\nuniform vec3 uWeak;\nuniform vec3 uSkin;\nuniform vec3 uShorts;\nuniform vec3 uShoes;\nuniform vec3 uSel;\nuniform float uPulse;\nuniform float uIgnite;\nuniform float uDim;\nuniform float uRim;\nuniform float uEdge;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float mShorts = 1.0 - smoothstep(-0.0011, 0.0011, vGar.x);
float mShoes = 1.0 - smoothstep(-0.0011, 0.0011, vGar.y);
float mCav = 0.52 + 0.96 * clamp(vGar.z, 0.0, 1.0);
vec3 mBase = mix(mix(uSkin, uShorts, mShorts), uShoes, mShoes);
float mHeat = vMix.x * (1.0 - 0.28 * mShorts) * (1.0 - mShoes) * uIgnite;
vec3 mColor = mix(mBase, vTint, mHeat) * mCav * (1.0 - 0.56 * vMix.z);
diffuseColor.rgb = mix(mColor, uSel, vSel * 0.62);
// Slanted stripes mark a neglected muscle, readable whatever its heat colour is.
float mBand = fract((vSpot.y + vSpot.x * 0.8) * 30.0);
// The tapped muscle shows its own highlight without them.
float mStripe = vWeak * (1.0 - vSel) * smoothstep(0.46, 0.54, mBand) * (1.0 - smoothstep(0.9, 0.98, mBand));
diffuseColor.rgb = mix(diffuseColor.rgb, uWeak, mStripe * 0.8);
float mBack = uDim * (1.0 - clamp(vSel * 1.6, 0.0, 1.0));
diffuseColor.rgb *= 1.0 - 0.5 * mBack;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float mRim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
totalEmissiveRadiance += vTint * vMix.y * mCav * (1.0 - mShoes) * (1.0 - 0.35 * mShorts) * (0.85 + 0.3 * uPulse) * uIgnite;
totalEmissiveRadiance += uSel * vSel * (0.12 + 0.4 * uPulse) * mCav;
totalEmissiveRadiance += uWeak * mStripe * (0.08 + 0.26 * uPulse) * mCav * uIgnite;
totalEmissiveRadiance *= 1.0 - 0.6 * mBack;
totalEmissiveRadiance += vec3(uRim * mRim);`,
      )
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb *= 1.0 - uEdge * mRim;');
  };
  material.customProgramCacheKey = () => 'stahl-muscle-v3';
}

/** A colour token as a three.js colour (grey `grey` when the token is missing). */
const token = (name: string, grey: number): Color => {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value ? new Color(value) : new Color().setScalar(grey);
};
/** The page is white (light theme): read from the background token, so it never goes out of step with the CSS. */
const isLight = () => {
  const bg = token('--bg', 0);
  return bg.r + bg.g + bg.b > 1.5;
};

/** Soft round glow for the floor: white with an alpha that fades from the middle to the edge. */
function glowDisc(): DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.min(1, Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2));
      const alpha = r < 0.45 ? 0.9 - 0.6 * (r / 0.45) : 0.3 * (1 - (r - 0.45) / 0.55);
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(255 * alpha);
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

interface Stage {
  scene: Scene;
  turn: Group;
  mesh: Mesh;
  uniforms: Uniforms;
  regions: Regions;
  setLevels(levels: Levels): void;
  select(muscle: Muscle | undefined): void;
  setWeak(muscles: readonly Muscle[]): void;
  /** Re-read the theme colours (light or dark) and repaint the heat. */
  setPalette(): void;
  dispose(): void;
}

function buildStage(body: BodyAsset): Stage {
  const n = body.vertices;
  const regions = regionsOf(body);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(body.position, 3));
  const gar = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    gar[v * 3] = body.cloth[v * 2]!;
    gar[v * 3 + 1] = body.cloth[v * 2 + 1]!;
    gar[v * 3 + 2] = body.cavity[v]! / 255;
  }
  geometry.setAttribute('aGar', new BufferAttribute(gar, 3));
  const tint = new BufferAttribute(new Float32Array(n * 3), 3);
  const mix = new BufferAttribute(new Float32Array(n * 3), 3);
  const sel = new BufferAttribute(new Float32Array(n), 1);
  geometry.setAttribute('aTint', tint);
  geometry.setAttribute('aMix', mix);
  geometry.setAttribute('aSel', sel);
  const weak = new BufferAttribute(new Float32Array(n), 1);
  geometry.setAttribute('aWeak', weak);
  geometry.setIndex(new BufferAttribute(body.index, 1));
  geometry.computeVertexNormals();

  const uniforms: Uniforms = {
    uSkin: { value: new Color() },
    uShorts: { value: new Color() },
    uShoes: { value: new Color() },
    uSel: { value: new Color() },
    uWeak: { value: new Color() },
    uPulse: { value: 0.5 },
    uIgnite: { value: 1 },
    uDim: { value: 0 },
    uRim: { value: 0 },
    uEdge: { value: 0 },
  };
  const material = new MeshStandardMaterial({ roughness: 0.55, metalness: 0.05 });
  patch(material, uniforms);
  const mesh = new Mesh(geometry, material);

  const scene = new Scene();
  const turn = new Group();
  turn.add(mesh);
  scene.add(turn);

  const disc = glowDisc();
  const floorMat = new MeshBasicMaterial({ map: disc, transparent: true, depthWrite: false });
  const floor = new Mesh(new CircleGeometry(0.62, 64), floorMat);
  floor.rotation.x = -Math.PI / 2;
  const ringMat = new MeshBasicMaterial({ transparent: true, depthWrite: false });
  const ring = new Mesh(new RingGeometry(0.455, 0.462, 80), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.002;
  scene.add(floor, ring);

  const hemi = new HemisphereLight(undefined, undefined, 1);
  scene.add(hemi);
  /** Key, back and side lamp: strength and position; all white, so only the shape speaks. */
  const lamps: [number, number, number, number][] = [
    [2.1, 1.6, 2.6, 2.6],
    [1.3, -2.4, 1.2, -1.8],
    [1.8, 2.4, 1.8, -1.8],
  ];
  const lights = lamps.map(([power, x, y, z]) => {
    const lamp = new DirectionalLight(undefined, power);
    lamp.position.set(x, y, z);
    scene.add(lamp);
    return lamp;
  });

  /** The five heat steps as colours: cold is the skin itself, then up the heat scale of the tokens. */
  const colors = [0, 1, 2, 3, 4].map(() => new Color());
  const masks = MAPPED.map((m) => body.masks[m]);
  let levelsNow: Levels = {};

  const setPalette = () => {
    const light = isLight();
    const heat = [0, 1, 2, 3, 4].map((i) => token(`--heat-${i}`, i / 4));
    const text = token('--text', light ? 0 : 1);
    if (light) {
      // On white the scale runs towards ink: a light grey body, trained muscles darker and darker, the hottest black.
      uniforms.uSkin.value.copy(heat[1]!).lerp(heat[2]!, 0.6);
      uniforms.uShorts.value.copy(heat[3]!);
      uniforms.uShoes.value.copy(heat[4]!);
    } else {
      uniforms.uSkin.value.copy(heat[1]!).lerp(heat[2]!, 0.55);
      uniforms.uShorts.value.copy(heat[1]!).multiplyScalar(0.55);
      uniforms.uShoes.value.copy(heat[0]!);
    }
    uniforms.uSel.value.copy(text);
    uniforms.uWeak.value.copy(text);
    uniforms.uRim.value = light ? 0 : 0.2;
    uniforms.uEdge.value = light ? 0.6 : 0;
    colors[0]!.copy(uniforms.uSkin.value);
    if (light) {
      colors[1]!.copy(heat[2]!).lerp(heat[3]!, 0.4);
      colors[2]!.copy(heat[2]!).lerp(heat[3]!, 0.85);
      colors[3]!.copy(heat[3]!).lerp(heat[4]!, 0.55);
      colors[4]!.copy(heat[4]!);
    } else {
      colors[1]!.copy(heat[2]!);
      colors[2]!.copy(heat[2]!).lerp(heat[3]!, 0.5);
      colors[3]!.copy(heat[3]!);
      colors[4]!.copy(heat[4]!);
    }
    floorMat.color.copy(text);
    floorMat.opacity = light ? 0.06 : 0.14;
    floorMat.blending = light ? NormalBlending : AdditiveBlending;
    floorMat.needsUpdate = true;
    ringMat.color.copy(token('--line-strong', 0.3));
    ringMat.opacity = 0.9;
    hemi.color.setScalar(1);
    hemi.groundColor.copy(light ? heat[2]! : heat[1]!);
    hemi.intensity = light ? 1 : 0.75;
    lights.forEach((lamp) => lamp.color.setScalar(1));
  };
  setPalette();

  return {
    scene,
    turn,
    mesh,
    uniforms,
    regions,
    setLevels(levels) {
      levelsNow = levels;
      // Neighbouring regions blend by the square of their masks, so borders stay soft.
      const sum = new Float32Array(n);
      const strong = new Float32Array(n);
      const glow = new Float32Array(n);
      const rgb = new Float32Array(n * 3);
      MAPPED.forEach((m, k) => {
        const mask = masks[k];
        if (!mask) return;
        const level = levels[m] ?? 0;
        const c = colors[level]!;
        for (let i = 0; i < mask.index.length; i++) {
          const v = mask.index[i]!;
          const value = mask.value[i]! / 255;
          const w = value * value * value;
          sum[v]! += w;
          rgb[v * 3]! += c.r * w;
          rgb[v * 3 + 1]! += c.g * w;
          rgb[v * 3 + 2]! += c.b * w;
          glow[v]! += GLOW[level] * w;
          const solid = Math.min(1, value * 1.7) * (level ? 0.96 : 0.55);
          if (solid > strong[v]!) strong[v] = solid;
        }
      });
      const t = tint.array as Float32Array;
      const x = mix.array as Float32Array;
      for (let v = 0; v < n; v++) {
        const w = sum[v]! || 1;
        t[v * 3] = rgb[v * 3]! / w;
        t[v * 3 + 1] = rgb[v * 3 + 1]! / w;
        t[v * 3 + 2] = rgb[v * 3 + 2]! / w;
        x[v * 3] = strong[v]!;
        x[v * 3 + 1] = (glow[v]! / w) * strong[v]!;
        x[v * 3 + 2] = regions.seam[v]!;
      }
      tint.needsUpdate = true;
      mix.needsUpdate = true;
    },
    select(muscle) {
      const a = sel.array as Float32Array;
      a.fill(0);
      uniforms.uDim.value = muscle ? 1 : 0;
      const mask = muscle && body.masks[muscle];
      if (mask) for (let i = 0; i < mask.index.length; i++) a[mask.index[i]!] = Math.min(1, (mask.value[i]! / 255) * 1.5);
      sel.needsUpdate = true;
    },
    setWeak(muscles) {
      const a = weak.array as Float32Array;
      a.fill(0);
      for (const muscle of muscles) {
        const mask = body.masks[muscle];
        if (!mask) continue;
        for (let i = 0; i < mask.index.length; i++) {
          const v = mask.index[i]!;
          a[v] = Math.max(a[v]!, Math.min(1, Math.max(0, mask.value[i]! / 255 - 0.3) * 2.5));
        }
      }
      weak.needsUpdate = true;
    },
    setPalette() {
      setPalette();
      this.setLevels(levelsNow);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      floor.geometry.dispose();
      floorMat.dispose();
      ring.geometry.dispose();
      ringMat.dispose();
      disc.dispose();
    },
  };
}

function makeRenderer(keep: boolean): { renderer: WebGLRenderer; environment: Texture } {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: keep });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();
  return { renderer, environment };
}

function aim(camera: PerspectiveCamera, aspect: number): void {
  const dist = distanceFor(aspect);
  camera.aspect = aspect;
  camera.position.set(0, CENTER_Y + dist * 0.07, dist);
  camera.lookAt(0, CENTER_Y, 0);
  camera.updateProjectionMatrix();
}

/** One still picture, front and back side by side, as a data URL. The renderer is gone afterwards. */
export async function snapshotMuscles(levels: Levels, width: number, height: number): Promise<string> {
  const body = await loadBody();
  const { renderer, environment } = makeRenderer(true);
  const stage = buildStage(body);
  try {
    stage.scene.environment = environment;
    stage.scene.environmentIntensity = 0.35;
    stage.setLevels(levels);
    renderer.setPixelRatio(2);
    renderer.setSize(width, height, false);
    const camera = new PerspectiveCamera(VFOV, 1, 0.1, 30);
    aim(camera, width / 2 / height);
    renderer.setScissorTest(true);
    [0.12, Math.PI - 0.12].forEach((yaw, i) => {
      stage.turn.rotation.y = yaw;
      renderer.setViewport((i * width) / 2, 0, width / 2, height);
      renderer.setScissor((i * width) / 2, 0, width / 2, height);
      renderer.render(stage.scene, camera);
    });
    return renderer.domElement.toDataURL('image/png');
  } finally {
    stage.dispose();
    environment.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

export interface MuscleView {
  setLevels(levels: Levels): void;
  select(muscle: Muscle | undefined): void;
  setWeak(muscles: readonly Muscle[]): void;
  /** Turns the figure to this angle (0 faces the viewer). */
  turnTo(yaw: number): void;
  dispose(): void;
}

export interface MuscleViewHooks {
  pick(muscle: Muscle | undefined): void;
  /** A drag (turned) or a tap on the figure. */
  touched(turned: boolean): void;
}

/** The live, draggable figure inside `host`. */
export async function createMuscleView(host: HTMLElement, hooks: MuscleViewHooks): Promise<MuscleView> {
  const body = await loadBody();
  const { renderer, environment } = makeRenderer(false);
  const stage = buildStage(body);
  stage.scene.environment = environment;
  stage.scene.environmentIntensity = 0.35;
  const camera = new PerspectiveCamera(VFOV, 1, 0.1, 30);
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);

  const still = document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The first picture: the figure swings in and the heat rises through it.
  let yaw = still ? 0 : -1.1;
  let target = 0;
  let speed = 0;
  const born = performance.now();
  let frame = 0;
  let dirty = true;

  const size = () => {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    aim(camera, w / h);
    dirty = true;
  };
  const observer = new ResizeObserver(size);
  observer.observe(host);
  size();
  // The theme can change while the page is open: the figure follows.
  const theme = new MutationObserver(() => {
    stage.setPalette();
    dirty = true;
  });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    if (!down) {
      target += speed;
      speed *= 0.92;
    }
    const gap = target - yaw;
    yaw = still ? target : yaw + gap * 0.13;
    if (still && !dirty && Math.abs(gap) < 0.001) return;
    dirty = false;
    stage.turn.rotation.y = yaw;
    stage.uniforms.uIgnite.value = still ? 1 : Math.min(1, Math.max(0, (now - born - 250) / 900));
    stage.uniforms.uPulse.value = still ? 0.5 : 0.5 + 0.5 * Math.sin(now / 420);
    renderer.render(stage.scene, camera);
  };

  let down: { x: number; y: number; lastX: number; moved: boolean } | undefined;
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY, lastX: e.clientX, moved: false };
    speed = 0;
    canvas.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!down) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) {
      down.moved = true;
      hooks.touched(true);
    }
    speed = (e.clientX - down.lastX) * 0.012;
    target += speed;
    down.lastX = e.clientX;
    dirty = true;
  };
  const ray = new Raycaster();
  const pointer = new Vector2();
  const pickAt = (e: PointerEvent): Muscle | undefined => {
    const box = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1);
    stage.turn.updateMatrixWorld();
    ray.setFromCamera(pointer, camera);
    const face = ray.intersectObject(stage.mesh)[0]?.face;
    if (!face) return undefined;
    const k = [face.a, face.b, face.c].map((v) => stage.regions.owner[v]!).find((o) => o !== 255);
    return k === undefined ? undefined : MAPPED[k];
  };
  const onUp = (e: PointerEvent) => {
    if (down && !down.moved) {
      hooks.touched(false);
      hooks.pick(pickAt(e));
      speed = 0;
    }
    down = undefined;
  };
  const onCancel = () => (down = undefined);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  frame = requestAnimationFrame(loop);

  return {
    setLevels(levels) {
      stage.setLevels(levels);
      dirty = true;
    },
    select(muscle) {
      stage.select(muscle);
      dirty = true;
    },
    setWeak(muscles) {
      stage.setWeak(muscles);
      dirty = true;
    },
    turnTo(angle) {
      // The short way round from wherever the figure is now.
      const full = Math.PI * 2;
      target = angle + Math.round((yaw - angle) / full) * full;
      speed = 0;
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      theme.disconnect();
      stage.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
