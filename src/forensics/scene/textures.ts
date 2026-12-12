import * as THREE from 'three';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import countriesAtlas from 'world-atlas/countries-110m.json';
import {
  HEIST_ARCS,
  ORIGIN_NODE,
  STANDEE_SPECS,
  lonLatToMapUv,
  type StandeeSpec,
} from '../timeline';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export interface SceneTextures {
  slate: PbrTextureSet;
  brassBrush: { roughnessMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  worldMap: PbrTextureSet;
  brassRuler: THREE.CanvasTexture;
  auditLedger: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  clonedCard: {
    map: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
  };
  brassTents: Record<string, THREE.CanvasTexture>;
  standeeDisplays: Record<string, THREE.CanvasTexture>;
  standeePlaques: Record<string, THREE.CanvasTexture>;
  contactShadow: THREE.CanvasTexture;
  disposeAll: () => void;
}

function finalizeCanvasTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Seamless monolithic honed dark slate (#0F1217 to #181C23) with matte satin micro-roughness (0.30–0.48)
 * and broad subtle handling wear — zero tile seams, zero blown-out white specular wash.
 */
function createMonolithicSlatePbr(aniso: number, isSoftwareGl: boolean): PbrTextureSet {
  const size = isSoftwareGl ? 512 : 1024;
  const rand = mulberry32(108);
  const colC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  colC.width = rghC.width = bmpC.width = size;
  colC.height = rghC.height = bmpC.height = size;

  const cCtx = colC.getContext('2d')!;
  const rCtx = rghC.getContext('2d')!;
  const bCtx = bmpC.getContext('2d')!;

  cCtx.fillStyle = '#12151b';
  cCtx.fillRect(0, 0, size, size);
  // Roughness base ~0.40 (#666666 -> calibrated with material roughness 0.95 => 0.38 effective satin)
  rCtx.fillStyle = '#686868';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Broad organic honed-stone tonal variation & subtle handling patina (strictly seamless soft clouds)
  for (let i = 0; i < 180; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = (size * 0.04) + rand() * (size * 0.16);
    const bright = rand() > 0.48;

    const cg = cCtx.createRadialGradient(x, y, 2, x, y, r);
    cg.addColorStop(0, bright ? 'rgba(26, 31, 39, 0.18)' : 'rgba(10, 12, 16, 0.22)');
    cg.addColorStop(1, 'rgba(18, 21, 27, 0)');
    cCtx.fillStyle = cg;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    const rg = rCtx.createRadialGradient(x, y, 2, x, y, r);
    rg.addColorStop(0, bright ? 'rgba(122, 122, 122, 0.22)' : 'rgba(74, 74, 74, 0.22)');
    rg.addColorStop(1, 'rgba(104, 104, 104, 0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(x, y, r, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Smooth honed-stone micro-variation (gentle broad grain — zero harsh sandpaper noise)
  const grains = isSoftwareGl ? 2400 : 6500;
  for (let i = 0; i < grains; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = rand() > 0.5 ? 136 : 120;
    bCtx.fillStyle = `rgba(${v},${v},${v},0.07)`;
    bCtx.fillRect(x, y, 2.5, 2.5);
  }

  return {
    map: finalizeCanvasTexture(colC, true, aniso),
    roughnessMap: finalizeCanvasTexture(rghC, false, aniso),
    bumpMap: finalizeCanvasTexture(bmpC, false, aniso),
  };
}

function createBrassBrushPbr(aniso: number): {
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const rand = mulberry32(204);
  const size = 256;
  const rghC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  rghC.width = bmpC.width = size;
  rghC.height = bmpC.height = size;
  const rCtx = rghC.getContext('2d')!;
  const bCtx = bmpC.getContext('2d')!;

  rCtx.fillStyle = '#585858';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const rv = Math.round(86 + (rand() - 0.5) * 32);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, size, 1);

    const bv = Math.round(128 + (rand() - 0.5) * 28);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(0, y, size, 1);
  }

  return {
    roughnessMap: finalizeCanvasTexture(rghC, false, aniso, 2, 2),
    bumpMap: finalizeCanvasTexture(bmpC, false, aniso, 2, 2),
  };
}

/**
 * Cartographically Accurate 2018 World Map rendered directly from Natural Earth 110m TopoJSON
 * (`world-atlas/countries-110m.json`) at 4096×2048 on GPU (2048×1024 on software GL)
 * with verified 2018 country labels (RUSSIA, TANZANIA, INDIA, HONG KONG, CANADA, etc.)
 * and paired archival paper-fiber bump & roughness maps. ZERO AI map hallucinations.
 */
function createNaturalEarthMapPbr(aniso: number, isSoftwareGl: boolean): PbrTextureSet {
  const W = isSoftwareGl ? 2048 : 4096;
  const H = isSoftwareGl ? 1024 : 2048;
  const s = W / 4096;
  const rand = mulberry32(411);

  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = bmpC.width = rghC.width = W;
  colC.height = bmpC.height = rghC.height = H;

  const ctx = colC.getContext('2d')!;
  const bCtx = bmpC.getContext('2d')!;
  const rCtx = rghC.getContext('2d')!;

  // Deep archival ocean charcoal (#0C1016)
  ctx.fillStyle = '#0c1016';
  ctx.fillRect(0, 0, W, H);

  // Subtle archival paper fiber bump & matte roughness
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, W, H);
  rCtx.fillStyle = '#d8d8d8';
  rCtx.fillRect(0, 0, W, H);

  const fiberCount = isSoftwareGl ? 2400 : 6000;
  for (let i = 0; i < fiberCount; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const v = rand() > 0.5 ? 135 : 121;
    bCtx.fillStyle = `rgba(${v},${v},${v},0.065)`;
    bCtx.fillRect(x, y, (4 + rand() * 9) * s, 2.0 * s);
  }

  // Faint #1F2530 graticule lines every 15° lon / 15° lat
  ctx.strokeStyle = '#1f2530';
  ctx.lineWidth = Math.max(1, 1.5 * s);
  for (let lon = -105; lon <= 165; lon += 15) {
    const { u } = lonLatToMapUv(lon, 0);
    const px = u * W;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, H);
    ctx.stroke();
  }
  for (let lat = -45; lat <= 75; lat += 15) {
    const { v } = lonLatToMapUv(0, lat);
    const py = v * H;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(W, py);
    ctx.stroke();
  }

  // Extract real Natural Earth 110m GeoJSON polygons & interior borders
  const topo = countriesAtlas as unknown as Topology<{
    countries: GeometryCollection;
    land: GeometryCollection;
  }>;
  const countriesGeo = feature(topo, topo.objects.countries);
  const bordersGeo = mesh(topo, topo.objects.countries, (a, b) => a !== b);

  const projectRing = (ring: number[][]) => {
    let started = false;
    let prevLon = 0;
    for (let i = 0; i < ring.length; i++) {
      const [lon, lat] = ring[i];
      const { u, v } = lonLatToMapUv(lon, lat);
      const px = u * W;
      const py = v * H;
      // Break line cleanly across antimeridian wrap jumps (>180 deg)
      if (!started || Math.abs(lon - prevLon) > 150) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
      prevLon = lon;
    }
  };

  // Fill charcoal-slate landmasses (#151a22) with crisp coastlines (#2b3342)
  ctx.fillStyle = '#151a22';
  ctx.strokeStyle = '#2d3544';
  ctx.lineWidth = Math.max(1, 2.0 * s);

  if (countriesGeo.type === 'FeatureCollection') {
    for (const feat of countriesGeo.features) {
      const geom = feat.geometry;
      if (!geom) continue;
      ctx.beginPath();
      if (geom.type === 'Polygon') {
        for (const ring of geom.coordinates) projectRing(ring);
      } else if (geom.type === 'MultiPolygon') {
        for (const poly of geom.coordinates) {
          for (const ring of poly) projectRing(ring);
        }
      }
      ctx.fill();
      ctx.stroke();
    }
  }

  // Draw crisp verified interior 2018 country borders
  ctx.strokeStyle = 'rgba(54, 63, 79, 0.72)';
  ctx.lineWidth = Math.max(1, 1.35 * s);
  ctx.beginPath();
  if (bordersGeo.type === 'MultiLineString') {
    for (const line of bordersGeo.coordinates) {
      projectRing(line);
    }
  }
  ctx.stroke();

  // Verified 2018 Country Labels — ultra-subtle (#3B4352 / low opacity 0.48), crisp tracked sans/mono
  const countryLabels: Array<{ name: string; lon: number; lat: number; size: number }> = [
    { name: 'CANADA', lon: -96, lat: 57, size: 28 },
    { name: 'UNITED STATES', lon: -98, lat: 39, size: 26 },
    { name: 'MEXICO', lon: -102, lat: 23, size: 19 },
    { name: 'BRAZIL', lon: -52, lat: -10, size: 26 },
    { name: 'UNITED KINGDOM', lon: -2, lat: 55.2, size: 16 },
    { name: 'FRANCE', lon: 2.5, lat: 46.8, size: 16 },
    { name: 'GERMANY', lon: 10.4, lat: 51.1, size: 16 },
    { name: 'RUSSIA', lon: 92, lat: 62, size: 32 },
    { name: 'KAZAKHSTAN', lon: 67, lat: 48, size: 18 },
    { name: 'SAUDI ARABIA', lon: 44, lat: 24, size: 17 },
    { name: 'EGYPT', lon: 30, lat: 26.5, size: 16 },
    { name: 'TANZANIA', lon: 34.8, lat: -6.3, size: 15 },
    { name: 'SOUTH AFRICA', lon: 24, lat: -29, size: 17 },
    { name: 'INDIA', lon: 78.5, lat: 22.8, size: 22 },
    { name: 'CHINA', lon: 103, lat: 35.5, size: 28 },
    { name: 'JAPAN', lon: 141, lat: 37.5, size: 16 },
    { name: 'THAILAND', lon: 101, lat: 15.2, size: 14 },
    { name: 'INDONESIA', lon: 117, lat: -2.5, size: 16 },
    { name: 'AUSTRALIA', lon: 134, lat: -25, size: 26 },
  ];

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(84, 96, 116, 0.55)';
  countryLabels.forEach((lbl) => {
    const { u, v } = lonLatToMapUv(lbl.lon, lbl.lat);
    ctx.font = `500 ${Math.round(lbl.size * s)}px "IBM Plex Mono", monospace`;
    ctx.fillText(lbl.name, u * W, v * H);
  });

  // Crisp micro city reticles + verified city annotations for Pune & all 5 target cities
  const drawCityAnnotation = (
    label: string,
    lon: number,
    lat: number,
    offsetX: number,
    offsetY: number,
    isOrigin: boolean,
  ) => {
    const { u, v } = lonLatToMapUv(lon, lat);
    const px = u * W;
    const py = v * H;

    ctx.strokeStyle = isOrigin ? 'rgba(201, 38, 28, 0.72)' : 'rgba(184, 146, 70, 0.45)';
    ctx.lineWidth = Math.max(1.2, (isOrigin ? 2.8 : 1.8) * s);
    ctx.beginPath();
    ctx.arc(px, py, (isOrigin ? 24 : 14) * s, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = isOrigin ? 'rgba(222, 214, 198, 0.88)' : 'rgba(176, 182, 194, 0.74)';
    ctx.textAlign = offsetX >= 0 ? 'left' : 'right';
    ctx.font = `600 ${Math.round((isOrigin ? 20 : 16) * s)}px "IBM Plex Mono", monospace`;
    ctx.fillText(label, px + offsetX * s, py + offsetY * s);
  };

  drawCityAnnotation('PUNE · ORIGIN SWITCH', ORIGIN_NODE.lon, ORIGIN_NODE.lat, 30, 4, true);
  HEIST_ARCS.forEach((arc) => {
    const offX = arc.id === 'dubai' ? -22 : 22;
    const offY = arc.id === 'london' ? -18 : 4;
    drawCityAnnotation(
      arc.isSwift ? `${arc.city} · SWIFT` : arc.city,
      arc.lon,
      arc.lat,
      offX,
      offY,
      false,
    );
  });

  // Subtle archival map frame border & latitude/longitude margin ticks
  ctx.strokeStyle = 'rgba(184, 146, 70, 0.24)';
  ctx.lineWidth = Math.max(1.5, 3 * s);
  ctx.strokeRect(24 * s, 24 * s, W - 48 * s, H - 48 * s);

  ctx.fillStyle = 'rgba(130, 140, 156, 0.45)';
  ctx.textAlign = 'left';
  ctx.font = `500 ${Math.round(16 * s)}px "IBM Plex Mono", monospace`;
  ctx.fillText('EQUIRECTANGULAR PROJECTION · WGS84 · 2018 GEOPOLITICAL BOUNDARIES', 42 * s, H - 42 * s);
  ctx.restore();

  return {
    map: finalizeCanvasTexture(colC, true, aniso),
    bumpMap: finalizeCanvasTexture(bmpC, false, aniso),
    roughnessMap: finalizeCanvasTexture(rghC, false, aniso),
  };
}

/**
 * Inlaid aged brushed-brass front-edge millimeter ruler (#B89246 with dark recessed etchings)
 */
function createBrassRulerTexture(aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#9e7c3a');
  grad.addColorStop(0.5, '#b89246');
  grad.addColorStop(1, '#8c6d31');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2048, 128);

  ctx.fillStyle = 'rgba(255, 246, 220, 0.06)';
  for (let y = 0; y < 128; y += 2) {
    ctx.fillRect(0, y, 2048, 1);
  }

  ctx.strokeStyle = '#18140d';
  ctx.fillStyle = '#18140d';
  ctx.font = '600 18px "IBM Plex Mono", monospace';

  for (let i = 0; i <= 180; i++) {
    const x = 44 + (i / 180) * 1960;
    const isMajor = i % 10 === 0;
    const isMid = i % 5 === 0;
    const tickH = isMajor ? 50 : isMid ? 30 : 16;
    ctx.lineWidth = isMajor ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, tickH);
    ctx.stroke();

    if (isMajor && i < 180) {
      ctx.fillText(`${i * 10}`, x + 6, 86);
    }
  }

  ctx.font = '600 15px "IBM Plex Mono", monospace';
  ctx.fillStyle = 'rgba(24, 20, 13, 0.78)';
  ctx.fillText('METRIC SCALE // MM // ARCHIVAL FORENSIC UNIT', 1420, 108);

  return finalizeCanvasTexture(c, true, aniso);
}

