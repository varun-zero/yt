// ============================================================================
// Real Natural Earth 1:50m Vector Cartography for VOX_07 (Pune / Kolhapur -> Dubai)
// Uses bundled `world-atlas/countries-50m.json` + `topojson-client`
// Strict Archival Forensic Noir Palette: #0A0C0E · #15181D · #E6E1D6 · #7A7E85
// ============================================================================

import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import countries50m from 'world-atlas/countries-50m.json';
import { NOIR, NOIR_FONTS } from './primitives';

export interface RegionalMapProjection {
  readonly mx: number;
  readonly my: number;
  readonly mw: number;
  readonly mh: number;
  readonly lonMin: number;
  readonly lonMax: number;
  readonly latMin: number;
  readonly latMax: number;
  project: (lon: number, lat: number) => [number, number];
}

// Frame bounds inside 1920x1080 canvas (1640 x 860 box)
const MAP_X = 140;
const MAP_Y = 110;
const MAP_W = 1640;
const MAP_H = 860;

// True Web Mercator conformal projection centered on the Arabian Sea corridor
// Covers Lon 48.0°E .. 80.5°E (Dubai at 55.27°E, Pune at 73.86°E, Kolhapur at 74.24°E)
// and Lat 12.6°N .. 28.4°N with exact aspect parity (zero geographic stretch)
const LON_MIN = 48.0;
const LON_MAX = 80.5;
const LAT_MAX = 28.6;

