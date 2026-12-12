export type HandSide = 'left' | 'right';
export type HandPoseName = 'relaxed' | 'card_pinch' | 'pin_tap' | 'cash_grasp';
export type ActionClipName = 'idle_guarded' | 'atm_sequence' | 'walk_stealth';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface FingerCurlSpec {
  /** MCP flexion (+rad curls toward palm) */
  curl1: number;
  /** PIP flexion */
  curl2: number;
  /** DIP flexion */
  curl3: number;
  /** Lateral finger splay around Z */
  splayZ: number;
}

export interface ThumbPoseSpec {
  /** Carpometacarpal Z rotation (+ aligns thumb toward index/palm on right hand, mirrored on left) */
  abductZ: number;
  /** Carpometacarpal X flexion */
  flex1X: number;
  /** Metacarpal Y opposition roll */
  roll1Y: number;
  /** MCP flexion */
  flex2X: number;
  /** IP tip flexion */
  flex3X: number;
}

export interface HandPoseSpec {
  thumb: ThumbPoseSpec;
  index: FingerCurlSpec;
  middle: FingerCurlSpec;
  ring: FingerCurlSpec;
  pinky: FingerCurlSpec;
}

export interface TwoBoneIkSolution {
  elbow: Vec3Tuple;
  wrist: Vec3Tuple;
  clamped: boolean;
  reachRatio: number;
}

export interface ClavicleSpineCoupling {
  clavicleElevationRad: number;
  clavicleProtractionRad: number;
  spine1YawRad: number;
  spine2YawRad: number;
  spine1PitchRad: number;
  spine2PitchRad: number;
  spine2RollRad: number;
}

export interface HeadAimSplit {
  neckYawRad: number;
  neckPitchRad: number;
  headYawRad: number;
  headPitchRad: number;
}

export interface AmbientLifeState {
  breathCycle: number;
  chestPitchRad: number;
  shoulderRiseRad: number;
  hipSwayX: number;
  hipBounceY: number;
  headDriftYawRad: number;
  headDriftPitchRad: number;
}

export interface WalkCycleAngles {
  hipYOffset: number;
  hipXOffset: number;
  hipYawRad: number;
  hipRollRad: number;
  spine2YawRad: number;
  spine2PitchRad: number;
  leftUpLegPitch: number;
  leftLegPitch: number;
  leftFootPitch: number;
  leftToePitch: number;
  rightUpLegPitch: number;
  rightLegPitch: number;
  rightFootPitch: number;
  rightToePitch: number;
  leftArmPitch: number;
  leftForeArmPitch: number;
  rightArmPitch: number;
  rightForeArmPitch: number;
}

export interface AtmSequenceTargets {
  phase: 'approach' | 'card_insert' | 'card_release' | 'pin_entry' | 'cash_collect' | 'retreat';
  /** Right hand target in character-local coordinates (character faces +Z, feet at Y=0) */
  rightHandLocal: Vec3Tuple;
  /** Right wrist desired palm-inward roll & pitch hint */
  rightHandForwardLocal: Vec3Tuple;
  rightHandUpLocal: Vec3Tuple;
  rightHandWeight: number;
  /** Left hand counter-balance target in character-local space */
  leftHandLocal: Vec3Tuple;
  leftHandWeight: number;
  rightHandPose: HandPoseName;
  leftHandPose: HandPoseName;
  /** Card prop visibility & attachment mode */
  cardInHand: boolean;
  /** 0 = fully outside slot in hand, 1 = fully swallowed inside ATM slot */
  cardSlotInsertion: number;
  /** Character-local point the head/eyes track */
  lookTargetLocal: Vec3Tuple;
  lookWeight: number;
  /** Additional guarded torso lean & crouch */
  torsoLeanPitchRad: number;
  torsoTwistYawRad: number;
  shoulderHunch: number;
  /** Pin keypad active index (0..3 or -1) for subtle visual feedback */
  activePinKeyIndex: number;
}

// ---------------- Utility Math ----------------

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function lerpVec3(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
  };
}