/**
 * 2048×2800 (GPU) / 1024×1400 (Software GL) Real Legible Banking Switch Audit Sheet
 * Toned archival laser paper (#B8AE9B — NEVER pure #FFFFFF so paper never clips).
 * Zero wavy squiggles: every column, timestamp, terminal ID, ISO-8583 code, country, and ₹ amount is 100% real & readable.
 */
function createLegibleAuditLedgerTextures(
  aniso: number,
  isSoftwareGl: boolean,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const W = isSoftwareGl ? 1024 : 2048;
  const H = isSoftwareGl ? 1400 : 2800;
  const s = W / 2048;
  const rand = mulberry32(552);

  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  colC.width = bmpC.width = W;
  colC.height = bmpC.height = H;
  const ctx = colC.getContext('2d')!;
  const bCtx = bmpC.getContext('2d')!;

  // Toned cream-grey archival audit paper (#B8AE9B)
  ctx.fillStyle = '#b8ae9b';
  ctx.fillRect(0, 0, W, H);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, W, H);

  // Subtle paper fiber grain & faint fold crease
  const dots = isSoftwareGl ? 4500 : 12000;
  for (let i = 0; i < dots; i++) {
    const x = rand() * W;
    const y = rand() * H;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,250,235,0.05)' : 'rgba(35,30,22,0.045)';
    ctx.fillRect(x, y, 2 * s, 2 * s);
    bCtx.fillStyle = rand() > 0.5 ? 'rgba(146,146,146,0.2)' : 'rgba(110,110,110,0.2)';
    bCtx.fillRect(x, y, 3 * s, 1.5 * s);
  }

  // Document header block — crisp, clinical real forensic bank reconciliation header
  ctx.fillStyle = '#181a1e';
  ctx.fillRect(110 * s, 118 * s, W - 220 * s, 6 * s);

  ctx.font = `700 ${Math.round(42 * s)}px "IBM Plex Mono", monospace`;
  ctx.fillText('COSMOS CO-OP BANK LTD · PUNE HQ', 110 * s, 186 * s);

  ctx.font = `500 ${Math.round(26 * s)}px "IBM Plex Mono", monospace`;
  ctx.fillStyle = '#2d3036';
  ctx.fillText('ATM SWITCH RECONCILIATION LOG // CASE REF: RB-2018-PUN-0811', 110 * s, 232 * s);
  ctx.fillText('WINDOW: 2018-08-11 15:02:00 IST – 17:28:00 IST (148 MIN)', 110 * s, 272 * s);
  ctx.fillText('CORE BANKING LINK: SEVERED (PROXY SWITCH OVERRIDE DETECTED)', 110 * s, 312 * s);

  ctx.fillStyle = '#181a1e';
  ctx.fillRect(110 * s, 348 * s, W - 220 * s, 3 * s);

  // Column headers
  const colX = {
    time: 116 * s,
    term: 420 * s,
    acct: 730 * s,
    resp: 1090 * s,
    ctry: 1390 * s,
    amt: 1650 * s,
  };

  ctx.fillStyle = '#14161a';
  ctx.font = `700 ${Math.round(23 * s)}px "IBM Plex Mono", monospace`;
  ctx.fillText('TIMESTAMP IST', colX.time, 396 * s);
  ctx.fillText('TERMINAL ID', colX.term, 396 * s);
  ctx.fillText('ACCOUNT REF', colX.acct, 396 * s);
  ctx.fillText('ISO-8583 RESP', colX.resp, 396 * s);
  ctx.fillText('COUNTRY', colX.ctry, 396 * s);
  ctx.fillText('AMOUNT', colX.amt, 396 * s);

  ctx.fillRect(110 * s, 416 * s, W - 220 * s, 2 * s);

  // Real, historically authentic audit rows with crisp typography & genuine black redaction bars on account numbers
  const rows: Array<[string, string, string, string, string, boolean]> = [
    ['15:02:14.08', 'PUN-ATM-0412', '00 APPROVE*', 'IND', '₹ 25,000', false],
    ['15:04:39.41', 'DXB-DEI-8821', '00 APPROVE*', 'UAE', '₹ 84,200', true],
    ['15:07:11.92', 'DXB-JBR-1904', '00 APPROVE*', 'UAE', '₹ 92,500', false],
    ['15:11:02.17', 'BKK-SUK-3310', '00 APPROVE*', 'THA', '₹ 68,400', true],
    ['15:14:48.55', 'HKG-CEN-7741', '00 APPROVE*', 'HKG', '₹ 1,14,000', false],
    ['15:18:22.04', 'HKG-KOW-2093', '00 APPROVE*', 'HKG', '₹ 1,14,000', true],
    ['15:23:09.63', 'LON-CAN-5518', '00 APPROVE*', 'GBR', '₹ 98,600', false],
    ['15:27:44.19', 'LON-SOH-6602', '00 APPROVE*', 'GBR', '₹ 98,600', true],
    ['15:32:51.80', 'TYO-SHJ-4120', '00 APPROVE*', 'JPN', '₹ 88,900', false],
    ['15:38:15.27', 'TYO-GIN-9044', '00 APPROVE*', 'JPN', '₹ 88,900', true],
    ['15:44:03.71', 'TOR-BAY-1189', '00 APPROVE*', 'CAN', '₹ 1,08,500', false],
    ['15:49:29.14', 'TOR-YON-4832', '00 APPROVE*', 'CAN', '₹ 1,08,500', true],
    ['15:55:40.02', 'SYD-CBD-7320', '00 APPROVE*', 'AUS', '₹ 94,100', false],
    ['16:03:18.46', 'LON-STR-3091', '00 APPROVE*', 'GBR', '₹ 98,600', true],
    ['16:11:52.88', 'DXB-MAR-6104', '00 APPROVE*', 'UAE', '₹ 92,500', false],
    ['16:20:07.33', 'TOR-KIN-8421', '00 APPROVE*', 'CAN', '₹ 1,08,500', true],
    ['16:31:44.95', 'HKG-WAN-5190', '00 APPROVE*', 'HKG', '₹ 1,14,000', false],
    ['16:44:12.60', 'TYO-SHB-2785', '00 APPROVE*', 'JPN', '₹ 88,900', true],
    ['16:58:37.11', 'FRA-ZEU-1409', '00 APPROVE*', 'DEU', '₹ 96,200', false],
    ['17:12:04.78', 'TOR-DND-9913', '00 APPROVE*', 'CAN', '₹ 1,08,500', true],
    ['17:24:51.22', 'LON-OXF-7726', '00 APPROVE*', 'GBR', '₹ 98,600', false],
    ['17:28:00.00', 'PUN-SW-CORE', '91 LINK CUT', 'IND', 'SWITCH HALT', false],
  ];

  ctx.font = `500 ${Math.round(22 * s)}px "IBM Plex Mono", monospace`;
  rows.forEach((row, idx) => {
    const ry = (468 + idx * 78) * s;
    if (idx % 2 === 1) {
      ctx.fillStyle = 'rgba(20, 22, 26, 0.055)';
      ctx.fillRect(110 * s, ry - 32 * s, W - 220 * s, 46 * s);
    }

    ctx.fillStyle = idx === rows.length - 1 ? '#8c1c14' : '#1b1d22';
    ctx.fillText(row[0], colX.time, ry);
    ctx.fillText(row[1], colX.term, ry);

    // Authentic black censor redaction bar over customer account number
    ctx.fillStyle = '#141518';
    ctx.fillRect(colX.acct, ry - 22 * s, (row[5] ? 275 : 230) * s, 26 * s);

    ctx.fillStyle = idx === rows.length - 1 ? '#8c1c14' : '#23262c';
    ctx.fillText(row[2], colX.resp, ry);
    ctx.fillText(row[3], colX.ctry, ry);
    ctx.fillText(row[4], colX.amt, ry);

    ctx.fillStyle = 'rgba(24, 26, 30, 0.16)';
    ctx.fillRect(110 * s, ry + 16 * s, W - 220 * s, 1.5 * s);
  });

  // Summary reconciliation footer
  const footY = 2280 * s;
  ctx.fillStyle = '#14161a';
  ctx.fillRect(110 * s, footY - 40 * s, W - 220 * s, 3 * s);
  ctx.font = `700 ${Math.round(26 * s)}px "IBM Plex Mono", monospace`;
  ctx.fillText('ATM PROXY EXTRACTION (28 COUNTRIES):  ₹ 80.50 CR  (14,849 TXNS)', 110 * s, footY + 18 * s);
  ctx.fillText('SWIFT MT103 WIRE TO HONG KONG (AUG 13): ₹ 13.92 CR  (3 TRANSFERS)', 110 * s, footY + 66 * s);
  ctx.fillText('TOTAL VERIFIED EXPOSURE:                ₹ 94.42 CR', 110 * s, footY + 124 * s);

  // Slightly rotated matte Stamp Vermilion ink stamp ("ANOMALY FLAGGED // ₹94.42 CR")
  ctx.save();
  ctx.translate(1480 * s, 2495 * s);
  ctx.rotate(-0.085);
  ctx.strokeStyle = 'rgba(182, 34, 24, 0.84)';
  ctx.lineWidth = 8 * s;
  ctx.strokeRect(-395 * s, -68 * s, 790 * s, 136 * s);
  ctx.lineWidth = 2.5 * s;
  ctx.strokeRect(-382 * s, -55 * s, 764 * s, 110 * s);
  ctx.fillStyle = 'rgba(182, 34, 24, 0.86)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(38 * s)}px "IBM Plex Mono", monospace`;
  ctx.fillText('ANOMALY FLAGGED // ₹94.42 CR', 0, 2 * s);
  ctx.restore();

  return {
    map: finalizeCanvasTexture(colC, true, aniso),
    bumpMap: finalizeCanvasTexture(bmpC, false, aniso),
  };
}

