import * as THREE from 'three';
import type { Sc05CameraPose } from './timeline';

/**
 * Shot 01 "map spread" re-staged in orbit: Earth's night side (NASA "Earth at Night" city-lights
 * mosaic, public domain) with a thin sunrise terminator on one limb, a physically thin atmosphere,
 * a deterministic star field and great-circle cash-out arcs leaving Pune in the order the timeline
 * already uses (India -> Canada -> UK -> Russia -> Hong Kong -> 23-country wave).
 *
 * Everything is a pure function of frameFloat (no clocks, no Math.random), so setFrame(n) is exact.
 */

const R = 1.0;
const DEG = Math.PI / 180;

// Origin + 27 destinations = the scene's 28 affected countries (mapShader.ts ID lists).
// A representative major city per country; the bank did not publish per-city withdrawal data.
interface Dest { name: string; lon: number; lat: number; start: number; dur: number; label?: string }
const PUNE = { lon: 73.86, lat: 18.52 };
const W1 = 195, W2 = 208, W3 = 220;
const DESTS: Dest[] = [
  { name: 'Canada', lon: -79.38, lat: 43.65, start: 46, dur: 40, label: 'CANADA' },
  { name: 'United Kingdom', lon: -0.13, lat: 51.51, start: 91, dur: 30, label: 'UK' },
  { name: 'Russia', lon: 37.62, lat: 55.75, start: 126, dur: 34, label: 'RUSSIA' },
  { name: 'Hong Kong', lon: 114.17, lat: 22.32, start: 166, dur: 26, label: 'HONG KONG' },
  // wave 1
  { name: 'USA', lon: -74.0, lat: 40.71, start: W1, dur: 30 },
  { name: 'UAE', lon: 55.27, lat: 25.2, start: W1 + 4, dur: 18 },
  { name: 'Saudi Arabia', lon: 46.68, lat: 24.71, start: W1 + 8, dur: 18 },
  { name: 'Turkey', lon: 28.98, lat: 41.01, start: W1 + 12, dur: 20 },
  { name: 'Germany', lon: 13.4, lat: 52.52, start: W1 + 16, dur: 22 },
  { name: 'France', lon: 2.35, lat: 48.86, start: W1 + 20, dur: 22 },
  { name: 'Spain', lon: -3.7, lat: 40.42, start: W1 + 24, dur: 22 },
  { name: 'Italy', lon: 12.5, lat: 41.9, start: W1 + 28, dur: 20 },
  // wave 2
  { name: 'Poland', lon: 21.01, lat: 52.23, start: W2, dur: 22 },
  { name: 'Netherlands', lon: 4.9, lat: 52.37, start: W2 + 4, dur: 22 },
  { name: 'Belgium', lon: 4.35, lat: 50.85, start: W2 + 8, dur: 22 },
  { name: 'Switzerland', lon: 8.54, lat: 47.37, start: W2 + 12, dur: 20 },
  { name: 'Austria', lon: 16.37, lat: 48.21, start: W2 + 16, dur: 20 },
  { name: 'Sweden', lon: 18.07, lat: 59.33, start: W2 + 20, dur: 22 },
  { name: 'Norway', lon: 10.75, lat: 59.91, start: W2 + 24, dur: 22 },
  { name: 'Australia', lon: 151.21, lat: -33.87, start: W2 + 28, dur: 26 },
  // wave 3
  { name: 'Japan', lon: 139.69, lat: 35.69, start: W3, dur: 22 },
  { name: 'South Korea', lon: 126.98, lat: 37.57, start: W3 + 4, dur: 20 },
  { name: 'Thailand', lon: 100.5, lat: 13.76, start: W3 + 8, dur: 16 },
  { name: 'Singapore', lon: 103.82, lat: 1.35, start: W3 + 12, dur: 16 },
  { name: 'Malaysia', lon: 101.69, lat: 3.14, start: W3 + 16, dur: 16 },
  { name: 'Indonesia', lon: 106.85, lat: -6.21, start: W3 + 20, dur: 18 },
  { name: 'Philippines', lon: 120.98, lat: 14.6, start: W3 + 24, dur: 18 },
];

