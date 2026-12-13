export const SC02_FPS = 24;
export const SC02_TOTAL_FRAMES = 288;
export const SC02_DURATION_SEC = SC02_TOTAL_FRAMES / SC02_FPS; // 12.0s exact at 24fps

// Authentic tight street-level Maharashtra / Pune Indian ATM kiosk cabin dimensions:
// 2.15m W (Z: -1.075..+1.075) x 2.35m D (X: -1.45..+0.90) x 2.58m H, floor strictly at Y = 0.000m
export const VESTIBULE_BOUNDS = {
  minX: -1.45,
  maxX: 0.90,
  minZ: -1.075,
  maxZ: 1.075,
  height: 2.58,
};

// Freestanding NCR SelfServ 22 / SE Cash Indian Lobby ATM (0.52m W x 1.46m H x 0.76m D)
// nested inside the Cosmos Co-op Bank ACP kiosk surround (0.98m W x 2.18m H)
export const ATM_ANCHOR = {
  wallX: -0.92, // upper sloped fascia reference plane
  centerZ: -0.05,
  cavityBottomY: 0.84,
  cavityTopY: 1.66,
  width: 0.52,
  recessDepth: 0.14,
  // Dual-layer recessed 15-inch 4:3 optical display center (Y = 1.38m, tilted 12 deg)
  screenX: -0.945,
  screenY: 1.38,
  screenZ: 0.02,
  // NCR MEEI brushed-steel + translucent-green-lip card reader physical throat mouth (Y = 1.24m)
  slotX: -0.872,
  slotY: 1.24,
  slotZ: -0.20,
  // Recessed PCI privacy-shielded tactile 16-key metallic EPP keypad (Y = 1.04m, 26 deg slope, 100% static)
  keypadX: -0.808,
  keypadY: 1.04,
  keypadZ: -0.015,
  // Motorized brushed-stainless S1/S2 cash presenter bay (Y = 0.92m)
  cashBayX: -0.718,
  cashBayY: 0.92,
  cashBayZ: -0.13,
  // Beveled 80mm thermal receipt printer throat (Y = 1.42m beside display)
  receiptX: -0.892,
  receiptY: 1.42,
  receiptZ: -0.20,
};

// Cloned debit card ISO/IEC 7810 ID-1 dimensions (meters)
export const CARD_DIMS = {
  length: 0.0856,
  width: 0.05398,
  thickness: 0.0009,
};

export type Sc02CameraId = 'cam1' | 'cam2' | 'cam3' | 'cam4' | 'orbit';

export interface Sc02CameraPreset {
  id: Sc02CameraId;
  camCode: string;
  label: string;
  lensLabel: string;
  shortKey: string;
}

export const SC02_CAMERA_PRESETS: Sc02CameraPreset[] = [
  { id: 'cam1', camCode: 'CAM_01_Cabin_Dolly', label: 'Cabin Dolly', lensLabel: '38mm f/2.8', shortKey: '1' },
  { id: 'cam2', camCode: 'CAM_02_CardSlot_Macro', label: 'Card Macro', lensLabel: '95mm f/2.0', shortKey: '2' },
  { id: 'cam3', camCode: 'CAM_03_Screen_To_Cash', label: 'Screen-Cash', lensLabel: '72mm f/2.2', shortKey: '3' },
  { id: 'cam4', camCode: 'CAM_04_CCTV_HighCorner', label: 'CCTV Corner', lensLabel: '26mm f/5.6', shortKey: '4' },
  { id: 'orbit', camCode: 'CAM_05_Free_Orbit', label: 'Free Orbit', lensLabel: '45mm', shortKey: '5' },
];

export interface Sc02Chapter {
  id: string;
  label: string;
  frame: number;
}

export const SC02_CHAPTERS: Sc02Chapter[] = [
  { id: 'docked', label: 'Docked Card', frame: 20 },
  { id: 'intake', label: 'Roller Intake', frame: 64 },
  { id: 'override', label: 'Proxy Override', frame: 124 },
  { id: 'dispense', label: 'Cash Dispense', frame: 236 },
];

export type AtmScreenPhase = 'detected' | 'auth' | 'override' | 'dispensing';