/**
 * Normalizes bone names from ReadyPlayerMe, Mixamo (mixamorigHips, mixamorig:Hips),
 * or Blender exports into canonical Mixamo bone identifiers (e.g. 'RightHand', 'Spine2').
 */
export function normalizeMixamoBoneName(rawName: string): string {
  if (!rawName) return '';
  let name = rawName.trim();
  // Strip common Mixamo / Blender prefixes
  name = name.replace(/^mixamorig\d*[:_.]?/i, '');
  name = name.replace(/^Armature[:_./]?/i, '');
  // Strip trailing numeric deduplication suffixes like .001
  name = name.replace(/\.\d+$/, '');
  return name;
}

// ---------------- 2-Bone Analytic Arm IK ----------------

/**
 * Analytic law-of-cosines 2-bone IK solver.
 * Guarantees exact target reach within [|L1 - L2| + eps, L1 + L2 - eps],
 * smooth non-snapping clamping outside reach, and clean pole-vector elbow orientation.
 */
export function solveAnalyticTwoBoneIk(
  root: Vec3Tuple,
  target: Vec3Tuple,
  upperLen: number,
  lowerLen: number,
  pole: Vec3Tuple,
): TwoBoneIkSolution {
  const tx = target.x - root.x;
  const ty = target.y - root.y;
  const tz = target.z - root.z;
  const rawDist = Math.hypot(tx, ty, tz);

  const minReach = Math.abs(upperLen - lowerLen) + 0.015;
  const maxReach = (upperLen + lowerLen) * 0.996;
  const clamped = rawDist > maxReach || rawDist < minReach;
  const dist = clamp(rawDist, minReach, maxReach);

  let dx = 0, dy = -1, dz = 0;
  if (rawDist > 1e-6) {
    dx = tx / rawDist;
    dy = ty / rawDist;
    dz = tz / rawDist;
  }

  // Law of cosines for shoulder angle alpha between root->target and root->elbow
  const cosAlpha = clamp(
    (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist),
    -1,
    1,
  );
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));

  // Project pole direction perpendicular to root->target axis
  const px = pole.x - root.x;
  const py = pole.y - root.y;
  const pz = pole.z - root.z;
  const proj = px * dx + py * dy + pz * dz;
  let bx = px - dx * proj;
  let by = py - dy * proj;
  let bz = pz - dz * proj;
  let bLen = Math.hypot(bx, by, bz);

  if (bLen < 1e-5) {
    // Degenerate pole collinear with target — pick safe downward/outward orthogonal vector
    const fx = Math.abs(dy) < 0.9 ? 0 : 1;
    const fy = Math.abs(dy) < 0.9 ? -1 : 0;
    const fz = 0;
    const p2 = fx * dx + fy * dy + fz * dz;
    bx = fx - dx * p2;
    by = fy - dy * p2;
    bz = fz - dz * p2;
    bLen = Math.hypot(bx, by, bz) || 1;
  }
  bx /= bLen;
  by /= bLen;
  bz /= bLen;

  const elbow: Vec3Tuple = {
    x: root.x + (dx * cosAlpha + bx * sinAlpha) * upperLen,
    y: root.y + (dy * cosAlpha + by * sinAlpha) * upperLen,
    z: root.z + (dz * cosAlpha + bz * sinAlpha) * upperLen,
  };

  const wrist: Vec3Tuple = {
    x: root.x + dx * dist,
    y: root.y + dy * dist,
    z: root.z + dz * dist,
  };

  return {
    elbow,
    wrist,
    clamped,
    reachRatio: rawDist / (upperLen + lowerLen),
  };
}

// ---------------- Automatic Clavicle & Spine Follow-Through ----------------

/**
 * Computes realistic 15-25% clavicle lift/protraction and proportional thoracic spine twist/lean
 * whenever an arm reaches forward, across the midline, or upward.
 * Coordinates are character-local (+Z forward, +Y up, +X character-left, -X character-right).
 */
