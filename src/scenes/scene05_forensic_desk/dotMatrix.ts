import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Sc05CameraPose } from './timeline';

/**
 * Shot 02: the FBI "unlimited operation" alert (Fri 10 Aug 2018) coming off a 24-pin dot-matrix
 * printer on fanfold tractor paper, late at night in a dark back office. The printer is generic
 * (no brand) because no source says which bank printed the alert or how.
 *
 * Mechanics: the head carriage sweeps the line, then the platen indexes the paper up one line
 * (a hard step with a tiny overshoot), so the printed page climbs out of the top slot and curls
 * back over the paper bail. Deterministic in frameFloat.
 */

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

const PAGE_W = 0.255; // fanfold page incl. tractor margins (m), matches the 1600x2048 texture aspect
const PAGE_H = PAGE_W * (2048 / 1600);
const LINES = 17; // text lines on the texture (116 px pitch)
const LINE_FRAMES = 9; // one head sweep + index per printed line
const PRINT_START = 6;

export interface DotMatrixPrinter {
  group: THREE.Group;
  update: (frameFloat: number) => void;
  pose: (frameFloat: number) => Sc05CameraPose;
  dispose: () => void;
}

export function buildDotMatrixPrinter(pageTex: THREE.Texture, paperBump: THREE.Texture): DotMatrixPrinter {
  const group = new THREE.Group();
  group.name = 'SC05_DotMatrix_FBI_Alert';
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // --- desk, wall, fanfold box ---
  const desk = track(new THREE.MeshStandardMaterial({ color: '#3a3027', roughness: 0.62 }));
  add(track(new THREE.BoxGeometry(2.4, 0.04, 1.2)), desk, 0, -0.02, 0);
  const wall = track(new THREE.MeshStandardMaterial({ color: '#2a2c2f', roughness: 0.95 }));
  add(track(new THREE.PlaneGeometry(4, 2)), wall, 0, 1.0, -0.55);

  // --- printer body: warm-grey textured ABS, a darker top cover, smoked window over the head ---
  const W = 0.58, H = 0.15, D = 0.36;
  const abs = track(new THREE.MeshStandardMaterial({ color: '#8d8a82', roughness: 0.68 }));
  const absDark = track(new THREE.MeshStandardMaterial({ color: '#4a4945', roughness: 0.6 }));
  add(track(new RoundedBoxGeometry(W, H, D, 3, 0.018)), abs, 0, H / 2, 0);
  // stepped top cover (rear half) with the paper exit slot between cover and smoked window
  add(track(new RoundedBoxGeometry(W - 0.03, 0.03, 0.14, 2, 0.01)), absDark, 0, H + 0.012, -0.1);
  const smoke = track(new THREE.MeshPhysicalMaterial({ color: '#1a1c1f', roughness: 0.15, transmission: 0.0, transparent: true, opacity: 0.55 }));
  smoke.userData.photoreal = false;
  const win = add(track(new THREE.BoxGeometry(W - 0.06, 0.006, 0.12)), smoke, 0, H + 0.004, 0.06);
  win.castShadow = false;
  // platen knob (right side) and control panel with LEDs
  const knob = add(track(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 24)), absDark, W / 2 + 0.012, H * 0.62, -0.06);
  knob.rotation.z = Math.PI / 2;
  add(track(new RoundedBoxGeometry(0.12, 0.012, 0.05, 2, 0.004)), absDark, W / 2 - 0.09, H + 0.004, 0.14);
  const ledMats = ['#3fff6a', '#3fff6a', '#ffb23a'].map((c) =>
    track(new THREE.MeshStandardMaterial({ color: '#111', emissive: new THREE.Color(c), emissiveIntensity: 0 })),
  );
  ledMats.forEach((m, i) => {
    const l = add(track(new THREE.CylinderGeometry(0.0016, 0.0016, 0.002, 12)), m, W / 2 - 0.125 + i * 0.022, H + 0.011, 0.14);
    l.castShadow = false;
  });

  // print head carriage under the window (visible through the smoked acrylic)
  const head = add(track(new RoundedBoxGeometry(0.045, 0.03, 0.05, 2, 0.004)), absDark, 0, H - 0.012, 0.03);
  const ribbon = track(new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.9 }));
  add(track(new THREE.BoxGeometry(W - 0.08, 0.016, 0.03)), ribbon, 0, H - 0.02, 0.07);

  // --- fanfold paper rising from the slot and curling back over the bail ---
  const SEG = 70;
  const paperGeo = track(new THREE.PlaneGeometry(PAGE_W, 1, 1, SEG));
  const paperMat = track(new THREE.MeshStandardMaterial({
    map: pageTex,
    bumpMap: paperBump,
    bumpScale: 0.0009,
    roughness: 0.86,
    side: THREE.DoubleSide,
  }));
  paperMat.color.set('#f1efe9');
  const paper = new THREE.Mesh(paperGeo, paperMat);
  paper.castShadow = true;
  paper.receiveShadow = true;
  paper.frustumCulled = false;
  group.add(paper);
  const SLOT_Y = H + 0.028, SLOT_Z = -0.02;
  const pos = paperGeo.attributes.position as THREE.BufferAttribute;
  const uv = paperGeo.attributes.uv as THREE.BufferAttribute;
  const layoutPaper = (L: number) => {
    // centreline: straight up ~11 cm, then a soft backward roll of radius 9 cm
    const straight = 0.11, rad = 0.09;
    for (let i = 0; i <= SEG; i++) {
      const s = (i / SEG) * L; // distance from slot along the sheet
      let y: number, z: number, tilt: number;
      if (s <= straight) {
        y = SLOT_Y + s;
        z = SLOT_Z - s * 0.12;
        tilt = 0;
      } else {
        const a = (s - straight) / rad;
        y = SLOT_Y + straight + Math.sin(a) * rad;
        z = SLOT_Z - straight * 0.12 - (1 - Math.cos(a)) * rad;
        tilt = a;
      }
      void tilt;
      // PlaneGeometry rows: index row = SEG - i for the top-to-bottom order of vertices
      for (let k = 0; k < 2; k++) {
        const vi = (SEG - i) * 2 + k;
        pos.setY(vi, y);
        pos.setZ(vi, z);
        // free end (s=L) shows the page top (v=1); the slot shows the line being printed
        uv.setY(vi, 1 - (L - s) / PAGE_H);
      }
    }
    pos.needsUpdate = true;
    uv.needsUpdate = true;
    paperGeo.computeVertexNormals();
  };

  // --- lighting: monitor spill (cool, out of frame left), faint corridor tube light, printer LEDs ---
  const monitor = new THREE.RectAreaLight('#a9c4ff', 5.5, 0.5, 0.32);
  monitor.position.set(-0.75, 0.32, 0.25);
  monitor.lookAt(0, 0.18, 0);
  group.add(monitor);
  const monitorFace = new THREE.Mesh(track(new THREE.PlaneGeometry(0.5, 0.32)), track(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.68, 0.95) })));
  monitorFace.position.copy(monitor.position);
  monitorFace.lookAt(0, 0.18, 0);
  group.add(monitorFace);
  const tube = new THREE.SpotLight('#dfe8ef', 3.2, 4, THREE.MathUtils.degToRad(50), 0.9, 2);
  tube.position.set(0.5, 1.6, 0.6);
  tube.target.position.set(0, 0.15, 0);
  tube.castShadow = true;
  tube.shadow.mapSize.set(2048, 2048);
  tube.shadow.bias = -0.0002;
  tube.shadow.normalBias = 0.003;
  tube.shadow.radius = 4;
  group.add(tube, tube.target);
  const ledGlow = new THREE.PointLight('#5cff7a', 0.004, 0.12, 2);
  ledGlow.position.set(W / 2 - 0.1, H + 0.03, 0.16);
  group.add(ledGlow);

  const update = (f: number) => {
    const lineT = Math.max(0, f - PRINT_START) / LINE_FRAMES;
    const line = Math.min(LINES, Math.floor(lineT));
    const inLine = lineT - Math.floor(lineT);
    // paper index: hard step in the last 25% of each line cycle, 4% overshoot settle
    const step = line >= LINES ? 0 : smooth(0.75, 0.95, inLine) + 0.04 * Math.sin(Math.PI * clamp01((inLine - 0.95) / 0.05));
    const pitch = PAGE_H / LINES;
    const L = Math.min(PAGE_H, 0.02 + (line + step) * pitch);
    layoutPaper(L);
    // head sweeps left->right (bidirectional on odd lines) during the first 70% of each cycle
    const sweep = clamp01(inLine / 0.7);
    const dir = line % 2 === 0 ? sweep : 1 - sweep;
    head.position.x = line >= LINES ? 0.2 : THREE.MathUtils.lerp(-0.22, 0.22, dir);
    ledMats[0].emissiveIntensity = 0.7; // POWER
    ledMats[1].emissiveIntensity = line < LINES ? (inLine < 0.7 ? 0.7 : 0.25) : 0.25; // ON LINE flickers with data
    ledMats[2].emissiveIntensity = 0;
  };

  // Camera: low macro across the head/slot, rising with the paper to read the headline at the end
  const pose = (f: number): Sc05CameraPose => {
    const p = smooth(10, 185, f);
    const posv: [number, number, number] = [
      THREE.MathUtils.lerp(0.42, 0.16, p),
      THREE.MathUtils.lerp(0.2, 0.42, p),
      THREE.MathUtils.lerp(0.36, 0.36, p),
    ];
    const tgt: [number, number, number] = [
      THREE.MathUtils.lerp(0.02, 0.0, p),
      THREE.MathUtils.lerp(H + 0.03, H + 0.17, p),
      THREE.MathUtils.lerp(0.0, -0.05, p),
    ];
    return {
      position: posv,
      target: tgt,
      fov: THREE.MathUtils.lerp(26, 30, p),
      focusDistance: Math.hypot(posv[0] - tgt[0], posv[1] - tgt[1], posv[2] - tgt[2]),
      focusRange: 0.12,
      bokehScale: 1.4,
      lampPos: [-0.22, 1.24, -0.14],
      lampTarget: [0, 0, 0],
      lampIntensityMul: 0,
    };
  };

  group.visible = false;
  return { group, update, pose, dispose: () => disposables.forEach((d) => d.dispose()) };
}