export interface Sc02FrameState {
  frameIndex: number; // 1..288
  tSec: number; // 0..12.0
  progress: number; // 0..1
  istTime: string; // 15:14:04 IST -> 15:14:16 IST
  isoStatus: string;
  batchLossCrore: number;
  txCount: number;
  screenPhase: AtmScreenPhase;
  authProgress: number; // 0..1 during frames 49..111
  // MEEI card-slot LED: authentic ATM green (#24C868) f1..111 -> Stamp Vermilion (#E82418) f112..288
  ledIsVermilion: boolean;
  ledIntensity: number;
  slotLightIntensity: number; // localized practical LED spill grazing brushed steel
  // Subtle organic cabin atmosphere (deterministic from tSec)
  ceilingBallastShimmer: number; // ~0.985..1.015 (±1.5% realistic LED ballast hum)
  acDraftFlutter: number; // -1..+1 gentle airflow flutter for stray floor receipt & hanging receipt tip
  // Mechanically driven debit card (docked 46mm -> 2-stage roller intake w/ 4-frame hesitation -> eject 38mm)
  cardPos: [number, number, number];
  cardProtrusionMeters: number;
  cardVisible: boolean;
  // Exterior 3:00 AM passing-traffic headlight (3600K) + subtle distant taillight red hint (f72..172)
  headlightProgress: number; // 0..1 travel along exterior street
  headlightIntensity: number; // 0..1 smooth exterior headlight brightness envelope
  taillightIntensity: number; // 0..1 brief subtle distant taillight red tint (f144..172)
  // Motorized cash presenter bay (with 1.5mm mechanical spring-settle overshoot) & 36-segment thermal receipt
  shutterOpen: number; // 0..1 (f156..176)
  shutterOvershootMeters: number; // damped 1.5mm mechanical spring settle at top stop
  cashBayLightIntensity: number; // 0..1 fades up cleanly as shutter retracts
  cashSlideMeters: number; // 0..0.052m (f172..220)
  receiptFeedMeters: number; // 0..0.062m (f204..258)
}

