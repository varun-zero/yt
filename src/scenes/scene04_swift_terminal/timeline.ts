export const SC04_FPS = 24;
export const SC04_DURATION_SEC = 12;
export const SC04_TOTAL_FRAMES = SC04_FPS * SC04_DURATION_SEC; // 288 frames @ 24fps

export type Sc04CameraId = 'cam1' | 'cam2' | 'cam3' | 'cam4' | 'orbit';

export type Sc04PhaseId =
  | 'morning_stillness'
  | 'mt103_dispatch'
  | 'trace_freeze_alert';

export type WireOrderStatus = 'QUEUED' | 'SENT // ACK' | 'TRACE ACTIVE';

export interface SwiftWireOrder {
  id: string;
  reference: string;
  beneficiary: string;
  bank: string;
  amountCrore: number;
  dispatchFrame: number;
  timestampIst: string;
  status: WireOrderStatus;
}

export interface Sc04CameraPreset {
  id: Sc04CameraId;
  label: string;
  code: string;
  lensMm: number;
  aperture: string;
  note: string;
}

export interface Sc04ChapterMarker {
  id: string;
  label: string;
  frame: number;
}

/**
 * Tight 2018 Indian Bank Treasury / SWIFT Operations Cabin (Pune, Monsoon Dawn):
 * 3.20m W (X: -1.60..+1.60) x 3.00m D (Z: -1.50..+1.50) x 2.75m H (Y: 0.00..2.75)
 */
export const SC04_ROOM_BOUNDS = {
  minX: -1.60,
  maxX: 1.60,
  minY: 0.0,
  maxY: 2.75,
  minZ: -1.50,
  maxZ: 1.50,
} as const;

/** Millimeter-locked anchor coordinates shared by geometry builder, lights, and cameras */
export const OFFICE_ANCHORS = {
  deskTopY: 0.75,
  deskWidth: 1.65,
  deskDepth: 0.85,
  deskCenterZ: -0.86,
  windowWallX: -1.60,
  partitionWallX: 1.60,
  backWallZ: -1.50,
  // Wall clock (09:14 Monday Aug 13, 2018) — framed above primary SWIFT monitor in CAM_01
  wallClockPos: [-0.22, 1.66, -1.482] as const,
  // Dual enterprise monitors
  primaryMonitorPos: [-0.08, 1.07, -1.04] as const,
  secondaryMonitorPos: [0.46, 1.055, -0.96] as const,
  // Physical USB HSM / PKI security token & hub (3cm clear of keyboard corner)
  usbHubPos: [-0.36, 0.75, -0.82] as const,
  usbTokenLedPos: [-0.305, 0.768, -0.748] as const,
  // Compact dot-matrix / thermal wire confirmation printer
  printerPos: [-0.62, 0.75, -0.78] as const,
  printerPaperSlotY: 0.858,
  // Matte-black architect desk lamp
  lampClampPos: [-0.74, 0.75, -1.16] as const,
  lampHeadPos: [-0.46, 1.24, -0.80] as const,
  // Keyboard & mouse
  keyboardPos: [-0.04, 0.753, -0.62] as const,
  mousePos: [0.30, 0.753, -0.61] as const,
  // Cisco/Avaya enterprise desk phone & kraft log folder (cleanly separated on right desk)
  deskPhonePos: [0.66, 0.75, -0.58] as const,
  phoneAlertLedPos: [0.715, 0.838, -0.612] as const,
  kraftFolderPos: [0.47, 0.75, -0.51] as const,
} as const;

export const SC04_CAMERA_PRESETS: Sc04CameraPreset[] = [
  {
    id: 'cam1',
    label: 'Office Dolly',
    code: 'CAM_01_Desk_Dolly',
    lensMm: 38,
    aperture: 'f/2.8',
    note: 'Weighted dolly push across monsoon-dawn blind slats, 09:14 clock, and SWIFT desk.',
  },
  {
    id: 'cam2',
    label: 'Token & Printer',
    code: 'CAM_02_Token_And_Printer',
    lensMm: 85,
    aperture: 'f/2.0',
    note: 'Macro slider from vermilion USB HSM token to curling MT103 confirmation slip.',
  },
  {
    id: 'cam3',
    label: 'SWIFT Screen',
    code: 'CAM_03_SWIFT_Screen',
    lensMm: 55,
    aperture: 'f/2.2',
    note: 'Over-the-keyboard close-up on MT103 queue flipping SENT // ACK to INR 13.92 CR.',
  },
  {
    id: 'cam4',
    label: 'Phone & Alert',
    code: 'CAM_04_Phone_And_Alert',
    lensMm: 72,
    aperture: 'f/2.0',
    note: 'Low tabletop rack-focus past blinking red desk phone LED toward SWIFT terminal.',
  },
  {
    id: 'orbit',
    label: 'Free Orbit',
    code: 'CAM_ORBIT',
    lensMm: 40,
    aperture: 'f/4.0',
    note: 'Interactive inspection inside the Pune treasury operations cabin.',
  },
];

