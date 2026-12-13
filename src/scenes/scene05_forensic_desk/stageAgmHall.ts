import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Sc05CameraPose } from './timeline';
import type { Sc05Textures } from './textures';
import type { Sc05Stage } from './stages';
import { loadPbrSet, loadPbrLegacySet } from './pbrAssets';

/**
 * Shot 06: The Chairman's Address page (Cosmos Bank Annual Report 2018-19) resting on a carved
 * teak lectern in an empty Pune corporate AGM hall after members have filed out.
 *
 * Upgraded look-dev:
 *  - Full enclosed auditorium: acoustic fluted teak slat side walls, plastered upper walls,
 *    warm brass sconces, coffered ceiling with recessed downlight cans & black stage lighting truss.
 *  - Textured woven maroon banquet carpet + central aisle runner + raised varnished teak stage
 *    with steps, fascia trim, draped directors' dais table & floor monitor speakers.
 *  - Detailed paneled teak lectern with brass inlay, book-stop lip, gooseneck condenser mic with
 *    foam windscreen, water glass + brass coaster, pen, and closed Annual Report booklet.
 *  - 126 instanced tubular-frame upholstered banquet chairs with subtle post-meeting jitter.
 *  - Physically calibrated decay-2 stage & house lighting so macro AND wide hall read richly.
 */

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const hash = (n: number) => {
  const s = Math.sin(n * 73.17 + 19.31) * 43758.5453;
  return s - Math.floor(s);
};

function makeCarpetTexture(aniso: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#3a181e';
  c.fillRect(0, 0, 512, 512);
  // Formal Indian banquet carpet subtle diamond trellis pattern
  c.strokeStyle = 'rgba(138, 86, 52, 0.24)';
  c.lineWidth = 2;
  const step = 64;
  for (let y = -512; y < 1024; y += step) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(512, y + 512);
    c.stroke();
    c.beginPath();
    c.moveTo(512, y);
    c.lineTo(0, y + 512);
    c.stroke();
  }
  // Subtle medallion dots at intersections
  c.fillStyle = 'rgba(164, 114, 62, 0.16)';
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      c.beginPath();
      c.arc(x, y, 5, 0, Math.PI * 2);
      c.fill();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 10);
  tex.anisotropy = Math.min(8, aniso);
  return tex;
}

function makeBannerTexture(aniso: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 2048;
  cv.height = 460;
  const c = cv.getContext('2d')!;

  // Rich navy-indigo silk backdrop with subtle vertical fabric folds
  const bg = c.createLinearGradient(0, 0, 2048, 460);
  bg.addColorStop(0, '#13223b');
  bg.addColorStop(0.5, '#192d4d');
  bg.addColorStop(1, '#111e35');
  c.fillStyle = bg;
  c.fillRect(0, 0, 2048, 460);
  for (let x = 0; x < 2048; x += 22) {
    c.fillStyle = x % 44 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)';
    c.fillRect(x, 0, 14, 460);
  }

  // Formal double gold border
  c.strokeStyle = '#c8a662';
  c.lineWidth = 6;
  c.strokeRect(24, 24, 2000, 412);
  c.strokeStyle = 'rgba(200, 166, 98, 0.45)';
  c.lineWidth = 2;
  c.strokeRect(38, 38, 1972, 384);

  // Subtle heritage crest left-side
  c.save();
  c.translate(210, 230);
  c.strokeStyle = '#d4b36d';
  c.lineWidth = 5;
  c.beginPath();
  c.arc(0, 0, 82, 0, Math.PI * 2);
  c.stroke();
  c.fillStyle = '#b42c28';
  c.beginPath();
  c.arc(0, 0, 52, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#f2ede2';
  c.beginPath();
  c.arc(0, 0, 22, 0, Math.PI * 2);
  c.fill();
  c.restore();

  // Marathi & English typography
  c.fillStyle = '#ede6d8';
  c.font = '700 102px "Nirmala UI", "Mangal", "Noto Sans Devanagari", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('दि कॉसमॉस को-ऑप. बँक लि.', 1120, 152);

  c.fillStyle = '#d8b66e';
  c.font = '600 54px "IBM Plex Sans", Georgia, serif';
  c.fillText('ANNUAL GENERAL MEETING', 1120, 276);

  c.fillStyle = 'rgba(218, 210, 196, 0.78)';
  c.font = '500 32px "IBM Plex Sans", Arial, sans-serif';
  c.fillText('MULTISTATE SCHEDULED BANK  •  ESTD. 1906  •  PUNE', 1120, 356);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, aniso);
  return tex;
}

