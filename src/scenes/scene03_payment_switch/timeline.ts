/**
 * Episode 1 — Scene 03 ("AIX Payment Switch & CBS Severance")
 * 100% Deterministic 12-Second (288 Frames @ 24 fps) Zero-Human Choreography
 *
 * Room: Cold Aisle 3.40m W (X: -1.70..+1.70) x 5.20m D (Z: -3.20..+2.00) x 2.85m H (Y: 0.00..2.85)
 * Hero Row (Left Wall X = -0.95m, front face at X = -0.55m facing +X into cold aisle):
 *   - Rack A (SYS-01 // ATM PAYMENT SWITCH AIX): center Z = +0.02m (width 0.60m -> Z: -0.28..+0.32)
 *   - Structural Gap: 0.18m (Z: -0.46..-0.28) bridged by translucent yellow CBS UPLINK fiber trunk
 *   - Rack B (SYS-02 // CORE BANKING CBS):      center Z = -0.76m (width 0.60m -> Z: -1.06..-0.46)
 */

export const SC03_FPS = 24;
export const SC03_DURATION_SEC = 12.0;
export const SC03_TOTAL_FRAMES = 288;

export const SC03_ROOM_BOUNDS = {
  minX: -1.70,
  maxX: 1.70,
  minY: 0.0,
  maxY: 2.85,
  minZ: -3.20,
  maxZ: 2.00,
} as const;

/** Exact millimeter-locked physical anchors for Rack A, Rack B, KVM & Fiber Bridge */
export const RACK_ANCHORS = {
  rackDepth: 0.80,
  rackWidth: 0.60,
  rackHeight: 2.08,
  heroCenterX: -0.95,
  heroFrontX: -0.55,

  // Rack A (Left half in Split Contrast shot): ATM Payment Switch (AIX)
  rackAZ: 0.02,
  // Rack B (Right half in Split Contrast shot): Core Banking System (CBS)
  rackBZ: -0.76,
  // Center of the 0.18m gap between Rack A (Z=-0.28) and Rack B (Z=-0.46)
  gapCenterZ: -0.37,

  // 1U Patch Panel / SFP+ Switch bay on Rack A (elevated cleanly above KVM LCD)
  switchBayY: 1.62,
  // Dedicated SFP-24 (CBS UPLINK) transceiver on Rack A (near gap edge)
  sfp24Pos: [-0.542, 1.616, -0.215] as [number, number, number],
  // Dedicated IN-01 (SWITCH UPLINK) transceiver on Rack B (near gap edge)
  cbsInPos: [-0.542, 1.616, -0.525] as [number, number, number],

  // 1U Pull-Out KVM Diagnostic Console on Rack A (pulled halfway out along +X, 11cm clear of port strip!)
  kvmY: 1.14,
  kvmPulloutX: -0.25,
  kvmScreenCenter: [-0.36, 1.275, 0.02] as [number, number, number],

  // 4U IBM Power / AIX Host Chassis below KVM
  aixChassisY: 0.88,

  // Rack B CBS LED Telemetry Bar
  cbsTelemetryY: 1.60,
} as const;

export type Sc03CameraId = 'cam1' | 'cam2' | 'cam3' | 'cam4' | 'orbit';
export type Sc03KvmPhase = 'normal' | 'hijack' | 'flood';

export interface Sc03CameraPreset {
  id: Sc03CameraId;
  key: string;
  label: string;
  lensMm: number;
  aperture: string;
  role: string;
}

export const SC03_CAMERA_PRESETS: Sc03CameraPreset[] = [
  {
    id: 'cam1',
    key: '1',
    label: 'Aisle Dolly',
    lensMm: 35,
    aperture: 'f/2.8',
    role: 'Weighted cold-aisle push-in showing raised grates, cable trays, amber corridor spill & rack contrast',
  },
  {
    id: 'cam2',
    key: '2',
    label: 'Switch Macro',
    lensMm: 85,
    aperture: 'f/2.0',
    role: 'Tight 85mm slider across 24-port patch bay, Cat6 droop & SFP-24 CBS UPLINK severance',
  },
  {
    id: 'cam3',
    key: '3',
    label: 'KVM Console',
    lensMm: 55,
    aperture: 'f/2.2',
    role: 'Over-the-rail 1U AIX diagnostic terminal intercept with dark CBS rack in bokeh',
  },
  {
    id: 'cam4',
    key: '4',
    label: 'Split Contrast',
    lensMm: 45,
    aperture: 'f/2.8',
    role: 'Architectural two-shot: Rack A (left) flooding vermilion vs dead fiber bridge vs dark Rack B (right)',
  },
  {
    id: 'orbit',
    key: '5',
    label: 'Free Orbit',
    lensMm: 40,
    aperture: 'f/4.0',
    role: 'Manual aisle inspection',
  },
];