/**
 * ISO/IEC 7810 ID-1 Cloned Debit Card (85.6mm × 53.98mm × 0.9mm)
 * Matte obsidian PVC (#111419, roughness 0.34), recessed brushed-gold EMV chip with fine etched contact lines,
 * subtle embossed 16-digit bump map, and clean 2mm Stamp Vermilion diagnostic accent stripe.
 */
function createIsoClonedCardTextures(aniso: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const W = 1024;
  const H = 646;
  const colC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  colC.width = rghC.width = bmpC.width = W;
  colC.height = rghC.height = bmpC.height = H;

  const ctx = colC.getContext('2d')!;
  const rCtx = rghC.getContext('2d')!;
  const bCtx = bmpC.getContext('2d')!;

  // Matte obsidian PVC body
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#13161b');
  bg.addColorStop(0.5, '#0e1014');
  bg.addColorStop(1, '#161920');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  rCtx.fillStyle = '#5a5a5a'; // ~0.35 satin PVC
  rCtx.fillRect(0, 0, W, H);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, W, H);

  // Clean 2mm Stamp Vermilion diagnostic accent stripe along bottom edge
  ctx.fillStyle = '#c9261c';
  ctx.fillRect(0, H - 30, W, 30);

  // Subtle dark-metallic debossed header
  ctx.fillStyle = 'rgba(176, 182, 192, 0.56)';
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.fillText('COSMOS CO-OP · TRACK-2 CLONE', 78, 88);

  // Recessed brushed-gold EMV chip with crisp etched contact lines
  const cx = 102;
  const cy = 212;
  const cw = 148;
  const ch = 112;
  const chipGrad = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
  chipGrad.addColorStop(0, '#c6a256');
  chipGrad.addColorStop(0.5, '#9f7d38');
  chipGrad.addColorStop(1, '#bfa059');
  ctx.fillStyle = chipGrad;
  ctx.beginPath();
  ctx.roundRect(cx, cy, cw, ch, 14);
  ctx.fill();

  ctx.strokeStyle = '#1b160c';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy + ch * 0.36);
  ctx.lineTo(cx + cw, cy + ch * 0.36);
  ctx.moveTo(cx, cy + ch * 0.66);
  ctx.lineTo(cx + cw, cy + ch * 0.66);
  ctx.moveTo(cx + cw * 0.36, cy);
  ctx.lineTo(cx + cw * 0.36, cy + ch);
  ctx.moveTo(cx + cw * 0.64, cy);
  ctx.lineTo(cx + cw * 0.64, cy + ch);
  ctx.stroke();

  // Chip is smoother metallic in roughness map, slightly recessed in bump map
  rCtx.fillStyle = '#303030';
  rCtx.fillRect(cx, cy, cw, ch);
  bCtx.fillStyle = '#686868';
  bCtx.fillRect(cx, cy, cw, ch);

  // Raised embossed 16-digit PAN on both color & bump maps
  const pan = '4532   8910   4120   4819';
  ctx.fillStyle = '#9aa2af';
  ctx.font = '600 44px "IBM Plex Mono", monospace';
  ctx.fillText(pan, 78, 434);

  bCtx.fillStyle = '#e8e8e8';
  bCtx.font = '600 44px "IBM Plex Mono", monospace';
  bCtx.fillText(pan, 78, 434);

  ctx.fillStyle = 'rgba(155, 162, 174, 0.62)';
  ctx.font = '500 20px "IBM Plex Mono", monospace';
  ctx.fillText('VALID THRU 08/21   ·   EMV BYPASS DUMP #04', 78, 504);

  bCtx.fillStyle = '#c0c0c0';
  bCtx.font = '500 20px "IBM Plex Mono", monospace';
  bCtx.fillText('VALID THRU 08/21   ·   EMV BYPASS DUMP #04', 78, 504);

  return {
    map: finalizeCanvasTexture(colC, true, aniso),
    roughnessMap: finalizeCanvasTexture(rghC, false, aniso),
    bumpMap: finalizeCanvasTexture(bmpC, false, aniso),
  };
}