function makeArCoverTexture(aniso: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 680;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#1d3252';
  c.fillRect(0, 0, 512, 680);
  c.fillStyle = '#c4a15a';
  c.fillRect(0, 560, 512, 14);
  c.fillStyle = '#e8e2d5';
  c.font = '700 34px Georgia, serif';
  c.fillText('ANNUAL REPORT', 44, 118);
  c.font = '600 28px "IBM Plex Sans", Arial, sans-serif';
  c.fillStyle = '#d4b36d';
  c.fillText('2018 – 2019', 44, 162);
  c.fillStyle = 'rgba(232,226,213,0.75)';
  c.font = '500 20px "IBM Plex Sans", Arial, sans-serif';
  c.fillText('THE COSMOS CO-OP. BANK LTD.', 44, 616);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, aniso);
  return tex;
}

export function buildAgmHallStage(
  textures: Sc05Textures,
  aniso: number,
): Sc05Stage {
  const arMacroTex = textures.arMacroTex;
  const paperBump = textures.paperFiberBumpTex;
  const group = new THREE.Group();
  group.name = 'SC05_Stage_AGM_Hall';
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
  const woodPbr = loadPbrSet('dark_wood', 2.6, 1.4, aniso, track);
  const wallPbr = loadPbrSet('plastered_wall', 3.5, 1.6, aniso, track);
  const linenPbr = loadPbrLegacySet('rough_linen', 4.0, 4.0, aniso, track);

  const stageWoodMat = track(new THREE.MeshStandardMaterial({
    map: woodPbr.map,
    normalMap: woodPbr.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: woodPbr.roughnessMap,
    color: '#9b7354',
    roughness: 0.44,
  }));
  const teakMat = track(new THREE.MeshStandardMaterial({
    map: woodPbr.map,
    normalMap: woodPbr.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: woodPbr.roughnessMap,
    color: '#7f5438',
    roughness: 0.48,
  }));
  const darkTeakMat = track(new THREE.MeshStandardMaterial({
    color: '#462c1c',
    roughness: 0.54,
  }));
  const brassMat = track(new THREE.MeshStandardMaterial({
    color: '#c9a65e',
    metalness: 0.86,
    roughness: 0.28,
  }));
  const matteBlackMat = track(new THREE.MeshStandardMaterial({
    color: '#191b1f',
    roughness: 0.55,
    metalness: 0.35,
  }));
  const carpetMat = track(new THREE.MeshStandardMaterial({
    map: track(makeCarpetTexture(aniso)),
    normalMap: linenPbr.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: linenPbr.roughnessMap,
    roughness: 0.94,
  }));
  const runnerMat = track(new THREE.MeshStandardMaterial({
    color: '#4f1922',
    normalMap: linenPbr.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.9,
  }));
  const plasterWallMat = track(new THREE.MeshStandardMaterial({
    map: wallPbr.map,
    normalMap: wallPbr.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: wallPbr.roughnessMap,
    color: '#736558',
    roughness: 0.9,
  }));
  const ceilingMat = track(new THREE.MeshStandardMaterial({
    color: '#2c2927',
    roughness: 0.92,
  }));

  // ==================== 2. ENCLOSED AUDITORIUM ARCHITECTURE ====================
  const HALL_W = 14.0;
  const HALL_H = 5.4;

  // Floor carpet + central aisle runner
  const floor = add(group, track(new THREE.PlaneGeometry(HALL_W, 18)), carpetMat, 0, 0, 1.0, false);
  floor.rotation.x = -Math.PI / 2;
  const runner = add(group, track(new THREE.PlaneGeometry(1.55, 13.5)), runnerMat, 0, 0.004, 2.9, false);
  runner.rotation.x = -Math.PI / 2;
  // Gold runner side borders
  for (const bx of [-0.74, 0.74]) {
    const bLine = add(group, track(new THREE.PlaneGeometry(0.05, 13.5)), brassMat, bx, 0.005, 2.9, false);
    bLine.rotation.x = -Math.PI / 2;
  }

  // Side walls + acoustic fluted teak slat panels + brass sconces
  const wallGeo = track(new THREE.PlaneGeometry(18, HALL_H));
  const leftW = add(group, wallGeo, plasterWallMat, -HALL_W / 2, HALL_H / 2, 1.0, false);
  leftW.rotation.y = Math.PI / 2;
  const rightW = add(group, wallGeo, plasterWallMat, HALL_W / 2, HALL_H / 2, 1.0, false);
  rightW.rotation.y = -Math.PI / 2;
  // Rear wall
  const rearW = add(group, track(new THREE.PlaneGeometry(HALL_W, HALL_H)), plasterWallMat, 0, HALL_H / 2, 10.0, false);
  rearW.rotation.y = Math.PI;

  // Acoustic vertical teak slats along both side walls (InstancedMesh)
  const slatGeo = track(new THREE.BoxGeometry(0.05, 3.0, 0.08));
  const slatsPerSide = 44;
  const slats = new THREE.InstancedMesh(slatGeo, teakMat, slatsPerSide * 2);
  const dummy = new THREE.Object3D();
  let si = 0;
  for (const side of [-1, 1]) {
    for (let k = 0; k < slatsPerSide; k++) {
      const z = -6.8 + k * 0.37;
      dummy.position.set(side * (HALL_W / 2 - 0.04), 1.65, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      slats.setMatrixAt(si++, dummy.matrix);
    }
    // Horizontal dado cap rail + baseboard
    add(group, track(new THREE.BoxGeometry(0.1, 0.09, 17.5)), darkTeakMat, side * (HALL_W / 2 - 0.06), 3.18, 1.0, false);
    add(group, track(new THREE.BoxGeometry(0.09, 0.16, 17.5)), darkTeakMat, side * (HALL_W / 2 - 0.05), 0.08, 1.0, false);
  }
  slats.instanceMatrix.needsUpdate = true;
  slats.computeBoundingSphere();
  group.add(slats);

  // Warm brass architectural wall sconces along left & right walls
  const sconceGlowMat = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.65, 1.05) }));
  for (const side of [-1, 1]) {
    for (const sz of [-2.4, 1.6, 5.6]) {
      const sx = side * (HALL_W / 2 - 0.12);
      add(group, track(new THREE.BoxGeometry(0.08, 0.36, 0.18)), brassMat, sx, 3.62, sz, false);
      add(group, track(new THREE.BoxGeometry(0.11, 0.28, 0.14)), sconceGlowMat, sx - side * 0.03, 3.62, sz, false);
    }
  }

  // Coffered acoustic ceiling + transverse beams + stage lighting truss bar
  const ceil = add(group, track(new THREE.PlaneGeometry(HALL_W, 18)), ceilingMat, 0, HALL_H, 1.0, false);
  ceil.rotation.x = Math.PI / 2;
  for (const bz of [-5.2, -1.8, 1.6, 5.0, 8.2]) {
    add(group, track(new THREE.BoxGeometry(HALL_W, 0.24, 0.28)), darkTeakMat, 0, HALL_H - 0.12, bz, false);
  }
  // Black aluminum stage lighting truss + 3 profile lanterns aimed at stage
  add(group, track(new THREE.CylinderGeometry(0.035, 0.035, 9.5, 12)), matteBlackMat, 0, 4.82, -2.1, false).rotation.z = Math.PI / 2;
  add(group, track(new THREE.CylinderGeometry(0.035, 0.035, 9.5, 12)), matteBlackMat, 0, 4.62, -2.1, false).rotation.z = Math.PI / 2;
  const lensGlow = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.7, 1.8) }));
  for (const lx of [-2.8, 0, 2.8]) {
    const can = add(group, track(new THREE.CylinderGeometry(0.09, 0.11, 0.32, 14)), matteBlackMat, lx, 4.5, -2.12, false);
    can.rotation.x = 0.62;
    const lens = add(group, track(new THREE.CircleGeometry(0.075, 14)), lensGlow, lx, 4.38, -2.23, false);
    lens.rotation.x = Math.PI / 2 + 0.62;
  }

  // ==================== 3. STAGE, VELVET CURTAIN, BANNER & DAIS ====================
  const STAGE_Y = 0.65;
  add(group, track(new THREE.BoxGeometry(11.4, STAGE_Y, 4.2)), stageWoodMat, 0, STAGE_Y / 2, -5.8);
  // Stage front fascia trim & brass edge nosing
  add(group, track(new THREE.BoxGeometry(11.44, 0.12, 0.06)), darkTeakMat, 0, STAGE_Y - 0.06, -3.69);
  add(group, track(new THREE.BoxGeometry(11.46, 0.025, 0.035)), brassMat, 0, STAGE_Y - 0.01, -3.68, false);
  // Stage side access steps (left and right)
  for (const sx of [-4.9, 4.9]) {
    for (let st = 0; st < 3; st++) {
      add(
        group,
        track(new THREE.BoxGeometry(1.15, 0.2, 0.34)),
        stageWoodMat,
        sx,
        0.1 + st * 0.21,
        -3.55 + (2 - st) * 0.34,
      );
    }
  }

  // Pleated maroon velvet backdrop curtain with physical sheen
  const curtainGeo = track(new THREE.PlaneGeometry(11.6, 4.75, 96, 1));
  const cpos = curtainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cpos.count; i++) {
    const x = cpos.getX(i);
    cpos.setZ(i, Math.sin(x * 7.2) * 0.11 + Math.sin(x * 15.0) * 0.03);
  }
  curtainGeo.computeVertexNormals();
  const curtainMat = track(new THREE.MeshPhysicalMaterial({
    color: '#4e131b',
    normalMap: linenPbr.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.9,
    sheen: 0.72,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color('#8e3240'),
  }));
  add(group, curtainGeo, curtainMat, 0, STAGE_Y + 2.36, -7.55, false);
  // Top valance pelmet
  add(group, track(new THREE.BoxGeometry(11.8, 0.42, 0.34)), darkTeakMat, 0, HALL_H - 0.25, -7.38, false);

  // Cosmos Bank AGM Banner (centered cleanly, crisp silver/gold typography)
  const banMat = track(new THREE.MeshStandardMaterial({
    map: track(makeBannerTexture(aniso)),
    normalMap: linenPbr.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughness: 0.74,
  }));
  const ban = add(group, track(new THREE.PlaneGeometry(6.8, 1.52)), banMat, 0, STAGE_Y + 2.96, -7.32, false);
  ban.receiveShadow = true;
  // Top brass banner rail & suspension wires
  add(group, track(new THREE.CylinderGeometry(0.018, 0.018, 7.0, 12)), brassMat, 0, STAGE_Y + 3.74, -7.31, false).rotation.z = Math.PI / 2;
  for (const wx of [-3.1, 3.1]) {
    add(group, track(new THREE.CylinderGeometry(0.004, 0.004, 0.95, 6)), matteBlackMat, wx, STAGE_Y + 4.2, -7.31, false);
  }

  // Empty Directors' Dais Table draped in maroon cloth behind the lectern (authentic AGM staging)
  const daisClothMat = track(new THREE.MeshStandardMaterial({
    color: '#46151d',
    normalMap: linenPbr.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.88,
  }));
  add(group, track(new THREE.BoxGeometry(4.8, 0.76, 0.85)), daisClothMat, 0, STAGE_Y + 0.38, -6.15);
  // Crisp cream tabletop runner on dais
  const runnerTopMat = track(new THREE.MeshStandardMaterial({ color: '#d8d0c2', roughness: 0.82 }));
  add(group, track(new THREE.BoxGeometry(4.84, 0.02, 0.87)), runnerTopMat, 0, STAGE_Y + 0.77, -6.15);
  // 5 executive chairs tucked behind dais + small water bottles & tabletop mics
  const bottleMat = track(new THREE.MeshPhysicalMaterial({ color: '#c8dce8', roughness: 0.14, transparent: true, opacity: 0.55 }));
  bottleMat.userData.photoreal = false;
  for (let d = -2; d <= 2; d++) {
    const dx = d * 0.9;
    // Empty executive chair back peeking above dais
    add(group, track(new RoundedBoxGeometry(0.5, 0.62, 0.07, 2, 0.018)), matteBlackMat, dx, STAGE_Y + 0.82, -6.78);
    // Water bottle on dais
    add(group, track(new THREE.CylinderGeometry(0.032, 0.032, 0.19, 12)), bottleMat, dx + 0.22, STAGE_Y + 0.875, -6.02, false);
    // Name tent
    const tent = add(group, track(new THREE.BoxGeometry(0.24, 0.08, 0.05)), runnerTopMat, dx, STAGE_Y + 0.82, -5.82, false);
    tent.rotation.x = 0.25;
  }
  // Twin matte-black floor monitor wedges at stage front corners
  for (const mx of [-2.9, 2.9]) {
    const mon = add(group, track(new RoundedBoxGeometry(0.56, 0.28, 0.36, 2, 0.02)), matteBlackMat, mx, STAGE_Y + 0.14, -4.15);
    mon.rotation.y = mx < 0 ? 0.35 : -0.35;
    mon.rotation.x = -0.35;
  }

  // ==================== 4. HERO PANELED TEAK LECTERN + MICROPHONE + WATER GLASS ====================
  const LEC_Z = -4.55;
  const LEC_H = 1.08;
  const lec = new THREE.Group();
  lec.position.set(0, STAGE_Y, LEC_Z);
  group.add(lec);

  // Stepped base plinth
  add(lec, track(new RoundedBoxGeometry(0.76, 0.06, 0.58, 2, 0.01)), darkTeakMat, 0, 0.03, 0);
  add(lec, track(new RoundedBoxGeometry(0.68, 0.04, 0.52, 2, 0.008)), teakMat, 0, 0.08, 0);
  // Main paneled pedestal body
  add(lec, track(new RoundedBoxGeometry(0.6, LEC_H - 0.12, 0.44, 3, 0.012)), teakMat, 0, 0.1 + (LEC_H - 0.12) / 2, 0);
  // Recessed dark front panel & mitered brass trim border
  add(lec, track(new THREE.BoxGeometry(0.46, 0.72, 0.018)), darkTeakMat, 0, 0.56, 0.222);
  add(lec, track(new THREE.BoxGeometry(0.49, 0.014, 0.024)), brassMat, 0, 0.92, 0.224);
  add(lec, track(new THREE.BoxGeometry(0.49, 0.014, 0.024)), brassMat, 0, 0.20, 0.224);
  // Small circular gold emblem medallion on lectern front
  const med = add(lec, track(new THREE.CylinderGeometry(0.065, 0.065, 0.01, 24)), brassMat, 0, 0.72, 0.232);
  med.rotation.x = Math.PI / 2;

  // Angled reading desk top + book-stop lip rail
  const topTilt = 0.24;
  const topGroup = new THREE.Group();
  topGroup.position.set(0, LEC_H + 0.01, 0.02);
  topGroup.rotation.x = topTilt;
  lec.add(topGroup);

  add(topGroup, track(new RoundedBoxGeometry(0.76, 0.034, 0.54, 3, 0.008)), teakMat, 0, 0, 0);
  // Book-stop molding rail along front lower lip
  add(topGroup, track(new RoundedBoxGeometry(0.72, 0.024, 0.022, 2, 0.004)), darkTeakMat, 0, 0.024, 0.248);

  // Closed Cosmos Annual Report 2018-19 booklet tucked subtly under left edge of open page
  const arCoverMat = track(new THREE.MeshStandardMaterial({ map: track(makeArCoverTexture(aniso)), roughness: 0.62 }));
  const booklet = add(topGroup, track(new THREE.BoxGeometry(0.22, 0.009, 0.30)), arCoverMat, -0.14, 0.0215, 0.01);
  booklet.rotation.y = 0.08;

  // Hero Chairman's Address page resting cleanly on lectern top (macro target f1..35!)
  const pageGeo = track(new THREE.PlaneGeometry(0.235, 0.325, 16, 20));
  const pPos = pageGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pPos.count; i++) {
    const px = pPos.getX(i);
    const py = pPos.getY(i);
    // Gentle natural paper lift at corners so raking profile spot catches subtle relief
    const lift = Math.pow(Math.abs(px) / 0.12, 2.2) * 0.0028 + Math.max(0, (py - 0.04) / 0.14) * 0.0022;
    pPos.setZ(i, lift);
  }
  pageGeo.computeVertexNormals();
  const pageMat = track(new THREE.MeshStandardMaterial({
    map: arMacroTex,
    bumpMap: paperBump,
    bumpScale: 0.0009,
    roughness: 0.84,
    color: '#faf8f4',
  }));
  const page = new THREE.Mesh(pageGeo, pageMat);
  page.position.set(0.015, 0.027, 0.02);
  page.rotation.x = -Math.PI / 2;
  page.rotation.z = -0.02;
  page.receiveShadow = true;
  page.castShadow = true;
  topGroup.add(page);

  // Fountain pen resting along bottom lip rail
  const penBody = add(topGroup, track(new THREE.CylinderGeometry(0.0045, 0.0045, 0.145, 12)), matteBlackMat, 0.16, 0.022, 0.215);
  penBody.rotation.z = Math.PI / 2;
  penBody.rotation.y = -0.06;
  add(topGroup, track(new THREE.CylinderGeometry(0.005, 0.005, 0.008, 12)), brassMat, 0.16, 0.022, 0.215).rotation.z = Math.PI / 2;

  // Realistic Gooseneck Condenser Microphone (XLR flange + curved flexible gooseneck + windscreen)
  add(topGroup, track(new THREE.CylinderGeometry(0.026, 0.03, 0.016, 18)), matteBlackMat, 0.26, 0.024, -0.17);
  add(topGroup, track(new THREE.CylinderGeometry(0.011, 0.012, 0.022, 14)), brassMat, 0.26, 0.036, -0.17);
  const micCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.26, 0.045, -0.17),
    new THREE.Vector3(0.255, 0.18, -0.18),
    new THREE.Vector3(0.19, 0.29, -0.09),
    new THREE.Vector3(0.11, 0.31, 0.04),
  ]);
  add(topGroup, track(new THREE.TubeGeometry(micCurve, 26, 0.0045, 10, false)), matteBlackMat, 0, 0, 0);
  const micHead = add(topGroup, track(new THREE.CapsuleGeometry(0.014, 0.032, 8, 14)), track(new THREE.MeshStandardMaterial({ color: '#1e1f22', roughness: 0.96 })), 0.095, 0.312, 0.062);
  micHead.rotation.x = 1.25;
  micHead.rotation.z = 0.48;

  // Water glass on small brass-rimmed coaster (mounted level on left wing shelf!)
  add(lec, track(new THREE.CylinderGeometry(0.046, 0.048, 0.005, 20)), brassMat, -0.27, LEC_H + 0.024, -0.14);
  const glassMat = track(new THREE.MeshPhysicalMaterial({
    color: '#eaf4f8',
    roughness: 0.06,
    metalness: 0.0,
    transparent: true,
    opacity: 0.36,
    clearcoat: 1.0,
  }));
  glassMat.userData.photoreal = false;
  add(lec, track(new THREE.CylinderGeometry(0.034, 0.027, 0.105, 22, 1, true)), glassMat, -0.27, LEC_H + 0.078, -0.14, false);
  const waterMat = track(new THREE.MeshPhysicalMaterial({ color: '#c4dbe4', roughness: 0.08, transparent: true, opacity: 0.42 }));
  waterMat.userData.photoreal = false;
  add(lec, track(new THREE.CylinderGeometry(0.031, 0.026, 0.062, 20)), waterMat, -0.27, LEC_H + 0.056, -0.14, false);

  // ==================== 5. 126 INSTANCED TUBULAR-FRAME BANQUET CHAIRS ====================
  const chairFabric = track(new THREE.MeshPhysicalMaterial({
    color: '#5a1622',
    normalMap: linenPbr.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.88,
    sheen: 0.55,
    sheenColor: new THREE.Color('#8c2c3c'),
  }));
  const chairFrame = track(new THREE.MeshStandardMaterial({
    color: '#9b8352',
    metalness: 0.78,
    roughness: 0.36,
  }));

  const ROWS = 9, PER_SIDE = 7, TOTAL = ROWS * PER_SIDE * 2;
  const seatGeo = track(new RoundedBoxGeometry(0.45, 0.065, 0.43, 2, 0.018));
  const backGeo = track(new RoundedBoxGeometry(0.43, 0.46, 0.055, 2, 0.02));
  const legGeo = track(new THREE.CylinderGeometry(0.011, 0.011, 0.45, 8));
  const braceGeo = track(new THREE.CylinderGeometry(0.008, 0.008, 0.41, 6));

  const seats = new THREE.InstancedMesh(seatGeo, chairFabric, TOTAL);
  const backs = new THREE.InstancedMesh(backGeo, chairFabric, TOTAL);
  const legs = new THREE.InstancedMesh(legGeo, chairFrame, TOTAL * 4);
  const braces = new THREE.InstancedMesh(braceGeo, chairFrame, TOTAL * 2);
  seats.castShadow = backs.castShadow = true;
  seats.receiveShadow = backs.receiveShadow = true;

  let ci = 0, li = 0, bi = 0;
  for (let r = 0; r < ROWS; r++) {
    const z = -1.6 + r * 0.96;
    for (const side of [-1, 1]) {
      for (let k = 0; k < PER_SIDE; k++) {
        const x = side * (1.12 + k * 0.58) + (hash(ci * 3.1) - 0.5) * 0.028;
        const yaw = (hash(ci * 5.7) - 0.5) * 0.055; // subtle lived-in post-meeting twist
        const cosY = Math.cos(yaw);
        const sinY = Math.sin(yaw);

        dummy.position.set(x, 0.45, z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        seats.setMatrixAt(ci, dummy.matrix);

        dummy.position.set(x + sinY * 0.2, 0.72, z + cosY * 0.2);
        dummy.rotation.set(-0.08, yaw, 0);
        dummy.updateMatrix();
        backs.setMatrixAt(ci, dummy.matrix);

        for (const lx of [-0.195, 0.195]) {
          for (const lz of [-0.185, 0.185]) {
            const wx = x + lx * cosY + lz * sinY;
            const wz = z - lx * sinY + lz * cosY;
            dummy.position.set(wx, 0.225, wz);
            dummy.rotation.set(0, yaw, 0);
            dummy.updateMatrix();
            legs.setMatrixAt(li++, dummy.matrix);
          }
        }
        // Side horizontal stretcher bars connecting front & back legs
        for (const lx of [-0.195, 0.195]) {
          dummy.position.set(x + lx * cosY, 0.16, z - lx * sinY);
          dummy.rotation.set(Math.PI / 2, 0, -yaw);
          dummy.updateMatrix();
          braces.setMatrixAt(bi++, dummy.matrix);
        }
        ci++;
      }
    }
  }
  for (const im of [seats, backs, legs, braces]) {
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    group.add(im);
  }

  // Rear green EXIT sign above exit doors
  const exitCv = document.createElement('canvas');
  exitCv.width = 256;
  exitCv.height = 96;
  const ex = exitCv.getContext('2d')!;
  ex.fillStyle = '#0e4822';
  ex.fillRect(0, 0, 256, 96);
  ex.strokeStyle = '#62e088';
  ex.lineWidth = 5;
  ex.strokeRect(6, 6, 244, 84);
  ex.fillStyle = '#dfffe8';
  ex.font = '800 52px Arial, sans-serif';
  ex.textAlign = 'center';
  ex.textBaseline = 'middle';
  ex.fillText('EXIT', 128, 51);
  const exitMat = track(new THREE.MeshBasicMaterial({ map: track(new THREE.CanvasTexture(exitCv)) }));
  const exitSign = add(group, track(new THREE.PlaneGeometry(0.46, 0.17)), exitMat, -3.2, 3.3, 9.92, false);
  exitSign.rotation.y = Math.PI;

  // ==================== 6. PHYSICALLY CALIBRATED STAGE & AUDITORIUM LIGHTING ====================
  // 1. Hero warm-neutral profile key directly illuminating the Chairman's Address page & lectern!
  const spot = new THREE.SpotLight('#ffebd2', 44, 15, THREE.MathUtils.degToRad(34), 0.65, 2);
  spot.position.set(0.35, 4.42, -2.25);
  spot.target.position.set(0, STAGE_Y + LEC_H, LEC_Z);
  spot.castShadow = true;
  spot.shadow.mapSize.set(2048, 2048);
  spot.shadow.bias = -0.00025;
  spot.shadow.normalBias = 0.005;
  spot.shadow.radius = 3.5;
  group.add(spot, spot.target);

  // 2. Wide warm stage banner & curtain wash (even illumination across the entire Cosmos AGM banner!)
  const bannerWash = new THREE.RectAreaLight('#ffe3be', 5.4, 7.6, 1.5);
  bannerWash.position.set(0, STAGE_Y + 3.45, -5.2);
  bannerWash.lookAt(0, STAGE_Y + 2.75, -7.4);
  group.add(bannerWash);

  // 3. Dimmed warm ceiling house downlights over the empty rows of maroon banquet chairs (decay 2 calibrated!)
  const canMat = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 1.3) }));
  for (const lz of [-0.6, 2.4, 5.4]) {
    for (const lx of [-3.4, 0, 3.4]) {
      // Visible recessed ceiling downlight fixture
      const disc = add(group, track(new THREE.CircleGeometry(0.085, 14)), canMat, lx, HALL_H - 0.02, lz, false);
      disc.rotation.x = Math.PI / 2;
    }
    // One calibrated warm overhead pool per row band (budget-friendly 3 spotlights total)
    const house = new THREE.SpotLight('#ffcf9a', 34, 14, THREE.MathUtils.degToRad(68), 0.88, 2);
    house.position.set(0, HALL_H - 0.1, lz);
    house.target.position.set(0, 0, lz);
    group.add(house, house.target);
  }

  // 4. Warm architectural bounce + subtle cool-indigo shadow fill so chairs & wood walls read richly
  const hemi = new THREE.HemisphereLight('#7888a6', '#2e1819', 0.52);
  group.add(hemi);
  const stageRim = new THREE.DirectionalLight('#b9c9e4', 0.28);
  stageRim.position.set(-4, 4.5, -2);
  group.add(stageRim);

  // ==================== 7. CAMERA CHOREOGRAPHY (MACRO -> SWEEPING HALL REVEAL) ====================
  const pageY = STAGE_Y + LEC_H + 0.04;
  const pose = (f: number): Sc05CameraPose => {
    const p = smooth(32, 184, f);
    const pos: [number, number, number] = [
      THREE.MathUtils.lerp(-0.04, 1.15, p),
      THREE.MathUtils.lerp(pageY + 0.34, 1.88, p),
      THREE.MathUtils.lerp(LEC_Z + 0.16, 4.45, p),
    ];
    const tgt: [number, number, number] = [
      THREE.MathUtils.lerp(0.015, 0.0, p),
      THREE.MathUtils.lerp(pageY, STAGE_Y + 1.55, p),
      THREE.MathUtils.lerp(LEC_Z + 0.03, -5.9, p),
    ];
    return {
      position: pos,
      target: tgt,
      fov: THREE.MathUtils.lerp(30, 42, p),
      focusDistance: Math.hypot(pos[0] - tgt[0], pos[1] - tgt[1], pos[2] - tgt[2]),
      focusRange: THREE.MathUtils.lerp(0.18, 12, p),
      bokehScale: THREE.MathUtils.lerp(1.0, 0.22, p),
      lampPos: [-0.22, 1.24, -0.14],
      lampTarget: [0, 0, 0],
      lampIntensityMul: 0,
    };
  };

  group.visible = false;
  return {
    group,
    scale: 'room',
    background: new THREE.Color('#0c0a0b'),
    fog: new THREE.FogExp2('#0e0a0b', 0.022),
    update: () => {},
    pose,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
