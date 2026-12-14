// ============================================================================
// Episode 1 — Archival Forensic Noir 2D B-Roll Catalog & Mechanical Motion Math
// 1920x1080 @ 24 fps · 9 Core Narrative Artifacts + 3 Atmospheric Fillers
// Zero bounce, zero spring, zero overshoot — mechanical snap & optical creep only.
// ============================================================================

export const VOX_WIDTH = 1920;
export const VOX_HEIGHT = 1080;
export const VOX_FPS = 24;

export type VoxClipId =
  | 'vox_01'
  | 'vox_02'
  | 'vox_03'
  | 'vox_04'
  | 'vox_05'
  | 'vox_06'
  | 'vox_07'
  | 'vox_08'
  | 'vox_09'
  | 'filler_01'
  | 'filler_02'
  | 'filler_03';

export type VoxCategoryFilter = 'all' | 'narrative' | 'filler';

export interface VoxClipSpec {
  id: VoxClipId;
  index: string;
  category: 'narrative' | 'filler';
  categoryLabel: string;
  title: string;
  artifact: string;
  durationSec: number;
  totalFrames: number;
  previewFrame: number;
}

export interface DatelineParams {
  date: string;
  location: string;
}

export const DEFAULT_DATELINE: DatelineParams = {
  date: '11 AUGUST 2018 · 15:13 IST',
  location: 'PUNE, MAHARASHTRA · INDIA',
};

export const VOX_CLIPS: readonly VoxClipSpec[] = [
  {
    id: 'vox_01',
    index: '01',
    category: 'narrative',
    categoryLabel: 'VOX_01',
    title: 'Cosmos 1906–2018',
    artifact: 'Angled archival ledger ruler creeping to 2018 crimson tick',
    durationSec: 6.0,
    totalFrames: 144,
    previewFrame: 122,
  },
  {
    id: 'vox_02',
    index: '02',
    category: 'narrative',
    categoryLabel: 'VOX_02',
    title: 'Visa Fraud Spike',
    artifact: 'Thermal seismograph baseline spiking crimson at 15:13 IST',
    durationSec: 6.5,
    totalFrames: 156,
    previewFrame: 136,
  },
  {
    id: 'vox_03',
    index: '03',
    category: 'narrative',
    categoryLabel: 'VOX_03',
    title: 'ISO-8583 Protocol',
    artifact: '1px drafting blueprint: ATM -> SWITCH -> CORE LEDGER -> 00',
    durationSec: 7.0,
    totalFrames: 168,
    previewFrame: 124,
  },
  {
    id: 'vox_04',
    index: '04',
    category: 'narrative',
    categoryLabel: 'VOX_04',
    title: 'CISA / FASTCash',
    artifact: 'Macro tilted monochrome US-CERT scan with dry crimson marker swipe',
    durationSec: 6.5,
    totalFrames: 156,
    previewFrame: 124,
  },
  {
    id: 'vox_05',
    index: '05',
    category: 'narrative',
    categoryLabel: 'VOX_05',
    title: 'Monday SWIFT Wire',
    artifact: '12fps tractor-feed MT103 slip + 2-frame distressed crimson freeze stamp',
    durationSec: 7.0,
    totalFrames: 168,
    previewFrame: 136,
  },
  {
    id: 'vox_06',
    index: '06',
    category: 'narrative',
    categoryLabel: 'VOX_06',
    title: '3 Loss Figures',
    artifact: 'Dark forensic ledger: 3 hairline monospace rows + 4px crimson bars',
    durationSec: 7.0,
    totalFrames: 168,
    previewFrame: 138,
  },
  {
    id: 'vox_07',
    index: '07',
    category: 'narrative',
    categoryLabel: 'VOX_07',
    title: 'Pune–Kolhapur–Dubai Trail',
    artifact: 'Desaturated dark vector map with 1px cell rings & dashed crimson route',
    durationSec: 7.0,
    totalFrames: 168,
    previewFrame: 132,
  },
  {
    id: 'vox_08',
    index: '08',
    category: 'narrative',
    categoryLabel: 'VOX_08',
    title: 'BBC "Gentle People"',
    artifact: 'Tight macro monochrome newsprint clipping + dry crimson underline',
    durationSec: 6.0,
    totalFrames: 144,
    previewFrame: 112,
  },
  {
    id: 'vox_09',
    index: '09',
    category: 'narrative',
    categoryLabel: 'VOX_09',
    title: 'UN S/2019/171 & Verdict',
    artifact: 'UN Para 113 scan hard-cutting to 5.7% recovery vs 94.3% crimson void',
    durationSec: 7.5,
    totalFrames: 180,
    previewFrame: 144,
  },
  {
    id: 'filler_01',
    index: '10',
    category: 'filler',
    categoryLabel: 'FILLER_01',
    title: 'Raw ISO-8583 Hex Stream',
    artifact: 'Monochrome phosphor CRT scrolling 10fps hex with crimson DE39:00 flash',
    durationSec: 6.0,
    totalFrames: 144,
    previewFrame: 84,
  },
  {
    id: 'filler_02',
    index: '11',
    category: 'filler',
    categoryLabel: 'FILLER_02',
    title: 'Microfilm / Ledger Scan',
    artifact: 'Macro rostrum pan across grainy bank-ledger columns with shallow DoF',
    durationSec: 6.0,
    totalFrames: 144,
    previewFrame: 78,
  },
  {
    id: 'filler_03',
    index: '12',
    category: 'filler',
    categoryLabel: 'FILLER_03',
    title: 'Mechanical Dateline Slate',
    artifact: '1px crimson rule extending 180px + 16fps character-stepped dateline',
    durationSec: 5.0,
    totalFrames: 120,
    previewFrame: 104,
  },
];

