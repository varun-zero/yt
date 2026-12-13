import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Sc05CameraPose } from './timeline';
import type { Sc05Textures } from './textures';
import type { Sc05Stage } from './stages';
import { loadPbrSet } from './pbrAssets';

/**
 * Shot 07: 16-channel ATM CCTV DVR multiview across 16 cities where fraudulent withdrawals
 * occurred on Saturday 11 Aug 2018 (15:00-17:13 IST), switching at f150 to full-screen CH16 MUMBAI.
 *
 * Upgraded look-dev:
 *  - Multi-part silhouetted hooded human figure (tapered jacket torso, hood cowl, articulated upper/lower
 *    arms with bent elbows reaching toward PIN pad & cash dispenser, trousered legs, shoes, sling bag) —
 *    100% anonymous (zero faces), no bowling-pin capsule.
 *  - Detailed ATM vestibule: tiled floor + wear mat, composite Diebold/NCR-style ATM with backlit marquee,
 *    illuminated ATM UI screen canvas, recessed stainless PIN shield, green glowing MEEI card slot,
 *    dispensing cash shutter, split AC unit + conduit, framed notice poster, glass entrance door with
 *    frosted safety band & chrome pull bar, stainless waste bin with receipt slips.
 *  - Authentic per-city visual variety (wall tones, marquee colors, white-balance casts, transaction phases)
 *    and realistic 2018 H.264 DVR shader (subtle barrel fisheye, scanlines, blinking REC, clean OSD).
 */

interface CityFeed {
  city: string;
  utcOffMin: number;
  seed: number;
  wallCol: string;
  trimCol: string;
  bannerCol: string;
  bannerLabel: string;
  jacketCol: string;
  mirror: number;
  gradeTint: [number, number, number];
}

const CITIES: CityFeed[] = [
  { city: 'TORONTO', utcOffMin: -240, seed: 1, wallCol: '#c6c9ce', trimCol: '#48505a', bannerCol: '#a62a2a', bannerLabel: 'ATM 24H', jacketCol: '#1b1f26', mirror: 1, gradeTint: [0.95, 1.0, 1.05] },
  { city: 'LONDON', utcOffMin: 60, seed: 2, wallCol: '#cfc9be', trimCol: '#3f454e', bannerCol: '#1f4178', bannerLabel: 'CASH ZONE', jacketCol: '#242220', mirror: -1, gradeTint: [1.02, 1.0, 0.96] },
  { city: 'MOSCOW', utcOffMin: 180, seed: 3, wallCol: '#bac4bc', trimCol: '#3d4c42', bannerCol: '#1c6943', bannerLabel: 'БАНКОМАТ', jacketCol: '#1c2320', mirror: 1, gradeTint: [0.94, 1.03, 0.96] },
  { city: 'HONG KONG', utcOffMin: 480, seed: 4, wallCol: '#d2d4d8', trimCol: '#4d525a', bannerCol: '#b3282d', bannerLabel: 'ATM • 櫃員機', jacketCol: '#21252e', mirror: -1, gradeTint: [0.96, 1.0, 1.04] },
  { city: 'DUBAI', utcOffMin: 240, seed: 5, wallCol: '#d6cbb8', trimCol: '#5e5140', bannerCol: '#8a2b36', bannerLabel: 'ATM 24 HRS', jacketCol: '#1d1e22', mirror: 1, gradeTint: [1.05, 0.99, 0.92] },
  { city: 'ISTANBUL', utcOffMin: 180, seed: 6, wallCol: '#cbc2b4', trimCol: '#544a42', bannerCol: '#c44b24', bannerLabel: 'BANKAMATIK', jacketCol: '#262320', mirror: -1, gradeTint: [1.04, 0.98, 0.93] },
  { city: 'MADRID', utcOffMin: 120, seed: 7, wallCol: '#d0c6bc', trimCol: '#4d4845', bannerCol: '#b83227', bannerLabel: 'CAJERO 24H', jacketCol: '#1e2026', mirror: 1, gradeTint: [1.03, 0.99, 0.95] },
  { city: 'WARSAW', utcOffMin: 120, seed: 8, wallCol: '#c0c8d2', trimCol: '#414a56', bannerCol: '#23528c', bannerLabel: 'BANKOMAT', jacketCol: '#1c2028', mirror: -1, gradeTint: [0.94, 0.99, 1.06] },
  { city: 'BANGKOK', utcOffMin: 420, seed: 9, wallCol: '#c8c4cc', trimCol: '#4d4658', bannerCol: '#56307d', bannerLabel: 'ATM 24 HR', jacketCol: '#201e26', mirror: 1, gradeTint: [0.99, 0.98, 1.04] },
  { city: 'SINGAPORE', utcOffMin: 480, seed: 10, wallCol: '#d3d6da', trimCol: '#4a5058', bannerCol: '#be2d2d', bannerLabel: 'ATM EXPRESS', jacketCol: '#1b1d22', mirror: -1, gradeTint: [0.97, 1.01, 1.03] },
  { city: 'JAKARTA', utcOffMin: 420, seed: 11, wallCol: '#c8cac2', trimCol: '#494e46', bannerCol: '#1e5b96', bannerLabel: 'ATM TUNAI', jacketCol: '#222420', mirror: 1, gradeTint: [0.98, 1.02, 0.96] },
  { city: 'MANILA', utcOffMin: 480, seed: 12, wallCol: '#cac5be', trimCol: '#4a4742', bannerCol: '#244d8a', bannerLabel: '24/7 ATM', jacketCol: '#1d2129', mirror: -1, gradeTint: [1.01, 0.99, 0.97] },
  { city: 'TOKYO', utcOffMin: 540, seed: 13, wallCol: '#cfd5d2', trimCol: '#454f4a', bannerCol: '#206b4e', bannerLabel: 'ATM 24H', jacketCol: '#191d22', mirror: 1, gradeTint: [0.95, 1.02, 1.02] },
  { city: 'RIYADH', utcOffMin: 180, seed: 14, wallCol: '#d5cbb8', trimCol: '#584f40', bannerCol: '#1e6346', bannerLabel: 'ATM 24H', jacketCol: '#1f2024', mirror: -1, gradeTint: [1.05, 1.0, 0.93] },
  { city: 'FRANKFURT', utcOffMin: 120, seed: 15, wallCol: '#c6cbd0', trimCol: '#444b54', bannerCol: '#26598f', bannerLabel: 'GELDAUTOMAT', jacketCol: '#1c1f24', mirror: 1, gradeTint: [0.95, 1.0, 1.04] },
  { city: 'MUMBAI', utcOffMin: 330, seed: 16, wallCol: '#cdc6b8', trimCol: '#484a50', bannerCol: '#1e4b8c', bannerLabel: '24 HRS ATM', jacketCol: '#1d2026', mirror: -1, gradeTint: [0.99, 1.01, 0.98] },
];

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const pad2 = (n: number) => String(Math.floor(n)).padStart(2, '0');

