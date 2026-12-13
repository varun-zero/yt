export const SC05_FPS = 24;

export type Sc05ShotId =
  | 'shot_01_map_spread'
  | 'shot_02_fbi_alert'
  | 'shot_03_title_card'
  | 'shot_04_cosmos_photo'
  | 'shot_05_atm_ledger'
  | 'shot_06_ar_macro'
  | 'shot_07_mules_dossier'
  | 'shot_08_un_p51_macro'
  | 'shot_09_four_records'
  | 'shot_10_verdict'
  | 'shot_11_blood_map';

export type Sc05CameraMode = 'hero' | 'orbit';

export interface Sc05ShotMeta {
  id: Sc05ShotId;
  shortLabel: string;
  title: string;
  beat: string;
  totalFrames: number;
  durationSec: number;
  lensMm: number;
  aperture: string;
}

export const SC05_SHOTS: ReadonlyArray<Sc05ShotMeta> = [
  {
    id: 'shot_01_map_spread',
    shortLabel: '01 Map Spread',
    title: 'Global Cash-Out Spread',
    beat: 'Cold Open · India -> Canada -> UK -> Russia -> Hong Kong -> 28 Countries',
    totalFrames: 288,
    durationSec: 12,
    lensMm: 42,
    aperture: 'f/2.8',
  },
  {
    id: 'shot_02_fbi_alert',
    shortLabel: '02 FBI Alert',
    title: 'FBI Confidential Alert',
    beat: 'Cold Open · Global ATM Cash-Out Scheme · Unknown Card Issuer',
    totalFrames: 192,
    durationSec: 8,
    lensMm: 55,
    aperture: 'f/2.4',
  },
  {
    id: 'shot_03_title_card',
    shortLabel: '03 Title Card',
    title: 'The Switch That Lied',
    beat: 'Cold Open Sting · Honed Slate & Brushed Brass',
    totalFrames: 192,
    durationSec: 8,
    lensMm: 50,
    aperture: 'f/2.8',
  },
  {
    id: 'shot_04_cosmos_photo',
    shortLabel: '04 Cosmos Pune',
    title: 'Cosmos Bank Building, Pune',
    beat: 'Act 1 · Archival Glossy Print · Near Omkareshwar, Pune',
    totalFrames: 192,
    durationSec: 8,
    lensMm: 65,
    aperture: 'f/2.4',
  },
  {
    id: 'shot_05_atm_ledger',
    shortLabel: '05 ATM Ledger',
    title: '₹84.74 Cr Cash-Out Ledger',
    beat: 'Act 1 · ₹81.99 Cr Visa + ₹2.75 Cr RuPay Breakdown',
    totalFrames: 192,
    durationSec: 8,
    lensMm: 58,
    aperture: 'f/2.2',
  },
  {
    id: 'shot_06_ar_macro',
    shortLabel: '06 AR Macro',
    title: 'Cosmos AR 2018–19 Macro',
    beat: 'Act 3 · "SWIFT Payment was traced in just 15 minutes."',
    totalFrames: 192,
    durationSec: 8,
    lensMm: 85,
    aperture: 'f/2.0',
  },
  {
    id: 'shot_07_mules_dossier',
    shortLabel: '07 Mules Dossier',
    title: 'Mules & Bombay HC Order',
    beat: 'Act 4 · Stacked Dossier Cards -> Bombay HC Bail Order',
    totalFrames: 192,
    durationSec: 8,
    lensMm: 68,
    aperture: 'f/2.0',
  },
  {
    id: 'shot_08_un_p51_macro',
    shortLabel: '08 UN S/2019/171',
    title: 'UN Panel Report S/2019/171 p.51',
    beat: 'Act 5 · $13.5 Million & Three Layers of Defence · INTERPOL',
    totalFrames: 192,
    durationSec: 8,
    lensMm: 85,
    aperture: 'f/2.0',
  },
  {
    id: 'shot_09_four_records',
    shortLabel: '09 Four Records',
    title: 'Four Records, One Trail',
    beat: 'Act 5 · UN Panel / US-CERT CISA / Pune Police / Pune Special Court',
    totalFrames: 192,
    durationSec: 8,
    lensMm: 52,
    aperture: 'f/2.8',
  },
  {
    id: 'shot_10_verdict',
    shortLabel: '10 Verdict',
    title: 'Recovery & Convictions',
    beat: 'Epilogue · Feb 2020 ₹5.72 Cr Recovered · Apr 2023 11 Convicted',
    totalFrames: 192,
    durationSec: 8,
    lensMm: 55,
    aperture: 'f/2.4',
  },
  {
    id: 'shot_11_blood_map',
    shortLabel: '11 Blood Map',
    title: 'Cold Open · Arterial Map Spread',
    beat: 'Cold Open · India -> Canada -> UK -> Russia -> Hong Kong -> 28 Countries',
    totalFrames: 288,
    durationSec: 12,
    lensMm: 42,
    aperture: 'f/2.8',
  },
];