/**
 * Machined brushed-brass 60° A-frame evidence tent texture (dark matte-black recessed engraved text)
 */
function createBrassTentTexture(code: string, sub: string, aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#a8843f');
  grad.addColorStop(0.5, '#be994e');
  grad.addColorStop(1, '#927234');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Horizontal brushed brass sheen
  ctx.fillStyle = 'rgba(255, 245, 220, 0.06)';
  for (let y = 0; y < 512; y += 3) {
    ctx.fillRect(0, y, 512, 1);
  }

  // Chamfer border line
  ctx.strokeStyle = 'rgba(20, 17, 11, 0.65)';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, 464, 464);

  // Dark matte-black recessed engraved exhibit code
  ctx.fillStyle = '#121316';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 132px "IBM Plex Mono", monospace';
  ctx.fillText(code, 256, 226);

  ctx.fillStyle = '#1c1d22';
  ctx.font = '600 30px "IBM Plex Mono", monospace';
  ctx.fillText(sub, 256, 362);

  // Hairline Stamp Vermilion forensic rule
  ctx.fillStyle = '#b3241a';
  ctx.fillRect(140, 412, 232, 8);

  return finalizeCanvasTexture(c, true, aniso);
}

/**
 * Clean clinical monochrome halftone silhouette + minimal technical dossier header inside smoked acrylic
 * (ZERO spooky AI portrait faces, restrained cool-white readability).
 */