function makeAtmScreenTex(aniso: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 192;
  const c = cv.getContext('2d')!;
  const bg = c.createLinearGradient(0, 0, 0, 192);
  bg.addColorStop(0, '#103572');
  bg.addColorStop(1, '#1d56a8');
  c.fillStyle = bg;
  c.fillRect(0, 0, 256, 192);
  c.fillStyle = '#e8eef8';
  c.fillRect(0, 0, 256, 28);
  c.fillStyle = '#123670';
  c.font = '700 13px Arial, sans-serif';
  c.fillText('ATM CASH WITHDRAWAL', 14, 19);
  // Menu boxes on sides
  c.fillStyle = 'rgba(255,255,255,0.18)';
  for (let r = 0; r < 3; r++) {
    c.fillRect(10, 48 + r * 40, 86, 26);
    c.fillRect(160, 48 + r * 40, 86, 26);
  }
  // Center status card
  c.fillStyle = '#eef5ff';
  c.fillRect(42, 68, 172, 66);
  c.fillStyle = '#0e3268';
  c.font = '700 13px Arial, sans-serif';
  c.textAlign = 'center';
  c.fillText('PROCESSING...', 128, 94);
  c.fillStyle = '#186a42';
  c.font = '700 12px monospace';
  c.fillText('COLLECT CASH', 128, 118);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, aniso);
  return t;
}

