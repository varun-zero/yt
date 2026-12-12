export const FPS = 24;
export const TOTAL_FRAMES = 240;
export const DURATION_SEC = TOTAL_FRAMES / FPS; // 10.0s exact at 24fps
export const TABLE_Y = 0.80;

// 2:1 exact equirectangular Natural Earth vector map inset on monolithic dark slate table
export const MAP_CENTER_X = 0.14;
export const MAP_CENTER_Z = -0.04;
export const MAP_WIDTH = 1.56;
export const MAP_DEPTH = 0.78;

export const MAP_LON_MIN = -115;
export const MAP_LON_MAX = 165; // 280 deg span
export const MAP_LAT_MIN = -55;
export const MAP_LAT_MAX = 76; // 131 deg span

export function lonLatToMapUv(lon: number, lat: number): { u: number; v: number } {
  return {
    u: (lon - MAP_LON_MIN) / (MAP_LON_MAX - MAP_LON_MIN),
    v: (MAP_LAT_MAX - lat) / (MAP_LAT_MAX - MAP_LAT_MIN),
  };
}

export function lonLatToWorld(lon: number, lat: number): { x: number; z: number } {
  const { u, v } = lonLatToMapUv(lon, lat);
  return {
    x: MAP_CENTER_X + (u - 0.5) * MAP_WIDTH,
    z: MAP_CENTER_Z + (v - 0.5) * MAP_DEPTH,
  };
}

export interface HeistArcSpec {
  id: string;
  city: string;
  country: string;
  lon: number;
  lat: number;
  endX: number;
  endZ: number;
  height: number;
  startSec: number;
  endSec: number;
  amountCr: number;
  txCount: number;
  isSwift?: boolean;
}

export interface StandeeSpec {
  id: string;
  code: string;
  header: string;
  subline: string;
  meta: string;
  lon: number;
  lat: number;
  x: number;
  z: number;
  yaw: number;
  variant: number;
}

export interface ExhibitInfo {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  timestamp: string;
  summary: string;
  metrics: Array<{ label: string; value: string }>;
  focusPos: [number, number, number];
  focusTarget: [number, number, number];
  focusDistance: number;
}

export interface DocumentaryChapter {
  id: string;
  label: string;
  timeSec: number;
}

export type CameraModeId = 'hero' | 'overhead' | 'macro' | 'orbit';

export interface CameraPreset {
  id: CameraModeId;
  camCode: string;
  label: string;
  shortKey: string;
}

export interface CameraRigPose {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  rollRad: number;
  focusDistance: number;
  aperture: number;
}

export interface HeistFrameState {
  frameIndex: number;
  tSec: number;
  progress: number;
  istTime: string;
  drainedCrore: number;
  activeCountries: number;
  transactionsCount: number;
  phaseLabel: string;
  arcProgress: number[];
  hubIntensity: number;
}

// Pune, India (18.5204° N, 73.8567° E) — Cosmos Co-op Bank Core ATM Switch
const puneWorld = lonLatToWorld(73.8567, 18.5204);
export const ORIGIN_NODE = {
  city: 'PUNE',
  lon: 73.8567,
  lat: 18.5204,
  x: puneWorld.x,
  z: puneWorld.z,
};

function makeArc(
  id: string,
  city: string,
  country: string,
  lon: number,
  lat: number,
  height: number,
  startSec: number,
  endSec: number,
  amountCr: number,
  txCount: number,
  isSwift?: boolean,
): HeistArcSpec {
  const pos = lonLatToWorld(lon, lat);
  return {
    id,
    city,
    country,
    lon,
    lat,
    endX: pos.x,
    endZ: pos.z,
    height,
    startSec,
    endSec,
    amountCr,
    txCount,
    isSwift,
  };
}

/**
 * 5 razor-clean Stamp Vermilion 3D Bezier routing arcs (60mm–140mm arch height)
 * launching from Pune's brushed-brass origin puck to verified 2018 heist jurisdictions.
 */
