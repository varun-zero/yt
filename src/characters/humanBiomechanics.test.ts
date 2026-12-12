import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HAND_POSE_LIBRARY,
  blendHandPoses,
  computeAmbientLifeOffsets,
  computeClavicleAndSpineCoupling,
  computeHeadAimSplit,
  evaluateAtmSequence,
  evaluateWalkStealth,
  normalizeMixamoBoneName,
  solveAnalyticTwoBoneIk,
} from './humanBiomechanics';

test('normalizeMixamoBoneName strips Mixamo and Armature prefixes cleanly', () => {
  assert.equal(normalizeMixamoBoneName('mixamorigRightHand'), 'RightHand');
  assert.equal(normalizeMixamoBoneName('mixamorig:Spine2'), 'Spine2');
  assert.equal(normalizeMixamoBoneName('mixamorig1_LeftShoulder.001'), 'LeftShoulder');
  assert.equal(normalizeMixamoBoneName('Hips'), 'Hips');
});

test('solveAnalyticTwoBoneIk reaches interior target within 1mm and preserves bone lengths', () => {
  const root = { x: -0.18, y: 1.42, z: 0.0 };
  const target = { x: -0.14, y: 1.24, z: 0.40 };
  const pole = { x: -0.45, y: 1.05, z: -0.25 };
  const L1 = 0.285;
  const L2 = 0.252;

  const sol = solveAnalyticTwoBoneIk(root, target, L1, L2, pole);
  assert.equal(sol.clamped, false);

  const dUpper = Math.hypot(sol.elbow.x - root.x, sol.elbow.y - root.y, sol.elbow.z - root.z);
  const dLower = Math.hypot(sol.wrist.x - sol.elbow.x, sol.wrist.y - sol.elbow.y, sol.wrist.z - sol.elbow.z);
  const dTarget = Math.hypot(sol.wrist.x - target.x, sol.wrist.y - target.y, sol.wrist.z - target.z);

  assert.ok(Math.abs(dUpper - L1) < 1e-4, `Upper arm length drifted: ${dUpper}`);
  assert.ok(Math.abs(dLower - L2) < 1e-4, `Forearm length drifted: ${dLower}`);
  assert.ok(dTarget < 1e-3, `Wrist missed target by ${dTarget}m`);
  // Elbow should bias toward pole (outward -X, downward -Y)
  assert.ok(sol.elbow.x < root.x, 'Right elbow should stay outward (-X)');
  assert.ok(sol.elbow.y < root.y, 'Right elbow should sit below shoulder');
});

test('solveAnalyticTwoBoneIk clamps smoothly without NaN beyond max reach', () => {
  const sol = solveAnalyticTwoBoneIk(
    { x: 0, y: 1.4, z: 0 },
    { x: 0, y: 1.4, z: 2.0 },
    0.28,
    0.25,
    { x: -0.3, y: 1.0, z: 0 },
  );
  assert.equal(sol.clamped, true);
  assert.ok(Number.isFinite(sol.elbow.x) && Number.isFinite(sol.wrist.z));
  assert.ok(sol.wrist.z <= 0.53);
});

test('computeClavicleAndSpineCoupling activates 15-25% shoulder follow-through and spine twist', () => {
  const c = computeClavicleAndSpineCoupling(
    'right',
    { x: -0.05, y: 1.32, z: 0.45 },
    { x: -0.18, y: 1.40, z: 0.0 },
    1.0,
  );
  assert.ok(c.clavicleElevationRad > 0.08 && c.clavicleElevationRad <= 0.25);
  assert.ok(c.clavicleProtractionRad > 0.08 && c.clavicleProtractionRad <= 0.26);
  assert.ok(c.spine2YawRad > 0 && Math.abs(c.spine1YawRad / c.spine2YawRad - 0.4 / 0.6) < 1e-5);
});

