/**
 * Hero 3D scene: a graphics card PCB with its BGA GPU package.
 *
 * Everything is procedural (no model files): the board surface is drawn on a
 * canvas (solder mask, copper traces, vias, silkscreen) and used as color plus
 * roughness/metalness maps, and the parts that make a board read as a graphics
 * card (PCIe gold fingers, GDDR modules around the GPU, VRM chokes and polymer
 * capacitors, 8-pin power connector, display outputs and bracket) are simple
 * meshes lit by a generated room environment for believable metal reflections.
 */
import {
  ACESFilmicToneMapping,
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  InstancedMesh,
  Material,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Timer,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface SceneBState {
  exploded: boolean;
  thermal: boolean;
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
  pad(GPU_X, GPU_Z, PKG + 0.12, PKG + 0.12);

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
  label('RT-LAB GFX REV 1.0', 0.95, 1.75, 22);
  label('94V-0  E-TEST', 2.4, 1.92, 14);

  const map = new CanvasTexture(color);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const mrMap = new CanvasTexture(mr);
  mrMap.anisotropy = 8;
  return { map, mrMap };
}

/** Small canvas with laser-etched style text, for chip tops. */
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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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
  const thermalSpot = new PointLight(0xff2a00, 0, 8);
  thermalSpot.position.set(GPU_X + 0.6, 1.4, GPU_Z + 0.5);
  scene.add(thermalSpot);

  const assembly = new Group();
  // Center the card's visual mass (board + bracket) around the origin.
  assembly.position.x = 0.15;
  scene.add(assembly);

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
      map: track(makeChipTexture(['GDDR6', '16Gb 20G', 'RT2026'], '#17191c', '#8b939b', 256, 206)),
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
  const chokeTopMat = track(
    new MeshStandardMaterial({
      map: track(makeChipTexture(['R22'], '#43474d', '#d4d8dc', 128, 128)),
      roughness: 0.55,
      metalness: 0.3,
    }),
  );
  const chokeGeo = track(new BoxGeometry(0.34, 0.26, 0.34));
  const mosGeo = track(new BoxGeometry(0.26, 0.05, 0.2));
  const mosMat = track(new MeshStandardMaterial({ color: 0x111316, roughness: 0.45, metalness: 0.3 }));
  for (const cz of CHOKE_ROWS) {
    for (const cx of CHOKES_X) {
      const choke = new Mesh(chokeGeo, topTextured(chokeSideMat, chokeTopMat));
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
  for (const inst of [mlcc, resistors]) {
    let placed = 0;
    while (placed < inst.count) {
      // Cluster half of them in a ring around the GPU, like decoupling caps.
      const ring = rand() < 0.5;
      const x = ring ? GPU_X + (rand() * 2 - 1) * 1.45 : -3.2 + rand() * 6.5;
      const z = ring ? GPU_Z + (rand() * 2 - 1) * 1.45 : -1.85 + rand() * 3.7;
      if (blocked(x, z)) continue;
      dummy.position.set(x, BOARD_TOP + 0.025, z);
      dummy.rotation.y = rand() < 0.5 ? 0 : Math.PI / 2;
      dummy.updateMatrix();
      inst.setMatrixAt(placed++, dummy.matrix);
    }
    assembly.add(inst);
  }

  // --- GPU: solder ball matrix + package + die -----------------------------
  const balls = new Group();
  const ballGeo = track(new SphereGeometry(0.058, 12, 12));
  const ballMat = track(
    new MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.12, emissive: 0x06b6d4, emissiveIntensity: 0.12 }),
  );
  const hotspotMat = track(new MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.15, emissive: 0x000000 }));
  const gridCount = 13;
  const spacing = 0.16;
  const offset = ((gridCount - 1) * spacing) / 2;
  for (let bx = 0; bx < gridCount; bx++) {
    for (let bz = 0; bz < gridCount; bz++) {
      if (bx > 4 && bx < 8 && bz > 4 && bz < 8) continue;
      const hot = bx === 9 && bz === 8;
      const ball = new Mesh(ballGeo, hot ? hotspotMat : ballMat);
      ball.position.set(bx * spacing - offset, 0, bz * spacing - offset);
      balls.add(ball);
    }
  }
  balls.position.set(GPU_X, -0.15, GPU_Z);
  assembly.add(balls);

  const chip = new Group();
  const packageMat = track(new MeshStandardMaterial({ color: 0x0f4a3a, metalness: 0.3, roughness: 0.45 }));
  chip.add(new Mesh(track(new BoxGeometry(PKG, 0.1, PKG)), packageMat));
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
      map: track(makeChipTexture(['BGA-2304', 'RT-LAB A1', '2026'], '#232a33', '#6f7b88')),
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

  const colors = {
    board: new Color(0xffffff),
    boardHot: new Color(0xd9a0c8),
    pkg: new Color(0x0f4a3a),
    pkgHot: new Color(0x3b0764),
    dieGlow: new Color(0xf59e0b),
    dieHot: new Color(0xff4500),
  };

  const timer = new Timer();
  let raf = 0;
  let visible = true;

  function animate(now?: number) {
    raf = requestAnimationFrame(animate);
    if (!visible) return;
    timer.update(now);
    const t = opts.reducedMotion ? 0 : timer.getElapsed();
    const k = dragging ? 0.12 : 0.06;
    const sway = dragging ? 0 : Math.sin(t * 0.6) * 0.15;
    assembly.rotation.y += (targetRotY + sway - assembly.rotation.y) * k;
    assembly.rotation.x += (targetRotX - assembly.rotation.x) * k;

    const chipY = state.exploded ? 0.95 + Math.sin(t * 2) * 0.04 : 0.02;
    const ballsY = state.exploded ? 0.32 : -0.15;
    chip.position.y += (chipY - chip.position.y) * 0.08;
    balls.position.y += (ballsY - balls.position.y) * 0.08;

    if (state.thermal) {
      boardTopMat.color.lerp(colors.boardHot, 0.08);
      packageMat.color.lerp(colors.pkgHot, 0.08);
      dieMat.emissive.lerp(colors.dieHot, 0.1);
      dieMat.emissiveIntensity = 0.75 + Math.sin(t * 6) * 0.25;
      thermalSpot.intensity = 40 + Math.sin(t * 8) * 12;
      hotspotMat.emissive.setHex(0xff1e00);
      hotspotMat.emissiveIntensity = 1.4 + Math.sin(t * 10) * 0.6;
    } else {
      boardTopMat.color.lerp(colors.board, 0.08);
      packageMat.color.lerp(colors.pkg, 0.08);
      dieMat.emissive.lerp(colors.dieGlow, 0.08);
      dieMat.emissiveIntensity = 0.12;
      thermalSpot.intensity += (0 - thermalSpot.intensity) * 0.1;
      hotspotMat.emissive.setHex(0x000000);
      hotspotMat.emissiveIntensity = 0;
    }

    renderer.render(scene, camera);
  }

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
      renderer.dispose();
    },
  };
}
