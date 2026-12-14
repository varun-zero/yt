// ============================================================================
// Archival Forensic Noir — Tactile Substrates & Unified 24fps Optical Pass
// Strict Palette: #0A0C0E (Slate), #070908 (Phosphor), #E6E1D6 (Paper/Bone),
//                 #7A7E85 (Muted Ink), #C82829 (Arterial Crimson ONLY).
// Zero neon glows, zero border-radius > 2px, zero bounce.
// ============================================================================

import { VOX_HEIGHT, VOX_WIDTH, clamp01, lerp } from './clips';

export const NOIR_FONTS = {
  mono: "'IBM Plex Mono', 'Courier Prime', ui-monospace, monospace",
  courier: "'Courier Prime', 'Courier New', monospace",
  condensed: "'Barlow Condensed', sans-serif",
  serif: "'Newsreader', Georgia, serif",
} as const;

export const NOIR = {
  slate: '#0A0C0E',
  phosphor: '#070908',
  paper: '#E6E1D6',
  paperDeep: '#D8D2C4',
  paperInk: '#121315',
  paperMuted: '#56595F',
  muted: '#7A7E85',
  mutedDim: '#3B3E44',
  hairlineDark: 'rgba(230, 225, 214, 0.14)',
  hairlineLight: 'rgba(18, 19, 21, 0.20)',
  crimson: '#C82829',
  crimsonVoid: '#2C0E10',
} as const;

/** Deterministic PRNG hash in [0, 1] */
export function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// ----------------------------------------------------------------------------
// Cached Physical Substrates & 24fps Monochrome Film Grain Tiles
// ----------------------------------------------------------------------------
const tileCache = new Map<string, HTMLCanvasElement>();

function getSurfaceTile(kind: 'slate' | 'paper'): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `noir_surface_${kind}_v2`;
  const hit = tileCache.get(key);
  if (hit) return hit;

  const size = 384;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;

  const img = g.createImageData(size, size);
  const d = img.data;
  let s = kind === 'paper' ? 4211 : 8837;
  const nextRand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s >>> 16) / 65536;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      // Box-Muller-like triangular approximation for organic mineral/fiber tooth
      const n = (nextRand() + nextRand() + nextRand()) / 3;
      // Subtle low-frequency slate/paper mottling
      const mottle =
        Math.sin((x / size) * Math.PI * 4 + Math.cos((y / size) * Math.PI * 2)) * 0.5 +
        Math.cos((y / size) * Math.PI * 6 - (x / size) * Math.PI * 2) * 0.5;

      if (kind === 'paper') {
        const delta = (n - 0.5) * 34 + mottle * 6;
        const dark = delta < 0;
        d[i] = dark ? 38 : 250;
        d[i + 1] = dark ? 39 : 247;
        d[i + 2] = dark ? 42 : 240;
        d[i + 3] = Math.min(48, Math.round(Math.abs(delta) * 1.1));
      } else {
        // Honed dark architectural slate (cool 6000K mineral micro-grain matching sc05 tabletop)
        const v = Math.max(0, Math.min(255, Math.round((n - 0.35) * 40 + mottle * 8)));
        d[i] = 178;
        d[i + 1] = 194;
        d[i + 2] = 212;
        d[i + 3] = Math.min(22, Math.max(0, Math.round(v * 0.42)));
      }
    }
  }
  g.putImageData(img, 0, 0);

  if (kind === 'paper') {
    // Physical rag-paper fibers & subtle archival toner dust
    for (let i = 0; i < 160; i++) {
      const x = hash01(i * 4.3 + 11) * size;
      const y = hash01(i * 7.1 + 19) * size;
      const len = 3 + hash01(i * 9.7) * 11;
      const ang = hash01(i * 13.3) * Math.PI * 2;
      g.strokeStyle = i % 3 === 0 ? 'rgba(26, 28, 32, 0.11)' : 'rgba(84, 80, 72, 0.08)';
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      g.stroke();
    }
  } else {
    // Subtle honed-slate hairline mineral striations (matches sc05 dark slate desk)
    for (let i = 0; i < 55; i++) {
      const x = hash01(i * 6.7 + 3) * size;
      const y = hash01(i * 11.1 + 9) * size;
      const len = 18 + hash01(i * 17.3) * 44;
      const ang = (hash01(i * 3.9) - 0.5) * 0.35;
      g.strokeStyle = i % 2 === 0 ? 'rgba(169, 194, 224, 0.032)' : 'rgba(0, 0, 0, 0.12)';
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      g.stroke();
    }
  }

  tileCache.set(key, c);
  return c;
}