export const SC05_SHOT_MAP: Record<Sc05ShotId, Sc05ShotMeta> = Object.fromEntries(
  SC05_SHOTS.map((s) => [s.id, s]),
) as Record<Sc05ShotId, Sc05ShotMeta>;

export function resolveSc05ShotId(raw?: string | null): Sc05ShotId {
  if (!raw) return 'shot_01_map_spread';
  const norm = raw.trim().toLowerCase();
  if (norm in SC05_SHOT_MAP) return norm as Sc05ShotId;
  if (norm === 'blood_map' || norm === 'cold_open_map' || norm === 'video_11') {
    return 'shot_11_blood_map';
  }
  const byIndex = SC05_SHOTS.find(
    (s, idx) => norm === String(idx + 1) || norm === `0${idx + 1}` || norm === `shot_${idx + 1}`,
  );
  return byIndex ? byIndex.id : 'shot_01_map_spread';
}

export interface Sc05MapSpreadState {
  india: number; // 0..1 (f1..45)
  canada: number; // 0..1 (f45..90)
  uk: number; // 0..1 (f90..125)
  russia: number; // 0..1 (f125..165)
  hongKong: number; // 0..1 (f165..195)
  wave1: number; // 0..1 (f195..238)
  wave2: number; // 0..1 (f208..250)
  wave3: number; // 0..1 (f220..262)
  activeCount: number; // 0..28 affected countries
  activeRegionLabel: string;
}

export interface Sc05CameraPose {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  focusDistance: number;
  focusRange: number;
  bokehScale: number;
  lampPos: [number, number, number];
  lampTarget: [number, number, number];
  lampIntensityMul: number;
}

