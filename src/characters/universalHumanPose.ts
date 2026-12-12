export type UniversalAttirePreset =
  | 'indian_street_hoodie'
  | 'casual_indian_shirt'
  | 'formal_indian_shirt'
  | 'charcoal_jacket'
  | 'studio_clay';

export type UniversalSkinStyle =
  | 'charcoal_graphite'
  | 'fern_clay'
  | 'noir_silhouette'
  | 'warm_stoneware';

export type UniversalHandAction = 'idle' | 'pinchCard' | 'pressKey' | 'collectCash' | 'open';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface UniversalHumanPoseInput {
  /** World-space wrist target for the right arm analytical 2-bone IK */
  rightHandTarget?: [number, number, number];
  /**
   * Optional exact world-space target for the thumb/index CardPinchAnchor (Frames 1..82)
   * or extended index fingertip (PIN tap). When provided, the rig runs a single exact
   * offset pass so the fingertips physically contact the target with sub-millimeter accuracy.
   */
  exactContactTarget?: [number, number, number];
  /** Which anatomical contact point to lock onto exactContactTarget */
  exactContactMode?: 'cardPinch' | 'indexTip';
  /** Optional world-space wrist target for the left arm (defaults to natural relaxed hang) */
  leftHandTarget?: [number, number, number];
  /** Semantic hand posture controlling finger opposition & palm roll */
  handAction?: UniversalHandAction;
  /** 0..1 grip intensity for pinchCard / collectCash */
  handGrip?: number;
  /** 0..1 index finger extension for PIN keypad typing */
  indexExtend?: number;
  /** 0..1 key-press downward tap recoil */
  pinPressDip?: number;
  /** Subtle breathing vertical hip/chest lift (meters) */
  breathOffsetY?: number;
  /** Forward torso lean in radians */
  torsoLeanRad?: number;
  /** Subtle torso yaw counter-twist in radians */
  torsoTwistRad?: number;
  /** Head gaze pitch (+ down) & yaw (+ left, - right) in radians */
  headPitchRad?: number;
  headYawRad?: number;
  /** Guarded shoulder hunch / inward protraction (0..1) */
  shoulderHunch?: number;
  /** Subtle hip weight shift along local X (meters) */
  weightShiftX?: number;
  /** Optional continuous time in seconds for organic micro-idle life */
  idleTimeSec?: number;
}

export interface FingerJointAngles {
  /** Proximal phalanx Euler [rx, ry, rz] (radians, local delta from rest) */
  j1: [number, number, number];
  /** Middle phalanx Euler [rx, ry, rz] */
  j2: [number, number, number];
  /** Distal phalanx Euler [rx, ry, rz] */
  j3: [number, number, number];
}

export interface RightHandPoseSolution {
  /** Target world direction for fingers (local +Y of RightHand) */
  fwdDir: [number, number, number];
  /** Target world direction for dorsal back of hand (local -Z of RightHand) */
  dorsalUpDir: [number, number, number];
  thumb: FingerJointAngles;
  index: FingerJointAngles;
  middle: FingerJointAngles;
  ring: FingerJointAngles;
  pinky: FingerJointAngles;
}

export interface TwoBoneIkSolution {
  elbowPos: [number, number, number];
  clampedDistance: number;
  wasClamped: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function normalize3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z);
  if (len < 1e-8) return [0, 1, 0];
  return [x / len, y / len, z / len];
}

function cross3(
  a: [number, number, number],
  b: [number, number, number],
): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot3(a: [number, number, number], b: [number, number, number]): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/**
 * Pure analytical 2-bone arm IK solver (shoulder -> elbow -> wrist) with pole-vector plane control.
 * Default right-arm pole points down (-Y), slightly back (+X), and outward to the right (-Z)
 * when facing -X, ensuring natural downward forearm slope (~15-20 deg) without robot-pipe stiffness.
 */
