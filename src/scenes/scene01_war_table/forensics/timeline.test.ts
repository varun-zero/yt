import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DURATION_SEC,
  EXHIBITS,
  HEIST_ARCS,
  ORIGIN_NODE,
  STANDEE_SPECS,
  TABLE_Y,
  TOTAL_FRAMES,
  evaluateCameraRig,
  evaluateHeistState,
  getExhibitById,
} from './timeline';

test('heist state begins cleanly at 15:02:00 IST with frame 1 and zero drained funds', () => {
  const start = evaluateHeistState(0);
  assert.equal(start.frameIndex, 1);
  assert.equal(start.istTime, '15:02:00 IST');
  assert.equal(start.activeCountries, 1);
  assert.equal(start.drainedCrore, 0);
  assert.equal(start.transactionsCount, 0);
  assert.equal(start.phaseLabel, 'Proxy Switch Breach');
  assert.equal(start.arcProgress.length, HEIST_ARCS.length);
  assert.ok(start.arcProgress.every((p) => p === 0));
});

test('heist state progresses monotonically and finishes at frame 240 (17:28:00 IST, ₹94.42 Cr)', () => {
  const swiftWave = evaluateHeistState(4.2);
  const cascade = evaluateHeistState(6.4);
  const end = evaluateHeistState(DURATION_SEC);

  assert.equal(swiftWave.phaseLabel, 'HK SWIFT & APAC Wave');
  assert.ok(cascade.activeCountries > 1 && cascade.activeCountries < 28);
  assert.ok(cascade.drainedCrore > 0 && cascade.drainedCrore < 94.42);
  assert.equal(cascade.phaseLabel, 'Global ATM Cascade');

  assert.equal(end.frameIndex, TOTAL_FRAMES);
  assert.equal(end.istTime, '17:28:00 IST');
  assert.equal(end.activeCountries, 28);
  assert.equal(end.drainedCrore, 94.42);
  assert.equal(end.transactionsCount, 14849);
  assert.equal(end.phaseLabel, 'SWIFT Extraction & Lockout');
  assert.ok(end.arcProgress.every((p) => p === 1));
});

test('S-01 standee is geographically anchored beside Pune, India (not Central Asia)', () => {
  const s01 = STANDEE_SPECS[0];
  assert.equal(s01.id, 'S-01');
  const distToPune = Math.hypot(s01.x - ORIGIN_NODE.x, s01.z - ORIGIN_NODE.z);
  assert.ok(distToPune < 0.14, `S-01 should sit right beside Pune (distance=${distToPune.toFixed(3)}m)`);
  assert.ok(s01.lat >= 0 && s01.lat <= 24, 'S-01 latitude lies beside India/Arabian Sea');
});

test('all 4 locked cinema camera rigs stay above the tabletop with valid focus distances', () => {
  const modes = ['hero', 'overhead', 'macro', 'orbit'] as const;
  for (const mode of modes) {
    for (const t of [0, 2.5, 5.0, 7.5, 10.0]) {
      const rig = evaluateCameraRig(mode, t);
      assert.ok(rig.position.every((n) => Number.isFinite(n)), `${mode} position finite`);
      assert.ok(rig.target.every((n) => Number.isFinite(n)), `${mode} target finite`);
      assert.ok(rig.position[1] > TABLE_Y, `${mode} camera stays above tabletop`);
      assert.ok(rig.fov >= 24 && rig.fov <= 45, `${mode} FOV within 35mm cinema lens bounds`);
      assert.ok(rig.focusDistance > 0.2 && rig.focusDistance < 2.5, `${mode} valid focus distance`);
    }
  }
});

test('exhibit lookup resolves all 6 archival forensic exhibits cleanly', () => {
  assert.equal(EXHIBITS.length, 6);
  for (const ex of EXHIBITS) {
    const found = getExhibitById(ex.id);
    assert.ok(found);
    assert.equal(found.title, ex.title);
    assert.ok(found.focusPos[1] > TABLE_Y);
  }
  assert.equal(getExhibitById('unknown'), null);
});