export const SC04_CHAPTERS: Sc04ChapterMarker[] = [
  { id: 'dawn', label: '01 · 09:14 Dawn', frame: 18 },
  { id: 'token', label: '02 · HSM Token', frame: 84 },
  { id: 'mt103', label: '03 · MT103 Print', frame: 168 },
  { id: 'trace', label: '04 · 15m Freeze', frame: 236 },
];

export const BASE_WIRE_ORDERS: ReadonlyArray<Omit<SwiftWireOrder, 'status'>> = [
  {
    id: 'MSG 01/03',
    reference: 'COSB18081300419',
    beneficiary: 'ALM TRADING LIMITED',
    bank: 'HANG SENG BANK LTD · HONG KONG',
    amountCrore: 4.64,
    dispatchFrame: 84,
    timestampIst: '09:14:03',
  },
  {
    id: 'MSG 02/03',
    reference: 'COSB18081300420',
    beneficiary: 'ALM TRADING LIMITED',
    bank: 'HANG SENG BANK LTD · HONG KONG',
    amountCrore: 4.64,
    dispatchFrame: 124,
    timestampIst: '09:14:05',
  },
  {
    id: 'MSG 03/03',
    reference: 'COSB18081300421',
    beneficiary: 'ALM TRADING LIMITED',
    bank: 'HANG SENG BANK LTD · HONG KONG',
    amountCrore: 4.64,
    dispatchFrame: 164,
    timestampIst: '09:14:07',
  },
];

export interface Sc04CameraPose {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  focusDistance: number;
  focusRange: number;
  bokehScale: number;
}

