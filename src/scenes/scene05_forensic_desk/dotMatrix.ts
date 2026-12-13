import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Sc05CameraPose } from './timeline';
import { loadPbrSet } from './pbrAssets';

/**
 * Shot 02: The FBI "unlimited operation" alert (Fri 10 Aug 2018) printing on a 24-pin dot-matrix
 * printer on fanfold tractor paper, late at night in a dark back office.
 *
 * Upgraded look-dev:
 *  - PBR teak-laminate desk + plastered dark office wall + out-of-focus desk props (ceramic mug,
 *    manila folder stack, coiled cable) for real shallow-DOF back-office depth.
 *  - Mechanical 24-pin dot-matrix hardware: brushed steel paper bail rod with rubber pinch rollers,
 *    twin tractor-feed sprocket drums aligned with paper margin holes, silk-screened control console
 *    with tactile buttons & LEDs, ribbed ventilation louvers, fluted platen knob, carriage rail bar,
 *    and rear fanfold paper feed stack.
 */

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

const PAGE_W = 0.255;
const PAGE_H = PAGE_W * (2048 / 1600);
const LINES = 17;
const LINE_FRAMES = 9;
const PRINT_START = 6;

export interface DotMatrixPrinter {
  group: THREE.Group;
  update: (frameFloat: number) => void;
  pose: (frameFloat: number) => Sc05CameraPose;
  dispose: () => void;
}

