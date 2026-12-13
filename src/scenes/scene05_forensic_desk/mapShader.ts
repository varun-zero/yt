import * as THREE from 'three';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import countries50m from 'world-atlas/countries-50m.json';
import type { Sc05MapSpreadState } from './timeline';

// Map geographic extent cropped cleanly to exclude empty Antarctica so all 28 countries read crisply
const LON_MIN = -168;
const LON_MAX = 178;
const LON_SPAN = LON_MAX - LON_MIN; // 346 deg
const LAT_MIN = -56;
const LAT_MAX = 78;
const LAT_SPAN = LAT_MAX - LAT_MIN; // 134 deg

// Natural Earth ISO 3166-1 numeric country IDs
const ID_INDIA = '356';
const ID_CANADA = '124';
const ID_UK = '826';
const ID_RUSSIA = '643';
const ID_HONG_KONG = '344';

// Remaining 23 affected countries completing the 28-country global cash-out blitz
const WAVE_1_IDS = new Set([
  '840', // USA
  '784', // UAE
  '682', // Saudi Arabia
  '792', // Turkey
  '276', // Germany
  '250', // France
  '724', // Spain
  '380', // Italy
]);

const WAVE_2_IDS = new Set([
  '616', // Poland
  '528', // Netherlands
  '056', // Belgium
  '756', // Switzerland
  '040', // Austria
  '752', // Sweden
  '578', // Norway
  '036', // Australia
]);

const WAVE_3_IDS = new Set([
  '392', // Japan
  '410', // South Korea
  '764', // Thailand
  '702', // Singapore
  '458', // Malaysia
  '360', // Indonesia
  '608', // Philippines
]);

export function lonLatToUv(lon: number, lat: number): [number, number] {
  return [(lon - LON_MIN) / LON_SPAN, (lat - LAT_MIN) / LAT_SPAN];
}

function lonLatToCanvas(lon: number, lat: number, w: number, h: number): [number, number] {
  const [u, v] = lonLatToUv(lon, lat);
  return [u * w, (1 - v) * h];
}

type Ring = number[][];
type PolygonCoords = Ring[];
type MultiPolygonCoords = PolygonCoords[];

interface CountryFeature {
  id?: string | number;
  properties?: { name?: string };
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: PolygonCoords | MultiPolygonCoords;
  };
}

/**
 * Draws a GeoJSON Polygon/MultiPolygon ring cleanly without antimeridian wrap-around artifacts.
 */
