import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SC05_SHOTS,
  evaluateSc05CameraPose,
  evaluateSc05State,
  resolveSc05ShotId,
} from './timeline';

test('Scene 05 registers all 10 forensic desk shots and resolves aliases cleanly', () => {
  assert.equal(SC05_SHOTS.length, 10);
  assert.equal(resolveSc05ShotId('shot_01_map_spread'), 'shot_01_map_spread');
  assert.equal(resolveSc05ShotId('shot_06_ar_macro'), 'shot_06_ar_macro');
  assert.equal(resolveSc05ShotId('08'), 'shot_08_un_p51_macro');
  assert.equal(resolveSc05ShotId(undefined), 'shot_01_map_spread');
});

test('shot_01_map_spread follows exact Cold Open order: India -> Canada -> UK -> Russia -> Hong Kong -> 28 countries', () => {
  const f36 = evaluateSc05State('shot_01_map_spread', 36).mapSpread;
  assert.ok(f36.india > 0.7 && f36.canada === 0 && f36.uk === 0 && f36.russia === 0);
  assert.equal(f36.activeCount, 1);

  const f80 = evaluateSc05State('shot_01_map_spread', 80).mapSpread;
  assert.ok(f80.india === 1 && f80.canada > 0.7 && f80.uk === 0);
  assert.equal(f80.activeCount, 2);

  const f115 = evaluateSc05State('shot_01_map_spread', 115).mapSpread;
  assert.ok(f115.canada === 1 && f115.uk > 0.6 && f115.russia === 0);
  assert.equal(f115.activeCount, 3);

  const f155 = evaluateSc05State('shot_01_map_spread', 155).mapSpread;
  assert.ok(f155.uk === 1 && f155.russia > 0.7 && f155.hongKong === 0);
  assert.equal(f155.activeCount, 4);

  const f190 = evaluateSc05State('shot_01_map_spread', 190).mapSpread;
  assert.ok(f190.russia === 1 && f190.hongKong > 0.8 && f190.wave1 === 0);
  assert.equal(f190.activeCount, 5);

  const f265 = evaluateSc05State('shot_01_map_spread', 265).mapSpread;
  assert.ok(f265.wave1 === 1 && f265.wave2 === 1 && f265.wave3 === 1);
  assert.equal(f265.activeCount, 28);
});

test('Document macro highlights, rack focus, and epilogue lamp dim evaluate deterministically', () => {
  const arStart = evaluateSc05State('shot_06_ar_macro', 1);
  const arMid = evaluateSc05State('shot_06_ar_macro', 120);
  assert.equal(arStart.arHighlightProgress, 0);
  assert.ok(arMid.arHighlightProgress > 0.9);

  const unSweep = evaluateSc05State('shot_08_un_p51_macro', 96);
  const unMid = evaluateSc05State('shot_08_un_p51_macro', 120);
  assert.equal(unSweep.unHighlight1Progress, 1);
  assert.ok(unSweep.unHighlight2Progress > 0.2 && unSweep.unHighlight2Progress < 0.8);
  assert.equal(unMid.unHighlight1Progress, 1);
  assert.equal(unMid.unHighlight2Progress, 1);

  const verdictStart = evaluateSc05CameraPose('shot_10_verdict', 1);
  const verdictEnd = evaluateSc05CameraPose('shot_10_verdict', 192);
  assert.equal(verdictStart.lampIntensityMul, 1);
  assert.ok(verdictEnd.lampIntensityMul <= 0.15);
});

test('All 10 shots produce finite above-table camera poses with valid optical DoF parameters', () => {
  for (const shot of SC05_SHOTS) {
    for (const f of [1, Math.round(shot.totalFrames * 0.5), shot.totalFrames]) {
      const pose = evaluateSc05CameraPose(shot.id, f);
      assert.ok(pose.position[1] > 0.12 && pose.position[1] < 1.6, `${shot.id} Y out of range`);
      assert.ok(Number.isFinite(pose.focusDistance) && pose.focusDistance > 0.1);
      assert.ok(pose.fov >= 18 && pose.fov <= 48);
    }
  }
});
