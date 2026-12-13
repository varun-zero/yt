import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Sc05CameraPose } from './timeline';
import { loadPbrSet, loadPbrLegacySet } from './pbrAssets';

/**
 * Shot 04: The Cosmos Co-op. Bank headquarters building (Pune) reconstructed at night in the
 * monsoon: wet asphalt mirroring sodium streetlights and the backlit blue "COSMOS BANK ATM" sign,
 * most office floors dark on a Saturday night, the 5th floor lit, framed by neighbouring Pune
 * apartments, monsoon roadside trees, rooftop equipment, and distant city skyline silhouettes.
 */

const W = 30;
const D = 16;
const GF = 4.2;
const FH = 3.2;
const FLOORS = 7;
const H = GF + FH * FLOORS + 1.0;
const PIER = 2.6;
const LIT_FLOOR = 4;

const hash = (n: number) => {
  const s = Math.sin(n * 91.345 + 47.123) * 43758.5453;
  return s - Math.floor(s);
};
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

export interface CosmosBuilding {
  group: THREE.Group;
  update: (frameFloat: number) => void;
  pose: (frameFloat: number) => Sc05CameraPose;
  dispose: () => void;
}

export function buildCosmosBuilding(): CosmosBuilding {
  const group = new THREE.Group();
  group.name = 'SC05_Cosmos_Building_Night';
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

  // ==================== 1. REAL LOCAL 2K CC0 PBR MATERIALS ====================
  const wallPbr = loadPbrSet('plastered_wall', 2.0, 6.0, 8, track);
  const asphaltPbr = loadPbrSet('asphalt_02', 12, 8, 8, track);
  const metalPbr = loadPbrLegacySet('metal_plate_02', 3.0, 1.0, 8, track);

  const stucco = track(new THREE.MeshStandardMaterial({
    map: wallPbr.map,
    normalMap: wallPbr.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: wallPbr.roughnessMap,
    color: '#c2906a', // weathered Pune peach stucco
    roughness: 0.9,
  }));
  const cladding = track(new THREE.MeshStandardMaterial({
    roughness: 0.78,
    normalMap: wallPbr.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    map: track(canvasTex(1024, 64, (c) => {
      c.fillStyle = '#c8c3b6';
      c.fillRect(0, 0, 1024, 64);
      for (let x = 0; x < 1024; x += 41) {
        c.fillStyle = 'rgba(38,34,28,0.58)';
        c.fillRect(x, 0, 2, 64);
        const a = 0.06 + hash(x) * 0.12;
        c.fillStyle = `rgba(62,54,44,${a.toFixed(3)})`;
        c.fillRect(x + 3 + hash(x + 1) * 28, 16, 4 + hash(x + 2) * 6, 48);
      }
      c.fillStyle = 'rgba(26,22,18,0.62)';
      c.fillRect(0, 59, 1024, 5);
    })),
  }));
  const concrete = track(new THREE.MeshStandardMaterial({
    normalMap: wallPbr.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    color: '#9c968a',
    roughness: 0.9,
  }));
  const brick = track(new THREE.MeshStandardMaterial({
    normalMap: wallPbr.normalMap,
    color: '#7a4536',
    roughness: 0.94,
  }));
  const bronze = track(new THREE.MeshStandardMaterial({
    normalMap: metalPbr.normalMap,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughnessMap: metalPbr.roughnessMap,
    color: '#825236',
    roughness: 0.42,
    metalness: 0.72,
  }));
  const darkShop = track(new THREE.MeshStandardMaterial({ color: '#14161a', roughness: 0.58 }));
  const hedge = track(new THREE.MeshStandardMaterial({ color: '#15251a', roughness: 0.96 }));
  const steelPole = track(new THREE.MeshStandardMaterial({ color: '#464a50', roughness: 0.54, metalness: 0.72 }));

  // ==================== 2. WINDOW BANDS ====================
  const bayW = 1.18;
  const innerW = W - 2 * PIER;
  const bays = Math.floor(innerW / bayW);
  const winH = 1.45;
  const winMats: THREE.MeshStandardMaterial[] = [];

  for (let fl = 0; fl < FLOORS; fl++) {
    const lit: boolean[] = [];
    for (let b = 0; b < bays; b++) {
      lit.push(fl === LIT_FLOOR ? hash(b * 3.1) > 0.16 : hash(fl * 97 + b * 13.7) > 0.96);
    }
    const draw = (c: CanvasRenderingContext2D, emissive: boolean) => {
      const cw = 2048, ch = 128;
      c.fillStyle = emissive ? '#000' : '#0b0f15';
      c.fillRect(0, 0, cw, ch);
      const bw = cw / bays;
      for (let b = 0; b < bays; b++) {
        const x0 = b * bw;
        if (lit[b]) {
          const g = c.createLinearGradient(0, 0, 0, ch);
          const k = emissive ? 1 : 0.16;
          g.addColorStop(0, `rgba(${215 * k},${228 * k},${235 * k},1)`);
          g.addColorStop(0.32, `rgba(${132 * k},${142 * k},${145 * k},1)`);
          g.addColorStop(1, `rgba(${48 * k},${46 * k},${42 * k},1)`);
          c.fillStyle = g;
          c.fillRect(x0, 0, bw, ch);
          // Visible overhead office fluorescent tube fittings
          c.fillStyle = emissive ? 'rgba(255,255,255,0.98)' : 'rgba(235,240,245,0.65)';
          c.fillRect(x0 + bw * 0.18, 24, bw * 0.64, 5);
          if (hash(b * 7.7 + fl) > 0.45) {
            c.fillStyle = emissive ? 'rgba(54,24,28,0.88)' : 'rgba(88,48,52,0.85)';
            const cwid = bw * (0.28 + 0.48 * hash(b + 5.5));
            c.fillRect(x0 + (hash(b) > 0.5 ? 0 : bw - cwid), 4, cwid, ch - 8);
          }
          if (emissive && hash(b * 2.3 + 9) > 0.55) {
            c.fillStyle = 'rgba(0,0,0,0.72)';
            c.fillRect(x0 + bw * 0.28, ch * 0.62, bw * 0.3, ch * 0.26);
          }
        } else if (!emissive) {
          const g = c.createLinearGradient(0, 0, 0, ch);
          g.addColorStop(0, '#131a24');
          g.addColorStop(1, '#1e2125');
          c.fillStyle = g;
          c.fillRect(x0, 0, bw, ch);
          if (hash(b * 5.1 + fl * 3) > 0.68) {
            c.fillStyle = 'rgba(72,42,45,0.6)';
            c.fillRect(x0 + 4, 6, bw - 8, ch - 12);
          }
        }
        // Blue-painted aluminum frames
        c.fillStyle = emissive ? '#000' : '#3d6092';
        c.fillRect(x0, 0, 5, ch);
        c.fillRect(x0 + bw / 2 - 2, 22, 4, ch - 22);
        c.fillRect(x0, 20, bw, 4);
      }
      if (!emissive) {
        c.fillStyle = '#3d6092';
        c.fillRect(0, 0, cw, 6);
        c.fillRect(0, ch - 6, cw, 6);
      }
    };
    const map = track(canvasTex(2048, 128, (c) => draw(c, false)));
    const emap = track(canvasTex(2048, 128, (c) => draw(c, true)));
    const mat = track(new THREE.MeshStandardMaterial({
      map,
      emissiveMap: emap,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: fl === LIT_FLOOR ? 0.72 : 0.48,
      roughness: 0.14,
      metalness: 0.0,
    }));
    mat.userData.photoreal = false;
    winMats.push(mat);
  }

  // ==================== 3. COSMOS BANK MASSING + ROOFTOP DETAILS ====================
  const front = 0;
  add(track(new THREE.BoxGeometry(W - 0.4, H - 0.2, D)), concrete, 0, (H - 0.2) / 2, -D / 2 - 0.4);
  for (const sx of [-1, 1]) {
    add(track(new RoundedBoxGeometry(PIER, H, 1.4, 2, 0.04)), stucco, sx * (W / 2 - PIER / 2), H / 2, front - 0.2);
  }

  const winGeo = track(new THREE.PlaneGeometry(innerW, winH));
  const cladH = FH - winH;
  const cladGeo = track(new THREE.BoxGeometry(innerW, cladH, 0.25));
  const sillGeo = track(new THREE.BoxGeometry(innerW, 0.09, 0.34));
  const chajjaGeo = track(new RoundedBoxGeometry(1.65, 0.14, 0.98, 2, 0.03));

  for (let fl = 0; fl < FLOORS; fl++) {
    const y0 = GF + fl * FH;
    add(cladGeo, cladding, 0, y0 + cladH / 2, front + 0.12);
    const win = add(winGeo, winMats[fl], 0, y0 + cladH + winH / 2, front - 0.06, false);
    win.receiveShadow = false;
    add(sillGeo, concrete, 0, y0 + cladH + 0.04, front + 0.16);
    for (const sx of [-1, 1]) {
      add(chajjaGeo, concrete, sx * (W / 2 - PIER / 2 - 0.2), y0 + FH - 0.05, front + 0.85);
    }
  }
  // Top cladding + parapet coping
  add(track(new THREE.BoxGeometry(innerW, 1.0, 0.25)), cladding, 0, H - 0.5, front + 0.12);
  add(track(new THREE.BoxGeometry(W + 0.3, 0.24, 0.55)), concrete, 0, H + 0.12, front + 0.08);

  // Rooftop brick stair/lift tower + concrete hood + Sintex water tanks + AC condensers + telecom mast
  add(track(new THREE.BoxGeometry(4.2, 3.4, 3.6)), brick, -2.4, H + 1.7, -2.2);
  add(track(new RoundedBoxGeometry(5.0, 0.3, 4.4, 2, 0.04)), concrete, -2.4, H + 3.55, -2.2);
  const tankMat = track(new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.6 }));
  add(track(new THREE.CylinderGeometry(0.65, 0.65, 1.4, 14)), tankMat, 4.6, H + 0.7, -2.6);
  add(track(new THREE.CylinderGeometry(0.65, 0.65, 1.4, 14)), tankMat, 6.2, H + 0.7, -2.6);
  add(track(new THREE.BoxGeometry(1.4, 1.0, 0.8)), steelPole, 9.2, H + 0.5, -1.8);
  // Subtle red rooftop aviation/telecom mast beacon
  add(track(new THREE.CylinderGeometry(0.05, 0.08, 4.5, 8)), steelPole, -2.4, H + 5.8, -2.2, false);
  const beaconMat = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 0.3, 0.2) }));
  add(track(new THREE.SphereGeometry(0.11, 10, 8)), beaconMat, -2.4, H + 8.1, -2.2, false);

  // ==================== 4. MARATHI FACADE SIGN BANDS (LEGIBLE IN NIGHT AMBIENCE) ====================
  const signTex = (text: string, size: number) =>
    track(canvasTex(2048, 168, (c) => {
      c.fillStyle = '#4e485c';
      c.fillRect(0, 0, 2048, 168);
      c.strokeStyle = 'rgba(224,214,196,0.28)';
      c.lineWidth = 6;
      c.strokeRect(8, 8, 2032, 152);
      c.font = `700 ${size}px "Nirmala UI", "Mangal", "Noto Sans Devanagari", sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#eee8dc';
      c.fillText(text, 1024, 88);
    }));
  const sign1Tex = signTex('दि कॉसमॉस को-ऑप. बँक लि.', 102);
  const sign2Tex = signTex('(मल्टिस्टेट शेड्यूल्ड बँक)', 92);
  // Faint architectural dusk-lamp reflectance so Marathi signs read softly at night without looking neon!
  const sign1 = track(new THREE.MeshStandardMaterial({
    map: sign1Tex,
    emissiveMap: sign1Tex,
    emissive: new THREE.Color('#d8c8b0'),
    emissiveIntensity: 0.14,
    roughness: 0.65,
  }));
  const sign2 = track(new THREE.MeshStandardMaterial({
    map: sign2Tex,
    emissiveMap: sign2Tex,
    emissive: new THREE.Color('#c8baa4'),
    emissiveIntensity: 0.1,
    roughness: 0.65,
  }));
  add(track(new THREE.BoxGeometry(14.8, 1.18, 0.1)), sign1, -0.4, GF + 5 * FH + 0.95, front + 0.29, false);
  add(track(new THREE.BoxGeometry(8.8, 1.02, 0.1)), sign2, 1.2, GF + 2 * FH + 0.85, front + 0.29, false);

  // ==================== 5. GROUND FLOOR SHUTTERS & CURVED BRONZE CANOPY ====================
  add(track(new THREE.BoxGeometry(innerW, GF - 0.4, 0.2)), darkShop, 0, (GF - 0.4) / 2, front - 0.6);
  const canopyShape = new THREE.Shape();
  canopyShape.absarc(0, 0, 0.82, -Math.PI / 2, Math.PI / 2, false);
  const canopyGeo = track(new THREE.ExtrudeGeometry(canopyShape, { depth: W + 0.6, bevelEnabled: false, curveSegments: 24 }));
  canopyGeo.rotateY(Math.PI / 2);
  canopyGeo.translate(-(W + 0.6) / 2, 0, 0);
  add(canopyGeo, bronze, 0, GF - 0.2, front + 0.6);
  // Metal shop roller shutters + subtle warm security guard vestibule glow on right bay
  const shutter = track(new THREE.MeshStandardMaterial({
    roughness: 0.48,
    metalness: 0.62,
    map: track(canvasTex(64, 256, (c) => {
      for (let y = 0; y < 256; y += 8) {
        c.fillStyle = '#8b8e92';
        c.fillRect(0, y, 64, 6);
        c.fillStyle = '#33363b';
        c.fillRect(0, y + 6, 64, 2);
      }
    })),
  }));
  for (let i = 0; i < 5; i++) {
    add(track(new THREE.PlaneGeometry(3.8, 3.0)), shutter, -9.8 + i * 4.7, 1.5, front - 0.46, false);
  }

  // ==================== 6. WET MONSOON ROAD, CURB, TREES & PUNE CITY SKYLINE ====================
  const asphaltMat = track(new THREE.MeshPhysicalMaterial({
    map: asphaltPbr.map,
    normalMap: asphaltPbr.normalMap,
    roughnessMap: asphaltPbr.roughnessMap,
    color: '#34363a',
    roughness: 0.56,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
    envMapIntensity: 0.14,
  }));
  const road = add(track(new THREE.PlaneGeometry(160, 80)), asphaltMat, 0, 0, 32, false);
  road.rotation.x = -Math.PI / 2;
  // Painted monsoon-faded road lane dashes
  const laneMat = track(new THREE.MeshStandardMaterial({ color: '#8f8978', roughness: 0.72 }));
  for (let lx = -42; lx <= 42; lx += 7.5) {
    const dash = add(track(new THREE.PlaneGeometry(3.2, 0.22)), laneMat, lx, 0.015, front + 12.5, false);
    dash.rotation.x = -Math.PI / 2;
  }
  // Footpath + curbstone + compound hedge
  add(track(new THREE.BoxGeometry(W + 10, 0.2, 4.2)), concrete, 0, 0.1, front + 2.3);
  add(track(new RoundedBoxGeometry(W - 1.8, 0.92, 1.05, 2, 0.22)), hedge, 0, 0.2 + 0.46, front + 3.6);

  // Detailed neighbouring Pune apartment building on right (with 3D balconies & chajjas — no Lego box!)
  const neighbourMat = track(new THREE.MeshStandardMaterial({
    normalMap: wallPbr.normalMap,
    roughness: 0.9,
    map: track(canvasTex(512, 512, (c) => {
      c.fillStyle = '#7b7460';
      c.fillRect(0, 0, 512, 512);
      for (let r = 0; r < 6; r++) {
        c.fillStyle = 'rgba(28,25,22,0.45)';
        c.fillRect(0, r * 84, 512, 6);
        for (let k = 0; k < 4; k++) {
          const litW = hash(r * 11 + k * 3) > 0.8;
          c.fillStyle = litW ? '#6e583b' : '#14171c';
          c.fillRect(38 + k * 118, 24 + r * 84, 72, 46);
          c.strokeStyle = '#383a3e';
          c.lineWidth = 3;
          c.strokeRect(38 + k * 118, 24 + r * 84, 72, 46);
        }
      }
    })),
    emissiveMap: track(canvasTex(512, 512, (c) => {
      c.fillStyle = '#000';
      c.fillRect(0, 0, 512, 512);
      for (let r = 0; r < 6; r++) {
        for (let k = 0; k < 4; k++) {
          if (hash(r * 11 + k * 3) > 0.8) {
            const g = c.createLinearGradient(0, 24 + r * 84, 0, 70 + r * 84);
            g.addColorStop(0, '#ffd89a');
            g.addColorStop(1, '#b57b42');
            c.fillStyle = g;
            c.fillRect(41 + k * 118, 27 + r * 84, 66, 40);
            // Window mullion & curtain silhouette so windows aren't flat yellow squares!
            c.fillStyle = 'rgba(22,16,12,0.75)';
            c.fillRect(41 + k * 118, 27 + r * 84, 18, 40);
            c.fillRect(72 + k * 118, 27 + r * 84, 3, 40);
          }
        }
      }
    })),
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.45,
  }));
  const nX = W / 2 + 8.2;
  add(track(new THREE.BoxGeometry(12.5, 18, 12)), neighbourMat, nX, 9.0, -3.8);
  // 3D floor slab ledges & parapet on neighbour block
  for (let nf = 1; nf <= 6; nf++) {
    add(track(new THREE.BoxGeometry(12.9, 0.22, 12.5)), concrete, nX, nf * 2.95, -3.6, false);
  }

  // Left-side commercial building & distant Pune urban skyline silhouettes (eliminates empty void!)
  const cityMat = track(new THREE.MeshStandardMaterial({ color: '#17191f', roughness: 0.94 }));
  const cityWinMat = track(new THREE.MeshBasicMaterial({ color: '#c49860' }));
  // Left adjacent block
  add(track(new THREE.BoxGeometry(14, 15, 12)), neighbourMat, -W / 2 - 11.5, 7.5, -5.5);
  // 14 distant Pune skyline blocks receding into the overcast monsoon haze
  const skylineSpecs: [number, number, number, number, number][] = [
    [-46, 16, -26, 14, 12], [-32, 21, -34, 15, 14], [-18, 24, -46, 16, 14],
    [4, 19, -48, 18, 14], [24, 23, -38, 14, 12], [38, 17, -28, 15, 12],
    [52, 20, -24, 16, 14], [-58, 14, -14, 14, 12], [44, 14, -10, 12, 12],
    [-38, 12, -16, 11, 10], [28, 28, -55, 18, 16], [-6, 26, -58, 18, 16],
  ];
  skylineSpecs.forEach(([bx, bh, bz, bw, bd], idx) => {
    add(track(new THREE.BoxGeometry(bw, bh, bd)), cityMat, bx, bh / 2, bz, false);
    // Scattered warm distant apartment lights
    for (let w = 0; w < 4; w++) {
      if (hash(idx * 17 + w * 5.3) > 0.35) {
        add(
          track(new THREE.PlaneGeometry(1.1, 0.85)),
          cityWinMat,
          bx + (hash(idx + w * 2.1) - 0.5) * (bw * 0.65),
          3.5 + hash(idx * 3 + w * 4.7) * (bh - 5.0),
          bz + bd / 2 + 0.08,
          false,
        );
      }
    }
  });

  // Monsoon wet roadside tree silhouettes framing left & right edges
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: '#1e1915', roughness: 0.95 }));
  const leafMat = track(new THREE.MeshStandardMaterial({ color: '#131f16', roughness: 0.92 }));
  for (const [tx, tz, sc] of [[-21.5, 5.2, 1.15], [22.8, 5.6, 1.0], [-25.5, 11.5, 0.95]] as const) {
    add(track(new THREE.CylinderGeometry(0.18 * sc, 0.28 * sc, 3.8 * sc, 8)), trunkMat, tx, 1.9 * sc, tz, false);
    for (let k = 0; k < 4; k++) {
      add(
        track(new THREE.DodecahedronGeometry((2.1 + hash(k + tx) * 0.9) * sc, 1)),
        leafMat,
        tx + (hash(k * 3.1 + tx) - 0.5) * 2.4,
        (4.2 + hash(k * 7.2) * 1.5) * sc,
        tz + (hash(k * 5.4) - 0.5) * 1.8,
        false,
      );
    }
  }

  // ==================== 7. FIXED BACKLIT "COSMOS BANK ATM" BOX SIGN (NO TEXT CLIPPING!) ====================
  const atmFace = track(canvasTex(512, 384, (c) => {
    c.fillStyle = '#1b4b9c';
    c.fillRect(0, 0, 512, 384);
    c.strokeStyle = '#e8edf5';
    c.lineWidth = 10;
    c.strokeRect(14, 14, 484, 356);
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(82, 110, 34, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#d6302a';
    c.beginPath();
    c.arc(82, 110, 20, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#ffffff';
    // Calibrated font size so "COSMOS BANK" has generous padding on right!
    c.font = '700 42px "IBM Plex Sans", Arial, sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText('COSMOS BANK', 132, 112);
    c.font = '800 144px "IBM Plex Sans", Arial, sans-serif';
    c.textAlign = 'center';
    c.fillText('ATM', 256, 268);
  }));
  const atmSignMat = track(new THREE.MeshStandardMaterial({
    map: atmFace,
    emissiveMap: atmFace,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 1.25,
    roughness: 0.28,
  }));
  atmSignMat.userData.photoreal = false;
  const poleX = -W / 2 - 1.5;
  add(track(new THREE.CylinderGeometry(0.06, 0.075, 4.4, 12)), steelPole, poleX, 2.2, front + 4.6);
  add(track(new THREE.BoxGeometry(2.05, 1.52, 0.24)), atmSignMat, poleX + 0.72, 4.65, front + 4.6);
  const atmGlow = new THREE.PointLight('#6f95e0', 7.5, 10, 2);
  atmGlow.position.set(poleX + 0.72, 4.4, front + 5.5);
  group.add(atmGlow);

  // ==================== 8. SODIUM STREETLIGHTS & MONSOON ATMOSPHERE ====================
  const headMat = track(new THREE.MeshStandardMaterial({ color: '#282a2e', roughness: 0.5 }));
  const lampLens = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(4.0, 2.3, 0.9) }));
  const lights: THREE.SpotLight[] = [];
  for (const [i, lx] of [[0, -6.5], [1, 13.0]] as const) {
    const lz = front + 7.6;
    add(track(new THREE.CylinderGeometry(0.08, 0.115, 9.2, 12)), steelPole, lx, 4.6, lz);
    const arm = add(track(new THREE.BoxGeometry(0.08, 0.08, 2.2)), steelPole, lx, 9.1, lz - 1.0, false);
    arm.castShadow = false;
    add(track(new THREE.BoxGeometry(0.52, 0.18, 0.92)), headMat, lx, 9.04, lz - 2.1, false);
    const lens = add(track(new THREE.PlaneGeometry(0.42, 0.74)), lampLens, lx, 8.94, lz - 2.1, false);
    lens.rotation.x = Math.PI / 2;

    const sl = new THREE.SpotLight('#ffab5e', 560, 32, THREE.MathUtils.degToRad(64), 0.75, 2);
    sl.position.set(lx, 8.85, lz - 2.1);
    sl.target.position.set(lx, 0, lz - 5.5);
    if (i === 0) {
      sl.castShadow = true;
      sl.shadow.mapSize.set(2048, 2048);
      sl.shadow.bias = -0.0004;
      sl.shadow.normalBias = 0.03;
      sl.shadow.radius = 3;
      sl.shadow.camera.near = 0.5;
      sl.shadow.camera.far = 32;
    }
    group.add(sl, sl.target);
    lights.push(sl);
  }

  // Monsoon overcast sky bounce + soft cool facade key + lit 5th-floor window spill
  group.add(new THREE.HemisphereLight('#464c5a', '#16110d', 0.34));
  const facadeFill = new THREE.DirectionalLight('#7c8aa4', 0.22);
  facadeFill.position.set(-20, 40, 60);
  group.add(facadeFill);
  const spill = new THREE.RectAreaLight('#d6e6f2', 2.4, innerW, 1.3);
  spill.position.set(0, GF + LIT_FLOOR * FH + cladH + winH / 2, front + 0.45);
  spill.lookAt(0, GF + LIT_FLOOR * FH, front + 6);
  group.add(spill);

  // Monsoon drizzle streaks (deterministic per frame)
  const N_RAIN = 1400;
  const rainPos = new Float32Array(N_RAIN * 6);
  const rainGeo = track(new THREE.BufferGeometry());
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = track(new THREE.LineBasicMaterial({ color: '#9eaab8', transparent: true, opacity: 0.1, depthWrite: false }));
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  group.add(rain);

  const update = (f: number) => {
    const t = f / 24;
    for (let i = 0; i < N_RAIN; i++) {
      const x = (hash(i * 1.7) - 0.5) * 60;
      const z = front + 2 + hash(i * 2.9) * 40;
      const speed = 7.5 + hash(i * 4.1) * 2.5;
      const y = 24 - (((t * speed + hash(i * 3.3) * 24) % 24) + 24) % 24;
      const o = i * 6;
      rainPos[o] = x; rainPos[o + 1] = y; rainPos[o + 2] = z;
      rainPos[o + 3] = x + 0.03; rainPos[o + 4] = y - 0.3; rainPos[o + 5] = z;
    }
    rainGeo.attributes.position.needsUpdate = true;
    lights[1].intensity = 560 * (0.94 + 0.06 * Math.sin(f * 1.7) * Math.sin(f * 0.31));
  };

  // Drone push-in rising toward the lit 5th-floor window band
  const pose = (f: number): Sc05CameraPose => {
    const p = smooth(1, 192, f);
    const litY = GF + LIT_FLOOR * FH + cladH + winH / 2;
    const pos: [number, number, number] = [
      THREE.MathUtils.lerp(-7.2, -13.2, p),
      THREE.MathUtils.lerp(3.4, litY + 1.1, p),
      THREE.MathUtils.lerp(46, 18, p),
    ];
    const tgt: [number, number, number] = [
      THREE.MathUtils.lerp(0.6, 2.2, p),
      THREE.MathUtils.lerp(H * 0.46, litY - 0.3, p),
      front,
    ];
    return {
      position: pos,
      target: tgt,
      fov: THREE.MathUtils.lerp(46, 38, p),
      focusDistance: Math.hypot(pos[0] - tgt[0], pos[1] - tgt[1], pos[2] - tgt[2]),
      focusRange: 65,
      bokehScale: 0,
      lampPos: [-0.22, 1.24, -0.14],
      lampTarget: [0, 0, 0],
      lampIntensityMul: 0,
    };
  };

  // Textured overcast monsoon night sky with low amber sodium cloud bounce
  const skyMat = track(new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `varying vec3 vW; void main(){ vW = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vW;
      float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise2(vec2 p){
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
                   mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main(){
        float h = clamp(vW.y, 0.0, 1.0);
        vec2 cp = vW.xz / (h + 0.28) * 1.8;
        float cloud = noise2(cp) * 0.6 + noise2(cp * 2.3 + 4.1) * 0.4;
        vec3 horizon = vec3(0.11, 0.082, 0.062) * (0.85 + 0.35 * cloud);
        vec3 zenith = vec3(0.016, 0.020, 0.028) * (0.8 + 0.4 * cloud);
        vec3 c = mix(horizon, zenith, pow(h, 0.48));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  const skyDome = new THREE.Mesh(track(new THREE.SphereGeometry(300, 32, 16)), skyMat);
  skyDome.renderOrder = -10;
  group.add(skyDome);

  // Wet asphalt vertical streetlight & ATM sign reflection streaks
  const streakTex = track(canvasTex(64, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.25)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 512);
    const h = c.getImageData(0, 0, 64, 512);
    for (let y = 0; y < 512; y++) {
      for (let x = 0; x < 64; x++) {
        const k = Math.exp(-Math.pow((x - 32) / 13, 2));
        h.data[(y * 64 + x) * 4 + 3] *= k * (0.7 + 0.3 * hash(y * 0.37 + x));
      }
    }
    c.putImageData(h, 0, 0);
  }, false));
  const addStreak = (x: number, z: number, len: number, width: number, color: string, strength: number) => {
    const m = track(new THREE.MeshBasicMaterial({
      map: streakTex,
      color: new THREE.Color(color).multiplyScalar(strength),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    const s = new THREE.Mesh(track(new THREE.PlaneGeometry(width, len)), m);
    s.rotation.x = -Math.PI / 2;
    s.position.set(x, 0.022, z + len / 2);
    group.add(s);
  };
  addStreak(-6.5, front + 5.4, 15, 1.7, '#ffab5e', 0.6);
  addStreak(13.0, front + 5.4, 15, 1.7, '#ffab5e', 0.55);
  addStreak(-W / 2 - 0.8, front + 4.8, 10, 1.4, '#4f78d0', 0.65);

  group.visible = false;
  return { group, update, pose, dispose: () => disposables.forEach((d) => d.dispose()) };
}