export interface Sc02CameraPose {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  focusDistance: number;
  aperture: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Weighted cinema quintic smooth S-curve easing (zero robotic linear start/stop)
 */
export function cinemaEase(x: number): number {
  const t = clamp01(x);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Smooth deceleration curve for mechanical drive settling
 */
function easeOutCubic(x: number): number {
  const t = clamp01(x);
  return 1 - (1 - t) * (1 - t) * (1 - t);
}

function segmentEase(frame: number, f0: number, f1: number): number {
  return cinemaEase((frame - f0) / Math.max(1e-5, f1 - f0));
}

export function frameToSec(frameIndex: number): number {
  const clamped = Math.max(1, Math.min(SC02_TOTAL_FRAMES, frameIndex));
  return ((clamped - 1) / (SC02_TOTAL_FRAMES - 1)) * SC02_DURATION_SEC;
}

export function secToFrame(tSec: number): number {
  const clamped = Math.max(0, Math.min(SC02_DURATION_SEC, tSec));
  return Math.max(
    1,
    Math.min(SC02_TOTAL_FRAMES, Math.round((clamped / SC02_DURATION_SEC) * (SC02_TOTAL_FRAMES - 1)) + 1),
  );
}

export function evaluateSc02State(frameInput: number): Sc02FrameState {
  const frame = Math.max(1, Math.min(SC02_TOTAL_FRAMES, frameInput));
  const frameIndex = Math.round(frame);
  const progress = (frame - 1) / (SC02_TOTAL_FRAMES - 1);
  const tSec = progress * SC02_DURATION_SEC;

  // IST timecode synced 15:14:04 -> 15:14:16
  const totalSec = 15 * 3600 + 14 * 60 + 4 + Math.floor(tSec + 1e-4);
  const hh = Math.floor(totalSec / 3600);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  const istTime = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')} IST`;

  // Authentic 4-phase 2018 Indian ATM UI choreography:
  // f1..48    -> CARD DETECTED — INITIALIZING
  // f49..111  -> PROCESSING TRANSACTION... / ISO-8583 AUTH -> SWITCH
  // f112..158 -> ROUTE INTERCEPTED // PROXY_SW_01 / ISO-8583 RESP: 00 [APPROVED]
  // f159..288 -> PLEASE COLLECT CASH / DISPENSING NOTES
  let screenPhase: AtmScreenPhase = 'detected';
  if (frame >= 159) {
    screenPhase = 'dispensing';
  } else if (frame >= 112) {
    screenPhase = 'override';
  } else if (frame >= 49) {
    screenPhase = 'auth';
  }

  const authProgress = segmentEase(frame, 49, 110);

  // MEEI Card-Slot LED: pulses realistic ATM green (#24C868) f1..111, snaps sharply to Stamp Vermilion (#E82418) at f112
  const ledIsVermilion = frame >= 112;
  const greenPulse = 0.56 + 0.44 * Math.sin(tSec * 4.4);
  const ledIntensity = ledIsVermilion ? 1.0 : greenPulse;
  const slotLightIntensity = ledIsVermilion
    ? 0.42 + 0.16 * segmentEase(frame, 112, 118)
    : 0.24 * greenPulse;

  // Subtle organic cabin atmosphere (deterministic from elapsed seconds, never random flicker)
  const ceilingBallastShimmer =
    1.0 + 0.009 * Math.sin(tSec * 11.3) + 0.006 * Math.sin(tSec * 27.1 + 1.4);
  const acDraftFlutter =
    0.65 * Math.sin(tSec * 2.8 + 0.4) + 0.35 * Math.sin(tSec * 6.1 + 1.9);

  // Forensic telemetry counters
  const txRamp = segmentEase(frame, 112, 268);
  const txCount = Math.round(lerp(14831, 14849, txRamp));
  const batchLossCrore = Number(lerp(80.12, 80.50, txRamp).toFixed(2));
  const isoStatus = frame >= 112 ? '00 APPROVED' : frame >= 49 ? 'AUTH ROUTING' : 'CARD DETECTED';

  // --- TWO-STAGE MOTORIZED ROLLER CARD CHOREOGRAPHY (ZERO GHOST HANDS) ---
  // f1..40:   Docked 46mm protruding outside slotX (gold EMV chip & embossed digits razor-sharp)
  // f40..50:  Stage-1 brief initial mechanical tug (10mm inward)
  // f50..54:  4-frame micro-hesitation as magnetic stripe / chip read head engages
  // f54..88:  Stage-2 smooth decisive motorized intake (36mm -> cleanly swallowed inside dark throat)
  // f88..236: Fully seated inside dark roller chamber (cardVisible = false f89..235)
  // f236..264: Motorized rollers eject cloned card 38mm back out and settle through f288
  const halfCardL = CARD_DIMS.length / 2; // 0.0428m
  const stage1Tug = segmentEase(frame, 40, 50);
  const stage2Intake = segmentEase(frame, 54, 88);
  const ejectPhase = easeOutCubic((frame - 236) / (264 - 236));

  const dockedProtrusion = 0.046; // 46mm outside throat mouth
  const ingestedProtrusion = 0.0; // flush/recessed inside mouth
  let cardProtrusionMeters = dockedProtrusion;
  if (frame < 40) {
    cardProtrusionMeters = dockedProtrusion;
  } else if (frame < 50) {
    cardProtrusionMeters = dockedProtrusion - stage1Tug * 0.010;
  } else if (frame < 54) {
    // 4-frame magnetic/chip read head hesitation
    cardProtrusionMeters = dockedProtrusion - 0.010;
  } else if (frame < 88) {
    cardProtrusionMeters = dockedProtrusion - 0.010 - stage2Intake * 0.036;
  } else if (frame < 236) {
    cardProtrusionMeters = ingestedProtrusion;
  } else {
    cardProtrusionMeters = ingestedProtrusion + ejectPhase * 0.038;
  }

  // Slight internal seating tuck (-7mm) once ingested so zero card edge peeks past the beveled lip at f124
  const throatSeatTuck = segmentEase(frame, 82, 89) * (1 - segmentEase(frame, 236, 241)) * 0.007;
  const cardCenterX = ATM_ANCHOR.slotX + (cardProtrusionMeters - throatSeatTuck) - halfCardL;
  const cardVisible = frame < 89 || frame >= 235;

  // --- EXTERIOR 3:00 AM PASSING TRAFFIC HEADLIGHT (3600K) + SUBTLE TAILLIGHT HINT (f72..172) ---
  const headlightProgress = clamp01((frame - 72) / (172 - 72));
  const hlIn = segmentEase(frame, 72, 108);
  const hlOut = 1 - segmentEase(frame, 134, 172);
  const headlightIntensity = frame >= 72 && frame <= 172 ? hlIn * hlOut : 0;

  // Brief subtle distant taillight red hint as vehicle passes beyond the doorway (f144..172)
  const tlIn = segmentEase(frame, 144, 156);
  const tlOut = 1 - segmentEase(frame, 160, 174);
  const taillightIntensity = frame >= 144 && frame <= 174 ? tlIn * tlOut : 0;

  // --- MOTORIZED CASH PRESENTER SHUTTER (1.5mm SPRING-SETTLE OVERSHOOT) & 20-SHEET STACK ---
  const shutterOpen = segmentEase(frame, 156, 176);
  let shutterOvershootMeters = 0;
  if (frame > 175 && frame < 196) {
    const dtSpring = (frame - 175) / SC02_FPS;
    shutterOvershootMeters = 0.0015 * Math.sin(dtSpring * 20.0) * Math.exp(-dtSpring * 6.5);
  }
  const cashBayLightIntensity = segmentEase(frame, 156, 174);
  const cashSlideMeters = easeOutCubic((frame - 172) / (220 - 172)) * 0.052; // 52mm smooth presentation
  const receiptFeedMeters = segmentEase(frame, 204, 258) * 0.062; // 62mm gravity-curled thermal strip

  return {
    frameIndex,
    tSec,
    progress,
    istTime,
    isoStatus,
    batchLossCrore,
    txCount,
    screenPhase,
    authProgress,
    ledIsVermilion,
    ledIntensity,
    slotLightIntensity,
    ceilingBallastShimmer,
    acDraftFlutter,
    cardPos: [cardCenterX, ATM_ANCHOR.slotY, ATM_ANCHOR.slotZ],
    cardProtrusionMeters,
    cardVisible,
    headlightProgress,
    headlightIntensity,
    taillightIntensity,
    shutterOpen,
    shutterOvershootMeters,
    cashBayLightIntensity,
    cashSlideMeters,
    receiptFeedMeters,
  };
}

/**
 * 4 Cinema-Directed Cameras strictly inside the 2.15m W x 2.35m D x 2.58m H Indian Cosmos ATM cabin:
 * - CAM_01_Cabin_Dolly (38mm f/2.8): Weighted dolly push-in from near the frosted door past doormat,
 *   stray floor receipt, stainless bin, PVC conduits & Split AC straight into the Cosmos ATM kiosk
 *   as exterior warm sodium light & passing headlight wash diagonally across scuffed vitrified tiles.
 * - CAM_02_CardSlot_Macro (95mm f/2.0): Ultra-slow 12cm lateral macro slider skimming past the anisotropic
 *   scratched stainless MEEI throat, embossed cloned card, and gold EMV chip, with smooth animated focus rack
 *   from card edge (f1..88) -> glowing vermilion LED & smudged optical screen glass behind (f88..288).
 * - CAM_03_Screen_To_Cash (72mm f/2.2): Fluid vertical boom descent from smudged 15" dual-layer screen
 *   (ISO-8583 RESP: 00 [APPROVED]) down past the static metallic EPP keypad onto the retracting steel shutter,
 *   illuminated 20-sheet Indian banknote stack, and curling thermal receipt.
 * - CAM_04_CCTV_HighCorner (26mm f/5.6): Authentic high-corner surveillance lens framing the tight tiled
 *   Indian cabin, Split AC, fire extinguisher, frosted door headlight wash, doormat, and active machine.
 */
export function evaluateSc02Camera(mode: Sc02CameraId, frameInput: number): Sc02CameraPose {
  const frame = Math.max(1, Math.min(SC02_TOTAL_FRAMES, frameInput));
  const p = cinemaEase((frame - 1) / (SC02_TOTAL_FRAMES - 1));
  const tSec = ((frame - 1) / (SC02_TOTAL_FRAMES - 1)) * SC02_DURATION_SEC;

  // Imperceptible organic dolly lens breathing (zero handheld shake)
  const driftX = Math.sin(tSec * 0.52) * 0.0009;
  const driftY = Math.cos(tSec * 0.39) * 0.0007;

  if (mode === 'cam2') {
    // 95mm f/2.0 lateral macro slider (12cm glide along Z, f1..232, gently settling through f288)
    const macroP = segmentEase(frame, 1, 240);
    const px = lerp(-0.515, -0.535, macroP) + driftX * 0.3;
    const py = lerp(1.312, 1.290, macroP) + driftY * 0.3;
    const pz = lerp(0.115, -0.005, macroP); // 12cm smooth lateral macro glide

    // Focus rack from docked card edge & gold EMV chip (f1..84) -> vermilion MEEI LED & scratched bezel (f84..136)
    const rackP = segmentEase(frame, 84, 136);
    const tx = lerp(ATM_ANCHOR.slotX + 0.024, ATM_ANCHOR.slotX - 0.004, rackP);
    const ty = lerp(ATM_ANCHOR.slotY + 0.002, ATM_ANCHOR.slotY + 0.011, rackP);
    const tz = ATM_ANCHOR.slotZ;

    const cardEdgeDist = Math.hypot(
      px - (ATM_ANCHOR.slotX + 0.028),
      py - ATM_ANCHOR.slotY,
      pz - ATM_ANCHOR.slotZ,
    );
    const bezelDist = Math.hypot(
      px - (ATM_ANCHOR.slotX - 0.002),
      py - (ATM_ANCHOR.slotY + 0.015),
      pz - ATM_ANCHOR.slotZ,
    );
    const focusDistance = lerp(cardEdgeDist, bezelDist, rackP);

    return {
      position: [px, py, pz],
      target: [tx, ty, tz],
      fov: 19.2, // 95mm cinema macro optical framing
      focusDistance,
      aperture: 0.0018,
    };
  }

  if (mode === 'cam3') {
    // 72mm f/2.2 fluid boom-and-arc descent:
    // f1..144: tight on smudged 15" dual-layer optical display (ISO-8583 RESP: 00 [APPROVED])
    // f144..234: descends & arcs cleanly to compose full display + curling receipt + MEEI slot + keypad + open cash stack
    const glide = segmentEase(frame, 144, 232);

    const px = lerp(-0.30, 0.16, glide) + driftX * 0.45;
    const py = lerp(1.42, 1.22, glide) + driftY * 0.45;
    const pz = lerp(0.17, 0.34, glide);

    const tx = lerp(ATM_ANCHOR.screenX + 0.02, -0.80, glide);
    const ty = lerp(ATM_ANCHOR.screenY, 1.185, glide);
    const tz = lerp(ATM_ANCHOR.screenZ - 0.02, -0.085, glide);

    const focusDistance = Math.hypot(px - tx, py - ty, pz - tz);
    return {
      position: [px, py, pz],
      target: [tx, ty, tz],
      fov: lerp(25, 36.5, glide),
      focusDistance,
      aperture: 0.00095,
    };
  }

  if (mode === 'cam4') {
    // Authentic high-corner 26mm f/5.6 CCTV surveillance angle inside 2.15m x 2.35m x 2.58m bounds
    // Locked-off ceiling dome (2.8 mm lens on a 1/3" sensor ~ 100� H / 64� V): no drift, no breathing
    const px = 0.80;
    const py = 2.44;
    const pz = 0.96;

    const tx = -0.54;
    const ty = 0.94;
    const tz = -0.20;
    const focusDistance = Math.hypot(px - tx, py - ty, pz - tz);

    return {
      position: [px, py, pz],
      target: [tx, ty, tz],
      fov: 64,
      focusDistance,
      aperture: 0.00016,
    };
  }

  // CAM_01_Cabin_Dolly (38mm f/2.8): Weighted 36cm dolly push-in framing the full Cosmos Bank backlit header,
  // Split AC, crimson fire extinguisher, warm sodium frosted PUSH/PULL door, stainless bin, and foreground E-01 tent
  const startPos: [number, number, number] = [0.83, 1.24, 0.96];
  const endPos: [number, number, number] = [0.51, 1.18, 0.78]; // ~36.7cm weighted dolly push-in
  const px = lerp(startPos[0], endPos[0], p) + driftX;
  const py = lerp(startPos[1], endPos[1], p) + driftY;
  const pz = lerp(startPos[2], endPos[2], p);

  const tx = lerp(-0.62, -0.78, p);
  const ty = lerp(1.06, 1.10, p);
  const tz = lerp(-0.18, -0.14, p);

  const focusDistance = Math.hypot(px - tx, py - ty, pz - tz);
  return {
    position: [px, py, pz],
    target: [tx, ty, tz],
    fov: 59,
    focusDistance,
    aperture: 0.00058,
  };
}
