import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Sc05CameraPose } from './timeline';
import type { Sc05Textures } from './textures';
import type { Sc05Stage } from './stages';
import { loadPbrSet, loadPbrLegacySet } from './pbrAssets';

/**
 * Shot 05: Heavy-duty Indian bank friction-feed note counter running ₹2000 notes at 16 notes/s
 * on a teak-laminate teller counter in front of a dimmed glass teller partition.
 *
 * Upgraded look-dev:
 *  - Broad-edge-first note feed (166 mm wide along X, 66 mm deep along Z) with zero clipping.
 *  - Twin rotating 12-blade star-wheel stacker impellers + ribbed rubber feed roller.
 *  - Subdivided curved fluttering ₹2000 banknotes with high-res guilloche, security thread & striated stack edges.
 *  - Custom vector 7-segment crimson LED counter (no missing system font) behind dark gloss acrylic bezel
 *    + backlit tactile keypad + strapped ₹2,00,000 currency brick stacks + teller counter environment.
 */

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const hash = (n: number) => {
  const s = Math.sin(n * 91.345 + 17.71) * 43758.5453;
  return s - Math.floor(s);
};

// Standard 7-segment bitmask: A(top), B(tr), C(br), D(bot), E(bl), F(tl), G(mid)
const SEG_DIGITS: Record<string, number> = {
  '0': 0b0111111,
  '1': 0b0000110,
  '2': 0b1011011,
  '3': 0b1001111,
  '4': 0b1100110,
  '5': 0b1101101,
  '6': 0b1111101,
  '7': 0b0000111,
  '8': 0b1111111,
  '9': 0b1101111,
  '-': 0b1000000,
  ' ': 0,
};

function drawSevenSegmentDigit(
  c: CanvasRenderingContext2D,
  ch: string,
  x: number,
  y: number,
  w: number,
  h: number,
  litColor: string,
  coreColor: string,
  ghostColor: string,
): void {
  const mask = SEG_DIGITS[ch] ?? 0;
  const t = Math.max(3, w * 0.17);
  const g = t * 0.24;
  const midY = y + h * 0.5;

  const hSeg = (sx: number, sy: number, sw: number, on: boolean) => {
    const ht = t * 0.52;
    c.beginPath();
    c.moveTo(sx + g, sy);
    c.lineTo(sx + g + ht, sy - ht);
    c.lineTo(sx + sw - g - ht, sy - ht);
    c.lineTo(sx + sw - g, sy);
    c.lineTo(sx + sw - g - ht, sy + ht);
    c.lineTo(sx + g + ht, sy + ht);
    c.closePath();
    c.fillStyle = on ? litColor : ghostColor;
    c.fill();
    if (on) {
      c.fillStyle = coreColor;
      c.fillRect(sx + g + ht * 1.1, sy - ht * 0.28, sw - 2 * g - ht * 2.2, ht * 0.56);
    }
  };

  const vSeg = (sx: number, sy: number, sh: number, on: boolean) => {
    const ht = t * 0.52;
    c.beginPath();
    c.moveTo(sx, sy + g);
    c.lineTo(sx + ht, sy + g + ht);
    c.lineTo(sx + ht, sy + sh - g - ht);
    c.lineTo(sx, sy + sh - g);
    c.lineTo(sx - ht, sy + sh - g - ht);
    c.lineTo(sx - ht, sy + g + ht);
    c.closePath();
    c.fillStyle = on ? litColor : ghostColor;
    c.fill();
    if (on) {
      c.fillStyle = coreColor;
      c.fillRect(sx - ht * 0.28, sy + g + ht * 1.1, ht * 0.56, sh - 2 * g - ht * 2.2);
    }
  };

  c.save();
  // Slight italic slant authentic to real bank LED modules
  c.transform(1, 0, -0.09, 1, x + h * 0.045, 0);
  hSeg(0, y + t * 0.55, w, Boolean(mask & 0b0000001)); // A
  vSeg(w - t * 0.55, y + t * 0.55, h * 0.5 - t * 0.55, Boolean(mask & 0b0000010)); // B
  vSeg(w - t * 0.55, midY, h * 0.5 - t * 0.55, Boolean(mask & 0b0000100)); // C
  hSeg(0, y + h - t * 0.55, w, Boolean(mask & 0b0001000)); // D
  vSeg(t * 0.55, midY, h * 0.5 - t * 0.55, Boolean(mask & 0b0010000)); // E
  vSeg(t * 0.55, y + t * 0.55, h * 0.5 - t * 0.55, Boolean(mask & 0b0100000)); // F
  hSeg(0, midY, w, Boolean(mask & 0b1000000)); // G
  c.restore();
}