export interface Sc04FrameState {
  frameIndex: number; // 1..288
  frameFloat: number;
  timeSec: number;
  progress: number;
  phase: Sc04PhaseId;
  istTime: string;
  swiftStatusLabel: string;
  cumulativeCrore: number;
  dispatchedCount: number;
  wireOrders: SwiftWireOrder[];
  /** Discrete wall-clock second tick (1 tick per 24 frames starting at 09:14:00) */
  clockSecondTick: number;
  /** Subtle monsoon raindrift UV offset (0..1) */
  rainDrift: number;
  /** USB HSM token state */
  tokenIdleGreen: number; // 0..1
  tokenVermilionPulse: number; // 0..1
  /** Printer paper slip feed extension in meters (0..0.088m across f100..204) */
  paperFeedMeters: number;
  /** Normalized paper feed (0..1) */
  paperFeedProgress: number;
  /** Printer motor vibration intensity while feeding */
  printerBusy: number;
  /** Secondary monitor + primary header unauthorized wire alert (f210..288) */
  traceAlertActive: boolean;
  traceAlertStrength: number; // 0..1
  /** Cisco desk phone red alert LED pulse (f216..288, 24f cycle) */
  phoneAlertPulse: number; // 0..1
  /** Secondary monitor log scroll progress */
  auditLogScroll: number;
}

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function smootherstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function deterministicHash(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function frameToSec(frame: number): number {
  const clamped = Math.max(1, Math.min(SC04_TOTAL_FRAMES, frame));
  return ((clamped - 1) / (SC04_TOTAL_FRAMES - 1)) * SC04_DURATION_SEC;
}

export function secToFrame(sec: number): number {
  const t = clamp01(sec / SC04_DURATION_SEC);
  return 1 + t * (SC04_TOTAL_FRAMES - 1);
}

export function evaluateSc04State(frameInput: number): Sc04FrameState {
  const frameFloat = Math.max(1, Math.min(SC04_TOTAL_FRAMES, frameInput));
  const frameIndex = Math.round(frameFloat);
  const progress = (frameFloat - 1) / (SC04_TOTAL_FRAMES - 1);
  const timeSec = progress * SC04_DURATION_SEC;

  // Wall clock ticks cleanly once per 24 frames (09:14:00 -> 09:14:11)
  const clockSecondTick = Math.floor((frameIndex - 1) / SC04_FPS);
  const istTime = `09:14:${String(clockSecondTick).padStart(2, '0')} IST`;

  const rainDrift = progress * 0.45;
  const traceAlertActive = frameFloat >= 210;
  const traceAlertStrength = smoothstep(209, 214, frameFloat);

  // Evaluate the 3 sequential MT103 wire orders
  let dispatchedCount = 0;
  let cumulativeCrore = 0;
  const wireOrders: SwiftWireOrder[] = BASE_WIRE_ORDERS.map((order) => {
    let status: WireOrderStatus = 'QUEUED';
    if (frameFloat >= order.dispatchFrame) {
      dispatchedCount += 1;
      cumulativeCrore += order.amountCrore;
      status = traceAlertActive ? 'TRACE ACTIVE' : 'SENT // ACK';
    }
    return { ...order, status };
  });
  cumulativeCrore = Math.round(cumulativeCrore * 100) / 100;

  // Phase classification
  let phase: Sc04PhaseId = 'morning_stillness';
  let swiftStatusLabel = 'MT103 QUEUE · STANDBY';
  if (traceAlertActive) {
    phase = 'trace_freeze_alert';
    swiftStatusLabel = 'TRACE: 15 MIN — HANG SENG FREEZE';
  } else if (frameFloat >= 72) {
    phase = 'mt103_dispatch';
    swiftStatusLabel =
      dispatchedCount > 0
        ? `MT103 DISPATCH · ${dispatchedCount}/3 SENT // ACK`
        : 'HSM TOKEN AUTH · SIGNING MT103';
  }

  // USB HSM Token LED: calm amber-green idle (f1..71), rhythmic Stamp Vermilion (f72..210), steady low warning glow (f210..288)
  const tokenIdleGreen =
    frameFloat < 72
      ? 0.62 + 0.24 * Math.sin(timeSec * Math.PI * 1.1)
      : 0;

  let tokenVermilionPulse = 0;
  if (frameFloat >= 72 && frameFloat <= 210) {
    const localF = frameFloat - 72;
    const basePulse = 0.55 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(localF * 0.42), 1.6);
    const burst1 = Math.exp(-Math.pow((frameFloat - 84) / 7, 2)) * 0.35;
    const burst2 = Math.exp(-Math.pow((frameFloat - 124) / 7, 2)) * 0.35;
    const burst3 = Math.exp(-Math.pow((frameFloat - 164) / 7, 2)) * 0.35;
    tokenVermilionPulse = clamp01(basePulse + burst1 + burst2 + burst3);
  } else if (frameFloat > 210) {
    tokenVermilionPulse = 0.36 + 0.14 * Math.sin((frameFloat - 210) * 0.18);
  }

  // Confirmation printer paper slip feed: 0mm -> 88mm smoothly across f100..204
  let paperFeedProgress = 0;
  if (frameFloat > 100) {
    const baseFeed = smootherstep(100, 204, frameFloat);
    const stepWave =
      frameFloat < 204
        ? Math.sin(((frameFloat - 100) / 104) * Math.PI * 6) * 0.008 * (1 - baseFeed)
        : 0;
    paperFeedProgress = clamp01(baseFeed + Math.max(0, stepWave));
  }
  const paperFeedMeters = paperFeedProgress * 0.088;
  const printerBusy =
    frameFloat >= 98 && frameFloat <= 205
      ? smoothstep(98, 102, frameFloat) * (1 - smoothstep(200, 206, frameFloat))
      : 0;

  // Cisco desk phone urgent red Message-Waiting / Alert LED (24f cycle starting f216..288, immediate peak at f216/f240/f264)
  let phoneAlertPulse = 0;
  if (frameFloat >= 216) {
    const cyclePhase = ((frameFloat - 216) % 24) / 24;
    if (cyclePhase < 0.54) {
      phoneAlertPulse = 1.0;
    } else if (cyclePhase < 0.70) {
      phoneAlertPulse = 1 - ((cyclePhase - 0.54) / 0.16) * 0.92;
    } else if (cyclePhase < 0.92) {
      phoneAlertPulse = 0.08;
    } else {
      phoneAlertPulse = 0.08 + ((cyclePhase - 0.92) / 0.08) * 0.92;
    }
  }

  const auditLogScroll = clamp01((frameFloat - 72) / 180);

  return {
    frameIndex,
    frameFloat,
    timeSec,
    progress,
    phase,
    istTime,
    swiftStatusLabel,
    cumulativeCrore,
    dispatchedCount,
    wireOrders,
    clockSecondTick,
    rainDrift,
    tokenIdleGreen,
    tokenVermilionPulse,
    paperFeedMeters,
    paperFeedProgress,
    printerBusy,
    traceAlertActive,
    traceAlertStrength,
    phoneAlertPulse,
    auditLogScroll,
  };
}