export function solveTwoBoneArmIk(
  shoulder: [number, number, number],
  target: [number, number, number],
  upperLen: number,
  foreLen: number,
  poleHint: [number, number, number] = [0.30, -0.84, -0.45],
): TwoBoneIkSolution {
  const dx = target[0] - shoulder[0];
  const dy = target[1] - shoulder[1];
  const dz = target[2] - shoulder[2];
  const rawDist = Math.hypot(dx, dy, dz);
  const maxReach = (upperLen + foreLen) * 0.985;
  const minReach = Math.abs(upperLen - foreLen) + 0.06;
  const clampedDistance = clamp(rawDist, minReach, maxReach);
  const wasClamped = rawDist > maxReach || rawDist < minReach;

  const dir = normalize3(dx, dy, dz);
  const pole = normalize3(poleHint[0], poleHint[1], poleHint[2]);
  const proj = dot3(pole, dir);
  const perp = normalize3(
    pole[0] - dir[0] * proj,
    pole[1] - dir[1] * proj,
    pole[2] - dir[2] * proj,
  );

  const cosA = clamp(
    (upperLen * upperLen + clampedDistance * clampedDistance - foreLen * foreLen) /
      (2 * upperLen * clampedDistance),
    -0.99,
    0.99,
  );
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  return {
    elbowPos: [
      shoulder[0] + dir[0] * upperLen * cosA + perp[0] * upperLen * sinA,
      shoulder[1] + dir[1] * upperLen * cosA + perp[1] * upperLen * sinA,
      shoulder[2] + dir[2] * upperLen * cosA + perp[2] * upperLen * sinA,
    ],
    clampedDistance,
    wasClamped,
  };
}

/**
 * Builds a strictly RIGHT-HANDED (determinant = +1) 3x3 orthonormal basis [X, Y, Z]
 * where X = forward finger direction (+Y local of RightHand),
 *       Y = dorsal back of hand (-Z local of RightHand),
 *       Z = X x Y = ulnar/pinky side (-X local of RightHand), so -Z is radial/thumb side (+X local).
 */
export function computeRightHandedHandBasis(
  fwdHint: [number, number, number],
  dorsalUpHint: [number, number, number],
): {
  xAxis: [number, number, number];
  yAxis: [number, number, number];
  zAxis: [number, number, number];
  determinant: number;
} {
  const xAxis = normalize3(fwdHint[0], fwdHint[1], fwdHint[2]);
  const upN = normalize3(dorsalUpHint[0], dorsalUpHint[1], dorsalUpHint[2]);
  const zRaw = cross3(xAxis, upN);
  const zAxis = normalize3(zRaw[0], zRaw[1], zRaw[2]);
  const yRaw = cross3(zAxis, xAxis);
  const yAxis = normalize3(yRaw[0], yRaw[1], yRaw[2]);

  const det = dot3(xAxis, cross3(yAxis, zAxis));
  return { xAxis, yAxis, zAxis, determinant: det };
}

/**
 * Computes anatomically accurate right-hand orientation and 3-phalanx + opposable thumb joint deltas
 * calibrated to ReadyPlayerMe / Mixamo RightHand local axes:
 *   +Y = toward fingertips, +Z = palm direction (+rx curls fingers inward),
 *   -Z = dorsal back, +X = radial/thumb side, -X = ulnar/pinky side.
 *
 * Two primary physically grounded poses smoothly blended across the timeline:
 *  - Pose A (pinchCard): Natural mid-pronated lateral pinch grip — thumb pad presses cleanly on the
 *    TOP trailing edge of the debit card while the curled side of the index finger supports the
 *    UNDERSIDE; middle, ring, and pinky fingers curl tightly into the palm (zero hovering claw).
 *  - Pose B (pressKey): Pronated keypad tap — middle, ring, and pinky curl into a natural loose fist
 *    (65-85 deg flexion), thumb tucks beside middle finger, and ONLY the index finger extends (~18 deg
 *    natural slight bend) to tap individual metallic keypad keys (zero splayed spider-hand).
 */