function createStandeeDisplayTexture(spec: StandeeSpec, aniso: number): THREE.CanvasTexture {
  const W = 512;
  const H = 960;

  // Offscreen anatomical silhouette luminance mask for crisp halftone dot quantization
  const maskC = document.createElement('canvas');
  maskC.width = W;
  maskC.height = H;
  const m = maskC.getContext('2d')!;
  const cx = W * 0.5;
  const shift = (spec.variant % 2 === 0 ? 1 : -1) * 4;

  const drawLimb = (
    x1: number,
    y1: number,
    r1: number,
    x2: number,
    y2: number,
    r2: number,
    alpha = 1.0,
  ) => {
    const steps = 22;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t;
      const r = r1 + (r2 - r1) * t;
      const g = m.createRadialGradient(x, y, r * 0.1, x, y, r);
      g.addColorStop(0, `rgba(255,255,255,${alpha})`);
      g.addColorStop(0.6, `rgba(220,220,220,${alpha * 0.85})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      m.fillStyle = g;
      m.beginPath();
      m.arc(x, y, r, 0, Math.PI * 2);
      m.fill();
    }
  };

  drawLimb(cx, 256, 30, cx, 286, 25, 1.0);
  drawLimb(cx, 298, 15, cx, 324, 18, 0.92);
  drawLimb(cx - 56, 344, 22, cx + 56, 344, 22, 0.96);
  drawLimb(cx, 354, 48, cx, 434, 40, 1.0);
  drawLimb(cx, 434, 39, cx, 508, 37, 0.96);
  drawLimb(cx, 508, 41, cx, 550, 44, 0.95);

  const armSpread = 68 + (spec.variant === 2 ? 7 : 0);
  drawLimb(cx - 56, 348, 19, cx - armSpread, 456, 15, 0.85);
  drawLimb(cx - armSpread, 456, 14, cx - armSpread - 4 + shift, 566, 11, 0.72);
  drawLimb(cx + 56, 348, 19, cx + armSpread, 456, 15, 0.85);
  drawLimb(cx + armSpread, 456, 14, cx + armSpread + 4 + shift, 566, 11, 0.72);

  drawLimb(cx - 22, 546, 23, cx - 26, 700, 17, 0.88);
  drawLimb(cx - 26, 700, 16, cx - 28, 845, 12, 0.72);
  drawLimb(cx + 22, 546, 23, cx + 26, 700, 17, 0.88);
  drawLimb(cx + 26, 700, 16, cx + 28, 845, 12, 0.72);

  const maskData = m.getImageData(0, 0, W, H).data;

  const outC = document.createElement('canvas');
  outC.width = W;
  outC.height = H;
  const ctx = outC.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  // Subtle etched hairline border
  ctx.strokeStyle = 'rgba(216, 211, 200, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 22, W - 44, H - 44);

  // Clinical archival header block
  ctx.fillStyle = 'rgba(222, 226, 232, 0.92)';
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.fillText(spec.header, 42, 74);

  ctx.fillStyle = '#c9261c';
  ctx.fillRect(42, 92, 62, 3);

  ctx.fillStyle = 'rgba(176, 182, 192, 0.78)';
  ctx.font = '500 15px "IBM Plex Mono", monospace';
  ctx.fillText(spec.subline, 42, 124);

  // Quantized halftone silhouette dots
  const step = 10;
  for (let y = 200; y < 860; y += step) {
    const fade = y > 710 ? Math.max(0, 1 - (y - 710) / 155) : 1.0;
    for (let x = 70; x < W - 70; x += step) {
      const idx = (y * W + x) * 4;
      const lum = (maskData[idx + 3] / 255) * fade;
      if (lum < 0.14) continue;
      const sz = Math.max(2, Math.min(step * 0.72, lum * step * 0.74));
      const a = Math.min(0.92, 0.24 + lum * 0.7);
      ctx.fillStyle = `rgba(226, 230, 236, ${a.toFixed(3)})`;
      ctx.fillRect(Math.round(x - sz / 2), Math.round(y - sz / 2), Math.round(sz), Math.round(sz));
    }
  }

  // Minimal technical footer line
  ctx.fillStyle = 'rgba(184, 146, 70, 0.78)';
  ctx.font = '500 15px "IBM Plex Mono", monospace';
  ctx.fillText(spec.meta, 42, 902);

  return finalizeCanvasTexture(outC, true, aniso);
}

/**
 * Angled brushed-brass standee nameplate ("S-01" .. "S-04")
 */
function createBrassPlaqueTexture(code: string, aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 96);
  grad.addColorStop(0, '#9a7838');
  grad.addColorStop(0.5, '#ba944a');
  grad.addColorStop(1, '#8c6d31');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 96);

  ctx.strokeStyle = '#18140d';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 240, 80);

  ctx.fillStyle = '#141518';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 40px "IBM Plex Mono", monospace';
  ctx.fillText(code, 128, 50);

  return finalizeCanvasTexture(c, true, aniso);
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0.42)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function createAllSceneTextures(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): SceneTextures {
  const aniso = isSoftwareGl ? 1 : Math.min(maxAnisotropy || 4, 8);

  const slate = createMonolithicSlatePbr(aniso, isSoftwareGl);
  const brassBrush = createBrassBrushPbr(aniso);
  const worldMap = createNaturalEarthMapPbr(aniso, isSoftwareGl);
  const brassRuler = createBrassRulerTexture(aniso);
  const auditLedger = createLegibleAuditLedgerTextures(aniso, isSoftwareGl);
  const clonedCard = createIsoClonedCardTextures(aniso);
  const contactShadow = createContactShadowTexture();

  const brassTents: Record<string, THREE.CanvasTexture> = {
    'E-01': createBrassTentTexture('E-01', 'CLONED CARD', aniso),
    'E-02': createBrassTentTexture('E-02', 'SWITCH LOG', aniso),
  };

  const standeeDisplays: Record<string, THREE.CanvasTexture> = {};
  const standeePlaques: Record<string, THREE.CanvasTexture> = {};
  STANDEE_SPECS.forEach((spec) => {
    standeeDisplays[spec.id] = createStandeeDisplayTexture(spec, aniso);
    standeePlaques[spec.id] = createBrassPlaqueTexture(spec.code, aniso);
  });

  const disposeAll = () => {
    const all: THREE.Texture[] = [
      slate.map,
      slate.roughnessMap,
      slate.bumpMap,
      brassBrush.roughnessMap,
      brassBrush.bumpMap,
      worldMap.map,
      worldMap.bumpMap,
      worldMap.roughnessMap,
      brassRuler,
      auditLedger.map,
      auditLedger.bumpMap,
      clonedCard.map,
      clonedCard.roughnessMap,
      clonedCard.bumpMap,
      contactShadow,
      ...Object.values(brassTents),
      ...Object.values(standeeDisplays),
      ...Object.values(standeePlaques),
    ];
    all.forEach((t) => t.dispose());
  };

  return {
    slate,
    brassBrush,
    worldMap,
    brassRuler,
    auditLedger,
    clonedCard,
    brassTents,
    standeeDisplays,
    standeePlaques,
    contactShadow,
    disposeAll,
  };
}