/**
 * Dual-scale 35mm cinema film grain tile (neutral gray 128 midpoint for overlay/soft-light)
 * Combines fine single-pixel silver grain with organic 2px halide clumping so grain
 * survives 1080p H.264/PNG compression and matches the 3D AgX nocturnal aesthetic.
 */
function getFilmGrainTile(variantIndex: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const idx = ((variantIndex % 12) + 12) % 12;
  const key = `noir_grain35mm_${idx}`;
  const hit = tileCache.get(key);
  if (hit) return hit;

  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;

  // Coarse 2px organic halide clump buffer (128x128)
  const coarse = new Float32Array((size / 2) * (size / 2));
  let s = 1337 + idx * 7919;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s >>> 16) / 65536;
  };
  for (let i = 0; i < coarse.length; i++) {
    // Approximate Gaussian centered at 0 in [-1, 1]
    coarse[i] = (rand() + rand() + rand() - 1.5) * 0.9;
  }

  const img = g.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    const cy = (y >> 1) * (size >> 1);
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const fine = (rand() + rand() + rand() - 1.5) * 1.05;
      const clump = coarse[cy + (x >> 1)];
      // Slight cool-silver film halide bias (virtually monochrome, subtle 500T cinema tooth)
      const val = fine * 0.58 + clump * 0.42;
      const lum = Math.max(0, Math.min(255, Math.round(128 + val * 86)));
      d[i] = Math.max(0, Math.min(255, lum - 1));
      d[i + 1] = lum;
      d[i + 2] = Math.max(0, Math.min(255, lum + 2));
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  tileCache.set(key, c);
  return c;
}

/** Fill a matte drafting board (#0A0C0E), scanned archival paper (#E6E1D6), or phosphor glass (#070908) */
export function drawPhysicalSubstrate(
  ctx: CanvasRenderingContext2D,
  substrate: 'slate' | 'paper' | 'phosphor',
): void {
  ctx.save();
  if (substrate === 'paper') {
    ctx.fillStyle = NOIR.paper;
    ctx.fillRect(-120, -120, VOX_WIDTH + 240, VOX_HEIGHT + 240);
    const tile = getSurfaceTile('paper');
    if (tile) {
      const pat = ctx.createPattern(tile, 'repeat');
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(-120, -120, VOX_WIDTH + 240, VOX_HEIGHT + 240);
      }
    }
  } else if (substrate === 'phosphor') {
    ctx.fillStyle = NOIR.phosphor;
    ctx.fillRect(-120, -120, VOX_WIDTH + 240, VOX_HEIGHT + 240);
  } else {
    ctx.fillStyle = NOIR.slate;
    ctx.fillRect(-120, -120, VOX_WIDTH + 240, VOX_HEIGHT + 240);
    const tile = getSurfaceTile('slate');
    if (tile) {
      const pat = ctx.createPattern(tile, 'repeat');
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(-120, -120, VOX_WIDTH + 240, VOX_HEIGHT + 240);
      }
    }
  }
  ctx.restore();
}

