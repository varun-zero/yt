import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Sc05CameraPose } from './timeline';

/**
 * Shot 04: the Cosmos Co-op. Bank building (public/assets/docs/Cosmos_Bank.JPG, near Omkareshwar,
 * Pune) reconstructed in metres and shot at night in the monsoon: wet asphalt, sodium streetlights,
 * a backlit blue "COSMOS BANK ATM" box sign, most floors dark on a Saturday night, one floor lit.
 *
 * Read from the photo: ground floor + 7 office floors; peach stucco end piers; a central field of
 * blue-framed ribbon windows alternating with pale cladding bands; cantilevered concrete chajjas on
 * both piers at every floor; two Marathi sign bands (bank name, "(multistate scheduled bank)");
 * a curved bronze canopy over the ground floor; a brick stair/lift tower on the roof.
 *
 * Deterministic: every "random" choice is a hash of an index.
 */

const W = 30; // facade width (m)
const D = 16;
const GF = 4.2; // ground floor height
const FH = 3.2; // typical floor
const FLOORS = 7;
const H = GF + FH * FLOORS + 1.0; // + parapet
const PIER = 2.6;
const LIT_FLOOR = 4; // 0-based office floor that is lit (the one the drone lands on)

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

function loadTex(url: string, srgb: boolean, rx: number, ry: number): THREE.Texture {
  const t = new THREE.TextureLoader().load(url);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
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

  // ---------------- materials ----------------
  const stucco = track(new THREE.MeshStandardMaterial({ color: '#b98b67', roughness: 0.92 })); // weathered peach
  const cladding = track(new THREE.MeshStandardMaterial({
    roughness: 0.8,
    map: track(canvasTex(1024, 64, (c) => {
      c.fillStyle = '#c9c4b8';
      c.fillRect(0, 0, 1024, 64);
      // 1.2 m cladding panels with dark joints and monsoon streaking
      for (let x = 0; x < 1024; x += 41) {
        c.fillStyle = 'rgba(40,36,30,0.55)';
        c.fillRect(x, 0, 2, 64);
        const a = 0.05 + hash(x) * 0.1;
        c.fillStyle = `rgba(70,62,50,${a.toFixed(3)})`;
        c.fillRect(x + 3 + hash(x + 1) * 30, 20, 3 + hash(x + 2) * 5, 44);
      }
      c.fillStyle = 'rgba(30,26,22,0.6)';
      c.fillRect(0, 60, 1024, 4);
    })),
  }));
  const concrete = track(new THREE.MeshStandardMaterial({ color: '#a9a397', roughness: 0.9 }));
  const brick = track(new THREE.MeshStandardMaterial({ color: '#7d4636', roughness: 0.95 }));
  const bronze = track(new THREE.MeshStandardMaterial({ color: '#7a4c33', roughness: 0.45, metalness: 0.75 }));
  const darkShop = track(new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.6 }));
  const hedge = track(new THREE.MeshStandardMaterial({ color: '#16241a', roughness: 1.0 }));
  const steelPole = track(new THREE.MeshStandardMaterial({ color: '#4a4d52', roughness: 0.6, metalness: 0.7 }));

  // ---------------- window bands (one canvas per floor: frames + glass; emissive for lit bays) -------
  const bayW = 1.18;
  const innerW = W - 2 * PIER;
  const bays = Math.floor(innerW / bayW);
  const winH = 1.45;
  const winMaps: THREE.CanvasTexture[] = [];
  const winMats: THREE.MeshStandardMaterial[] = [];
  for (let fl = 0; fl < FLOORS; fl++) {
    const lit: boolean[] = [];
    for (let b = 0; b < bays; b++) {
      // Saturday ~11 PM: the lit floor is mostly on; elsewhere a guard room or a forgotten tube light
      lit.push(fl === LIT_FLOOR ? hash(b * 3.1) > 0.18 : hash(fl * 97 + b * 13.7) > 0.965);
    }
    const draw = (c: CanvasRenderingContext2D, emissive: boolean) => {
      const cw = 2048, ch = 128;
      c.fillStyle = emissive ? '#000' : '#0b0f15';
      c.fillRect(0, 0, cw, ch);
      const bw = cw / bays;
      for (let b = 0; b < bays; b++) {
        const x0 = b * bw;
        if (lit[b]) {
          // fluorescent office interior: cool ceiling strip, warmer lower field, vertical blind/curtain
          const g = c.createLinearGradient(0, 0, 0, ch);
          const k = emissive ? 1 : 0.12;
          g.addColorStop(0, `rgba(${200 * k},${218 * k},${226 * k},1)`);
          g.addColorStop(0.3, `rgba(${112 * k},${122 * k},${124 * k},1)`);
          g.addColorStop(1, `rgba(${40 * k},${38 * k},${34 * k},1)`);
          c.fillStyle = g;
          c.fillRect(x0, 0, bw, ch);
          // the actual tube fittings, visible as short bright bars near the ceiling
          c.fillStyle = emissive ? 'rgba(255,255,255,0.95)' : 'rgba(230,236,240,0.6)';
          c.fillRect(x0 + bw * 0.2, 27, bw * 0.6, 3);
          c.fillStyle = g;
          c.fillRect(x0, 0, bw, ch);
          if (hash(b * 7.7 + fl) > 0.45) {
            // pink/maroon curtains like the photo's lower floors, half drawn
            c.fillStyle = emissive ? 'rgba(46,22,24,0.9)' : 'rgba(84,46,50,0.85)';
            const cwid = bw * (0.3 + 0.5 * hash(b + 5.5));
            c.fillRect(x0 + (hash(b) > 0.5 ? 0 : bw - cwid), 4, cwid, ch - 8);
          }
          // silhouettes of a monitor / filing cabinet low in the bay
          if (emissive && hash(b * 2.3 + 9) > 0.6) {
            c.fillStyle = 'rgba(0,0,0,0.7)';
            c.fillRect(x0 + bw * 0.3, ch * 0.62, bw * 0.28, ch * 0.22);
          }
        } else if (!emissive) {
          // dark glass catching faint street glow, with a few drawn curtains visible
          const g = c.createLinearGradient(0, 0, 0, ch);
          g.addColorStop(0, '#121821');
          g.addColorStop(1, '#1d1f22');
          c.fillStyle = g;
          c.fillRect(x0, 0, bw, ch);
          if (hash(b * 5.1 + fl * 3) > 0.7) {
            c.fillStyle = 'rgba(70,40,42,0.6)';
            c.fillRect(x0 + 4, 6, bw - 8, ch - 12);
          }
        }
        // blue-painted aluminium frames: outer frame, transom, centre mullion
        if (!emissive) {
          c.fillStyle = '#3f5f8f';
          c.fillRect(x0, 0, 5, ch);
          c.fillRect(x0 + bw / 2 - 2, 22, 4, ch - 22);
          c.fillRect(x0, 20, bw, 4);
        } else {
          c.fillStyle = '#000';
          c.fillRect(x0, 0, 5, ch);
          c.fillRect(x0 + bw / 2 - 2, 22, 4, ch - 22);
          c.fillRect(x0, 20, bw, 4);
        }
      }
      if (!emissive) {
        c.fillStyle = '#3f5f8f';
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
      emissiveIntensity: fl === LIT_FLOOR ? 0.48 : 0.4,
      roughness: 0.12, // glass
      metalness: 0.0,
    }));
    mat.userData.photoreal = false;
    winMaps.push(map);
    winMats.push(mat);
  }

  // ---------------- massing ----------------
  const front = 0;
  // back volume
  add(track(new THREE.BoxGeometry(W - 0.4, H - 0.2, D)), concrete, 0, (H - 0.2) / 2, -D / 2 - 0.4);
  // end piers (stucco), slightly proud of the facade
  for (const sx of [-1, 1]) {
    add(track(new RoundedBoxGeometry(PIER, H, 1.4, 2, 0.04)), stucco, sx * (W / 2 - PIER / 2), H / 2, front - 0.2);
  }
  // floors: window band recessed 0.18 m, cladding band flush, slab edge drip line
  const winGeo = track(new THREE.PlaneGeometry(innerW, winH));
  const cladH = FH - winH;
  const cladGeo = track(new THREE.BoxGeometry(innerW, cladH, 0.25));
  const sillGeo = track(new THREE.BoxGeometry(innerW, 0.08, 0.32));
  const chajjaGeo = track(new RoundedBoxGeometry(1.6, 0.14, 0.95, 2, 0.03));
  for (let fl = 0; fl < FLOORS; fl++) {
    const y0 = GF + fl * FH;
    const cl = add(cladGeo, cladding, 0, y0 + cladH / 2, front + 0.12);
    // cladding texture repeats once per facade width
    cl.userData.photoreal = true;
    const win = add(winGeo, winMats[fl], 0, y0 + cladH + winH / 2, front - 0.06, false);
    win.receiveShadow = false;
    add(sillGeo, concrete, 0, y0 + cladH + 0.04, front + 0.16);
    // cantilevered chajjas on both piers (the photo's signature horizontal shelves)
    for (const sx of [-1, 1]) {
      add(chajjaGeo, concrete, sx * (W / 2 - PIER / 2 - 0.2), y0 + FH - 0.05, front + 0.85);
    }
  }
  // top cladding + parapet
  add(track(new THREE.BoxGeometry(innerW, 1.0, 0.25)), cladding, 0, H - 0.5, front + 0.12);
  // roof stair/lift tower (brick) with concrete hood
  add(track(new THREE.BoxGeometry(4.2, 3.4, 3.6)), brick, -2.4, H + 1.7, -2.2);
  add(track(new RoundedBoxGeometry(5.0, 0.3, 4.4, 2, 0.04)), concrete, -2.4, H + 3.55, -2.2);

  // ---------------- Marathi sign bands (unlit painted panels, as in the photo) ----------------
  const signTex = (text: string, size: number) =>
    track(canvasTex(2048, 160, (c) => {
      c.fillStyle = '#5d5568';
      c.fillRect(0, 0, 2048, 160);
      c.fillStyle = 'rgba(0,0,0,0.12)';
      for (let i = 0; i < 40; i++) c.fillRect(hash(i) * 2048, 0, 3, 160);
      c.font = `600 ${size}px "Nirmala UI", "Mangal", "Noto Sans Devanagari", sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#d9d2c6';
      c.fillText(text, 1024, 86);
    }));
  const sign1 = track(new THREE.MeshStandardMaterial({ map: signTex('दि कॉसमॉस को-ऑप. बँक लि.', 104), roughness: 0.7 }));
  const sign2 = track(new THREE.MeshStandardMaterial({ map: signTex('(मल्टिस्टेट शेड्यूल्ड बँक)', 96), roughness: 0.7 }));
  add(track(new THREE.BoxGeometry(14.5, 1.15, 0.08)), sign1, -0.8, GF + 5 * FH + 0.95, front + 0.29, false);
  add(track(new THREE.BoxGeometry(8.6, 1.0, 0.08)), sign2, 1.2, GF + 2 * FH + 0.85, front + 0.29, false);

  // ---------------- ground floor: shutters, curved bronze canopy ----------------
  add(track(new THREE.BoxGeometry(innerW, GF - 0.4, 0.2)), darkShop, 0, (GF - 0.4) / 2, front - 0.6);
  const canopyShape = new THREE.Shape();
  canopyShape.absarc(0, 0, 0.8, -Math.PI / 2, Math.PI / 2, false);
  const canopyGeo = track(new THREE.ExtrudeGeometry(canopyShape, { depth: W + 0.6, bevelEnabled: false, curveSegments: 24 }));
  canopyGeo.rotateY(Math.PI / 2);
  canopyGeo.translate(-(W + 0.6) / 2, 0, 0);
  add(canopyGeo, bronze, 0, GF - 0.2, front + 0.6);
  // shutter slats on a few closed shops (rolled down for the night)
  const shutter = track(new THREE.MeshStandardMaterial({
    roughness: 0.5,
    metalness: 0.6,
    map: track(canvasTex(64, 256, (c) => {
      for (let y = 0; y < 256; y += 8) {
        c.fillStyle = '#8b8e92';
        c.fillRect(0, y, 64, 6);
        c.fillStyle = '#3a3c40';
        c.fillRect(0, y + 6, 64, 2);
      }
    })),
  }));
  for (let i = 0; i < 5; i++) {
    add(track(new THREE.PlaneGeometry(3.6, 2.9)), shutter, -10 + i * 4.6, 1.45, front - 0.48, false);
  }

  // ---------------- street, footpath, hedge ----------------
  const asphaltMat = track(new THREE.MeshPhysicalMaterial({
    map: track(loadTex('/assets/pbr/asphalt_02_diff_2k.jpg', true, 10, 10)),
    normalMap: track(loadTex('/assets/pbr/asphalt_02_nor_gl_2k.jpg', false, 10, 10)),
    roughnessMap: track(loadTex('/assets/pbr/asphalt_02_rough_2k.jpg', false, 10, 10)),
    color: '#3a3a3c',
    roughness: 0.6,
    clearcoat: 1.0, // standing rain water film
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.12,
  }));
  const road = add(track(new THREE.PlaneGeometry(120, 60)), asphaltMat, 0, 0, 30, false);
  road.rotation.x = -Math.PI / 2;
  add(track(new THREE.BoxGeometry(W + 8, 0.18, 4.0)), concrete, 0, 0.09, front + 2.2);
  add(track(new RoundedBoxGeometry(W - 2, 0.9, 1.0, 2, 0.2)), hedge, 0, 0.18 + 0.45, front + 3.6);

  // neighbour: pale yellow residential block to the right, a couple of homes awake
  const neighbourMat = track(new THREE.MeshStandardMaterial({
    roughness: 0.9,
    map: track(canvasTex(512, 512, (c) => {
      c.fillStyle = '#8f8a6c';
      c.fillRect(0, 0, 512, 512);
      for (let r = 0; r < 6; r++)
        for (let k = 0; k < 4; k++) {
          const litW = hash(r * 11 + k * 3) > 0.78;
          c.fillStyle = litW ? '#6e5a3e' : '#1b1d20';
          c.fillRect(40 + k * 118, 30 + r * 80, 70, 44);
        }
    })),
    emissiveMap: track(canvasTex(512, 512, (c) => {
      c.fillStyle = '#000';
      c.fillRect(0, 0, 512, 512);
      for (let r = 0; r < 6; r++)
        for (let k = 0; k < 4; k++) {
          if (hash(r * 11 + k * 3) > 0.78) {
            c.fillStyle = '#ffcf8a';
            c.fillRect(40 + k * 118, 30 + r * 80, 70, 44);
          }
        }
    })),
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.38,
  }));
  add(track(new THREE.BoxGeometry(12, 17, 12)), neighbourMat, W / 2 + 8, 8.5, -4);

  // ---------------- backlit ATM box sign on a pole (the photo's blue "COSMOS BANK ATM") -------------
  const atmFace = track(canvasTex(512, 384, (c) => {
    c.fillStyle = '#1f4fa3';
    c.fillRect(0, 0, 512, 384);
    c.strokeStyle = '#e8edf5';
    c.lineWidth = 10;
    c.strokeRect(14, 14, 484, 356);
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(92, 112, 40, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#d6302a';
    c.beginPath();
    c.arc(92, 112, 24, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#ffffff';
    c.font = '700 54px Arial, sans-serif';
    c.textBaseline = 'middle';
    c.fillText('COSMOS BANK', 150, 112);
    c.font = '800 150px Arial, sans-serif';
    c.textAlign = 'center';
    c.fillText('ATM', 256, 270);
  }));
  const atmSignMat = track(new THREE.MeshStandardMaterial({
    map: atmFace,
    emissiveMap: atmFace,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 1.25,
    roughness: 0.3,
  }));
  atmSignMat.userData.photoreal = false;
  const poleX = -W / 2 - 1.5;
  add(track(new THREE.CylinderGeometry(0.06, 0.07, 4.2, 12)), steelPole, poleX, 2.1, front + 4.6);
  add(track(new THREE.BoxGeometry(2.0, 1.5, 0.22)), atmSignMat, poleX + 0.7, 4.6, front + 4.6);
  const atmGlow = new THREE.PointLight('#6f95e0', 6, 9, 2);
  atmGlow.position.set(poleX + 0.7, 4.4, front + 5.4);
  group.add(atmGlow);

  // ---------------- sodium streetlights (2700K), the scene's key ----------------
  const headMat = track(new THREE.MeshStandardMaterial({ color: '#2a2a2c', emissive: new THREE.Color('#ffb25c'), emissiveIntensity: 0 }));
  const lampLens = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(4.0, 2.3, 0.9) }));
  const lights: THREE.SpotLight[] = [];
  for (const [i, lx] of [[0, -6], [1, 13]] as const) {
    const lz = front + 7.5;
    add(track(new THREE.CylinderGeometry(0.08, 0.11, 9.0, 12)), steelPole, lx, 4.5, lz);
    const arm = add(track(new THREE.BoxGeometry(0.08, 0.08, 2.2)), steelPole, lx, 9.0, lz - 1.0);
    arm.castShadow = false;
    add(track(new THREE.BoxGeometry(0.5, 0.18, 0.9)), headMat, lx, 8.95, lz - 2.1, false);
    const lens = add(track(new THREE.PlaneGeometry(0.42, 0.75)), lampLens, lx, 8.85, lz - 2.1, false);
    lens.rotation.x = Math.PI / 2;
    const sl = new THREE.SpotLight('#ffab5e', 520, 30, THREE.MathUtils.degToRad(62), 0.75, 2);
    sl.position.set(lx, 8.8, lz - 2.1);
    sl.target.position.set(lx, 0, lz - 5.5);
    if (i === 0) {
      sl.castShadow = true;
      sl.shadow.mapSize.set(2048, 2048);
      sl.shadow.bias = -0.0004;
      sl.shadow.normalBias = 0.03;
      sl.shadow.radius = 3;
      sl.shadow.camera.near = 0.5;
      sl.shadow.camera.far = 30;
    }
    group.add(sl, sl.target);
    lights.push(sl);
  }
  // cool moon/sky bounce from above so the upper floors are not a black void (monsoon overcast)
  const sky = new THREE.HemisphereLight('#3a3a44', '#120e0b', 0.22);
  group.add(sky);
  const facadeFill = new THREE.DirectionalLight('#6f7a90', 0.12);
  facadeFill.position.set(-20, 40, 60);
  group.add(facadeFill);
  // lit floor spills a little light onto its chajjas and the cladding below
  const spill = new THREE.RectAreaLight('#d6e4ee', 1.6, innerW, 1.2);
  spill.position.set(0, GF + LIT_FLOOR * FH + cladH + winH / 2, front + 0.4);
  spill.lookAt(0, GF + LIT_FLOOR * FH, front + 6);
  group.add(spill);

  // ---------------- drizzle: thin falling streaks, deterministic per frame ----------------
  const N_RAIN = 1400;
  const rainPos = new Float32Array(N_RAIN * 6);
  const rainGeo = track(new THREE.BufferGeometry());
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = track(new THREE.LineBasicMaterial({ color: '#9aa4b0', transparent: true, opacity: 0.09, depthWrite: false }));
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  group.add(rain);

  const update = (f: number) => {
    const t = f / 24;
    for (let i = 0; i < N_RAIN; i++) {
      const x = (hash(i * 1.7) - 0.5) * 60;
      const z = front + 2 + hash(i * 2.9) * 40;
      const speed = 7.5 + hash(i * 4.1) * 2.5;
      const y = 22 - (((t * speed + hash(i * 3.3) * 22) % 22) + 22) % 22;
      const o = i * 6;
      rainPos[o] = x; rainPos[o + 1] = y; rainPos[o + 2] = z;
      rainPos[o + 3] = x + 0.02; rainPos[o + 4] = y - 0.28; rainPos[o + 5] = z;
    }
    rainGeo.attributes.position.needsUpdate = true;
    // older sodium lamps buzz: a tiny deterministic flicker on the second head
    lights[1].intensity = 520 * (0.94 + 0.06 * Math.sin(f * 1.7) * Math.sin(f * 0.31));
  };

  // Drone push-in: from across the road, low, rising to the lit 5th-floor window band
  const pose = (f: number): Sc05CameraPose => {
    const p = smooth(1, 192, f);
    const litY = GF + LIT_FLOOR * FH + cladH + winH / 2;
    const pos: [number, number, number] = [
      THREE.MathUtils.lerp(-7.5, -13.5, p),
      THREE.MathUtils.lerp(3.2, litY + 1.2, p),
      THREE.MathUtils.lerp(46, 17, p),
    ];
    const tgt: [number, number, number] = [
      THREE.MathUtils.lerp(0.5, 2.5, p),
      THREE.MathUtils.lerp(H * 0.48, litY - 0.4, p),
      front,
    ];
    return {
      position: pos,
      target: tgt,
      fov: THREE.MathUtils.lerp(46, 38, p),
      focusDistance: Math.hypot(pos[0] - tgt[0], pos[1] - tgt[1], pos[2] - tgt[2]),
      focusRange: 60,
      bokehScale: 0,
      lampPos: [-0.22, 1.24, -0.14],
      lampTarget: [0, 0, 0],
      lampIntensityMul: 0,
    };
  };

  // ---------------- overcast night sky: sodium skyglow near the horizon ----------------
  const skyMat = track(new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `varying vec3 vW; void main(){ vW = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vW;
      void main(){
        float h = clamp(vW.y, 0.0, 1.0);
        vec3 horizon = vec3(0.115, 0.085, 0.060);
        vec3 zenith = vec3(0.018, 0.020, 0.026);
        vec3 c = mix(horizon, zenith, pow(h, 0.45));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  const skyDome = new THREE.Mesh(track(new THREE.SphereGeometry(300, 32, 16)), skyMat);
  skyDome.renderOrder = -10;
  group.add(skyDome);

  // Wet asphalt mirrors every light as a long vertical streak toward the camera.
  const streakTex = track(canvasTex(64, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.25)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 512);
    const h = c.getImageData(0, 0, 64, 512);
    for (let y = 0; y < 512; y++) for (let x = 0; x < 64; x++) {
      const k = Math.exp(-Math.pow((x - 32) / 13, 2));
      h.data[(y * 64 + x) * 4 + 3] *= k * (0.7 + 0.3 * hash(y * 0.37 + x));
    }
    c.putImageData(h, 0, 0);
  }, false));
  const addStreak = (x: number, z: number, len: number, width: number, color: string, strength: number) => {
    const m = track(new THREE.MeshBasicMaterial({
      map: streakTex, color: new THREE.Color(color).multiplyScalar(strength), transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    const s = new THREE.Mesh(track(new THREE.PlaneGeometry(width, len)), m);
    s.rotation.x = -Math.PI / 2;
    s.position.set(x, 0.02, z + len / 2);
    group.add(s);
  };
  addStreak(-6, front + 5.4, 14, 1.6, '#ffab5e', 0.55);
  addStreak(13, front + 5.4, 14, 1.6, '#ffab5e', 0.5);
  addStreak(-W / 2 - 0.8, front + 4.8, 9, 1.3, '#4f78d0', 0.6);

  group.visible = false;
  return { group, update, pose, dispose: () => disposables.forEach((d) => d.dispose()) };
}