export function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Normalized segment progress [0..1] across [startFrame..endFrame] */
export function seg(frame: number, startFrame: number, endFrame: number): number {
  if (endFrame <= startFrame) return frame >= startFrame ? 1 : 0;
  return clamp01((frame - startFrame) / (endFrame - startFrame));
}

/**
 * Mechanical exponential snap — closely matches cubic-bezier(0.16, 1, 0.3, 1).
 * Strictly monotonic in [0, 1] with ZERO bounce and ZERO overshoot.
 */
export function snapExpo(t: number): number {
  const c = clamp01(t);
  if (c === 0) return 0;
  if (c === 1) return 1;
  return 1 - Math.pow(2, -10 * c);
}

/** Smooth decelerating linear-mechanical curve for hairline sweeps (zero bounce) */
export function mechanicalEase(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

/** Quantize a 24fps frame index into stepped mechanical ticks at targetFps (e.g., 10, 12, 16fps) */
export function steppedTick(frame: number, targetFps: number): number {
  const f = Math.max(0, Math.floor(frame) - 1);
  return Math.floor((f * targetFps) / VOX_FPS);
}

/** Continuous optical rostrum-camera creep across the entire clip duration */
export function opticalCreep(frame: number, totalFrames: number, maxScale = 1.035): number {
  const t = totalFrames > 1 ? clamp01((frame - 1) / (totalFrames - 1)) : 0;
  return lerp(1.0, maxScale, t);
}

export function resolveClipId(raw: string | null | undefined): VoxClipId {
  if (!raw) return 'vox_01';
  const norm = raw.trim().toLowerCase();
  const exact = VOX_CLIPS.find((c) => c.id === norm);
  if (exact) return exact.id;
  // Support 1-based numeric index or shorthand (e.g., "1", "01", "f1")
  const byIdx = VOX_CLIPS.find((c) => c.index === norm || String(Number(c.index)) === norm);
  if (byIdx) return byIdx.id;
  const byPrefix = VOX_CLIPS.find((c) => norm.startsWith(c.id));
  return byPrefix ? byPrefix.id : 'vox_01';
}

export function getClipById(id: VoxClipId): VoxClipSpec {
  return VOX_CLIPS.find((c) => c.id === id) ?? VOX_CLIPS[0];
}

export function clampFrame(clip: VoxClipSpec, frame: number): number {
  if (!Number.isFinite(frame)) return 1;
  return Math.max(1, Math.min(clip.totalFrames, Math.round(frame)));
}

export function formatTimecode(frame: number): string {
  const sec = Math.max(0, (frame - 1) / VOX_FPS);
  const mins = Math.floor(sec / 60);
  const rem = sec - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}