export const HEIST_ARCS: HeistArcSpec[] = [
  makeArc('dubai', 'DUBAI', 'UAE', 55.2708, 25.2048, 0.068, 1.0, 2.8, 12.6, 2340),
  makeArc('hongkong', 'HONG KONG', 'CHINA (SWIFT)', 114.1694, 22.3193, 0.092, 2.0, 4.2, 13.92, 3, true),
  makeArc('london', 'LONDON', 'UNITED KINGDOM', -0.1276, 51.5072, 0.114, 3.0, 5.8, 21.4, 4120),
  makeArc('tokyo', 'TOKYO', 'JAPAN', 139.6917, 35.6895, 0.104, 4.1, 7.2, 19.8, 3610),
  makeArc('toronto', 'TORONTO', 'CANADA', -79.3832, 43.6532, 0.138, 5.2, 8.8, 26.7, 4776),
];

function makeStandee(
  id: string,
  code: string,
  header: string,
  subline: string,
  meta: string,
  lon: number,
  lat: number,
  yaw: number,
  variant: number,
): StandeeSpec {
  const pos = lonLatToWorld(lon, lat);
  return { id, code, header, subline, meta, lon, lat, x: pos.x, z: pos.z, yaw, variant };
}

/**
 * Standees anchored directly beside their REAL 2018 geographic regions on the Natural Earth vector map:
 * - S-01: Directly beside Pune, India (Deccan / Arabian Sea edge — NOT Central Asia)
 * - S-02: Directly beside Hong Kong (South China Sea / Pearl River Delta)
 * - S-03: Directly beside London / Western Europe
 * - S-04: Directly beside Toronto / North Atlantic
 */
export const STANDEE_SPECS: StandeeSpec[] = [
  makeStandee(
    'S-01',
    'S-01',
    'S-01 // PUNE PROXY SWITCH',
    'COSMOS HQ · ISO-8583 OVERRIDE',
    '11 AUG 2018 · 15:02 IST',
    63.0,
    5.5,
    -0.14,
    0,
  ),
  makeStandee(
    'S-02',
    'S-02',
    'S-02 // HK SWIFT NODE',
    'ALM TRADING LTD · MT103 WIRE',
    '₹13.92 CR · 3 TRANSFERS',
    126.0,
    8.0,
    -0.44,
    1,
  ),
  makeStandee(
    'S-03',
    'S-03',
    'S-03 // EU MULE CLUSTER',
    'LONDON / FRANKFURT ATM BLITZ',
    '450+ CLONED VISA CARDS',
    14.0,
    38.0,
    0.12,
    2,
  ),
  makeStandee(
    'S-04',
    'S-04',
    'S-04 // GLOBAL ATM GRID',
    '28 JURISDICTIONS · 14,849 TXNS',
    'TOTAL LOSS · ₹94.42 CR',
    -64.0,
    28.0,
    0.34,
    3,
  ),
];

export const DOCUMENTARY_CHAPTERS: DocumentaryChapter[] = [
  { id: 'breach', label: 'Switch Breach', timeSec: 0.0 },
  { id: 'swift', label: 'HK SWIFT Wire', timeSec: 3.4 },
  { id: 'cascade', label: 'Global Cascade', timeSec: 6.4 },
  { id: 'lockout', label: 'Lockout', timeSec: 9.6 },
];

export const CAMERA_PRESETS: CameraPreset[] = [
  { id: 'hero', camCode: 'CAM_01_Hero_Arc', label: 'Hero Arc', shortKey: '1' },
  { id: 'overhead', camCode: 'CAM_02_Overhead_Map', label: 'Overhead Map', shortKey: '2' },
  { id: 'macro', camCode: 'CAM_03_Macro_Evidence', label: 'Macro Evidence', shortKey: '3' },
  { id: 'orbit', camCode: 'CAM_04_Free_Orbit', label: 'Free Orbit', shortKey: '4' },
];