/** Same convention as three.js SphereGeometry UVs: u = 0.5 at lon 0, increasing east. */
export function lonLatToVec(lon: number, lat: number, r = R): THREE.Vector3 {
  const phi = lon * DEG;
  const th = lat * DEG;
  return new THREE.Vector3(r * Math.cos(th) * Math.cos(phi), r * Math.sin(th), -r * Math.cos(th) * Math.sin(phi));
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};

// Sunrise behind the upper-right limb: the frame is almost all night side, with a thin lit crescent.
const SUN_DIR = new THREE.Vector3(0.55, 0.32, -0.77).normalize();

function loadTex(url: string, srgb: boolean, aniso: number): THREE.Texture {
  const t = new THREE.TextureLoader().load(url);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = Math.min(8, aniso);
  return t;
}

function makeLabel(text: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.font = '600 44px "IBM Plex Sans", "Helvetica Neue", Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(text, 26, 50);
  ctx.fillStyle = 'rgba(236,232,223,0.92)';
  ctx.fillText(text, 24, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 });
  const s = new THREE.Sprite(mat);
  s.center.set(0, 0.5);
  s.scale.set(0.2, 0.0375, 1);
  s.renderOrder = 10;
  return s;
}

export interface OrbitalEarth {
  group: THREE.Group;
  update: (frameFloat: number) => void;
  pose: (frameFloat: number) => Sc05CameraPose;
  /** Shot 03: dive from the shot-01 end framing down to Pune at night, title resolving over the city. */
  updateDive: (frameFloat: number, camera: THREE.Camera) => void;
  poseDive: (frameFloat: number) => Sc05CameraPose;
  /** Shot 08: pull back from Pune to all 28 countries while the UN Panel's paragraph 113 types on. */
  updateQuote: (frameFloat: number, camera: THREE.Camera) => void;
  poseQuote: (frameFloat: number) => Sc05CameraPose;
  dispose: () => void;
}

