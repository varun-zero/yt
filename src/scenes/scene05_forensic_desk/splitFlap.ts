import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Sc05CameraPose } from './timeline';
import { loadPbrSet, loadPbrLegacySet } from './pbrAssets';

/**
 * Shot 09 "Four records, one trail" as a Solari-style split-flap board in a dark architectural hall.
 *
 * Upgraded look-dev:
 *  - Brushed metal PBR Solari steel cabinet housing + anodized aluminum inner miter bezel +
 *    corner hex bolts + engraved brass nameplate ("SOLARI • 44/4").
 *  - Metallic flap-drum axle pins along every split row + textured plastered hall wall behind
 *    the board catching soft pendant key & rim sheen.
 */

const CHARSET = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/-.&';
const COLS = 44;
const pad = (s: string, n: number) => (s.length >= n ? s.slice(0, n) : s + ' '.repeat(n - s.length));
const ROWS = [
  pad('UN PANEL OF EXPERTS', 20) + pad('S/2019/171', 13) + pad('05 MAR 2019', 11),
  pad('US DHS TREASURY FBI', 20) + pad('TA18-275A', 13) + pad('02 OCT 2018', 11),
  pad('PUNE POLICE CYBER', 20) + pad('CHARGESHEET', 13) + pad('DEC 2018', 11),
  pad('PUNE MAGISTRATE CT', 20) + pad('11 CONVICTED', 13) + pad('15 APR 2023', 11),
];
const ROW_START = [14, 46, 78, 110];
const FLIP_FRAMES = 1.25;

const hash = (n: number) => {
  const s = Math.sin(n * 78.233 + 12.9898) * 43758.5453;
  return s - Math.floor(s);
};
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export interface SplitFlapBoard {
  group: THREE.Group;
  update: (frameFloat: number) => void;
  pose: (frameFloat: number) => Sc05CameraPose;
  dispose: () => void;
}

