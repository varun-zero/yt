import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Sc05Textures } from './textures';
import { Bag, canvasTex, hash, lerp, mesh, poseOf, smooth, type Sc05Stage } from './stages';

/**
 * Shot 06: the Chairman's Address page (real 2018-19 text, highlight "SWIFT Payment was traced in
 * just 15 minutes.") lying on a lectern in an empty members' hall after the AGM, one stage spot
 * still on. The hall is generic: no source gives the AGM venue or date, so the banner carries only
 * the bank's name and "Annual General Meeting".
 */
export function buildAgmHallStage(textures: Sc05Textures, _maxAniso: number): Sc05Stage {
  const bag = new Bag();
  const t = <T extends { dispose: () => void }>(x: T) => bag.t(x);
  const group = new THREE.Group();
  group.name = 'SC05_AGM_Hall';

  const STAGE_H = 0.75;
  // floor: dark maroon carpet tiles; stage: varnished wood front, black skirting
  mesh(group, t(new THREE.PlaneGeometry(30, 30)), t(new THREE.MeshStandardMaterial({ color: '#2a1416', roughness: 0.98 })), 0, 0, 0).rotation.x = -Math.PI / 2;
  mesh(group, t(new THREE.BoxGeometry(12, STAGE_H, 4)), t(new THREE.MeshStandardMaterial({ color: '#3b2619', roughness: 0.5 })), 0, STAGE_H / 2, -2.2);
  mesh(group, t(new THREE.BoxGeometry(12.02, 0.06, 0.02)), t(new THREE.MeshStandardMaterial({ color: '#c9a35a', roughness: 0.4, metalness: 0.8 })), 0, STAGE_H - 0.03, -0.19);
  // backdrop curtain (vertical folds) + banner
  const curtain = new THREE.PlaneGeometry(14, 6, 280, 1);
  const cp = curtain.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin(cp.getX(i) * 9.5) * 0.05 + Math.sin(cp.getX(i) * 3.1) * 0.03);
  curtain.computeVertexNormals();
  mesh(group, t(curtain), t(new THREE.MeshStandardMaterial({ color: '#4a1820', roughness: 0.9, side: THREE.DoubleSide })), 0, 3, -4.1);
  const banner = t(canvasTex(2048, 360, (c) => {
    c.fillStyle = '#16233f';
    c.fillRect(0, 0, 2048, 360);
    c.textAlign = 'center';
    c.fillStyle = '#e9e3d4';
    c.font = '700 120px "Nirmala UI", "Mangal", sans-serif';
    c.fillText('दि कॉसमॉस को-ऑप. बँक लि.', 1024, 150);
    c.font = '600 72px Georgia, serif';
    c.fillStyle = '#d4b26a';
    c.fillText('ANNUAL GENERAL MEETING', 1024, 270);
  }));
  mesh(group, t(new THREE.PlaneGeometry(7.2, 1.27)), t(new THREE.MeshStandardMaterial({ map: banner, roughness: 0.8 })), 0, 3.7, -4.0, false);

  // lectern: wood box with sloped top, gooseneck mic
  const wood = t(new THREE.MeshStandardMaterial({ color: '#5a3a22', roughness: 0.45 }));
  const LX = 1.6, LZ = -0.9;
  mesh(group, t(new RoundedBoxGeometry(0.62, 1.05, 0.48, 3, 0.02)), wood, LX, STAGE_H + 0.525, LZ);
  const top = new THREE.Group();
  top.position.set(LX, STAGE_H + 1.07, LZ + 0.02);
  top.rotation.x = -0.32;
  group.add(top);
  mesh(top, t(new RoundedBoxGeometry(0.68, 0.03, 0.52, 2, 0.01)), wood, 0, 0, 0);
  const pageMat = t(new THREE.MeshStandardMaterial({ map: textures.arMacroTex, bumpMap: textures.paperFiberBumpTex, bumpScale: 0.0008, roughness: 0.88 }));
  pageMat.color.set('#eceef1');
  const page = mesh(top, t(new THREE.PlaneGeometry(0.21, 0.297)), pageMat, -0.05, 0.0165, 0.01);
  page.rotation.x = -Math.PI / 2;
  page.rotation.z = 0.04;
  const steel = t(new THREE.MeshStandardMaterial({ color: '#2b2c2e', roughness: 0.35, metalness: 0.8 }));
  const neck = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.22, 0.02, -0.18),
    new THREE.Vector3(0.22, 0.16, -0.16),
    new THREE.Vector3(0.18, 0.28, -0.06),
    new THREE.Vector3(0.12, 0.3, 0.04),
  ]);
  mesh(top, t(new THREE.TubeGeometry(neck, 24, 0.005, 8)), steel, 0, 0, 0);
  mesh(top, t(new THREE.CylinderGeometry(0.012, 0.009, 0.05, 16)), steel, 0.115, 0.3, 0.06).rotation.x = 1.2;
  // water glass + nameplate-free tabletop clutter: a closed second copy of the report
  const glass = t(new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transmission: 0.95, thickness: 0.004, ior: 1.5 }));
  mesh(top, t(new THREE.CylinderGeometry(0.03, 0.026, 0.1, 24, 1, true)), glass, 0.24, 0.065, 0.12);

  // chairs: rows of maroon cushioned steel banquet chairs, slightly irregular after the meeting
  const chairGeoSeat = t(new RoundedBoxGeometry(0.44, 0.08, 0.44, 2, 0.03));
  const chairGeoBack = t(new RoundedBoxGeometry(0.44, 0.48, 0.07, 2, 0.03));
  const legGeo = t(new THREE.CylinderGeometry(0.012, 0.012, 0.45, 8));
  const cushion = t(new THREE.MeshStandardMaterial({ color: '#5b1d24', roughness: 0.85 }));
  const chrome = t(new THREE.MeshStandardMaterial({ color: '#9a9ca0', roughness: 0.3, metalness: 0.9 }));
  const ROWS = 9, COLS = 14;
  const count = ROWS * COLS;
  const seats = new THREE.InstancedMesh(chairGeoSeat, cushion, count);
  const backs = new THREE.InstancedMesh(chairGeoBack, cushion, count);
  const legs = new THREE.InstancedMesh(legGeo, chrome, count * 4);
  const d = new THREE.Object3D();
  let k = 0;
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const aisle = c >= COLS / 2 ? 1.1 : 0;
      const x = -4.6 + c * 0.62 + aisle + (hash(r * 31 + c) - 0.5) * 0.06;
      const z = 1.4 + r * 0.95 + (hash(r * 7 + c * 3) - 0.5) * 0.08;
      const yaw = (hash(r * 13 + c * 5) - 0.5) * 0.12;
      d.position.set(x, 0.47, z);
      d.rotation.set(0, yaw, 0);
      d.updateMatrix();
      seats.setMatrixAt(k, d.matrix);
      d.position.set(x - Math.sin(yaw) * 0.2, 0.75, z + Math.cos(yaw) * 0.2);
      d.updateMatrix();
      backs.setMatrixAt(k, d.matrix);
      for (let l = 0; l < 4; l++) {
        d.position.set(x + (l % 2 ? 0.19 : -0.19), 0.225, z + (l < 2 ? 0.19 : -0.19));
        d.rotation.set(0, 0, 0);
        d.updateMatrix();
        legs.setMatrixAt(k * 4 + l, d.matrix);
      }
      k++;
    }
  for (const m of [seats, backs, legs]) {
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }

  // side walls with wood panelling, ceiling, exit sign
  const wallMat = t(new THREE.MeshStandardMaterial({ color: '#3b342d', roughness: 0.9 }));
  for (const sx of [-1, 1]) {
    const w = mesh(group, t(new THREE.PlaneGeometry(16, 6)), wallMat, sx * 6.5, 3, 4);
    w.rotation.y = -sx * Math.PI / 2;
  }
  const exitTex = t(canvasTex(256, 96, (c) => {
    c.fillStyle = '#0f7a3a';
    c.fillRect(0, 0, 256, 96);
    c.fillStyle = '#e8fff0';
    c.font = '700 60px Arial, sans-serif';
    c.textAlign = 'center';
    c.fillText('EXIT', 128, 70);
  }));
  const exitMat = t(new THREE.MeshStandardMaterial({ map: exitTex, emissiveMap: exitTex, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1.1 }));
  exitMat.userData.photoreal = false;
  const ex = mesh(group, t(new THREE.PlaneGeometry(0.5, 0.19)), exitMat, -6.48, 2.4, 6, false);
  ex.rotation.y = Math.PI / 2;
  const exitGlow = new THREE.PointLight('#3dff8a', 0.8, 3, 2);
  exitGlow.position.set(-6.2, 2.4, 6);
  group.add(exitGlow);

  // lighting: one 3200K profile spot on the lectern from the front-of-house truss; house lights off
  const spot = new THREE.SpotLight('#ffd7a8', 170, 14, THREE.MathUtils.degToRad(11), 0.55, 2);
  spot.position.set(LX - 0.6, 6.5, 6);
  spot.target.position.set(LX, STAGE_H + 1.1, LZ);
  spot.castShadow = true;
  spot.shadow.mapSize.set(2048, 2048);
  spot.shadow.bias = -0.0002;
  spot.shadow.normalBias = 0.01;
  spot.shadow.radius = 3;
  group.add(spot, spot.target);
  // work light left on at the back of the stage: cool spill on the curtain
  const work = new THREE.SpotLight('#b9c9e4', 18, 10, THREE.MathUtils.degToRad(40), 0.9, 2);
  work.position.set(-4, 5.5, -2);
  work.target.position.set(-2, 2.5, -4.1);
  group.add(work, work.target);
  const amb = new THREE.HemisphereLight('#3a404c', '#1a0f10', 0.3);
  group.add(amb);
  // house lights dimmed to ~15% after the meeting: three rows of warm downlights over the seats
  for (let i = 0; i < 3; i++)
    for (const x of [-3, 0, 3]) {
      const dl = new THREE.SpotLight('#ffcf9a', 7, 9, THREE.MathUtils.degToRad(42), 0.9, 2);
      dl.position.set(x, 5.8, 2.2 + i * 2.8);
      dl.target.position.set(x, 0, 2.2 + i * 2.8);
      group.add(dl, dl.target);
    }

  const update = () => {};

  // Camera: begins on the highlighted quote (macro, shallow), pulls back off the lectern and down
  // the centre aisle until the empty hall is revealed behind it.
  const pagePos = new THREE.Vector3();
  const pose = (f: number) => {
    page.getWorldPosition(pagePos);
    const a = smooth(30, 185, f);
    const pos: [number, number, number] = [
      lerp(pagePos.x - 0.02, LX - 0.6, a),
      lerp(pagePos.y + 0.2, 1.45, a),
      lerp(pagePos.z + 0.16, 8.5, a),
    ];
    const tgt: [number, number, number] = [
      lerp(pagePos.x - 0.03, LX - 0.2, a),
      lerp(pagePos.y + 0.01, STAGE_H + 0.9, a),
      lerp(pagePos.z - 0.01, LZ, a),
    ];
    return poseOf(pos, tgt, lerp(24, 36, a), lerp(0.05, 3.0, a), lerp(2.0, 0.9, a));
  };

  group.visible = false;
  return { group, scale: 'room', update, pose, background: new THREE.Color('#050506'), fog: null, dispose: () => bag.dispose() };
}
