/**
 * Hero 3D scene: a graphics card PCB with its BGA GPU package.
 *
 * Everything is procedural (no model files): the board surface is drawn on a
 * canvas (solder mask, copper traces, vias, silkscreen) and used as color plus
 * roughness/metalness maps, and the parts that make a board read as a graphics
 * card (PCIe gold fingers, GDDR modules around the GPU, VRM chokes and polymer
 * capacitors, 8-pin power connector, display outputs and bracket) are simple
 * meshes lit by a generated room environment for believable metal reflections.
 *
 * Thermal mode shows the card alone, then a thermal camera window slides over
 * the GPU: inside it the scene is redrawn in false color, with the hot spot on
 * a cracked BGA joint marked with its temperature.
 *
 * Reballing mode zooms into the GPU and animates the repair step by step:
 * removal with a hot-air nozzle, pad cleaning with wick, flux and stencil on the
 * flipped package, new solder spheres, reflow and final mounting.
 */
import {
  ACESFilmicToneMapping,
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  Timer,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface SceneBState {
  /** Thermal camera overlay over the GPU zone. */
  thermal: boolean;
  /** Animated reballing sequence (zoomed into the GPU). */
  reballing: boolean;
  /** Current reballing step, 0..REBALL_STEPS - 1. */
  step: number;
}

export const REBALL_STEPS = 7;
const STEP_SECONDS = 2.4;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** Smoothstep of x between a and b. */
function smooth(a: number, b: number, x: number) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// Board dimensions in world units (long axis = x, depth = z).
const BOARD_W = 7;
const BOARD_D = 4;
const BOARD_T = 0.1;
const BOARD_TOP = -0.26;

// GPU and memory layout.
const GPU_X = -0.75;
const GPU_Z = 0;
const PKG = 2.2;
const MEM_W = 0.62;
const MEM_D = 0.5;
const MEMORY: Array<[number, number]> = [
  [-1.55, -1.5],
  [-0.75, -1.5],
  [0.05, -1.5],
  [-1.55, 1.5],
  [-0.75, 1.5],
  [0.05, 1.5],
  [-2.45, -0.5],
  [-2.45, 0.5],
];
const CHOKES_X = [1.15, 1.6, 2.05, 2.5, 2.95];
const CHOKE_ROWS = [-0.55, 0.45];

const TEX_W = 2048;
const TEX_H = Math.round((TEX_W * BOARD_D) / BOARD_W);

/** Seeded PRNG so the board looks identical on every load. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** World (x, z) on the board top to canvas pixels. */
function px(x: number, z: number): [number, number] {
  return [((x + BOARD_W / 2) / BOARD_W) * TEX_W, ((z + BOARD_D / 2) / BOARD_D) * TEX_H];
}
const pxLen = (len: number) => (len / BOARD_W) * TEX_W;

/**
 * Draws the board surface on two canvases: color, and a roughness (G) /
 * metalness (B) map so exposed copper shines while the solder mask stays satin.
 */
function makeBoardTextures() {
  const color = document.createElement('canvas');
  const mr = document.createElement('canvas');
  color.width = mr.width = TEX_W;
  color.height = mr.height = TEX_H;
  const c = color.getContext('2d')!;
  const m = mr.getContext('2d')!;
  const rand = rng(7);

  // Solder mask base (dark blue-black, satin).
  c.fillStyle = '#0c1620';
  c.fillRect(0, 0, TEX_W, TEX_H);
  m.fillStyle = 'rgb(0,150,20)';
  m.fillRect(0, 0, TEX_W, TEX_H);

  // Copper pours under the mask: slightly lighter, a bit glossier.
  c.fillStyle = '#102030';
  m.fillStyle = 'rgb(0,120,60)';
  for (const [x, z, w, d] of [
    [0.9, -1.2, 2.4, 2.4],
    [-3.3, -1.85, 1.1, 3.7],
  ]) {
    const [cx, cz] = px(x, z);
    c.fillRect(cx, cz, pxLen(w), pxLen(d));
    m.fillRect(cx, cz, pxLen(w), pxLen(d));
  }

  // Trace bundles from the GPU to every memory module, with 45° bends.
  c.lineCap = m.lineCap = 'round';
  c.lineJoin = m.lineJoin = 'round';
  const traceColor = '#1d3a4f';
  const [gx, gz] = px(GPU_X, GPU_Z);
  for (const [mx, mz] of MEMORY) {
    const [tx, tz] = px(mx, mz);
    const vertical = Math.abs(mz) > 1;
    for (let i = -5; i <= 5; i++) {
      const o = i * 5;
      const sx = vertical ? tx + o : gx + Math.sign(tx - gx) * pxLen(1.05);
      const sz = vertical ? gz + Math.sign(tz - gz) * pxLen(1.05) : tz + o;
      const ex = vertical ? tx + o : tx;
      const ez = vertical ? tz : tz + o;
      const midX = vertical ? sx : sx + (ex - sx) * 0.4;
      const midZ = vertical ? sz + (ez - sz) * 0.4 : sz;
      c.strokeStyle = traceColor;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(vertical ? gx + o * 1.6 : sx, vertical ? sz : gz + o * 1.6);
      c.lineTo(midX, midZ);
      c.lineTo(ex, ez);
      c.stroke();
      m.strokeStyle = 'rgb(0,110,70)';
      m.lineWidth = 2;
      m.beginPath();
      m.moveTo(vertical ? gx + o * 1.6 : sx, vertical ? sz : gz + o * 1.6);
      m.lineTo(midX, midZ);
      m.lineTo(ex, ez);
      m.stroke();
    }
  }

  // Random signal traces elsewhere on the board.
  for (let i = 0; i < 140; i++) {
    let x = rand() * TEX_W;
    let z = rand() * TEX_H;
    c.strokeStyle = traceColor;
    c.lineWidth = 1.5 + rand() * 2;
    c.beginPath();
    c.moveTo(x, z);
    for (let s = 0; s < 3; s++) {
      const len = 30 + rand() * 120;
      const dir = Math.floor(rand() * 8) * (Math.PI / 4);
      x += Math.cos(dir) * len;
      z += Math.sin(dir) * len;
      c.lineTo(x, z);
    }
    c.stroke();
  }

  // Vias: small copper rings, exposed and metallic.
  for (let i = 0; i < 700; i++) {
    const x = rand() * TEX_W;
    const z = rand() * TEX_H;
    const r = 2.5 + rand() * 2;
    c.fillStyle = '#b08a4a';
    c.beginPath();
    c.arc(x, z, r, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#05080b';
    c.beginPath();
    c.arc(x, z, r * 0.45, 0, Math.PI * 2);
    c.fill();
    m.fillStyle = 'rgb(0,60,255)';
    m.beginPath();
    m.arc(x, z, r, 0, Math.PI * 2);
    m.fill();
  }

  // Exposed pads around the GPU and memory footprints.
  const pad = (x: number, z: number, w: number, d: number) => {
    const [cx, cz] = px(x - w / 2, z - d / 2);
    c.fillStyle = '#c9a25a';
    c.fillRect(cx, cz, pxLen(w), pxLen(d));
    m.fillStyle = 'rgb(0,50,255)';
    m.fillRect(cx, cz, pxLen(w), pxLen(d));
  };
  for (const [mx, mz] of MEMORY) {
    const side = Math.abs(mz) < 1;
    pad(mx, mz, (side ? MEM_D : MEM_W) + 0.1, (side ? MEM_W : MEM_D) + 0.1);
  }
  // GPU footprint: 13×13 BGA pad grid (center 3×3 depopulated).
  for (let bx = 0; bx < 13; bx++) {
    for (let bz = 0; bz < 13; bz++) {
      if (bx > 4 && bx < 8 && bz > 4 && bz < 8) continue;
      const [x, z] = px(GPU_X + (bx - 6) * 0.16, GPU_Z + (bz - 6) * 0.16);
      c.fillStyle = '#c9a25a';
      c.beginPath();
      c.arc(x, z, pxLen(0.05), 0, Math.PI * 2);
      c.fill();
      m.fillStyle = 'rgb(0,50,255)';
      m.beginPath();
      m.arc(x, z, pxLen(0.05), 0, Math.PI * 2);
      m.fill();
    }
  }

  // Silkscreen: component outlines, reference designators, polarity marks.
  c.strokeStyle = c.fillStyle = '#d8e0e6';
  m.strokeStyle = m.fillStyle = 'rgb(0,230,0)';
  c.lineWidth = m.lineWidth = 2;
  const outline = (x: number, z: number, w: number, d: number) => {
    const [cx, cz] = px(x - w / 2, z - d / 2);
    c.strokeRect(cx, cz, pxLen(w), pxLen(d));
    m.strokeRect(cx, cz, pxLen(w), pxLen(d));
  };
  const label = (text: string, x: number, z: number, size = 18) => {
    const [cx, cz] = px(x, z);
    c.font = `600 ${size}px monospace`;
    m.font = c.font;
    c.fillText(text, cx, cz);
    m.fillText(text, cx, cz);
  };
  MEMORY.forEach(([mx, mz], i) => {
    const side = Math.abs(mz) < 1;
    outline(mx, mz, (side ? MEM_D : MEM_W) + 0.2, (side ? MEM_W : MEM_D) + 0.2);
    label(`U${20 + i}`, mx - MEM_W / 2 - 0.08, mz + (mz < 0 ? MEM_D / 2 + 0.2 : -MEM_D / 2 - 0.12));
  });
  outline(GPU_X, GPU_Z, PKG + 0.3, PKG + 0.3);
  label('U1', GPU_X - PKG / 2 - 0.12, GPU_Z - PKG / 2 - 0.2, 22);
  CHOKE_ROWS.forEach((cz, row) =>
    CHOKES_X.forEach((cx, i) => {
      outline(cx, cz, 0.38, 0.38);
      label(`PL${row * 5 + i + 1}`, cx - 0.16, cz - 0.24, 14);
    }),
  );
  for (let i = 0; i < 90; i++) {
    const x = -3.2 + rand() * 6.4;
    const z = -1.85 + rand() * 3.7;
    const near = (ox: number, oz: number, r: number) => Math.abs(x - ox) < r && Math.abs(z - oz) < r;
    if (near(GPU_X, GPU_Z, 1.35) || MEMORY.some(([mx, mz]) => near(mx, mz, 0.45))) continue;
    label(`${rand() > 0.5 ? 'C' : 'R'}${Math.floor(rand() * 900 + 100)}`, x, z, 12);
  }
  label('PCIE_PWR1', 2.2, -1.25, 16);

  const map = new CanvasTexture(color);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const mrMap = new CanvasTexture(mr);
  mrMap.anisotropy = 8;
  return { map, mrMap };
}

/** Small canvas for chip tops: optional etched text plus the pin-1 dot. */
function makeChipTexture(lines: string[], bg: string, fg: string, w = 256, h = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d')!;
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  c.fillStyle = fg;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const size = Math.round(h / (lines.length + 2.5));
  c.font = `600 ${size}px monospace`;
  lines.forEach((line, i) => c.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.25));
  // Pin-1 dot.
  c.beginPath();
  c.arc(w * 0.1, h * 0.12, h * 0.035, 0, Math.PI * 2);
  c.fill();
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Canvas texture drawn by a callback (sRGB color). */
function drawTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!, w, h);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Fine horizontal grain of brushed / laser-cut steel. */
function brushed(c: CanvasRenderingContext2D, w: number, h: number, base: string, seed: number) {
  const rand = rng(seed);
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < h * 1.5; i++) {
    c.fillStyle = rand() < 0.5 ? `rgba(255,255,255,${rand() * 0.08})` : `rgba(0,0,0,${rand() * 0.1})`;
    c.fillRect(rand() * w * -0.3, rand() * h, w * (0.4 + rand()), 1);
  }
}