export function computeClavicleAndSpineCoupling(
  side: HandSide,
  handTargetLocal: Vec3Tuple,
  shoulderLocal: Vec3Tuple,
  weight: number,
): ClavicleSpineCoupling {
  const w = clamp(weight, 0, 1);
  const dx = handTargetLocal.x - shoulderLocal.x;
  const dy = handTargetLocal.y - shoulderLocal.y;
  const dz = handTargetLocal.z - shoulderLocal.z;

  // Forward reach factor (0 when at side, 1 when reaching ~0.55m forward)
  const forwardReach = clamp(dz / 0.55, -0.25, 1.15);
  // Upward elevation relative to neutral lowered arm
  const upwardLift = clamp((dy + 0.35) / 0.55, -0.2, 1.1);
  // Cross-body reach (+ for right arm reaching toward +X left, or left arm toward -X right)
  const crossBody = side === 'right' ? clamp(dx / 0.35, -0.4, 1.0) : clamp(-dx / 0.35, -0.4, 1.0);

  // Clavicle carries 18-24% of arm lift & forward protraction (zero detached balloon shoulders!)
  const clavicleElevationRad = clamp(upwardLift * 0.16 + forwardReach * 0.06, -0.08, 0.24) * w;
  const clavicleProtractionRad = clamp(forwardReach * 0.15 + crossBody * 0.12, -0.10, 0.26) * w;

  // Thoracic spine turns gently toward the reaching side (+Y yaw turns left/+X)
  const sideSign = side === 'right' ? 1 : -1;
  const totalTwist = clamp((forwardReach * 0.085 + crossBody * 0.14) * sideSign, -0.22, 0.22) * w;
  const totalForwardPitch = clamp(forwardReach * 0.095 - upwardLift * 0.03, -0.05, 0.16) * w;
  const lateralRoll = clamp(-sideSign * (crossBody * 0.04 + upwardLift * 0.025), -0.07, 0.07) * w;

  return {
    clavicleElevationRad,
    clavicleProtractionRad,
    spine1YawRad: totalTwist * 0.40,
    spine2YawRad: totalTwist * 0.60,
    spine1PitchRad: totalForwardPitch * 0.42,
    spine2PitchRad: totalForwardPitch * 0.58,
    spine2RollRad: lateralRoll,
  };
}

// ---------------- Head Aim (40% Neck / 60% Head Split) ----------------

export function computeHeadAimSplit(
  lookTargetLocal: Vec3Tuple,
  headOriginLocal: Vec3Tuple,
  weight: number,
): HeadAimSplit {
  const w = clamp(weight, 0, 1);
  const dx = lookTargetLocal.x - headOriginLocal.x;
  const dy = lookTargetLocal.y - headOriginLocal.y;
  const dz = lookTargetLocal.z - headOriginLocal.z;
  const horiz = Math.max(0.05, Math.hypot(dx, dz));

  // Character faces +Z; positive yaw turns left (+X), positive pitch tilts chin down (-Y)
  const rawYaw = Math.atan2(dx, dz);
  const rawPitch = Math.atan2(-dy, horiz);

  const clampedYaw = clamp(rawYaw, -0.96, 0.96) * w; // +-55 deg
  const clampedPitch = clamp(rawPitch, -0.48, 0.62) * w; // -27.5 deg up to +35.5 deg down

  return {
    neckYawRad: clampedYaw * 0.40,
    neckPitchRad: clampedPitch * 0.40,
    headYawRad: clampedYaw * 0.60,
    headPitchRad: clampedPitch * 0.60,
  };
}

// ---------------- Continuous Deterministic Breathing & Micro-Life ----------------

/**
 * Deterministic ambient life evaluated strictly from continuous timeSec (= frame / 24).
 * Ensures the character is NEVER a frozen mannequin even during pauses.
 */
