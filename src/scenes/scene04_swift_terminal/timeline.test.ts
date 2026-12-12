import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SC04_FPS,
  SC04_ROOM_BOUNDS,
  SC04_TOTAL_FRAMES,
  evaluateSc04CameraPose,
  evaluateSc04State,
  type Sc04CameraId,
} from './timeline';

test('Scene 04 morning stillness (f1..71) keeps all 3 MT103 orders queued, token idle green, printer slip tucked, clock ticking 1/24f', () => {
  assert.equal(SC04_FPS, 24);
  assert.equal(SC04_TOTAL_FRAMES, 288);

  const f1 = evaluateSc04State(1);
  assert.equal(f1.phase, 'morning_stillness');
  assert.equal(f1.istTime, '09:14:00 IST');
  assert.equal(f1.clockSecondTick, 0);
  assert.equal(f1.dispatchedCount, 0);
  assert.equal(f1.cumulativeCrore, 0);
  assert.ok(f1.tokenIdleGreen > 0.3);
  assert.equal(f1.tokenVermilionPulse, 0);
  assert.equal(f1.paperFeedMeters, 0);
  assert.equal(f1.traceAlertActive, false);
  assert.equal(f1.phoneAlertPulse, 0);

  const f49 = evaluateSc04State(49);
  assert.equal(f49.clockSecondTick, 2);
  assert.equal(f49.istTime, '09:14:02 IST');
});

test('Scene 04 MT103 dispatches trigger at f84/f124/f164 totaling INR 13.92 CR and printer slip curls 88mm across f100..204', () => {
  const f76 = evaluateSc04State(76);
  assert.equal(f76.phase, 'mt103_dispatch');
  assert.equal(f76.tokenIdleGreen, 0);
  assert.ok(f76.tokenVermilionPulse > 0.4);
  assert.equal(f76.dispatchedCount, 0);

  const f90 = evaluateSc04State(90);
  assert.equal(f90.dispatchedCount, 1);
  assert.equal(f90.cumulativeCrore, 4.64);
  assert.equal(f90.wireOrders[0].status, 'SENT // ACK');
  assert.equal(f90.wireOrders[1].status, 'QUEUED');

  const f130 = evaluateSc04State(130);
  assert.equal(f130.dispatchedCount, 2);
  assert.equal(f130.cumulativeCrore, 9.28);
  assert.ok(f130.paperFeedMeters > 0.01 && f130.paperFeedMeters < 0.088);

  const f180 = evaluateSc04State(180);
  assert.equal(f180.dispatchedCount, 3);
  assert.equal(f180.cumulativeCrore, 13.92);
  assert.ok(f180.wireOrders.every((w) => w.status === 'SENT // ACK'));

  const f204 = evaluateSc04State(204);
  assert.ok(Math.abs(f204.paperFeedMeters - 0.088) < 0.001);
});

test('Scene 04 trace alert activates at f210 and Cisco desk phone alert LED pulses on 24f cycle from f216..288', () => {
  const f209 = evaluateSc04State(209);
  assert.equal(f209.traceAlertActive, false);
  assert.equal(f209.phoneAlertPulse, 0);

  const f212 = evaluateSc04State(212);
  assert.equal(f212.phase, 'trace_freeze_alert');
  assert.equal(f212.traceAlertActive, true);
  assert.equal(f212.phoneAlertPulse, 0);

  const f222 = evaluateSc04State(222);
  assert.ok(f222.phoneAlertPulse >= 0.95);

  const f236 = evaluateSc04State(236);
  assert.ok(f236.phoneAlertPulse <= 0.15);

  const f246 = evaluateSc04State(246);
  assert.ok(f246.phoneAlertPulse >= 0.95);
});

test('All 4 Scene 04 cinema cameras remain strictly inside 3.20m x 3.00m x 2.75m treasury cabin bounds', () => {
  const cams: Sc04CameraId[] = ['cam1', 'cam2', 'cam3', 'cam4'];
  for (const cam of cams) {
    for (const f of [1, 72, 150, 210, 288]) {
      const pose = evaluateSc04CameraPose(cam, f);
      const [x, y, z] = pose.position;
      assert.ok(
        x > SC04_ROOM_BOUNDS.minX + 0.12 && x < SC04_ROOM_BOUNDS.maxX - 0.12,
        `${cam} f${f} X=${x} out of room bounds`,
      );
      assert.ok(
        y > 0.78 && y < SC04_ROOM_BOUNDS.maxY - 0.15,
        `${cam} f${f} Y=${y} out of room bounds`,
      );
      assert.ok(
        z > SC04_ROOM_BOUNDS.minZ + 0.15 && z < SC04_ROOM_BOUNDS.maxZ - 0.15,
        `${cam} f${f} Z=${z} out of room bounds`,
      );
      assert.ok(pose.fov >= 18 && pose.fov <= 48, `${cam} f${f} FOV=${pose.fov} out of range`);
    }
  }
});