export function buildOrbitalEarth(maxAniso: number): OrbitalEarth {
  const group = new THREE.Group();
  group.name = 'SC05_Orbital_Earth';
  group.userData.photoreal = false;
  const disposables: { dispose: () => void }[] = [];

  // ---- Earth surface: night lights + sunlit crescent ----
  const nightTex = loadTex('/assets/earth/earth_night_lights_3840.jpg', true, maxAniso);
  const dayTex = loadTex('/assets/earth/earth_day_2048.jpg', true, maxAniso);
  const specTex = loadTex('/assets/earth/earth_specular_2048.jpg', false, maxAniso);
  disposables.push(nightTex, dayTex, specTex);
  const earthMat = new THREE.ShaderMaterial({
    uniforms: {
      uNight: { value: nightTex },
      uDay: { value: dayTex },
      uSpec: { value: specTex },
      uSun: { value: SUN_DIR },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vView;
      void main() {
        vUv = uv;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vView = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNight, uDay, uSpec; uniform vec3 uSun;
      varying vec2 vUv; varying vec3 vN; varying vec3 vView;
      void main() {
        vec3 N = normalize(vN);
        float ndl = dot(N, uSun);
        float dayAmt = smoothstep(-0.03, 0.18, ndl);
        // NASA mosaic is a display image: scale so city clusters sit ~0.6-0.9 linear (no bloom bait)
        vec3 night = texture2D(uNight, vUv).rgb;
        float lum = dot(night, vec3(0.2126, 0.7152, 0.0722));
        night *= mix(0.32, 1.0, smoothstep(0.10, 0.45, lum)); // terrain dims, settlements stay
        float cityMask = 1.0 - dayAmt;
        vec3 day = texture2D(uDay, vUv).rgb * (0.10 + 1.15 * max(ndl, 0.0));
        float spec = texture2D(uSpec, vUv).r;
        vec3 H = normalize(uSun + vView);
        day += spec * pow(max(dot(N, H), 0.0), 80.0) * 0.25 * dayAmt * smoothstep(0.0, 0.25, ndl);
        // warm sunrise band right on the terminator (Rayleigh-reddened low sun)
        float band = smoothstep(-0.06, 0.04, ndl) * (1.0 - smoothstep(0.04, 0.16, ndl));
        vec3 col = night * cityMask + day * dayAmt + vec3(0.30, 0.12, 0.05) * band * 0.12;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(R, 160, 120), earthMat);
  group.add(earth);
  disposables.push(earth.geometry, earthMat);

  // Full-resolution (3 km/px) NASA night-lights patch over India for the shot-03 dive; edge-feathered
  // so it melts into the global 10 km/px mosaic with no seam.
  const patchTex = loadTex('/assets/earth/earth_night_india_55E95E_0N35N.jpg', true, maxAniso);
  disposables.push(patchTex);
  const patchMat = new THREE.ShaderMaterial({
    uniforms: { uNight: { value: patchTex }, uSun: { value: SUN_DIR } },
    vertexShader: earthMat.vertexShader,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNight; uniform vec3 uSun;
      varying vec2 vUv; varying vec3 vN; varying vec3 vView;
      void main() {
        vec3 night = texture2D(uNight, vUv).rgb;
        float lum = dot(night, vec3(0.2126, 0.7152, 0.0722));
        night *= mix(0.32, 1.0, smoothstep(0.10, 0.45, lum));
        float dayAmt = smoothstep(-0.03, 0.18, dot(normalize(vN), uSun));
        vec2 e = min(vUv, 1.0 - vUv);
        float edge = smoothstep(0.0, 0.12, min(e.x, e.y));
        gl_FragColor = vec4(night * (1.0 - dayAmt), edge);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
  const patch = new THREE.Mesh(
    new THREE.SphereGeometry(R * 1.0004, 128, 128, Math.PI + 55 * DEG, 40 * DEG, 55 * DEG, 35 * DEG),
    patchMat,
  );
  patch.renderOrder = 1;
  group.add(patch);
  disposables.push(patch.geometry, patchMat);

  // ---- Atmosphere: thin (2.5% of R) limb glow, blue on the night side, brighter toward the sun ----
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: SUN_DIR } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vView;
      void main() {
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vView = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun; varying vec3 vN; varying vec3 vView;
      void main() {
        float rim = 1.0 - abs(dot(normalize(vN), vView));
        float limb = pow(rim, 7.0) * smoothstep(1.0, 0.86, rim);
        float sunSide = smoothstep(-0.35, 0.6, dot(normalize(vN), uSun));
        vec3 col = mix(vec3(0.03, 0.07, 0.16), vec3(0.30, 0.55, 1.0), sunSide) * limb * (0.22 + 1.0 * sunSide);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
  });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.018, 128, 96), atmoMat);
  group.add(atmo);
  disposables.push(atmo.geometry, atmoMat);

  // ---- Stars: deterministic, sparse, slightly varied colour temperature ----
  const N_STARS = 2200;
  const sp = new Float32Array(N_STARS * 3);
  const sc = new Float32Array(N_STARS * 3);
  for (let i = 0; i < N_STARS; i++) {
    const u = hash(i * 3.1) * 2 - 1;
    const a = hash(i * 7.7) * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    const d = 11.5;
    sp.set([r * Math.cos(a) * d, u * d, r * Math.sin(a) * d], i * 3);
    const m = Math.pow(hash(i * 1.3), 6) * 0.9 + 0.06;
    const warm = hash(i * 5.9);
    sc.set([m * (0.85 + 0.15 * warm), m * 0.92, m * (1.0 - 0.15 * warm)], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(sc, 3));
  const starMat = new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false });
  group.add(new THREE.Points(starGeo, starMat));
  disposables.push(starGeo, starMat);

  // ---- Cash-out arcs (great circles lifted with distance), drawn by a moving head ----
  const p0 = lonLatToVec(PUNE.lon, PUNE.lat);
  const arcMats: THREE.ShaderMaterial[] = [];
  const arcMeshes: THREE.Mesh[] = [];
  const landMats: THREE.ShaderMaterial[] = [];
  const arcVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
  const arcFrag = /* glsl */ `
    uniform float uProg; uniform float uFade; varying vec2 vUv;
    void main() {
      if (vUv.x > uProg) discard;
      float head = smoothstep(uProg - 0.10, uProg, vUv.x) * step(uProg, 0.999);
      // restrained Stamp Vermilion trace; only the travelling head crosses the bloom threshold
      vec3 c = vec3(0.78, 0.10, 0.06) * (0.55 + 0.45 * uFade) + vec3(1.6, 0.55, 0.30) * head;
      if (uFade < 0.05) discard;
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`;
  for (const d of DESTS) {
    const p1 = lonLatToVec(d.lon, d.lat);
    const ang = p0.angleTo(p1);
    const lift = 0.015 + 0.075 * (ang / Math.PI);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 96; i++) {
      const t = i / 96;
      const v = new THREE.Vector3().copy(p0).lerp(p1, t);
      // slerp on the unit sphere
      const s = Math.sin(ang);
      if (s > 1e-4) {
        v.copy(p0).multiplyScalar(Math.sin((1 - t) * ang) / s).add(p1.clone().multiplyScalar(Math.sin(t * ang) / s));
      }
      v.normalize().multiplyScalar(R * (1.002 + lift * Math.sin(Math.PI * t)));
      pts.push(v);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 160, 0.0015, 6, false);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uProg: { value: 0 }, uFade: { value: 1 } },
      vertexShader: arcVert,
      fragmentShader: arcFrag,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.dest = d;
    arcMeshes.push(mesh);
    group.add(mesh);
    arcMats.push(mat);
    disposables.push(geo, mat);

    // landing ring, tangent to the surface
    const ringMat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 } },
      vertexShader: arcVert,
      fragmentShader: /* glsl */ `
        uniform float uT; varying vec2 vUv;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          float ringR = mix(0.15, 1.0, uT);
          float ring = smoothstep(0.10, 0.0, abs(r - ringR)) * (1.0 - uT) * step(0.001, uT);
          float dot0 = smoothstep(0.22, 0.12, r) * step(0.02, uT);
          vec3 c = vec3(0.95, 0.20, 0.10) * (ring * 1.2 + dot0 * 0.9);
          if (max(ring, dot0) < 0.01) discard;
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), ringMat);
    ring.position.copy(p1.clone().multiplyScalar(1.0015));
    ring.lookAt(p1.clone().multiplyScalar(2));
    group.add(ring);
    landMats.push(ringMat);
    disposables.push(ring.geometry, ringMat);
  }

  // Pune origin marker: steady dot + slow single ping at the start
  const puneMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 } },
    vertexShader: arcVert,
    fragmentShader: /* glsl */ `
      uniform float uT; varying vec2 vUv;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        float ring = smoothstep(0.08, 0.0, abs(r - mix(0.2, 1.0, fract(uT)))) * (1.0 - fract(uT));
        float d = smoothstep(0.2, 0.1, r);
        if (max(ring, d) < 0.01) discard;
        gl_FragColor = vec4(vec3(1.0, 0.28, 0.14) * (d * 1.1 + ring), 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pune = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.06), puneMat);
  pune.position.copy(p0.clone().multiplyScalar(1.0015));
  pune.lookAt(p0.clone().multiplyScalar(2));
  group.add(pune);
  disposables.push(pune.geometry, puneMat);

  // Labels (sparse, documentary lower-case-free caps like the old table map)
  const labelDefs: { s: THREE.Sprite; at: THREE.Vector3; on: number }[] = [];
  const addLabel = (text: string, lon: number, lat: number, on: number) => {
    const s = makeLabel(text);
    const at = lonLatToVec(lon, lat, R * 1.012);
    s.position.copy(at);
    group.add(s);
    labelDefs.push({ s, at, on });
    disposables.push(s.material, (s.material as THREE.SpriteMaterial).map!);
  };
  addLabel('PUNE', PUNE.lon + 1.2, PUNE.lat - 0.6, 6);
  for (const d of DESTS) if (d.label) addLabel(d.label, d.lon + 1.4, d.lat, d.start + d.dur - 4);

  // Camera: orbit keyframes (lon, lat, distance) following each arc, then pulling back for the wave
  const KEYS: [number, number, number, number][] = [
    // frame, lon, lat, dist
    [1, 78, 10, 2.25],
    [40, 72, 16, 2.35],
    [86, -18, 38, 3.25],
    [124, 22, 44, 2.95],
    [162, 58, 42, 2.95],
    [194, 100, 26, 2.7],
    [244, 74, 24, 3.55],
    [288, 68, 22, 3.85],
  ];
  const sampleKeys = (f: number): [number, number, number] => {
    let i = 0;
    while (i < KEYS.length - 2 && f > KEYS[i + 1][0]) i++;
    const [f0, lo0, la0, d0] = KEYS[i];
    const [f1, lo1, la1, d1] = KEYS[i + 1];
    const t = smooth(f0, f1, f);
    return [lo0 + (lo1 - lo0) * t, la0 + (la1 - la0) * t, d0 + (d1 - d0) * t];
  };
  const _eye = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
  const _right = new THREE.Vector3();
  const _sun = new THREE.Vector3();
  const setSunFromEye = (eye: THREE.Vector3) => {
    _eye.copy(eye).normalize();
    _right.crossVectors(_up, _eye).normalize();
    _sun.copy(_eye).multiplyScalar(-0.93).addScaledVector(_right, -0.30).addScaledVector(_up, 0.22).normalize();
    earthMat.uniforms.uSun.value = _sun;
    patchMat.uniforms.uSun.value = _sun;
    atmoMat.uniforms.uSun.value = _sun;
  };

  const update = (f: number) => {
    const [lon, lat, dist] = sampleKeys(Math.max(1, f));
    setSunFromEye(lonLatToVec(lon, lat, dist));
    DESTS.forEach((d, i) => {
      const prog = smooth(d.start, d.start + d.dur, f);
      arcMats[i].uniforms.uProg.value = prog;
      // older arcs dim slightly once the wave starts, so the newest trace leads the eye
      arcMats[i].uniforms.uFade.value = 1.0 - 0.7 * smooth(d.start + d.dur + 10, d.start + d.dur + 40, f);
      landMats[i].uniforms.uT.value = clamp01((f - (d.start + d.dur - 2)) / 18);
    });
    puneMat.uniforms.uT.value = clamp01((f - 2) / 30) * 0.999;
    for (const l of labelDefs) {
      const a = smooth(l.on, l.on + 10, f) * (1 - 0.6 * smooth(W1 + 10, W1 + 40, f));
      (l.s.material as THREE.SpriteMaterial).opacity = a;
    }
  };

  const pose = (f: number): Sc05CameraPose => {
    const [lon, lat, dist] = sampleKeys(Math.max(1, f));
    const eye = lonLatToVec(lon, lat, dist);
    // frame the globe slightly low so the limb + stars sit in the top third (ISS-photo composition)
    const tgt = lonLatToVec(lon, lat + 14, 0.32);
    const focus = eye.distanceTo(lonLatToVec(lon, lat, R));
    return {
      position: [eye.x, eye.y, eye.z],
      target: [tgt.x, tgt.y, tgt.z],
      fov: 32,
      focusDistance: focus,
      focusRange: 8,
      bokehScale: 0,
      lampPos: [-0.22, 1.24, -0.14],
      lampTarget: [0, 0, 0],
      lampIntensityMul: 0,
    };
  };

  // ---- Shot 03 title: camera-locked plane so it is part of the rendered frame (exports, AgX) ----
  const tc = document.createElement('canvas');
  tc.width = 2048;
  tc.height = 512;
  const tctx = tc.getContext('2d')!;
  tctx.textAlign = 'center';
  tctx.textBaseline = 'middle';
  // soft dark scrim so city lights never cut through the letters (title-safe legibility)
  const scrim = tctx.createRadialGradient(1024, 300, 40, 1024, 300, 900);
  scrim.addColorStop(0, 'rgba(0,0,0,0.42)');
  scrim.addColorStop(1, 'rgba(0,0,0,0)');
  tctx.fillStyle = scrim;
  tctx.save(); tctx.scale(1, 0.32); tctx.fillRect(0, 0, 2048, 1600); tctx.restore();
  tctx.font = '600 150px "Barlow Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
  tctx.fillStyle = 'rgba(240,236,228,1)';
  // wide tracking like a title-sequence card
  const title = 'THE SWITCH THAT LIED';
  const track = 14;
  let tw = 0;
  for (const ch of title) tw += tctx.measureText(ch).width + track;
  let tx = 1024 - tw / 2;
  for (const ch of title) {
    const w = tctx.measureText(ch).width;
    tctx.fillText(ch, tx + w / 2, 210);
    tx += w + track;
  }
  tctx.fillStyle = 'rgba(232,36,24,0.95)';
  tctx.fillRect(1024 - 70, 318, 140, 5);
  tctx.font = '500 52px "IBM Plex Sans", "Helvetica Neue", Arial, sans-serif';
  tctx.fillStyle = 'rgba(214,208,196,0.9)';
  tctx.fillText('PUNE  ·  11–13 AUGUST 2018', 1024, 400);
  const titleTex = new THREE.CanvasTexture(tc);
  titleTex.colorSpace = THREE.SRGBColorSpace;
  const titleMat = new THREE.MeshBasicMaterial({ map: titleTex, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
  titleMat.toneMapped = false;
  titleMat.color.setScalar(1.7); // compensate AgX shoulder + vignette so the title reads off-white, not grey
  const titlePlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.25), titleMat);
  titlePlane.renderOrder = 50;
  titlePlane.frustumCulled = false;
  group.add(titlePlane);
  disposables.push(titleTex, titleMat, titlePlane.geometry);

  // Dive keys: start where shot 01 ends, finish ~650 km above Pune looking slightly north-east (oblique)
  const DIVE: [number, number, number, number][] = [
    [1, 68, 22, 3.85],
    [40, 70, 20, 3.1],
    [120, 73.5, 15.0, 1.33],
    [192, 73.7, 15.6, 1.29],
  ];
  const sampleDive = (f: number): [number, number, number] => {
    let i = 0;
    while (i < DIVE.length - 2 && f > DIVE[i + 1][0]) i++;
    const [f0, lo0, la0, d0] = DIVE[i];
    const [f1, lo1, la1, d1] = DIVE[i + 1];
    const tt = smooth(f0, f1, f);
    // ease the distance in log space so the descent decelerates like a real lens dive
    const dl = Math.exp(Math.log(d0 - 0.98) + (Math.log(d1 - 0.98) - Math.log(d0 - 0.98)) * tt) + 0.98;
    return [lo0 + (lo1 - lo0) * tt, la0 + (la1 - la0) * tt, dl];
  };
  const poseDive = (f: number): Sc05CameraPose => {
    const [lon, lat, dist] = sampleDive(Math.max(1, f));
    const eye = lonLatToVec(lon, lat, dist);
    // look ahead toward Pune; as the camera gets close the gaze tilts to the horizon (oblique ISS view)
    const near = smooth(70, 150, f);
    const look = lonLatToVec(PUNE.lon + 0.6 * near, PUNE.lat + 2.2 * near, R * (1 - 0.68 * (1 - near)));
    return {
      position: [eye.x, eye.y, eye.z],
      target: [look.x, look.y, look.z],
      fov: 32 - 4 * near,
      focusDistance: eye.distanceTo(look),
      focusRange: 8,
      bokehScale: 0,
      lampPos: [-0.22, 1.24, -0.14],
      lampTarget: [0, 0, 0],
      lampIntensityMul: 0,
    };
  };
  const _fwd = new THREE.Vector3();
  const updateDive = (f: number, camera: THREE.Camera) => {
    // all 28 traces already drawn (aftermath), dimmed so the city lights carry the frame
    update(288);
    // traces dissolve as we descend: the city takes over the frame
    const arcsOn = 1 - smooth(40, 95, f);
    arcMats.forEach((m) => (m.uniforms.uFade.value = 0.3 * arcsOn));
    arcMeshes.forEach((m) => (m.visible = arcsOn > 0.01));
    landMats.forEach((m) => (m.uniforms.uT.value = 1));
    for (const l of labelDefs) (l.s.material as THREE.SpriteMaterial).opacity = 0;
    const [lon, lat, dist] = sampleDive(Math.max(1, f));
    setSunFromEye(lonLatToVec(lon, lat, dist));
    // camera-locked title plane, 1.0 unit ahead, scaled to ~62% of frame width
    const persp = camera as THREE.PerspectiveCamera;
    camera.getWorldDirection(_fwd);
    const dd = 0.5;
    const h = 2 * dd * Math.tan(((persp.fov || 30) * DEG) / 2);
    const w = h * (persp.aspect || 16 / 9);
    titlePlane.position.copy(camera.position).addScaledVector(_fwd, dd);
    titlePlane.quaternion.copy(camera.quaternion);
    // sit the title in the upper third, clear of the Mumbai-Pune light cluster
    titlePlane.translateY(h * 0.2);
    titlePlane.scale.setScalar(w * 0.62);
    titleMat.opacity = smooth(118, 150, f);
  };
  // ---- Shot 08: lower-third quote, verbatim UN S/2019/171 para. 113 ----
  const QUOTE = 'Then, in August 2018, about $13.5 million was withdrawn from Cosmos Bank in India in more than 14,000 simultaneous automatic teller machine (ATM) withdrawals in 28 countries as well as in additional transfers to an account belonging to a Hong Kong-based company using SWIFT.';
  const HI_START = QUOTE.indexOf('about $13.5 million');
  const HI_END = HI_START + 'about $13.5 million'.length;
  const qc = document.createElement('canvas');
  qc.width = 2048;
  qc.height = 640;
  const qctx = qc.getContext('2d')!;
  const qTex = new THREE.CanvasTexture(qc);
  qTex.colorSpace = THREE.SRGBColorSpace;
  const qMat = new THREE.MeshBasicMaterial({ map: qTex, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
  qMat.color.setScalar(1.6);
  const qPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.3125), qMat);
  qPlane.renderOrder = 51;
  qPlane.frustumCulled = false;
  qPlane.visible = false;
  group.add(qPlane);
  disposables.push(qTex, qMat, qPlane.geometry);
  let lastChars = -1;
  const drawQuote = (chars: number) => {
    if (chars === lastChars) return;
    lastChars = chars;
    qctx.clearRect(0, 0, 2048, 640);
    const g = qctx.createLinearGradient(0, 0, 0, 640);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.35, 'rgba(0,0,0,0.5)');
    g.addColorStop(1, 'rgba(0,0,0,0.62)');
    qctx.fillStyle = g;
    qctx.fillRect(0, 0, 2048, 640);
    qctx.font = 'italic 400 54px "Newsreader", Georgia, "Times New Roman", serif';
    qctx.textBaseline = 'alphabetic';
    // word-wrap the full quote once (so lines don't reflow while typing), then reveal by char count
    const words = QUOTE.split(' ');
    const lines: { text: string; start: number }[] = [];
    let line = '', start = 0, idx = 0;
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (qctx.measureText('“' + test).width > 1780 && line) {
        lines.push({ text: line, start });
        start = idx;
        line = w;
      } else line = test;
      idx += w.length + 1;
    }
    lines.push({ text: line, start });
    let y = 150;
    for (const ln of lines) {
      let x = 130;
      if (ln.start === 0) {
        qctx.fillStyle = 'rgba(236,232,223,0.95)';
        qctx.fillText('“', x - 30, y);
      }
      for (let i = 0; i < ln.text.length; i++) {
        const gi = ln.start + i;
        if (gi >= chars) break;
        const ch = ln.text[i];
        qctx.fillStyle = gi >= HI_START && gi < HI_END ? 'rgba(240,92,70,1)' : 'rgba(236,232,223,0.95)';
        qctx.fillText(ch, x, y);
        x += qctx.measureText(ch).width;
      }
      if (ln.start + ln.text.length <= chars && ln === lines[lines.length - 1]) qctx.fillText('”', x, y);
      y += 72;
    }
    qctx.font = '500 34px "IBM Plex Sans", "Helvetica Neue", Arial, sans-serif';
    qctx.fillStyle = `rgba(196,190,178,${chars >= QUOTE.length ? 0.9 : 0})`;
    qctx.fillText('UN SECURITY COUNCIL PANEL OF EXPERTS  ·  S/2019/171, PARA. 113  ·  5 MARCH 2019', 130, y + 22);
    qTex.needsUpdate = true;
  };
  const QKEYS: [number, number, number, number][] = [
    [1, 73.7, 15.6, 1.29],
    [110, 70, 18, 2.4],
    [192, 64, 24, 3.7],
  ];
  const sampleQ = (f: number): [number, number, number] => {
    let i = 0;
    while (i < QKEYS.length - 2 && f > QKEYS[i + 1][0]) i++;
    const [f0, lo0, la0, d0] = QKEYS[i];
    const [f1, lo1, la1, d1] = QKEYS[i + 1];
    const tt = smooth(f0, f1, f);
    const dl = Math.exp(Math.log(d0 - 0.98) + (Math.log(d1 - 0.98) - Math.log(d0 - 0.98)) * tt) + 0.98;
    return [lo0 + (lo1 - lo0) * tt, la0 + (la1 - la0) * tt, dl];
  };
  const poseQuote = (f: number): Sc05CameraPose => {
    const [lon, lat, dist] = sampleQ(Math.max(1, f));
    const eye = lonLatToVec(lon, lat, dist);
    const far = smooth(40, 150, f);
    // close: oblique over Pune; far: globe sits high so the lower third stays over black space
    const look = lonLatToVec(PUNE.lon + 0.6 * (1 - far), PUNE.lat + 2.2 * (1 - far) - 24 * far, R * (1 - 0.68 * far));
    return {
      position: [eye.x, eye.y, eye.z], target: [look.x, look.y, look.z], fov: 28 + 6 * far,
      focusDistance: eye.distanceTo(look), focusRange: 8, bokehScale: 0,
      lampPos: [-0.22, 1.24, -0.14], lampTarget: [0, 0, 0], lampIntensityMul: 0,
    };
  };
  const updateQuote = (f: number, camera: THREE.Camera) => {
    update(288); // aftermath: all 28 traces drawn
    const traces = smooth(30, 110, f);
    arcMats.forEach((m) => (m.uniforms.uFade.value = 0.06 + 0.4 * traces));
    arcMeshes.forEach((m) => (m.visible = traces > 0.02));
    landMats.forEach((m) => (m.uniforms.uT.value = 1));
    for (const l of labelDefs) (l.s.material as THREE.SpriteMaterial).opacity = 0;
    titleMat.opacity = 0;
    const [lon, lat, dist] = sampleQ(Math.max(1, f));
    setSunFromEye(lonLatToVec(lon, lat, dist));
    const chars = Math.round(QUOTE.length * smooth(24, 150, f));
    drawQuote(chars);
    const persp = camera as THREE.PerspectiveCamera;
    camera.getWorldDirection(_fwd);
    const dd = 0.5;
    const h = 2 * dd * Math.tan(((persp.fov || 30) * DEG) / 2);
    const w = h * (persp.aspect || 16 / 9);
    qPlane.visible = true;
    qPlane.position.copy(camera.position).addScaledVector(_fwd, dd);
    qPlane.quaternion.copy(camera.quaternion);
    qPlane.scale.setScalar(w * 0.86);
    qPlane.translateY(-h * 0.24); // keeps the attribution line inside title-safe
    qMat.opacity = smooth(14, 30, f);
  };

  const hideTitle = () => {
    qPlane.visible = false;
    titleMat.opacity = 0;
    arcMeshes.forEach((m) => (m.visible = true));
  };

  return {
    group,
    update: (f: number) => { hideTitle(); update(f); },
    pose,
    updateDive: (f: number, cam: THREE.Camera) => { qPlane.visible = false; updateDive(f, cam); },
    poseDive,
    updateQuote,
    poseQuote,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