export function computeAmbientLifeOffsets(timeSec: number): AmbientLifeState {
  // Natural resting respiratory rate ~14 breaths/min (period ~4.25s)
  const breathPhase = timeSec * ((2 * Math.PI) / 4.25);
  const breathCycle = 0.5 - 0.5 * Math.cos(breathPhase); // smooth inhale/exhale [0..1]

  // Subtle multi-harmonic weight sway +-4mm lateral on hips
  const hipSwayX = Math.sin(timeSec * 0.62) * 0.0040 + Math.sin(timeSec * 1.18 + 0.7) * 0.0012;
  const hipBounceY = (breathCycle - 0.5) * 0.0024;

  // Thoracic inhalation gently pitches Spine2 back (-X) and elevates shoulders slightly
  const chestPitchRad = -(breathCycle - 0.5) * 0.024;
  const shoulderRiseRad = breathCycle * 0.028;

  // Quiet human micro-drift on head/neck
  const headDriftYawRad = Math.sin(timeSec * 0.47 + 0.4) * 0.022 + Math.sin(timeSec * 1.11) * 0.008;
  const headDriftPitchRad = Math.cos(timeSec * 0.53) * 0.014;

  return {
    breathCycle,
    chestPitchRad,
    shoulderRiseRad,
    hipSwayX,
    hipBounceY,
    headDriftYawRad,
    headDriftPitchRad,
  };
}

// ---------------- Anatomical 3-Phalanx Hand Pose Library ----------------

export const HAND_POSE_LIBRARY: Record<HandPoseName, HandPoseSpec> = {
  relaxed: {
    thumb: { abductZ: 0.24, flex1X: 0.14, roll1Y: 0.18, flex2X: 0.16, flex3X: 0.14 },
    index: { curl1: 0.26, curl2: 0.30, curl3: 0.18, splayZ: 0.03 },
    middle: { curl1: 0.34, curl2: 0.38, curl3: 0.22, splayZ: 0.0 },
    ring: { curl1: 0.42, curl2: 0.48, curl3: 0.28, splayZ: -0.025 },
    pinky: { curl1: 0.50, curl2: 0.56, curl3: 0.34, splayZ: -0.05 },
  },
  card_pinch: {
    // Thumb opposes and flexes down onto the upper face of the ISO-7810 debit card;
    // index & middle pads support cleanly from underneath while ring & pinky tuck 78-86 deg out of frame.
    thumb: { abductZ: 0.62, flex1X: 0.44, roll1Y: 0.56, flex2X: 0.34, flex3X: 0.24 },
    index: { curl1: 0.38, curl2: 0.44, curl3: 0.28, splayZ: 0.03 },
    middle: { curl1: 0.48, curl2: 0.56, curl3: 0.34, splayZ: -0.01 },
    ring: { curl1: 1.28, curl2: 1.38, curl3: 0.80, splayZ: -0.04 },
    pinky: { curl1: 1.38, curl2: 1.44, curl3: 0.86, splayZ: -0.07 },
  },
  pin_tap: {
    // Fingers 3-5 (middle, ring, pinky) curled 75-90 deg into a tight natural loose fist;
    // thumb tucked gently against middle finger; ONLY index extended with natural ~14 deg arc!
    thumb: { abductZ: 0.42, flex1X: 0.48, roll1Y: 0.52, flex2X: 0.46, flex3X: 0.36 },
    index: { curl1: 0.14, curl2: 0.18, curl3: 0.12, splayZ: 0.05 },
    middle: { curl1: 1.32, curl2: 1.46, curl3: 0.88, splayZ: -0.02 },
    ring: { curl1: 1.40, curl2: 1.52, curl3: 0.94, splayZ: -0.04 },
    pinky: { curl1: 1.46, curl2: 1.54, curl3: 0.98, splayZ: -0.06 },
  },
  cash_grasp: {
    // Soft anatomical cup/pinch receiving stacked currency notes from dispenser slot
    thumb: { abductZ: 0.48, flex1X: 0.28, roll1Y: 0.42, flex2X: 0.24, flex3X: 0.22 },
    index: { curl1: 0.58, curl2: 0.66, curl3: 0.42, splayZ: 0.02 },
    middle: { curl1: 0.64, curl2: 0.72, curl3: 0.46, splayZ: 0.0 },
    ring: { curl1: 0.70, curl2: 0.78, curl3: 0.50, splayZ: -0.02 },
    pinky: { curl1: 0.78, curl2: 0.84, curl3: 0.54, splayZ: -0.04 },
  },
};

