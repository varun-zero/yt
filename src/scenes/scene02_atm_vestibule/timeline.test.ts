import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATM_ANCHOR,
  SC02_DURATION_SEC,
  SC02_FPS,
  SC02_TOTAL_FRAMES,
  VESTIBULE_BOUNDS,
  evaluateSc02Camera,
  evaluateSc02State,
} from './timeline';

test('Scene 02 begins with 12s 24fps (288f) docked card 46mm out of pulsing green MEEI slot and zero human state', () => {
  assert.equal(SC02_FPS, 24);
  assert.equal(SC02_TOTAL_FRAMES, 288);
  assert.equal(SC02_DURATION_SEC, 12);

  const f1 = evaluateSc02State(1);
  const f20 = evaluateSc02State(20);
  assert.equal(f1.screenPhase, 'detected');
  assert.equal(f1.ledIsVermilion, false);
  assert.equal(f20.cardVisible, true);
  assert.ok(Math.abs(f20.cardProtrusionMeters - 0.046) < 0.0005, 'Docked card should protrude 46mm');
  assert.equal(f20.shutterOpen, 0);
  assert.equal(f20.cashSlideMeters, 0);
  assert.equal(f20.receiptFeedMeters, 0);
  assert.ok(f1.ceilingBallastShimmer >= 0.98 && f1.ceilingBallastShimmer <= 1.02);
});

test('2-stage motorized roller intake includes 4-frame hesitation (f50..54), headlight + taillight sweep (f72..172), and vermilion snap at f112', () => {
  const f40 = evaluateSc02State(40);
  const f50 = evaluateSc02State(50);
  const f53 = evaluateSc02State(53);
  const f90 = evaluateSc02State(90);
  const f111 = evaluateSc02State(111);
  const f112 = evaluateSc02State(112);
  const f124 = evaluateSc02State(124);
  const f158 = evaluateSc02State(158);

  assert.ok(f50.cardProtrusionMeters < f40.cardProtrusionMeters - 0.008, 'Stage-1 tug should pull ~10mm');
  assert.ok(
    Math.abs(f53.cardProtrusionMeters - f50.cardProtrusionMeters) < 0.0005,
    'Frames 50..54 should hold during chip/magstripe hesitation',
  );
  assert.equal(f90.cardVisible, false, 'Card should be fully ingested inside dark roller chamber by f90');
  assert.equal(f111.ledIsVermilion, false);
  assert.equal(f112.ledIsVermilion, true);
  assert.equal(f112.screenPhase, 'override');
  assert.ok(f124.headlightIntensity > 0.85, 'Passing traffic headlight should peak near frame 124');
  assert.ok(f158.taillightIntensity > 0.5, 'Subtle distant taillight red hint should appear near frame 158');
});

test('Cash shutter retracts with 1.5mm spring overshoot (f156..176), 20-sheet cash slides 52mm, receipt curls 62mm, card ejects 38mm', () => {
  const f155 = evaluateSc02State(155);
  const f176 = evaluateSc02State(176);
  const f177 = evaluateSc02State(177);
  const f236 = evaluateSc02State(236);
  const f270 = evaluateSc02State(270);

  assert.equal(f155.shutterOpen, 0);
  assert.equal(f176.shutterOpen, 1);
  assert.ok(Math.abs(f177.shutterOvershootMeters) > 0.0002, 'Shutter should exhibit subtle mechanical spring settle');
  assert.equal(f236.screenPhase, 'dispensing');
  assert.ok(Math.abs(f236.cashSlideMeters - 0.052) < 0.001, 'Cash stack should reach 52mm dispense by f236');
  assert.ok(f236.receiptFeedMeters > 0.032, 'Thermal receipt should be curling visibly by f236');
  assert.ok(Math.abs(f270.receiptFeedMeters - 0.062) < 0.001, 'Receipt should reach 62mm by f270');
  assert.equal(f270.cardVisible, true);
  assert.ok(Math.abs(f270.cardProtrusionMeters - 0.038) < 0.001, 'Motorized eject should protrude 38mm');
});

test('All 4 cinema cameras remain strictly inside 2.15m x 2.35m x 2.58m Maharashtra Indian ATM cabin bounds', () => {
  const cams = ['cam1', 'cam2', 'cam3', 'cam4'] as const;
  for (const cam of cams) {
    for (const f of [1, 20, 72, 124, 180, 236, 288]) {
      const pose = evaluateSc02Camera(cam, f);
      const [x, y, z] = pose.position;
      assert.ok(x > VESTIBULE_BOUNDS.minX + 0.05 && x < VESTIBULE_BOUNDS.maxX - 0.04, `${cam} f${f} X=${x}`);
      assert.ok(y > 0.2 && y < VESTIBULE_BOUNDS.height - 0.05, `${cam} f${f} Y=${y}`);
      assert.ok(z > VESTIBULE_BOUNDS.minZ + 0.05 && z < VESTIBULE_BOUNDS.maxZ - 0.05, `${cam} f${f} Z=${z}`);
      assert.ok(Number.isFinite(pose.focusDistance) && pose.focusDistance > 0.1);
    }
  }
  assert.equal(ATM_ANCHOR.slotY, 1.24);
  assert.equal(ATM_ANCHOR.cashBayY, 0.92);
  assert.equal(ATM_ANCHOR.receiptY, 1.42);
});