export const EXHIBITS: ExhibitInfo[] = [
  {
    id: 'S-01',
    code: 'S-01',
    title: 'Pune Proxy Switch',
    subtitle: 'Ganeshkhind Road HQ · Severed Core Banking Link',
    timestamp: '11 Aug 2018 · 15:02 IST',
    summary:
      'Attackers compromised Cosmos Co-op Bank’s ATM switch server in Pune, injecting a rogue proxy that returned standing ISO-8583 approval codes while disconnecting the Core Banking System.',
    metrics: [
      { label: 'Gateway', value: 'Pune ATM Switch' },
      { label: 'Override', value: 'ISO-8583 Standing Auth' },
      { label: 'Domestic Share', value: '₹2.50 Cr (2,849 Txns)' },
    ],
    focusPos: [STANDEE_SPECS[0].x - 0.14, TABLE_Y + 0.16, STANDEE_SPECS[0].z + 0.40],
    focusTarget: [STANDEE_SPECS[0].x, TABLE_Y + 0.075, STANDEE_SPECS[0].z],
    focusDistance: 0.43,
  },
  {
    id: 'S-02',
    code: 'S-02',
    title: 'Hong Kong SWIFT Node',
    subtitle: 'ALM Trading Ltd · Hang Seng Bank Settlement',
    timestamp: '13 Aug 2018 · 11:41 IST',
    summary:
      'Following the Saturday ATM extraction, operators abused compromised SWIFT credentials to transmit three fraudulent MT103 wire instructions totaling ₹13.92 Cr to Hong Kong.',
    metrics: [
      { label: 'Rail', value: 'SWIFT MT103 (3 Wires)' },
      { label: 'Value', value: '₹13.92 Cr ($2.0M)' },
      { label: 'Beneficiary', value: 'ALM Trading Ltd, HK' },
    ],
    focusPos: [STANDEE_SPECS[1].x - 0.20, TABLE_Y + 0.16, STANDEE_SPECS[1].z + 0.32],
    focusTarget: [STANDEE_SPECS[1].x, TABLE_Y + 0.09, STANDEE_SPECS[1].z],
    focusDistance: 0.38,
  },
  {
    id: 'S-03',
    code: 'S-03',
    title: 'EU Mule Cluster',
    subtitle: 'London & European ATM Withdrawal Wave',
    timestamp: '11 Aug 2018 · 15:48 IST',
    summary:
      'Coordinated cash-out cells across European capitals emptied ATMs in continuous back-to-back maximum-limit cycles against spoofed card balances.',
    metrics: [
      { label: 'Cards Deployed', value: '450+ Cloned BINs' },
      { label: 'Peak Rate', value: '~100 Txns / Min' },
      { label: 'Regional Drain', value: '₹21.40 Cr' },
    ],
    focusPos: [STANDEE_SPECS[2].x + 0.10, TABLE_Y + 0.16, STANDEE_SPECS[2].z + 0.34],
    focusTarget: [STANDEE_SPECS[2].x, TABLE_Y + 0.09, STANDEE_SPECS[2].z],
    focusDistance: 0.36,
  },
  {
    id: 'S-04',
    code: 'S-04',
    title: 'Global ATM Grid',
    subtitle: '28 Countries · 148-Minute Coordinated Drain',
    timestamp: '11 Aug 2018 · 17:28 IST',
    summary:
      'Across 28 jurisdictions from Dubai and Tokyo to Toronto, 14,849 fraudulent withdrawals drained ₹80.50 Cr via ATMs before bank engineers severed switch links.',
    metrics: [
      { label: 'ATM Total', value: '₹80.50 Cr' },
      { label: 'Combined Loss', value: '₹94.42 Cr' },
      { label: 'Jurisdictions', value: '28 Countries' },
    ],
    focusPos: [STANDEE_SPECS[3].x + 0.16, TABLE_Y + 0.16, STANDEE_SPECS[3].z + 0.34],
    focusTarget: [STANDEE_SPECS[3].x, TABLE_Y + 0.09, STANDEE_SPECS[3].z],
    focusDistance: 0.38,
  },
  {
    id: 'card',
    code: 'E-01',
    title: 'Seized Track-2 Cloned Card',
    subtitle: 'ISO ID-1 Matte Obsidian PVC · EMV Bypass',
    timestamp: 'Exhibit E-01 · Pune Cyber Cell',
    summary:
      'Blank PVC debit card re-encoded with stolen Cosmos Bank Track-2 magstripe data. Standing approvals from the rogue proxy bypassed EMV chip verification.',
    metrics: [
      { label: 'Format', value: 'ISO/IEC 7810 ID-1' },
      { label: 'BIN Mask', value: '4532 8910 XXXX 4819' },
      { label: 'Recovered', value: '18 Physical Clones' },
    ],
    focusPos: [-0.36, TABLE_Y + 0.14, 0.56],
    focusTarget: [-0.37, TABLE_Y + 0.01, 0.34],
    focusDistance: 0.25,
  },
  {
    id: 'dossier',
    code: 'E-02',
    title: 'Switch Reconciliation Audit Log',
    subtitle: 'Cosmos Co-op Bank · 15:02–17:28 IST Ledger',
    timestamp: 'Exhibit E-02 · Forensics File',
    summary:
      'Verified ISO-8583 authorization log showing 148 minutes of continuous standing response code 00 approvals while Core Banking balances remained frozen.',
    metrics: [
      { label: 'Window', value: '148 Minutes' },
      { label: 'Foreign Txns', value: '12,000+ Outside India' },
      { label: 'Status', value: 'ANOMALY FLAGGED' },
    ],
    focusPos: [-0.62, TABLE_Y + 0.25, 0.56],
    focusTarget: [-0.62, TABLE_Y + 0.01, 0.24],
    focusDistance: 0.38,
  },
];