/**
 * Evaluates deterministic cinema camera rigs (keys 1-4) strictly inside the
 * 3.20m W x 3.00m D x 2.75m H Pune Bank Treasury Operations Room.
 */
export function evaluateSc04CameraPose(
  mode: Sc04CameraId,
  frameInput: number,
): Sc04CameraPose {
  const f = Math.max(1, Math.min(SC04_TOTAL_FRAMES, frameInput));
  const u = (f - 1) / (SC04_TOTAL_FRAMES - 1);
  const drift = smootherstep(0, 1, u);

  if (mode === 'cam1') {
    // CAM_01_Desk_Dolly (38mm, f/2.8): Weighted dolly push framing 09:14 clock, placard, Venetian blind slats, warm lamp pool & SWIFT desk
    return {
      position: [
        lerp(0.74, 0.42, drift),
        lerp(1.44, 1.32, drift),
        lerp(0.96, 0.44, drift),
      ],
      target: [
        lerp(-0.14, -0.10, drift),
        lerp(1.16, 1.12, drift),
        lerp(-0.94, -0.96, drift),
      ],
      fov: 40,
      focusDistance: lerp(2.02, 1.48, drift),
      focusRange: 2.3,
      bokehScale: 0.65,
    };
  }

  if (mode === 'cam2') {
    // CAM_02_Token_And_Printer (85mm, f/2.0): Macro slider framing BOTH vermilion USB HSM token & entire upright curling MT103 printer slip
    const glide = smootherstep(0.06, 0.92, u);
    const focusRack = smootherstep(0.32, 0.64, u);
    return {
      position: [
        lerp(-0.18, -0.44, glide),
        lerp(0.95, 0.93, glide),
        lerp(-0.20, -0.26, glide),
      ],
      target: [
        lerp(-0.38, -0.60, glide),
        lerp(0.79, 0.835, glide),
        lerp(-0.75, -0.74, glide),
      ],
      fov: 25.5,
      focusDistance: lerp(0.58, 0.52, focusRack),
      focusRange: 0.28,
      bokehScale: 1.35,
    };
  }

  if (mode === 'cam3') {
    // CAM_03_SWIFT_Screen (55mm, f/2.2): Clean over-the-keyboard medium close-up on primary SWIFT MT103 monitor
    const push = smootherstep(0, 1, u);
    return {
      position: [
        lerp(0.02, -0.02, push),
        lerp(1.10, 1.08, push),
        lerp(-0.24, -0.36, push),
      ],
      target: [-0.08, 1.065, -1.04],
      fov: 28,
      focusDistance: lerp(0.81, 0.69, push),
      focusRange: 0.42,
      bokehScale: 1.05,
    };
  }

  if (mode === 'cam4') {
    // CAM_04_Phone_And_Alert (72mm, f/2.0): Low tabletop rack-focus past blinking red Cisco phone LED & kraft folder toward red-alert SWIFT monitors
    const slide = smootherstep(0, 1, u);
    const rackToPhone = smootherstep(0.64, 0.78, u);
    return {
      position: [
        lerp(1.00, 0.92, slide),
        lerp(0.97, 0.95, slide),
        lerp(0.02, -0.08, slide),
      ],
      target: [
        lerp(0.26, 0.34, slide),
        lerp(0.94, 0.90, slide),
        lerp(-0.74, -0.68, slide),
      ],
      fov: 28.5,
      focusDistance: lerp(1.12, 0.56, rackToPhone),
      focusRange: 0.34,
      bokehScale: 1.40,
    };
  }

  return {
    position: [0.58, 1.46, 0.82],
    target: [-0.08, 1.02, -0.86],
    fov: 39,
    focusDistance: 1.85,
    focusRange: 3.0,
    bokehScale: 0.35,
  };
}
