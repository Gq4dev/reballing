import {
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PointLight,
  Scene,
  SphereGeometry,
  CylinderGeometry,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';

export type ViewMode = 'nominal' | 'exploded' | 'thermal';

interface LayerTargets {
  board: number;
  pads: number;
  balls: number;
  substrate: number;
  die: number;
  lid: number;
}

const LAYOUT: Record<'nominal' | 'exploded', LayerTargets> = {
  nominal: { board: 0, pads: 0.06, balls: 0.16, substrate: 0.3, die: 0.42, lid: 0.55 },
  exploded: { board: -0.4, pads: -0.25, balls: 0.35, substrate: 0.95, die: 1.5, lid: 2.1 },
};

const GRID = 14;
const PITCH = 0.16;

const COLORS = {
  board: new Color('#0b2a3a'),
  trace: new Color('#c8922a'),
  pad: new Color('#d4a64a'),
  ball: new Color('#cfd6de'),
  substrate: new Color('#16351f'),
  die: new Color('#1a2233'),
  lid: new Color('#9aa4b1'),
};

/** Maps a 0..1 temperature to a thermal-camera palette. */
function heatColor(t: number) {
  const stops = ['#1e3a8a', '#06b6d4', '#10b981', '#f59e0b', '#ea580c', '#ef4444'];
  const x = Math.min(0.9999, Math.max(0, t)) * (stops.length - 1);
  const i = Math.floor(x);
  return new Color(stops[i]).lerp(new Color(stops[i + 1]), x - i);
}

export function mountBgaScene(canvas: HTMLCanvasElement, opts: { reducedMotion: boolean }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = SRGBColorSpace;

  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 4.2, 6.2);
  camera.lookAt(0, 0.5, 0);

  // Lighting: soft ambient + warm "hot air station" + cold "microscope LED".
  scene.add(new AmbientLight('#8aa4c8', 0.55));
  const key = new DirectionalLight('#ffffff', 1.1);
  key.position.set(3, 6, 4);
  scene.add(key);
  const warm = new PointLight('#f59e0b', 18, 12);
  warm.position.set(-3, 2.5, 1.5);
  scene.add(warm);
  const cold = new PointLight('#06b6d4', 22, 12);
  cold.position.set(3, 3, -1.5);
  scene.add(cold);

  const rig = new Group();
  scene.add(rig);

  const size = GRID * PITCH;

  // PCB board with copper traces.
  const board = new Group();
  const boardMat = new MeshStandardMaterial({ color: COLORS.board, metalness: 0.3, roughness: 0.55 });
  board.add(new Mesh(new BoxGeometry(4.2, 0.08, 3.2), boardMat));
  const traceMat = new MeshStandardMaterial({ color: COLORS.trace, metalness: 0.9, roughness: 0.2 });
  for (let i = 0; i < 9; i++) {
    const len = 0.8 + ((i * 37) % 7) / 10;
    const t = new Mesh(new BoxGeometry(len, 0.01, 0.035), traceMat);
    const side = i % 2 === 0 ? 1 : -1;
    t.position.set(side * (size / 2 + len / 2 + 0.1), 0.045, -1.1 + i * 0.28);
    board.add(t);
  }
  rig.add(board);

  // Pads and solder balls as instanced meshes.
  const count = GRID * GRID;
  const padMat = new MeshStandardMaterial({ color: COLORS.pad, metalness: 0.9, roughness: 0.18 });
  const pads = new InstancedMesh(new CylinderGeometry(0.05, 0.05, 0.01, 16), padMat, count);
  const ballMat = new MeshStandardMaterial({ color: COLORS.ball, metalness: 0.95, roughness: 0.12 });
  const balls = new InstancedMesh(new SphereGeometry(0.055, 16, 12), ballMat, count);

  const dummy = new Object3D();
  const ballBase: { x: number; z: number; r: number }[] = [];
  let k = 0;
  for (let ix = 0; ix < GRID; ix++) {
    for (let iz = 0; iz < GRID; iz++) {
      const x = (ix - (GRID - 1) / 2) * PITCH;
      const z = (iz - (GRID - 1) / 2) * PITCH;
      ballBase.push({ x, z, r: Math.hypot(x, z) / (size * 0.71) });
      dummy.position.set(x, 0, z);
      dummy.updateMatrix();
      pads.setMatrixAt(k, dummy.matrix);
      k++;
    }
  }
  pads.instanceMatrix.needsUpdate = true;
  rig.add(pads, balls);

  // Package: substrate, silicon die and heat spreader lid.
  const substrateMat = new MeshStandardMaterial({ color: COLORS.substrate, metalness: 0.4, roughness: 0.45 });
  const substrate = new Mesh(new BoxGeometry(size + 0.2, 0.08, size + 0.2), substrateMat);
  const dieMat = new MeshStandardMaterial({ color: COLORS.die, metalness: 0.92, roughness: 0.1 });
  const die = new Mesh(new BoxGeometry(size * 0.55, 0.06, size * 0.55), dieMat);
  const lidMat = new MeshStandardMaterial({
    color: COLORS.lid,
    metalness: 0.96,
    roughness: 0.22,
    transparent: true,
    opacity: 1,
  });
  const lid = new Mesh(new BoxGeometry(size * 0.8, 0.05, size * 0.8), lidMat);
  rig.add(substrate, die, lid);

  // State
  let mode: ViewMode = 'nominal';
  const current: LayerTargets = { ...LAYOUT.nominal };
  let spread = 1; // horizontal ball spread for exploded view
  let heat = 0; // 0 = normal materials, 1 = thermal palette
  let pointerX = 0;
  let pointerY = 0;
  let rotY = -0.5;
  let rotX = 0;
  let running = true;
  let raf = 0;
  const start = performance.now();

  const ballColors = ballBase.map((b) => heatColor(0.95 - b.r * 0.75));
  const tmpColor = new Color();

  function applyColors() {
    for (let i = 0; i < count; i++) {
      tmpColor.copy(COLORS.ball).lerp(ballColors[i], heat);
      balls.setColorAt(i, tmpColor);
    }
    if (balls.instanceColor) balls.instanceColor.needsUpdate = true;
    ballMat.color.set('#ffffff');
    dieMat.color.copy(COLORS.die).lerp(heatColor(1), heat);
    dieMat.emissive.copy(heatColor(1)).multiplyScalar(heat * 0.6);
    substrateMat.color.copy(COLORS.substrate).lerp(heatColor(0.55), heat);
    boardMat.color.copy(COLORS.board).lerp(heatColor(0.12), heat);
    lidMat.opacity = 1 - heat * 0.85;
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = w / h < 1 ? 7.6 : 6.2;
    camera.updateProjectionMatrix();
  }

  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

  function frame(now: number) {
    if (!running) return;
    const t = (now - start) / 1000;
    const ease = 0.08;
    const target = LAYOUT[mode === 'exploded' ? 'exploded' : 'nominal'];
    (Object.keys(current) as (keyof LayerTargets)[]).forEach((key) => {
      current[key] = lerp(current[key], target[key], ease);
    });
    spread = lerp(spread, mode === 'exploded' ? 1.35 : 1, ease);
    const prevHeat = heat;
    heat = lerp(heat, mode === 'thermal' ? 1 : 0, ease);
    if (Math.abs(prevHeat - heat) > 0.001) applyColors();

    board.position.y = current.board;
    pads.position.y = current.pads;
    substrate.position.y = current.substrate;
    die.position.y = current.die;
    lid.position.y = current.lid;

    for (let i = 0; i < count; i++) {
      const b = ballBase[i];
      const wobble = mode === 'exploded' && !opts.reducedMotion ? Math.sin(t * 2 + b.r * 6) * 0.03 : 0;
      dummy.position.set(b.x * spread, current.balls + wobble, b.z * spread);
      dummy.updateMatrix();
      balls.setMatrixAt(i, dummy.matrix);
    }
    balls.instanceMatrix.needsUpdate = true;

    const idle = opts.reducedMotion ? 0 : Math.sin(t * 0.35) * 0.25;
    rotY = lerp(rotY, -0.5 + idle + pointerX * 0.6, 0.05);
    rotX = lerp(rotX, pointerY * 0.25, 0.05);
    rig.rotation.set(rotX, rotY, 0);

    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  function onPointer(clientX: number, clientY: number) {
    const r = canvas.getBoundingClientRect();
    pointerX = ((clientX - r.left) / r.width - 0.5) * 2;
    pointerY = ((clientY - r.top) / r.height - 0.5) * 2;
  }
  const onMouse = (e: MouseEvent) => onPointer(e.clientX, e.clientY);
  const onTouch = (e: TouchEvent) => {
    const touch = e.touches[0];
    if (touch) onPointer(touch.clientX, touch.clientY);
  };
  window.addEventListener('mousemove', onMouse, { passive: true });
  canvas.addEventListener('mousedown', onMouse);
  canvas.addEventListener('touchstart', onTouch, { passive: true });
  canvas.addEventListener('touchmove', onTouch, { passive: true });

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();
  applyColors();

  // Pause rendering while off-screen to save battery.
  const io = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !running) {
      running = true;
      raf = requestAnimationFrame(frame);
    } else if (!entry.isIntersecting) {
      running = false;
      cancelAnimationFrame(raf);
    }
  });
  io.observe(canvas);
  raf = requestAnimationFrame(frame);

  return {
    setMode(next: ViewMode) {
      mode = next;
    },
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener('mousemove', onMouse);
      renderer.dispose();
    },
  };
}
