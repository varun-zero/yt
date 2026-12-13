import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Sc05Textures } from './textures';
import { Bag, canvasTex, clamp01, hash, lerp, makeCaption, mesh, poseOf, smooth, type Sc05Stage } from './stages';

/**
 * Shot 05: a bank-counter note-counting machine running a 100-note batch of ₹2000 notes, the red
 * 7-segment counter climbing to 100, then the cash-out total as a sourced lower third.
 *
 * Machine: generic Indian friction-feed counter (hopper on top, stacker in front, LED count window),
 * ~1000 notes/min, i.e. ~0.7 notes per 24 fps frame. Notes are a stylised ₹2000 (magenta, numerals
 * only; no portrait or RBI marks) so the frame reads as the denomination without reproducing it.
 */
export function buildCashCounterStage(textures: Sc05Textures, _maxAniso: number): Sc05Stage {
  void textures;
  const bag = new Bag();
  const group = new THREE.Group();
  group.name = 'SC05_Cash_Counter';
  const t = <T extends { dispose: () => void }>(x: T) => bag.t(x);

  // counter top: worn laminate + rubber mat
  mesh(group, t(new THREE.BoxGeometry(1.6, 0.03, 0.9)), t(new THREE.MeshStandardMaterial({ color: '#4b4038', roughness: 0.55 })), 0, -0.015, 0);
  mesh(group, t(new THREE.BoxGeometry(0.46, 0.004, 0.42)), t(new THREE.MeshStandardMaterial({ color: '#1b1c1e', roughness: 0.95 })), 0, 0.002, 0.02);

  // ---- machine body ----
  const shell = t(new THREE.MeshStandardMaterial({ color: '#c9c6bd', roughness: 0.55 }));
  const shellDark = t(new THREE.MeshStandardMaterial({ color: '#2f3134', roughness: 0.5 }));
  const MW = 0.3, MH = 0.2, MD = 0.27;
  mesh(group, t(new RoundedBoxGeometry(MW, MH, MD, 3, 0.02)), shell, 0, 0.004 + MH / 2, 0);
  // sloped hopper on top-back
  const hopper = mesh(group, t(new RoundedBoxGeometry(0.2, 0.012, 0.12, 2, 0.004)), shellDark, 0, MH + 0.03, -0.055);
  hopper.rotation.x = -0.42;
  // hopper side guides
  for (const sx of [-1, 1]) {
    const gd = mesh(group, t(new THREE.BoxGeometry(0.006, 0.05, 0.12)), shellDark, sx * 0.087, MH + 0.05, -0.055);
    gd.rotation.x = -0.42;
  }
  // front stacker pocket
  const trayZ = MD / 2 + 0.045;
  mesh(group, t(new THREE.BoxGeometry(0.2, 0.006, 0.1)), shellDark, 0, 0.012, trayZ);
  for (const sx of [-1, 1]) mesh(group, t(new THREE.BoxGeometry(0.006, 0.05, 0.1)), shellDark, sx * 0.1, 0.035, trayZ);
  mesh(group, t(new THREE.BoxGeometry(0.2, 0.012, 0.004)), shellDark, 0, 0.018, trayZ + 0.05);
  // feed slot above the tray where notes come out
  mesh(group, t(new THREE.BoxGeometry(0.18, 0.008, 0.01)), shellDark, 0, 0.078, MD / 2 + 0.002);
  // display window
  const dispCanvas = document.createElement('canvas');
  dispCanvas.width = 512;
  dispCanvas.height = 160;
  const dctx = dispCanvas.getContext('2d')!;
  const dispTex = t(new THREE.CanvasTexture(dispCanvas));
  dispTex.colorSpace = THREE.SRGBColorSpace;
  const dispMat = t(new THREE.MeshStandardMaterial({ map: dispTex, emissiveMap: dispTex, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1.25, roughness: 0.2 }));
  dispMat.userData.photoreal = false;
  const disp = mesh(group, t(new THREE.PlaneGeometry(0.13, 0.04)), dispMat, 0.04, MH * 0.78, MD / 2 + 0.0015, false);
  disp.rotation.x = -0.12;
  // buttons
  const btn = t(new THREE.MeshStandardMaterial({ color: '#6a6c70', roughness: 0.4 }));
  for (let i = 0; i < 4; i++) mesh(group, t(new RoundedBoxGeometry(0.016, 0.008, 0.008, 2, 0.002)), btn, -0.11 + i * 0.022, MH * 0.78, MD / 2 + 0.003);
  // screen-print labels on the shell
  const label = t(canvasTex(512, 64, (c) => {
    c.fillStyle = '#c9c6bd';
    c.fillRect(0, 0, 512, 64);
    c.font = '600 26px Arial, sans-serif';
    c.fillStyle = '#3b3d40';
    c.fillText('COUNT   ADD   BATCH   UV/MG', 14, 40);
  }));
  const lab = mesh(group, t(new THREE.PlaneGeometry(0.15, 0.019)), t(new THREE.MeshStandardMaterial({ map: label, roughness: 0.55 })), -0.075, MH * 0.69, MD / 2 + 0.0012, false);
  lab.rotation.x = -0.12;

  // ---- ₹2000 notes (stylised) ----
  const noteW = 0.166, noteH = 0.066; // real ₹2000: 166 x 66 mm
  const noteTex = t(canvasTex(664, 264, (c) => {
    const g = c.createLinearGradient(0, 0, 664, 264);
    g.addColorStop(0, '#c45c93');
    g.addColorStop(0.5, '#d78bb2');
    g.addColorStop(1, '#b4487f');
    c.fillStyle = g;
    c.fillRect(0, 0, 664, 264);
    c.strokeStyle = 'rgba(90,20,60,0.25)';
    for (let i = 0; i < 60; i++) {
      c.beginPath();
      for (let x = 0; x <= 664; x += 8) {
        const y = 132 + Math.sin(x * 0.03 + i * 0.4) * (40 + i * 1.5);
        if (x === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }
    c.fillStyle = 'rgba(255,240,248,0.55)';
    c.fillRect(250, 30, 160, 204); // watermark window
    c.fillStyle = 'rgba(70,10,45,0.85)';
    c.font = '700 64px Arial, sans-serif';
    c.fillText('2000', 470, 236);
    c.font = '700 40px Arial, sans-serif';
    c.fillText('2000', 26, 62);
  }));
  const noteMat = t(new THREE.MeshStandardMaterial({ map: noteTex, roughness: 0.78, side: THREE.DoubleSide }));
  const edgeMat = t(new THREE.MeshStandardMaterial({ color: '#d8b3c6', roughness: 0.9 }));
  const stackGeo = t(new THREE.BoxGeometry(noteW, 1, noteH));
  const mats = [edgeMat, edgeMat, noteMat, edgeMat, edgeMat, edgeMat];
  const hopperStack = new THREE.Mesh(stackGeo, mats);
  hopperStack.castShadow = hopperStack.receiveShadow = true;
  const hopperPivot = new THREE.Group();
  hopperPivot.position.set(0, MH + 0.036, -0.055);
  hopperPivot.rotation.x = -0.42;
  hopperPivot.add(hopperStack);
  group.add(hopperPivot);
  const outStack = new THREE.Mesh(stackGeo, mats);
  outStack.castShadow = outStack.receiveShadow = true;
  outStack.rotation.y = Math.PI / 2;
  group.add(outStack);
  // notes in flight (the stacker wheel flicks each note down into the pocket)
  const flying: THREE.Mesh[] = [];
  const noteGeo = t(new THREE.PlaneGeometry(noteW, noteH));
  for (let i = 0; i < 3; i++) {
    const n = new THREE.Mesh(noteGeo, noteMat);
    n.castShadow = true;
    group.add(n);
    flying.push(n);
  }

  // ---- lighting: bank-hall tube light overhead + cool window, warm counter lamp ----
  const key = new THREE.SpotLight('#f3f1ea', 7, 3, THREE.MathUtils.degToRad(40), 0.85, 2);
  key.position.set(-0.25, 0.95, 0.45);
  key.target.position.set(0, 0.1, 0.05);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.003;
  key.shadow.radius = 4;
  group.add(key, key.target);
  const rim = new THREE.DirectionalLight('#9fb4d4', 0.5);
  rim.position.set(1.2, 0.8, -1.2);
  group.add(rim);

  const caption = makeCaption(bag, [
    '\u20B9 84.74 CRORE',
    'Withdrawn at ATMs on 11 August 2018: VISA \u20B981.99 cr (12,000+ transactions) \u00b7 RuPay \u20B92.75 cr',
    'SOURCE: THE COSMOS CO-OP. BANK LTD., 113TH ANNUAL REPORT 2018\u201319',
  ]);
  group.add(caption.plane);

  const BATCH = 100;
  const COUNT_START = 12;
  const NOTES_PER_FRAME = 0.7;
  const NOTE_T = 0.0001; // ~0.1 mm per note

  const drawDisplay = (count: number) => {
    dctx.fillStyle = '#120403';
    dctx.fillRect(0, 0, 512, 160);
    dctx.font = '700 120px "DSEG7 Classic", "Digital-7", "Courier New", monospace';
    dctx.textAlign = 'right';
    dctx.textBaseline = 'middle';
    dctx.fillStyle = 'rgba(255,40,24,0.035)';
    dctx.fillText('888', 488, 84); // unlit segments
    dctx.fillStyle = '#ff2a18';
    dctx.fillText(String(count).padStart(3, ' '), 488, 84);
    dctx.font = '700 22px Arial, sans-serif';
    dctx.textAlign = 'left';
    dctx.fillStyle = 'rgba(255,60,40,0.8)';
    dctx.fillText('PCS', 16, 30);
    dctx.fillText('B 100', 16, 140);
    dispTex.needsUpdate = true;
  };

  let lastCount = -1;
  const update = (f: number) => {
    const counted = Math.min(BATCH, Math.max(0, Math.floor((f - COUNT_START) * NOTES_PER_FRAME)));
    if (counted !== lastCount) {
      drawDisplay(counted);
      lastCount = counted;
    }
    const inH = Math.max(0.0005, (BATCH - counted) * NOTE_T + 0.0005);
    hopperStack.scale.y = inH;
    hopperStack.position.y = inH / 2;
    const outH = Math.max(0.0001, counted * NOTE_T);
    outStack.scale.y = outH;
    outStack.position.set(0, 0.015 + outH / 2, MD / 2 + 0.045);
    // flicking notes: phase per note, a short arc from the feed slot down into the pocket
    const running = counted < BATCH && f >= COUNT_START;
    flying.forEach((n, i) => {
      const ph = ((f * NOTES_PER_FRAME + i / flying.length) % 1 + 1) % 1;
      n.visible = running;
      const a = ph * Math.PI * 0.9;
      void a;
      const land = 0.016 + outH;
      n.position.set((hash(i + Math.floor(f * NOTES_PER_FRAME)) - 0.5) * 0.004, lerp(0.078, land + 0.002, ph * ph), MD / 2 + lerp(0.0, 0.045, Math.sqrt(ph)));
      n.rotation.set(-Math.PI / 2 + (1 - ph) * 0.45, 0, Math.PI / 2);
    });
  };

  // Camera: macro on the LED count, slide across the stacker, pull back for the caption
  const pose = (f: number) => {
    const a = smooth(1, 120, f);
    const b = smooth(130, 190, f);
    const pos: [number, number, number] = [
      lerp(lerp(0.12, -0.1, a), 0.0, b),
      lerp(lerp(0.2, 0.16, a), 0.34, b),
      lerp(lerp(0.32, 0.36, a), 0.62, b),
    ];
    const tgt: [number, number, number] = [
      lerp(lerp(0.04, 0.0, a), 0.0, b),
      lerp(lerp(0.16, 0.06, a), 0.1, b),
      lerp(MD / 2, MD / 2 + 0.02, a),
    ];
    return poseOf(pos, tgt, lerp(28, 34, b), lerp(0.08, 0.4, b), lerp(1.6, 0.6, b));
  };

  const afterCamera = (f: number, camera: THREE.Camera) => caption.place(camera, clamp01((f - 140) / 18));

  group.visible = false;
  return { group, scale: 'table', update, afterCamera, pose, dispose: () => bag.dispose() };
}