export interface Sc05FrameState {
  shotId: Sc05ShotId;
  shotMeta: Sc05ShotMeta;
  frameIndex: number;
  frameFloat: number;
  totalFrames: number;
  timeSec: number;
  progress: number;
  mapSpread: Sc05MapSpreadState;
  /** Shot 02: vermilion UNIDENTIFIED TARGET rubber stamp impact (0..1) */
  fbiStampProgress: number;
  /** Shot 06: vermilion highlighter sweep over "SWIFT Payment was traced in just 15 minutes." */
  arHighlightProgress: number;
  /** Shot 08: vermilion highlighter sweep #1 ("about $13.5 million was withdrawn from Cosmos Bank") */
  unHighlight1Progress: number;
  /** Shot 08: vermilion highlighter sweep #2 ("bypassed three main layers of defence... INTERPOL") */
  unHighlight2Progress: number;
  /** Shot 07: rack-focus mix 0=front mules card -> 1=Bombay HC order sheet */
  mulesRackFocus: number;
  /** Shot 10: lamp dim multiplier (1 -> 0.08 into darkness f132..192) */
  verdictDimFactor: number;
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

export function frameToSec(shotId: Sc05ShotId, frame: number): number {
  const meta = SC05_SHOT_MAP[shotId];
  const clamped = Math.max(1, Math.min(meta.totalFrames, frame));
  return ((clamped - 1) / (meta.totalFrames - 1)) * meta.durationSec;
}

export function secToFrame(shotId: Sc05ShotId, sec: number): number {
  const meta = SC05_SHOT_MAP[shotId];
  const t = clamp01(sec / meta.durationSec);
  return 1 + t * (meta.totalFrames - 1);
}

export function evaluateMapSpread(frameFloat: number): Sc05MapSpreadState {
  const india = smootherstep(3, 44, frameFloat);
  const canada = smootherstep(46, 89, frameFloat);
  const uk = smootherstep(91, 124, frameFloat);
  const russia = smootherstep(126, 164, frameFloat);
  const hongKong = smootherstep(166, 194, frameFloat);
  const wave1 = smootherstep(195, 236, frameFloat);
  const wave2 = smootherstep(208, 249, frameFloat);
  const wave3 = smootherstep(220, 260, frameFloat);

  let activeCount = 0;
  let activeRegionLabel = 'PUNE ORIGIN';
  if (frameFloat >= 4) {
    activeCount = 1;
    activeRegionLabel = 'INDIA · PUNE';
  }
  if (frameFloat >= 46) {
    activeCount = 2;
    activeRegionLabel = 'CANADA';
  }
  if (frameFloat >= 91) {
    activeCount = 3;
    activeRegionLabel = 'UNITED KINGDOM';
  }
  if (frameFloat >= 126) {
    activeCount = 4;
    activeRegionLabel = 'RUSSIA';
  }
  if (frameFloat >= 166) {
    activeCount = 5;
    activeRegionLabel = 'HONG KONG';
  }
  if (frameFloat >= 195) {
    const waveProgress = clamp01((frameFloat - 195) / 62);
    activeCount = Math.min(28, 5 + Math.round(waveProgress * 23));
    activeRegionLabel = activeCount >= 28 ? '28 COUNTRIES AFFECTED' : `GLOBAL BLITZ · ${activeCount}/28`;
  }

  return {
    india,
    canada,
    uk,
    russia,
    hongKong,
    wave1,
    wave2,
    wave3,
    activeCount,
    activeRegionLabel,
  };
}

export function evaluateBloodMapSpread(frameFloat: number): Sc05MapSpreadState {
  // Exact Cold Open narration timing (12s / 288 frames @ 24 fps):
  // f001-f045: India (from Pune) -> f045-f085: Canada -> f085-f115: UK ->
  // f115-f155: Russia -> f155-f185: Hong Kong -> f185-f260: 28-country wave -> f260-f288 settle
  const india = smootherstep(1, 45, frameFloat);
  const canada = smootherstep(45, 85, frameFloat);
  const uk = smootherstep(85, 115, frameFloat);
  const russia = smootherstep(115, 155, frameFloat);
  const hongKong = smootherstep(155, 185, frameFloat);
  const wave1 = smootherstep(185, 232, frameFloat);
  const wave2 = smootherstep(200, 246, frameFloat);
  const wave3 = smootherstep(214, 260, frameFloat);

  let activeCount = 1;
  let activeRegionLabel = 'INDIA · PUNE';
  if (frameFloat >= 45) {
    activeCount = 2;
    activeRegionLabel = 'CANADA';
  }
  if (frameFloat >= 85) {
    activeCount = 3;
    activeRegionLabel = 'UNITED KINGDOM';
  }
  if (frameFloat >= 115) {
    activeCount = 4;
    activeRegionLabel = 'RUSSIA';
  }
  if (frameFloat >= 155) {
    activeCount = 5;
    activeRegionLabel = 'HONG KONG';
  }
  if (frameFloat >= 185) {
    const waveProgress = clamp01((frameFloat - 185) / 75);
    activeCount = Math.min(28, 5 + Math.round(waveProgress * 23));
    activeRegionLabel = activeCount >= 28 ? '28 COUNTRIES AFFECTED' : `GLOBAL BLITZ · ${activeCount}/28`;
  }

  return {
    india,
    canada,
    uk,
    russia,
    hongKong,
    wave1,
    wave2,
    wave3,
    activeCount,
    activeRegionLabel,
  };
}

export function evaluateSc05State(shotId: Sc05ShotId, frameInput: number): Sc05FrameState {
  const shotMeta = SC05_SHOT_MAP[shotId];
  const totalFrames = shotMeta.totalFrames;
  const frameFloat = Math.max(1, Math.min(totalFrames, frameInput));
  const frameIndex = Math.round(frameFloat);
  const progress = (frameFloat - 1) / (totalFrames - 1);
  const timeSec = progress * shotMeta.durationSec;

  const mapSpread = shotId === 'shot_11_blood_map'
    ? evaluateBloodMapSpread(frameFloat)
    : evaluateMapSpread(frameFloat);
  const fbiStampProgress = smoothstep(56, 76, frameFloat);
  const arHighlightProgress = smootherstep(44, 112, frameFloat);
  const unHighlight1Progress = smootherstep(30, 74, frameFloat);
  const unHighlight2Progress = smootherstep(76, 118, frameFloat);
  const mulesRackFocus = smootherstep(78, 126, frameFloat);
  const verdictDimFactor = 1.0 - 0.90 * smootherstep(126, 190, frameFloat);

  return {
    shotId,
    shotMeta,
    frameIndex,
    frameFloat,
    totalFrames,
    timeSec,
    progress,
    mapSpread,
    fbiStampProgress,
    arHighlightProgress,
    unHighlight1Progress,
    unHighlight2Progress,
    mulesRackFocus,
    verdictDimFactor,
  };
}

/**
 * Computes world-space distance between camera and look-at target for optical DoF focusing.
 */
function dist3(a: readonly [number, number, number], b: readonly [number, number, number]): number {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Evaluates deterministic cinema camera & warm desk-lamp choreography for each of the 10 shots.
 * Desk tabletop sits flush at Y = 0.000m (2.40m W x 1.60m D).
 */
export function evaluateSc05CameraPose(shotId: Sc05ShotId, frameInput: number): Sc05CameraPose {
  const meta = SC05_SHOT_MAP[shotId];
  const f = Math.max(1, Math.min(meta.totalFrames, frameInput));
  const u = (f - 1) / (meta.totalFrames - 1);
  const drift = smootherstep(0, 1, u);

  if (shotId === 'shot_11_blood_map') {
    // 12s (288f) Cold Open arterial blood-spread map camera choreography across 1.50m x 0.85m archival map:
    // f001-f045 India (Pune) -> f045-f085 Canada -> f085-f115 UK -> f115-f155 Russia ->
    // f155-f185 Hong Kong -> f185-f260 28-country wave -> f260-f288 crane settle
    const p1 = smootherstep(1, 45, f);
    const p2 = smootherstep(45, 85, f);
    const p3 = smootherstep(85, 115, f);
    const p4 = smootherstep(115, 155, f);
    const p5 = smootherstep(155, 185, f);
    const p6 = smootherstep(185, 260, f);
    const p7 = smootherstep(260, 288, f);

    // f001-f045: tight warm overhead push-drift over Pune & Indian subcontinent
    let px = lerp(0.32, 0.28, p1);
    let py = lerp(0.41, 0.49, p1);
    let pz = lerp(0.26, 0.32, p1);
    let tx = lerp(0.30, 0.28, p1);
    let tz = lerp(-0.045, -0.055, p1);

    // f045-f085: sweep west across Canada
    px = lerp(px, -0.24, p2);
    py = lerp(py, 0.67, p2);
    pz = lerp(pz, 0.36, p2);
    tx = lerp(tx, -0.29, p2);
    tz = lerp(tz, -0.15, p2);

    // f085-f115: glide over UK & North Atlantic
    px = lerp(px, -0.03, p3);
    py = lerp(py, 0.68, p3);
    pz = lerp(pz, 0.38, p3);
    tx = lerp(tx, 0.0, p3);
    tz = lerp(tz, -0.17, p3);

    // f115-f155: widen over Russia & Eurasia
    px = lerp(px, 0.09, p4);
    py = lerp(py, 0.88, p4);
    pz = lerp(pz, 0.48, p4);
    tx = lerp(tx, 0.10, p4);
    tz = lerp(tz, -0.15, p4);

    // f155-f185: tuck cleanly toward East Asia for Hong Kong ink ring & mono label
    px = lerp(px, 0.32, p5);
    py = lerp(py, 0.72, p5);
    pz = lerp(pz, 0.42, p5);
    tx = lerp(tx, 0.34, p5);
    tz = lerp(tz, -0.06, p5);

    // f185-f260: crane smoothly up to commanding wide view over all 28 crimson-soaked nations & full map border
    px = lerp(px, 0.0, p6);
    py = lerp(py, 1.30, p6);
    pz = lerp(pz, 0.58, p6);
    tx = lerp(tx, 0.0, p6);
    tz = lerp(tz, -0.015, p6);

    // f260-f288: subtle dramatic hold & slow crane pull-out
    px = lerp(px, -0.01, p7);
    py = lerp(py, 1.35, p7);
    pz = lerp(pz, 0.61, p7);

    const pos: [number, number, number] = [px, py, pz];
    const target: [number, number, number] = [tx, 0.002, tz];
    return {
      position: pos,
      target,
      fov: 38,
      focusDistance: dist3(pos, target),
      focusRange: lerp(0.32, 1.35, smootherstep(36, 200, f)),
      bokehScale: lerp(1.10, 0.45, smootherstep(36, 200, f)),
      lampPos: [lerp(0.18, -0.08, p6), 1.30, lerp(0.08, -0.14, p6)],
      lampTarget: [tx * 0.62, 0, tz * 0.62],
      lampIntensityMul: 0.76,
    };
  }

  if (shotId === 'shot_01_map_spread') {
    // 12s (288f) blood-spread map camera choreography across 1.50m x 0.85m archival map:
    // Map lon -168..+178 -> X -0.75..+0.75; lat -56..+78 -> Z +0.425..-0.425
    // Pune (73.85E, 18.52N) => X ≈ +0.299, Z ≈ -0.048
    // Toronto (-79.38W, 43.65N) => X ≈ -0.365, Z ≈ -0.207
    // London (-0.12W, 51.50N) => X ≈ -0.022, Z ≈ -0.257
    // Moscow (37.61E, 55.75N) => X ≈ +0.142, Z ≈ -0.284
    // Hong Kong (114.16E, 22.31N) => X ≈ +0.474, Z ≈ -0.072
    const p1 = smootherstep(1, 45, f);
    const p2 = smootherstep(45, 92, f);
    const p3 = smootherstep(92, 130, f);
    const p4 = smootherstep(130, 168, f);
    const p5 = smootherstep(168, 200, f);
    const p6 = smootherstep(200, 260, f);
    const p7 = smootherstep(260, 288, f);

    // Smooth piecewise keyframe blending so motion feels like a heavy fluid cinema crane
    let px = lerp(0.32, 0.28, p1);
    let py = lerp(0.42, 0.50, p1);
    let pz = lerp(0.28, 0.34, p1);
    let tx = lerp(0.30, 0.28, p1);
    let tz = lerp(-0.04, -0.05, p1);

    // Pull back & pan to Canada
    px = lerp(px, -0.22, p2);
    py = lerp(py, 0.68, p2);
    pz = lerp(pz, 0.38, p2);
    tx = lerp(tx, -0.28, p2);
    tz = lerp(tz, -0.15, p2);

    // Glide to UK & North Atlantic
    px = lerp(px, -0.02, p3);
    py = lerp(py, 0.72, p3);
    pz = lerp(pz, 0.42, p3);
    tx = lerp(tx, 0.02, p3);
    tz = lerp(tz, -0.16, p3);

    // Pull wider across Russia & Eurasia (f155 shows Canada + UK + Russia + India cleanly!)
    px = lerp(px, 0.06, p4);
    py = lerp(py, 0.88, p4);
    pz = lerp(pz, 0.52, p4);
    tx = lerp(tx, 0.04, p4);
    tz = lerp(tz, -0.12, p4);

    // Shift focus slightly east for Hong Kong bloom
    px = lerp(px, 0.24, p5);
    py = lerp(py, 0.84, p5);
    pz = lerp(pz, 0.50, p5);
    tx = lerp(tx, 0.20, p5);
    tz = lerp(tz, -0.08, p5);

    // Ease up into wide angled top-down over all 28 countries
    px = lerp(px, 0.02, p6);
    py = lerp(py, 1.16, p6);
    pz = lerp(pz, 0.56, p6);
    tx = lerp(tx, 0.01, p6);
    tz = lerp(tz, -0.03, p6);

    // Final slow optical drift f260..288
    px = lerp(px, -0.01, p7);
    py = lerp(py, 1.22, p7);
    pz = lerp(pz, 0.59, p7);

    const pos: [number, number, number] = [px, py, pz];
    const target: [number, number, number] = [tx, 0.002, tz];
    return {
      position: pos,
      target,
      fov: 38,
      focusDistance: dist3(pos, target),
      focusRange: lerp(0.32, 1.15, smootherstep(36, 210, f)),
      bokehScale: lerp(1.15, 0.55, smootherstep(36, 210, f)),
      lampPos: [lerp(0.20, -0.12, p6), 1.38, lerp(0.10, -0.14, p6)],
      lampTarget: [tx * 0.65, 0, tz * 0.65],
      lampIntensityMul: 1.0,
    };
  }

  if (shotId === 'shot_02_fbi_alert') {
    const pos: [number, number, number] = [lerp(0.14, 0.04, drift), lerp(0.56, 0.48, drift), lerp(0.46, 0.37, drift)];
    const target: [number, number, number] = [lerp(0.02, 0.0, drift), 0.004, lerp(0.02, 0.0, drift)];
    return {
      position: pos,
      target,
      fov: 33,
      focusDistance: dist3(pos, target),
      focusRange: 0.34,
      bokehScale: 1.15,
      lampPos: [-0.28, 1.18, -0.12],
      lampTarget: [0.02, 0, 0.0],
      lampIntensityMul: 1.0,
    };
  }

  if (shotId === 'shot_03_title_card') {
    const pos: [number, number, number] = [lerp(-0.04, 0.03, drift), lerp(0.62, 0.56, drift), lerp(0.36, 0.31, drift)];
    const target: [number, number, number] = [0.0, 0.002, 0.01];
    return {
      position: pos,
      target,
      fov: 34,
      focusDistance: dist3(pos, target),
      focusRange: 0.42,
      bokehScale: 0.95,
      lampPos: [-0.22, 1.08, -0.16],
      lampTarget: [0.0, 0, 0.0],
      lampIntensityMul: 0.92,
    };
  }

  if (shotId === 'shot_04_cosmos_photo') {
    const pos: [number, number, number] = [lerp(-0.09, 0.06, drift), lerp(0.46, 0.41, drift), lerp(0.35, 0.29, drift)];
    const target: [number, number, number] = [lerp(-0.02, 0.01, drift), 0.002, 0.0];
    return {
      position: pos,
      target,
      fov: 30,
      focusDistance: dist3(pos, target),
      focusRange: 0.30,
      bokehScale: 1.25,
      lampPos: [-0.30, 1.14, -0.18],
      lampTarget: [0.0, 0, 0.0],
      lampIntensityMul: 0.98,
    };
  }

  if (shotId === 'shot_05_atm_ledger') {
    const pos: [number, number, number] = [lerp(0.09, 0.02, drift), lerp(0.46, 0.41, drift), lerp(0.37, 0.31, drift)];
    const target: [number, number, number] = [0.005, 0.004, 0.0];
    return {
      position: pos,
      target,
      fov: 32,
      focusDistance: dist3(pos, target),
      focusRange: 0.34,
      bokehScale: 1.20,
      lampPos: [-0.26, 1.14, -0.14],
      lampTarget: [0.02, 0, 0.0],
      lampIntensityMul: 0.96,
    };
  }

  if (shotId === 'shot_06_ar_macro') {
    // Low-angle 85mm macro glide directly centered on "SWIFT Payment was traced in just 15 minutes."
    // World Z ≈ -0.022 corresponds to the highlighted quote; optical DoF blurs paragraphs above & below cleanly!
    const pos: [number, number, number] = [
      lerp(-0.080, -0.003, drift),
      lerp(0.155, 0.148, drift),
      lerp(0.185, 0.172, drift),
    ];
    const target: [number, number, number] = [
      lerp(-0.043, -0.023, drift),
      0.004,
      lerp(-0.018, -0.024, drift),
    ];
    return {
      position: pos,
      target,
      fov: 21.0,
      focusDistance: dist3(pos, target),
      focusRange: 0.072,
      bokehScale: 2.35,
      lampPos: [-0.36, 0.92, -0.22],
      lampTarget: [0.0, 0, -0.02],
      lampIntensityMul: 0.84,
    };
  }

  if (shotId === 'shot_07_mules_dossier') {
    // Stacked dark-lit dossier cards -> smooth optical rack-focus from front mules card to Bombay HC sheet
    const rack = smootherstep(78, 126, f);
    const pos: [number, number, number] = [
      lerp(-0.08, -0.01, drift),
      lerp(0.43, 0.45, drift),
      lerp(0.46, 0.42, drift),
    ];
    const frontCardTarget: [number, number, number] = [-0.058, 0.006, 0.062];
    const hcSheetTarget: [number, number, number] = [0.088, 0.006, -0.042];
    const target: [number, number, number] = [
      lerp(frontCardTarget[0], hcSheetTarget[0], rack * 0.55),
      0.007,
      lerp(frontCardTarget[2], hcSheetTarget[2], rack * 0.55),
    ];
    const focusDist = lerp(dist3(pos, frontCardTarget), dist3(pos, hcSheetTarget), rack);
    return {
      position: pos,
      target,
      fov: 30,
      focusDistance: focusDist,
      focusRange: 0.22,
      bokehScale: 1.50,
      lampPos: [-0.24, 1.15, -0.12],
      lampTarget: [0.02, 0, 0.01],
      lampIntensityMul: 0.96,
    };
  }

  if (shotId === 'shot_08_un_p51_macro') {
    // Low-angle 85mm macro glide directly centered over both UN S/2019/171 p.51 highlighted quotes
    // Paragraph 113 ($13.5M ... bypassed three main layers of defence ... INTERPOL) sit around world Z ≈ -0.010..+0.022
    const pos: [number, number, number] = [
      lerp(-0.088, -0.004, drift),
      lerp(0.168, 0.160, drift),
      lerp(0.211, 0.194, drift),
    ];
    const target: [number, number, number] = [
      lerp(-0.046, -0.030, drift),
      0.004,
      lerp(-0.012, 0.000, drift),
    ];
    return {
      position: pos,
      target,
      fov: 21.5,
      focusDistance: dist3(pos, target),
      focusRange: 0.082,
      bokehScale: 2.25,
      lampPos: [-0.38, 0.90, -0.18],
      lampTarget: [0.0, 0, 0.0],
      lampIntensityMul: 0.82,
    };
  }

  if (shotId === 'shot_09_four_records') {
    const pos: [number, number, number] = [lerp(-0.05, 0.04, drift), lerp(0.56, 0.50, drift), lerp(0.38, 0.33, drift)];
    const target: [number, number, number] = [0.0, 0.003, 0.0];
    return {
      position: pos,
      target,
      fov: 33,
      focusDistance: dist3(pos, target),
      focusRange: 0.40,
      bokehScale: 0.95,
      lampPos: [-0.22, 1.20, -0.14],
      lampTarget: [0.0, 0, 0.0],
      lampIntensityMul: 0.95,
    };
  }

  // shot_10_verdict: two fanned bone-paper slips beside clasp envelope as desk lamp dims into darkness
  const dimMul = 1.0 - 0.90 * smootherstep(126, 190, f);
  const pos: [number, number, number] = [lerp(0.06, -0.01, drift), lerp(0.54, 0.59, drift), lerp(0.45, 0.50, drift)];
  const target: [number, number, number] = [-0.02, 0.006, 0.0];
  return {
    position: pos,
    target,
    fov: 32,
    focusDistance: dist3(pos, target),
    focusRange: 0.36,
    bokehScale: 1.15,
    lampPos: [-0.24, 1.18, -0.14],
    lampTarget: [0.0, 0, 0.0],
    lampIntensityMul: dimMul,
  };
}
