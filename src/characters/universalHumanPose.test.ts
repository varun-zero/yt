import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRightHandPoseSolution,
  computeRightHandedHandBasis,
  solveTwoBoneArmIk,
} from './universalHumanPose';

test('analytical 2-bone arm IK preserves exact bone lengths and slopes forearm naturally outward', () => {
  const shoulder: [number, number, number] = [-0.56, 1.45, -0.44];
  const wrist: [number, number, number] = [-0.96, 1.25, -0.23];
  const upperLen = 0.285;
  const foreLen = 0.252;

  const sol = solveTwoBoneArmIk(shoulder, wrist, upperLen, foreLen);
  assert.equal(sol.wasClamped, false);

  const dUpper = Math.hypot(
    sol.elbowPos[0] - shoulder[0],
    sol.elbowPos[1] - shoulder[1],
    sol.elbowPos[2] - shoulder[2],
  );
  const dFore = Math.hypot(
    wrist[0] - sol.elbowPos[0],
    wrist[1] - sol.elbowPos[1],
    wrist[2] - sol.elbowPos[2],
  );

  assert.ok(Math.abs(dUpper - upperLen) < 1e-4, `upper len mismatch: ${dUpper}`);
  assert.ok(Math.abs(dFore - foreLen) < 1e-4, `forearm len mismatch: ${dFore}`);
  // Natural anatomical right elbow stays below shoulder height and outward (-Z side)
  assert.ok(sol.elbowPos[1] < shoulder[1]);
  assert.ok(sol.elbowPos[2] < wrist[2]);
});

test('right-handed hand basis always guarantees determinant +1 with thumb-up lateral pinch alignment', () => {
  const pinch = computeRightHandPoseSolution({
    handAction: 'pinchCard',
    handGrip: 1.0,
    indexExtend: 0.0,
  });
  const basis = computeRightHandedHandBasis(pinch.fwdDir, pinch.dorsalUpDir);
  assert.ok(Math.abs(basis.determinant - 1.0) < 1e-5, `det was ${basis.determinant}`);
  // Pinky (+zAxis) points strongly downward (-Y), placing radial/thumb (-zAxis) cleanly ON TOP of the card
  assert.ok(basis.zAxis[1] < -0.75, `expected thumb-up lateral pinch, zAxis.y was ${basis.zAxis[1]}`);
});

test('lateral pinch curls index under card & fists middle/ring/pinky while pressKey extends ONLY index finger', () => {
  const pinch = computeRightHandPoseSolution({
    handAction: 'pinchCard',
    handGrip: 1.0,
    indexExtend: 0.0,
  });
  const press = computeRightHandPoseSolution({
    handAction: 'pressKey',
    handGrip: 0.0,
    indexExtend: 1.0,
    pinPressDip: 0.8,
  });

  // Pose A (Lateral Pinch): thumb opposes on top (+rz > 0.50), index curls underneath (PIP > 0.7), middle/ring/pinky tightly curled (> 1.1)
  assert.ok(pinch.thumb.j1[2] > 0.50);
  assert.ok(pinch.index.j1[0] >= 0.48 && pinch.index.j2[0] >= 0.72);
  assert.ok(pinch.middle.j1[0] > 1.1 && pinch.ring.j1[0] > 1.2 && pinch.pinky.j1[0] > 1.3);

  // Pose B (PIN Tap): ONLY index extends (~18 deg gentle curve), while middle/ring/pinky stay curled in a loose fist (> 1.1 rad)
  assert.ok(press.index.j1[0] < 0.28 && press.index.j2[0] < 0.30);
  assert.ok(press.middle.j1[0] > 1.1 && press.ring.j1[0] > 1.2 && press.pinky.j1[0] > 1.3);
  // Press orientation pitches downward toward the sloped keypad
  assert.ok(press.fwdDir[1] < -0.50);
});