function makeNoteTexture(aniso: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 408;
  const c = cv.getContext('2d')!;

  // Rich magenta-pink base paper with subtle cotton-rag tonal variation
  const bg = c.createLinearGradient(0, 0, 1024, 408);
  bg.addColorStop(0, '#ce76a2');
  bg.addColorStop(0.28, '#df9dc0');
  bg.addColorStop(0.55, '#d582ad');
  bg.addColorStop(0.84, '#e5b3cf');
  bg.addColorStop(1, '#c96f9c');
  c.fillStyle = bg;
  c.fillRect(0, 0, 1024, 408);

  // Subtle cotton paper grain
  for (let i = 0; i < 2400; i++) {
    const gx = hash(i * 1.13) * 1024;
    const gy = hash(i * 2.71) * 408;
    c.fillStyle = i % 2 === 0 ? 'rgba(255,245,250,0.06)' : 'rgba(90,25,58,0.05)';
    c.fillRect(gx, gy, 3 + hash(i) * 5, 1.2);
  }

  // Intricate dual-frequency guilloche lattice
  c.strokeStyle = 'rgba(118,28,74,0.22)';
  c.lineWidth = 1.1;
  for (let i = 0; i < 34; i++) {
    c.beginPath();
    for (let x = 22; x < 1002; x += 6) {
      const y = 204 + Math.sin(x * 0.022 + i * 0.24) * 135 + Math.cos(x * 0.058 - i * 0.19) * 34;
      if (x === 22) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
  }

  // Geometric rosette medallion (stylised archival artwork, no copyrighted portrait)
  c.save();
  c.translate(455, 212);
  c.strokeStyle = 'rgba(104,22,64,0.34)';
  c.lineWidth = 1.3;
  for (let k = 0; k < 24; k++) {
    c.rotate((Math.PI * 2) / 24);
    c.beginPath();
    c.ellipse(0, 52, 22, 54, 0, 0, Math.PI * 2);
    c.stroke();
  }
  c.restore();

  // Left white-tinted watermark oval panel
  c.fillStyle = 'rgba(248,236,242,0.72)';
  c.fillRect(108, 56, 224, 294);
  c.strokeStyle = 'rgba(130,36,84,0.28)';
  c.lineWidth = 2;
  c.strokeRect(108, 56, 224, 294);
  c.fillStyle = 'rgba(180,115,150,0.16)';
  c.beginPath();
  c.ellipse(220, 203, 62, 86, 0, 0, Math.PI * 2);
  c.fill();

  // Windowed metallic security thread (iconic vertical dashed silver-green foil strip)
  for (let sy = 14; sy < 394; sy += 26) {
    const sg = c.createLinearGradient(586, sy, 600, sy + 16);
    sg.addColorStop(0, '#5a786e');
    sg.addColorStop(0.5, '#d7f2e8');
    sg.addColorStop(1, '#3b574e');
    c.fillStyle = sg;
    c.fillRect(588, sy, 10, 17);
  }

  // Ornamental top & bottom micro-bands
  c.fillStyle = 'rgba(106,24,66,0.82)';
  c.fillRect(24, 20, 976, 10);
  c.fillRect(24, 378, 976, 10);
  c.strokeStyle = 'rgba(248,224,236,0.55)';
  c.lineWidth = 1.5;
  c.strokeRect(20, 16, 984, 376);

  // Bleed lines on left and right edges (tactile marks on ₹2000 note)
  c.fillStyle = 'rgba(92,18,56,0.78)';
  for (let b = 0; b < 7; b++) {
    c.fillRect(22, 118 + b * 24, 26, 7);
    c.fillRect(976, 118 + b * 24, 26, 7);
  }

  // Denomination typography & header
  c.fillStyle = '#5c143a';
  c.font = '700 22px "IBM Plex Sans", Arial, sans-serif';
  c.textAlign = 'center';
  c.fillText('RESERVE BANK OF INDIA', 560, 58);

  c.font = '800 94px "IBM Plex Sans", Arial, sans-serif';
  c.textAlign = 'right';
  c.fillStyle = '#541236';
  c.fillText('₹2000', 944, 152);

  c.font = '700 48px "Nirmala UI", "IBM Plex Sans", Arial, sans-serif';
  c.textAlign = 'left';
  c.fillStyle = '#6a1a44';
  c.fillText('२०००', 118, 104);

  // Subtle serial number & horizontal motif box
  c.font = '600 24px "IBM Plex Mono", monospace';
  c.fillStyle = '#47102c';
  c.fillText('7CM 482910', 640, 344);
  c.fillText('7CM 482910', 118, 342);

  // Right-side see-through register rectangle
  c.fillStyle = 'rgba(130,36,84,0.22)';
  c.fillRect(838, 224, 102, 74);
  c.strokeStyle = 'rgba(94,20,58,0.5)';
  c.lineWidth = 2;
  c.strokeRect(838, 224, 102, 74);
  c.font = '800 32px "IBM Plex Sans", Arial, sans-serif';
  c.fillStyle = '#541236';
  c.textAlign = 'center';
  c.fillText('2000', 889, 272);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, aniso);
  return tex;
}

function makeNoteEdgeTexture(aniso: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#d6b2c5';
  c.fillRect(0, 0, 256, 256);
  // Crisp paper-sheet striations so stacked bricks read as 100 thin paper sheets
  for (let y = 0; y < 256; y += 2) {
    const shade = 188 + Math.floor(hash(y * 3.7) * 44);
    const pink = Math.floor(shade * 0.85);
    c.fillStyle = `rgb(${shade},${pink},${Math.floor(shade * 0.92)})`;
    c.fillRect(0, y, 256, 1.4);
    if (y % 6 === 0) {
      c.fillStyle = 'rgba(72,28,50,0.28)';
      c.fillRect(0, y + 1, 256, 0.8);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, aniso);
  return tex;
}

function makeStrapTexture(aniso: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 128;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#ece6d8';
  c.fillRect(0, 0, 512, 128);
  c.fillStyle = '#9a2448';
  c.fillRect(0, 0, 512, 18);
  c.fillRect(0, 110, 512, 18);
  c.fillStyle = '#33121e';
  c.font = '700 32px "IBM Plex Mono", monospace';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('₹ 2,00,000  •  100 PCS', 256, 56);
  c.font = '600 18px "IBM Plex Sans", Arial, sans-serif';
  c.fillStyle = '#6c4252';
  c.fillText('CASH BRANCH VERIFIED', 256, 88);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, aniso);
  return tex;
}