function mercatorY(latDeg: number): number {
  const rad = (latDeg * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

const LON_SPAN_RAD = ((LON_MAX - LON_MIN) * Math.PI) / 180;
const MERC_Y_MAX = mercatorY(LAT_MAX);
const MERC_Y_SPAN = (LON_SPAN_RAD * MAP_H) / MAP_W;
const MERC_Y_MIN = MERC_Y_MAX - MERC_Y_SPAN;

function invMercatorLat(y: number): number {
  return ((2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180) / Math.PI;
}

const LAT_MIN = invMercatorLat(MERC_Y_MIN);

export const REGIONAL_MAP_PROJ: RegionalMapProjection = {
  mx: MAP_X,
  my: MAP_Y,
  mw: MAP_W,
  mh: MAP_H,
  lonMin: LON_MIN,
  lonMax: LON_MAX,
  latMin: LAT_MIN,
  latMax: LAT_MAX,
  project(lon: number, lat: number): [number, number] {
    const x = MAP_X + ((lon - LON_MIN) / (LON_MAX - LON_MIN)) * MAP_W;
    const myVal = mercatorY(lat);
    const y = MAP_Y + ((MERC_Y_MAX - myVal) / (MERC_Y_MAX - MERC_Y_MIN)) * MAP_H;
    return [x, y];
  },
};

type Ring = Array<[number, number]>;
interface RegionalGeoData {
  landRings: Ring[];
  borderLines: Ring[];
}

let cachedGeoData: RegionalGeoData | null = null;
let cachedMapLayer: HTMLCanvasElement | null = null;

function ringIntersectsViewport(ring: Ring): boolean {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [lon, lat] = ring[i];
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return (
    maxLon >= LON_MIN - 2 &&
    minLon <= LON_MAX + 2 &&
    maxLat >= LAT_MIN - 2 &&
    minLat <= LAT_MAX + 2
  );
}

function getRegionalGeoData(): RegionalGeoData {
  if (cachedGeoData) return cachedGeoData;

  const topo = countries50m as unknown as Topology<{
    countries: GeometryCollection;
    land: GeometryCollection;
  }>;

  const landRings: Ring[] = [];
  const countriesFc = feature(topo, topo.objects.countries) as unknown as {
    features: Array<{
      geometry: {
        type: string;
        coordinates: unknown;
      } | null;
    }>;
  };

  for (const feat of countriesFc.features) {
    const geom = feat.geometry;
    if (!geom) continue;
    if (geom.type === 'Polygon') {
      const rings = geom.coordinates as Ring[];
      for (const ring of rings) {
        if (ringIntersectsViewport(ring)) landRings.push(ring);
      }
    } else if (geom.type === 'MultiPolygon') {
      const polys = geom.coordinates as Ring[][];
      for (const poly of polys) {
        for (const ring of poly) {
          if (ringIntersectsViewport(ring)) landRings.push(ring);
        }
      }
    }
  }

  const bordersGeom = mesh(topo, topo.objects.countries, (a, b) => a !== b) as unknown as {
    type: string;
    coordinates: Ring[];
  };
  const borderLines: Ring[] = [];
  if (bordersGeom && Array.isArray(bordersGeom.coordinates)) {
    for (const line of bordersGeom.coordinates) {
      if (ringIntersectsViewport(line)) borderLines.push(line);
    }
  }

  cachedGeoData = { landRings, borderLines };
  return cachedGeoData;
}

/**
 * Renders the static Natural Earth 1:50m regional basemap once into an offscreen
 * 1920x1080 canvas so per-frame animation stays silky fast (<1ms/frame) with
 * authentic coastlines, international borders, bathymetric graticule, and muted tags.
 */
export function getRealArabianSeaBasemap(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedMapLayer) return cachedMapLayer;

  const canvas = document.createElement('canvas');
  canvas.width = 1920;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const { mx, my, mw, mh, project } = REGIONAL_MAP_PROJ;
  const { landRings, borderLines } = getRegionalGeoData();

  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, mw, mh);
  ctx.clip();

  // Deep ocean floor tint inside the coordinate frame
  ctx.fillStyle = '#090B0D';
  ctx.fillRect(mx, my, mw, mh);

  // Subtle lat/lon cartographic graticule (every 5° lon, 4° lat)
  ctx.strokeStyle = 'rgba(230, 225, 214, 0.065)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const lon of [50, 55, 60, 65, 70, 75, 80]) {
    const [x] = project(lon, 20);
    ctx.moveTo(x, my);
    ctx.lineTo(x, my + mh);
  }
  for (const lat of [14, 18, 22, 26]) {
    const [, y] = project(60, lat);
    ctx.moveTo(mx, y);
    ctx.lineTo(mx + mw, y);
  }
  ctx.stroke();

  // Fill Natural Earth 1:50m landmass polygons (matte dark slate elevation)
  ctx.fillStyle = '#16191E';
  ctx.beginPath();
  for (const ring of landRings) {
    for (let i = 0; i < ring.length; i++) {
      const [x, y] = project(ring[i][0], ring[i][1]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
  ctx.fill('evenodd');

  // Subtle fine 45° architectural landmass cross-hatch (barely perceptible tactile chart texture)
  ctx.save();
  ctx.clip('evenodd');
  ctx.strokeStyle = 'rgba(230, 225, 214, 0.025)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let d = -mh; d < mw + mh; d += 12) {
    ctx.moveTo(mx + d, my);
    ctx.lineTo(mx + d - mh, my + mh);
  }
  ctx.stroke();
  ctx.restore();

  // Crisp 1px Natural Earth coastline contour
  ctx.strokeStyle = 'rgba(230, 225, 214, 0.34)';
  ctx.lineWidth = 1.1;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const ring of landRings) {
    for (let i = 0; i < ring.length; i++) {
      const [x, y] = project(ring[i][0], ring[i][1]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
  ctx.stroke();

  // Subtle dashed internal country borders (India–Pakistan, Iran–Pakistan, UAE–Oman–Saudi Arabia)
  ctx.save();
  ctx.strokeStyle = 'rgba(230, 225, 214, 0.16)';
  ctx.lineWidth = 0.85;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  for (const line of borderLines) {
    for (let i = 0; i < line.length; i++) {
      const [x, y] = project(line[i][0], line[i][1]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.stroke();
  ctx.restore();

  // Whisper-quiet cartographic geographic identifiers (strictly muted monochrome)
  ctx.fillStyle = 'rgba(122, 126, 133, 0.48)';
  ctx.font = `400 13px ${NOIR_FONTS.mono}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const geoLabels: Array<[string, number, number]> = [
    ['A R A B I A N   S E A', 64.6, 17.6],
    ['G U L F   O F   O M A N', 58.6, 24.4],
    ['INDIA', 77.2, 21.8],
    ['OMAN', 56.8, 21.3],
    ['IRAN', 57.5, 27.5],
    ['PAKISTAN', 67.2, 27.1],
  ];
  for (const [text, lon, lat] of geoLabels) {
    const [lx, ly] = project(lon, lat);
    ctx.fillText(text, lx, ly);
  }

  ctx.restore();

  // Outer 1px hairline coordinate frame & precision degree ticks
  ctx.strokeStyle = 'rgba(230, 225, 214, 0.34)';
  ctx.lineWidth = 1;
  ctx.strokeRect(mx, my, mw, mh);

  ctx.fillStyle = NOIR.muted;
  ctx.font = `400 14px ${NOIR_FONTS.mono}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const lon of [50, 55, 60, 65, 70, 75, 80]) {
    const [tx] = project(lon, 20);
    ctx.fillRect(tx, my - 6, 1, 6);
    ctx.fillRect(tx, my + mh, 1, 6);
    ctx.fillText(`${lon}°E`, tx, my + mh + 12);
  }

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const lat of [14, 18, 22, 26]) {
    const [, ty] = project(60, lat);
    ctx.fillRect(mx - 6, ty, 6, 1);
    ctx.fillRect(mx + mw, ty, 6, 1);
    ctx.fillText(`${lat}°N`, mx - 12, ty);
  }

  cachedMapLayer = canvas;
  return canvas;
}