function makeControlPanelTex(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 192;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#313230';
  c.fillRect(0, 0, 512, 192);
  c.strokeStyle = '#525450';
  c.lineWidth = 3;
  c.strokeRect(6, 6, 500, 180);

  const labels = ['POWER', 'ON LINE', 'PAPER OUT', 'LF / FF'];
  for (let i = 0; i < 4; i++) {
    const x = 32 + i * 116;
    c.fillStyle = '#1f201e';
    c.beginPath();
    c.roundRect(x, 84, 92, 64, 8);
    c.fill();
    c.strokeStyle = '#686a65';
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = '#d4d2c9';
    c.font = '700 17px "IBM Plex Sans", Arial, sans-serif';
    c.textAlign = 'center';
    c.fillText(labels[i], x + 46, 54);
    c.fillStyle = '#9aa0a6';
    c.font = '600 14px "IBM Plex Mono", monospace';
    c.fillText(i < 2 ? 'READY' : i === 2 ? 'LOAD' : 'FEED', x + 46, 122);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function buildDotMatrixPrinter(pageTex: THREE.Texture, paperBump: THREE.Texture): DotMatrixPrinter {
  const group = new THREE.Group();
  group.name = 'SC05_DotMatrix_FBI_Alert';
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // ==================== 1. BACK-OFFICE DESK, WALL & BOKEH CLUTTER ====================
  const woodPbr = loadPbrSet('dark_wood', 2.2, 1.2, 8, track);
  const wallPbr = loadPbrSet('plastered_wall', 2.8, 1.6, 8, track);

  const deskMat = track(new THREE.MeshStandardMaterial({
    map: woodPbr.map,
    normalMap: woodPbr.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: woodPbr.roughnessMap,
    color: '#785f4b',
    roughness: 0.68,
  }));
  add(track(new THREE.BoxGeometry(2.6, 0.045, 1.25)), deskMat, 0, -0.0225, 0.02);

  const wallMat = track(new THREE.MeshStandardMaterial({
    map: wallPbr.map,
    normalMap: wallPbr.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: wallPbr.roughnessMap,
    color: '#343940',
    roughness: 0.92,
  }));
  add(track(new THREE.PlaneGeometry(4.4, 2.2)), wallMat, 0, 1.0, -0.62, false);
  // Subtle wood wall chair-rail & framed office wall chart in deep bokeh
  add(track(new THREE.BoxGeometry(4.4, 0.05, 0.03)), deskMat, 0, 0.48, -0.60, false);

  // Subtle out-of-focus office props on desk sides
  const folderMat = track(new THREE.MeshStandardMaterial({ color: '#9f8761', roughness: 0.86 }));
  const f1 = add(track(new THREE.BoxGeometry(0.24, 0.014, 0.31)), folderMat, -0.44, 0.007, 0.04);
  f1.rotation.y = 0.14;
  const f2 = add(track(new THREE.BoxGeometry(0.24, 0.012, 0.31)), folderMat, -0.45, 0.02, 0.03);
  f2.rotation.y = 0.05;
  // Dark ceramic coffee mug back-right
  const mugMat = track(new THREE.MeshStandardMaterial({ color: '#2b323b', roughness: 0.25 }));
  add(track(new THREE.CylinderGeometry(0.038, 0.035, 0.095, 18)), mugMat, 0.44, 0.0475, -0.18);

  // ==================== 2. COMPOSITE 24-PIN DOT-MATRIX PRINTER ====================
  const W = 0.58, H = 0.152, D = 0.36;
  const absBeige = track(new THREE.MeshStandardMaterial({ color: '#a5a095', roughness: 0.62 }));
  const absMid = track(new THREE.MeshStandardMaterial({ color: '#7b776e', roughness: 0.66 }));
  const absDark = track(new THREE.MeshStandardMaterial({ color: '#393a38', roughness: 0.54 }));
  const steelMat = track(new THREE.MeshStandardMaterial({ color: '#bfc5cc', metalness: 0.86, roughness: 0.24 }));
  const rubberMat = track(new THREE.MeshStandardMaterial({ color: '#17181b', roughness: 0.92 }));

  // Lower dark plinth base + main upper warm-beige ABS housing
  add(track(new RoundedBoxGeometry(W - 0.01, 0.032, D - 0.01, 2, 0.008)), absDark, 0, 0.016, 0);
  add(track(new RoundedBoxGeometry(W, H - 0.026, D, 3, 0.016)), absBeige, 0, 0.026 + (H - 0.026) / 2, 0);
  // Stepped rear cover + acoustic foam inner recess
  add(track(new RoundedBoxGeometry(W - 0.026, 0.036, 0.145, 2, 0.01)), absMid, 0, H + 0.014, -0.105);
  // Dark inner platen well beneath the smoked acrylic dust lid
  add(track(new THREE.BoxGeometry(W - 0.08, 0.028, 0.135)), rubberMat, 0, H - 0.012, 0.045, false);

  // Side ventilation louver slots along top left casing
  for (let v = 0; v < 8; v++) {
    add(track(new THREE.BoxGeometry(0.055, 0.005, 0.008)), absDark, -W / 2 + 0.055, H + 0.001, -0.02 + v * 0.016, false);
  }

  // Smoked translucent acrylic flip-up dust cover over the print head
  const smoke = track(new THREE.MeshPhysicalMaterial({
    color: '#1b2028',
    roughness: 0.12,
    transparent: true,
    opacity: 0.48,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    depthWrite: false,
  }));
  smoke.userData.photoreal = false;
  const win = add(track(new RoundedBoxGeometry(W - 0.056, 0.008, 0.125, 2, 0.003)), smoke, 0, H + 0.014, 0.062, false);
  win.rotation.x = 0.08;

  // Brushed stainless steel carriage guide rod + paper bail rod + 2 black rubber pinch rollers!
  const guideRod = add(track(new THREE.CylinderGeometry(0.0055, 0.0055, W - 0.08, 14)), steelMat, 0, H - 0.012, 0.035, false);
  guideRod.rotation.z = Math.PI / 2;

  const bailRod = add(track(new THREE.CylinderGeometry(0.0038, 0.0038, 0.36, 14)), steelMat, 0, H + 0.036, -0.004);
  bailRod.rotation.z = Math.PI / 2;
  for (const bx of [-0.175, 0.175]) {
    add(track(new THREE.BoxGeometry(0.008, 0.028, 0.038)), steelMat, bx, H + 0.024, -0.016);
  }
  // Twin black rubber pinch rollers pressing paper gently onto platen
  for (const rx of [-0.072, 0.072]) {
    const roller = add(track(new THREE.CylinderGeometry(0.0095, 0.0095, 0.022, 16)), rubberMat, rx, H + 0.036, -0.004);
    roller.rotation.z = Math.PI / 2;
  }

  // Twin tractor-feed sprocket gears gripping the left & right paper perforations (x = ±0.118m)
  for (const tx of [-0.118, 0.118]) {
    add(track(new RoundedBoxGeometry(0.028, 0.028, 0.044, 2, 0.004)), absBeige, tx, H + 0.025, -0.026);
    const sprock = add(track(new THREE.CylinderGeometry(0.012, 0.012, 0.008, 12)), absDark, tx, H + 0.032, -0.024);
    sprock.rotation.z = Math.PI / 2;
  }

  // Fluted right-side platen indexing knob
  const knob = add(track(new THREE.CylinderGeometry(0.03, 0.028, 0.028, 24)), absDark, W / 2 + 0.014, H * 0.64, -0.055);
  knob.rotation.z = Math.PI / 2;
  const knobCap = add(track(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 18)), absMid, W / 2 + 0.015, H * 0.64, -0.055);
  knobCap.rotation.z = Math.PI / 2;

  // Silk-screened front-right control panel with recessed LEDs
  const ctrlTex = track(makeControlPanelTex());
  const ctrlMat = track(new THREE.MeshStandardMaterial({ map: ctrlTex, roughness: 0.45 }));
  ctrlMat.userData.photoreal = false;
  add(track(new RoundedBoxGeometry(0.145, 0.012, 0.058, 2, 0.004)), absDark, W / 2 - 0.095, H + 0.004, 0.138);
  const ctrlFace = add(track(new THREE.PlaneGeometry(0.136, 0.05)), ctrlMat, W / 2 - 0.095, H + 0.011, 0.138, false);
  ctrlFace.rotation.x = -Math.PI / 2;

  const ledMats = ['#3fff6a', '#3fff6a', '#ffb23a'].map((c) =>
    track(new THREE.MeshStandardMaterial({ color: '#111', emissive: new THREE.Color(c), emissiveIntensity: 0 })),
  );
  ledMats.forEach((m, i) => {
    const l = add(track(new THREE.CylinderGeometry(0.0022, 0.0022, 0.003, 12)), m, W / 2 - 0.142 + i * 0.031, H + 0.012, 0.123, false);
    l.castShadow = false;
  });

  // 24-pin print head carriage + heatsink fins + black ink ribbon cartridge
  const head = new THREE.Group();
  head.position.set(0, H - 0.008, 0.032);
  add(track(new RoundedBoxGeometry(0.048, 0.032, 0.052, 2, 0.004)), absDark, 0, 0, 0);
  // Move last created mesh into head group
  const headMesh = group.children[group.children.length - 1];
  group.remove(headMesh);
  head.add(headMesh);
  const fins = new THREE.Mesh(track(new THREE.BoxGeometry(0.042, 0.012, 0.032)), steelMat);
  fins.position.set(0, 0.018, 0);
  head.add(fins);
  group.add(head);

  const ribbonMat = track(new THREE.MeshStandardMaterial({ color: '#111316', roughness: 0.85 }));
  add(track(new THREE.BoxGeometry(W - 0.09, 0.018, 0.032)), ribbonMat, 0, H - 0.018, 0.072);

  // Rear fanfold paper box & incoming unprinted paper stack behind printer
  const paperStackMat = track(new THREE.MeshStandardMaterial({ color: '#e5e2d9', roughness: 0.88 }));
  add(track(new THREE.BoxGeometry(PAGE_W + 0.01, 0.06, 0.24)), paperStackMat, 0, 0.03, -0.34);

  // ==================== 3. FANFOLD TRACTOR PAPER RISING & CURLING BACK ====================
  const SEG = 72;
  const paperGeo = track(new THREE.PlaneGeometry(PAGE_W, 1, 2, SEG));
  const paperMat = track(new THREE.MeshStandardMaterial({
    map: pageTex,
    bumpMap: paperBump,
    bumpScale: 0.0009,
    roughness: 0.85,
    side: THREE.DoubleSide,
    color: '#f4f2ec',
  }));
  const paper = new THREE.Mesh(paperGeo, paperMat);
  paper.castShadow = true;
  paper.receiveShadow = true;
  paper.frustumCulled = false;
  group.add(paper);

  const SLOT_Y = H + 0.026, SLOT_Z = -0.018;
  const pos = paperGeo.attributes.position as THREE.BufferAttribute;
  const uv = paperGeo.attributes.uv as THREE.BufferAttribute;
  const layoutPaper = (L: number) => {
    const straight = 0.145, rad = 0.115;
    for (let i = 0; i <= SEG; i++) {
      const s = (i / SEG) * L;
      let y: number, z: number;
      if (s <= straight) {
        y = SLOT_Y + s;
        z = SLOT_Z - s * 0.14;
      } else {
        const a = (s - straight) / rad;
        y = SLOT_Y + straight + Math.sin(a) * rad;
        z = SLOT_Z - straight * 0.14 - (1 - Math.cos(a)) * rad;
      }
      for (let k = 0; k < 3; k++) {
        const vi = (SEG - i) * 3 + k;
        pos.setY(vi, y);
        pos.setZ(vi, z);
        uv.setY(vi, 1 - (L - s) / PAGE_H);
      }
    }
    pos.needsUpdate = true;
    uv.needsUpdate = true;
    paperGeo.computeVertexNormals();
  };

  // ==================== 4. CINEMA BACK-OFFICE LIGHTING RIG ====================
  // Cool CRT monitor glow out of frame left
  const monitor = new THREE.RectAreaLight('#a5c2ff', 5.8, 0.55, 0.34);
  monitor.position.set(-0.78, 0.34, 0.28);
  monitor.lookAt(0, 0.2, 0);
  group.add(monitor);

  // Overhead warm-neutral office task spotlight casting crisp paper & bail-bar shadows
  const tube = new THREE.SpotLight('#eef2f6', 4.6, 4.2, THREE.MathUtils.degToRad(52), 0.85, 2);
  tube.position.set(0.45, 1.55, 0.68);
  tube.target.position.set(0, 0.22, -0.02);
  tube.castShadow = true;
  tube.shadow.mapSize.set(2048, 2048);
  tube.shadow.bias = -0.0002;
  tube.shadow.normalBias = 0.003;
  tube.shadow.radius = 4;
  group.add(tube, tube.target);

  // Subtle warm practical desk-lamp edge fill from right
  const warmFill = new THREE.PointLight('#ffcf98', 0.9, 2.2, 2);
  warmFill.position.set(0.68, 0.52, 0.32);
  group.add(warmFill);

  const ledGlow = new THREE.PointLight('#5cff7a', 0.015, 0.18, 2);
  ledGlow.position.set(W / 2 - 0.12, H + 0.04, 0.14);
  group.add(ledGlow);

  const update = (f: number) => {
    const lineT = Math.max(0, f - PRINT_START) / LINE_FRAMES;
    const line = Math.min(LINES, Math.floor(lineT));
    const inLine = lineT - Math.floor(lineT);
    const step = line >= LINES ? 0 : smooth(0.75, 0.95, inLine) + 0.04 * Math.sin(Math.PI * clamp01((inLine - 0.95) / 0.05));
    const pitch = PAGE_H / LINES;
    const L = Math.min(PAGE_H, 0.025 + (line + step) * pitch);
    layoutPaper(L);

    const sweep = clamp01(inLine / 0.7);
    const dir = line % 2 === 0 ? sweep : 1 - sweep;
    head.position.x = line >= LINES ? 0.2 : THREE.MathUtils.lerp(-0.22, 0.22, dir);
    ledMats[0].emissiveIntensity = 0.85;
    ledMats[1].emissiveIntensity = line < LINES ? (inLine < 0.7 ? 0.9 : 0.28) : 0.32;
    ledMats[2].emissiveIntensity = 0;
  };

  // Camera: low macro gliding across the stainless bail bar & carriage, rising cleanly to frame the full alert
  const pose = (f: number): Sc05CameraPose => {
    const p = smooth(8, 184, f);
    const posv: [number, number, number] = [
      THREE.MathUtils.lerp(0.42, 0.15, p),
      THREE.MathUtils.lerp(0.22, 0.44, p),
      THREE.MathUtils.lerp(0.38, 0.44, p),
    ];
    const tgt: [number, number, number] = [
      THREE.MathUtils.lerp(0.02, 0.0, p),
      THREE.MathUtils.lerp(H + 0.045, H + 0.165, p),
      THREE.MathUtils.lerp(0.0, -0.045, p),
    ];
    return {
      position: posv,
      target: tgt,
      fov: THREE.MathUtils.lerp(27, 32, p),
      focusDistance: Math.hypot(posv[0] - tgt[0], posv[1] - tgt[1], posv[2] - tgt[2]),
      focusRange: 0.16,
      bokehScale: 1.25,
      lampPos: [-0.22, 1.24, -0.14],
      lampTarget: [0, 0, 0],
      lampIntensityMul: 0,
    };
  };

  group.visible = false;
  return { group, update, pose, dispose: () => disposables.forEach((d) => d.dispose()) };
}
