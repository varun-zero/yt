import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Sc05Textures } from './textures';
import { Bag, clamp01, hash, lerp, poseOf, smooth, type Sc05Stage } from './stages';

/**
 * Shot 07: a 4x4 DVR multiview of ATM-booth cameras in 16 cities while the 11 Aug 2018 cash-out
 * runs. Each tile is a real render of a small ATM booth from its own ceiling camera, with its own
 * wall colour, fascia, light temperature and a person (a dark, hooded shape: no faces, no real
 * people) stepping up to the machine at a staggered time. At f150 the DVR switches to one channel.
 *
 * This is an editorial montage: no single DVR recorded these sites, the cities are illustrative of
 * the 28 countries, and the clocks are each city's local time for a cash-out starting ~15:00 IST.
 */
interface Site { city: string; tz: number; wall: string; fascia: string; light: string; istMin: number }
const SITES: Site[] = [
  { city: 'TORONTO', tz: -4, wall: '#cfd3d6', fascia: '#c8102e', light: '#e9f1ff', istMin: 0 },
  { city: 'LONDON', tz: 1, wall: '#b9b2a6', fascia: '#00205b', light: '#fff2df', istMin: 6 },
  { city: 'MOSCOW', tz: 3, wall: '#a9b4a8', fascia: '#1a5e35', light: '#f2fff0', istMin: 11 },
  { city: 'HONG KONG', tz: 8, wall: '#d2d0c7', fascia: '#007a3d', light: '#eef6ff', istMin: 3 },
  { city: 'DUBAI', tz: 4, wall: '#d8cbb1', fascia: '#7a1f2b', light: '#fff0d6', istMin: 15 },
  { city: 'ISTANBUL', tz: 3, wall: '#c1b8a8', fascia: '#e30a17', light: '#ffe8c8', istMin: 19 },
  { city: 'MADRID', tz: 2, wall: '#d6d1c4', fascia: '#ec7000', light: '#fff4e4', istMin: 24 },
  { city: 'WARSAW', tz: 2, wall: '#bfc6cc', fascia: '#003a70', light: '#eef4ff', istMin: 27 },
  { city: 'BANGKOK', tz: 7, wall: '#d9d4c3', fascia: '#4e2a84', light: '#f4f8ff', istMin: 31 },
  { city: 'SINGAPORE', tz: 8, wall: '#dfe0dc', fascia: '#d71920', light: '#f2f7ff', istMin: 34 },
  { city: 'JAKARTA', tz: 7, wall: '#c9c3ae', fascia: '#005ba9', light: '#fff1d8', istMin: 38 },
  { city: 'MANILA', tz: 8, wall: '#d3cdbf', fascia: '#0033a0', light: '#ffeed6', istMin: 42 },
  { city: 'TOKYO', tz: 9, wall: '#e0dfdb', fascia: '#006837', light: '#f5f8ff', istMin: 45 },
  { city: 'RIYADH', tz: 3, wall: '#d7c9ad', fascia: '#00573f', light: '#ffefd4', istMin: 49 },
  { city: 'FRANKFURT', tz: 2, wall: '#b8b4ad', fascia: '#1b4f9c', light: '#fff4e6', istMin: 52 },
  { city: 'MUMBAI', tz: 5.5, wall: '#cfc6b0', fascia: '#1f4fa3', light: '#ffe3b8', istMin: 56 },
];
const SINGLE_FROM = 150;
const SINGLE_TILE = 15; // Mumbai: the domestic RuPay leg, mirroring the mules card that follows