export const SC03_CHAPTERS = [
  { id: 'normal', label: '01 · ISO-8583 Sync', frame: 24 },
  { id: 'hijack', label: '02 · Proxy Hook', frame: 98 },
  { id: 'sever', label: '03 · CBS Severed', frame: 114 },
  { id: 'flood', label: '04 · Code 00 Flood', frame: 180 },
] as const;

export interface Sc03CameraRig {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  focusDistance: number;
}

export interface Sc03FrameState {
  frameIndex: number;
  frameFloat: number;
  timeSec: number;
  istTime: string;
  isoStatus: string;
  kvmPhase: Sc03KvmPhase;
  /** Deterministic scrolling stdout line offset for KVM terminal */
  kvmScrollTick: number;
  /** True during f1..111 while Rack B Core Banking is receiving packets */
  cbsAlive: boolean;
  /** 1.0 during healthy flow, falls rapidly to 0.0 across f112..118 */
  cbsPowerLevel: number;
  /** Brief amber fault spike on SFP-24 at f112..120 (0..1) */
  sfp24FaultFlash: number;
  /** Optical pulse intensity travelling down the translucent yellow CBS UPLINK fiber (0..1) */
  fiberPulseIntensity: number;
  /** Normalized 0..1 position of the traveling optical pulse along Rack A -> Rack B fiber */
  fiberPulseU: number;
  /** 0..1 intensity of outbound vermilion packet flood on Rack A ports 01..20 (f156..288) */
  outboundFloodLevel: number;
  /** Per-port intensity (20 ports: 01..20) deterministic 0..1 activity */
  outboundPortLevels: number[];
  /** Per-blade status intensity on Rack B (8 mirrored blades, 0..1 -> 0 after f118) */
  cbsBladeLevels: number[];
  /** Per-bay drive activity on Rack A 4U AIX host (8 drive bays, 0..1) */
  aixDriveLevels: number[];
  /** Subtle HVAC/ballast overhead strip shimmer (~0.985..1.015) */
  overheadShimmer: number;
  /** Simulated fake approvals per second on HUD */
  approvalsPerSec: number;
  /** CBS uplink throughput in pkt/s (drops to 0.00 at f112) */
  cbsPktPerSec: number;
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

/** Deterministic hash in [0, 1) — zero Math.random() */
export function deterministicHash(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function frameToSec(frame: number): number {
  return ((Math.max(1, Math.min(SC03_TOTAL_FRAMES, frame)) - 1) / (SC03_TOTAL_FRAMES - 1)) * SC03_DURATION_SEC;
}

export function secToFrame(sec: number): number {
  const clamped = Math.max(0, Math.min(SC03_DURATION_SEC, sec));
  return 1 + (clamped / SC03_DURATION_SEC) * (SC03_TOTAL_FRAMES - 1);
}

function formatIstClock(timeSec: number): string {
  // August 11, 2018 — 15:14:02 IST (moments before the 2.5-hour cash-out surge)
  const baseSeconds = 15 * 3600 + 14 * 60 + 2 + Math.floor(timeSec);
  const hh = String(Math.floor(baseSeconds / 3600) % 24).padStart(2, '0');
  const mm = String(Math.floor((baseSeconds % 3600) / 60)).padStart(2, '0');
  const ss = String(baseSeconds % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss} IST`;
}

export function evaluateSc03State(frameFloatRaw: number): Sc03FrameState {
  const frameFloat = Math.max(1, Math.min(SC03_TOTAL_FRAMES, frameFloatRaw));
  const frameIndex = Math.round(frameFloat);
  const timeSec = frameToSec(frameFloat);

  // Beat phases:
  // f001..095: Normal Synchronized Flow (AIX <-> CBS)
  // f096..155: Hijack & CBS Severance (f096 hook, f112 SFP-24 fault & CBS blind)
  // f156..288: Code 00 Outbound Flood (Ports 01..20 cascade vermilion, Rack B dark)
  const kvmPhase: Sc03KvmPhase =
    frameFloat < 96 ? 'normal' : frameFloat < 156 ? 'hijack' : 'flood';

  const cbsAlive = frameFloat < 112;

  // Rack B powers down cleanly over 6 frames (f112..118) into dead silent darkness
  const cbsPowerLevel =
    frameFloat < 112 ? 1.0 : 1.0 - smoothstep(112, 118, frameFloat);

  // Brief amber fault flash on SFP-24 right at f112..120
  let sfp24FaultFlash = 0;
  if (frameFloat >= 112 && frameFloat <= 121) {
    const local = frameFloat - 112;
    const pulseA = Math.exp(-Math.pow((local - 1.4) / 1.5, 2));
    const pulseB = 0.55 * Math.exp(-Math.pow((local - 5.2) / 1.4, 2));
    sfp24FaultFlash = clamp01(pulseA + pulseB);
  }

  // Optical light pulse travelling cleanly along the yellow CBS UPLINK fiber (f1..111 -> 0 at f112)
  const fiberCycle = (timeSec * 1.15) % 1.0;
  const fiberPulseU = fiberCycle;
  const fiberPulseIntensity = cbsAlive
    ? 0.55 + 0.45 * Math.sin(timeSec * Math.PI * 2.3)
    : 0.0;

  // Outbound vermilion flood ramps sharply at f156..164 and hammers rhythmically through f288
  const outboundFloodLevel = smoothstep(155, 163, frameFloat);

  // 20 outbound ports (01..20): calm green blink pre-156, rhythmic vermilion wave burst f156..288
  const outboundPortLevels: number[] = [];
  for (let i = 0; i < 20; i++) {
    if (frameFloat < 156) {
      const slowTick = Math.floor(timeSec * 3.5 + i * 0.37);
      const active = deterministicHash(slowTick * 19 + i * 7) > 0.58 ? 0.85 : 0.16;
      outboundPortLevels.push(active);
    } else {
      // Cascading high-cadence ISO-8583 response flood wave + deterministic packet jitter
      const burstTick = Math.floor((frameFloat - 156) * 0.65 + i * 0.55);
      const wave = 0.5 + 0.5 * Math.sin((frameFloat - 156) * 0.42 - i * 0.46);
      const jitter = deterministicHash(burstTick * 31 + i * 13);
      const level = clamp01(0.28 + outboundFloodLevel * (0.45 * wave + 0.52 * jitter));
      outboundPortLevels.push(level);
    }
  }

  // 8 mirrored CBS storage/auth blades on Rack B (healthy calm cadence -> dead dark after f112..118)
  const cbsBladeLevels: number[] = [];
  for (let i = 0; i < 8; i++) {
    const tick = Math.floor(timeSec * 2.8 + i * 0.5);
    const base = deterministicHash(tick * 23 + i * 11) > 0.42 ? 0.82 : 0.25;
    cbsBladeLevels.push(base * cbsPowerLevel);
  }

  // 8 drive bays on Rack A 4U IBM Power / AIX host (calm -> intense red/amber I/O during hijack & flood)
  const aixDriveLevels: number[] = [];
  for (let i = 0; i < 8; i++) {
    const speed = frameFloat >= 156 ? 9.0 : frameFloat >= 96 ? 5.5 : 2.6;
    const tick = Math.floor(timeSec * speed + i * 0.41);
    const h = deterministicHash(tick * 17 + i * 5);
    aixDriveLevels.push(frameFloat >= 156 ? 0.45 + 0.55 * h : 0.2 + 0.65 * h);
  }

  // KVM terminal deterministic stdout line step
  const kvmScrollTick =
    kvmPhase === 'normal'
      ? Math.floor(frameFloat / 14)
      : kvmPhase === 'hijack'
        ? Math.floor((frameFloat - 96) / 10)
        : Math.floor((frameFloat - 156) / 4);

  const overheadShimmer =
    1.0 + 0.008 * Math.sin(timeSec * 19.0) + 0.005 * Math.cos(timeSec * 41.0);

  const cbsPktPerSec = cbsAlive
    ? 42.4 + 6.8 * Math.sin(timeSec * 2.7)
    : 0.0;

  const approvalsPerSec =
    frameFloat < 156
      ? Math.round(14 + 4 * Math.sin(timeSec * 1.9))
      : Math.round(14 + outboundFloodLevel * (320 + 48 * Math.sin(timeSec * 7.4)));

  const isoStatus =
    kvmPhase === 'normal'
      ? '0200 -> CBS_AUTH'
      : kvmPhase === 'hijack'
        ? frameFloat < 112
          ? 'HOOK: PROXY_SW_01'
          : 'CBS_UPLINK: SEVERED'
        : '0210 · DE39: 00 [BYPASS]';

  return {
    frameIndex,
    frameFloat,
    timeSec,
    istTime: formatIstClock(timeSec),
    isoStatus,
    kvmPhase,
    kvmScrollTick,
    cbsAlive,
    cbsPowerLevel,
    sfp24FaultFlash,
    fiberPulseIntensity,
    fiberPulseU,
    outboundFloodLevel,
    outboundPortLevels,
    cbsBladeLevels,
    aixDriveLevels,
    overheadShimmer,
    approvalsPerSec,
    cbsPktPerSec,
  };
}

/**
 * 4 Cinema-Directed Cameras strictly inside 3.40m x 5.20m x 2.85m cold aisle bounds
 */
export function evaluateSc03Camera(cameraId: Sc03CameraId, frameFloatRaw: number): Sc03CameraRig {
  const frameFloat = Math.max(1, Math.min(SC03_TOTAL_FRAMES, frameFloatRaw));
  const u = (frameFloat - 1) / (SC03_TOTAL_FRAMES - 1);
  const ease = smoothstep(0, 1, u);

  switch (cameraId) {
    case 'cam1': {
      // CAM_01_Aisle_Dolly (35mm, f/2.8 -> 46 deg vertical FOV)
      // Weighted cold-aisle dolly showcasing raised anti-static + perforated grates, overhead cable trays,
      // warm amber corridor spill, SYS-01/SYS-02 tags, and Rack A vermilion flood vs Rack B dark silence
      const pos: [number, number, number] = [
        lerp(0.62, 0.42, ease),
        lerp(1.42, 1.36, ease),
        lerp(1.78, 1.12, ease),
      ];
      const target: [number, number, number] = [
        lerp(-0.24, -0.44, ease),
        lerp(1.18, 1.24, ease),
        lerp(-0.92, -0.58, ease),
      ];
      const dx = target[0] - pos[0];
      const dy = target[1] - pos[1];
      const dz = target[2] - pos[2];
      return {
        position: pos,
        target,
        fov: 46,
        focusDistance: Math.sqrt(dx * dx + dy * dy + dz * dz),
      };
    }

    case 'cam2': {
      // CAM_02_Switch_Macro (85mm, f/2.0 -> 21 deg vertical FOV)
      // Tight lateral slider across Rack A's 24-port patch panel, drooping Cat6 cables,
      // engraved EXT NETWORK / SFP-24 strip, and translucent yellow CBS UPLINK fiber arch
      const slide = smoothstep(0.04, 0.94, u);
      const pos: [number, number, number] = [
        lerp(0.28, 0.22, slide),
        lerp(1.615, 1.605, slide),
        lerp(-0.19, -0.02, slide),
      ];
      const target: [number, number, number] = [
        -0.545,
        1.595,
        lerp(-0.175, -0.03, slide),
      ];
      const dx = target[0] - pos[0];
      const dy = target[1] - pos[1];
      const dz = target[2] - pos[2];
      return {
        position: pos,
        target,
        fov: 21,
        focusDistance: Math.sqrt(dx * dx + dy * dy + dz * dz),
      };
    }

    case 'cam3': {
      // CAM_03_KVM_Console (55mm, f/2.2 -> 27 deg vertical FOV)
      // Unobstructed over-the-rail close-up on pulled-out 1U KVM diagnostic screen (Y=1.27m)
      // showing full AIX 7.1 + PROXY_SW_01 + DE39:00 stdout with dark Rack B in right-side bokeh
      const drift = smoothstep(0, 1, u);
      const pos: [number, number, number] = [
        lerp(0.24, 0.17, drift),
        lerp(1.315, 1.30, drift),
        lerp(0.28, 0.22, drift),
      ];
      const target: [number, number, number] = [
        -0.38,
        1.275,
        lerp(-0.02, -0.05, drift),
      ];
      const dx = target[0] - pos[0];
      const dy = target[1] - pos[1];
      const dz = target[2] - pos[2];
      return {
        position: pos,
        target,
        fov: 27,
        focusDistance: Math.sqrt(dx * dx + dy * dy + dz * dz),
      };
    }

    case 'cam4': {
      // CAM_04_Split_Contrast (45mm, f/2.8 -> 41 deg vertical FOV)
      // Clean architectural two-shot framing BOTH SYS-01 (left) & SYS-02 (right) asset tags,
      // Rack A vermilion flood + unobstructed KVM on left, dead yellow fiber bridge dead-center, Rack B dark on right
      const creep = smoothstep(0, 1, u);
      const pos: [number, number, number] = [
        lerp(1.38, 1.24, creep),
        lerp(1.34, 1.36, creep),
        -0.37,
      ];
      const target: [number, number, number] = [
        -0.55,
        1.34,
        -0.37,
      ];
      const dx = target[0] - pos[0];
      const dy = target[1] - pos[1];
      const dz = target[2] - pos[2];
      return {
        position: pos,
        target,
        fov: 41,
        focusDistance: Math.sqrt(dx * dx + dy * dy + dz * dz),
      };
    }

    default:
      return {
        position: [0.85, 1.48, 0.65],
        target: [-0.55, 1.32, -0.37],
        fov: 38,
        focusDistance: 1.75,
      };
  }
}