function traceRing(ctx: CanvasRenderingContext2D, ring: Ring, w: number, h: number): void {
  if (ring.length < 3) return;

  // Detect antimeridian-crossing continental polygons (e.g. mainland Russia's Chukotka peninsula
  // which steps from +179.9 deg across to -179.9 deg). Instead of dropping mainland Russia,
  // unwrap western-hemisphere slivers belonging to an eastern-hemisphere ring cleanly to LON_MAX.
  let hasJump = false;
  let eastCount = 0;
  let westCount = 0;
  for (let i = 0; i < ring.length; i++) {
    if (ring[i][0] > 20) eastCount++;
    else if (ring[i][0] < -20) westCount++;
    if (i > 0 && Math.abs(ring[i][0] - ring[i - 1][0]) > 160) {
      hasJump = true;
    }
  }

  // Tiny island slivers straddling the antimeridian (e.g. Fiji) with balanced points can be skipped
  if (hasJump && eastCount < 20 && westCount < 20) return;

  const mapLon = (lon: number): number => {
    if (!hasJump) return lon;
    // Main ring is eastern-hemisphere (Russia): fold negative Chukotka coords to eastern boundary
    if (eastCount >= westCount && lon < -150) return LON_MAX;
    // Main ring is western-hemisphere (Alaska Aleutians): fold positive sliver to western boundary
    if (westCount > eastCount && lon > 150) return LON_MIN;
    return lon;
  };

  const [x0, y0] = lonLatToCanvas(mapLon(ring[0][0]), ring[0][1], w, h);
  ctx.moveTo(x0, y0);
  for (let i = 1; i < ring.length; i++) {
    const [x, y] = lonLatToCanvas(mapLon(ring[i][0]), ring[i][1], w, h);
    ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function traceFeature(ctx: CanvasRenderingContext2D, feat: CountryFeature, w: number, h: number): void {
  const geom = feat.geometry;
  if (!geom) return;
  if (geom.type === 'Polygon') {
    const poly = geom.coordinates as PolygonCoords;
    for (const ring of poly) traceRing(ctx, ring, w, h);
  } else if (geom.type === 'MultiPolygon') {
    const mpoly = geom.coordinates as MultiPolygonCoords;
    for (const poly of mpoly) {
      for (const ring of poly) traceRing(ctx, ring, w, h);
    }
  }
}

export interface BloodSpreadMapHandle {
  material: THREE.MeshStandardMaterial;
  update: (spread: Sc05MapSpreadState) => void;
  dispose: () => void;
}

interface BloodUniforms {
  uMaskA: { value: THREE.Texture };
  uMaskB: { value: THREE.Texture };
  uLabelTex: { value: THREE.Texture };
  uIndia: { value: number };
  uCanada: { value: number };
  uUk: { value: number };
  uRussia: { value: number };
  uHongKong: { value: number };
  uWave1: { value: number };
  uWave2: { value: number };
  uWave3: { value: number };
  uSeedIndia: { value: THREE.Vector2 };
  uSeedCanada: { value: THREE.Vector2 };
  uSeedUk: { value: THREE.Vector2 };
  uSeedRussia: { value: THREE.Vector2 };
  uSeedHk: { value: THREE.Vector2 };
}

/**
 * Generates:
 *  1) 3072x1740 matte archival cotton-rag Natural Earth world map texture
 *  2) Two 1536x870 channel-packed anti-aliased country mask textures (zero ID-interpolation seams!)
 *  3) Dynamic stamped ink label overlay (PUNE, CANADA, UK, RUSSIA, HONG KONG)
 *  4) Custom GLSL fBm liquid capillary blood-spread shader injected via onBeforeCompile into
 *     MeshStandardMaterial so it receives full real 3D warm desk-lamp shadows & wet-rim speculars.
 */
export function createBloodSpreadWorldMap(maxAniso: number): BloodSpreadMapHandle {
  const topology = countries50m as unknown as Topology<{ countries: GeometryCollection }>;
  const geo = feature(topology, topology.objects.countries) as unknown as {
    features: CountryFeature[];
  };
  const features = geo.features;

  // -------------------------------------------------------------------------
  // 1. Matte Archival World Map Base Albedo (3072 x 1740)
  // -------------------------------------------------------------------------
  const baseW = 3072;
  const baseH = 1740;
  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = baseW;
  baseCanvas.height = baseH;
  const bCtx = baseCanvas.getContext('2d')!;

  // Deep nocturnal charcoal-slate archival ocean (#0d1116)
  bCtx.fillStyle = '#0d1116';
  bCtx.fillRect(0, 0, baseW, baseH);

  // Subtle organic archival cotton-paper radial tone & fiber tooth
  const vig = bCtx.createRadialGradient(
    baseW * 0.5,
    baseH * 0.48,
    baseW * 0.14,
    baseW * 0.5,
    baseH * 0.5,
    baseW * 0.68,
  );
  vig.addColorStop(0, 'rgba(26, 31, 38, 0.24)');
  vig.addColorStop(1, 'rgba(5, 7, 10, 0.48)');
  bCtx.fillStyle = vig;
  bCtx.fillRect(0, 0, baseW, baseH);

  // Subtle deterministic paper grain speckles
  for (let i = 0; i < 6500; i++) {
    const sx = ((i * 7919) % baseW);
    const sy = ((i * 3571 + i * i * 13) % baseH);
    const alpha = 0.014 + ((i * 29) % 10) * 0.002;
    bCtx.fillStyle = i % 2 === 0 ? `rgba(218, 214, 206, ${alpha})` : `rgba(6, 8, 11, ${alpha})`;
    bCtx.fillRect(sx, sy, 2 + (i % 3), 1 + (i % 2));
  }

  // Subtle vintage archival graticule (every 30 deg lon, 20 deg lat)
  bCtx.strokeStyle = 'rgba(150, 160, 174, 0.09)';
  bCtx.lineWidth = 1.1;
  for (let lon = -150; lon <= 150; lon += 30) {
    const [x] = lonLatToCanvas(lon, 0, baseW, baseH);
    bCtx.beginPath();
    bCtx.moveTo(x, 42);
    bCtx.lineTo(x, baseH - 42);
    bCtx.stroke();
  }
  for (let lat = -40; lat <= 60; lat += 20) {
    const [, y] = lonLatToCanvas(0, lat, baseW, baseH);
    bCtx.beginPath();
    bCtx.moveTo(42, y);
    bCtx.lineTo(baseW - 42, y);
    bCtx.stroke();
  }

  // Subtle coastal halo under landmasses (dark-lit matte archival paper stock)
  bCtx.save();
  bCtx.beginPath();
  for (const f of features) traceFeature(bCtx, f, baseW, baseH);
  bCtx.strokeStyle = 'rgba(5, 7, 10, 0.78)';
  bCtx.lineWidth = 4.8;
  bCtx.stroke();
  bCtx.fillStyle = '#3d4147';
  bCtx.fill();
  bCtx.restore();

  // Subtle cotton-rag fiber weave across landmasses so multiplicative crimson ink shows authentic paper grain
  for (let i = 0; i < 4200; i++) {
    const fx = ((i * 6311 + 913) % baseW);
    const fy = ((i * 2909 + i * i * 7) % baseH);
    bCtx.fillStyle = i % 2 === 0 ? 'rgba(224, 218, 208, 0.026)' : 'rgba(6, 8, 10, 0.036)';
    bCtx.fillRect(fx, fy, 4 + (i % 5), 1);
  }

  // Crisp hairline country borders (#646a73)
  bCtx.save();
  bCtx.beginPath();
  for (const f of features) traceFeature(bCtx, f, baseW, baseH);
  bCtx.strokeStyle = '#646a73';
  bCtx.lineWidth = 1.35;
  bCtx.lineJoin = 'round';
  bCtx.stroke();
  bCtx.restore();

  // Quiet archival outer neatline border & subtle map corner index
  bCtx.strokeStyle = 'rgba(182, 178, 168, 0.28)';
  bCtx.lineWidth = 2.2;
  bCtx.strokeRect(32, 32, baseW - 64, baseH - 64);
  bCtx.strokeStyle = 'rgba(182, 178, 168, 0.14)';
  bCtx.lineWidth = 1.0;
  bCtx.strokeRect(42, 42, baseW - 84, baseH - 84);

  bCtx.fillStyle = 'rgba(196, 192, 182, 0.45)';
  bCtx.font = '600 18px "IBM Plex Mono", monospace';
  bCtx.fillText('WGS-84 ARCHIVAL REFERENCE · ATM SWITCH EXPOSURE', 60, baseH - 58);
  bCtx.textAlign = 'right';
  bCtx.fillText('11–13 AUG 2018 · 28 JURISDICTIONS', baseW - 60, baseH - 58);
  bCtx.textAlign = 'left';

  const baseMapTex = new THREE.CanvasTexture(baseCanvas);
  baseMapTex.colorSpace = THREE.SRGBColorSpace;
  baseMapTex.anisotropy = Math.min(8, maxAniso);
  baseMapTex.needsUpdate = true;

  // -------------------------------------------------------------------------
  // 2. Two Channel-Packed Anti-Aliased Country Mask Textures (1536 x 870)
  // -------------------------------------------------------------------------
  const maskW = 1536;
  const maskH = 870;
  const scratchCanvas = document.createElement('canvas');
  scratchCanvas.width = maskW;
  scratchCanvas.height = maskH;
  const scratchCtx = scratchCanvas.getContext('2d', { willReadFrequently: true })!;

  const renderChannelMask = (filterFn: (id: string) => boolean, extraHkDot = false): Uint8ClampedArray => {
    scratchCtx.clearRect(0, 0, maskW, maskH);
    scratchCtx.fillStyle = '#ffffff';
    scratchCtx.beginPath();
    for (const f of features) {
      const id = String(f.id ?? '').padStart(3, '0');
      if (filterFn(id)) {
        traceFeature(scratchCtx, f, maskW, maskH);
      }
    }
    scratchCtx.fill();

    if (extraHkDot) {
      const [hkx, hky] = lonLatToCanvas(114.16, 22.31, maskW, maskH);
      scratchCtx.beginPath();
      scratchCtx.arc(hkx, hky, 6.5, 0, Math.PI * 2);
      scratchCtx.fill();
    }
    return new Uint8ClampedArray(scratchCtx.getImageData(0, 0, maskW, maskH).data);
  };

  const chIndia = renderChannelMask((id) => id === ID_INDIA);
  const chCanada = renderChannelMask((id) => id === ID_CANADA);
  const chUk = renderChannelMask((id) => id === ID_UK);
  const chRussia = renderChannelMask((id) => id === ID_RUSSIA);

  const chHk = renderChannelMask((id) => id === ID_HONG_KONG, true);
  const chWave1 = renderChannelMask((id) => WAVE_1_IDS.has(id));
  const chWave2 = renderChannelMask((id) => WAVE_2_IDS.has(id));
  const chWave3 = renderChannelMask((id) => WAVE_3_IDS.has(id));

  const packRgbaMask = (
    rData: Uint8ClampedArray,
    gData: Uint8ClampedArray,
    bData: Uint8ClampedArray,
    aData: Uint8ClampedArray,
  ): THREE.DataTexture => {
    const out = new Uint8Array(maskW * maskH * 4);
    for (let y = 0; y < maskH; y++) {
      const srcY = maskH - 1 - y;
      for (let x = 0; x < maskW; x++) {
        const srcIdx = (srcY * maskW + x) * 4 + 3;
        const dstIdx = (y * maskW + x) * 4;
        out[dstIdx] = rData[srcIdx];
        out[dstIdx + 1] = gData[srcIdx];
        out[dstIdx + 2] = bData[srcIdx];
        out[dstIdx + 3] = aData[srcIdx];
      }
    }
    const tex = new THREE.DataTexture(out, maskW, maskH, THREE.RGBAFormat);
    tex.colorSpace = THREE.NoColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  };

  const maskTexA = packRgbaMask(chIndia, chCanada, chUk, chRussia);
  const maskTexB = packRgbaMask(chHk, chWave1, chWave2, chWave3);

  // -------------------------------------------------------------------------
  // 3. Minimal Archival Ink Labels Overlay (stamped cleanly as targets trigger)
  // -------------------------------------------------------------------------
  const labelW = 2048;
  const labelH = 1160;
  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = labelW;
  labelCanvas.height = labelH;
  const lCtx = labelCanvas.getContext('2d')!;

  const labelTex = new THREE.CanvasTexture(labelCanvas);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  labelTex.anisotropy = Math.min(8, maxAniso);

  let lastLabelKey = '';
  const redrawLabels = (spread: Sc05MapSpreadState) => {
    const k = [
      spread.india > 0.08 ? 1 : 0,
      spread.canada > 0.08 ? 1 : 0,
      spread.uk > 0.08 ? 1 : 0,
      spread.russia > 0.08 ? 1 : 0,
      spread.hongKong > 0.08 ? 1 : 0,
      spread.wave3 > 0.45 ? 1 : 0,
    ].join('');
    if (k === lastLabelKey) return;
    lastLabelKey = k;

    lCtx.clearRect(0, 0, labelW, labelH);

    const stampLabel = (text: string, lon: number, lat: number, dx: number, dy: number, pinDot = false) => {
      const [px, py] = lonLatToCanvas(lon, lat, labelW, labelH);
      if (pinDot) {
        lCtx.fillStyle = 'rgba(232, 224, 210, 0.90)';
        lCtx.beginPath();
        lCtx.arc(px, py, 3.6, 0, Math.PI * 2);
        lCtx.fill();
      }
      lCtx.font = '700 22px "IBM Plex Mono", monospace';
      lCtx.textAlign = 'center';
      lCtx.fillStyle = 'rgba(10, 11, 14, 0.78)';
      lCtx.fillText(text, px + dx + 1.5, py + dy + 1.5);
      lCtx.fillStyle = 'rgba(234, 228, 216, 0.92)';
      lCtx.fillText(text, px + dx, py + dy);
    };

    if (spread.india > 0.08) stampLabel('PUNE', 73.85, 18.52, -34, 34, true);
    if (spread.canada > 0.08) stampLabel('CANADA', -98.0, 56.5, 0, 0);
    if (spread.uk > 0.08) stampLabel('UK', -2.2, 54.0, -34, -14);
    if (spread.russia > 0.08) stampLabel('RUSSIA', 84.0, 62.0, 0, 0);
    if (spread.hongKong > 0.08) {
      const [hkx, hky] = lonLatToCanvas(114.16, 22.31, labelW, labelH);
      lCtx.strokeStyle = 'rgba(218, 206, 192, 0.65)';
      lCtx.lineWidth = 1.5;
      lCtx.beginPath();
      lCtx.moveTo(hkx + 12, hky);
      lCtx.lineTo(hkx + 36, hky + 6);
      lCtx.stroke();
      stampLabel('HONG KONG', 114.16, 22.31, 104, 14, true);
    }
    labelTex.needsUpdate = true;
  };

  // -------------------------------------------------------------------------
  // 4. Custom GLSL Blood-Spread Shader injected into MeshStandardMaterial
  // -------------------------------------------------------------------------
  const [indU, indV] = lonLatToUv(73.85, 18.52); // Pune
  const [canU, canV] = lonLatToUv(-79.38, 43.65); // Toronto
  const [ukU, ukV] = lonLatToUv(-0.12, 51.50); // London
  const [rusU, rusV] = lonLatToUv(37.61, 55.75); // Moscow
  const [hkU, hkV] = lonLatToUv(114.16, 22.31); // Hong Kong

  const uniforms: BloodUniforms = {
    uMaskA: { value: maskTexA },
    uMaskB: { value: maskTexB },
    uLabelTex: { value: labelTex },
    uIndia: { value: 0 },
    uCanada: { value: 0 },
    uUk: { value: 0 },
    uRussia: { value: 0 },
    uHongKong: { value: 0 },
    uWave1: { value: 0 },
    uWave2: { value: 0 },
    uWave3: { value: 0 },
    uSeedIndia: { value: new THREE.Vector2(indU, indV) },
    uSeedCanada: { value: new THREE.Vector2(canU, canV) },
    uSeedUk: { value: new THREE.Vector2(ukU, ukV) },
    uSeedRussia: { value: new THREE.Vector2(rusU, rusV) },
    uSeedHk: { value: new THREE.Vector2(hkU, hkV) },
  };

  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: baseMapTex,
    roughness: 0.88,
    metalness: 0.0,
  });
  material.userData.photoreal = false;
  material.userData.skipPaperTint = true;

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBloodUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvBloodUv = uv;');

    const glslHeader = /* glsl */ `
      varying vec2 vBloodUv;
      uniform sampler2D uMaskA;
      uniform sampler2D uMaskB;
      uniform sampler2D uLabelTex;
      uniform float uIndia;
      uniform float uCanada;
      uniform float uUk;
      uniform float uRussia;
      uniform float uHongKong;
      uniform float uWave1;
      uniform float uWave2;
      uniform float uWave3;
      uniform vec2 uSeedIndia;
      uniform vec2 uSeedCanada;
      uniform vec2 uSeedUk;
      uniform vec2 uSeedRussia;
      uniform vec2 uSeedHk;

      float bsHash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float bsNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(bsHash(i), bsHash(i + vec2(1.0, 0.0)), u.x),
          mix(bsHash(i + vec2(0.0, 1.0)), bsHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float bsFbm(vec2 p) {
        float val = 0.0;
        float amp = 0.52;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          val += amp * bsNoise(p);
          p = rot * p * 2.08 + vec2(13.7, 9.2);
          amp *= 0.48;
        }
        return val;
      }

      // Returns vec2(stainFill, wetEdgeRim) with organic capillary fBm tendrils
      vec2 evalBloodFront(vec2 uv, vec2 seed, float progress, float maxRad, float nCoarse, float nFine) {
        if (progress <= 0.001) return vec2(0.0);
        vec2 delta = (uv - seed) * vec2(1.765, 1.0);
        float dist = length(delta);
        float rad = progress * maxRad;
        float warp = (nCoarse - 0.48) * 0.075 + (nFine - 0.50) * 0.022;
        float dWarp = dist + warp;
        float edgeFeather = 0.016 + 0.012 * (1.0 - progress);
        float fill = 1.0 - smoothstep(rad - edgeFeather, rad + 0.004, dWarp);
        float wet = smoothstep(rad - 0.030, rad - 0.005, dWarp)
                  * (1.0 - smoothstep(rad - 0.003, rad + 0.012, dWarp))
                  * (1.0 - smoothstep(0.92, 1.0, progress) * 0.45);
        return vec2(fill, wet);
      }
    `;

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${glslHeader}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float bsWetRimTotal = 0.0;
        float bsStainTotal = 0.0;
        {
          vec4 mA = texture2D(uMaskA, vBloodUv);
          vec4 mB = texture2D(uMaskB, vBloodUv);

          float nCoarse = bsFbm(vBloodUv * vec2(28.0, 16.0));
          float nFine = bsFbm(vBloodUv * vec2(115.0, 66.0) + vec2(4.2, 1.9));
          float nVein = bsFbm(vBloodUv * vec2(58.0, 34.0) + vec2(nCoarse * 1.4, -nFine * 1.1));
          float paperFiber = bsNoise(vBloodUv * vec2(420.0, 240.0));

          // Target 1: India (originating from Pune)
          vec2 bInd = evalBloodFront(vBloodUv, uSeedIndia, uIndia, 0.24, nCoarse, nFine);
          // Target 2: Canada (originating from Toronto)
          vec2 bCan = evalBloodFront(vBloodUv, uSeedCanada, uCanada, 0.44, nCoarse, nFine);
          // Target 3: United Kingdom (originating from London)
          vec2 bUk  = evalBloodFront(vBloodUv, uSeedUk, uUk, 0.12, nCoarse, nFine);
          // Target 4: Russia (sweeping west -> east from Moscow across Siberia)
          vec2 bRus = evalBloodFront(vBloodUv, uSeedRussia, uRussia, 0.88, nCoarse, nFine);
          // Target 5: Hong Kong
          vec2 bHk  = evalBloodFront(vBloodUv, uSeedHk, uHongKong, 0.055, nCoarse, nFine);

          // Target 6: 23-country wave across USA (incl. Alaska), Europe, Middle East, Asia-Pacific & Australia
          vec2 bW1a = evalBloodFront(vBloodUv, vec2(0.24, 0.70), uWave1, 0.48, nCoarse, nFine);
          vec2 bW1b = evalBloodFront(vBloodUv, vec2(0.51, 0.76), uWave1, 0.24, nCoarse, nFine);
          vec2 bW1c = evalBloodFront(vBloodUv, vec2(0.64, 0.60), uWave1, 0.19, nCoarse, nFine);
          vec2 bW1  = max(bW1a, max(bW1b, bW1c));

          vec2 bW2a = evalBloodFront(vBloodUv, vec2(0.53, 0.84), uWave2, 0.24, nCoarse, nFine);
          vec2 bW2b = evalBloodFront(vBloodUv, vec2(0.88, 0.24), uWave2, 0.26, nCoarse, nFine);
          vec2 bW2  = max(bW2a, bW2b);

          vec2 bW3a = evalBloodFront(vBloodUv, vec2(0.85, 0.66), uWave3, 0.20, nCoarse, nFine);
          vec2 bW3b = evalBloodFront(vBloodUv, vec2(0.79, 0.48), uWave3, 0.26, nCoarse, nFine);
          vec2 bW3  = max(bW3a, bW3b);

          float fillSum = 0.0;
          fillSum = max(fillSum, bInd.x * mA.r);
          fillSum = max(fillSum, bCan.x * mA.g);
          fillSum = max(fillSum, bUk.x  * mA.b);
          fillSum = max(fillSum, bRus.x * mA.a);
          fillSum = max(fillSum, bHk.x  * mB.r);
          fillSum = max(fillSum, bW1.x  * mB.g);
          fillSum = max(fillSum, bW2.x  * mB.b);
          fillSum = max(fillSum, bW3.x  * mB.a);

          // Localized arterial crimson ink blot + subtle capillary ink ring around Hong Kong (ZERO neon glow)
          vec2 hkDelta = (vBloodUv - uSeedHk) * vec2(1.765, 1.0);
          float hkRad = length(hkDelta);
          float hkDist = hkRad + (nCoarse - 0.5) * 0.010 + (nFine - 0.5) * 0.004;
          float hkReveal = smoothstep(0.05, 0.85, uHongKong);
          float hkBlot = smoothstep(0.016, 0.003, hkDist) * hkReveal * 0.94;
          float hkRingR = mix(0.012, 0.026, smoothstep(0.10, 0.95, uHongKong));
          float hkRingDist = abs(hkRad + (nFine - 0.5) * 0.0035 - hkRingR);
          float hkRing = (1.0 - smoothstep(0.0012, 0.0044, hkRingDist)) * hkReveal * 0.80;
          fillSum = max(fillSum, max(hkBlot, hkRing));

          float wetSum = 0.0;
          wetSum = max(wetSum, bInd.y * mA.r);
          wetSum = max(wetSum, bCan.y * mA.g);
          wetSum = max(wetSum, bUk.y  * mA.b);
          wetSum = max(wetSum, bRus.y * mA.a);
          wetSum = max(wetSum, bHk.y  * mB.r);
          wetSum = max(wetSum, bW1.y  * mB.g);
          wetSum = max(wetSum, bW2.y  * mB.b);
          wetSum = max(wetSum, bW3.y  * mB.a);
          wetSum = max(wetSum, hkRing * 0.35);

          bsStainTotal = clamp(fillSum, 0.0, 1.0);
          bsWetRimTotal = clamp(wetSum, 0.0, 1.0);

          // Deep arterial oxblood crimson ink (#6E0C0A -> #9B1410 calibrated under warm 2900K + AgX)
          // Multiplicatively soaked into the matte paper grain, graticule & hairline borders (ZERO neon glow)
          float paperLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          float paperGrain = clamp((paperLuma / 0.052) * (0.84 + 0.30 * paperFiber), 0.44, 1.24);
          float blotch = smoothstep(0.18, 0.82, nVein);
          vec3 crimsonDeep = vec3(0.064, 0.0014, 0.0012); // deep #6E0C0A oxblood under 2900K lamp + AgX
          vec3 crimsonRich = vec3(0.168, 0.0032, 0.0024); // rich #9B1410 arterial crimson under 2900K lamp + AgX
          vec3 wetRimDark  = vec3(0.028, 0.0006, 0.0006);

          vec3 inkPigment = mix(crimsonDeep, crimsonRich, 0.34 + 0.56 * blotch);
          inkPigment = mix(inkPigment, wetRimDark, bsWetRimTotal * 0.82);

          // Multiplicative ink absorption into paper substrate so underlying grain & borders remain crisp
          vec3 soakedPaper = inkPigment * paperGrain;
          vec3 mulBlend = diffuseColor.rgb * mix(vec3(1.0), vec3(0.32, 0.04, 0.035), bsStainTotal);
          vec3 finalStained = mix(mulBlend, soakedPaper, 0.88);
          diffuseColor.rgb = mix(diffuseColor.rgb, finalStained, bsStainTotal * 0.96);

          vec4 lbl = texture2D(uLabelTex, vBloodUv);
          diffuseColor.rgb = mix(diffuseColor.rgb, lbl.rgb, lbl.a);
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.68, bsStainTotal * 0.34);
        roughnessFactor = mix(roughnessFactor, 0.34, bsWetRimTotal * 0.90);`,
      );
  };

  material.customProgramCacheKey = () => 'sc05_blood_spread_map_v4';

  const update = (spread: Sc05MapSpreadState) => {
    uniforms.uIndia.value = spread.india;
    uniforms.uCanada.value = spread.canada;
    uniforms.uUk.value = spread.uk;
    uniforms.uRussia.value = spread.russia;
    uniforms.uHongKong.value = spread.hongKong;
    uniforms.uWave1.value = spread.wave1;
    uniforms.uWave2.value = spread.wave2;
    uniforms.uWave3.value = spread.wave3;
    redrawLabels(spread);
  };

  const dispose = () => {
    baseMapTex.dispose();
    maskTexA.dispose();
    maskTexB.dispose();
    labelTex.dispose();
    material.dispose();
  };

  return { material, update, dispose };
}