export function buildCctvGridStage(renderer: THREE.WebGLRenderer, textures: Sc05Textures): Sc05Stage {
  void textures;
  const bag = new Bag();
  const t = <T extends { dispose: () => void }>(x: T) => bag.t(x);
  const group = new THREE.Group();
  group.name = 'SC05_CCTV_Multiview';

  // ---------------- booth scene (rendered 16x per frame into one target) ----------------
  const booth = new THREE.Scene();
  booth.background = new THREE.Color('#000000');
  const wallMat = t(new THREE.MeshStandardMaterial({ color: '#cccccc', roughness: 0.85 }));
  const floorMat = t(new THREE.MeshStandardMaterial({ color: '#8e8a84', roughness: 0.4 }));
  const fasciaMat = t(new THREE.MeshStandardMaterial({ color: '#c8102e', roughness: 0.4 }));
  const atmBody = t(new THREE.MeshStandardMaterial({ color: '#3a3d42', roughness: 0.5, metalness: 0.4 }));
  const screenMat = t(new THREE.MeshStandardMaterial({ color: '#000', emissive: new THREE.Color('#7fb0ff'), emissiveIntensity: 1.2 }));
  const darkMat = t(new THREE.MeshStandardMaterial({ color: '#0e0f11', roughness: 0.9 }));
  const B = { w: 2.0, d: 2.2, h: 2.6 };
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, p: THREE.Object3D = booth) => {
    const m = new THREE.Mesh(t(geo), mat);
    m.position.set(x, y, z);
    p.add(m);
    return m;
  };
  add(new THREE.PlaneGeometry(B.w, B.d), floorMat, 0, 0, 0).rotation.x = -Math.PI / 2;
  add(new THREE.PlaneGeometry(B.w, B.h), wallMat, 0, B.h / 2, -B.d / 2);
  add(new THREE.PlaneGeometry(B.d, B.h), wallMat, -B.w / 2, B.h / 2, 0).rotation.y = Math.PI / 2;
  add(new THREE.PlaneGeometry(B.d, B.h), wallMat, B.w / 2, B.h / 2, 0).rotation.y = -Math.PI / 2;
  // floor tile grout lines
  for (let i = -3; i <= 3; i++) {
    add(new THREE.PlaneGeometry(0.01, B.d), darkMat, i * 0.3, 0.002, 0).rotation.x = -Math.PI / 2;
    add(new THREE.PlaneGeometry(B.w, 0.01), darkMat, 0, 0.002, i * 0.33).rotation.x = -Math.PI / 2;
  }
  // ATM (generic through-the-wall lobby unit) with bank fascia above
  add(new RoundedBoxGeometry(0.62, 1.45, 0.5, 2, 0.02), atmBody, 0.1, 0.725, -B.d / 2 + 0.25);
  add(new THREE.BoxGeometry(0.9, 0.3, 0.06), fasciaMat, 0.1, 1.85, -B.d / 2 + 0.03);
  const scr = add(new THREE.PlaneGeometry(0.3, 0.22), screenMat, 0.1, 1.2, -B.d / 2 + 0.505);
  scr.rotation.x = -0.15;
  add(new THREE.BoxGeometry(0.2, 0.02, 0.12), darkMat, 0.1, 0.98, -B.d / 2 + 0.56);
  add(new THREE.BoxGeometry(0.22, 0.04, 0.02), darkMat, 0.1, 0.86, -B.d / 2 + 0.51); // cash slot
  // dustbin + door frame (exit side)
  add(new THREE.CylinderGeometry(0.14, 0.12, 0.45, 16), atmBody, -0.75, 0.225, -0.7);
  add(new THREE.BoxGeometry(0.06, 2.2, 0.06), darkMat, -0.45, 1.1, B.d / 2 - 0.05);

  // the person: hooded dark shape (capsule body, head, arms), no features
  const figMat = t(new THREE.MeshStandardMaterial({ color: '#16171a', roughness: 0.9 }));
  const fig = new THREE.Group();
  booth.add(fig);
  add(new THREE.CapsuleGeometry(0.2, 0.75, 6, 12), figMat, 0, 0.78, 0, fig);
  add(new THREE.SphereGeometry(0.13, 16, 12), figMat, 0, 1.55, 0.02, fig);
  add(new THREE.CapsuleGeometry(0.13, 0.08, 4, 10), figMat, 0, 1.52, 0.04, fig).scale.set(1.15, 1.1, 1.15); // hood
  const armR = new THREE.Group();
  armR.position.set(0.2, 1.3, 0);
  fig.add(armR);
  add(new THREE.CapsuleGeometry(0.055, 0.5, 4, 8), figMat, 0, -0.3, 0, armR);
  const armL = new THREE.Group();
  armL.position.set(-0.2, 1.3, 0);
  fig.add(armL);
  add(new THREE.CapsuleGeometry(0.055, 0.5, 4, 8), figMat, 0, -0.3, 0, armL);

  const ceilLight = new THREE.PointLight('#ffffff', 6, 6, 2);
  ceilLight.position.set(0, B.h - 0.1, 0);
  booth.add(ceilLight);
  const atmGlow = new THREE.PointLight('#7fb0ff', 0.8, 1.6, 2);
  atmGlow.position.set(0.1, 1.2, -B.d / 2 + 0.8);
  booth.add(atmGlow);
  booth.add(new THREE.HemisphereLight('#cfd6e0', '#3a3530', 0.35));

  const tileCam = new THREE.PerspectiveCamera(78, 16 / 9, 0.05, 20);
  const TILE_W = 480, TILE_H = 270;
  const rt = t(new THREE.WebGLRenderTarget(TILE_W * 4, TILE_H * 4, { type: THREE.HalfFloatType, samples: 2 }));

  const setSite = (i: number, f: number) => {
    const s = SITES[i];
    wallMat.color.set(s.wall).multiplyScalar(0.8);
    fasciaMat.color.set(s.fascia);
    ceilLight.color.set(s.light);
    ceilLight.intensity = 5 + hash(i * 3) * 3;
    // camera: high corner, alternating sides, slight down-tilt variation
    const side = i % 2 === 0 ? 1 : -1;
    tileCam.position.set(side * (0.75 + hash(i) * 0.15), B.h - 0.12, B.d / 2 - 0.15 - hash(i + 4) * 0.2);
    tileCam.lookAt(0.05 * side, 0.85 + hash(i + 7) * 0.2, -B.d / 2 + 0.6);
    tileCam.fov = 74 + hash(i + 2) * 10;
    tileCam.updateProjectionMatrix();
    // person: enters at a staggered frame, walks to the ATM, keys, takes cash, keys again
    const t0 = 4 + ((s.istMin * 2.3) % 70);
    const walk = smooth(t0, t0 + 28, f);
    fig.visible = f > t0 - 2;
    fig.position.set(lerp(-0.6, 0.12, walk), 0, lerp(1.2, -B.d / 2 + 0.95, walk));
    fig.rotation.y = lerp(0.6, 0, walk) + Math.PI;
    const local = f - t0 - 28;
    const key = local > 0 ? Math.max(0, Math.sin(local * 0.55)) * (local < 60 ? 1 : 0.2) : 0;
    armR.rotation.x = local > 0 ? -1.1 - key * 0.25 : -0.05;
    armL.rotation.x = local > 64 ? -0.9 : -0.08; // reaches for the cash slot
    // screen turns from idle blue to the white "please wait" page while transacting
    screenMat.emissive.set(local > 10 && local < 80 ? '#dfe8f5' : '#5f8fe0');
    atmGlow.color.copy(screenMat.emissive);
  };

  // ---------------- OSD (burned-in by each recorder) ----------------
  const osdCanvas = document.createElement('canvas');
  osdCanvas.width = 1920;
  osdCanvas.height = 1080;
  const octx = osdCanvas.getContext('2d')!;
  const osdTex = t(new THREE.CanvasTexture(osdCanvas));
  osdTex.colorSpace = THREE.NoColorSpace;
  const fmt = (i: number, f: number) => {
    const s = SITES[i];
    // IST 15:00 + site offset + seconds of the shot, converted to the site's local time
    const istSec = 15 * 3600 + s.istMin * 60 + Math.floor(17 + hash(i) * 40) + Math.floor(f / 24);
    let loc = istSec + (s.tz - 5.5) * 3600;
    let day = 11;
    if (loc >= 86400) { loc -= 86400; day = 12; }
    if (loc < 0) { loc += 86400; day = 10; }
    const hh = String(Math.floor(loc / 3600)).padStart(2, '0');
    const mm = String(Math.floor((loc % 3600) / 60)).padStart(2, '0');
    const ss = String(Math.floor(loc % 60)).padStart(2, '0');
    return `${String(day).padStart(2, '0')}-08-2018 ${hh}:${mm}:${ss}`;
  };
  let lastSec = -1, lastMode = -1;
  const drawOsd = (f: number, single: boolean) => {
    const sec = Math.floor(f / 24);
    const mode = single ? 1 : 0;
    if (sec === lastSec && mode === lastMode) return;
    lastSec = sec;
    lastMode = mode;
    octx.clearRect(0, 0, 1920, 1080);
    octx.lineJoin = 'round';
    const txt = (s: string, x: number, y: number, size: number, align: CanvasTextAlign) => {
      octx.font = `bold ${size}px "Arial Narrow", Arial, sans-serif`;
      octx.textAlign = align;
      octx.textBaseline = 'top';
      octx.lineWidth = size / 7;
      octx.strokeStyle = 'rgba(0,0,0,0.85)';
      octx.strokeText(s, x, y);
      octx.fillStyle = 'rgba(245,245,245,0.95)';
      octx.fillText(s, x, y);
    };
    if (single) {
      txt(fmt(SINGLE_TILE, f), 48, 40, 44, 'left');
      txt(`CH${String(SINGLE_TILE + 1).padStart(2, '0')}  ATM ${SITES[SINGLE_TILE].city}`, 1872, 990, 44, 'right');
    } else {
      for (let i = 0; i < 16; i++) {
        const x = (i % 4) * 480, y = Math.floor(i / 4) * 270;
        txt(fmt(i, f), x + 12, y + 10, 18, 'left');
        txt(`CH${String(i + 1).padStart(2, '0')} ${SITES[i].city}`, x + 468, y + 242, 18, 'right');
      }
    }
    osdTex.needsUpdate = true;
  };

  // ---------------- composite plane (camera-locked) with the DVR look ----------------
  const compMat = t(new THREE.ShaderMaterial({
    uniforms: {
      uTiles: { value: rt.texture },
      uOsd: { value: osdTex },
      uFrame: { value: 0 },
      uSingle: { value: 0 },
      uTile: { value: new THREE.Vector2(SINGLE_TILE % 4, Math.floor(SINGLE_TILE / 4)) },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform sampler2D uTiles; uniform sampler2D uOsd; uniform float uFrame; uniform float uSingle; uniform vec2 uTile;
      varying vec2 vUv;
      float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      void main(){
        vec2 uv = vUv;
        // single channel: show one tile full screen (upscaled D1 -> softer, blockier)
        vec2 tuv = mix(uv, (uTile + uv) / 4.0, uSingle);
        tuv.y = mix(tuv.y, (3.0 - uTile.y + uv.y) / 4.0, uSingle);
        vec3 c = texture2D(uTiles, tuv).rgb;
        // cheap-sensor look: lifted blacks, washed colour, per-tile noise
        float Y = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(vec3(Y), c, 0.55);
        c = c * 1.15 + 0.012;
        vec2 px = floor(vUv * vec2(1920.0, 1080.0) / (1.0 + uSingle * 1.5));
        c += (h12(px + uFrame * 13.1) - 0.5) * 0.05;
        // black gutters between tiles
        vec2 g = fract(vUv * 4.0);
        float gutter = (1.0 - uSingle) * (1.0 - step(0.004, g.x) * step(g.x, 0.996) * step(0.006, g.y) * step(g.y, 0.994));
        c = mix(c, vec3(0.0), gutter);
        vec4 o = texture2D(uOsd, vUv);
        c = mix(c, o.rgb, o.a);
        gl_FragColor = vec4(c, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
    fog: false,
  }));
  const plane = new THREE.Mesh(t(new THREE.PlaneGeometry(1, 1)), compMat);
  plane.frustumCulled = false;
  plane.renderOrder = 100;
  group.add(plane);

  const savedVp = new THREE.Vector4();
  const savedSc = new THREE.Vector4();
  const update = (f: number) => {
    const single = f >= SINGLE_FROM;
    const prevTarget = renderer.getRenderTarget();
    const prevScissor = renderer.getScissorTest();
    renderer.getViewport(savedVp);
    renderer.getScissor(savedSc);
    const prevAutoClear = renderer.autoClear;
    const prevShadow = renderer.shadowMap.enabled;
    renderer.shadowMap.enabled = false;
    renderer.setRenderTarget(rt);
    renderer.autoClear = false;
    renderer.setScissorTest(true);
    renderer.setClearColor(0x000000, 1);
    for (let i = 0; i < 16; i++) {
      if (single && i !== SINGLE_TILE) continue;
      const cx = (i % 4) * TILE_W, cy = (3 - Math.floor(i / 4)) * TILE_H;
      renderer.setViewport(cx, cy, TILE_W, TILE_H);
      renderer.setScissor(cx, cy, TILE_W, TILE_H);
      renderer.clear(true, true, false);
      setSite(i, f);
      renderer.render(booth, tileCam);
    }
    renderer.setScissorTest(prevScissor);
    renderer.setRenderTarget(prevTarget);
    renderer.setViewport(savedVp);
    renderer.setScissor(savedSc);
    renderer.autoClear = prevAutoClear;
    renderer.shadowMap.enabled = prevShadow;
    drawOsd(f, single);
    compMat.uniforms.uFrame.value = f;
    compMat.uniforms.uSingle.value = single ? 1 : 0;
  };

  const fwd = new THREE.Vector3();
  const afterCamera = (_f: number, camera: THREE.Camera) => {
    const persp = camera as THREE.PerspectiveCamera;
    camera.getWorldDirection(fwd);
    const dd = 0.5;
    const h = 2 * dd * Math.tan(THREE.MathUtils.degToRad(persp.fov) / 2);
    plane.position.copy(camera.position).addScaledVector(fwd, dd);
    plane.quaternion.copy(camera.quaternion);
    plane.scale.set(h * persp.aspect, h, 1);
  };

  // the "room" camera never moves: the grid is the frame. A tiny push gives the monitor-wall feel.
  const pose = (f: number) => poseOf([0, 1.6, 3 - smooth(1, 148, f) * 0.02 - clamp01(0) * 0], [0, 1.6, 0], 40, 10, 0);

  group.visible = false;
  return { group, scale: 'table', update, afterCamera, pose, background: new THREE.Color('#000000'), fog: null, dispose: () => bag.dispose() };
}