function makeNoticePosterTex(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 320;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#e6e2d8';
  c.fillRect(0, 0, 256, 320);
  c.fillStyle = '#1b3f74';
  c.fillRect(0, 0, 256, 56);
  c.fillStyle = '#ffffff';
  c.font = '700 18px Arial, sans-serif';
  c.textAlign = 'center';
  c.fillText('CCTV SURVEILLANCE', 128, 35);
  c.fillStyle = '#262b33';
  for (let i = 0; i < 9; i++) {
    c.fillRect(24, 82 + i * 22, 160 + (i % 3) * 24, 7);
  }
  c.fillStyle = '#a82c28';
  c.fillRect(24, 286, 208, 14);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeMarqueeTex(color: string, label: string): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 128;
  const c = cv.getContext('2d')!;
  c.fillStyle = color;
  c.fillRect(0, 0, 512, 128);
  c.fillStyle = 'rgba(255,255,255,0.14)';
  c.fillRect(0, 0, 512, 18);
  c.fillStyle = '#f4f6fa';
  c.font = '800 54px "IBM Plex Sans", Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(label, 256, 70);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildCctvGridStage(renderer: THREE.WebGLRenderer, _textures: Sc05Textures): Sc05Stage {
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const group = new THREE.Group();
  group.name = 'SC05_Stage_CCTV_Grid';
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);

  // ==================== 1. DETAILED SUB-SCENE ATM BOOTH ====================
  const booth = new THREE.Scene();
  booth.background = new THREE.Color('#0c0e12');

  const tilePbr = loadPbrSet('interior_tiles', 2.4, 3.0, aniso, track);
  const wallPbr = loadPbrSet('plastered_wall', 2.0, 1.5, aniso, track);

  const floorMat = track(new THREE.MeshStandardMaterial({
    map: tilePbr.map,
    normalMap: tilePbr.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: tilePbr.roughnessMap,
    color: '#b4b2ac',
    roughness: 0.62,
  }));
  const wallMat = track(new THREE.MeshStandardMaterial({
    map: wallPbr.map,
    normalMap: wallPbr.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: wallPbr.roughnessMap,
    color: '#cdc6b8',
    roughness: 0.88,
  }));
  const trimMat = track(new THREE.MeshStandardMaterial({ color: '#464a52', roughness: 0.52, metalness: 0.3 }));
  const steelMat = track(new THREE.MeshStandardMaterial({ color: '#a8aeb6', metalness: 0.78, roughness: 0.34 }));
  const atmBodyMat = track(new THREE.MeshStandardMaterial({ color: '#24272d', roughness: 0.54, metalness: 0.28 }));
  const atmFasciaMat = track(new THREE.MeshStandardMaterial({ color: '#17191e', roughness: 0.44 }));
  const rubberMat = track(new THREE.MeshStandardMaterial({ color: '#1a1b1f', roughness: 0.92 }));
  const acMat = track(new THREE.MeshStandardMaterial({ color: '#d8d6ce', roughness: 0.52 }));

  const addB = (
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

  const BW = 2.0, BD = 2.5, BH = 2.65;

  // Floor + anti-slip dark rubber entrance/ATM mat
  const bFloor = addB(booth, track(new THREE.PlaneGeometry(BW, BD)), floorMat, 0, 0, 0, false);
  bFloor.rotation.x = -Math.PI / 2;
  addB(booth, track(new THREE.BoxGeometry(0.92, 0.006, 0.56)), rubberMat, 0, 0.003, -0.45, false);

  // Walls + skirting baseboards + stainless wall corner trim
  addB(booth, track(new THREE.PlaneGeometry(BW, BH)), wallMat, 0, BH / 2, -BD / 2, false);
  const wL = addB(booth, track(new THREE.PlaneGeometry(BD, BH)), wallMat, -BW / 2, BH / 2, 0, false);
  wL.rotation.y = Math.PI / 2;
  const wR = addB(booth, track(new THREE.PlaneGeometry(BD, BH)), wallMat, BW / 2, BH / 2, 0, false);
  wR.rotation.y = -Math.PI / 2;
  const ceil = addB(booth, track(new THREE.PlaneGeometry(BW, BD)), acMat, 0, BH, 0, false);
  ceil.rotation.x = Math.PI / 2;

  // Baseboards along back, left, right walls
  addB(booth, track(new THREE.BoxGeometry(BW, 0.11, 0.025)), trimMat, 0, 0.055, -BD / 2 + 0.012, false);
  addB(booth, track(new THREE.BoxGeometry(0.025, 0.11, BD)), trimMat, -BW / 2 + 0.012, 0.055, 0, false);
  addB(booth, track(new THREE.BoxGeometry(0.025, 0.11, BD)), trimMat, BW / 2 - 0.012, 0.055, 0, false);

  // Wall-mounted split AC indoor unit + conduit pipe (positioned opposite dome camera per city)
  const acUnit = new THREE.Group();
  addB(acUnit, track(new RoundedBoxGeometry(0.22, 0.28, 0.86, 2, 0.025)), acMat, 0, 2.26, -0.35);
  addB(acUnit, track(new THREE.BoxGeometry(0.03, 0.04, 0.78)), atmFasciaMat, 0.1, 2.15, -0.35, false);
  addB(acUnit, track(new THREE.CylinderGeometry(0.018, 0.018, 1.4, 8)), acMat, -0.08, 1.56, -0.82, false);
  acUnit.position.x = -BW / 2 + 0.11;
  booth.add(acUnit);

  // Framed bank CCTV security notice poster on right wall
  const posterMat = track(new THREE.MeshStandardMaterial({ map: track(makeNoticePosterTex()), roughness: 0.7 }));
  addB(booth, track(new THREE.BoxGeometry(0.02, 0.56, 0.44)), trimMat, BW / 2 - 0.015, 1.54, -0.32, false);
  const poster = addB(booth, track(new THREE.PlaneGeometry(0.4, 0.52)), posterMat, BW / 2 - 0.028, 1.54, -0.32, false);
  poster.rotation.y = -Math.PI / 2;

  // Glass entrance door at front-right with frosted horizontal privacy band + vertical chrome handle
  const doorG = new THREE.Group();
  doorG.position.set(0.28, 0, BD / 2 - 0.06);
  doorG.rotation.y = -0.12;
  booth.add(doorG);
  addB(doorG, track(new THREE.BoxGeometry(0.92, 0.08, 0.05)), steelMat, 0, 0.04, 0, false);
  addB(doorG, track(new THREE.BoxGeometry(0.92, 0.08, 0.05)), steelMat, 0, 2.14, 0, false);
  addB(doorG, track(new THREE.BoxGeometry(0.06, 2.18, 0.05)), steelMat, -0.43, 1.09, 0, false);
  addB(doorG, track(new THREE.BoxGeometry(0.06, 2.18, 0.05)), steelMat, 0.43, 1.09, 0, false);
  const doorGlass = track(new THREE.MeshStandardMaterial({ color: '#1b2630', roughness: 0.16, transparent: true, opacity: 0.48 }));
  addB(doorG, track(new THREE.PlaneGeometry(0.82, 2.02)), doorGlass, 0, 1.09, 0, false);
  // Frosted privacy safety band
  const frostMat = track(new THREE.MeshStandardMaterial({ color: '#b4bcc4', roughness: 0.65, transparent: true, opacity: 0.62 }));
  addB(doorG, track(new THREE.PlaneGeometry(0.82, 0.24)), frostMat, 0, 1.12, -0.005, false);
  // Chrome vertical pull bar
  addB(doorG, track(new THREE.CylinderGeometry(0.012, 0.012, 0.56, 10)), steelMat, -0.3, 1.08, -0.05, false);

  // ---- Hero Composite 3D ATM Machine (Diebold / NCR Style) ----
  const atm = new THREE.Group();
  atm.position.set(0, 0, -BD / 2 + 0.34);
  booth.add(atm);

  // Lower vault plinth & main chassis
  addB(atm, track(new RoundedBoxGeometry(0.76, 0.88, 0.64, 2, 0.015)), atmBodyMat, 0, 0.44, 0);
  // Vault door seam line & recessed kick base
  addB(atm, track(new THREE.BoxGeometry(0.68, 0.015, 0.01)), atmFasciaMat, 0, 0.74, 0.322, false);
  // Upper sculpted fascia surround
  addB(atm, track(new RoundedBoxGeometry(0.76, 0.72, 0.58, 2, 0.018)), atmBodyMat, 0, 1.24, -0.03);
  // Angled upper dark console well
  addB(atm, track(new THREE.BoxGeometry(0.66, 0.58, 0.04)), atmFasciaMat, 0, 1.24, 0.255);
  // Illuminated ATM UI screen
  const scrTex = track(makeAtmScreenTex(aniso));
  const scrMat = track(new THREE.MeshStandardMaterial({
    map: scrTex,
    emissive: new THREE.Color('#d2e4ff'),
    emissiveMap: scrTex,
    emissiveIntensity: 1.45,
    roughness: 0.2,
  }));
  addB(atm, track(new THREE.PlaneGeometry(0.32, 0.24)), scrMat, -0.07, 1.32, 0.278, false);
  // Side screen function keys (4 left, 4 right)
  for (let k = 0; k < 4; k++) {
    addB(atm, track(new THREE.BoxGeometry(0.022, 0.016, 0.012)), steelMat, -0.255, 1.38 - k * 0.042, 0.278, false);
    addB(atm, track(new THREE.BoxGeometry(0.022, 0.016, 0.012)), steelMat, 0.115, 1.38 - k * 0.042, 0.278, false);
  }
  // Glowing green MEEI card reader slot on right of screen
  const cardSlotGlow = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 2.2, 0.75) }));
  addB(atm, track(new RoundedBoxGeometry(0.11, 0.042, 0.032, 2, 0.008)), atmFasciaMat, 0.22, 1.33, 0.285, false);
  addB(atm, track(new THREE.BoxGeometry(0.078, 0.009, 0.036)), cardSlotGlow, 0.22, 1.33, 0.288, false);
  // Receipt printer slot below card reader
  addB(atm, track(new THREE.BoxGeometry(0.09, 0.014, 0.02)), steelMat, 0.22, 1.23, 0.28, false);

  // Sloped metallic PIN-pad deck + 3-sided stainless privacy shield hood
  const pinDeck = addB(atm, track(new RoundedBoxGeometry(0.68, 0.045, 0.24, 2, 0.008)), steelMat, 0, 0.94, 0.33);
  pinDeck.rotation.x = 0.24;
  addB(atm, track(new THREE.BoxGeometry(0.22, 0.018, 0.14)), atmFasciaMat, -0.08, 0.962, 0.335, false);
  // Privacy hood side cheeks + top lip
  addB(atm, track(new THREE.BoxGeometry(0.01, 0.095, 0.15)), steelMat, -0.2, 1.005, 0.33, false);
  addB(atm, track(new THREE.BoxGeometry(0.01, 0.095, 0.15)), steelMat, 0.04, 1.005, 0.33, false);
  addB(atm, track(new THREE.BoxGeometry(0.25, 0.01, 0.07)), steelMat, -0.08, 1.05, 0.295, false);

  // Recessed Cash Dispenser Shutter + emerging banknotes mesh
  addB(atm, track(new THREE.BoxGeometry(0.26, 0.055, 0.035)), atmFasciaMat, 0.02, 0.81, 0.325, false);
  const cashSlotGlow = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.8, 0.65) }));
  addB(atm, track(new THREE.BoxGeometry(0.22, 0.006, 0.038)), cashSlotGlow, 0.02, 0.836, 0.328, false);
  const dispensedCash = addB(
    atm,
    track(new THREE.BoxGeometry(0.14, 0.014, 0.065)),
    track(new THREE.MeshStandardMaterial({ color: '#d4b4c4', roughness: 0.75 })),
    0.02,
    0.808,
    0.345,
    false,
  );

  // Backlit Top ATM Marquee Canopy + Wall Bank Header (swapped per city!)
  const marqueeTextures = CITIES.map((c) => track(makeMarqueeTex(c.bannerCol, c.bannerLabel)));
  const marqueeMat = track(new THREE.MeshStandardMaterial({
    map: marqueeTextures[0],
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: marqueeTextures[0],
    emissiveIntensity: 0.9,
    roughness: 0.35,
  }));
  addB(atm, track(new RoundedBoxGeometry(0.78, 0.24, 0.56, 2, 0.014)), atmBodyMat, 0, 1.72, -0.02);
  addB(atm, track(new THREE.PlaneGeometry(0.7, 0.19)), marqueeMat, 0, 1.72, 0.265, false);

  // Wide backlit fascia header mounted on the back wall above the ATM
  addB(booth, track(new RoundedBoxGeometry(1.48, 0.34, 0.07, 2, 0.01)), atmBodyMat, 0, 2.22, -BD / 2 + 0.04, false);
  addB(booth, track(new THREE.PlaneGeometry(1.4, 0.27)), marqueeMat, 0, 2.22, -BD / 2 + 0.08, false);

  // Brushed stainless cylindrical waste bin + white crumpled receipt slips beside ATM
  addB(booth, track(new THREE.CylinderGeometry(0.115, 0.105, 0.42, 18, 1, true)), steelMat, -0.62, 0.21, -BD / 2 + 0.28);
  addB(booth, track(new THREE.CylinderGeometry(0.105, 0.105, 0.02, 16)), atmFasciaMat, -0.62, 0.02, -BD / 2 + 0.28, false);
  const slipWhite = track(new THREE.MeshStandardMaterial({ color: '#dedcd4', roughness: 0.85 }));
  addB(booth, track(new THREE.DodecahedronGeometry(0.032, 0)), slipWhite, -0.60, 0.36, -BD / 2 + 0.27, false);
  addB(booth, track(new THREE.DodecahedronGeometry(0.026, 0)), slipWhite, -0.64, 0.34, -BD / 2 + 0.30, false);

  // ==================== 2. REALISTIC ANONYMOUS HOODED FIGURE (MULTI-PART COMPOSITE) ====================
  const person = new THREE.Group();
  const jacketMat = track(new THREE.MeshStandardMaterial({ color: '#1d2026', roughness: 0.88 }));
  const trouserMat = track(new THREE.MeshStandardMaterial({ color: '#16181e', roughness: 0.92 }));
  const shoeMat = track(new THREE.MeshStandardMaterial({ color: '#101114', roughness: 0.62 }));
  const bagMat = track(new THREE.MeshStandardMaterial({ color: '#272a30', roughness: 0.82 }));
  const handMat = track(new THREE.MeshStandardMaterial({ color: '#7a5e4d', roughness: 0.75 }));

  // Soft contact shadow disc grounded under feet
  const shadowCv = document.createElement('canvas');
  shadowCv.width = 128;
  shadowCv.height = 128;
  const sc = shadowCv.getContext('2d')!;
  const sg = sc.createRadialGradient(64, 64, 6, 64, 64, 60);
  sg.addColorStop(0, 'rgba(0,0,0,0.62)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  sc.fillStyle = sg;
  sc.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.38, 20)),
    track(new THREE.MeshBasicMaterial({ map: track(new THREE.CanvasTexture(shadowCv)), transparent: true, depthWrite: false })),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.012, 0);
  person.add(contactShadow);

  // Legs + shoes (natural asymmetrical stance)
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.105, 0.84, 0);
  addB(leftLeg, track(new THREE.CylinderGeometry(0.088, 0.072, 0.44, 12)), trouserMat, 0, -0.22, 0);
  addB(leftLeg, track(new THREE.CylinderGeometry(0.07, 0.056, 0.40, 12)), trouserMat, 0, -0.62, 0.015);
  addB(leftLeg, track(new RoundedBoxGeometry(0.105, 0.065, 0.24, 2, 0.02)), shoeMat, 0, -0.81, -0.04);
  person.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.105, 0.84, 0.02);
  addB(rightLeg, track(new THREE.CylinderGeometry(0.088, 0.072, 0.44, 12)), trouserMat, 0, -0.22, 0);
  addB(rightLeg, track(new THREE.CylinderGeometry(0.07, 0.056, 0.40, 12)), trouserMat, 0, -0.62, 0.01);
  addB(rightLeg, track(new RoundedBoxGeometry(0.105, 0.065, 0.24, 2, 0.02)), shoeMat, 0, -0.81, -0.04);
  person.add(rightLeg);

  // Tapered hooded jacket torso (pelvis + chest + broad shoulder yoke + jacket hem)
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.84, 0);
  person.add(upperBody);

  addB(upperBody, track(new THREE.CylinderGeometry(0.165, 0.185, 0.22, 14)), jacketMat, 0, 0.08, 0.01);
  addB(upperBody, track(new RoundedBoxGeometry(0.41, 0.46, 0.23, 3, 0.075)), jacketMat, 0, 0.36, 0);
  // Broadened shoulder yoke
  addB(upperBody, track(new RoundedBoxGeometry(0.47, 0.14, 0.21, 3, 0.055)), jacketMat, 0, 0.54, 0);
  // Hood cowl draped around collar + pulled-up hood over head (completely anonymous!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.64, -0.02);
  upperBody.add(headGroup);
  addB(headGroup, track(new THREE.CylinderGeometry(0.125, 0.16, 0.12, 14)), jacketMat, 0, 0.02, 0.02);
  // Hood dome covering skull & back of head
  const hoodDome = addB(headGroup, track(new THREE.SphereGeometry(0.132, 16, 14)), jacketMat, 0, 0.12, 0.015);
  hoodDome.scale.set(0.95, 1.08, 1.08);
  // Subtle dark baseball-cap brim peeking forward under hood (breaks sphere silhouette completely!)
  addB(headGroup, track(new RoundedBoxGeometry(0.14, 0.018, 0.11, 2, 0.008)), shoeMat, 0, 0.125, -0.105);

  // Crossbody sling backpack across upper back (distinctive realistic silhouette detail)
  const sling = addB(upperBody, track(new RoundedBoxGeometry(0.24, 0.33, 0.11, 3, 0.035)), bagMat, 0.03, 0.34, 0.155);
  sling.rotation.z = -0.12;

  // Articulated Right Arm (reaching forward to PIN pad / cash dispenser)
  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(0.235, 0.54, -0.01);
  upperBody.add(rightShoulder);
  addB(rightShoulder, track(new THREE.CylinderGeometry(0.062, 0.052, 0.29, 10)), jacketMat, 0, -0.14, 0);
  const rightElbow = new THREE.Group();
  rightElbow.position.set(0, -0.28, 0);
  rightShoulder.add(rightElbow);
  addB(rightElbow, track(new THREE.CylinderGeometry(0.05, 0.04, 0.26, 10)), jacketMat, 0, -0.13, 0);
  addB(rightElbow, track(new THREE.SphereGeometry(0.036, 10, 8)), handMat, 0, -0.27, 0);

  // Articulated Left Arm (stabilising card/cash near ATM)
  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(-0.235, 0.54, -0.01);
  upperBody.add(leftShoulder);
  addB(leftShoulder, track(new THREE.CylinderGeometry(0.062, 0.052, 0.29, 10)), jacketMat, 0, -0.14, 0);
  const leftElbow = new THREE.Group();
  leftElbow.position.set(0, -0.28, 0);
  leftShoulder.add(leftElbow);
  addB(leftElbow, track(new THREE.CylinderGeometry(0.05, 0.04, 0.26, 10)), jacketMat, 0, -0.13, 0);
  addB(leftElbow, track(new THREE.SphereGeometry(0.036, 10, 8)), handMat, 0, -0.27, 0);

  booth.add(person);

  // Booth lighting: recessed overhead fluorescent ceiling panel + ATM screen glow + shadow key
  const ceilPanel = addB(
    booth,
    track(new THREE.PlaneGeometry(0.68, 0.68)),
    track(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.5, 2.6) })),
    0,
    BH - 0.01,
    -0.15,
    false,
  );
  ceilPanel.rotation.x = Math.PI / 2;

  const boothLight = new THREE.PointLight('#eef4f8', 9.5, 6.5, 2);
  boothLight.position.set(0, BH - 0.14, 0.05);
  booth.add(boothLight);

  const screenBounce = new THREE.PointLight('#7eb2ff', 0.9, 1.8, 2);
  screenBounce.position.set(-0.05, 1.32, -BD / 2 + 0.72);
  booth.add(screenBounce);

  booth.add(new THREE.HemisphereLight('#c4d0dc', '#24262a', 0.62));

  // ==================== 3. DVR OFF-SCREEN RENDER TARGET + AUTHENTIC H.264 SHADER ====================
  const bCam = new THREE.PerspectiveCamera(66, 16 / 9, 0.1, 10);
  const rt = track(new THREE.WebGLRenderTarget(1280, 720, { depthBuffer: true }));

  const osdCv = document.createElement('canvas');
  osdCv.width = 1280;
  osdCv.height = 720;
  const ox = osdCv.getContext('2d')!;
  const osdTex = track(new THREE.CanvasTexture(osdCv));
  osdTex.colorSpace = THREE.SRGBColorSpace;

  const wallMatShader = track(new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: rt.texture },
      tOsd: { value: osdTex },
      uTime: { value: 0 },
      uFull: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tScene;
      uniform sampler2D tOsd;
      uniform float uTime;
      uniform float uFull;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 cellUv = mix(fract(vUv * 4.0), vUv, uFull);
        vec2 cellId = floor(vUv * 4.0);

        // Subtle 2.8mm security dome barrel fisheye per feed (scaled slightly inward so corners never smear!)
        vec2 cc = cellUv * 2.0 - 1.0;
        float r2 = dot(cc, cc);
        vec2 warpedCell = (cc * (0.92 + 0.065 * r2)) * 0.5 + 0.5;
        vec2 sampleUv = mix((cellId + clamp(warpedCell, 0.002, 0.998)) / 4.0, clamp(warpedCell, 0.002, 0.998), uFull);

        // Subtle H.264 chroma offset & slight luma softness (authentic 2018 D1/720p CCTV)
        float dx = mix(0.0007, 0.0014, uFull);
        float r = texture2D(tScene, sampleUv + vec2(dx, 0.0)).r;
        float g = texture2D(tScene, sampleUv).g;
        float b = texture2D(tScene, sampleUv - vec2(dx, 0.0)).b;
        vec3 col = vec3(r, g, b);

        // Gentle security-camera contrast curve & slight desaturation
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(vec3(lum), col, 0.68);
        col = pow(max(col, 0.0), vec3(1.06)) * 1.08;

        // Subtle horizontal interlace scanlines (far cleaner than harsh static snow)
        float scan = 1.0 - 0.045 * sin(cellUv.y * mix(190.0, 440.0, uFull) * 3.14159);
        col *= scan;

        // Low-amplitude sensor grain (keeps hooded silhouette & ATM crisp!)
        float grain = (hash21(floor(sampleUv * vec2(420.0, 240.0)) + floor(uTime * 12.0)) - 0.5) * 0.045;
        col += grain;

        // Dome-lens corner vignetting per feed
        float vig = 1.0 - 0.24 * r2;
        col *= vig;

        // Subtle DVR grid divider hairlines in 4x4 mode
        if (uFull < 0.5) {
          float gx = step(0.006, cellUv.x) * step(cellUv.x, 0.994);
          float gy = step(0.008, cellUv.y) * step(cellUv.y, 0.992);
          col *= gx * gy;
        }

        // Composite crisp DVR OSD layer
        vec4 osd = texture2D(tOsd, vUv);
        col = mix(col, osd.rgb, osd.a);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
    toneMapped: false,
  }));

  const quad = new THREE.Mesh(track(new THREE.PlaneGeometry(16 / 9, 1)), wallMatShader);
  quad.position.set(0, 0, 0);
  group.add(quad);

  const renderBooth = (city: CityFeed, f: number, full: boolean) => {
    const t = f / 24;
    wallMat.color.set(city.wallCol);
    trimMat.color.set(city.trimCol);
    jacketMat.color.set(city.jacketCol);
    const mTex = marqueeTextures[city.seed - 1];
    marqueeMat.map = mTex;
    marqueeMat.emissiveMap = mTex;
    marqueeMat.needsUpdate = true;

    boothLight.color.setRGB(city.gradeTint[0], city.gradeTint[1], city.gradeTint[2]);
    boothLight.intensity = 9.0 + hash(city.seed * 4.1) * 2.2;
    // Keep split AC unit on the wall opposite the overhead corner dome camera so it never crowds the lens
    acUnit.position.x = -city.mirror * (BW / 2 - 0.11);
    acUnit.scale.x = city.mirror;

    // 10-second deterministic transaction cycle offset per city
    const cyc = ((t + city.seed * 0.68) % 10) / 10;
    const approaching = cyc < 0.14;
    const leaving = cyc > 0.88;
    const walkIn = approaching ? cyc / 0.14 : 1;
    const walkOut = leaving ? (cyc - 0.88) / 0.12 : 0;

    // Person stands squarely in front of ATM (-BD/2 + 0.34 + 0.56 = -0.35), walking in/out along Z
    const standZ = -0.32;
    const pz = approaching
      ? THREE.MathUtils.lerp(0.55, standZ, walkIn)
      : leaving
        ? THREE.MathUtils.lerp(standZ, 0.65, walkOut)
        : standZ;
    person.position.set(0.03 * city.mirror, 0, pz);
    person.rotation.y = leaving ? Math.PI : (hash(city.seed * 2.3) - 0.5) * 0.16;

    // Subtle leg stride when walking vs relaxed stance at ATM
    const stride = approaching || leaving ? Math.sin(t * 7.5 + city.seed) * 0.36 : 0;
    leftLeg.rotation.x = stride;
    rightLeg.rotation.x = -stride;

    // Natural head & shoulder posture: leaning slightly in toward screen/keypad, glancing once toward door
    upperBody.rotation.x = approaching || leaving ? -0.03 : -0.07;
    headGroup.rotation.x = approaching || leaving ? -0.05 : -0.22;
    headGroup.rotation.y = !approaching && !leaving && cyc > 0.64 && cyc < 0.76
      ? Math.sin(((cyc - 0.64) / 0.12) * Math.PI) * 0.42 * city.mirror
      : 0;

    // Articulated arms: POSITIVE rotation.x swings -Y arms FORWARD (-Z) toward ATM PIN pad & cash slot!
    const takingCash = cyc > 0.52 && cyc < 0.84;
    if (approaching || leaving) {
      rightShoulder.rotation.set(stride * 0.5, 0, -0.06);
      rightElbow.rotation.set(0.24, 0, 0);
      leftShoulder.rotation.set(-stride * 0.5, 0, 0.06);
      leftElbow.rotation.set(0.24, 0, 0);
    } else if (takingCash) {
      const reach = Math.sin(Math.min(1, (cyc - 0.52) / 0.28) * Math.PI);
      rightShoulder.rotation.set(0.45 + reach * 0.26, 0.16, -0.08);
      rightElbow.rotation.set(0.62 - reach * 0.18, 0, 0);
      leftShoulder.rotation.set(0.42, -0.18, 0.08);
      leftElbow.rotation.set(0.84, 0, 0);
    } else {
      // Typing PIN / selecting amount
      const tap = Math.sin(t * 9.0 + city.seed * 2.0) * 0.05;
      rightShoulder.rotation.set(0.42 + tap, 0.2, -0.06);
      rightElbow.rotation.set(0.88 - tap, 0, 0);
      leftShoulder.rotation.set(0.32, -0.16, 0.1);
      leftElbow.rotation.set(0.7, 0, 0);
    }

    // Dispensed cash emerges right before takingCash
    const cashOut = cyc > 0.46 && cyc < 0.68;
    dispensedCash.visible = cashOut;
    dispensedCash.position.z = 0.325 + (cashOut ? Math.min(1, (cyc - 0.46) / 0.08) * 0.042 : 0);

    // Ceiling corner security dome camera perspective (slightly unique per booth!)
    const camElev = 2.42 + (hash(city.seed * 6.1) - 0.5) * 0.12;
    const camZ = 0.92 + (hash(city.seed * 3.7) - 0.5) * 0.18;
    bCam.position.set(0.84 * city.mirror, camElev, camZ);
    bCam.lookAt(-0.04 * city.mirror, full ? 1.06 : 1.0, -0.62);
    bCam.fov = full ? 58 : 65;
    bCam.updateProjectionMatrix();
  };

  let lastFrame = -1;
  const update = (f: number) => {
    const fi = Math.round(f);
    if (fi === lastFrame) return;
    lastFrame = fi;

    const full = f >= 150;
    const t = f / 24;
    wallMatShader.uniforms.uTime.value = t;
    wallMatShader.uniforms.uFull.value = full ? 1 : 0;

    const prevTarget = renderer.getRenderTarget();
    const prevAuto = renderer.autoClear;
    const prevVp = new THREE.Vector4();
    const prevSc = new THREE.Vector4();
    const prevScTest = renderer.getScissorTest();
    renderer.getViewport(prevVp);
    renderer.getScissor(prevSc);

    renderer.setRenderTarget(rt);
    renderer.setScissorTest(true);
    renderer.autoClear = false;
    renderer.setViewport(0, 0, 1280, 720);
    renderer.setScissor(0, 0, 1280, 720);
    renderer.clear(true, true, false);

    if (full) {
      renderBooth(CITIES[15], f, true);
      renderer.render(booth, bCam);
    } else {
      const cw = 1280 / 4;
      const ch = 720 / 4;
      for (let i = 0; i < 16; i++) {
        const col = i % 4;
        const row = 3 - Math.floor(i / 4);
        renderer.setViewport(col * cw, row * ch, cw, ch);
        renderer.setScissor(col * cw, row * ch, cw, ch);
        renderBooth(CITIES[i], f, false);
        renderer.render(booth, bCam);
      }
    }

    renderer.setRenderTarget(prevTarget);
    renderer.setViewport(prevVp);
    renderer.setScissor(prevSc);
    renderer.setScissorTest(prevScTest);
    renderer.autoClear = prevAuto;

    // Draw crisp DVR OSD layer (timestamps, city channel IDs, blinking REC indicator)
    ox.clearRect(0, 0, 1280, 720);
    const recBlink = Math.floor(t * 1.4) % 2 === 0;
    const drawOsd = (i: number, x: number, y: number, w: number, h: number, big: boolean) => {
      const c = CITIES[i];
      const baseUtcSec = 9 * 3600 + 48 * 60 + ((i * 73) % 1400) + Math.floor(t);
      const localSec = ((baseUtcSec + c.utcOffMin * 60) % 86400 + 86400) % 86400;
      const hh = Math.floor(localSec / 3600);
      const mm = Math.floor((localSec % 3600) / 60);
      const ss = localSec % 60;
      const stamp = `11-08-2018  ${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;
      const chLabel = `CH${pad2(i + 1)}  ${big ? 'ATM ' : ''}${c.city}`;

      const fs = big ? 22 : 13;
      const pad = big ? 18 : 8;
      ox.font = `700 ${fs}px "IBM Plex Mono", "Courier New", monospace`;

      // Subtle translucent dark backing bars so OSD always reads crisply
      const stampW = ox.measureText(stamp).width + (big ? 16 : 10);
      ox.fillStyle = 'rgba(6, 8, 12, 0.56)';
      ox.fillRect(x + pad - 4, y + pad - 2, stampW, fs + 7);
      ox.fillStyle = '#e8ecf2';
      ox.textAlign = 'left';
      ox.textBaseline = 'top';
      ox.fillText(stamp, x + pad + 2, y + pad + 1);

      // Blinking red REC indicator top-right
      if (recBlink) {
        const recR = big ? 6 : 3.5;
        ox.fillStyle = '#e62e26';
        ox.beginPath();
        ox.arc(x + w - pad - (big ? 58 : 34), y + pad + fs * 0.52, recR, 0, Math.PI * 2);
        ox.fill();
        ox.fillStyle = '#f2dede';
        ox.textAlign = 'right';
        ox.fillText('REC', x + w - pad, y + pad + 1);
      }

      // Channel & city bottom-right
      const chW = ox.measureText(chLabel).width + (big ? 16 : 10);
      ox.fillStyle = 'rgba(6, 8, 12, 0.58)';
      ox.fillRect(x + w - pad - chW + 4, y + h - pad - fs - 5, chW, fs + 7);
      ox.fillStyle = '#edf1f6';
      ox.textAlign = 'right';
      ox.textBaseline = 'bottom';
      ox.fillText(chLabel, x + w - pad - 2, y + h - pad);
    };

    if (full) {
      drawOsd(15, 0, 0, 1280, 720, true);
    } else {
      const cw = 320, ch = 180;
      for (let i = 0; i < 16; i++) {
        drawOsd(i, (i % 4) * cw, Math.floor(i / 4) * ch, cw, ch, false);
      }
    }
    osdTex.needsUpdate = true;
  };

  // Frame the DVR monitor quad cleanly full-frame (zero black borders)
  const pose = (): Sc05CameraPose => {
    const fov = 30;
    const d = 0.5 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
    return {
      position: [0, 0, d],
      target: [0, 0, 0],
      fov,
      focusDistance: d,
      focusRange: 10,
      bokehScale: 0,
      lampPos: [-0.22, 1.24, -0.14],
      lampTarget: [0, 0, 0],
      lampIntensityMul: 0,
    };
  };

  group.visible = false;
  return {
    group,
    scale: 'table',
    background: new THREE.Color('#000000'),
    fog: null,
    update,
    pose,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
