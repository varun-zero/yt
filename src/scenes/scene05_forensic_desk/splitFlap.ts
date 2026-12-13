import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Sc05CameraPose } from './timeline';

/**
 * Shot 09 "Four records, one trail" as a Solari-style split-flap board in a dark hall.
 * Every character is a flap module that physically cycles through the drum (A..Z 0..9 /-.&) until
 * it lands, staggered per row like a real board settling. Fully deterministic in frameFloat.
 *
 * Rows (sourced; see textures.ts four-records card):
 *   UN Panel of Experts      S/2019/171      05 MAR 2019
 *   US DHS-Treasury-FBI      TA18-275A       02 OCT 2018
 *   Pune Police cyber cell   Charge sheet    DEC 2018
 *   Pune magistrate court    11 convicted    15 APR 2023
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
const FLIP_FRAMES = 1.25; // one flap fall ≈ 52 ms at 24 fps, like a real Solari drum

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

  const CW = 0.034; // module width (m)
  const CH = 0.056; // module height
  const GAP = 0.004;
  const ROW_GAP = 0.022;
  const boardW = COLS * (CW + GAP) + 0.12;
  const boardH = ROWS.length * (CH + ROW_GAP) + 0.16;
  const Y0 = 1.55; // board centre height (m)

  // housing: painted steel cabinet with a recessed face
  const housingMat = track(new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.55, metalness: 0.35 }));
  const faceMat = track(new THREE.MeshStandardMaterial({ color: '#0c0d0f', roughness: 0.8 }));
  const housing = new THREE.Mesh(track(new RoundedBoxGeometry(boardW + 0.06, boardH + 0.08, 0.16, 3, 0.012)), housingMat);
  housing.position.set(0, Y0, -0.08);
  housing.castShadow = housing.receiveShadow = true;
  group.add(housing);
  const face = new THREE.Mesh(track(new THREE.PlaneGeometry(boardW, boardH)), faceMat);
  face.position.set(0, Y0, 0.0005);
  face.receiveShadow = true;
  group.add(face);

  // painted header strip
  const headTex = (() => {
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 64;
    const x = c.getContext('2d')!;
    x.fillStyle = '#0c0d0f';
    x.fillRect(0, 0, 2048, 64);
    x.font = '600 30px "IBM Plex Sans", "Helvetica Neue", Arial, sans-serif';
    x.fillStyle = 'rgba(214,208,196,0.85)';
    x.textBaseline = 'middle';
    const colX = (col: number) => ((col * (CW + GAP) + 0.06) / boardW) * 2048;
    x.fillText('RECORD', colX(0), 34);
    x.fillText('REFERENCE', colX(20), 34);
    x.fillText('DATE', colX(33), 34);
    x.fillStyle = 'rgba(232,36,24,0.9)';
    x.fillRect(colX(0), 56, 70, 3);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return track(t);
  })();
  const header = new THREE.Mesh(track(new THREE.PlaneGeometry(boardW, 0.05)), track(new THREE.MeshStandardMaterial({ map: headTex, roughness: 0.7 })));
  header.position.set(0, Y0 + boardH / 2 - 0.045, 0.001);
  group.add(header);

  // flap modules: geometry per cell (two halves with a hairline split) sharing one row texture
  type Cell = { row: number; col: number; target: number; startIdx: number; t0: number };
  const cells: Cell[] = [];
  const rowCanvases: HTMLCanvasElement[] = [];
  const rowTex: THREE.CanvasTexture[] = [];
  const PX_W = 48, PX_H = 80;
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
      // real boards cycle from wherever the drum last stopped; cap cycles so a row settles in ~1.5 s
      const startIdx = 0;
      cells.push({ row: r, col: c, target, startIdx, t0: ROW_START[r] + hash(r * 7 + c * 3.3) * 8 });
    }
    // one plane per cell so every module has its own bevel/shadow; UVs pick its slot in the row texture
    const mat = track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.0 }));
    mat.userData.photoreal = false;
    const y = Y0 + boardH / 2 - 0.09 - r * (CH + ROW_GAP) - CH / 2;
    for (let c = 0; c < COLS; c++) {
      const g = new THREE.BoxGeometry(CW, CH, 0.006);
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

  // floor + back wall of the dark hall, only to catch spill and give depth
  const floorMat = track(new THREE.MeshStandardMaterial({ color: '#15161a', roughness: 0.35, metalness: 0.0 }));
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(12, 12)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  const wall = new THREE.Mesh(track(new THREE.PlaneGeometry(12, 5)), track(new THREE.MeshStandardMaterial({ color: '#1a1b1e', roughness: 0.9 })));
  wall.position.set(0, 2.5, -0.17);
  wall.receiveShadow = true;
  group.add(wall);

  // practical key: one warm 3500K pendant above-front, plus a faint cool fill from the hall
  const key = new THREE.SpotLight('#ffe0bd', 9, 6, THREE.MathUtils.degToRad(34), 0.8, 2);
  key.position.set(0.2, Y0 + 1.6, 1.4);
  key.target.position.set(0, Y0, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.004;
  key.shadow.radius = 3;
  group.add(key, key.target);
  const fill = new THREE.DirectionalLight('#8ea2c0', 0.18);
  fill.position.set(-3, 3, 4);
  group.add(fill);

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
        g.addColorStop(0, '#202124');
        g.addColorStop(0.5, '#151618');
        g.addColorStop(1, '#1b1c1f');
        x.fillStyle = g;
        x.fillRect(x0 + 2, 2, PX_W - 4, PX_H - 4);
        x.fillStyle = '#e9e4d8';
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
        // static: next char's top already revealed behind, current char's bottom still showing
        drawHalf(nxt, true);
        drawHalf(cur, false);
        const a = frac * Math.PI; // falling flap angle 0..π
        if (a < Math.PI / 2) drawHalf(cur, true, Math.cos(a), 0.45 * Math.sin(a)); // top flap folding down
        else drawHalf(nxt, false, -Math.cos(a), 0.45 * Math.sin(a)); // lands as the new bottom half
      }
      // hairline split + axle shadow
      x.fillStyle = 'rgba(0,0,0,0.9)';
      x.fillRect(x0 + 2, PX_H / 2 - 1, PX_W - 4, 2);
    }
    rowTex[r].needsUpdate = true;
  };

  const update = (f: number) => {
    for (let r = 0; r < ROWS.length; r++) drawRow(r, f);
  };

  // Camera: low oblique macro sliding along row 1 as it settles, then easing back to the full board
  const pose = (f: number): Sc05CameraPose => {
    const a = smooth(1, 120, f);
    const b = smooth(110, 190, f);
    const pos: [number, number, number] = [
      THREE.MathUtils.lerp(-0.95, 0.2, a) * (1 - b) + 0.05 * b,
      THREE.MathUtils.lerp(Y0 + 0.02, Y0 - 0.02, a) * (1 - b) + (Y0 + 0.05) * b,
      THREE.MathUtils.lerp(0.42, 0.5, a) * (1 - b) + 1.72 * b,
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
      focusRange: THREE.MathUtils.lerp(0.18, 1.2, b),
      bokehScale: THREE.MathUtils.lerp(1.6, 0.4, b),
      lampPos: [-0.22, 1.24, -0.14],
      lampTarget: [0, 0, 0],
      lampIntensityMul: 0,
    };
  };

  group.visible = false;
  return { group, update, pose, dispose: () => disposables.forEach((d) => d.dispose()) };
}