export function blendHandPoses(a: HandPoseSpec, b: HandPoseSpec, t: number): HandPoseSpec {
  const k = clamp(t, 0, 1);
  const lerpFinger = (fa: FingerCurlSpec, fb: FingerCurlSpec): FingerCurlSpec => ({
    curl1: lerp(fa.curl1, fb.curl1, k),
    curl2: lerp(fa.curl2, fb.curl2, k),
    curl3: lerp(fa.curl3, fb.curl3, k),
    splayZ: lerp(fa.splayZ, fb.splayZ, k),
  });
  return {
    thumb: {
      abductZ: lerp(a.thumb.abductZ, b.thumb.abductZ, k),
      flex1X: lerp(a.thumb.flex1X, b.thumb.flex1X, k),
      roll1Y: lerp(a.thumb.roll1Y, b.thumb.roll1Y, k),
      flex2X: lerp(a.thumb.flex2X, b.thumb.flex2X, k),
      flex3X: lerp(a.thumb.flex3X, b.thumb.flex3X, k),
    },
    index: lerpFinger(a.index, b.index),
    middle: lerpFinger(a.middle, b.middle),
    ring: lerpFinger(a.ring, b.ring),
    pinky: lerpFinger(a.pinky, b.pinky),
  };
}

// ---------------- Reusable Action Clips ----------------

/**
 * Character-local ghost ATM calibration coordinates (character stands at origin facing +Z):
 *   - ATM fascia plane: Z = +0.50m
 *   - Card reader slot: X = -0.14m (character's right), Y = 1.24m, Z = +0.48m
 *   - PIN keypad center: X = -0.04m, Y = 1.04m, Z = +0.44m (tilted ergonomic Indian ATM pad)
 *   - Cash dispenser tray: X = -0.05m, Y = 0.93m, Z = +0.46m
 */
export const ATM_CALIBRATION_LOCAL = {
  fasciaZ: 0.50,
  cardSlot: { x: -0.14, y: 1.24, z: 0.47 },
  keypadCenter: { x: -0.04, y: 1.04, z: 0.43 },
  cashTray: { x: -0.05, y: 0.93, z: 0.45 },
  pinKeys: [
    { x: -0.075, y: 1.062, z: 0.445 }, // key 1
    { x: -0.032, y: 1.044, z: 0.436 }, // key 5
    { x: -0.072, y: 1.022, z: 0.424 }, // key 7
    { x: -0.008, y: 1.018, z: 0.420 }, // ENTER
  ],
} as const;

/**
 * Evaluates the 10-second (240 frames @ 24fps) full-body ATM cash-out action clip.
 * Drives right-hand precision tasks + left-hand counter-balance + spine lean/twist + cautious head glances.
 */
