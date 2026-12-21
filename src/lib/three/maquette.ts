/**
 * §9 The architectural maquette. Same neighbourhood as the SVG (model.ts), extruded:
 * one instanced board mesh, one merged ground, instanced trees, stems and heads, one Points
 * glow: 6 draw calls, three materials. Renders on demand; GSAP only ever writes plain numbers
 * (tilt, beacon states) that the loop reads. The canvas never carries text: labels are HTML,
 * positioned by projecting each beacon head.
 */
import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  SRGBColorSpace,
  NeutralToneMapping,
  PCFSoftShadowMap,
  Fog,
  PMREMGenerator,
  DirectionalLight,
  MeshStandardMaterial,
  MeshBasicMaterial,
  PointsMaterial,
  InstancedMesh,
  Mesh,
  BoxGeometry,
  IcosahedronGeometry,
  PlaneGeometry,
  ShapeGeometry,
  Shape,
  BufferGeometry,
  BufferAttribute,
  Points,
  CanvasTexture,
  AdditiveBlending,
  Object3D,
  Vector3,
  Matrix4,
  MathUtils,
  Box3,
  Sphere,
  Color,
  type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildModel, COLS, ROWS, PX, ROAD_ROW, ROAD_COL, type Block } from './model';
import { aoTexture, AO_CLEAR_UV } from './aoTexture';

export interface BeaconState {
  stem: number;
  head: number;
  glow: number;
}

export interface MaquetteOpts {
  /** the box the canvas fills (its size is the render size) */
  host: HTMLElement;
  /** HTML labels, in model label order; positioned by projection */
  labels?: HTMLElement[];
  /** render at this pixel ratio (poster: 1) */
  dpr?: number;
  /** desktop shadow map size */
  shadowSize?: number;
}

export interface Maquette {
  canvas: HTMLCanvasElement;
  renderer: WebGLRenderer;
  beacons: BeaconState[];
  /** 0 (almost straight down) … 1 (50° from vertical) */
  tilt: { v: number };
  /** pointer parallax target, −1…1 */
  pointer: { x: number; y: number };
  requestRender(): void;
  /** advance smoothing and render if anything changed; returns true if a frame was drawn */
  frame(dt: number): boolean;
  resize(): void;
  /** label anchor positions in px of the host box (for the poster JSON) */
  labelPoints(): { x: number; y: number }[];
  stats(): { calls: number; triangles: number };
  dispose(): void;
}

const H = (px: number) => px / PX;
const BOARD = 0xece8df;
const GROUND = 0xe3ded4;
const SIGNAL = 0xff5a1f;
const STEM_H = 1.5;
const DEG = Math.PI / 180;

function groundGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const rect = (x0: number, z0: number, x1: number, z1: number, y: number) => {
    const g = new PlaneGeometry(x1 - x0, z1 - z0);
    g.rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    parts.push(g);
  };
  const R = -0.02;
  // four raised blocks of ground around the recessed crossroads
  rect(0, 0, ROAD_COL, ROAD_ROW, 0);
  rect(ROAD_COL + 1, 0, COLS, ROAD_ROW, 0);
  rect(0, ROAD_ROW + 1, ROAD_COL, ROWS, 0);
  rect(ROAD_COL + 1, ROAD_ROW + 1, COLS, ROWS, 0);
  rect(0, ROAD_ROW, COLS, ROAD_ROW + 1, R);
  rect(ROAD_COL, 0, ROAD_COL + 1, ROAD_ROW, R);
  rect(ROAD_COL, ROAD_ROW + 1, ROAD_COL + 1, ROWS, R);
  // logo plan quarter-disc plots, raised 1/34, facing the centre (§9.1)
  for (const p of [
    { cx: 8.94, cz: 3.06, sx: -1, sz: 1 },
    { cx: 6.06, cz: 5.94, sx: 1, sz: -1 },
  ]) {
    // After rotateX(−90°) shape (x, y) becomes world (x, −z): build the arc in the quadrant
    // whose shape-space signs are (sx, −sz), so the plot faces the crossroads.
    const qx = p.sx;
    const qy = -p.sz;
    const start = Math.atan2(qy, qx) - Math.PI / 4;
    const s = new Shape();
    const r = 0.88;
    s.moveTo(0, 0);
    s.lineTo(r * Math.cos(start), r * Math.sin(start));
    s.absarc(0, 0, r, start, start + Math.PI / 2, false);
    s.lineTo(0, 0);
    const g = new ShapeGeometry(s, 12);
    g.rotateX(-Math.PI / 2);
    g.translate(p.cx, H(1), p.cz);
    parts.push(g);
  }
  const norm = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(norm, false);
  if (!merged) throw new Error('maquette: ground merge failed');
  // AO uv: world x/z mapped onto the 12 × 9 canvas (flipY: v = 1 − z/9)
  const pos = merged.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let k = 0; k < pos.count; k++) {
    uv[k * 2] = pos.getX(k) / COLS;
    uv[k * 2 + 1] = 1 - pos.getZ(k) / ROWS;
  }
  merged.setAttribute('uv', new BufferAttribute(uv, 2));
  return merged;
}

function radialTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(245,243,238,1)'); // --paper; the vertex colour tints it signal
    g.addColorStop(1, 'rgba(245,243,238,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(c);
}

export function createMaquette(opts: MaquetteOpts): Maquette {
  const { host } = opts;
  const model = buildModel();
  const blocks = model.cells.filter((c): c is Block => c.kind !== 'tree');
  const trees = model.cells.filter((c) => c.kind === 'tree');

  const renderer = new WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const isTablet = innerWidth < 1280 && matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(opts.dpr ?? Math.min(devicePixelRatio, isTablet ? 1.5 : 2));
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'maq-canvas';

  const scene = new Scene();
  scene.fog = new Fog(0xf5f3ee, 40, 90);
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environment = env;
  scene.environmentIntensity = 0.6;

  // materials (exactly three, §9.5)
  const ao = aoTexture(blocks);
  const board = new MeshStandardMaterial({ color: BOARD, roughness: 0.9, metalness: 0 });
  board.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vLocalY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocalY = position.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLocalY;')
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\nfloat kBase = smoothstep(-0.5, -0.38, vLocalY);\ndiffuseColor.rgb *= mix(0.90, 1.0, kBase);',
      );
  };
  const ground = new MeshStandardMaterial({
    color: GROUND,
    roughness: 1,
    metalness: 0,
    aoMap: ao,
    aoMapIntensity: 1,
  });
  const signal = new MeshBasicMaterial({ color: SIGNAL, toneMapped: false, fog: false });

  // blocks: one instanced rounded box, origin at the base via the instance matrix
  const boxGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.02);
  const blockMesh = new InstancedMesh(boxGeo, board, blocks.length);
  const o = new Object3D();
  blocks.forEach((b, k) => {
    const h = H(b.h);
    o.position.set(b.a + b.w / 2, h / 2, b.b + b.w / 2);
    o.scale.set(b.w, h, b.w);
    o.updateMatrix();
    blockMesh.setMatrixAt(k, o.matrix);
  });
  blockMesh.castShadow = blockMesh.receiveShadow = true;
  scene.add(blockMesh);

  const groundGeo = groundGeometry();
  const groundMesh = new Mesh(groundGeo, ground);
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  const treeGeo = new IcosahedronGeometry(1, 1);
  {
    const n = treeGeo.getAttribute('position').count;
    const uv = new Float32Array(n * 2);
    for (let k = 0; k < n; k++) {
      uv[k * 2] = AO_CLEAR_UV[0];
      uv[k * 2 + 1] = AO_CLEAR_UV[1];
    }
    treeGeo.setAttribute('uv', new BufferAttribute(uv, 2));
  }
  const treeMesh = new InstancedMesh(treeGeo, ground, Math.max(1, trees.length));
  trees.forEach((t, k) => {
    o.position.set(t.i + 0.5, H(6), t.j + 0.5);
    o.scale.setScalar(H(11));
    o.updateMatrix();
    treeMesh.setMatrixAt(k, o.matrix);
  });
  treeMesh.count = trees.length;
  treeMesh.castShadow = treeMesh.receiveShadow = true;
  scene.add(treeMesh);

  // beacons
  const roofs = model.beacons.map((b) => new Vector3(b.a + b.w / 2, H(b.h), b.b + b.w / 2));
  const beacons: BeaconState[] = roofs.map(() => ({ stem: 1, head: 1, glow: 0.25 }));
  const stemGeo = new BoxGeometry(0.02, 1, 0.02).translate(0, 0.5, 0);
  const headGeo = new BoxGeometry(0.16, 0.16, 0.16);
  const stems = new InstancedMesh(stemGeo, signal, roofs.length);
  const heads = new InstancedMesh(headGeo, signal, roofs.length);
  const glowGeo = new BufferGeometry();
  const glowPos = new Float32Array(roofs.length * 3);
  const glowCol = new Float32Array(roofs.length * 4);
  const sc = new Color(SIGNAL);
  glowGeo.setAttribute('position', new BufferAttribute(glowPos, 3));
  glowGeo.setAttribute('color', new BufferAttribute(glowCol, 4));
  const glowTex = radialTexture();
  const glowMat = new PointsMaterial({
    map: glowTex,
    size: 1.1,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.25,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    vertexColors: true,
  });
  const glow = new Points(glowGeo, glowMat);
  scene.add(stems, heads, glow);
  const headPos = roofs.map(() => new Vector3());
  const applyBeacons = () => {
    roofs.forEach((r, k) => {
      const s = beacons[k] ?? { stem: 0, head: 0, glow: 0 };
      const len = STEM_H * s.stem;
      o.position.copy(r);
      o.scale.set(1, Math.max(1e-4, len), 1);
      o.updateMatrix();
      stems.setMatrixAt(k, o.matrix);
      headPos[k]?.set(r.x, r.y + len + 0.08, r.z);
      o.position.copy(headPos[k] ?? r);
      o.scale.setScalar(Math.max(1e-4, s.head));
      o.updateMatrix();
      heads.setMatrixAt(k, o.matrix);
      glowPos.set([r.x, r.y + len + 0.08, r.z], k * 3);
      glowCol.set([sc.r, sc.g, sc.b, Math.min(1, s.glow / 0.25)], k * 4);
    });
    stems.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
    glowGeo.getAttribute('position').needsUpdate = true;
    glowGeo.getAttribute('color').needsUpdate = true;
  };
  applyBeacons();

  // bounds
  const bbox = new Box3(new Vector3(0, -0.02, 0), new Vector3(COLS, 0, ROWS));
  blocks.forEach((b) => bbox.expandByPoint(new Vector3(b.a + b.w, H(b.h), b.b + b.w)));
  roofs.forEach((r) => bbox.expandByPoint(new Vector3(r.x, r.y + STEM_H + 0.16, r.z)));
  const sphere = bbox.getBoundingSphere(new Sphere());

  // camera (§9.3)
  const camera = new PerspectiveCamera(30, 1, 1, 120);
  const R0 = (sphere.radius / Math.sin((30 * DEG) / 2)) * 0.92;
  const tilt = { v: 0 };
  const pointer = { x: 0, y: 0 };
  const par = { x: 0, y: 0 };
  const T0 = new Vector3(6, 0, 4.5);
  const T1 = new Vector3(7.4, 0, 4.5);
  const target = new Vector3();
  const placeCamera = () => {
    const t = tilt.v;
    target.lerpVectors(T0, T1, t);
    const phi = (MathUtils.lerp(6, 50, t) + par.y * 2) * DEG;
    const theta = (45 + par.x * 2) * DEG;
    const r = R0 * MathUtils.lerp(1, 0.92, t);
    camera.position.set(
      target.x + r * Math.sin(phi) * Math.cos(theta),
      target.y + r * Math.cos(phi),
      target.z + r * Math.sin(phi) * Math.sin(theta),
    );
    camera.up.set(0, 1, 0);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  };

  // key light (§9.4): low on −x, slightly −z, shadows rake toward +x
  const key = new DirectionalLight(0xfff1e0, 2.2);
  const e = 28 * DEG;
  const a = 190 * DEG;
  const dir = new Vector3(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
  const centre = bbox.getCenter(new Vector3());
  key.position.copy(centre).addScaledVector(dir, 30);
  key.target.position.copy(centre);
  key.castShadow = true;
  const desktop = innerWidth >= 1280;
  const ms = opts.shadowSize ?? (desktop ? 2048 : 1024);
  key.shadow.mapSize.set(ms, ms);
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const fitShadow = () => {
    key.updateMatrixWorld();
    key.target.updateMatrixWorld();
    const cam = key.shadow.camera;
    cam.position.copy(key.position);
    cam.lookAt(key.target.position);
    cam.updateMatrixWorld();
    const inv = new Matrix4().copy(cam.matrixWorld).invert();
    const lb = new Box3();
    for (let k = 0; k < 8; k++) {
      const p = new Vector3(
        k & 1 ? bbox.max.x : bbox.min.x,
        k & 2 ? bbox.max.y : bbox.min.y,
        k & 4 ? bbox.max.z : bbox.min.z,
      );
      lb.expandByPoint(p.applyMatrix4(inv));
    }
    const m = 0.6;
    cam.left = lb.min.x - m;
    cam.right = lb.max.x + m;
    cam.bottom = lb.min.y - m;
    cam.top = lb.max.y + m;
    cam.near = Math.max(0.1, -lb.max.z - m);
    cam.far = -lb.min.z + m;
    cam.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
  };
  fitShadow();

  let w = 1;
  let h = 1;
  const resize = () => {
    w = Math.max(1, host.clientWidth);
    h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
    dirty = true;
  };

  const v = new Vector3();
  const labelPoints = () =>
    model.labels.map((l) => {
      v.copy(headPos[l.beacon] ?? centre).project(camera);
      return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h };
    });
  const placeLabels = () => {
    if (!opts.labels?.length) return;
    labelPoints().forEach((p, k) => {
      const el = opts.labels?.[k];
      if (el) el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
    });
  };

  let dirty = true;
  let lastTilt = -1;
  const fine =
    matchMedia('(pointer: fine)').matches &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frame = (dt: number) => {
    if (fine) {
      par.x = MathUtils.damp(par.x, pointer.x, 4, dt);
      par.y = MathUtils.damp(par.y, pointer.y, 4, dt);
    }
    const moving =
      Math.abs(tilt.v - lastTilt) > 1e-4 ||
      Math.abs(par.x - pointer.x) > 1e-4 ||
      Math.abs(par.y - pointer.y) > 1e-4;
    if (!dirty && !moving) return false;
    dirty = false;
    lastTilt = tilt.v;
    applyBeacons();
    placeCamera();
    renderer.render(scene, camera);
    placeLabels();
    return true;
  };

  resize();
  placeCamera();

  return {
    canvas,
    renderer,
    beacons,
    tilt,
    pointer,
    requestRender: () => {
      dirty = true;
    },
    frame,
    resize,
    labelPoints: () => {
      placeCamera();
      applyBeacons();
      return labelPoints();
    },
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    dispose: () => {
      scene.traverse((obj) => {
        const m = obj as Mesh;
        m.geometry?.dispose?.();
      });
      [board, ground, signal, glowMat].forEach((m) => m.dispose());
      [ao, glowTex, env as Texture].forEach((t) => t.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
