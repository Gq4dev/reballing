/**
 * Option B 3D scene, ported from the client's prototype (three r128 via CDN)
 * to the npm `three` module. Light intensities are scaled for the physically
 * based lighting model used by current three.js releases.
 */
import {
  AmbientLight,
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Timer,
  WebGLRenderer,
} from 'three';

export interface SceneBState {
  exploded: boolean;
  thermal: boolean;
}

export function mountSceneB(wrapper: HTMLElement, state: SceneBState, opts: { reducedMotion: boolean }) {
  const scene = new Scene();
  const camera = new PerspectiveCamera(42, wrapper.clientWidth / wrapper.clientHeight, 0.1, 100);
  camera.position.set(0, 4.4, 6.2);
  camera.lookAt(0, 0.2, 0);

  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setSize(wrapper.clientWidth, wrapper.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'Modelo 3D interactivo de un chip BGA sobre una placa');
  wrapper.appendChild(renderer.domElement);

  // Lab lighting
  scene.add(new AmbientLight(0xffffff, 0.7));
  const amberLight = new PointLight(0xf59e0b, 60, 18);
  amberLight.position.set(3.5, 4.5, 3.5);
  scene.add(amberLight);
  const cyanLight = new PointLight(0x06b6d4, 45, 18);
  cyanLight.position.set(-4.0, 3.0, -2.5);
  scene.add(cyanLight);
  const thermalSpot = new PointLight(0xff2a00, 0, 8);
  thermalSpot.position.set(0.6, 1.4, 0.5);
  scene.add(thermalSpot);

  const assembly = new Group();
  scene.add(assembly);

  // PCB
  const pcbMat = new MeshStandardMaterial({ color: 0x0b131e, metalness: 0.45, roughness: 0.45 });
  const pcb = new Mesh(new BoxGeometry(5.2, 0.18, 5.2), pcbMat);
  pcb.position.y = -0.35;
  assembly.add(pcb);

  // Copper traces
  const traceMat = new MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xb45309,
    emissiveIntensity: 0.45,
    metalness: 0.85,
    roughness: 0.2,
  });
  const traceX = new BoxGeometry(0.03, 0.02, 4.7);
  const traceZ = new BoxGeometry(4.7, 0.02, 0.03);
  for (let i = -2.2; i <= 2.2; i += 0.36) {
    if (Math.abs(i) < 1.25) continue;
    const t1 = new Mesh(traceX, traceMat);
    t1.position.set(i, -0.25, 0);
    const t2 = new Mesh(traceZ, traceMat);
    t2.position.set(0, -0.25, i);
    assembly.add(t1, t2);
  }

  // Peripheral SMD parts
  const smdMat = new MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });
  const capMat = new MeshStandardMaterial({ color: 0xd97706, metalness: 0.6, roughness: 0.3 });
  const smdGeo = new BoxGeometry(0.24, 0.14, 0.16);
  const capGeo = new BoxGeometry(0.18, 0.12, 0.12);
  for (let k = -1.8; k <= 1.8; k += 0.45) {
    const smd = new Mesh(smdGeo, smdMat);
    smd.position.set(k, -0.19, -2.05);
    const cap = new Mesh(capGeo, capMat);
    cap.position.set(k, -0.2, 2.05);
    assembly.add(smd, cap);
  }

  // Solder ball matrix (13x13 with a central gap)
  const balls = new Group();
  const ballGeo = new SphereGeometry(0.058, 12, 12);
  const ballMat = new MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.95,
    roughness: 0.12,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.12,
  });
  const hotspotMat = new MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.15, emissive: 0x000000 });
  const gridCount = 13;
  const spacing = 0.16;
  const offset = ((gridCount - 1) * spacing) / 2;
  for (let gx = 0; gx < gridCount; gx++) {
    for (let gz = 0; gz < gridCount; gz++) {
      if (gx > 4 && gx < 8 && gz > 4 && gz < 8) continue;
      const hot = gx === 9 && gz === 8;
      const ball = new Mesh(ballGeo, hot ? hotspotMat : ballMat);
      ball.position.set(gx * spacing - offset, -0.15, gz * spacing - offset);
      balls.add(ball);
    }
  }
  assembly.add(balls);

  // Chip package + frame + die
  const chip = new Group();
  const packageMat = new MeshStandardMaterial({ color: 0x064e3b, metalness: 0.35, roughness: 0.4 });
  chip.add(new Mesh(new BoxGeometry(2.35, 0.12, 2.35), packageMat));
  const frame = new Mesh(
    new BoxGeometry(2.42, 0.04, 2.42),
    new MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.2 }),
  );
  frame.position.y = -0.04;
  chip.add(frame);
  const dieMat = new MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.96,
    roughness: 0.08,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.18,
  });
  const die = new Mesh(new BoxGeometry(1.18, 0.14, 1.32), dieMat);
  die.position.y = 0.09;
  chip.add(die);
  chip.position.y = 0.02;
  assembly.add(chip);

  // Interaction (mouse + touch drag, hover parallax)
  let targetRotY = 0.45;
  let targetRotX = 0.12;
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
      targetRotY = (((e.clientX - rect.left) / rect.width) * 2 - 1) * 0.55;
      targetRotX = (((e.clientY - rect.top) / rect.height) * 2 - 1) * 0.25;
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
    camera.aspect = wrapper.clientWidth / wrapper.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(wrapper.clientWidth, wrapper.clientHeight);
  });
  ro.observe(wrapper);

  const colors = {
    pcb: new Color(0x0b131e),
    pcbHot: new Color(0x160b2e),
    pkg: new Color(0x064e3b),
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
    const sway = dragging ? 0 : Math.sin(t * 0.6) * 0.18;
    assembly.rotation.y += (targetRotY + sway - assembly.rotation.y) * k;
    assembly.rotation.x += (targetRotX - assembly.rotation.x) * k;

    const chipY = state.exploded ? 0.95 + Math.sin(t * 2) * 0.04 : 0.02;
    const ballsY = state.exploded ? 0.32 : -0.15;
    chip.position.y += (chipY - chip.position.y) * 0.08;
    balls.position.y += (ballsY - balls.position.y) * 0.08;

    if (state.thermal) {
      pcbMat.color.lerp(colors.pcbHot, 0.08);
      packageMat.color.lerp(colors.pkgHot, 0.08);
      dieMat.emissive.lerp(colors.dieHot, 0.1);
      dieMat.emissiveIntensity = 0.75 + Math.sin(t * 6) * 0.25;
      thermalSpot.intensity = 40 + Math.sin(t * 8) * 12;
      hotspotMat.emissive.setHex(0xff1e00);
      hotspotMat.emissiveIntensity = 1.4 + Math.sin(t * 10) * 0.6;
    } else {
      pcbMat.color.lerp(colors.pcb, 0.08);
      packageMat.color.lerp(colors.pkg, 0.08);
      dieMat.emissive.lerp(colors.dieGlow, 0.08);
      dieMat.emissiveIntensity = 0.18;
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
      window.removeEventListener('mouseup', onMouseUp);
      renderer.dispose();
    },
  };
}