export function getExhibitById(id: string | null): ExhibitInfo | null {
  if (!id) return null;
  return EXHIBITS.find((e) => e.id === id) ?? null;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function formatIstClock(progress01: number): string {
  const startTotalSec = 15 * 3600 + 2 * 60;
  const endTotalSec = 17 * 3600 + 28 * 60;
  const current = Math.round(lerp(startTotalSec, endTotalSec, clamp01(progress01)));
  const hh = Math.floor(current / 3600);
  const mm = Math.floor((current % 3600) / 60);
  const ss = current % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')} IST`;
}

export function evaluateHeistState(tSec: number): HeistFrameState {
  const clamped = Math.max(0, Math.min(DURATION_SEC, tSec));
  const progress = clamped / DURATION_SEC;
  const frameIndex = Math.max(1, Math.min(TOTAL_FRAMES, Math.round(clamped * FPS) + 1));

  const arcProgress = HEIST_ARCS.map((arc) => smoothstep(arc.startSec, arc.endSec, clamped));
  const drainCurve = smoothstep(0.06, 0.94, progress);
  const drainedCrore = Number((94.42 * drainCurve).toFixed(2));
  const transactionsCount = Math.round(14849 * drainCurve);
  const activeCountries = Math.min(28, Math.max(1, Math.round(1 + 27 * smoothstep(0.10, 0.90, progress))));

  let phaseLabel = 'Proxy Switch Breach';
  if (clamped >= 8.2) {
    phaseLabel = 'SWIFT Extraction & Lockout';
  } else if (clamped >= 5.6) {
    phaseLabel = 'Global ATM Cascade';
  } else if (clamped >= 2.4) {
    phaseLabel = 'HK SWIFT & APAC Wave';
  }

  // Restrained physical bounce light intensity over Pune (NEVER a glowing fireball)
  const hubIntensity = 0.04 + 0.08 * smoothstep(0.04, 0.40, progress);

  return {
    frameIndex,
    tSec: clamped,
    progress,
    istTime: formatIstClock(progress),
    drainedCrore,
    activeCountries,
    transactionsCount,
    phaseLabel,
    arcProgress,
    hubIntensity,
  };
}

/**
 * Weighted 24fps 35mm cinema camera paths with subtle sub-millimeter organic dolly drift
 * and smooth rack focus distances (foreground card -> S-01 brass plinth -> 3D routing arcs).
 */
export function evaluateCameraRig(mode: CameraModeId, tSec: number): CameraRigPose {
  const p = clamp01(tSec / DURATION_SEC);
  // Barely perceptible sub-millimeter organic camera breathing so frames never look robotically locked
  const driftX = Math.sin(tSec * 0.72) * 0.0022;
  const driftY = Math.cos(tSec * 0.54) * 0.0014;

  if (mode === 'overhead') {
    // CAM_02_Overhead_Map: Level horizontal rostrum scan across the 2018 vector map (zero yaw tilt)
    const slideX = lerp(-0.07, 0.07, smoothstep(0, 1, p));
    return {
      position: [MAP_CENTER_X + slideX, TABLE_Y + 1.40, MAP_CENTER_Z + 0.08],
      target: [MAP_CENTER_X + slideX, TABLE_Y, MAP_CENTER_Z],
      fov: 36,
      rollRad: 0,
      focusDistance: 1.40,
      aperture: 0.00025,
    };
  }

  if (mode === 'macro') {
    // CAM_03_Macro_Evidence: 18cm weighted macro slider framing legible audit dossier, ISO debit card & brass E-01 tent
    const slide = smoothstep(0, 1, p);
    const posX = lerp(-0.62, -0.44, slide) + driftX;
    const posY = lerp(TABLE_Y + 0.26, TABLE_Y + 0.23, slide) + driftY;
    const posZ = lerp(0.74, 0.68, slide);
    const tgtX = lerp(-0.60, -0.48, slide);
    const tgtZ = lerp(0.24, 0.29, slide);
    const focusDistance = lerp(0.48, 0.40, slide);

    return {
      position: [posX, posY, posZ],
      target: [tgtX, TABLE_Y + 0.01, tgtZ],
      fov: 33,
      rollRad: 0,
      focusDistance,
      aperture: 0.0016,
    };
  }

  // CAM_01_Hero_Arc: Heavy 10-second documentary tracking arc with gentle 4° crane descent
  // framing foreground audit dossier + ISO card + brass ruler + all 4 standees + 5 vermilion arcs
  const ease = smoothstep(0, 1, p);
  const angle = lerp(-0.22, 0.14, ease);
  const radius = lerp(1.28, 1.42, ease);
  const height = lerp(0.58, 0.50, ease); // gentle crane descent

  const posX = Math.sin(angle) * radius - 0.04 + driftX;
  const posY = TABLE_Y + height + driftY;
  const posZ = Math.cos(angle) * radius + 0.10;

  const tgtX = lerp(-0.14, 0.04, ease);
  const tgtY = lerp(TABLE_Y + 0.03, TABLE_Y + 0.055, ease);
  const tgtZ = lerp(0.10, -0.02, ease);

  // Smooth cinema focus rack: foreground props (0..2.2s) -> S-01 brass plinth (2.2..5.5s) -> full arc network (5.5..10s)
  const rack1 = smoothstep(0.14, 0.42, p);
  const rack2 = smoothstep(0.52, 0.88, p);
  const focusDistance = lerp(lerp(0.92, 1.18, rack1), 1.44, rack2);
  const aperture = lerp(0.0010, 0.0005, ease);

  return {
    position: [posX, posY, posZ],
    target: [tgtX, tgtY, tgtZ],
    fov: 35,
    rollRad: Math.sin(p * Math.PI) * 0.005,
    focusDistance,
    aperture,
  };
}