export function evaluateAtmSequence(normalizedTime: number): AtmSequenceTargets {
  const u = clamp(normalizedTime, 0, 1);

  const restRight: Vec3Tuple = { x: -0.24, y: 0.96, z: 0.16 };
  const slotApproach: Vec3Tuple = { x: -0.15, y: 1.22, z: 0.34 };
  const slotInsert: Vec3Tuple = { x: -0.14, y: 1.235, z: 0.405 }; // wrist sits 6.5cm back from slot so card edge enters slot cleanly
  const slotRelease: Vec3Tuple = { x: -0.15, y: 1.19, z: 0.33 };
  const keypadHover: Vec3Tuple = { x: -0.05, y: 1.07, z: 0.34 };
  const trayReady: Vec3Tuple = { x: -0.06, y: 0.955, z: 0.35 };
  const trayGrab: Vec3Tuple = { x: -0.055, y: 0.935, z: 0.405 };
  const pocketReturn: Vec3Tuple = { x: -0.22, y: 0.96, z: 0.18 };

  const leftNeutral: Vec3Tuple = { x: 0.24, y: 0.91, z: 0.10 };
  const leftGuarded: Vec3Tuple = { x: 0.20, y: 0.98, z: 0.24 }; // left hand slightly braced near hip/shelf shielding PIN
  const leftCashBalance: Vec3Tuple = { x: 0.23, y: 0.93, z: 0.16 };

  let phase: AtmSequenceTargets['phase'] = 'approach';
  let rightHandLocal: Vec3Tuple = restRight;
  let leftHandLocal: Vec3Tuple = leftNeutral;
  let rightHandPose: HandPoseName = 'card_pinch';
  let leftHandPose: HandPoseName = 'relaxed';
  let cardInHand = true;
  let cardSlotInsertion = 0;
  let lookTargetLocal: Vec3Tuple = { x: -0.10, y: 1.26, z: 0.52 };
  let torsoLeanPitchRad = 0.08;
  let torsoTwistYawRad = 0.02;
  let shoulderHunch = 0.65;
  let activePinKeyIndex = -1;
  let rightHandForwardLocal: Vec3Tuple = { x: 0.08, y: 0.06, z: 0.99 };
  let rightHandUpLocal: Vec3Tuple = { x: -0.25, y: 0.96, z: -0.06 };

  if (u < 0.14) {
    // Frames 0..33: guarded stance, quick shoulder-check glance back-right, drawing card up toward slot
    phase = 'approach';
    const t = smoothstep(0.0, 0.14, u);
    rightHandLocal = lerpVec3(restRight, slotApproach, t);
    leftHandLocal = lerpVec3(leftNeutral, leftGuarded, t * 0.5);
    rightHandPose = 'card_pinch';
    cardInHand = true;
    // Quick cautious glance back-right at doorway around u = 0.04, then locks onto card slot
    const glance = Math.sin(clamp(u / 0.10, 0, 1) * Math.PI);
    lookTargetLocal = {
      x: lerp(-0.12, -0.58, glance),
      y: lerp(1.24, 1.56, glance),
      z: lerp(0.50, 0.05, glance),
    };
    torsoLeanPitchRad = lerp(0.05, 0.11, t);
    torsoTwistYawRad = lerp(-0.06, 0.04, t);
  } else if (u < 0.36) {
    // Frames 34..86: deliberate steady card insertion into ATM throat
    phase = 'card_insert';
    const t = smoothstep(0.14, 0.34, u);
    rightHandLocal = lerpVec3(slotApproach, slotInsert, t);
    leftHandLocal = lerpVec3(leftNeutral, leftGuarded, 0.5 + 0.3 * t);
    rightHandPose = 'card_pinch';
    cardInHand = true;
    cardSlotInsertion = smoothstep(0.20, 0.35, u) * 0.65;
    lookTargetLocal = { x: -0.12, y: 1.24, z: 0.50 };
    torsoLeanPitchRad = lerp(0.11, 0.15, t);
    torsoTwistYawRad = lerp(0.04, 0.07, t);
    shoulderHunch = 0.72;
  } else if (u < 0.44) {
    // Frames 87..105: rollers pull card in, right hand releases & drops smoothly toward PIN keypad
    phase = 'card_release';
    const t = smoothstep(0.36, 0.44, u);
    rightHandLocal = t < 0.45
      ? lerpVec3(slotInsert, slotRelease, smoothstep(0, 0.45, t))
      : lerpVec3(slotRelease, keypadHover, smoothstep(0.45, 1, t));
    leftHandLocal = leftGuarded;
    rightHandPose = t < 0.4 ? 'card_pinch' : 'pin_tap';
    cardInHand = false;
    cardSlotInsertion = 1.0;
    lookTargetLocal = lerpVec3({ x: -0.12, y: 1.24, z: 0.50 }, { x: -0.04, y: 1.05, z: 0.46 }, t);
    torsoLeanPitchRad = lerp(0.15, 0.19, t);
    torsoTwistYawRad = lerp(0.07, -0.03, t);
    shoulderHunch = 0.80;
  } else if (u < 0.72) {
    // Frames 106..172: 4 rhythmic solo-index PIN taps (fingers 3-5 curled 80 deg+, head ducked shielding PIN)
    phase = 'pin_entry';
    const localU = (u - 0.44) / 0.28; // 0..1 across 4 taps
    const keyIdx = Math.min(3, Math.floor(localU * 4));
    const subT = localU * 4 - keyIdx; // 0..1 per key tap
    const pressPulse = Math.sin(clamp((subT - 0.15) / 0.55, 0, 1) * Math.PI);
    const keyPos = ATM_CALIBRATION_LOCAL.pinKeys[keyIdx];
    const prevKeyPos = keyIdx > 0 ? ATM_CALIBRATION_LOCAL.pinKeys[keyIdx - 1] : keypadHover;
    const travelT = smoothstep(0.0, 0.25, subT);
    const hoverX = lerp(prevKeyPos.x, keyPos.x, travelT);
    const hoverY = lerp(prevKeyPos.y, keyPos.y, travelT);
    const hoverZ = lerp(prevKeyPos.z, keyPos.z, travelT);

    // Wrist sits ~9.2cm behind and ~4.8cm above keypad button with hand pitched downward (~36 deg)
    // so the extended solo index fingertip physically contacts the active keypad button!
    rightHandLocal = {
      x: hoverX - 0.012,
      y: hoverY + 0.058 - pressPulse * 0.022,
      z: hoverZ - 0.082 + pressPulse * 0.018,
    };
    rightHandForwardLocal = { x: 0.14, y: -0.66, z: 0.74 };
    rightHandUpLocal = { x: -0.18, y: 0.74, z: 0.65 };
    leftHandLocal = leftGuarded;
    rightHandPose = 'pin_tap';
    cardInHand = false;
    cardSlotInsertion = 1.0;
    activePinKeyIndex = pressPulse > 0.35 ? keyIdx : -1;

    // Brief paranoid shoulder-check over left shoulder between PIN digits 2 and 3!
    const midGlance = Math.sin(clamp((localU - 0.46) / 0.24, 0, 1) * Math.PI);
    lookTargetLocal = {
      x: lerp(keyPos.x, 0.55, midGlance),
      y: lerp(1.04, 1.54, midGlance),
      z: lerp(0.45, 0.02, midGlance),
    };
    torsoLeanPitchRad = 0.21 + pressPulse * 0.015;
    torsoTwistYawRad = -0.05 + midGlance * 0.09;
    shoulderHunch = 0.86;
  } else if (u < 0.88) {
    // Frames 173..211: hand lowers to cash dispenser shutter & grasps emerging ₹2000 notes
    phase = 'cash_collect';
    const t = smoothstep(0.72, 0.88, u);
    rightHandLocal = t < 0.45
      ? lerpVec3(keypadHover, trayReady, smoothstep(0, 0.45, t))
      : lerpVec3(trayReady, trayGrab, smoothstep(0.45, 0.9, t));
    rightHandForwardLocal = { x: 0.10, y: -0.20, z: 0.97 };
    rightHandUpLocal = { x: -0.35, y: 0.92, z: 0.16 };
    leftHandLocal = lerpVec3(leftGuarded, leftCashBalance, t);
    rightHandPose = 'cash_grasp';
    cardInHand = false;
    cardSlotInsertion = 1.0;
    lookTargetLocal = { x: -0.05, y: 0.95, z: 0.46 };
    torsoLeanPitchRad = lerp(0.21, 0.24, t);
    torsoTwistYawRad = lerp(-0.05, 0.05, t);
    shoulderHunch = 0.78;
  } else {
    // Frames 212..240: draws cash smoothly back toward hip pocket with final cautious exit glance
    phase = 'retreat';
    const t = smoothstep(0.88, 1.0, u);
    rightHandLocal = lerpVec3(trayGrab, pocketReturn, t);
    leftHandLocal = lerpVec3(leftCashBalance, leftNeutral, t);
    rightHandPose = 'cash_grasp';
    cardInHand = false;
    cardSlotInsertion = 1.0;
    lookTargetLocal = lerpVec3({ x: -0.05, y: 0.95, z: 0.46 }, { x: -0.52, y: 1.56, z: 0.10 }, t);
    torsoLeanPitchRad = lerp(0.24, 0.09, t);
    torsoTwistYawRad = lerp(0.05, -0.08, t);
    shoulderHunch = lerp(0.78, 0.62, t);
  }

  return {
    phase,
    rightHandLocal,
    rightHandForwardLocal,
    rightHandUpLocal,
    rightHandWeight: 1.0,
    leftHandLocal,
    leftHandWeight: 0.82,
    rightHandPose,
    leftHandPose,
    cardInHand,
    cardSlotInsertion,
    lookTargetLocal,
    lookWeight: 0.92,
    torsoLeanPitchRad,
    torsoTwistYawRad,
    shoulderHunch,
    activePinKeyIndex,
  };
}

