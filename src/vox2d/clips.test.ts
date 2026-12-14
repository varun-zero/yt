import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VOX_CLIPS,
  VOX_FPS,
  VOX_HEIGHT,
  VOX_WIDTH,
  clampFrame,
  formatTimecode,
  getClipById,
  mechanicalEase,
  opticalCreep,
  resolveClipId,
  seg,
  snapExpo,
  steppedTick,
} from './clips.ts';

test('VOX_CLIPS defines exact 9 narrative + 3 filler Archival Forensic Noir clips', () => {
  assert.equal(VOX_WIDTH, 1920);
  assert.equal(VOX_HEIGHT, 1080);
  assert.equal(VOX_FPS, 24);
  assert.equal(VOX_CLIPS.length, 12);

  const ids = VOX_CLIPS.map((c) => c.id);
  assert.deepEqual(ids, [
    'vox_01',
    'vox_02',
    'vox_03',
    'vox_04',
    'vox_05',
    'vox_06',
    'vox_07',
    'vox_08',
    'vox_09',
    'filler_01',
    'filler_02',
    'filler_03',
  ]);

  for (const clip of VOX_CLIPS) {
    assert.equal(clip.totalFrames, Math.round(clip.durationSec * VOX_FPS));
    assert.ok(clip.previewFrame >= 1 && clip.previewFrame <= clip.totalFrames);
  }
});

test('resolveClipId maps exact IDs, shorthands, and invalid inputs cleanly', () => {
  assert.equal(resolveClipId('vox_01'), 'vox_01');
  assert.equal(resolveClipId('filler_03'), 'filler_03');
  assert.equal(resolveClipId('05'), 'vox_05');
  assert.equal(resolveClipId('10'), 'filler_01');
  assert.equal(resolveClipId('unknown_clip'), 'vox_01');
  assert.equal(resolveClipId(null), 'vox_01');
});

test('Mechanical motion physics (snapExpo, mechanicalEase, opticalCreep) never overshoot or bounce', () => {
  assert.equal(snapExpo(0), 0);
  assert.equal(snapExpo(1), 1);
  let prevSnap = -1;
  let prevMech = -1;
  for (let i = 0; i <= 100; i++) {
    const t = i / 100;
    const s = snapExpo(t);
    const m = mechanicalEase(t);
    assert.ok(s >= prevSnap && s <= 1, `snapExpo must be monotonic and <= 1 at t=${t}`);
    assert.ok(m >= prevMech && m <= 1, `mechanicalEase must be monotonic and <= 1 at t=${t}`);
    prevSnap = s;
    prevMech = m;
  }

  assert.equal(opticalCreep(1, 144, 1.035), 1.0);
  assert.ok(Math.abs(opticalCreep(144, 144, 1.035) - 1.035) < 1e-9);
  assert.equal(steppedTick(1, 12), 0);
  assert.equal(steppedTick(2, 12), 0);
  assert.equal(steppedTick(3, 12), 1);
  assert.equal(steppedTick(25, 12), 12);
});

test('clampFrame, seg, and formatTimecode behave deterministically', () => {
  const c = getClipById('vox_05');
  assert.equal(clampFrame(c, -10), 1);
  assert.equal(clampFrame(c, 999), c.totalFrames);
  assert.equal(seg(10, 20, 40), 0);
  assert.equal(seg(30, 20, 40), 0.5);
  assert.equal(seg(60, 20, 40), 1);
  assert.equal(formatTimecode(1), '00:00.0');
  assert.equal(formatTimecode(25), '00:01.0');
});