function makeKeypadTexture(aniso: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 192;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#181a1e';
  c.fillRect(0, 0, 512, 192);
  const keys = [
    ['BATCH', 'ADD', 'UV/MG', 'MODE'],
    ['+10', '+1', 'CLR', 'START'],
  ];
  const kw = 110, kh = 68, gx = 14, gy = 18;
  for (let r = 0; r < 2; r++) {
    for (let col = 0; col < 4; col++) {
      const kx = 14 + col * (kw + gx);
      const ky = 20 + r * (kh + gy);
      const isStart = r === 1 && col === 3;
      const isClr = r === 1 && col === 2;
      c.fillStyle = isStart ? '#214534' : isClr ? '#4e2422' : '#2a2e35';
      c.beginPath();
      c.roundRect(kx, ky, kw, kh, 8);
      c.fill();
      c.strokeStyle = isStart ? '#458a68' : isClr ? '#8c3f3a' : '#434954';
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = '#dde2e8';
      c.font = '700 22px "IBM Plex Sans", Arial, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(keys[r][col], kx + kw / 2, ky + kh / 2 + 2);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, aniso);
  return tex;
}

function makeScrollSlipTexture(aniso: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 640;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#ebe5d8';
  c.fillRect(0, 0, 512, 640);
  c.strokeStyle = 'rgba(65,78,96,0.35)';
  c.lineWidth = 2;
  c.strokeRect(22, 22, 468, 596);
  c.fillStyle = '#202630';
  c.font = '700 22px "IBM Plex Mono", monospace';
  c.fillText('CASH SCROLL — VAULT LOG', 40, 62);
  c.font = '500 16px "IBM Plex Mono", monospace';
  c.fillStyle = '#4a525e';
  c.fillText('DATE: 11 AUG 2018    TELLER: 02', 40, 94);
  for (let r = 0; r < 14; r++) {
    const y = 132 + r * 32;
    c.fillStyle = r % 2 === 0 ? 'rgba(30,40,55,0.05)' : 'transparent';
    c.fillRect(36, y - 16, 440, 28);
    c.fillStyle = '#28303b';
    c.fillText(`TXN-${String(410 + r).padStart(4, '0')}   ₹2000 × 100   2,00,000`, 42, y + 4);
  }
  // Faint red teller verification stamp
  c.save();
  c.translate(340, 520);
  c.rotate(-0.18);
  c.strokeStyle = 'rgba(166,34,34,0.58)';
  c.lineWidth = 3;
  c.strokeRect(-90, -24, 180, 48);
  c.fillStyle = 'rgba(166,34,34,0.62)';
  c.font = '700 20px "IBM Plex Mono", monospace';
  c.textAlign = 'center';
  c.fillText('CASH VERIFIED', 0, 7);
  c.restore();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, aniso);
  return tex;
}

/** Create a curved fluttering note geometry that bends naturally along Z as the star-wheel flicks it. */
function updateFlutterNoteGeo(geo: THREE.PlaneGeometry, bend: number, flutter: number): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const noteH = 0.066;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    // Original plane is X in [-W/2, W/2], Y in [-H/2, H/2] lying in XY -> we map local Y to depth Z
    const u = (geo.attributes.uv as THREE.BufferAttribute).getY(i); // 0 (back edge) .. 1 (leading edge)
    const s = u - 0.5;
    const arch = Math.sin(u * Math.PI) * bend;
    const tipWhip = Math.pow(u, 2.2) * flutter;
    const cornerCurl = (x * x) * 0.65 * Math.abs(bend);
    pos.setZ(i, (0.5 - u) * noteH);
    pos.setY(i, arch + tipWhip + cornerCurl);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

export function buildCashCounterStage(_textures: Sc05Textures, aniso: number): Sc05Stage {
  const group = new THREE.Group();
  group.name = 'SC05_Stage_Cash_Counter';
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);
  const add = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material | THREE.Material[],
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

  // ==================== 1. BANK TELLER COUNTER & BACKGROUND ENVIRONMENT ====================
  const woodPbr = loadPbrSet('dark_wood', 2.4, 1.2, aniso, track);
  const wallPbr = loadPbrSet('plastered_wall', 3.0, 1.5, aniso, track);
  const metalPbr = loadPbrLegacySet('metal_plate_02', 2.0, 2.0, aniso, track);

  const counterMat = track(new THREE.MeshStandardMaterial({
    map: woodPbr.map,
    normalMap: woodPbr.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: woodPbr.roughnessMap,
    color: '#9b7b62',
    roughness: 0.72,
  }));
  const matDark = track(new THREE.MeshStandardMaterial({ color: '#1b1d21', roughness: 0.85 }));
  const brushedAlu = track(new THREE.MeshStandardMaterial({
    normalMap: metalPbr.normalMap,
    normalScale: new THREE.Vector2(0.25, 0.25),
    roughnessMap: metalPbr.roughnessMap,
    color: '#9a9fa8',
    metalness: 0.78,
    roughness: 0.34,
  }));
  const darkAnodized = track(new THREE.MeshStandardMaterial({
    color: '#23262c',
    metalness: 0.65,
    roughness: 0.42,
  }));

  // Main wooden teller counter top (surface at Y = 0)
  add(group, track(new THREE.BoxGeometry(2.8, 0.055, 1.15)), counterMat, 0, -0.0275, 0.04);
  // Front brushed aluminum bullnose trim strip
  add(group, track(new RoundedBoxGeometry(2.82, 0.048, 0.022, 2, 0.008)), brushedAlu, 0, -0.027, 0.62);
  // Thin dark anti-static rubber mat beneath the machine
  add(group, track(new RoundedBoxGeometry(0.46, 0.003, 0.38, 2, 0.001)), matDark, 0.0, 0.0015, 0.01, false);

  // Glass teller partition behind counter (z = -0.52m) so background reads as a real bank branch!
  const partZ = -0.52;
  add(group, track(new THREE.BoxGeometry(2.8, 0.14, 0.04)), darkAnodized, 0, 0.07, partZ);
  for (const px of [-0.95, -0.32, 0.36, 0.98]) {
    add(group, track(new THREE.BoxGeometry(0.036, 1.1, 0.036)), darkAnodized, px, 0.55, partZ);
  }
  add(group, track(new THREE.BoxGeometry(2.8, 0.04, 0.04)), darkAnodized, 0, 1.08, partZ);
  const glassMat = track(new THREE.MeshPhysicalMaterial({
    color: '#b8d0dc',
    roughness: 0.14,
    metalness: 0.05,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  }));
  glassMat.userData.photoreal = false;
  add(group, track(new THREE.PlaneGeometry(2.7, 0.94)), glassMat, 0, 0.61, partZ, false);
  // Brushed steel circular speak-through acoustic grille on glass
  const speakRing = add(group, track(new THREE.CylinderGeometry(0.058, 0.058, 0.014, 24)), brushedAlu, -0.04, 0.44, partZ + 0.004, false);
  speakRing.rotation.x = Math.PI / 2;

  // Dim rear bank hall wall & pillar behind glass (no black void!)
  const hallWallMat = track(new THREE.MeshStandardMaterial({
    map: wallPbr.map,
    normalMap: wallPbr.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: wallPbr.roughnessMap,
    color: '#6b675e',
    roughness: 0.9,
  }));
  add(group, track(new THREE.PlaneGeometry(5.2, 2.4)), hallWallMat, 0, 0.95, -1.75, false);
  // Warm wood wall Wainscot band in the bokeh background
  add(group, track(new THREE.BoxGeometry(5.2, 0.48, 0.06)), counterMat, 0, 0.24, -1.72, false);
  // Distant bank counter signage glow strip in bokeh
  const bokehGlowMat = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.15, 0.78) }));
  add(group, track(new THREE.PlaneGeometry(0.85, 0.045)), bokehGlowMat, -0.45, 0.98, -1.73, false);
  add(group, track(new THREE.PlaneGeometry(0.65, 0.045)), bokehGlowMat, 0.72, 0.98, -1.73, false);

  // ==================== 2. HERO COMPOSITE NOTE-COUNTING MACHINE ====================
  const machine = new THREE.Group();
  machine.position.set(-0.02, 0.003, 0.0);
  group.add(machine);

  const bodyMat = track(new THREE.MeshStandardMaterial({ color: '#aba69c', roughness: 0.56 }));
  const bodySideMat = track(new THREE.MeshStandardMaterial({ color: '#948f85', roughness: 0.62 }));
  const fasciaMat = track(new THREE.MeshStandardMaterial({ color: '#27292e', roughness: 0.44 }));
  const rubberMat = track(new THREE.MeshStandardMaterial({ color: '#17181b', roughness: 0.92 }));
  const chromeMat = track(new THREE.MeshStandardMaterial({ color: '#cfd4dc', metalness: 0.9, roughness: 0.2 }));

  // 4 rubber vibration feet raising chassis 6mm off mat
  for (const fx of [-0.115, 0.115]) {
    for (const fz of [-0.105, 0.105]) {
      add(machine, track(new THREE.CylinderGeometry(0.014, 0.016, 0.008, 16)), rubberMat, fx, 0.004, fz);
    }
  }

  // Lower dark plinth base
  add(machine, track(new RoundedBoxGeometry(0.285, 0.042, 0.268, 3, 0.008)), fasciaMat, 0, 0.028, 0.0);
  // Main left and right side cheeks (right cheek steps back at top-front to seat the angled console cleanly!)
  add(machine, track(new RoundedBoxGeometry(0.042, 0.185, 0.26, 3, 0.01)), bodyMat, -0.122, 0.128, -0.004);
  add(machine, track(new RoundedBoxGeometry(0.068, 0.195, 0.175, 3, 0.01)), bodyMat, 0.112, 0.132, -0.046);
  add(machine, track(new RoundedBoxGeometry(0.068, 0.066, 0.092, 3, 0.008)), bodyMat, 0.112, 0.068, 0.082);
  // Rear upper housing block (behind the front stacker pocket)
  add(machine, track(new RoundedBoxGeometry(0.23, 0.175, 0.152, 3, 0.01)), bodyMat, -0.01, 0.128, -0.058);
  // Angled upper top cowling over feed mechanism
  const cowl = add(machine, track(new RoundedBoxGeometry(0.215, 0.046, 0.11, 3, 0.008)), fasciaMat, -0.012, 0.205, -0.015);
  cowl.rotation.x = 0.22;

  // Satin metallic trim band across upper fascia
  add(machine, track(new RoundedBoxGeometry(0.288, 0.006, 0.01, 2, 0.002)), chromeMat, 0, 0.212, 0.056);

  // Side ventilation louver slats on right cheek
  for (let v = 0; v < 7; v++) {
    add(machine, track(new THREE.BoxGeometry(0.004, 0.005, 0.095)), rubberMat, 0.146, 0.072 + v * 0.014, -0.04, false);
  }

  // Rear hopper tray (sloped backplate + adjustable chrome side guides)
  const hopperBack = add(machine, track(new RoundedBoxGeometry(0.205, 0.008, 0.115, 2, 0.003)), fasciaMat, -0.012, 0.232, -0.118);
  hopperBack.rotation.x = -0.48;
  for (const gx of [-0.098, 0.074]) {
    const guide = add(machine, track(new RoundedBoxGeometry(0.008, 0.048, 0.095, 2, 0.002)), bodySideMat, gx, 0.244, -0.11);
    guide.rotation.x = -0.32;
    add(machine, track(new THREE.CylinderGeometry(0.003, 0.003, 0.058, 10)), chromeMat, gx, 0.248, -0.085);
  }
  // Ribbed dark rubber feed roller visible at hopper throat
  const feedRoller = add(machine, track(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 18)), rubberMat, -0.012, 0.212, -0.052);
  feedRoller.rotation.z = Math.PI / 2;

  // Recessed front stacker pocket well (broad-edge along X: 0.184m wide!)
  const pocketBack = add(machine, track(new THREE.BoxGeometry(0.186, 0.125, 0.012)), fasciaMat, -0.012, 0.105, 0.018);
  pocketBack.rotation.x = -0.12;
  const pocketBed = add(machine, track(new RoundedBoxGeometry(0.186, 0.012, 0.105, 2, 0.003)), fasciaMat, -0.012, 0.046, 0.072);
  pocketBed.rotation.x = 0.09;
  // Twin translucent-smoked note stop fingers on the front lip of pocket
  for (const sx of [-0.052, 0.028]) {
    const finger = add(machine, track(new RoundedBoxGeometry(0.012, 0.038, 0.008, 2, 0.002)), chromeMat, sx, 0.064, 0.124);
    finger.rotation.x = -0.22;
  }

  // ---- Twin Rotating 12-Blade Star-Wheel Stacker Impellers (visible & spinning!) ----
  const starWheelShaft = new THREE.Group();
  starWheelShaft.position.set(-0.012, 0.126, 0.036);
  machine.add(starWheelShaft);
  const shaftMesh = add(starWheelShaft, track(new THREE.CylinderGeometry(0.0045, 0.0045, 0.17, 14)), chromeMat, 0, 0, 0);
  shaftMesh.rotation.z = Math.PI / 2;
  const bladeGeo = track(new THREE.BoxGeometry(0.007, 0.032, 0.0025));
  for (const wx of [-0.044, 0.044]) {
    const hub = add(starWheelShaft, track(new THREE.CylinderGeometry(0.013, 0.013, 0.014, 16)), rubberMat, wx, 0, 0);
    hub.rotation.z = Math.PI / 2;
    for (let b = 0; b < 12; b++) {
      const ang = (b / 12) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, rubberMat);
      blade.position.set(wx, Math.sin(ang) * 0.018, Math.cos(ang) * 0.018);
      blade.rotation.x = -ang + 0.42; // swept-back curved impeller pitch
      blade.castShadow = true;
      starWheelShaft.add(blade);
    }
  }

  // ---- Angled Front Control Console (Right Side Cheek — cleanly proud with zero clipping!) ----
  const consoleGroup = new THREE.Group();
  consoleGroup.position.set(0.112, 0.168, 0.092);
  consoleGroup.rotation.x = -0.62;
  consoleGroup.rotation.y = -0.06;
  machine.add(consoleGroup);

  add(consoleGroup, track(new RoundedBoxGeometry(0.094, 0.132, 0.024, 3, 0.005)), fasciaMat, 0, 0, -0.011);

  // Dynamic Vector 7-Segment LED Display Canvas
  const ledCv = document.createElement('canvas');
  ledCv.width = 512;
  ledCv.height = 240;
  const ledCtx = ledCv.getContext('2d')!;
  const ledTex = track(new THREE.CanvasTexture(ledCv));
  ledTex.colorSpace = THREE.SRGBColorSpace;
  ledTex.anisotropy = Math.min(8, aniso);

  const ledMat = track(new THREE.MeshStandardMaterial({
    color: '#060708',
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: ledTex,
    emissiveIntensity: 1.55,
    roughness: 0.18,
  }));
  ledMat.userData.photoreal = false;
  const ledPlane = add(consoleGroup, track(new THREE.PlaneGeometry(0.078, 0.044)), ledMat, 0, 0.032, 0.0022, false);
  ledPlane.receiveShadow = false;

  // Glossy smoked acrylic cover window over the 7-segment LED
  const acrylicCover = track(new THREE.MeshPhysicalMaterial({
    color: '#0a080a',
    roughness: 0.06,
    metalness: 0.0,
    transparent: true,
    opacity: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    depthWrite: false,
  }));
  acrylicCover.userData.photoreal = false;
  add(consoleGroup, track(new THREE.PlaneGeometry(0.082, 0.048)), acrylicCover, 0, 0.032, 0.0038, false);

  // Backlit tactile keypad panel below display
  const keyTex = track(makeKeypadTexture(aniso));
  const keyMat = track(new THREE.MeshStandardMaterial({
    map: keyTex,
    roughness: 0.52,
    emissiveMap: keyTex,
    emissive: new THREE.Color('#404c5c'),
    emissiveIntensity: 0.25,
  }));
  keyMat.userData.photoreal = false;
  add(consoleGroup, track(new THREE.PlaneGeometry(0.078, 0.036)), keyMat, 0, -0.022, 0.0024, false);

  // Rear molded black power cable curving off back of machine
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, 0.032, -0.132),
    new THREE.Vector3(-0.14, 0.018, -0.22),
    new THREE.Vector3(-0.26, 0.006, -0.32),
    new THREE.Vector3(-0.34, 0.005, -0.49),
  ]);
  add(machine, track(new THREE.TubeGeometry(cordCurve, 20, 0.0045, 8, false)), rubberMat, 0, 0, 0);

  // ==================== 3. ₹2000 BANKNOTES (PROPERLY ALIGNED + CURVED FLUTTER) ====================
  const noteW = 0.166; // broad edge along X!
  const noteH = 0.066; // short edge along Z!
  const noteTex = track(makeNoteTexture(aniso));
  const edgeTex = track(makeNoteEdgeTexture(aniso));
  const strapTex = track(makeStrapTexture(aniso));

  const noteMat = track(new THREE.MeshStandardMaterial({
    map: noteTex,
    roughness: 0.72,
    side: THREE.DoubleSide,
  }));
  const noteEdgeMat = track(new THREE.MeshStandardMaterial({
    map: edgeTex,
    roughness: 0.84,
  }));
  const strapMat = track(new THREE.MeshStandardMaterial({
    map: strapTex,
    roughness: 0.78,
  }));
  const stackMats = [noteEdgeMat, noteEdgeMat, noteMat, noteMat, noteEdgeMat, noteEdgeMat];

  // Top hopper stack (tilted cleanly into the feed roller, broad-edge along X!)
  const hopperStack = add(machine, track(new THREE.BoxGeometry(noteW, 0.032, noteH)), stackMats, -0.012, 0.238, -0.092);
  hopperStack.rotation.x = 0.56;

  // Growing output pocket stack (broad-edge along X — NO 90° CLIPPING!)
  const outStackGeo = track(new THREE.BoxGeometry(noteW, 1, noteH));
  const outStack = new THREE.Mesh(outStackGeo, stackMats);
  outStack.position.set(-0.012, 0.056, 0.072);
  outStack.rotation.x = 0.09;
  outStack.castShadow = true;
  outStack.receiveShadow = true;
  machine.add(outStack);

  // 7 subdivided curved banknotes whipping out of the star-wheel and slapping onto the pocket stack
  const FLY = 7;
  const flyGeos: THREE.PlaneGeometry[] = [];
  const flyNotes: THREE.Mesh[] = [];
  for (let i = 0; i < FLY; i++) {
    const fg = track(new THREE.PlaneGeometry(noteW, noteH, 2, 10));
    flyGeos.push(fg);
    const fm = new THREE.Mesh(fg, noteMat);
    fm.castShadow = true;
    fm.receiveShadow = true;
    machine.add(fm);
    flyNotes.push(fm);
  }

  // ==================== 4. COUNTER PROPS: STRAPPED ₹2,00,000 BUNDLES & TELLER CLUTTER ====================
  const addCashBrick = (x: number, y: number, z: number, rotY: number) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(x, y, z);
    bGroup.rotation.y = rotY;
    const brickH = 0.0135;
    add(bGroup, track(new THREE.BoxGeometry(noteW, brickH, noteH)), stackMats, 0, brickH / 2, 0);
    // Paper currency strap wrapped cleanly around center
    add(bGroup, track(new THREE.BoxGeometry(0.036, brickH + 0.0018, noteH + 0.0022)), strapMat, 0, brickH / 2, 0);
    group.add(bGroup);
  };
  // Stack of 3 strapped bundles on counter left (₹6,00,000 waiting/counted)
  addCashBrick(-0.33, 0.0, 0.06, 0.16);
  addCashBrick(-0.326, 0.014, 0.056, 0.11);
  addCashBrick(-0.334, 0.028, 0.062, 0.21);
  // Single angled bundle foreground-left
  addCashBrick(-0.27, 0.0, 0.19, -0.34);

  // Cash scroll ledger slip + blue ballpoint pen + wooden bank stamp on counter right
  const slipTex = track(makeScrollSlipTexture(aniso));
  const slipMat = track(new THREE.MeshStandardMaterial({ map: slipTex, roughness: 0.85 }));
  const slip = add(group, track(new THREE.PlaneGeometry(0.155, 0.195)), slipMat, 0.31, 0.0018, 0.11, false);
  slip.rotation.x = -Math.PI / 2;
  slip.rotation.z = -0.14;

  // Pen resting across slip
  const penMat = track(new THREE.MeshStandardMaterial({ color: '#1b3863', roughness: 0.35, metalness: 0.2 }));
  const pen = add(group, track(new THREE.CylinderGeometry(0.004, 0.004, 0.142, 12)), penMat, 0.26, 0.006, 0.15);
  pen.rotation.z = Math.PI / 2;
  pen.rotation.y = 0.42;

  // Traditional wooden handle rubber stamp + metal ink pad
  const stampWood = track(new THREE.MeshStandardMaterial({ color: '#5c3822', roughness: 0.65 }));
  add(group, track(new THREE.BoxGeometry(0.062, 0.012, 0.028)), stampWood, 0.36, 0.006, -0.05);
  add(group, track(new THREE.CylinderGeometry(0.009, 0.012, 0.055, 14)), stampWood, 0.36, 0.036, -0.05);
  add(group, track(new THREE.SphereGeometry(0.014, 14, 10)), stampWood, 0.36, 0.066, -0.05);
  add(group, track(new RoundedBoxGeometry(0.092, 0.016, 0.062, 2, 0.003)), darkAnodized, 0.39, 0.008, -0.14);

  // ==================== 5. DOCUMENTARY LOWER-THIRD CAPTION (HUD-LOCKED TO CAMERA) ====================
  const capCv = document.createElement('canvas');
  capCv.width = 1120;
  capCv.height = 176;
  const cx = capCv.getContext('2d')!;
  cx.clearRect(0, 0, 1120, 176);
  cx.fillStyle = 'rgba(8, 10, 14, 0.72)';
  cx.fillRect(0, 16, 1060, 146);
  cx.fillStyle = '#d9352c';
  cx.fillRect(0, 16, 8, 146);
  cx.fillStyle = '#f2ede4';
  cx.font = '700 66px "IBM Plex Mono", "DIN Alternate", Arial, sans-serif';
  cx.fillText('₹84.74 CRORE', 34, 86);
  cx.font = '500 28px "IBM Plex Sans", Arial, sans-serif';
  cx.fillStyle = 'rgba(226, 222, 214, 0.88)';
  cx.fillText('14,849 UNAUTHORISED ATM WITHDRAWALS  •  28 COUNTRIES', 34, 134);
  const capTex = track(new THREE.CanvasTexture(capCv));
  capTex.colorSpace = THREE.SRGBColorSpace;
  const capMat = track(new THREE.MeshBasicMaterial({ map: capTex, transparent: true, opacity: 0, depthTest: false }));
  const capPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(0.36, 0.056)), capMat);
  capPlane.renderOrder = 50;
  group.add(capPlane);

  // ==================== 6. CINEMA BANK COUNTER LIGHTING RIG ====================
  // Overhead cool-white bank tube softbox
  const bankTube = new THREE.RectAreaLight('#dce8f5', 6.5, 1.35, 0.42);
  bankTube.position.set(0.0, 0.92, 0.14);
  bankTube.lookAt(0, 0.08, 0.02);
  group.add(bankTube);

  // Warm-neutral raking key spotlight for crisp contact shadows across fluttering notes & counter
  const key = new THREE.SpotLight('#ffebd2', 6.2, 3.6, THREE.MathUtils.degToRad(48), 0.72, 2);
  key.position.set(0.55, 0.98, 0.58);
  key.target.position.set(-0.02, 0.1, 0.02);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.00025;
  key.shadow.normalBias = 0.004;
  key.shadow.radius = 3.5;
  group.add(key, key.target);

  // Soft cool rim light grazing left counter & bundles
  const rim = new THREE.SpotLight('#8eb4de', 2.8, 3.2, THREE.MathUtils.degToRad(52), 0.85, 2);
  rim.position.set(-0.72, 0.65, -0.35);
  rim.target.position.set(-0.08, 0.08, 0.04);
  group.add(rim, rim.target);

  // Warm crimson LED bounce glow onto the console bezel & right cheek
  const ledBounce = new THREE.PointLight('#ff301c', 0.18, 0.36, 2);
  ledBounce.position.set(0.11, 0.21, 0.16);
  group.add(ledBounce);

  // Ambient subtle bank-interior fill so dark rubber/steel never crushes to pure black
  const fill = new THREE.HemisphereLight('#8ca4c0', '#2b2019', 0.36);
  group.add(fill);

  // ==================== 7. DETERMINISTIC ANIMATION UPDATE ====================
  let lastCount = -1;
  const drawLed = (n: number) => {
    ledCtx.fillStyle = '#070506';
    ledCtx.fillRect(0, 0, 512, 240);
    // Subtle dark-red inner bezel border
    ledCtx.strokeStyle = 'rgba(180,45,35,0.28)';
    ledCtx.lineWidth = 3;
    ledCtx.strokeRect(10, 10, 492, 220);

    // Top status indicator labels
    ledCtx.font = '700 18px "IBM Plex Mono", monospace';
    ledCtx.fillStyle = '#4aff88';
    ledCtx.fillText('● AUTO', 24, 34);
    ledCtx.fillStyle = '#4aff88';
    ledCtx.fillText('● UV/MG', 132, 34);
    ledCtx.fillStyle = '#ffaa38';
    ledCtx.fillText('● BATCH 100', 260, 34);
    ledCtx.fillStyle = 'rgba(220,180,170,0.65)';
    ledCtx.fillText('INR', 442, 34);

    // Main 5-digit crimson 7-segment count (climbs toward 08474 / 14849 cadence)
    const str = String(n).padStart(5, '0').slice(-5);
    const dw = 68, dh = 114, gap = 16, startX = 48, startY = 64;
    for (let i = 0; i < 5; i++) {
      drawSevenSegmentDigit(
        ledCtx,
        str[i],
        startX + i * (dw + gap),
        startY,
        dw,
        dh,
        '#ff2a18',
        '#ffad85',
        'rgba(62, 12, 10, 0.38)',
      );
    }

    // Bottom secondary readout
    ledCtx.font = '600 20px "IBM Plex Mono", monospace';
    ledCtx.fillStyle = 'rgba(255, 118, 92, 0.82)';
    ledCtx.fillText('COUNTING  960 NOTES/MIN', 26, 214);
    ledCtx.fillStyle = '#4aff88';
    ledCtx.fillText('PCS', 444, 214);
    ledTex.needsUpdate = true;
  };

  const update = (f: number) => {
    const t = f / 24;
    const rate = 16; // notes per second
    const count = Math.floor(t * rate);
    if (count !== lastCount) {
      drawLed(14700 + count);
      lastCount = count;
    }

    // Rotate twin star-wheel impellers smoothly at counting cadence
    starWheelShaft.rotation.x = t * rate * ((Math.PI * 2) / 12);

    // Pocket stack grows from 12mm to 34mm over the shot
    const stackH = 0.012 + clamp01(f / 192) * 0.022;
    outStack.scale.y = stackH;
    outStack.position.y = 0.052 + stackH / 2;

    // Hopper stack depletes gently in reverse
    hopperStack.scale.y = 1.0 - clamp01(f / 192) * 0.38;

    // 7 curved banknotes whipping cleanly out of star-wheel onto the horizontal stack
    const topY = 0.054 + stackH;
    for (let i = 0; i < FLY; i++) {
      const ph = ((t * rate + i / FLY) % 1 + 1) % 1;
      const m = flyNotes[i];
      const easeOut = 1 - Math.pow(1 - ph, 2.2);
      const y = THREE.MathUtils.lerp(0.134, topY + 0.002, easeOut) + Math.sin(ph * Math.PI) * 0.022;
      const z = THREE.MathUtils.lerp(0.034, 0.072, ph);
      const bend = Math.sin(ph * Math.PI) * 0.014;
      const flutter = Math.sin(ph * Math.PI * 2.5 + i) * 0.006 * (1 - ph);
      updateFlutterNoteGeo(flyGeos[i], bend, flutter);
      m.position.set(-0.012 + (hash(i * 7.3 + Math.floor(t * rate)) - 0.5) * 0.003, y, z);
      m.rotation.set(THREE.MathUtils.lerp(-1.15, 0.09, easeOut), 0, (hash(i * 3.1) - 0.5) * 0.025);
    }
  };

  const afterCamera = (f: number, cam: THREE.Camera) => {
    const a = smooth(94, 114, f) * (1 - smooth(178, 192, f));
    capMat.opacity = a;
    capPlane.visible = a > 0.01;
    if (capPlane.visible) {
      cam.updateMatrixWorld();
      const d = 0.72;
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      capPlane.position
        .copy(cam.position)
        .addScaledVector(fwd, d)
        .addScaledVector(right, -0.155)
        .addScaledVector(up, -0.165);
      capPlane.quaternion.copy(cam.quaternion);
    }
  };

  // Cinema push-out: opens tight on fluttering ₹2000 notes + glowing crimson LED display,
  // then pulls back smoothly to reveal the full note counter, strapped bundles & bank teller glass.
  const pose = (f: number): Sc05CameraPose => {
    const p = smooth(12, 186, f);
    const pos: [number, number, number] = [
      THREE.MathUtils.lerp(0.16, -0.18, p),
      THREE.MathUtils.lerp(0.245, 0.285, p),
      THREE.MathUtils.lerp(0.39, 0.62, p),
    ];
    const tgt: [number, number, number] = [
      THREE.MathUtils.lerp(0.02, -0.01, p),
      THREE.MathUtils.lerp(0.135, 0.12, p),
      THREE.MathUtils.lerp(0.06, 0.03, p),
    ];
    return {
      position: pos,
      target: tgt,
      fov: THREE.MathUtils.lerp(31, 35, p),
      focusDistance: Math.hypot(pos[0] - tgt[0], pos[1] - tgt[1], pos[2] - tgt[2]),
      focusRange: THREE.MathUtils.lerp(0.14, 0.42, p),
      bokehScale: THREE.MathUtils.lerp(1.4, 0.75, p),
      lampPos: [-0.22, 1.24, -0.14],
      lampTarget: [0, 0, 0],
      lampIntensityMul: 0,
    };
  };

  group.visible = false;
  return {
    group,
    scale: 'table',
    background: new THREE.Color('#0c0f14'),
    fog: new THREE.FogExp2('#0c0f14', 0.26),
    update,
    afterCamera,
    pose,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