/**
 * Evaluates a looping 2-second grounded human stealth walk cycle (`normalizedTime` in [0..1] per full 2-step stride).
 * Coordinates follow standard RPM/Mixamo bone pitch conventions:
 *   - UpLeg: -X swings thigh forward (+Z), +X extends thigh backward (-Z)
 *   - Leg (knee): +X bends shin backward (never hyper-extends negative!)
 *   - Foot: +X plantarflexes (toe down), -X dorsiflexes (toe up)
 */
export function evaluateWalkStealth(normalizedTime: number): WalkCycleAngles {
  const phase = ((normalizedTime % 1) + 1) % 1;
  const tau = phase * Math.PI * 2;

  const evalLeg = (p: number) => {
    // Thigh swing: -0.44 rad forward at heel strike, +0.34 rad backward at toe-off
    const upLegPitch = -Math.sin(p) * 0.39 - 0.05;
    // Knee flexion: small stance shock absorption + deep swing clearance bend (always >= 0.04 rad)
    const swingKnee = Math.max(0, Math.cos(p - 0.35)) * 0.78;
    const stanceKnee = Math.max(0, -Math.cos(p + 0.25)) * 0.18;
    const legPitch = 0.06 + swingKnee + stanceKnee;
    // Ankle roll: dorsiflex before heel strike, plantarflex at push-off
    const footPitch = Math.sin(p - 0.75) * 0.24;
    // Toe bend during push-off
    const toePitch = Math.max(0, Math.sin(p - 1.4)) * 0.32;
    return { upLegPitch, legPitch, footPitch, toePitch };
  };

  const left = evalLeg(tau);
  const right = evalLeg(tau + Math.PI);

  // Double-frequency hip vertical bounce (lowest at double-support, highest at mid-stance)
  const hipYOffset = -0.024 + Math.cos(tau * 2) * 0.018;
  // Single-frequency lateral weight transfer over stance foot (+X left, -X right)
  const hipXOffset = -Math.sin(tau) * 0.022;
  // Pelvis yaw leads swing leg, thoracic Spine2 counter-rotates
  const hipYawRad = Math.sin(tau) * 0.11;
  const hipRollRad = Math.cos(tau) * 0.04;
  const spine2YawRad = -Math.sin(tau) * 0.10;
  const spine2PitchRad = 0.10 + Math.abs(Math.cos(tau)) * 0.02; // slight cautious forward stealth lean

  // Opposite-phase arm swing (right arm swings forward when left leg swings forward)
  const leftArmPitch = Math.sin(tau) * 0.28 + 0.06;
  const rightArmPitch = -Math.sin(tau) * 0.28 + 0.06;
  const leftForeArmPitch = 0.34 + Math.max(0, -Math.sin(tau)) * 0.22;
  const rightForeArmPitch = 0.34 + Math.max(0, Math.sin(tau)) * 0.22;

  return {
    hipYOffset,
    hipXOffset,
    hipYawRad,
    hipRollRad,
    spine2YawRad,
    spine2PitchRad,
    leftUpLegPitch: left.upLegPitch,
    leftLegPitch: left.legPitch,
    leftFootPitch: left.footPitch,
    leftToePitch: left.toePitch,
    rightUpLegPitch: right.upLegPitch,
    rightLegPitch: right.legPitch,
    rightFootPitch: right.footPitch,
    rightToePitch: right.toePitch,
    leftArmPitch,
    leftForeArmPitch,
    rightArmPitch,
    rightForeArmPitch,
  };
}
