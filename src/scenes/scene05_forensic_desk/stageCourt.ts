import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Sc05Textures } from './textures';
import { Bag, canvasTex, hash, lerp, mesh, poseOf, smooth, type Sc05Stage } from './stages';

/**
 * Shot 10: a Pune district-court corridor (government building: cream lime-wash upper wall, green
 * oil-paint dado, Kota-stone floor, tube lights, a slow ceiling fan) with the court notice board.
 * The two verdict slips (₹5.72 cr recovered; 11 convicted, 15 Apr 2023, magistrate court) are pinned
 * among generic cause-list sheets. The court-room signage is generic (no hall number is sourced).
 */
export function buildCourtCorridorStage(textures: Sc05Textures, _maxAniso: number): Sc05Stage {
  const bag = new Bag();
  const t = <T extends { dispose: () => void }>(x: T) => bag.t(x);
  const group = new THREE.Group();
  group.name = 'SC05_Court_Corridor';

  const L = 18, W = 3.2, H = 3.6;
  // floor: Kota stone slabs (cool grey-green), slight polish
  const kota = t(canvasTex(1024, 1024, (c) => {
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) {
        const v = 120 + hash(i * 9 + j) * 30;
        c.fillStyle = `rgb(${v * 0.78},${v * 0.86},${v * 0.8})`;
        c.fillRect(i * 128, j * 128, 128, 128);
        for (let k = 0; k < 40; k++) {
          c.fillStyle = `rgba(40,50,45,${(0.05 + hash(i * 77 + j * 13 + k) * 0.08).toFixed(3)})`;
          c.fillRect(i * 128 + hash(k * 3 + i) * 128, j * 128 + hash(k * 5 + j) * 128, 2 + hash(k) * 10, 1 + hash(k * 2) * 3);
        }
        c.fillStyle = 'rgba(20,22,20,0.7)';
        c.fillRect(i * 128, j * 128, 128, 2);
        c.fillRect(i * 128, j * 128, 2, 128);
      }
  }));
  kota.wrapS = kota.wrapT = THREE.RepeatWrapping;
  kota.repeat.set(W / 2.4, L / 2.4);
  const floor = mesh(group, t(new THREE.PlaneGeometry(W, L)), t(new THREE.MeshStandardMaterial({ map: kota, roughness: 0.28 })), 0, 0, -L / 2);
  floor.rotation.x = -Math.PI / 2;
  // walls: lime-wash with damp stains above, green dado below with scuffs
  const upper = t(canvasTex(1024, 512, (c) => {
    c.fillStyle = '#d9cfb4';
    c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 30; i++) {
      const x = hash(i) * 1024, w = 30 + hash(i + 1) * 120;
      const g = c.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, 'rgba(120,105,70,0.0)');
      g.addColorStop(0.2, `rgba(120,105,70,${(0.06 + hash(i + 2) * 0.1).toFixed(3)})`);
      g.addColorStop(1, 'rgba(120,105,70,0)');
      c.fillStyle = g;
      c.fillRect(x, 0, w, 512);
    }
  }));
  upper.wrapS = THREE.RepeatWrapping;
  upper.repeat.set(L / 4, 1);
  const dado = t(canvasTex(1024, 256, (c) => {
    c.fillStyle = '#3e5f4a';
    c.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 120; i++) {
      c.fillStyle = `rgba(20,30,24,${(0.05 + hash(i * 3) * 0.12).toFixed(3)})`;
      c.fillRect(hash(i) * 1024, 120 + hash(i * 7) * 130, 6 + hash(i * 2) * 40, 2 + hash(i * 5) * 4);
    }
    c.fillStyle = '#2a3d31';
    c.fillRect(0, 0, 1024, 10);
  }));
  dado.wrapS = THREE.RepeatWrapping;
  dado.repeat.set(L / 4, 1);
  const upperMat = t(new THREE.MeshStandardMaterial({ map: upper, roughness: 0.95 }));
  const dadoMat = t(new THREE.MeshStandardMaterial({ map: dado, roughness: 0.45 }));
  for (const sx of [-1, 1]) {
    const u = mesh(group, t(new THREE.PlaneGeometry(L, H - 1.25)), upperMat, sx * W / 2, 1.25 + (H - 1.25) / 2, -L / 2);
    u.rotation.y = -sx * Math.PI / 2;
    const d = mesh(group, t(new THREE.PlaneGeometry(L, 1.25)), dadoMat, sx * W / 2, 0.625, -L / 2);
    d.rotation.y = -sx * Math.PI / 2;
  }
  const ceil = mesh(group, t(new THREE.PlaneGeometry(W, L)), t(new THREE.MeshStandardMaterial({ color: '#cfc7b2', roughness: 0.95 })), 0, H, -L / 2);
  ceil.rotation.x = Math.PI / 2;
  // end wall with a dark doorway
  mesh(group, t(new THREE.PlaneGeometry(W, H)), upperMat, 0, H / 2, -L);

  // tube lights (every 3 m) and a ceiling fan
  const tubeMat = t(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.5, 2.4) }));
  const fittingMat = t(new THREE.MeshStandardMaterial({ color: '#e7e3d8', roughness: 0.6 }));
  const tubes: THREE.RectAreaLight[] = [];
  for (let i = 0; i < 5; i++) {
    const z = -1.5 - i * 3.4;
    mesh(group, t(new THREE.BoxGeometry(0.08, 0.05, 1.22)), fittingMat, W / 2 - 0.25, H - 0.06, z, false);
    mesh(group, t(new THREE.CylinderGeometry(0.014, 0.014, 1.2, 10)), tubeMat, W / 2 - 0.25, H - 0.1, z, false).rotation.x = Math.PI / 2;
    const ra = new THREE.RectAreaLight('#eef4ef', i === 4 ? 0 : 9, 0.05, 1.2); // last tube dead (it always is)
    ra.position.set(W / 2 - 0.25, H - 0.12, z);
    ra.lookAt(W / 2 - 0.25, 0, z);
    group.add(ra);
    tubes.push(ra);
  }
  const fan = new THREE.Group();
  fan.position.set(0, H - 0.5, -6);
  group.add(fan);
  const fanMat = t(new THREE.MeshStandardMaterial({ color: '#7d6b52', roughness: 0.5, metalness: 0.3 }));
  mesh(fan, t(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 8)), fanMat, 0, 0.25, 0);
  mesh(fan, t(new THREE.CylinderGeometry(0.1, 0.12, 0.09, 24)), fanMat, 0, 0, 0);
  const blades = new THREE.Group();
  fan.add(blades);
  for (let b = 0; b < 3; b++) {
    const bl = mesh(blades, t(new RoundedBoxGeometry(0.55, 0.008, 0.11, 2, 0.003)), fanMat, Math.cos((b * Math.PI * 2) / 3) * 0.36, -0.03, Math.sin((b * Math.PI * 2) / 3) * 0.36);
    bl.rotation.y = -(b * Math.PI * 2) / 3;
  }

  // wooden bench along the left wall
  const benchWood = t(new THREE.MeshStandardMaterial({ color: '#5a4029', roughness: 0.55 }));
  for (const z of [-3.2, -8.5]) {
    mesh(group, t(new RoundedBoxGeometry(0.42, 0.05, 2.2, 2, 0.01)), benchWood, -W / 2 + 0.3, 0.45, z);
    mesh(group, t(new RoundedBoxGeometry(0.05, 0.4, 2.2, 2, 0.01)), benchWood, -W / 2 + 0.1, 0.72, z);
    for (const dz of [-1, 1]) mesh(group, t(new THREE.BoxGeometry(0.4, 0.45, 0.05)), benchWood, -W / 2 + 0.3, 0.22, z + dz);
  }

  // notice board: teak frame, green baize, cause lists + the two verdict slips, brass pins
  const BZ = -4.6, BY = 1.65;
  const boardGroup = new THREE.Group();
  boardGroup.position.set(W / 2 - 0.02, BY, BZ);
  boardGroup.rotation.y = -Math.PI / 2;
  group.add(boardGroup);
  mesh(boardGroup, t(new RoundedBoxGeometry(1.6, 1.05, 0.04, 2, 0.01)), t(new THREE.MeshStandardMaterial({ color: '#4a2f1c', roughness: 0.5 })), 0, 0, 0.01);
  mesh(boardGroup, t(new THREE.PlaneGeometry(1.5, 0.95)), t(new THREE.MeshStandardMaterial({ color: '#2f4a33', roughness: 1.0 })), 0, 0, 0.032);
  const causeList = (seed: number) =>
    t(canvasTex(420, 594, (c) => {
      c.fillStyle = '#ece6d6';
      c.fillRect(0, 0, 420, 594);
      c.fillStyle = '#2b2925';
      c.font = '700 22px "Times New Roman", serif';
      c.textAlign = 'center';
      c.fillText('CAUSE LIST', 210, 46);
      c.font = '15px "Times New Roman", serif';
      c.fillText('Court of the Judicial Magistrate First Class, Pune', 210, 70);
      c.textAlign = 'left';
      for (let i = 0; i < 26; i++) {
        c.fillStyle = 'rgba(40,38,34,0.75)';
        c.fillRect(28, 100 + i * 18, 24, 2);
        c.fillRect(64, 100 + i * 18, 160 + hash(seed + i) * 130, 2);
      }
    }));
  const slips: [THREE.Texture, number, number, number, number, number][] = [
    [causeList(1), -0.55, 0.12, 0.3, 0.42, -0.03],
    [causeList(2), -0.2, 0.18, 0.3, 0.42, 0.02],
    [textures.verdictSlip1Tex, 0.28, 0.2, 0.42, 0.21, -0.02],
    [textures.verdictSlip2Tex, 0.34, -0.12, 0.42, 0.21, 0.035],
    [causeList(3), -0.4, -0.22, 0.3, 0.42, 0.05],
  ];
  const pinMat = t(new THREE.MeshStandardMaterial({ color: '#c8a24a', roughness: 0.3, metalness: 0.9 }));
  slips.forEach(([tex, x, y, w, h, rot], i) => {
    const m = t(new THREE.MeshStandardMaterial({ map: tex, bumpMap: textures.paperFiberBumpTex, bumpScale: 0.0008, roughness: 0.9 }));
    m.color.set('#eef0f2');
    const p = mesh(boardGroup, t(new THREE.PlaneGeometry(w, h)), m, x, y, 0.035 + i * 0.0006);
    p.rotation.z = rot;
    mesh(boardGroup, t(new THREE.SphereGeometry(0.008, 12, 8)), pinMat, x + Math.sin(rot) * h * 0.45, y + h * 0.44, 0.045, false);
  });
  // generic bilingual signage over the far door
  const sign = t(canvasTex(1024, 220, (c) => {
    c.fillStyle = '#1d2a4a';
    c.fillRect(0, 0, 1024, 220);
    c.fillStyle = '#f0ead8';
    c.textAlign = 'center';
    c.font = '600 84px "Nirmala UI", "Mangal", sans-serif';
    c.fillText('न्यायालय', 512, 100);
    c.font = '600 60px Arial, sans-serif';
    c.fillText('COURT HALL', 512, 185);
  }));
  mesh(group, t(new THREE.PlaneGeometry(1.4, 0.3)), t(new THREE.MeshStandardMaterial({ map: sign, roughness: 0.6 })), 0, 2.85, -L + 0.02, false);
  mesh(group, t(new THREE.PlaneGeometry(1.2, 2.3)), t(new THREE.MeshStandardMaterial({ color: '#0d0d0e', roughness: 0.9 })), 0, 1.15, -L + 0.015, false);

  // daylight from a side window at the far end (cool) + the tubes
  const win = new THREE.SpotLight('#cfdcf2', 40, 14, THREE.MathUtils.degToRad(35), 0.8, 2);
  win.position.set(-W / 2 + 0.1, 2.6, -14);
  win.target.position.set(W / 2, 0.8, -9);
  win.castShadow = true;
  win.shadow.mapSize.set(2048, 2048);
  win.shadow.bias = -0.0003;
  win.shadow.normalBias = 0.02;
  group.add(win, win.target);
  const amb = new THREE.HemisphereLight('#d8dcd2', '#3a3a30', 0.25);
  group.add(amb);

  const update = (f: number) => {
    blades.rotation.y = -f * 0.11; // ~25 rpm, lazy regulator setting 2
    // the third tube flickers on its choke
    tubes[2].intensity = 9 * (0.82 + 0.18 * (Math.sin(f * 2.7) > 0.93 ? 0 : 1));
  };

  // Camera: walk down the corridor, turn to the notice board, push in on the verdict slips
  const pose = (f: number) => {
    const a = smooth(1, 120, f);
    const b = smooth(100, 190, f);
    // both verdict slips sit at board-local x�0.3 (board faces -X, so local +x is world +z)
    const slipZ = BZ + 0.31, slipY = BY + 0.04;
    const pos: [number, number, number] = [
      lerp(lerp(-0.5, 0.0, a), W / 2 - 0.95, b),
      lerp(lerp(1.6, 1.62, a), slipY + 0.03, b),
      lerp(lerp(2.0, -1.8, a), slipZ + 0.05, b),
    ];
    const tgt: [number, number, number] = [
      lerp(lerp(0.2, 1.2, a), W / 2, b),
      lerp(1.5, slipY, b),
      lerp(lerp(-8, -4.9, a), slipZ, b),
    ];
    return poseOf(pos, tgt, lerp(40, 32, b), lerp(4, 0.4, b), lerp(0.5, 1.4, b));
  };

  group.visible = false;
  return { group, scale: 'room', update, pose, background: new THREE.Color('#0a0a0a'), fog: null, dispose: () => bag.dispose() };
}
