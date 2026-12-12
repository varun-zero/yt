import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SC03_ROOM_BOUNDS,
  SC03_TOTAL_FRAMES,
  evaluateSc03Camera,
  evaluateSc03State,
  type Sc03CameraId,
} from './timeline';

test('Scene 03 normal synchronized phase (f1..95) keeps CBS alive with active yellow fiber pulse', () => {
  const s1 = evaluateSc03State(1);
  const s60 = evaluateSc03State(60);
  const s95 = evaluateSc03State(95);

  assert.equal(SC03_TOTAL_FRAMES, 288);
  assert.equal(s1.kvmPhase, 'normal');
  assert.equal(s60.cbsAlive, true);
  assert.equal(s60.cbsPowerLevel, 1);
  assert.ok(s60.fiberPulseIntensity > 0, 'optical fiber pulse must be active pre-severance');
  assert.ok(s60.cbsPktPerSec > 20, 'CBS throughput must be non-zero during normal sync');
  assert.equal(s95.outboundFloodLevel, 0);
});

test('Scene 03 hijack hook hits at f96 and CBS UPLINK severs cleanly at f112 with brief amber fault', () => {
  const s96 = evaluateSc03State(96);
  const s111 = evaluateSc03State(111);
  const s113 = evaluateSc03State(113);
  const s124 = evaluateSc03State(124);

  assert.equal(s96.kvmPhase, 'hijack');
  assert.equal(s111.cbsAlive, true);

  assert.equal(s113.cbsAlive, false);
  assert.equal(s113.fiberPulseIntensity, 0);
  assert.equal(s113.cbsPktPerSec, 0);
  assert.ok(s113.sfp24FaultFlash > 0.4, 'SFP-24 must emit brief amber fault flash at severance');

  assert.equal(s124.cbsPowerLevel, 0, 'Rack B Core Banking LEDs must extinguish completely after f118');
  assert.ok(s124.cbsBladeLevels.every((v) => v === 0));
});

test('Scene 03 outbound vermilion flood erupts at f156..288 while Rack B stays dark', () => {
  const s180 = evaluateSc03State(180);
  const s240 = evaluateSc03State(240);

  assert.equal(s180.kvmPhase, 'flood');
  assert.ok(s180.outboundFloodLevel > 0.95);
  assert.equal(s180.outboundPortLevels.length, 20);
  assert.ok(s180.outboundPortLevels.some((v) => v > 0.7), 'Ports 01..20 must pulse actively');
  assert.ok(s180.approvalsPerSec > 200);
  assert.equal(s240.cbsPowerLevel, 0);
  assert.equal(s240.fiberPulseIntensity, 0);
});

test('All 4 Scene 03 cinema cameras remain strictly inside cold aisle bounds without clipping racks', () => {
  const cams: Sc03CameraId[] = ['cam1', 'cam2', 'cam3', 'cam4'];
  for (const cam of cams) {
    for (const f of [1, 60, 112, 180, 210, 288]) {
      const rig = evaluateSc03Camera(cam, f);
      const [x, y, z] = rig.position;
      assert.ok(
        x > -0.50 && x < SC03_ROOM_BOUNDS.maxX - 0.15,
        `${cam} f${f} X=${x} must stay in cold aisle clear of hero racks`,
      );
      assert.ok(
        y > 0.3 && y < SC03_ROOM_BOUNDS.maxY - 0.2,
        `${cam} f${f} Y=${y} must stay inside ceiling/floor height`,
      );
      assert.ok(
        z > SC03_ROOM_BOUNDS.minZ + 0.2 && z < SC03_ROOM_BOUNDS.maxZ - 0.2,
        `${cam} f${f} Z=${z} must stay inside aisle depth`,
      );
      assert.ok(Number.isFinite(rig.focusDistance) && rig.focusDistance > 0.3);
    }
  }
});