test('computeHeadAimSplit divides yaw and pitch 40% Neck / 60% Head', () => {
  const split = computeHeadAimSplit(
    { x: -0.45, y: 1.15, z: 0.50 },
    { x: 0, y: 1.62, z: 0.02 },
    1.0,
  );
  assert.ok(Math.abs(split.neckYawRad / split.headYawRad - 40 / 60) < 1e-5);
  assert.ok(Math.abs(split.neckPitchRad / split.headPitchRad - 40 / 60) < 1e-5);
  assert.ok(split.headPitchRad > 0, 'Looking down should produce positive downward pitch');
});

test('computeAmbientLifeOffsets is deterministic and produces active breathing + hip sway', () => {
  const a1 = computeAmbientLifeOffsets(0.0);
  const a2 = computeAmbientLifeOffsets(2.125); // peak inhale
  const a1Repeat = computeAmbientLifeOffsets(0.0);
  assert.deepEqual(a1, a1Repeat);
  assert.ok(a2.breathCycle > 0.95 && a1.breathCycle < 0.05);
  assert.ok(Math.abs(a2.shoulderRiseRad - a1.shoulderRiseRad) > 0.02);
  assert.ok(Math.abs(a2.hipSwayX) > 0.001);
});

test('HAND_POSE_LIBRARY enforces distinct pin_tap and card_pinch finger biomechanics', () => {
  const pin = HAND_POSE_LIBRARY.pin_tap;
  const pinch = HAND_POSE_LIBRARY.card_pinch;
  // In pin_tap, ONLY index is extended (~10-20 deg), while middle/ring/pinky are curled >= 75 deg (1.3 rad)
  assert.ok(pin.index.curl1 < 0.25 && pin.index.curl2 < 0.25);
  assert.ok(pin.middle.curl1 >= 1.25 && pin.ring.curl1 >= 1.3 && pin.pinky.curl1 >= 1.35);
  // In card_pinch, thumb opposes strongly and index/middle curve gently while ring/pinky tuck
  assert.ok(pinch.thumb.abductZ > 0.45 && pinch.index.curl1 > 0.35 && pinch.pinky.curl1 > 1.2);

  const mid = blendHandPoses(pinch, pin, 0.5);
  assert.ok(mid.index.curl1 < pinch.index.curl1 && mid.index.curl1 > pin.index.curl1);
});

test('evaluateAtmSequence transitions smoothly across all phases with finite coordinates', () => {
  const sInsert = evaluateAtmSequence(0.25);
  const sPin = evaluateAtmSequence(0.55);
  const sCash = evaluateAtmSequence(0.82);

  assert.equal(sInsert.phase, 'card_insert');
  assert.equal(sInsert.rightHandPose, 'card_pinch');
  assert.equal(sInsert.cardInHand, true);

  assert.equal(sPin.phase, 'pin_entry');
  assert.equal(sPin.rightHandPose, 'pin_tap');
  assert.equal(sPin.cardInHand, false);

  assert.equal(sCash.phase, 'cash_collect');
  assert.equal(sCash.rightHandPose, 'cash_grasp');
  assert.ok(sCash.rightHandLocal.y < sInsert.rightHandLocal.y);
});

test('evaluateWalkStealth loops seamlessly with non-hyperextending knees and opposite arm swing', () => {
  const w0 = evaluateWalkStealth(0.0);
  const w1 = evaluateWalkStealth(1.0);
  assert.ok(Math.abs(w0.hipYOffset - w1.hipYOffset) < 1e-6);
  assert.ok(Math.abs(w0.leftUpLegPitch - w1.leftUpLegPitch) < 1e-6);

  for (let i = 0; i < 24; i++) {
    const w = evaluateWalkStealth(i / 24);
    assert.ok(w.leftLegPitch >= 0.04, 'Left knee must never hyper-extend backward');
    assert.ok(w.rightLegPitch >= 0.04, 'Right knee must never hyper-extend backward');
    // Opposite arm & leg swing
    assert.ok(Math.sign(w.leftArmPitch - 0.06) === -Math.sign(w.rightArmPitch - 0.06) || Math.abs(w.leftArmPitch - 0.06) < 1e-5);
  }
});