/** Box material set where only the top face (+y) gets the texture. */
function topTextured(side: MeshStandardMaterial, top: MeshStandardMaterial): Material[] {
  return [side, side, top, side, side, side];
}

export function mountSceneB(wrapper: HTMLElement, state: SceneBState, opts: { reducedMotion: boolean }) {
  const disposables: Array<{ dispose(): void }> = [];
  const track = <T extends { dispose(): void }>(item: T) => (disposables.push(item), item);

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, wrapper.clientWidth / wrapper.clientHeight, 0.1, 100);

  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setSize(wrapper.clientWidth, wrapper.clientHeight);
  // Render at 2x even on 1x screens: the panel is small and the board has fine detail.
  renderer.setPixelRatio(2);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'Modelo 3D interactivo de una placa de video con su chip BGA');
  wrapper.appendChild(renderer.domElement);

  /** Keeps the whole card in frame on narrow (portrait) panels. */
  function fitCamera() {
    const aspect = wrapper.clientWidth / wrapper.clientHeight;
    const dist = 10.2 * Math.max(1, 1.25 / aspect);
    camera.aspect = aspect;
    camera.position.set(0, dist * 0.6, dist * 0.8);
    camera.lookAt(0, -0.1, 0.1);
    camera.updateProjectionMatrix();
  }
  fitCamera();

  // Environment reflections (studio-like room) + lab accent lights.
  const pmrem = new PMREMGenerator(renderer);
  const envTex = track(pmrem.fromScene(new RoomEnvironment(), 0.04).texture);
  pmrem.dispose();
  scene.environment = envTex;
  scene.environmentIntensity = 0.55;

  scene.add(new AmbientLight(0xffffff, 0.25));
  const key = new DirectionalLight(0xffffff, 1.6);
  key.position.set(-3, 6, 4);
  scene.add(key);
  const amberLight = new PointLight(0xf59e0b, 35, 18);
  amberLight.position.set(3.5, 4.5, 3.5);
  scene.add(amberLight);
  const cyanLight = new PointLight(0x06b6d4, 30, 18);
  cyanLight.position.set(-4.0, 3.0, -2.5);
  scene.add(cyanLight);

  // The pivot rotates and zooms; the assembly offset picks what sits at its center.
  const pivot = new Group();
  scene.add(pivot);
  const assembly = new Group();
  // Center the card's visual mass (board + bracket) around the origin.
  assembly.position.x = 0.15;
  pivot.add(assembly);

  // --- PCB ---------------------------------------------------------------
  const { map, mrMap } = makeBoardTextures();
  track(map);
  track(mrMap);
  const boardTopMat = track(
    new MeshStandardMaterial({ map, roughnessMap: mrMap, metalnessMap: mrMap, roughness: 1, metalness: 1 }),
  );
  const edgeMat = track(new MeshStandardMaterial({ color: 0x2d3326, roughness: 0.8, metalness: 0.1 }));
  const board = new Mesh(track(new BoxGeometry(BOARD_W, BOARD_T, BOARD_D)), topTextured(edgeMat, boardTopMat));
  board.position.y = BOARD_TOP - BOARD_T / 2;
  assembly.add(board);

  // PCIe x16 edge tab with gold fingers (short key segment + notch + long segment).
  const tabStart = -2.2;
  const tabLen = 3.9;
  const tab = new Mesh(track(new BoxGeometry(tabLen, BOARD_T, 0.34)), edgeMat);
  tab.position.set(tabStart + tabLen / 2, board.position.y, BOARD_D / 2 + 0.17);
  assembly.add(tab);
  const goldMat = track(new MeshStandardMaterial({ color: 0xe8b04a, metalness: 1, roughness: 0.22 }));
  const fingerGeo = track(new BoxGeometry(0.05, 0.012, 0.28));
  const fingerX: number[] = [];
  for (let x = tabStart + 0.08; x < tabStart + tabLen - 0.05; x += 0.075) {
    if (x > tabStart + 0.88 && x < tabStart + 1.02) continue; // key notch
    fingerX.push(x);
  }
  const fingers = new InstancedMesh(fingerGeo, goldMat, fingerX.length);
  const dummy = new Object3D();
  fingerX.forEach((x, i) => {
    dummy.position.set(x, BOARD_TOP + 0.006, BOARD_D / 2 + 0.19);
    dummy.updateMatrix();
    fingers.setMatrixAt(i, dummy.matrix);
  });
  assembly.add(fingers);

  // --- Memory modules (GDDR) ---------------------------------------------
  const memSideMat = track(new MeshStandardMaterial({ color: 0x15171a, roughness: 0.55, metalness: 0.2 }));
  const memTopMat = track(
    new MeshStandardMaterial({
      map: track(makeChipTexture([], '#17191c', '#8b939b', 256, 206)),
      roughness: 0.5,
      metalness: 0.2,
    }),
  );
  const memGeo = track(new BoxGeometry(MEM_W, 0.09, MEM_D));
  for (const [mx, mz] of MEMORY) {
    const mem = new Mesh(memGeo, topTextured(memSideMat, memTopMat));
    mem.position.set(mx, BOARD_TOP + 0.045, mz);
    if (Math.abs(mz) < 1) mem.rotation.y = Math.PI / 2;
    assembly.add(mem);
  }

  // --- VRM: chokes, MOSFETs, polymer capacitors ---------------------------
  const chokeSideMat = track(new MeshStandardMaterial({ color: 0x3b3f45, roughness: 0.6, metalness: 0.35 }));
  const chokeGeo = track(new BoxGeometry(0.34, 0.26, 0.34));
  const mosGeo = track(new BoxGeometry(0.26, 0.05, 0.2));
  const mosMat = track(new MeshStandardMaterial({ color: 0x111316, roughness: 0.45, metalness: 0.3 }));
  for (const cz of CHOKE_ROWS) {
    for (const cx of CHOKES_X) {
      const choke = new Mesh(chokeGeo, chokeSideMat);
      choke.position.set(cx, BOARD_TOP + 0.13, cz);
      const mos = new Mesh(mosGeo, mosMat);
      mos.position.set(cx, BOARD_TOP + 0.025, cz + (cz < 0 ? -0.36 : 0.36));
      assembly.add(choke, mos);
    }
  }
  const capGeo = track(new CylinderGeometry(0.11, 0.11, 0.3, 24));
  const capMat = track(new MeshStandardMaterial({ color: 0xb9c0c7, roughness: 0.28, metalness: 0.9 }));
  const capTopGeo = track(new CylinderGeometry(0.112, 0.112, 0.01, 24));
  const capBandMat = track(new MeshStandardMaterial({ color: 0x5b2a86, roughness: 0.5, metalness: 0.2 }));
  const caps: Array<[number, number]> = [
    ...CHOKES_X.map((x): [number, number] => [x, 1.3]),
    [3.25, -0.05],
    [3.25, 0.95],
    [1.0, -1.45],
  ];
  for (const [x, z] of caps) {
    const cap = new Mesh(capGeo, capMat);
    cap.position.set(x, BOARD_TOP + 0.15, z);
    const band = new Mesh(capTopGeo, capBandMat);
    band.position.set(x, BOARD_TOP + 0.3, z);
    assembly.add(cap, band);
  }

  // 8-pin PCIe power connector on the top edge.
  const connMat = track(new MeshStandardMaterial({ color: 0x0e0f11, roughness: 0.65, metalness: 0.05 }));
  const conn = new Mesh(track(new BoxGeometry(0.95, 0.42, 0.42)), connMat);
  conn.position.set(2.7, BOARD_TOP + 0.21, -BOARD_D / 2 + 0.25);
  assembly.add(conn);
  const pinGeo = track(new BoxGeometry(0.16, 0.13, 0.02));
  const pinHoleMat = track(new MeshStandardMaterial({ color: 0x030304, roughness: 0.9 }));
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 2; j++) {
      const hole = new Mesh(pinGeo, pinHoleMat);
      hole.position.set(2.7 - 0.33 + i * 0.22, BOARD_TOP + 0.13 + j * 0.16, -BOARD_D / 2 + 0.035);
      assembly.add(hole);
    }
  }

  // Display outputs and the I/O bracket at the left end.
  const steelMat = track(new MeshStandardMaterial({ color: 0xc3c8cd, roughness: 0.32, metalness: 0.95 }));
  const bracket = new Mesh(track(new BoxGeometry(0.04, 1.45, BOARD_D + 0.5)), steelMat);
  bracket.position.set(-BOARD_W / 2 - 0.08, BOARD_TOP + 0.62, 0);
  assembly.add(bracket);
  const portGeo = track(new BoxGeometry(0.5, 0.2, 0.62));
  const portInnerGeo = track(new BoxGeometry(0.02, 0.11, 0.46));
  const portZ = [-1.35, -0.45, 0.45, 1.35];
  for (const z of portZ) {
    const port = new Mesh(portGeo, steelMat);
    port.position.set(-BOARD_W / 2 + 0.2, BOARD_TOP + 0.1, z);
    const inner = new Mesh(portInnerGeo, pinHoleMat);
    inner.position.set(-BOARD_W / 2 - 0.1, BOARD_TOP + 0.1, z);
    assembly.add(port, inner);
  }

  // Scattered SMD passives (MLCC tan, resistors black) via instancing.
  const rand = rng(21);
  const smdGeo = track(new BoxGeometry(0.1, 0.05, 0.06));
  const mlcc = new InstancedMesh(
    smdGeo,
    track(new MeshStandardMaterial({ color: 0x9c7a4c, roughness: 0.5, metalness: 0.2 })),
    170,
  );
  const resistors = new InstancedMesh(
    smdGeo,
    track(new MeshStandardMaterial({ color: 0x141416, roughness: 0.5, metalness: 0.2 })),
    120,
  );
  const blocked = (x: number, z: number) =>
    (Math.abs(x - GPU_X) < 1.25 && Math.abs(z - GPU_Z) < 1.25) ||
    MEMORY.some(([mx, mz]) => Math.abs(x - mx) < 0.45 && Math.abs(z - mz) < 0.45) ||
    (x > 0.85 && x < 3.4 && z > -0.95 && z < 1.5) ||
    x < -3.1 ||
    (x > 2.1 && z < -1.5);
  // Parts never overlap: coplanar overlapping tops z-fight (visible flicker).
  const taken: Array<[number, number]> = [];
  const MIN_GAP = 0.13;
  for (const inst of [mlcc, resistors]) {
    let placed = 0;
    for (let tries = 0; placed < inst.count && tries < 20000; tries++) {
      // Cluster half of them in a ring around the GPU, like decoupling caps.
      const ring = rand() < 0.5;
      const x = ring ? GPU_X + (rand() * 2 - 1) * 1.45 : -3.2 + rand() * 6.5;
      const z = ring ? GPU_Z + (rand() * 2 - 1) * 1.45 : -1.85 + rand() * 3.7;
      if (blocked(x, z) || taken.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < MIN_GAP)) continue;
      taken.push([x, z]);
      dummy.position.set(x, BOARD_TOP + 0.025, z);
      dummy.rotation.y = rand() < 0.5 ? 0 : Math.PI / 2;
      dummy.updateMatrix();
      inst.setMatrixAt(placed++, dummy.matrix);
    }
    inst.count = placed;
    assembly.add(inst);
  }

  // --- GPU: package + die (solder balls live in the reballing rig) -------
  const gridCount = 13;
  const spacing = 0.16;
  const offset = ((gridCount - 1) * spacing) / 2;

  const chip = new Group();
  const packageMat = track(new MeshStandardMaterial({ color: 0x0f4a3a, metalness: 0.3, roughness: 0.45 }));
  const pkgMesh = new Mesh(track(new BoxGeometry(PKG, 0.1, PKG)), packageMat);
  chip.add(pkgMesh);
  // Package-side capacitors around the die.
  const pkgCapGeo = track(new BoxGeometry(0.07, 0.04, 0.04));
  const pkgCapMat = track(new MeshStandardMaterial({ color: 0xa88654, roughness: 0.4, metalness: 0.4 }));
  for (let i = 0; i < 12; i++) {
    const t = -0.75 + (i / 11) * 1.5;
    for (const [x, z] of [
      [t, -0.88],
      [t, 0.88],
      [-0.82, t],
      [0.82, t],
    ]) {
      const pc = new Mesh(pkgCapGeo, pkgCapMat);
      pc.position.set(x, 0.07, z);
      chip.add(pc);
    }
  }
  const dieMat = track(
    new MeshStandardMaterial({
      // Die backside: mirror-polished silicon with a laser-etched marking.
      map: track(
        drawTexture(512, 512, (c, w, h) => {
          const g = c.createLinearGradient(0, 0, w, h);
          g.addColorStop(0, '#2e3742');
          g.addColorStop(0.45, '#1a2028');
          g.addColorStop(0.55, '#3a4552');
          g.addColorStop(1, '#151a21');
          c.fillStyle = g;
          c.fillRect(0, 0, w, h);
          // Faint polishing marks.
          const rand = rng(23);
          for (let i = 0; i < 160; i++) {
            c.strokeStyle = `rgba(255,255,255,${rand() * 0.04})`;
            c.beginPath();
            const y = rand() * h;
            c.moveTo(0, y);
            c.lineTo(w, y + (rand() - 0.5) * 40);
            c.stroke();
          }
          c.fillStyle = 'rgba(170, 182, 196, 0.6)';
          c.textAlign = 'center';
          c.font = '600 46px monospace';
          c.fillText('GPU-B13-A1', w / 2, h * 0.44);
          c.font = '500 30px monospace';
          c.fillText('2316 · K9X42.00', w / 2, h * 0.56);
          // Small 2D data-matrix code.
          const cell = 6;
          const ox = w / 2 - 6 * cell;
          const oy = h * 0.65;
          for (let y = 0; y < 12; y++)
            for (let x = 0; x < 12; x++)
              if (x === 0 || y === 11 || (y === 0 && x % 2 === 0) || (x === 11 && y % 2 === 1) || rand() < 0.45)
                c.fillRect(ox + x * cell, oy + y * cell, cell, cell);
          // Pin-1 dot.
          c.beginPath();
          c.arc(w * 0.1, h * 0.1, 12, 0, Math.PI * 2);
          c.fill();
        }),
      ),
      metalness: 0.9,
      roughness: 0.12,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.12,
    }),
  );
  const dieSideMat = track(new MeshStandardMaterial({ color: 0x1e293b, metalness: 0.9, roughness: 0.15 }));
  const die = new Mesh(track(new BoxGeometry(1.25, 0.1, 1.25)), topTextured(dieSideMat, dieMat));
  die.position.y = 0.1;
  chip.add(die);
  chip.position.set(GPU_X, 0.02, GPU_Z);
  assembly.add(chip);

  // --- Reballing rig --------------------------------------------------------
  // Parts on the board live in rigBoard; parts on the package underside live in
  // rigChip, so they follow the chip when it lifts and flips.
  const BALL_R = 0.058;
  const PKG_BOTTOM = -0.05; // chip-local y of the package underside
  const SEAT_Y = BOARD_TOP + 2 * BALL_R * 0.85 - PKG_BOTTOM; // chip y when soldered
  const LIFT_Y = 0.75;
  const PARKED_Y = 3.6; // nozzle and stencil out of frame
  const STENCIL_Y = LIFT_Y - PKG_BOTTOM + 0.02;

  const cells: Array<{ x: number; z: number; sweep: number; drop: number }> = [];
  let defect = -1;
  const rigRand = rng(77);
  for (let bx = 0; bx < gridCount; bx++) {
    for (let bz = 0; bz < gridCount; bz++) {
      if (bx > 4 && bx < 8 && bz > 4 && bz < 8) continue;
      if (bx === 9 && bz === 8) defect = cells.length;
      cells.push({ x: bx * spacing - offset, z: bz * spacing - offset, sweep: bx / (gridCount - 1), drop: rigRand() });
    }
  }

  const rigBoard = new Group();
  rigBoard.position.set(GPU_X, 0, GPU_Z);
  assembly.add(rigBoard);
  const rigChip = new Group();
  chip.add(rigChip);

  // Package underside: substrate solder mask, pad openings, fan-out traces,
  // A1 corner mark and silkscreen. Canvas top maps to local z = +PKG/2.
  const toPkg = (v: number, size: number) => ((v + PKG / 2) / PKG) * size;
  const pkgBottomMat = track(
    new MeshStandardMaterial({
      metalness: 0.35,
      roughness: 0.5,
      map: track(
        drawTexture(1024, 1024, (c, w, h) => {
          const rand = rng(31);
          c.fillStyle = '#0d4436';
          c.fillRect(0, 0, w, h);
          for (let i = 0; i < 4000; i++) {
            c.fillStyle = `rgba(255,255,255,${rand() * 0.035})`;
            c.fillRect(rand() * w, rand() * h, 2, 2);
          }
          c.strokeStyle = 'rgba(120, 200, 160, 0.22)';
          c.lineWidth = 2;
          for (const cell of cells) {
            const x = toPkg(cell.x, w);
            const y = toPkg(-cell.z, h);
            const dx = Math.sign(cell.x) || 1;
            c.beginPath();
            c.moveTo(x, y);
            c.lineTo(x + dx * 22, y + (rand() < 0.5 ? -22 : 22));
            c.stroke();
          }
          for (const cell of cells) {
            const x = toPkg(cell.x, w);
            const y = toPkg(-cell.z, h);
            c.fillStyle = '#062a21';
            c.beginPath();
            c.arc(x, y, 27, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = '#c98b4f';
            c.beginPath();
            c.arc(x, y, 21, 0, Math.PI * 2);
            c.fill();
          }
          // A1 corner triangle.
          c.fillStyle = '#e8e2c8';
          c.beginPath();
          c.moveTo(18, 18);
          c.lineTo(70, 18);
          c.lineTo(18, 70);
          c.fill();
          c.font = '600 26px monospace';
          c.textAlign = 'center';
          c.fillText('A1', 92, 46);
          c.fillText('BGA · 13×13 · PITCH 0.80 · Ø0.45 SnPb', w / 2, h - 24);
          c.save();
          c.translate(w - 26, h / 2);
          c.rotate(-Math.PI / 2);
          c.fillText('SUBSTRATE · 160 BALLS', 0, 0);
          c.restore();
        }),
      ),
    }),
  );
  // Package top: substrate around the die, cap pads, fiducials and silkscreen.
  // Canvas top maps to local z = -PKG/2.
  const pkgTopMat = track(
    new MeshStandardMaterial({
      metalness: 0.3,
      roughness: 0.45,
      map: track(
        drawTexture(1024, 1024, (c, w, h) => {
          const rand = rng(41);
          c.fillStyle = '#0f4a3a';
          c.fillRect(0, 0, w, h);
          for (let i = 0; i < 5000; i++) {
            c.fillStyle = `rgba(255,255,255,${rand() * 0.04})`;
            c.fillRect(rand() * w, rand() * h, 2, 2);
          }
          // Copper ring under the mask and the die outline.
          c.strokeStyle = 'rgba(201, 139, 79, 0.35)';
          c.lineWidth = 10;
          c.strokeRect(30, 30, w - 60, h - 60);
          const die = (1.25 / PKG) * w;
          c.strokeStyle = 'rgba(230, 226, 200, 0.5)';
          c.lineWidth = 3;
          c.strokeRect((w - die) / 2 - 12, (h - die) / 2 - 12, die + 24, die + 24);
          // Gold fiducials in three corners.
          c.fillStyle = '#d4a548';
          for (const [x, y] of [[70, h - 70], [w - 70, 70], [w - 70, h - 70]]) {
            c.beginPath();
            c.arc(x, y, 12, 0, Math.PI * 2);
            c.fill();
          }
          // A1 mark and silkscreen.
          c.fillStyle = '#e8e2c8';
          c.beginPath();
          c.moveTo(55, 55);
          c.lineTo(110, 55);
          c.lineTo(55, 110);
          c.fill();
          c.font = '600 28px monospace';
          c.textAlign = 'center';
          c.fillText('GPU SUBSTRATE · FCBGA', w / 2, h - 62);
          c.fillText('REV A1 · MSL 3', w / 2, 86);
        }),
      ),
    }),
  );
  pkgMesh.material = [packageMat, packageMat, pkgTopMat, pkgBottomMat, packageMat, packageMat];

  const rigDummy = new Object3D();
  function setInstance(mesh: InstancedMesh, i: number, x: number, y: number, z: number, sxz: number, sy: number) {
    rigDummy.position.set(x, y, z);
    rigDummy.scale.set(Math.max(sxz, 1e-4), Math.max(sy, 1e-4), Math.max(sxz, 1e-4));
    rigDummy.updateMatrix();
    mesh.setMatrixAt(i, rigDummy.matrix);
  }
  function makeInstanced(geo: BoxGeometry | CylinderGeometry | SphereGeometry, mat: Material, parent: Group) {
    const mesh = new InstancedMesh(geo, mat, cells.length);
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  }

  // Copper pads on the board and on the package underside.
  const padGeo = track(new CylinderGeometry(0.05, 0.05, 0.008, 16));
  const padMat = track(new MeshStandardMaterial({ color: 0xd08a4e, metalness: 1, roughness: 0.22 }));
  const boardPads = makeInstanced(padGeo, padMat, rigBoard);
  const chipPads = makeInstanced(padGeo, padMat, rigChip);
  cells.forEach((c, i) => {
    setInstance(boardPads, i, c.x, BOARD_TOP + 0.004, c.z, 1, 1);
    setInstance(chipPads, i, c.x, PKG_BOTTOM - 0.004, c.z, 1, 1);
  });

  // Old solder (dull, oxidized) and the new spheres (bright, fresh).
  const sphereGeo = track(new SphereGeometry(BALL_R, 14, 12));
  const oldMat = track(
    new MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.75, roughness: 0.5, emissive: 0xff5a00, emissiveIntensity: 0 }),
  );
  const newMat = track(
    new MeshStandardMaterial({ color: 0xeef2f6, metalness: 1, roughness: 0.08, emissive: 0xff6a00, emissiveIntensity: 0 }),
  );
  const defectMat = track(
    new MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.75, roughness: 0.5, emissive: 0xff1e00, emissiveIntensity: 0 }),
  );
  const oldBalls = makeInstanced(sphereGeo, oldMat, rigChip);
  const boardResidue = makeInstanced(sphereGeo, oldMat, rigBoard);
  const newBalls = makeInstanced(sphereGeo, newMat, rigChip);
  const defectBall = new Mesh(sphereGeo, defectMat);
  rigChip.add(defectBall);

  // Flux film over the package pads.
  const fluxMat = track(
    new MeshStandardMaterial({ color: 0xf5b84a, transparent: true, opacity: 0, roughness: 0.05, metalness: 0, depthWrite: false }),
  );
  const flux = new Mesh(track(new BoxGeometry(2.05, 0.006, 2.05)), fluxMat);
  flux.position.y = PKG_BOTTOM - 0.005; // clear of the package face (no z-fighting)
  rigChip.add(flux);

  // Desoldering wick bars that sweep across both footprints.
  const braidTex = track(
    drawTexture(64, 64, (c, w, h) => {
      c.fillStyle = '#7a4520';
      c.fillRect(0, 0, w, h);
      c.lineWidth = 3;
      for (let i = -h; i < w + h; i += 8) {
        c.strokeStyle = '#d89257';
        c.beginPath();
        c.moveTo(i, 0);
        c.lineTo(i + h, h);
        c.stroke();
        c.strokeStyle = '#b9733d';
        c.beginPath();
        c.moveTo(i + h, 0);
        c.lineTo(i, h);
        c.stroke();
      }
    }),
  );
  braidTex.wrapS = braidTex.wrapT = RepeatWrapping;
  braidTex.repeat.set(1, 10);
  const braidMat = track(new MeshStandardMaterial({ map: braidTex, metalness: 0.85, roughness: 0.4 }));
  const braidGeo = track(new BoxGeometry(0.22, 0.04, 2.15));
  const boardBraid = new Mesh(braidGeo, braidMat);
  const chipBraid = new Mesh(braidGeo, braidMat);
  boardBraid.position.y = BOARD_TOP + 0.025;
  chipBraid.position.y = LIFT_Y - PKG_BOTTOM + 0.03;
  rigBoard.add(boardBraid, chipBraid);

  // Laser-cut stencil: a steel sheet with one hole per ball (alpha-tested).
  const STENCIL_SIZE = 2.9;
  const holes = document.createElement('canvas');
  holes.width = holes.height = 512;
  const hc = holes.getContext('2d')!;
  hc.fillStyle = '#fff';
  hc.fillRect(0, 0, 512, 512);
  hc.fillStyle = '#000';
  for (const c of cells) {
    hc.beginPath();
    hc.arc(((c.x + STENCIL_SIZE / 2) / STENCIL_SIZE) * 512, ((c.z + STENCIL_SIZE / 2) / STENCIL_SIZE) * 512, (0.07 / STENCIL_SIZE) * 512, 0, Math.PI * 2);
    hc.fill();
  }
  const stencilMat = track(
    new MeshStandardMaterial({
      metalness: 1,
      roughness: 0.3,
      map: track(
        drawTexture(1024, 1024, (c, w, h) => {
          brushed(c, w, h, '#cfd6de', 5);
          const hole = (v: number) => ((v + STENCIL_SIZE / 2) / STENCIL_SIZE) * w;
          // Laser-cut halo around each aperture.
          c.strokeStyle = 'rgba(70, 60, 40, 0.45)';
          c.lineWidth = 3;
          for (const cell of cells) {
            c.beginPath();
            c.arc(hole(cell.x), hole(cell.z), (0.075 / STENCIL_SIZE) * w, 0, Math.PI * 2);
            c.stroke();
          }
          // Etched markings in the margin.
          c.fillStyle = 'rgba(40, 46, 54, 0.75)';
          c.font = '600 34px monospace';
          c.textAlign = 'center';
          c.fillText('REBALLING STENCIL · Ø0.45 mm · t 0.30', w / 2, 70);
          c.fillText('PITCH 0.80 mm · 13×13 · ALIGN ▲ A1', w / 2, h - 50);
          c.strokeStyle = 'rgba(40, 46, 54, 0.6)';
          c.lineWidth = 3;
          const m = hole(-offset - 0.18);
          c.strokeRect(m, m, w - 2 * m, h - 2 * m);
          c.beginPath();
          c.moveTo(m - 30, m + 40);
          c.lineTo(m - 10, m + 10);
          c.lineTo(m + 10, m + 40);
          c.closePath();
          c.fillStyle = 'rgba(40, 46, 54, 0.75)';
          c.fill();
        }),
      ),
      alphaMap: track(new CanvasTexture(holes)),
      alphaTest: 0.5,
      alphaToCoverage: true, // smooth aperture edges with MSAA
      side: DoubleSide,
    }),
  );
  const stencil = new Mesh(track(new BoxGeometry(STENCIL_SIZE, 0.03, STENCIL_SIZE)), stencilMat);
  stencil.position.y = PARKED_Y;
  rigBoard.add(stencil);

  // Hot-air nozzle of the BGA rework station (square hood + tube).
  const nozzleMat = track(
    new MeshStandardMaterial({
      metalness: 1,
      roughness: 0.32,
      side: DoubleSide,
      map: track(
        drawTexture(512, 256, (c, w, h) => {
          brushed(c, w, h, '#b8c0c8', 9);
          c.fillStyle = 'rgba(30, 36, 44, 0.7)';
          c.font = '600 22px monospace';
          c.textAlign = 'center';
          for (let i = 0; i < 4; i++) c.fillText('HOT AIR · 41×41', (i + 0.5) * (w / 4), h * 0.6);
        }),
      ),
    }),
  );
  const nozzle = new Group();
  const hood = new Mesh(track(new CylinderGeometry(0.26, 1.6, 0.45, 4, 1, true)), nozzleMat);
  hood.rotation.y = Math.PI / 4;
  const tube = new Mesh(track(new CylinderGeometry(0.16, 0.16, 0.9, 24)), nozzleMat);
  tube.position.y = 0.67;
  const heatLight = new PointLight(0xff6a00, 0, 6);
  heatLight.position.y = -0.2;
  nozzle.add(hood, tube, heatLight);
  nozzle.position.y = PARKED_Y;
  rigBoard.add(nozzle);

  // --- Thermal camera ------------------------------------------------------
  // The card is drawn normally; then a camera window slides in and, inside its
  // rectangle, the scene is drawn again with a false-color (iron) heat shader.
  // Temperature is a field over the board plane, in assembly-local x/z.
  const defectCell = cells[defect];
  const HOT_X = GPU_X + defectCell.x;
  const HOT_Z = GPU_Z + defectCell.z;
  const thermalMat = track(
    new ShaderMaterial({
      uniforms: {
        toLocal: { value: new Matrix4() },
        gpu: { value: new Vector2(GPU_X, GPU_Z) },
        hot: { value: new Vector2(HOT_X, HOT_Z) },
        mem: { value: MEMORY.map(([x, z]) => new Vector2(x, z)) },
        pulse: { value: 0 },
      },
      vertexShader: /* glsl */ `
        #include <common>
        uniform mat4 toLocal;
        varying vec3 vLocal;
        varying vec3 vNormalV;
        void main() {
          #include <beginnormal_vertex>
          #include <defaultnormal_vertex>
          #include <begin_vertex>
          #include <project_vertex>
          vec4 wp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp;
          #endif
          vLocal = (toLocal * modelMatrix * wp).xyz;
          vNormalV = normalize(transformedNormal);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec2 gpu;
        uniform vec2 hot;
        uniform vec2 mem[${MEMORY.length}];
        uniform float pulse;
        varying vec3 vLocal;
        varying vec3 vNormalV;
        float g(vec2 d, float s) { return exp(-dot(d, d) / (2.0 * s * s)); }
        vec3 iron(float u) {
          u = clamp(u, 0.0, 1.0);
          vec3 c0 = vec3(0.04, 0.03, 0.16), c1 = vec3(0.31, 0.06, 0.51), c2 = vec3(0.75, 0.12, 0.35);
          vec3 c3 = vec3(0.92, 0.35, 0.08), c4 = vec3(1.0, 0.75, 0.08), c5 = vec3(1.0, 0.98, 0.82);
          float x = u * 5.0;
          if (x < 1.0) return mix(c0, c1, x);
          if (x < 2.0) return mix(c1, c2, x - 1.0);
          if (x < 3.0) return mix(c2, c3, x - 2.0);
          if (x < 4.0) return mix(c3, c4, x - 3.0);
          return mix(c4, c5, x - 4.0);
        }
        void main() {
          vec2 p = vLocal.xz;
          float temp = 30.0 + 45.0 * g(p - gpu, 0.55) + (28.0 + pulse) * g(p - hot, 0.12);
          for (int i = 0; i < ${MEMORY.length}; i++) temp += 14.0 * g(p - mem[i], 0.3);
          temp += 22.0 * exp(-pow(p.x - 2.05, 2.0) / 1.2 - pow(p.y, 2.0) / 0.5);
          temp += 6.0 * clamp(vLocal.y + 0.26, 0.0, 0.5);
          float light = 0.72 + 0.28 * max(dot(normalize(vNormalV), normalize(vec3(-0.3, 0.8, 0.5))), 0.0);
          gl_FragColor = vec4(iron((temp - 28.0) / 62.0) * light, 1.0);
        }
      `,
    }),
  );
  const MAX_TEMP = 30 + 45 * Math.exp(-(defectCell.x ** 2 + defectCell.z ** 2) / (2 * 0.55 * 0.55)) + 28;

  // Camera window frame (HTML over the canvas, clipped to the same rectangle).
  const lens = document.createElement('div');
  lens.className = 'bga-ir';
  lens.setAttribute('aria-hidden', 'true');
  lens.innerHTML =
    '<span class="bga-ir-tag">IR · 28–90 °C</span><span class="bga-ir-spot"><span class="bga-ir-read"></span></span>';
  wrapper.appendChild(lens);
  const lensSpot = lens.querySelector<HTMLElement>('.bga-ir-spot')!;
  const lensRead = lens.querySelector<HTMLElement>('.bga-ir-read')!;
  const hotWorld = new Vector3();
  const gpuWorld = new Vector3();
  let thermalTime = 0;
  const dieGlow = new Color(0xf59e0b);

  let zoom = 0;
  let lastStep = -1;
  let stepStart = 0;
  let heat = 0;
  const greenGlow = new Color(0x22c55e);

  /** Drives the reballing rig from the current step and its progress (0..1). */
  function updateReball(step: number, elapsed: number, t: number, dt: number, glowDefect: boolean) {
    /** Frame-rate independent lerp factor (k is the per-frame factor at 60 fps). */
    const damp = (k: number) => 1 - Math.pow(1 - k, dt * 60);
    if (step !== lastStep) {
      lastStep = step;
      stepStart = elapsed;
    }
    const p = opts.reducedMotion ? 1 : clamp01((elapsed - stepStart) / STEP_SECONDS);

    // Chip: seated → lifted (1) → flipped for reballing (2-5) → flipped back and seated (6).
    let chipTarget = SEAT_Y;
    let flipTarget = 0;
    if (step === 1) chipTarget = SEAT_Y + (LIFT_Y - SEAT_Y) * smooth(0.4, 0.8, p);
    else if (step >= 2 && step <= 5) {
      chipTarget = LIFT_Y;
      flipTarget = Math.PI;
    } else if (step === 6) chipTarget = LIFT_Y + (SEAT_Y - LIFT_Y) * smooth(0.35, 0.6, p);
    chip.position.y += (chipTarget - chip.position.y) * damp(0.12);
    chip.rotation.x += (flipTarget - chip.rotation.x) * damp(0.12);

    // Solder: old joints melt into residue, the wick clears it, new spheres drop in.
    const oldShape = step === 0 ? 0 : step === 1 ? smooth(0.4, 0.7, p) : 1;
    const sweepPos = step < 2 ? -1 : step === 2 ? -0.15 + 1.3 * smooth(0.3, 0.95, p) : 2;
    const oldSy = 0.85 - 0.53 * oldShape;
    const oldSxz = 1 + 0.12 * oldShape;
    const residue = step === 1 ? oldShape : step === 2 ? 1 : 0;
    const newSy = step === 6 ? 1 - 0.15 * smooth(0.35, 0.6, p) : 1;
    cells.forEach((c, i) => {
      const keep = step < 2 ? 1 : clamp01((c.sweep - sweepPos) / 0.08);
      const sxz = oldSxz * keep;
      const sy = oldSy * keep;
      if (i === defect) {
        setInstance(oldBalls, i, 0, 0, 0, 0, 0);
        defectBall.position.set(c.x, PKG_BOTTOM - BALL_R * sy, c.z);
        defectBall.scale.set(Math.max(sxz, 1e-4), Math.max(sy, 1e-4), Math.max(sxz, 1e-4));
      } else setInstance(oldBalls, i, c.x, PKG_BOTTOM - BALL_R * sy, c.z, sxz, sy);

      const r = residue * keep;
      setInstance(boardResidue, i, c.x, BOARD_TOP + BALL_R * 0.3 * r, c.z, 1.1 * r, 0.3 * r);

      const q = step < 4 ? 0 : step === 4 ? clamp01((p - c.drop * 0.6) / 0.3) : 1;
      const lift = (1 - q * q) * 1.1; // falls with gravity (chip is flipped: -y is up)
      const shown = q > 0 ? 1 : 0;
      setInstance(newBalls, i, c.x, PKG_BOTTOM - BALL_R * newSy - lift, c.z, shown, shown * newSy);
    });
    oldBalls.instanceMatrix.needsUpdate = true;
    boardResidue.instanceMatrix.needsUpdate = true;
    newBalls.instanceMatrix.needsUpdate = true;

    // Wick sweeps during step 2.
    const braidX = -offset - 0.1 + sweepPos * (2 * offset + 0.2);
    boardBraid.visible = chipBraid.visible = step === 2 && sweepPos > -0.12 && sweepPos < 1.12;
    boardBraid.position.x = chipBraid.position.x = braidX;

    // Flux over the package pads while the stencil and spheres are applied.
    const fluxTarget = step === 3 ? 0.5 * smooth(0, 0.4, p) : step === 4 ? 0.5 : step === 5 ? 0.5 * (1 - smooth(0.5, 0.9, p)) : 0;
    fluxMat.opacity += (fluxTarget - fluxMat.opacity) * damp(0.1);
    flux.visible = fluxMat.opacity > 0.01;

    // Stencil rests on the flipped package in steps 3-4 and lifts before reflow.
    const stencilTarget = step === 3 || step === 4 || (step === 5 && p < 0.3) ? STENCIL_Y : PARKED_Y;
    stencil.position.y += (stencilTarget - stencil.position.y) * damp(0.12);
    stencil.visible = stencil.position.y < PARKED_Y - 0.2;

    // Nozzle and heat: removal (1), sphere reflow (5), final mounting (6).
    let nozzleTarget = PARKED_Y;
    let heatTarget = 0;
    if (step === 1) {
      nozzleTarget = chip.position.y + 0.15 + 0.3;
      heatTarget = smooth(0.05, 0.3, p) * (1 - smooth(0.85, 1, p));
    } else if (step === 5 && p > 0.3) {
      nozzleTarget = LIFT_Y - PKG_BOTTOM + 2 * BALL_R + 0.3;
      heatTarget = smooth(0.4, 0.6, p) * (1 - smooth(0.9, 1, p));
    } else if (step === 6 && p > 0.55) {
      nozzleTarget = SEAT_Y + 0.15 + 0.3;
      heatTarget = smooth(0.6, 0.75, p) * (1 - smooth(0.9, 1, p));
    }
    nozzle.position.y += (nozzleTarget - nozzle.position.y) * damp(0.12);
    nozzle.visible = nozzle.position.y < PARKED_Y - 0.2;
    heat += (heatTarget - heat) * damp(0.1);
    heatLight.intensity = heat * 25;
    oldMat.emissiveIntensity = heat * 0.8;
    newMat.emissiveIntensity = heat * 1.2;

    // The cracked joint pulses red during diagnosis.
    defectMat.emissiveIntensity = step === 0 && glowDefect ? 1.2 + Math.sin(t * 6) * 0.6 : heat * 0.8;

    // Final test: the die glows green once the GPU is mounted again.
    if (step === 6 && p > 0.85) {
      dieMat.emissive.lerp(greenGlow, damp(0.1));
      dieMat.emissiveIntensity = 0.6;
    }
  }

  // --- Interaction (mouse + touch drag, hover parallax) --------------------
  let targetRotY = 0.3;
  let targetRotX = 0.1;
  let dragging = false;
  let prevX = 0;
  let prevY = 0;

  const onMouseDown = (e: MouseEvent) => {
    dragging = true;
    prevX = e.clientX;
    prevY = e.clientY;
  };
  const onMouseUp = () => (dragging = false);
  const onMouseMove = (e: MouseEvent) => {
    const rect = wrapper.getBoundingClientRect();
    if (dragging) {
      targetRotY += (e.clientX - prevX) * 0.008;
      targetRotX = Math.max(-0.45, Math.min(0.55, targetRotX + (e.clientY - prevY) * 0.006));
      prevX = e.clientX;
      prevY = e.clientY;
    } else {
      targetRotY = (((e.clientX - rect.left) / rect.width) * 2 - 1) * 0.5;
      targetRotX = (((e.clientY - rect.top) / rect.height) * 2 - 1) * 0.22;
    }
  };
  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 1) {
      dragging = true;
      prevX = e.touches[0].clientX;
      prevY = e.touches[0].clientY;
    }
  };
  const onTouchMove = (e: TouchEvent) => {
    if (dragging && e.touches.length === 1) {
      targetRotY += (e.touches[0].clientX - prevX) * 0.01;
      targetRotX = Math.max(-0.45, Math.min(0.55, targetRotX + (e.touches[0].clientY - prevY) * 0.008));
      prevX = e.touches[0].clientX;
      prevY = e.touches[0].clientY;
    }
  };
  const onTouchEnd = () => (dragging = false);

  wrapper.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  wrapper.addEventListener('mousemove', onMouseMove);
  wrapper.addEventListener('touchstart', onTouchStart, { passive: true });
  wrapper.addEventListener('touchmove', onTouchMove, { passive: true });
  wrapper.addEventListener('touchend', onTouchEnd);

  const ro = new ResizeObserver(() => {
    if (!wrapper.clientWidth || !wrapper.clientHeight) return;
    fitCamera();
    renderer.setSize(wrapper.clientWidth, wrapper.clientHeight);
  });
  ro.observe(wrapper);


  const timer = new Timer();
  let raf = 0;
  let visible = true;

  function animate(now?: number) {
    raf = requestAnimationFrame(animate);
    if (!visible) return;
    timer.update(now);
    // rAF timestamps can trail the first performance.now() read: never negative.
    const dt = Math.min(Math.max(timer.getDelta(), 0), 0.1);
    const t = opts.reducedMotion ? 0 : timer.getElapsed();
    const k = dragging ? 0.12 : 0.06;
    const sway = dragging ? 0 : Math.sin(t * 0.6) * 0.15;
    pivot.rotation.y += (targetRotY + sway - pivot.rotation.y) * k;
    pivot.rotation.x += (targetRotX - zoom * 0.35 - pivot.rotation.x) * k;

    // Zoom into the GPU for the reballing sequence.
    const zoomTarget = state.reballing ? 1 : 0;
    zoom += (zoomTarget - zoom) * (1 - Math.pow(0.94, dt * 60));
    pivot.scale.setScalar(1 + zoom * 1.25);
    pivot.position.y = -zoom * 0.85;
    assembly.position.x = 0.15 + zoom * (-GPU_X - 0.15);

    dieMat.emissive.lerp(dieGlow, 0.08);
    dieMat.emissiveIntensity = 0.12;

    // Outside the sequence the rig holds the soldered pose of step 0.
    updateReball(state.reballing ? state.step : 0, timer.getElapsed(), t, dt, state.reballing);

    renderer.render(scene, camera);
    renderThermalWindow(dt, t);
  }

  /** Thermal mode: the card alone first, then a camera window slides over the GPU. */
  function renderThermalWindow(dt: number, t: number) {
    thermalTime = state.thermal ? thermalTime + dt : 0;
    const arrive = opts.reducedMotion ? (state.thermal ? 1 : 0) : smooth(0.9, 2.1, thermalTime);
    if (arrive <= 0) {
      lens.style.visibility = 'hidden';
      return;
    }
    const W = wrapper.clientWidth;
    const H = wrapper.clientHeight;
    const w = Math.round(Math.min(W * 0.62, 380));
    const h = Math.round(w * 0.72);
    scene.updateMatrixWorld();
    gpuWorld.set(GPU_X, 0, GPU_Z);
    assembly.localToWorld(gpuWorld).project(camera);
    // Handheld drift once the window has arrived.
    const driftX = Math.sin(t * 0.7) * W * 0.025 * arrive;
    const driftY = Math.sin(t * 0.9 + 1) * H * 0.02 * arrive;
    const cx = ((gpuWorld.x + 1) / 2) * W + driftX;
    const cy = ((1 - gpuWorld.y) / 2) * H + driftY;
    const x = Math.round(-w - 24 + (cx - w / 2 + w + 24) * arrive);
    const y = Math.round(cy - h / 2);

    thermalMat.uniforms.toLocal.value.copy(assembly.matrixWorld).invert();
    thermalMat.uniforms.pulse.value = Math.sin(t * 4) * 1.5;
    renderer.autoClear = false;
    renderer.setScissorTest(true);
    renderer.setScissor(x, H - y - h, w, h);
    renderer.setClearColor(0x0b0a26, 1);
    renderer.clear();
    scene.overrideMaterial = thermalMat;
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    renderer.setClearColor(0x000000, 0);
    renderer.setScissorTest(false);
    renderer.autoClear = true;

    lens.style.visibility = 'visible';
    lens.style.transform = `translate(${x}px, ${y}px)`;
    lens.style.width = `${w}px`;
    lens.style.height = `${h}px`;
    hotWorld.set(HOT_X, SEAT_Y + 0.15, HOT_Z);
    assembly.localToWorld(hotWorld).project(camera);
    lensSpot.style.transform = `translate(${((hotWorld.x + 1) / 2) * W - x}px, ${((1 - hotWorld.y) / 2) * H - y}px)`;
    lensRead.textContent = `${(MAX_TEMP + Math.sin(t * 4) * 0.4).toFixed(1)} °C`;
  }

  // Warm-up (before the panel fades in): draw every rig part once in frame so
  // shaders compile and the driver finishes texture setup now. Parts parked out
  // of frame would otherwise stall the animation the first time they appear.
  for (const o of [nozzle, stencil, boardBraid, chipBraid, flux]) o.visible = true;
  nozzle.position.y = stencil.position.y = 0.6;
  renderer.compile(scene, camera);
  for (const d of disposables) if (d instanceof Texture) renderer.initTexture(d);
  renderer.render(scene, camera);
  scene.overrideMaterial = thermalMat;
  renderer.compile(scene, camera);
  scene.overrideMaterial = null;
  nozzle.position.y = stencil.position.y = PARKED_Y;

  const io = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
  io.observe(wrapper);
  animate();

  return {
    dispose() {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      wrapper.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      wrapper.removeEventListener('mousemove', onMouseMove);
      wrapper.removeEventListener('touchstart', onTouchStart);
      wrapper.removeEventListener('touchmove', onTouchMove);
      wrapper.removeEventListener('touchend', onTouchEnd);
      disposables.forEach((d) => d.dispose());
      lens.remove();
      renderer.dispose();
    },
  };
}