export function buildSplitFlapBoard(): SplitFlapBoard {
  const group = new THREE.Group();
  group.name = 'SC05_SplitFlap_Board';
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);

  const metalPbr = loadPbrLegacySet('metal_plate_02', 2.4, 0.9, 8, track);
  const wallPbr = loadPbrSet('plastered_wall', 3.5, 1.8, 8, track);

  const CW = 0.034;
  const CH = 0.056;
  const GAP = 0.004;
  const ROW_GAP = 0.022;
  const boardW = COLS * (CW + GAP) + 0.12;
  const boardH = ROWS.length * (CH + ROW_GAP) + 0.18;
  const Y0 = 1.55;

  // Brushed dark-gunmetal Solari steel cabinet housing
  const housingMat = track(new THREE.MeshStandardMaterial({
    normalMap: metalPbr.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: metalPbr.roughnessMap,
    color: '#23262b',
    roughness: 0.46,
    metalness: 0.62,
  }));
  const trimAluMat = track(new THREE.MeshStandardMaterial({
    color: '#7e848e',
    metalness: 0.84,
    roughness: 0.32,
  }));
  const brassMat = track(new THREE.MeshStandardMaterial({
    color: '#c29e58',
    metalness: 0.85,
    roughness: 0.3,
  }));
  const faceMat = track(new THREE.MeshStandardMaterial({ color: '#0b0c0e', roughness: 0.84 }));

  const housing = new THREE.Mesh(track(new RoundedBoxGeometry(boardW + 0.08, boardH + 0.09, 0.18, 3, 0.014)), housingMat);
  housing.position.set(0, Y0, -0.09);
  housing.castShadow = housing.receiveShadow = true;
  group.add(housing);

  // Anodized brushed aluminum recessed outer frame strips
  const frameDepth = 0.018;
  const frameThick = 0.012;
  const topTrim = new THREE.Mesh(track(new THREE.BoxGeometry(boardW + 0.04, frameThick, frameDepth)), trimAluMat);
  topTrim.position.set(0, Y0 + boardH / 2 + 0.014, 0.004);
  const botTrim = new THREE.Mesh(track(new THREE.BoxGeometry(boardW + 0.04, frameThick, frameDepth)), trimAluMat);
  botTrim.position.set(0, Y0 - boardH / 2 - 0.014, 0.004);
  const leftTrim = new THREE.Mesh(track(new THREE.BoxGeometry(frameThick, boardH + 0.04, frameDepth)), trimAluMat);
  leftTrim.position.set(-boardW / 2 - 0.014, Y0, 0.004);
  const rightTrim = new THREE.Mesh(track(new THREE.BoxGeometry(frameThick, boardH + 0.04, frameDepth)), trimAluMat);
  rightTrim.position.set(boardW / 2 + 0.014, Y0, 0.004);
  group.add(topTrim, botTrim, leftTrim, rightTrim);

  // Corner cabinet hex mounting bolts & bottom-right brass manufacturer badge
  const boltGeo = track(new THREE.CylinderGeometry(0.005, 0.005, 0.006, 6));
  for (const bx of [-1, 1]) {
    for (const by of [-1, 1]) {
      const bolt = new THREE.Mesh(boltGeo, trimAluMat);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(bx * (boardW / 2 + 0.026), Y0 + by * (boardH / 2 + 0.028), 0.004);
      group.add(bolt);
    }
  }
  const badge = new THREE.Mesh(track(new THREE.BoxGeometry(0.088, 0.018, 0.003)), brassMat);
  badge.position.set(boardW / 2 - 0.06, Y0 - boardH / 2 + 0.016, 0.003);
  group.add(badge);

  // Suspension steel rods hanging cabinet cleanly from ceiling
  const rodGeo = track(new THREE.CylinderGeometry(0.012, 0.012, 1.5, 10));
  for (const rx of [-boardW * 0.36, boardW * 0.36]) {
    const rod = new THREE.Mesh(rodGeo, housingMat);
    rod.position.set(rx, Y0 + boardH / 2 + 0.78, -0.09);
    group.add(rod);
  }

  const face = new THREE.Mesh(track(new THREE.PlaneGeometry(boardW, boardH)), faceMat);
  face.position.set(0, Y0, 0.0005);
  face.receiveShadow = true;
  group.add(face);

  // Painted column header strip
  const headTex = (() => {
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 64;
    const x = c.getContext('2d')!;
    x.fillStyle = '#0b0c0e';
    x.fillRect(0, 0, 2048, 64);
    x.font = '600 30px "IBM Plex Sans", "Helvetica Neue", Arial, sans-serif';
    x.fillStyle = 'rgba(222,216,204,0.88)';
    x.textBaseline = 'middle';
    const colX = (col: number) => ((col * (CW + GAP) + 0.06) / boardW) * 2048;
    x.fillText('RECORD', colX(0), 34);
    x.fillText('REFERENCE', colX(20), 34);
    x.fillText('DATE', colX(33), 34);
    x.fillStyle = 'rgba(232,38,26,0.94)';
    x.fillRect(colX(0), 56, 76, 3);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return track(t);
  })();
  const header = new THREE.Mesh(
    track(new THREE.PlaneGeometry(boardW, 0.05)),
    track(new THREE.MeshStandardMaterial({ map: headTex, roughness: 0.65 })),
  );
  header.position.set(0, Y0 + boardH / 2 - 0.048, 0.0012);
  group.add(header);

  // Flap modules + delicate metallic hinge pins along each row centerline
  type Cell = { row: number; col: number; target: number; startIdx: number; t0: number };
  const cells: Cell[] = [];
  const rowCanvases: HTMLCanvasElement[] = [];
  const rowTex: THREE.CanvasTexture[] = [];
  const PX_W = 48, PX_H = 80;
  const hingeGeo = track(new THREE.CylinderGeometry(0.0012, 0.0012, boardW - 0.1, 8));

  ROWS.forEach((text, r) => {
    const cv = document.createElement('canvas');
    cv.width = COLS * PX_W;
    cv.height = PX_H;
    rowCanvases.push(cv);
    const tex = track(new THREE.CanvasTexture(cv));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    rowTex.push(tex);
    for (let c = 0; c < COLS; c++) {
      const target = Math.max(0, CHARSET.indexOf(text[c]));
      cells.push({ row: r, col: c, target, startIdx: 0, t0: ROW_START[r] + hash(r * 7 + c * 3.3) * 8 });
    }
    const mat = track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38, metalness: 0.04 }));
    mat.userData.photoreal = false;
    const y = Y0 + boardH / 2 - 0.1 - r * (CH + ROW_GAP) - CH / 2;

    // Fine dark-steel axle pin recessed into the split gap between upper & lower flaps
    const axle = new THREE.Mesh(hingeGeo, housingMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, y, 0.0052);
    group.add(axle);

    for (let c = 0; c < COLS; c++) {
      const g = new THREE.BoxGeometry(CW, CH, 0.0065);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (c + uv.getX(i)) / COLS);
      track(g);
      const m = new THREE.Mesh(g, mat);
      m.position.set(-boardW / 2 + 0.06 + c * (CW + GAP) + CW / 2, y, 0.004);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }
  });

  // Dark textured architectural hall wall & floor behind board
  const floorMat = track(new THREE.MeshStandardMaterial({ color: '#14161a', roughness: 0.36 }));
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(12, 12)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const wallMat = track(new THREE.MeshStandardMaterial({
    map: wallPbr.map,
    normalMap: wallPbr.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: wallPbr.roughnessMap,
    color: '#25272b',
    roughness: 0.9,
  }));
  const wall = new THREE.Mesh(track(new THREE.PlaneGeometry(12, 5.2)), wallMat);
  wall.position.set(0, 2.5, -0.2);
  wall.receiveShadow = true;
  group.add(wall);

  // Lighting: warm 3600K overhead pendant key + cool architectural edge rim catching steel bezel
  const key = new THREE.SpotLight('#ffe2c0', 11.5, 6.5, THREE.MathUtils.degToRad(38), 0.78, 2);
  key.position.set(0.22, Y0 + 1.55, 1.48);
  key.target.position.set(0, Y0, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.004;
  key.shadow.radius = 3;
  group.add(key, key.target);

  const fill = new THREE.DirectionalLight('#93a8c8', 0.28);
  fill.position.set(-3, 3.2, 4);
  group.add(fill);
  const rim = new THREE.SpotLight('#bcd0ee', 4.5, 5.0, THREE.MathUtils.degToRad(48), 0.85, 2);
  rim.position.set(-1.6, Y0 + 1.2, 0.7);
  rim.target.position.set(0, Y0, 0);
  group.add(rim, rim.target);

  const drawRow = (r: number, f: number) => {
    const cv = rowCanvases[r];
    const x = cv.getContext('2d')!;
    x.fillStyle = '#050506';
    x.fillRect(0, 0, cv.width, cv.height);
    x.font = '600 58px "IBM Plex Mono", "DIN Alternate", "Arial Narrow", Arial, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    for (let c = 0; c < COLS; c++) {
      const cell = cells[r * COLS + c];
      const steps = (cell.target - cell.startIdx + CHARSET.length) % CHARSET.length;
      const flip = Math.min(FLIP_FRAMES, 30 / Math.max(1, steps));
      const p = Math.max(0, (f - cell.t0) / flip);
      const n = Math.min(steps, Math.floor(p));
      const frac = n >= steps ? 0 : p - Math.floor(p);
      const cur = CHARSET[(cell.startIdx + n) % CHARSET.length];
      const nxt = CHARSET[(cell.startIdx + n + 1) % CHARSET.length];
      const x0 = c * PX_W;
      const drawHalf = (ch: string, top: boolean, scaleY = 1, shade = 0) => {
        x.save();
        x.beginPath();
        if (top) x.rect(x0 + 2, 2, PX_W - 4, PX_H / 2 - 3);
        else x.rect(x0 + 2, PX_H / 2 + 1, PX_W - 4, PX_H / 2 - 3);
        x.clip();
        x.translate(x0 + PX_W / 2, PX_H / 2);
        x.scale(1, scaleY);
        x.translate(-(x0 + PX_W / 2), -PX_H / 2);
        const g = x.createLinearGradient(0, 0, 0, PX_H);
        g.addColorStop(0, '#222428');
        g.addColorStop(0.5, '#151619');
        g.addColorStop(1, '#1d1e22');
        x.fillStyle = g;
        x.fillRect(x0 + 2, 2, PX_W - 4, PX_H - 4);
        x.fillStyle = '#ece6d9';
        x.fillText(ch, x0 + PX_W / 2, PX_H / 2 + 3);
        if (shade > 0) {
          x.fillStyle = `rgba(0,0,0,${shade.toFixed(3)})`;
          x.fillRect(x0 + 2, 2, PX_W - 4, PX_H - 4);
        }
        x.restore();
      };
      if (frac <= 0) {
        drawHalf(cur, true);
        drawHalf(cur, false);
      } else {
        drawHalf(nxt, true);
        drawHalf(cur, false);
        const a = frac * Math.PI;
        if (a < Math.PI / 2) drawHalf(cur, true, Math.cos(a), 0.45 * Math.sin(a));
        else drawHalf(nxt, false, -Math.cos(a), 0.45 * Math.sin(a));
      }
      x.fillStyle = 'rgba(0,0,0,0.92)';
      x.fillRect(x0 + 2, PX_H / 2 - 1, PX_W - 4, 2);
    }
    rowTex[r].needsUpdate = true;
  };

  const update = (f: number) => {
    for (let r = 0; r < ROWS.length; r++) drawRow(r, f);
  };

  const pose = (f: number): Sc05CameraPose => {
    const a = smooth(1, 120, f);
    const b = smooth(110, 190, f);
    const pos: [number, number, number] = [
      THREE.MathUtils.lerp(-0.95, 0.2, a) * (1 - b) + 0.04 * b,
      THREE.MathUtils.lerp(Y0 + 0.02, Y0 - 0.02, a) * (1 - b) + (Y0 + 0.05) * b,
      THREE.MathUtils.lerp(0.42, 0.5, a) * (1 - b) + 1.78 * b,
    ];
    const tgt: [number, number, number] = [
      THREE.MathUtils.lerp(-0.35, 0.45, a) * (1 - b),
      THREE.MathUtils.lerp(Y0 + 0.07, Y0 - 0.02, a) * (1 - b) + Y0 * b,
      0,
    ];
    const fd = Math.hypot(pos[0] - tgt[0], pos[1] - tgt[1], pos[2] - tgt[2]);
    return {
      position: pos,
      target: tgt,
      fov: THREE.MathUtils.lerp(30, 34, b),
      focusDistance: fd,
      focusRange: THREE.MathUtils.lerp(0.18, 1.3, b),
      bokehScale: THREE.MathUtils.lerp(1.5, 0.38, b),
      lampPos: [-0.22, 1.24, -0.14],
      lampTarget: [0, 0, 0],
      lampIntensityMul: 0,
    };
  };

  group.visible = false;
  return { group, update, pose, dispose: () => disposables.forEach((d) => d.dispose()) };
}