export function computeRightHandPoseSolution(
  pose: UniversalHumanPoseInput,
): RightHandPoseSolution {
  const grip = clamp(pose.handGrip ?? 0, 0, 1);
  const idxExt = clamp(pose.indexExtend ?? 0, 0, 1);
  const dip = clamp(pose.pinPressDip ?? 0, 0, 1);
  const action =
    pose.handAction ??
    (idxExt > 0.35 ? 'pressKey' : grip > 0.35 ? 'pinchCard' : 'collectCash');

  const keyW = action === 'pressKey' ? Math.max(0.7, idxExt) : idxExt;
  const pinchW = action === 'pinchCard' ? clamp(grip, 0, 1) * (1 - keyW) : 0;
  const collectW = action === 'collectCash' ? 1 - keyW : 0;

  // 1. Hand orientation:
  // - Lateral pinch (Pose A): forearm slopes slightly down (~12 deg) while wrist rolls into natural
  //   mid-pronation (dorsal back facing outward -Z and up +Y) so radial/thumb sits cleanly ON TOP
  //   of the card and curled index supports UNDERNEATH!
  // - Keypad tap (Pose B): pronated palm-down pointing ~34 deg downward onto the sloped EPP keypad
  //   so only the extended index fingertip descends cleanly onto each keycap.
  const fwdX = lerp(lerp(-0.97, -0.985, pinchW), -0.82, keyW);
  const fwdY = lerp(lerp(-0.18, -0.11, pinchW), -0.56 - dip * 0.12, keyW) - collectW * 0.08;
  const fwdZ = lerp(-0.04, 0.05, keyW);
  const fwdDir = normalize3(fwdX, fwdY, fwdZ);

  // Dorsal back-of-hand vector:
  // - pinchCard: [0.06, 0.44, -0.89] -> thumb (-zAxis) points strongly UP (+0.89 Y) and toward camera (+Z)!
  // - pressKey:  [0.44, 0.88, -0.18] -> dorsal faces UP (+Y) & back (+X), palm faces cleanly down at keypad!
  // - collectCash / open: [0.14, 0.72, -0.68] -> relaxed semi-pronated reach
  const baseUpX = lerp(0.14, 0.06, pinchW);
  const baseUpY = lerp(0.72, 0.44, pinchW);
  const baseUpZ = lerp(-0.68, -0.89, pinchW);

  const dorsalUpDir = normalize3(
    lerp(baseUpX, 0.44, keyW),
    lerp(baseUpY, 0.88, keyW),
    lerp(baseUpZ, -0.18, keyW),
  );

  // 2. Opposable Thumb (metacarpal + 2 phalanges):
  // - pinchCard: +rz (~0.56) brings thumb cleanly out of T-pose abduction and presses pad firmly onto top card face
  // - pressKey: thumb tucks naturally inward alongside the curled middle finger
  const thumb1Rx = lerp(lerp(0.22, 0.18, pinchW), 0.38, keyW);
  const thumb1Ry = lerp(lerp(0.12, 0.18, pinchW), 0.26, keyW);
  const thumb1Rz = lerp(lerp(0.32, 0.56, pinchW), 0.64, keyW);
  const thumb2Rx = lerp(lerp(0.16, 0.14, pinchW), 0.34, keyW);
  const thumb3Rx = lerp(lerp(0.10, 0.12, pinchW), 0.24, keyW);

  // 3. Index Finger (3 phalanges):
  // - pinchCard: curled smoothly underneath the card (MCP 0.52, PIP 0.78, DIP 0.34) so the radial side/pad
  //   of the index finger physically presses up against the card's bottom edge directly beneath the thumb pad!
  // - pressKey: extended cleanly with ~18 deg natural gentle curve (MCP 0.16, PIP 0.22, DIP 0.12)
  // - collectCash/open: relaxed open gentle arch
  const idxPinch1 = lerp(0.28, 0.52, pinchW);
  const idxPinch2 = lerp(0.34, 0.78, pinchW);
  const idxPinch3 = lerp(0.16, 0.34, pinchW);

  const i1 = lerp(idxPinch1, 0.14 + dip * 0.08, keyW);
  const i2 = lerp(idxPinch2, 0.20 + dip * 0.06, keyW);
  const i3 = lerp(idxPinch3, 0.12 + dip * 0.04, keyW);

  // 4. Middle / Ring / Pinky (3 phalanges):
  // - Both pinchCard AND pressKey curl middle/ring/pinky cleanly into a tight, natural loose fist
  //   (68-86 deg / 1.18-1.50 rad) tucked inside the palm — ZERO dangling claw, ZERO splayed spider-hand!
  const fistFactor = Math.max(pinchW, keyW);
  const midC = lerp(0.46, 1.24, fistFactor);
  const ringC = lerp(0.54, 1.36, fistFactor);
  const pinkyC = lerp(0.60, 1.44, fistFactor);

  return {
    fwdDir,
    dorsalUpDir,
    thumb: {
      j1: [thumb1Rx, thumb1Ry, thumb1Rz],
      j2: [thumb2Rx, 0.04, 0.05],
      j3: [thumb3Rx, 0, 0.02],
    },
    index: {
      j1: [i1, -0.04 * pinchW, 0.02 * keyW],
      j2: [i2, 0, 0],
      j3: [i3, 0, 0],
    },
    middle: {
      j1: [midC * 0.94, 0, 0],
      j2: [midC * 1.10, 0, 0],
      j3: [midC * 0.72, 0, 0],
    },
    ring: {
      j1: [ringC * 0.96, 0, 0],
      j2: [ringC * 1.12, 0, 0],
      j3: [ringC * 0.74, 0, 0],
    },
    pinky: {
      j1: [pinkyC * 0.98, 0, 0],
      j2: [pinkyC * 1.14, 0, 0],
      j3: [pinkyC * 0.76, 0, 0],
    },
  };
}