/** Apply paper fiber texture inside an arbitrary clip region */
export function overlayPaperTexture(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const tile = getSurfaceTile('paper');
  if (!tile) return;
  const pat = ctx.createPattern(tile, 'repeat');
  if (!pat) return;
  ctx.save();
  ctx.fillStyle = pat;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/** Draw subtle archival scan crease across a paper sheet */
export function drawPaperCrease(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  horizontal = true,
): void {
  ctx.save();
  if (horizontal) {
    const g = ctx.createLinearGradient(0, y - 14, 0, y + 14);
    g.addColorStop(0, 'rgba(18, 19, 21, 0)');
    g.addColorStop(0.47, 'rgba(18, 19, 21, 0.065)');
    g.addColorStop(0.53, 'rgba(255, 252, 245, 0.24)');
    g.addColorStop(1, 'rgba(18, 19, 21, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y - 14, w, 28);
  } else {
    const g = ctx.createLinearGradient(x - 14, 0, x + 14, 0);
    g.addColorStop(0, 'rgba(18, 19, 21, 0)');
    g.addColorStop(0.47, 'rgba(18, 19, 21, 0.065)');
    g.addColorStop(0.53, 'rgba(255, 252, 245, 0.22)');
    g.addColorStop(1, 'rgba(18, 19, 21, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 14, y, 28, w);
  }
  ctx.restore();
}

/** Dry arterial-crimson marker swipe with rough brush texture & multiply blend */
export function drawDryCrimsonMarker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  progress: number,
  seed = 7,
): void {
  const p = clamp01(progress);
  if (p <= 0.005) return;
  const curW = w * p;

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = 'rgba(200, 40, 41, 0.42)';

  // Rough organic marker stroke silhouette (chisel slant + fibrous top/bottom edges)
  ctx.beginPath();
  ctx.moveTo(x + 6, y);
  const segs = 22;
  for (let i = 1; i <= segs; i++) {
    const u = i / segs;
    const px = x + 6 + curW * u;
    const j = (hash01(seed * 13 + i * 3.1) - 0.5) * 3.2;
    ctx.lineTo(px, y + j);
  }
  ctx.lineTo(x + curW, y + h);
  for (let i = segs - 1; i >= 0; i--) {
    const u = i / segs;
    const px = x + curW * u;
    const j = (hash01(seed * 29 + i * 4.7) - 0.5) * 3.2;
    ctx.lineTo(px, y + h + j);
  }
  ctx.closePath();
  ctx.fill();

  // Dry-brush longitudinal bristle streaks
  ctx.fillStyle = 'rgba(200, 40, 41, 0.16)';
  for (let b = 0; b < 4; b++) {
    const by = y + (b + 0.5) * (h / 4);
    ctx.fillRect(x + 2, by, Math.max(0, curW - 4), 2.5);
  }
  ctx.restore();
}

/** Dry rough crimson pen underline (zero bounce, zero glow) */
export function drawDryCrimsonUnderline(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  progress: number,
  seed = 19,
): void {
  const p = clamp01(progress);
  if (p <= 0.005) return;
  const endX = lerp(x1, x2, p);

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.strokeStyle = NOIR.crimson;
  ctx.lineCap = 'butt';

  // Primary rough ink stroke + thin dry-bristle twin pass
  for (let pass = 0; pass < 2; pass++) {
    ctx.lineWidth = pass === 0 ? 5.2 : 1.8;
    ctx.globalAlpha = pass === 0 ? 0.88 : 0.45;
    ctx.beginPath();
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const px = lerp(x1, endX, u);
      const py = y + pass * 4.2 + (hash01(seed * 17 + pass * 31 + i * 2.3) - 0.5) * 2.6;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Distressed matte crimson rubber stamp — hard 2-frame mechanical slam (ZERO bounce!) */
export function drawDistressedNoirStamp(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  angleDeg: number,
  visibleFrames: number,
  seed = 53,
): void {
  if (visibleFrames < 0) return;
  // Hard 2-frame slam: frame 0 slightly oversized & crisp, frame 1+ locked dead at 1.00
  const scale = visibleFrames === 0 ? 1.06 : 1.0;
  const alpha = visibleFrames === 0 ? 0.72 : 0.88;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((angleDeg * Math.PI) / 180);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;

  ctx.font = `700 44px ${NOIR_FONTS.condensed}`;
  const tw = ctx.measureText(text).width;
  const pw = tw + 44;
  const ph = 66;

  ctx.strokeStyle = NOIR.crimson;
  ctx.lineWidth = 3.5;
  ctx.strokeRect(-pw / 2, -ph / 2, pw, ph);
  ctx.lineWidth = 1;
  ctx.strokeRect(-pw / 2 + 5, -ph / 2 + 5, pw - 10, ph - 10);

  ctx.fillStyle = NOIR.crimson;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 2);

  // Subtle ink-void distress speckles stamped in paper tone
  ctx.fillStyle = NOIR.paper;
  for (let i = 0; i < 48; i++) {
    const sx = (hash01(seed + i * 5.3) - 0.5) * pw;
    const sy = (hash01(seed + i * 9.1) - 0.5) * ph;
    ctx.globalAlpha = 0.25 + hash01(seed + i * 11.7) * 0.35;
    ctx.fillRect(sx, sy, 2.2, 1.8);
  }
  ctx.restore();
}

/**
 * Unified 3D-Matched DI Color Grade & 24fps 35mm Optical Pass rendered over EVERY frame:
 * Matches sc01–sc05 AgX cinematography (`ForensicDeskEngine.ts`):
 *  1. 4300K warm-neutral overhead architect lamp pool (upper-left key)
 *  2. 6000K cool nocturnal slate shadow split-tone + upper-right cool rim spill
 *  3. AgX lifted cool-slate shadow toe & subtle highlight roll-off
 *  4. Tactile 24fps dual-scale 35mm film grain (Gaussian + halide clumping)
 *  5. Calibrated optical lens vignette (cool-slate edge falloff)
 */
export function drawGlobalOpticalPass(
  ctx: CanvasRenderingContext2D,
  frame: number,
  isLightPlate = false,
): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  if (isLightPlate) {
    // 1a. Neutralize yellow cast slightly to match sc05 3D paper stock (#eaedf1 multiply)
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = 'rgba(232, 237, 244, 0.30)';
    ctx.fillRect(0, 0, VOX_WIDTH, VOX_HEIGHT);

    // 1b. 4300K overhead architect lamp falloff across physical paper sheet
    // Center upper-left stays warm-lit under lamp; outer perimeter cools toward 6000K night room bounce
    const paperLamp = ctx.createRadialGradient(
      VOX_WIDTH * 0.44,
      VOX_HEIGHT * 0.38,
      VOX_HEIGHT * 0.14,
      VOX_WIDTH * 0.5,
      VOX_HEIGHT * 0.5,
      VOX_WIDTH * 0.72,
    );
    paperLamp.addColorStop(0.0, 'rgba(255, 245, 232, 0.04)');
    paperLamp.addColorStop(0.55, 'rgba(218, 224, 234, 0.14)');
    paperLamp.addColorStop(1.0, 'rgba(130, 146, 168, 0.36)');
    ctx.fillStyle = paperLamp;
    ctx.fillRect(0, 0, VOX_WIDTH, VOX_HEIGHT);
    ctx.restore();

    // Subtle warm 4300K key highlight bloom right under the overhead rostrum lamp
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const warmPool = ctx.createRadialGradient(
      VOX_WIDTH * 0.42,
      VOX_HEIGHT * 0.36,
      40,
      VOX_WIDTH * 0.42,
      VOX_HEIGHT * 0.36,
      VOX_WIDTH * 0.52,
    );
    warmPool.addColorStop(0.0, 'rgba(255, 220, 180, 0.20)');
    warmPool.addColorStop(1.0, 'rgba(255, 220, 180, 0)');
    ctx.fillStyle = warmPool;
    ctx.fillRect(0, 0, VOX_WIDTH, VOX_HEIGHT);
    ctx.restore();
  } else {
    // 1a. AgX lifted cool-slate nocturnal shadow toe (matches sc01–sc05 deep steel-blue blacks)
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = 'rgba(11, 18, 28, 0.28)';
    ctx.fillRect(0, 0, VOX_WIDTH, VOX_HEIGHT);

    // 1b. 4300K warm-neutral overhead architect lamp pool from upper-left (-0.22, 1.24, -0.14)
    const deskLamp = ctx.createRadialGradient(
      VOX_WIDTH * 0.42,
      VOX_HEIGHT * 0.34,
      20,
      VOX_WIDTH * 0.44,
      VOX_HEIGHT * 0.42,
      VOX_WIDTH * 0.56,
    );
    deskLamp.addColorStop(0.0, 'rgba(255, 218, 178, 0.068)');
    deskLamp.addColorStop(0.45, 'rgba(240, 205, 172, 0.028)');
    deskLamp.addColorStop(1.0, 'rgba(255, 218, 178, 0)');
    ctx.fillStyle = deskLamp;
    ctx.fillRect(0, 0, VOX_WIDTH, VOX_HEIGHT);

    // 1c. Faint 6000K cool nocturnal grazing rim spill from upper-right (matches sc05 coolRimLight #a9c2e0)
    const coolRim = ctx.createLinearGradient(VOX_WIDTH, 0, VOX_WIDTH * 0.35, VOX_HEIGHT * 0.72);
    coolRim.addColorStop(0.0, 'rgba(169, 194, 224, 0.055)');
    coolRim.addColorStop(0.5, 'rgba(127, 147, 174, 0.018)');
    coolRim.addColorStop(1.0, 'rgba(127, 147, 174, 0)');
    ctx.fillStyle = coolRim;
    ctx.fillRect(0, 0, VOX_WIDTH, VOX_HEIGHT);
    ctx.restore();
  }

  // 2. Subtle AgX filmic S-curve micro-contrast pass
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  const contrastGrade = ctx.createLinearGradient(0, 0, 0, VOX_HEIGHT);
  contrastGrade.addColorStop(0.0, isLightPlate ? 'rgba(255, 240, 224, 0.08)' : 'rgba(200, 214, 232, 0.05)');
  contrastGrade.addColorStop(1.0, isLightPlate ? 'rgba(24, 34, 48, 0.12)' : 'rgba(10, 16, 26, 0.14)');
  ctx.fillStyle = contrastGrade;
  ctx.fillRect(0, 0, VOX_WIDTH, VOX_HEIGHT);
  ctx.restore();

  // 3. Tactile 24fps dual-scale 35mm cinema film grain (shifts deterministically every frame)
  const grain = getFilmGrainTile(frame);
  if (grain) {
    const pat = ctx.createPattern(grain, 'repeat');
    if (pat) {
      const ox = Math.floor(hash01(frame * 13.7 + 5.1) * 256);
      const oy = Math.floor(hash01(frame * 29.3 + 11.9) * 256);

      // Primary midtone/highlight celluloid tooth via overlay
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = isLightPlate ? 0.18 : 0.24;
      ctx.translate(-ox, -oy);
      ctx.fillStyle = pat;
      ctx.fillRect(ox, oy, VOX_WIDTH, VOX_HEIGHT);
      ctx.restore();

      // Secondary shadow-floor micro-grain so deep nocturnal slate never looks digitally flat
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = isLightPlate ? 0.032 : 0.048;
      ctx.translate(-((ox + 97) % 256), -((oy + 53) % 256));
      ctx.fillStyle = pat;
      ctx.fillRect((ox + 97) % 256, (oy + 53) % 256, VOX_WIDTH, VOX_HEIGHT);
      ctx.restore();
    }
  }

  // 4. Calibrated optical lens vignette (cool-slate nocturnal falloff matching sc05 VignetteEffect)
  const vig = ctx.createRadialGradient(
    VOX_WIDTH * 0.48,
    VOX_HEIGHT * 0.48,
    VOX_HEIGHT * 0.34,
    VOX_WIDTH * 0.5,
    VOX_HEIGHT * 0.5,
    VOX_WIDTH * 0.65,
  );
  vig.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(0.68, isLightPlate ? 'rgba(12, 18, 28, 0.10)' : 'rgba(5, 9, 15, 0.16)');
  vig.addColorStop(1.0, isLightPlate ? 'rgba(10, 15, 24, 0.46)' : 'rgba(4, 7, 12, 0.62)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VOX_WIDTH, VOX_HEIGHT);

  ctx.restore();
}
