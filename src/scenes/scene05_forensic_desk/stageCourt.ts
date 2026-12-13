import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Sc05CameraPose } from './timeline';
import type { Sc05Textures } from './textures';
import type { Sc05Stage } from './stages';
import { loadPbrSet, loadPbrLegacySet } from './pbrAssets';

/**
 * Shot 10: Pune District Magistrate Court corridor (Shivajinagar JMFC) — polished blue-grey
 * Kota stone floor, weathered cream limewash above a molded teak dado rail & dark green oil-paint
 * dado, recessed mullioned barred corridor windows streaming overcast Pune daylight, exposed white
 * PVC electrical conduits & Bakelite switchboxes, vintage 3-blade ceiling fans, T8 fluorescent
 * tube battens, slatted teak waiting benches, paneled courtroom double-door with bilingual plaque,
 * and a museum-grade teak/emerald-baize notice board holding curled cause lists & both verdict slips.
 */

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const hash = (n: number) => {
  const s = Math.sin(n * 59.17 + 11.43) * 43758.5453;
  return s - Math.floor(s);
};

function makeKotaFloorTex(aniso: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 1024;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#384443';
  c.fillRect(0, 0, 1024, 1024);

  const tiles = 6;
  const step = 1024 / tiles;
  for (let gy = 0; gy < tiles; gy++) {
    for (let gx = 0; gx < tiles; gx++) {
      const s = gy * 13 + gx * 7 + 5;
      const base = 70 + Math.floor(hash(s) * 26);
      const r = base - 5;
      const g = base + 5;
      const b = base + 2;
      c.fillStyle = `rgb(${r},${g},${b})`;
      c.fillRect(gx * step + 2, gy * step + 2, step - 4, step - 4);
      // Natural Kota limestone mineral veins & subtle foot-polish patches
      for (let v = 0; v < 5; v++) {
        c.fillStyle = v % 2 === 0 ? 'rgba(215,228,224,0.06)' : 'rgba(20,28,26,0.08)';
        c.beginPath();
        c.ellipse(
          gx * step + 20 + hash(s + v * 3.1) * (step - 40),
          gy * step + 20 + hash(s + v * 5.7) * (step - 40),
          18 + hash(s + v) * 38,
          10 + hash(s + v * 2) * 22,
          hash(s + v * 4) * Math.PI,
          0,
          Math.PI * 2,
        );
        c.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.4, 5.2);
  tex.anisotropy = Math.min(8, aniso);
  return tex;
}

function makeCauseListTex(pageNum: number, aniso: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 480;
  cv.height = 660;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#e7e1d4';
  c.fillRect(0, 0, 480, 660);
  // Subtle paper aging edge
  c.strokeStyle = 'rgba(120,108,88,0.28)';
  c.lineWidth = 6;
  c.strokeRect(3, 3, 474, 654);

  // Clean top 54px margin so brass drawing pin NEVER overlaps header text!
  c.fillStyle = '#1b1d22';
  c.font = '700 22px Georgia, serif';
  c.textAlign = 'center';
  c.fillText('DAILY CAUSE LIST', 240, 76);
  c.font = '600 13px Georgia, serif';
  c.fillStyle = '#363940';
  c.fillText('COURT OF THE JUDICIAL MAGISTRATE FIRST CLASS, PUNE', 240, 100);
  c.fillStyle = '#1f2228';
  c.fillRect(36, 114, 408, 2);

  c.font = '700 12px "IBM Plex Mono", monospace';
  c.textAlign = 'left';
  c.fillText(`COURT HALL NO. 4     SHEET ${pageNum}     15 APR 2023`, 38, 134);
  c.fillStyle = 'rgba(30,32,38,0.35)';
  c.fillRect(36, 142, 408, 1);

  const cases = [
    'RCC/4118/2018  STATE (CYBER PS) vs. ACCUSED 1-11',
    'RCC/2904/2019  STATE vs. SHINDE & ORS (IPC 420)',
    'SCC/1822/2020  COSMOS CO-OP BANK — RECOVERY',
    'RCC/0874/2021  STATE vs. PATIL (IT ACT 66C/D)',
    'CRI/3109/2021  BAIL APPLICATION — ORDER',
    'RCC/1192/2022  STATE vs. DESHMUKH (EVIDENCE)',
    'SCC/4401/2022  NI ACT SEC. 138 — ARGUMENT',
    'RCC/0642/2023  CYBER CELL PUNE — REMAND',
    'RCC/4118/2018  FINAL JUDGMENT & SENTENCE',
    'MISC/128/2023  PROPERTY RETURN ORDER (HK)',
  ];
  c.font = '500 11.5px "IBM Plex Mono", monospace';
  for (let i = 0; i < 20; i++) {
    const y = 164 + i * 22;
    c.fillStyle = '#252930';
    const row = cases[(i + pageNum * 3) % cases.length];
    c.fillText(`${String(i + 1).padStart(2, '0')}.  ${row}`, 36, y);
    c.fillStyle = 'rgba(40,42,48,0.16)';
    c.fillRect(36, y + 6, 408, 1);
  }

  // Authentic violet circular court clerk seal bottom-right
  c.save();
  c.translate(382, 588);
  c.strokeStyle = 'rgba(72, 54, 132, 0.55)';
  c.lineWidth = 2.5;
  c.beginPath();
  c.arc(0, 0, 34, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  c.arc(0, 0, 26, 0, Math.PI * 2);
  c.stroke();
  c.fillStyle = 'rgba(72, 54, 132, 0.58)';
  c.font = '700 8px Arial, sans-serif';
  c.textAlign = 'center';
  c.fillText('JMFC PUNE', 0, 3);
  c.restore();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, aniso);
  return tex;
}

function makeCurledSheetGeo(w: number, h: number, curl: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(w, h, 8, 10);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Pinned near top center (y = +h/2): bottom corners curl gently forward off the baize
    const dy = Math.max(0, (h * 0.42 - y) / h);
    const dx = Math.abs(x) / (w * 0.5);
    const lift = dy * dy * curl * (0.45 + 0.55 * dx);
    pos.setZ(i, lift);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildCourtCorridorStage(
  textures: Sc05Textures,
  aniso: number,
): Sc05Stage {
  const verdictLeftTex = textures.verdictSlip1Tex;
  const verdictRightTex = textures.verdictSlip2Tex;
  const paperBump = textures.paperFiberBumpTex;
  const group = new THREE.Group();
  group.name = 'SC05_Stage_Court_Corridor';
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);
  const add = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    cast = true,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // ==================== 1. SHARED PBR MATERIALS ====================
  const wallPbr = loadPbrSet('plastered_wall', 4.5, 1.4, aniso, track);
  const woodPbr = loadPbrSet('dark_wood', 1.8, 1.2, aniso, track);
  const granitePbr = loadPbrLegacySet('granite_tile_03', 1.6, 5.5, aniso, track);
  const linenPbr = loadPbrLegacySet('rough_linen', 3.0, 2.2, aniso, track);

  const floorMat = track(new THREE.MeshStandardMaterial({
    map: track(makeKotaFloorTex(aniso)),
    normalMap: granitePbr.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: granitePbr.roughnessMap,
    roughness: 0.38,
  }));
  const upperWallMat = track(new THREE.MeshStandardMaterial({
    map: wallPbr.map,
    normalMap: wallPbr.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: wallPbr.roughnessMap,
    color: '#d4c6ae', // weathered Pune court limewash cream-ochre
    roughness: 0.9,
  }));
  const dadoMat = track(new THREE.MeshStandardMaterial({
    normalMap: wallPbr.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: wallPbr.roughnessMap,
    color: '#214734', // institutional Indian court dark green oil-paint dado
    roughness: 0.44,
  }));
  const ceilingMat = track(new THREE.MeshStandardMaterial({
    normalMap: wallPbr.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    color: '#b4afa4',
    roughness: 0.92,
  }));
  const teakMat = track(new THREE.MeshStandardMaterial({
    map: woodPbr.map,
    normalMap: woodPbr.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: woodPbr.roughnessMap,
    color: '#784e32',
    roughness: 0.56,
  }));
  const darkWoodMat = track(new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.62 }));
  const pvcMat = track(new THREE.MeshStandardMaterial({ color: '#d6d2c8', roughness: 0.52 }));
  const ironMat = track(new THREE.MeshStandardMaterial({ color: '#24272b', metalness: 0.72, roughness: 0.48 }));
  const brassMat = track(new THREE.MeshStandardMaterial({ color: '#caa55b', metalness: 0.88, roughness: 0.25 }));

  // ==================== 2. CORRIDOR SHELL, REAL RECESSED WINDOWS & CEILING BEAMS ====================
  const W = 3.2;
  const H = 3.55;
  const L = 16.5;
  const Z_CENTER = -1.2;
  const DADO_H = 1.24;

  // Kota stone floor
  const floor = add(group, track(new THREE.PlaneGeometry(W, L)), floorMat, 0, 0, Z_CENTER, false);
  floor.rotation.x = -Math.PI / 2;

  // Ceiling + protruding concrete beams every 3.4m
  const ceil = add(group, track(new THREE.PlaneGeometry(W, L)), ceilingMat, 0, H, Z_CENTER, false);
  ceil.rotation.x = Math.PI / 2;
  for (let bz = 5.4; bz >= -8.2; bz -= 3.4) {
    add(group, track(new THREE.BoxGeometry(W, 0.22, 0.24)), ceilingMat, 0, H - 0.11, bz, false);
  }

  // Right wall (solid): lower green oil-paint dado + upper limewash + teak chair rail + Kota skirting
  const rDado = add(group, track(new THREE.PlaneGeometry(L, DADO_H)), dadoMat, W / 2, DADO_H / 2, Z_CENTER, false);
  rDado.rotation.y = -Math.PI / 2;
  const rUpper = add(group, track(new THREE.PlaneGeometry(L, H - DADO_H)), upperWallMat, W / 2, DADO_H + (H - DADO_H) / 2, Z_CENTER, false);
  rUpper.rotation.y = -Math.PI / 2;
  add(group, track(new THREE.BoxGeometry(0.045, 0.065, L)), teakMat, W / 2 - 0.02, DADO_H, Z_CENTER, false);
  add(group, track(new THREE.BoxGeometry(0.03, 0.12, L)), ironMat, W / 2 - 0.015, 0.06, Z_CENTER, false);

  // Surface-mounted PVC electrical conduit & cream Bakelite switchbox on right wall (iconic Indian court detail!)
  add(group, track(new THREE.CylinderGeometry(0.011, 0.011, L, 8)), pvcMat, W / 2 - 0.018, H - 0.36, Z_CENTER, false).rotation.x = Math.PI / 2;
  add(group, track(new THREE.CylinderGeometry(0.01, 0.01, 1.8, 8)), pvcMat, W / 2 - 0.018, H - 1.26, -5.8, false);
  add(group, track(new RoundedBoxGeometry(0.035, 0.18, 0.14, 2, 0.005)), pvcMat, W / 2 - 0.02, 1.48, -5.8, false);

  // Left wall: lower green dado continuous + upper wall piers alternating with 3 REAL recessed grilled windows!
  const lDado = add(group, track(new THREE.PlaneGeometry(L, DADO_H)), dadoMat, -W / 2, DADO_H / 2, Z_CENTER, false);
  lDado.rotation.y = Math.PI / 2;
  add(group, track(new THREE.BoxGeometry(0.045, 0.065, L)), teakMat, -W / 2 + 0.02, DADO_H, Z_CENTER, false);
  add(group, track(new THREE.BoxGeometry(0.03, 0.12, L)), ironMat, -W / 2 + 0.015, 0.06, Z_CENTER, false);

  // Build upper left wall with 3 true window bays (z = 2.6, -1.2, -5.0, each 1.45m wide, y = 1.28..2.76m)
  const winCenters = [2.6, -1.2, -5.0];
  const winW = 1.48, winBot = 1.28, winTop = 2.78;
  // Upper lintel header strip running full corridor length above windows
  const lHeader = add(group, track(new THREE.PlaneGeometry(L, H - winTop)), upperWallMat, -W / 2, winTop + (H - winTop) / 2, Z_CENTER, false);
  lHeader.rotation.y = Math.PI / 2;
  // Wall piers between and outside windows
  const pierSpans: [number, number][] = [
    [7.05, 3.34],
    [1.86, -0.46],
    [-1.94, -4.26],
    [-5.74, -9.45],
  ];
  for (const [zA, zB] of pierSpans) {
    const pw = Math.abs(zA - zB);
    const pMesh = add(group, track(new THREE.PlaneGeometry(pw, winTop - DADO_H)), upperWallMat, -W / 2, DADO_H + (winTop - DADO_H) / 2, (zA + zB) / 2, false);
    pMesh.rotation.y = Math.PI / 2;
  }

  // Recessed mullioned barred windows + bright overcast Pune daylight backing panes
  const skyPaneMat = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 1.55, 1.65) }));
  for (const wz of winCenters) {
    const wx = -W / 2;
    // Deep recessed plaster sill & jambs (0.24m wall thickness!)
    add(group, track(new THREE.BoxGeometry(0.28, 0.06, winW + 0.08)), upperWallMat, wx - 0.12, winBot, wz, false);
    add(group, track(new THREE.BoxGeometry(0.28, 0.06, winW + 0.08)), upperWallMat, wx - 0.12, winTop, wz, false);
    add(group, track(new THREE.BoxGeometry(0.28, winTop - winBot, 0.06)), upperWallMat, wx - 0.12, (winBot + winTop) / 2, wz - winW / 2, false);
    add(group, track(new THREE.BoxGeometry(0.28, winTop - winBot, 0.06)), upperWallMat, wx - 0.12, (winBot + winTop) / 2, wz + winW / 2, false);
    // Teak inner window frame & central vertical mullion + horizontal transom
    add(group, track(new THREE.BoxGeometry(0.06, winTop - winBot, 0.06)), teakMat, wx - 0.14, (winBot + winTop) / 2, wz, false);
    add(group, track(new THREE.BoxGeometry(0.06, 0.055, winW)), teakMat, wx - 0.14, winBot + 0.96, wz, false);
    // Iron vertical security grille bars (authentic Indian court corridor!)
    for (let g = -3; g <= 3; g++) {
      add(group, track(new THREE.CylinderGeometry(0.007, 0.007, winTop - winBot - 0.06, 6)), ironMat, wx - 0.19, (winBot + winTop) / 2, wz + g * 0.2, false);
    }
    // Overcast Pune afternoon daylight backing glass
    const pane = add(group, track(new THREE.PlaneGeometry(winW - 0.04, winTop - winBot - 0.04)), skyPaneMat, wx - 0.24, (winBot + winTop) / 2, wz, false);
    pane.rotation.y = Math.PI / 2;
  }

  // ==================== 3. FAR END WALL, PANELED COURTROOM DOUBLE-DOOR & BILINGUAL PLAQUE ====================
  const END_Z = -8.8;
  add(group, track(new THREE.PlaneGeometry(W, DADO_H)), dadoMat, 0, DADO_H / 2, END_Z, false);
  add(group, track(new THREE.PlaneGeometry(W, H - DADO_H)), upperWallMat, 0, DADO_H + (H - DADO_H) / 2, END_Z, false);
  add(group, track(new THREE.BoxGeometry(W, 0.065, 0.045)), teakMat, 0, DADO_H, END_Z + 0.02, false);

  // Teak door architrave frame + double paneled courtroom doors + brass handles + overhead fanlight
  add(group, track(new THREE.BoxGeometry(1.48, 2.38, 0.12)), darkWoodMat, 0, 1.19, END_Z + 0.04);
  for (const sx of [-0.33, 0.33]) {
    add(group, track(new RoundedBoxGeometry(0.62, 2.24, 0.06, 2, 0.008)), teakMat, sx, 1.12, END_Z + 0.08);
    // Raised bevel door panels (upper + lower)
    add(group, track(new RoundedBoxGeometry(0.44, 0.84, 0.02, 2, 0.006)), darkWoodMat, sx, 1.62, END_Z + 0.115);
    add(group, track(new RoundedBoxGeometry(0.44, 0.72, 0.02, 2, 0.006)), darkWoodMat, sx, 0.66, END_Z + 0.115);
    // Brass push plate + pull handle
    add(group, track(new THREE.BoxGeometry(0.075, 0.26, 0.006)), brassMat, sx * 0.28, 1.08, END_Z + 0.118, false);
    add(group, track(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 10)), brassMat, sx * 0.28, 1.08, END_Z + 0.142, false);
  }
  // Louvered warm-lit courtroom fanlight transom above door
  const transomMat = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 0.8, 0.65) }));
  add(group, track(new THREE.BoxGeometry(1.48, 0.42, 0.1)), darkWoodMat, 0, 2.58, END_Z + 0.04, false);
  add(group, track(new THREE.PlaneGeometry(1.32, 0.3)), transomMat, 0, 2.58, END_Z + 0.095, false);

  // Bilingual teak-framed Court Hall plaque above transom
  const signCv = document.createElement('canvas');
  signCv.width = 640;
  signCv.height = 176;
  const sx = signCv.getContext('2d')!;
  sx.fillStyle = '#151c24';
  sx.fillRect(0, 0, 640, 176);
  sx.strokeStyle = '#c8a65e';
  sx.lineWidth = 6;
  sx.strokeRect(10, 10, 620, 156);
  sx.fillStyle = '#f2ece0';
  sx.font = '700 46px "Nirmala UI", "Noto Sans Devanagari", sans-serif';
  sx.textAlign = 'center';
  sx.fillText('न्यायालय कक्ष क्र. ४', 320, 74);
  sx.font = '700 32px "IBM Plex Sans", Arial, sans-serif';
  sx.fillStyle = '#d8c28c';
  sx.fillText('COURT HALL NO. 4', 320, 132);
  const signMat = track(new THREE.MeshStandardMaterial({ map: track(new THREE.CanvasTexture(signCv)), roughness: 0.45 }));
  add(group, track(new THREE.BoxGeometry(1.12, 0.31, 0.035)), darkWoodMat, 0, 3.04, END_Z + 0.04, false);
  add(group, track(new THREE.PlaneGeometry(1.06, 0.27)), signMat, 0, 3.04, END_Z + 0.06, false);

  // ==================== 4. SLATTED TEAK COURTROOM WAITING BENCHES ====================
  const addBench = (z: number) => {
    const b = new THREE.Group();
    b.position.set(-W / 2 + 0.34, 0, z);
    // 3 dark-wood/iron side & center bench standards
    for (const lz of [-0.74, 0, 0.74]) {
      add(b, track(new THREE.BoxGeometry(0.46, 0.44, 0.055)), darkWoodMat, 0, 0.22, lz);
      add(b, track(new THREE.BoxGeometry(0.055, 0.56, 0.055)), darkWoodMat, -0.2, 0.68, lz);
    }
    // 4 slatted teak seat planks
    for (let s = 0; s < 4; s++) {
      add(b, track(new RoundedBoxGeometry(0.095, 0.032, 1.72, 2, 0.006)), teakMat, -0.15 + s * 0.11, 0.455, 0);
    }
    // 3 slatted teak backrest planks
    for (let r = 0; r < 3; r++) {
      add(b, track(new RoundedBoxGeometry(0.028, 0.11, 1.72, 2, 0.005)), teakMat, -0.17, 0.62 + r * 0.145, 0);
    }
    // Under-seat stretcher rail
    add(b, track(new THREE.BoxGeometry(0.05, 0.06, 1.54)), darkWoodMat, 0, 0.16, 0);
    group.add(b);
  };
  addBench(-3.1);
  addBench(0.75);

  // ==================== 5. VINTAGE 3-BLADE CEILING FANS & T8 TUBE LIGHTS ====================
  const fans: THREE.Group[] = [];
  const fanBrown = track(new THREE.MeshStandardMaterial({ color: '#4d3629', roughness: 0.44, metalness: 0.35 }));
  for (const fz of [0.8, -5.2]) {
    // Ceiling canopy rose & downrod
    add(group, track(new THREE.CylinderGeometry(0.075, 0.04, 0.07, 16)), fanBrown, 0, H - 0.035, fz, false);
    add(group, track(new THREE.CylinderGeometry(0.012, 0.012, 0.64, 10)), fanBrown, 0, H - 0.36, fz, false);

    const fanRotor = new THREE.Group();
    fanRotor.position.set(0, H - 0.72, fz);
    // Motor drum + gold pinstripe trim ring
    add(fanRotor, track(new THREE.CylinderGeometry(0.115, 0.115, 0.065, 22)), fanBrown, 0, 0, 0, false);
    add(fanRotor, track(new THREE.CylinderGeometry(0.118, 0.118, 0.01, 22)), brassMat, 0, 0, 0, false);
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI * 2) / 3;
      const arm = new THREE.Group();
      arm.rotation.y = a;
      // Stamped blade shank + slightly pitched tapered blade
      add(arm, track(new THREE.BoxGeometry(0.14, 0.01, 0.04)), brassMat, 0.14, 0, 0, false);
      const blade = add(arm, track(new RoundedBoxGeometry(0.52, 0.008, 0.125, 2, 0.003)), fanBrown, 0.4, 0, 0, false);
      blade.rotation.x = 0.14;
      fanRotor.add(arm);
    }
    group.add(fanRotor);
    fans.push(fanRotor);
  }

  // Detailed white-enamel T8 fluorescent tube-light battens mounted along right upper wall
  const battenMat = track(new THREE.MeshStandardMaterial({ color: '#dcdad2', roughness: 0.5 }));
  const tubeMats: THREE.MeshBasicMaterial[] = [];
  const tubeLights: THREE.PointLight[] = [];
  for (const tz of [1.6, -1.6, -5.4]) {
    add(group, track(new THREE.BoxGeometry(0.055, 0.05, 1.24)), battenMat, W / 2 - 0.04, H - 0.28, tz, false);
    // Plastic end-cap tombstones
    for (const ez of [-0.6, 0.6]) {
      add(group, track(new THREE.BoxGeometry(0.085, 0.055, 0.03)), battenMat, W / 2 - 0.06, H - 0.28, tz + ez, false);
    }
    const tm = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.55, 2.65) }));
    tubeMats.push(tm);
    const tube = add(group, track(new THREE.CylinderGeometry(0.016, 0.016, 1.18, 12)), tm, W / 2 - 0.085, H - 0.28, tz, false);
    tube.rotation.x = Math.PI / 2;

    const tl = new THREE.PointLight('#dcecf8', 9.5, 9.5, 2);
    tl.position.set(W / 2 - 0.42, H - 0.44, tz);
    group.add(tl);
    tubeLights.push(tl);
  }

  // ==================== 6. MUSEUM-GRADE TEAK & EMERALD BAIZE NOTICE BOARD ====================
  const BX = W / 2 - 0.025;
  const BY = 1.88; // bottom sits cleanly at y = 1.30m, right above the 1.24m teak dado rail!
  const BZ = -1.6;
  const BW = 1.62;
  const BH = 1.06;

  const board = new THREE.Group();
  board.position.set(BX, BY, BZ);
  board.rotation.y = -Math.PI / 2;
  group.add(board);

  // Textured woven emerald-green baize backing (reads unmistakably as rich felt, NOT black!)
  const baizeMat = track(new THREE.MeshStandardMaterial({
    color: '#1b4a32',
    normalMap: linenPbr.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: linenPbr.roughnessMap,
    roughness: 0.94,
  }));
  add(board, track(new THREE.BoxGeometry(BW, BH, 0.022)), baizeMat, 0, 0, 0, false);

  // Mitered beveled teak frame + brass corner brackets
  const fT = 0.052;
  add(board, track(new RoundedBoxGeometry(BW + fT * 2, fT, 0.048, 2, 0.008)), teakMat, 0, BH / 2 + fT / 2, 0.012);
  add(board, track(new RoundedBoxGeometry(BW + fT * 2, fT, 0.048, 2, 0.008)), teakMat, 0, -BH / 2 - fT / 2, 0.012);
  add(board, track(new RoundedBoxGeometry(fT, BH + fT * 2, 0.048, 2, 0.008)), teakMat, -BW / 2 - fT / 2, 0, 0.012);
  add(board, track(new RoundedBoxGeometry(fT, BH + fT * 2, 0.048, 2, 0.008)), teakMat, BW / 2 + fT / 2, 0, 0.012);
  for (const cx of [-1, 1]) {
    for (const cy of [-1, 1]) {
      add(board, track(new THREE.BoxGeometry(0.06, 0.06, 0.052)), brassMat, cx * (BW / 2 + fT * 0.5), cy * (BH / 2 + fT * 0.5), 0.013, false);
    }
  }

  // Subtle brass header plate centered on top frame bar
  const pinGeo = track(new THREE.CylinderGeometry(0.0075, 0.0055, 0.009, 14));
  const pinDomeGeo = track(new THREE.SphereGeometry(0.0075, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2));
  const pinNotice = (
    tex: THREE.Texture,
    x: number,
    y: number,
    w: number,
    h: number,
    rotZ: number,
    curl = 0.007,
    zOff = 0.014,
  ) => {
    const mat = track(new THREE.MeshStandardMaterial({
      map: tex,
      bumpMap: paperBump,
      bumpScale: 0.0007,
      roughness: 0.84,
      color: '#fbf9f4',
    }));
    const sheet = new THREE.Mesh(track(makeCurledSheetGeo(w, h, curl)), mat);
    sheet.position.set(x, y, zOff);
    sheet.rotation.z = rotZ;
    sheet.castShadow = true;
    sheet.receiveShadow = true;
    board.add(sheet);

    // Gleaming 3D brass drawing pin cleanly placed in the top 14mm margin (NEVER over text!)
    const pinY = y + h * 0.46;
    const pin = new THREE.Mesh(pinGeo, brassMat);
    pin.rotation.x = Math.PI / 2;
    pin.position.set(x - Math.sin(rotZ) * (h * 0.46), pinY, zOff + 0.004);
    pin.castShadow = true;
    board.add(pin);
    const dome = new THREE.Mesh(pinDomeGeo, brassMat);
    dome.rotation.x = Math.PI / 2;
    dome.position.set(pin.position.x, pin.position.y, zOff + 0.008);
    board.add(dome);
  };

  // 3 curled cause-list sheets on left half of the board
  pinNotice(track(makeCauseListTex(1, aniso)), -0.58, 0.14, 0.25, 0.35, 0.025, 0.008, 0.014);
  pinNotice(track(makeCauseListTex(2, aniso)), -0.34, 0.19, 0.25, 0.35, -0.02, 0.009, 0.016);
  pinNotice(track(makeCauseListTex(3, aniso)), -0.45, -0.22, 0.25, 0.35, 0.032, 0.01, 0.018);

  // Two HERO verdict notice slips on right half (well-spaced, bright & readable!)
  pinNotice(verdictLeftTex, 0.26, 0.22, 0.56, 0.30, 0.008, 0.006, 0.016);
  pinNotice(verdictRightTex, 0.30, -0.21, 0.56, 0.30, -0.012, 0.007, 0.016);

  // ==================== 7. CALIBRATED DAYLIGHT + FLUORESCENT CORRIDOR LIGHTING ====================
  // Slanted overcast Pune daylight streaming through the 3 recessed left-wall grilled windows!
  const winKey = new THREE.SpotLight('#d8e6f5', 38, 13, THREE.MathUtils.degToRad(62), 0.78, 2);
  winKey.position.set(-W / 2 - 0.65, 2.25, -1.2);
  winKey.target.position.set(W / 2 - 0.1, 1.35, -1.6);
  winKey.castShadow = true;
  winKey.shadow.mapSize.set(2048, 2048);
  winKey.shadow.bias = -0.00025;
  winKey.shadow.normalBias = 0.005;
  winKey.shadow.radius = 3.5;
  group.add(winKey, winKey.target);

  // Second soft daylight spill from foreground window onto benches & Kota floor
  const winNear = new THREE.SpotLight('#d2e2f2', 26, 10, THREE.MathUtils.degToRad(64), 0.82, 2);
  winNear.position.set(-W / 2 - 0.55, 2.2, 2.6);
  winNear.target.position.set(0.35, 0.2, 1.4);
  group.add(winNear, winNear.target);

  // Soft overhead notice-board reading key (ensures verdict slips & emerald baize read crisply!)
  const boardFill = new THREE.RectAreaLight('#eaf1f8', 2.4, 1.5, 0.55);
  boardFill.position.set(BX - 0.92, BY + 0.62, BZ);
  boardFill.lookAt(BX, BY, BZ);
  group.add(boardFill);

  // Natural architectural daylight bounce so plastered ceiling & green dado read with soft tones
  const hemi = new THREE.HemisphereLight('#c4d2e0', '#38443d', 0.65);
  group.add(hemi);

  // ==================== 8. ANIMATION & CAMERA CHOREOGRAPHY ====================
  const update = (f: number) => {
    const t = f / 24;
    for (let i = 0; i < fans.length; i++) {
      fans[i].rotation.y = t * (2.6 + i * 0.25);
    }
    // Subtle ballast hum on far rear tube light (authentic corridor atmosphere)
    const dip = Math.sin(f * 0.85) > 0.94 && Math.sin(f * 3.1) > 0.25 ? 0.52 : 1.0;
    tubeMats[2].color.setRGB(2.4 * dip, 2.55 * dip, 2.65 * dip);
    tubeLights[2].intensity = 9.5 * dip;
  };

  // Slow reverent glide down the Pune court corridor, then turning gently to frame the verdict board
  const pose = (f: number): Sc05CameraPose => {
    const glide = smooth(1, 118, f);
    const turn = smooth(94, 174, f);
    const pos: [number, number, number] = [
      THREE.MathUtils.lerp(-0.14, 0.24, glide) * (1 - turn) + (BX - 1.52) * turn,
      THREE.MathUtils.lerp(1.52, 1.62, glide) * (1 - turn) + (BY + 0.01) * turn,
      THREE.MathUtils.lerp(4.4, -0.35, glide) * (1 - turn) + (BZ + 0.08) * turn,
    ];
    const tgt: [number, number, number] = [
      THREE.MathUtils.lerp(0.02, 0.32, glide) * (1 - turn) + BX * turn,
      THREE.MathUtils.lerp(1.48, 1.62, glide) * (1 - turn) + BY * turn,
      THREE.MathUtils.lerp(-7.2, -4.6, glide) * (1 - turn) + (BZ - 0.08) * turn,
    ];
    return {
      position: pos,
      target: tgt,
      fov: THREE.MathUtils.lerp(44, 34, turn),
      focusDistance: Math.hypot(pos[0] - tgt[0], pos[1] - tgt[1], pos[2] - tgt[2]),
      focusRange: THREE.MathUtils.lerp(9.0, 0.65, turn),
      bokehScale: THREE.MathUtils.lerp(0.18, 0.72, turn),
      lampPos: [-0.22, 1.24, -0.14],
      lampTarget: [0, 0, 0],
      lampIntensityMul: 0,
    };
  };

  group.visible = false;
  return {
    group,
    scale: 'room',
    background: new THREE.Color('#20262a'),
    fog: new THREE.FogExp2('#1c2226', 0.026),
    update,
    pose,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
