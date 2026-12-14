// ============================================================================
// Episode 1 — Archival Forensic Noir 2D Documentary B-Roll Renderers
// 9 Physical Forensic Artifacts (vox_01..vox_09) + 3 Atmospheric Fillers
// Strict Palette: #0A0C0E · #070908 · #E6E1D6 · #7A7E85 · #C82829
// Motion Physics: Mechanical Snap (zero bounce), Stepped Ticks, Optical Creep
// ============================================================================

import {
  DEFAULT_DATELINE,
  type DatelineParams,
  VOX_HEIGHT,
  VOX_WIDTH,
  type VoxClipId,
  clamp01,
  getClipById,
  lerp,
  mechanicalEase,
  opticalCreep,
  seg,
  snapExpo,
  steppedTick,
} from './clips';
import {
  NOIR,
  NOIR_FONTS,
  drawDistressedNoirStamp,
  drawDryCrimsonMarker,
  drawDryCrimsonUnderline,
  drawGlobalOpticalPass,
  drawPaperCrease,
  drawPhysicalSubstrate,
  hash01,
  overlayPaperTexture,
} from './primitives';
import { REGIONAL_MAP_PROJ, getRealArabianSeaBasemap } from './realMap';

// Fast cached two-pass bilinear optical lens defocus (avoids slow CPU ctx.filter blur stalls)
const opticalBlurCache = new Map<string, HTMLCanvasElement>();
let filler02SharpCanvas: HTMLCanvasElement | null = null;

function getOpticalBlurLayer(
  key: string,
  width: number,
  height: number,
  downscale: number,
  drawFn: (offCtx: CanvasRenderingContext2D) => void,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const fontSig = document.fonts ? document.fonts.status : 'loaded';
  const cacheKey = `${key}:${fontSig}`;
  const hit = opticalBlurCache.get(cacheKey);
  if (hit) return hit;

  const w1 = Math.max(16, Math.round(width * downscale));
  const h1 = Math.max(16, Math.round(height * downscale));
  const c1 = document.createElement('canvas');
  c1.width = w1;
  c1.height = h1;
  const ctx1 = c1.getContext('2d');
  if (!ctx1) return null;

  ctx1.scale(w1 / width, h1 / height);
  drawFn(ctx1);

  // Second gentle half-step downscale/upscale pass to smooth sharp glyph edges into authentic lens bokeh
  const w2 = Math.max(16, Math.round(w1 * 0.62));
  const h2 = Math.max(16, Math.round(h1 * 0.62));
  const c2 = document.createElement('canvas');
  c2.width = w2;
  c2.height = h2;
  const ctx2 = c2.getContext('2d');
  if (ctx2) {
    ctx2.imageSmoothingEnabled = true;
    ctx2.imageSmoothingQuality = 'high';
    ctx2.drawImage(c1, 0, 0, w2, h2);

    ctx1.clearRect(0, 0, w1, h1);
    ctx1.setTransform(1, 0, 0, 1, 0, 0);
    ctx1.imageSmoothingEnabled = true;
    ctx1.imageSmoothingQuality = 'high';
    ctx1.drawImage(c2, 0, 0, w1, h1);
  }

  opticalBlurCache.set(cacheKey, c1);
  return c1;
}

// ----------------------------------------------------------------------------
// VOX_01 — COSMOS 1906–2018 (Angled Archival Paper Ledger Strip + 2018 Tick)
// ----------------------------------------------------------------------------
function renderVox01(ctx: CanvasRenderingContext2D, f: number, total: number): void {
  drawPhysicalSubstrate(ctx, 'slate');

  // Optical rostrum camera creep (1.00 -> 1.035) + right-to-left horizontal pan stopping dead on 2018
  const creep = opticalCreep(f, total, 1.035);
  const panP = mechanicalEase(seg(f, 6, 102));
  const panX = lerp(420, -340, panP);

  ctx.save();
  ctx.translate(VOX_WIDTH / 2, VOX_HEIGHT / 2);
  ctx.scale(creep, creep);
  ctx.rotate((1.5 * Math.PI) / 180);
  ctx.translate(panX, 0);

  // Physical warm archival paper ledger strip resting on dark drafting desk
  const stripW = 2480;
  const stripH = 340;
  const sx = -stripW / 2;
  const sy = -stripH / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = NOIR.paper;
  ctx.fillRect(sx, sy, stripW, stripH);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(sx, sy, stripW, stripH);
  ctx.clip();
  overlayPaperTexture(ctx, sx, sy, stripW, stripH);
  drawPaperCrease(ctx, -180, sy, stripH, false);
  ctx.restore();

  // Thin engraved top/bottom archival hairline rules
  ctx.fillStyle = NOIR.hairlineLight;
  ctx.fillRect(sx + 60, sy + 28, stripW - 120, 1);
  ctx.fillRect(sx + 60, sy + stripH - 28, stripW - 120, 1);

  // Quiet right-aligned ledger header so it stays crisp and unclipped when camera stops on 2018
  ctx.fillStyle = NOIR.paperMuted;
  ctx.font = `500 18px ${NOIR_FONTS.mono}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('COSMOS CO-OPERATIVE BANK · PUNE · EST. 1906', 980, sy + 46);

  // Precision hairline timeline ruler: 1906 -> 2018
  const rx0 = -1020;
  const rx1 = 980;
  const ry = 22;

  ctx.strokeStyle = NOIR.paperInk;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(rx0, ry);
  ctx.lineTo(rx1, ry);
  ctx.stroke();

  // Fine 2-year ticks and decade ticks
  for (let yr = 1906; yr <= 2018; yr += 2) {
    const u = (yr - 1906) / 112;
    const tx = lerp(rx0, rx1, u);
    const isDecade = yr % 10 === 0 || yr === 1906 || yr === 2018;
    const tickH = yr === 2018 ? 0 : isDecade ? 24 : 10;
    if (tickH > 0) {
      ctx.strokeStyle = isDecade ? 'rgba(18, 19, 21, 0.72)' : 'rgba(18, 19, 21, 0.28)';
      ctx.lineWidth = isDecade ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(tx, ry - tickH);
      ctx.lineTo(tx, ry);
      ctx.stroke();
    }
    if (yr === 1906 || yr === 1920 || yr === 1940 || yr === 1960 || yr === 1980 || yr === 2000) {
      ctx.fillStyle = NOIR.paperInk;
      ctx.font = `500 22px ${NOIR_FONTS.mono}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(String(yr), tx, ry + 18);
    }
  }

  // Single focal snap: arterial crimson vertical tick snapping on at 2018 (0.14s mechanical snap)
  const snapP = snapExpo(seg(f, 102, 106));
  const x2018 = rx1;
  if (snapP > 0.001) {
    const h = 112 * snapP;
    ctx.strokeStyle = NOIR.crimson;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x2018, ry + 12);
    ctx.lineTo(x2018, ry - h);
    ctx.stroke();
  }

  ctx.fillStyle = snapP > 0.1 ? NOIR.crimson : NOIR.paperInk;
  ctx.font = `700 44px ${NOIR_FONTS.condensed}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('2018', x2018, ry + 18);

  ctx.restore();
  drawGlobalOpticalPass(ctx, f, false);
}

// ----------------------------------------------------------------------------
// VOX_02 — VISA FRAUD SPIKE (Raw Thermal-Paper Seismograph on Dark Slate Grid)
// ----------------------------------------------------------------------------
function renderVox02(ctx: CanvasRenderingContext2D, f: number, total: number): void {
  drawPhysicalSubstrate(ctx, 'slate');

  const creep = opticalCreep(f, total, 1.028);
  ctx.save();
  ctx.translate(VOX_WIDTH / 2, VOX_HEIGHT / 2);
  ctx.scale(creep, creep);
  ctx.translate(-VOX_WIDTH / 2, -VOX_HEIGHT / 2);

  // Thin faint 1px thermal seismograph gridlines (zero glow!)
  const gx = 140;
  const gy = 180;
  const gw = VOX_WIDTH - 280;
  const gh = 680;
  const baseY = gy + gh - 96;

  ctx.strokeStyle = 'rgba(230, 225, 214, 0.055)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = gx; x <= gx + gw; x += 64) {
    ctx.moveTo(x, gy);
    ctx.lineTo(x, gy + gh);
  }
  for (let y = gy; y <= gy + gh; y += 64) {
    ctx.moveTo(gx, y);
    ctx.lineTo(gx + gw, y);
  }
  ctx.stroke();

  // Hairline outer axis frame
  ctx.strokeStyle = 'rgba(230, 225, 214, 0.16)';
  ctx.strokeRect(gx, gy, gw, gh);

  // Subtle horizontal zero baseline guide
  ctx.strokeStyle = 'rgba(230, 225, 214, 0.12)';
  ctx.beginPath();
  ctx.moveTo(gx, baseY);
  ctx.lineTo(gx + gw, baseY);
  ctx.stroke();

  // Minimal monospace channel label top-left
  ctx.fillStyle = NOIR.muted;
  ctx.font = `500 18px ${NOIR_FONTS.mono}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText('VISA / RUPAY · WITHDRAWAL SEISMOGRAPH', gx, gy - 18);

  // Trace progression left-to-right across frames 8..134
  const traceP = clamp01(seg(f, 8, 134));
  const samples = 240;
  const spikeSample = 112; // 15:13 IST anomaly trigger
  const curSample = Math.floor(samples * traceP);

  // Precompute deterministic seismograph trace points
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= curSample; i++) {
    const x = gx + (i / samples) * gw;
    let y = baseY;
    if (i < spikeSample) {
      // Quiet flat baseline with tiny micro-jitter
      y = baseY + (hash01(i * 11.3) - 0.5) * 4.5;
    } else {
      const k = i - spikeSample;
      // Violent upward crimson polygraph spikes
      const envelope = Math.min(1, k / 5);
      const jagged =
        Math.abs(Math.sin(k * 0.78)) * 310 +
        Math.abs(Math.cos(k * 1.93)) * 165 +
        (hash01(i * 37.1) - 0.35) * 110;
      y = baseY - Math.max(24, jagged * envelope);
    }
    pts.push([x, Math.max(gy + 26, Math.min(baseY + 8, y))]);
  }

  // Bone-white flat baseline needle up to 15:13 IST
  const flatEnd = Math.min(curSample, spikeSample);
  if (flatEnd > 0) {
    ctx.strokeStyle = NOIR.paper;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= flatEnd; i++) {
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.stroke();
  }

  // Arterial crimson violent vertical spike segment from 15:13 IST onward
  if (curSample >= spikeSample) {
    const spikeX = gx + (spikeSample / samples) * gw;
    // Crisp 1px vertical timestamp hairline at 15:13 IST
    ctx.strokeStyle = 'rgba(200, 40, 41, 0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(spikeX, gy);
    ctx.lineTo(spikeX, gy + gh);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = NOIR.crimson;
    ctx.font = `600 20px ${NOIR_FONTS.mono}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('15:13 IST', spikeX + 12, gy + 18);

    // Jagged crimson needle
    ctx.strokeStyle = NOIR.crimson;
    ctx.lineWidth = 2.25;
    ctx.beginPath();
    ctx.moveTo(pts[spikeSample][0], pts[spikeSample][1]);
    for (let i = spikeSample + 1; i <= curSample; i++) {
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.stroke();
  }

  // Crisp needle stylus tip (no glow, no pulsing!)
  if (pts.length > 0) {
    const [tipX, tipY] = pts[pts.length - 1];
    ctx.fillStyle = curSample >= spikeSample ? NOIR.crimson : NOIR.paper;
    ctx.fillRect(tipX - 3, tipY - 3, 6, 6);
  }

  // Minimal stepped 12fps counter ticking up to 14,000+ once the breach hits
  const spikeFrame = 8 + (spikeSample / samples) * (134 - 8); // ~67
  if (f >= spikeFrame) {
    const tick = steppedTick(f - Math.floor(spikeFrame) + 1, 12);
    const maxTicks = 28;
    const countP = clamp01(tick / maxTicks);
    const val = Math.floor(countP * 14000);
    const displayStr = val >= 14000 ? '14,000+' : val.toLocaleString('en-US');

    ctx.fillStyle = NOIR.crimson;
    ctx.font = `700 64px ${NOIR_FONTS.condensed}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(displayStr, gx + gw, gy - 14);
  }

  ctx.restore();
  drawGlobalOpticalPass(ctx, f, false);
}

// ----------------------------------------------------------------------------
// VOX_03 — ISO-8583 PROTOCOL (1px Architectural Blueprint + Crisp Data Pulse)
// ----------------------------------------------------------------------------
function renderVox03(ctx: CanvasRenderingContext2D, f: number, total: number): void {
  drawPhysicalSubstrate(ctx, 'slate');

  const creep = opticalCreep(f, total, 1.028);
  ctx.save();
  ctx.translate(VOX_WIDTH / 2, VOX_HEIGHT / 2);
  ctx.scale(creep, creep);
  ctx.translate(-VOX_WIDTH / 2, -VOX_HEIGHT / 2);

  // Subtle 1px drafting board grid
  ctx.strokeStyle = 'rgba(230, 225, 214, 0.04)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 80; x <= VOX_WIDTH - 80; x += 80) {
    ctx.moveTo(x, 80);
    ctx.lineTo(x, VOX_HEIGHT - 80);
  }
  for (let y = 80; y <= VOX_HEIGHT - 80; y += 80) {
    ctx.moveTo(80, y);
    ctx.lineTo(VOX_WIDTH - 80, y);
  }
  ctx.stroke();

  // Three stark 1px rectangular boxes (0px radius, zero glow, zero icons)
  const boxW = 300;
  const boxH = 128;
  const cy = VOX_HEIGHT / 2;
  const by = cy - boxH / 2;
  const xAtm = 220;
  const xSw = 810;
  const xCore = 1400;

  const nodes = [
    { x: xAtm, label: 'ATM' },
    { x: xSw, label: 'SWITCH' },
    { x: xCore, label: 'CORE LEDGER' },
  ];

  // Connecting 1px hairline rules (top request line & bottom return line)
  const yReq = cy - 16;
  const yRep = cy + 16;

  ctx.strokeStyle = 'rgba(230, 225, 214, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  // ATM <-> SWITCH
  ctx.moveTo(xAtm + boxW, yReq);
  ctx.lineTo(xSw, yReq);
  ctx.moveTo(xSw, yRep);
  ctx.lineTo(xAtm + boxW, yRep);
  // SWITCH <-> CORE LEDGER
  ctx.moveTo(xSw + boxW, yReq);
  ctx.lineTo(xCore, yReq);
  ctx.moveTo(xCore, yRep);
  ctx.lineTo(xSw + boxW, yRep);
  ctx.stroke();

  // Draw the 3 stark 1px boxes
  for (const n of nodes) {
    ctx.fillStyle = NOIR.slate;
    ctx.fillRect(n.x, by, boxW, boxH);
    ctx.strokeStyle = 'rgba(230, 225, 214, 0.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(n.x, by, boxW, boxH);

    ctx.fillStyle = NOIR.paper;
    ctx.font = `500 24px ${NOIR_FONTS.mono}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(n.label, n.x + boxW / 2, cy);
  }

  // Minimal protocol tag above blueprint
  ctx.fillStyle = NOIR.muted;
  ctx.font = `400 16px ${NOIR_FONTS.mono}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText('ISO 8583 // AUTHORIZATION PATH', xAtm, by - 44);

  // Single crisp bone-white data pulse traveling: ATM -> SWITCH -> CORE -> SWITCH -> ATM
  let pulseX: number | null = null;
  let pulseY: number | null = null;

  if (f >= 12 && f < 40) {
    pulseX = lerp(xAtm + boxW, xSw, seg(f, 12, 40));
    pulseY = yReq;
  } else if (f >= 44 && f < 72) {
    pulseX = lerp(xSw + boxW, xCore, seg(f, 44, 72));
    pulseY = yReq;
  } else if (f >= 76 && f < 98) {
    pulseX = lerp(xCore, xSw + boxW, seg(f, 76, 98));
    pulseY = yRep;
  } else if (f >= 100 && f < 119) {
    pulseX = lerp(xSw, xAtm + boxW, seg(f, 100, 119));
    pulseY = yRep;
  }

  if (pulseX !== null && pulseY !== null) {
    // Crisp 10px bone-white pulse marker (zero glow!)
    ctx.fillStyle = NOIR.paper;
    ctx.fillRect(pulseX - 5, pulseY - 5, 10, 10);
  }

  // Mechanical snap: "DE39 : 00" response code snaps crisp onto ATM right upon return (frame 119+)
  const snapP = snapExpo(seg(f, 119, 123));
  if (snapP > 0.01) {
    ctx.save();
    ctx.globalAlpha = snapP;
    const tagY = by + boxH + 38;
    ctx.strokeStyle = NOIR.crimson;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(xAtm, tagY, 152, 46);
    ctx.fillStyle = NOIR.crimson;
    ctx.font = `700 24px ${NOIR_FONTS.mono}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DE39 : 00', xAtm + 76, tagY + 24);
    ctx.restore();
  }

  ctx.restore();
  drawGlobalOpticalPass(ctx, f, false);
}

// ----------------------------------------------------------------------------
// VOX_04 — CISA / FASTCASH (Macro Tilted Monochrome Scan + Dry Crimson Marker)
// ----------------------------------------------------------------------------
function renderVox04(ctx: CanvasRenderingContext2D, f: number, total: number): void {
  drawPhysicalSubstrate(ctx, 'slate');

  const creep = opticalCreep(f, total, 1.032);
  ctx.save();
  ctx.translate(VOX_WIDTH / 2, VOX_HEIGHT / 2);
  ctx.scale(creep, creep);
  ctx.rotate((-2.0 * Math.PI) / 180);

  // Full-bleed macro scanned monochrome US-CERT advisory page (#E6E1D6)
  const pw = 1760;
  const ph = 1180;
  const px = -pw / 2;
  const py = -ph / 2;

  ctx.fillStyle = NOIR.paper;
  ctx.fillRect(px, py, pw, ph);
  overlayPaperTexture(ctx, px, py, pw, ph);
  drawPaperCrease(ctx, px, -18, pw, true);

  const leftM = px + 180;
  // Soft-focus surrounding advisory lines rendered via cached optical defocus layer
  const blurredDoc = getOpticalBlurLayer('vox04_bg', pw, ph, 0.28, (bCtx) => {
    bCtx.fillStyle = NOIR.paperInk;
    bCtx.fillRect(180, 112, pw - 360, 4);
    bCtx.font = `700 20px ${NOIR_FONTS.mono}`;
    bCtx.textAlign = 'left';
    bCtx.textBaseline = 'top';
    bCtx.fillText('US-CERT / CISA TECHNICAL ALERT TA18-275A', 180, 134);
    bCtx.textAlign = 'right';
    bCtx.fillText('OCTOBER 2018', pw - 180, 134);
    bCtx.textAlign = 'left';

    bCtx.font = `400 32px ${NOIR_FONTS.courier}`;
    bCtx.fillText('HIDDEN COBRA actors have conducted remote intrusions against', 180, 236);
    bCtx.fillText('retail payment networks across Africa and Asia since 2016,', 180, 292);
    bCtx.fillText('maintaining persistent access inside unsupported legacy hosts.', 180, 348);

    bCtx.fillText('Indicators of compromise include unauthorized daemon binaries', 180, 748);
    bCtx.fillText('listening on internal transaction ports during coordinated', 180, 804);
    bCtx.fillText('multi-country cash-out intervals exceeding normal limits.', 180, 860);
  });
  if (blurredDoc) {
    ctx.save();
    ctx.globalAlpha = 0.56;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(blurredDoc, px, py, pw, ph);
    ctx.restore();
  }

  // Narrow razor-sharp focal band under macro rostrum lens
  ctx.fillStyle = NOIR.paperInk;
  ctx.font = `700 44px ${NOIR_FONTS.courier}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('FASTCash malware targets compromised', leftM, py + 454);
  ctx.fillText('AIX switch servers to intercept traffic', leftM, py + 528);
  ctx.fillText('and return forged ISO 8583 responses.', leftM, py + 602);

  // Single focal motion: ONE dry arterial-crimson marker swipe across the two key phrases
  const m1 = mechanicalEase(seg(f, 28, 72));
  const m2 = mechanicalEase(seg(f, 76, 118));
  drawDryCrimsonMarker(ctx, leftM - 6, py + 522, 488, 52, m1, 14);
  drawDryCrimsonMarker(ctx, leftM + 286, py + 596, 650, 52, m2, 23);

  ctx.restore();
  drawGlobalOpticalPass(ctx, f, true);
}

// ----------------------------------------------------------------------------
// VOX_05 — MONDAY SWIFT WIRE (Tractor-Feed MT103 Slip + 2-Frame Crimson Stamp)
// ----------------------------------------------------------------------------
function renderVox05(ctx: CanvasRenderingContext2D, f: number, total: number): void {
  drawPhysicalSubstrate(ctx, 'slate');

  const creep = opticalCreep(f, total, 1.024);
  ctx.save();
  ctx.translate(VOX_WIDTH / 2, VOX_HEIGHT / 2);
  ctx.scale(creep, creep);
  ctx.translate(-VOX_WIDTH / 2, -VOX_HEIGHT / 2);

  // Pale tractor-feed MT103 wire slip advancing upward in stepped 12fps mechanical clicks (3 lines)
  const feedStep = Math.min(36, steppedTick(f, 12));
  // 3 distinct mechanical line clicks across frames 1..72, then stops dead for 0.6s pause before stamp
  const clickIndex = feedStep < 10 ? 0 : feedStep < 20 ? 1 : feedStep < 30 ? 2 : 3;
  const slipOffsetY = -clickIndex * 42;

  const slipW = 1140;
  const slipH = 1180;
  const sx = (VOX_WIDTH - slipW) / 2;
  const sy = 110 + slipOffsetY;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = NOIR.paper;
  ctx.fillRect(sx, sy, slipW, slipH);
  ctx.restore();

  overlayPaperTexture(ctx, sx, sy, slipW, slipH);

  // Perforated tractor-feed sprocket columns on left & right margins
  ctx.strokeStyle = 'rgba(18, 19, 21, 0.18)';
  ctx.setLineDash([4, 5]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(sx + 68, sy);
  ctx.lineTo(sx + 68, sy + slipH);
  ctx.moveTo(sx + slipW - 68, sy);
  ctx.lineTo(sx + slipW - 68, sy + slipH);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let py = sy + 36; py < sy + slipH - 20; py += 52) {
    ctx.fillStyle = NOIR.slate;
    ctx.beginPath();
    ctx.arc(sx + 34, py, 9, 0, Math.PI * 2);
    ctx.arc(sx + slipW - 34, py, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Raw dot-matrix MT103 teletype fields (minimal, authentic, zero clip-art)
  const tx = sx + 124;
  ctx.fillStyle = NOIR.paperMuted;
  ctx.font = `500 20px ${NOIR_FONTS.mono}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('SWIFT FIN // MT103 SINGLE CUSTOMER CREDIT TRANSFER', tx, sy + 96);

  ctx.fillStyle = NOIR.hairlineLight;
  ctx.fillRect(tx, sy + 138, slipW - 248, 1);

  const wireLines = [
    { k: ':20:', v: 'COSB180813MT103-01', y: 184 },
    { k: ':32A:', v: '180813  INR  13.92 CR', y: 264, bold: true },
    { k: ':50K:', v: 'COSMOS CO-OP BANK · PUNE', y: 344 },
    { k: ':59:', v: 'ALM TRADING LTD', y: 424, bold: true },
    { k: '', v: 'HANG SENG BANK · HONG KONG', y: 478 },
  ];

  wireLines.forEach((ln, idx) => {
    // Lines print onto slip cleanly as tractor advances
    if (idx > clickIndex + 1) return;
    ctx.fillStyle = NOIR.paperMuted;
    ctx.font = `500 28px ${NOIR_FONTS.mono}`;
    ctx.fillText(ln.k, tx, sy + ln.y);

    ctx.fillStyle = NOIR.paperInk;
    ctx.font = `${ln.bold ? '700' : '500'} 32px ${NOIR_FONTS.mono}`;
    ctx.fillText(ln.v, tx + 116, sy + ln.y - 2);
  });

  // Pause 0.6s after click 3 (frame 60 -> 74), then hard 2-frame distressed crimson stamp!
  const stampStartFrame = 88;
  if (f >= stampStartFrame) {
    drawDistressedNoirStamp(
      ctx,
      '~₹8 CR FROZEN · 15 MIN',
      sx + slipW - 320,
      sy + 686,
      -4.0,
      f - stampStartFrame,
      71,
    );
  }

  ctx.restore();
  drawGlobalOpticalPass(ctx, f, false);
}

// ----------------------------------------------------------------------------
// VOX_06 — 3 LOSS FIGURES (Dark Forensic Ledger · Hard Cuts + 4px Crimson Bars)
// ----------------------------------------------------------------------------
function renderVox06(ctx: CanvasRenderingContext2D, f: number, total: number): void {
  drawPhysicalSubstrate(ctx, 'slate');

  const creep = opticalCreep(f, total, 1.026);
  ctx.save();
  ctx.translate(VOX_WIDTH / 2, VOX_HEIGHT / 2);
  ctx.scale(creep, creep);
  ctx.translate(-VOX_WIDTH / 2, -VOX_HEIGHT / 2);

  const lx = 260;
  const rx = VOX_WIDTH - 260;
  const rowW = rx - lx;

  // Faint monospace vertical ledger guide
  ctx.strokeStyle = 'rgba(230, 225, 214, 0.06)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(lx + 240, 210);
  ctx.lineTo(lx + 240, 860);
  ctx.stroke();

  const rows = [
    { key: 'FIR', val: '₹94.42 CR', ratio: 94.42 / 100.22, cutFrame: 16, y: 310 },
    { key: 'AUDITED', val: '₹98.66 CR', ratio: 98.66 / 100.22, cutFrame: 56, y: 510 },
    { key: 'FOREX', val: '₹100.22 CR', ratio: 1.0, cutFrame: 96, y: 710 },
  ];

  for (const r of rows) {
    // Hard 1-frame cut on (ZERO slide-in, ZERO fade-in!)
    if (f < r.cutFrame) continue;

    // Hairline row divider above
    ctx.fillStyle = 'rgba(230, 225, 214, 0.14)';
    ctx.fillRect(lx, r.y - 38, rowW, 1);

    // Strictly grid-aligned monospace key & rupee figure
    ctx.fillStyle = NOIR.muted;
    ctx.font = `500 26px ${NOIR_FONTS.mono}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(r.key, lx, r.y + 18);

    ctx.fillStyle = NOIR.paper;
    ctx.font = `600 44px ${NOIR_FONTS.mono}`;
    ctx.textAlign = 'right';
    ctx.fillText(r.val, rx, r.y + 18);

    // Razor-thin 4px crimson bar extending smoothly beside the figure
    const barP = snapExpo(seg(f, r.cutFrame, r.cutFrame + 18));
    const maxBarW = rowW - 560;
    const barX = lx + 260;
    const barY = r.y + 16;

    // Quiet track hairline
    ctx.fillStyle = 'rgba(230, 225, 214, 0.08)';
    ctx.fillRect(barX, barY, maxBarW, 4);

    // 4px arterial crimson fill
    ctx.fillStyle = NOIR.crimson;
    ctx.fillRect(barX, barY, maxBarW * r.ratio * barP, 4);
  }

  // Bottom ledger closing rule
  if (f >= 96) {
    ctx.fillStyle = 'rgba(230, 225, 214, 0.14)';
    ctx.fillRect(lx, 804, rowW, 1);
  }

  ctx.restore();
  drawGlobalOpticalPass(ctx, f, false);
}

// ----------------------------------------------------------------------------
// VOX_07 — PUNE–KOLHAPUR–DUBAI TRAIL (Real Natural Earth 1:50m Vector Map)
// ----------------------------------------------------------------------------
function renderVox07(ctx: CanvasRenderingContext2D, f: number, total: number): void {
  drawPhysicalSubstrate(ctx, 'slate');

  const creep = opticalCreep(f, total, 1.03);
  ctx.save();
  ctx.translate(VOX_WIDTH / 2, VOX_HEIGHT / 2);
  ctx.scale(creep, creep);
  ctx.translate(-VOX_WIDTH / 2, -VOX_HEIGHT / 2);

  const { mx, my, mw, mh, project } = REGIONAL_MAP_PROJ;

  // Blit cached Natural Earth 1:50m real vector coastline & country-border chart
  const basemap = getRealArabianSeaBasemap();
  if (basemap) {
    ctx.drawImage(basemap, 0, 0);
  }

  // Clip animated route & cell rings strictly inside the 1px coordinate frame
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, mw, mh);
  ctx.clip();

  // Exact WGS-84 coordinates
  const [puneX, puneY] = project(73.8567, 18.5204);
  const [kolX, kolY] = project(74.2433, 16.705);
  const [dubX, dubY] = project(55.2708, 25.2048);

  // Beat 1: Crisp bone-white pin ticks drop on PUNE & KOLHAPUR + faint 1px static concentric cell rings
  const drawCityPin = (
    x: number,
    y: number,
    name: string,
    coordsText: string,
    cutF: number,
    labelOffsetY = 0,
  ) => {
    if (f < cutF) return;
    const ringP = snapExpo(seg(f, cutF, cutF + 14));
    ctx.save();
    // Static 1px concentric cell-tower rings (zero glow, zero pulsing!)
    for (const r of [20, 42, 66]) {
      ctx.strokeStyle = 'rgba(230, 225, 214, 0.17)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, r * ringP, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Sharp bone-white cross-tick pin
    ctx.strokeStyle = NOIR.paper;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - 6, y);
    ctx.lineTo(x + 6, y);
    ctx.moveTo(x, y - 6);
    ctx.lineTo(x, y + 6);
    ctx.stroke();

    ctx.fillStyle = NOIR.paper;
    ctx.font = `600 20px ${NOIR_FONTS.mono}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, x + 16, y + labelOffsetY);

    ctx.fillStyle = NOIR.muted;
    ctx.font = `400 12px ${NOIR_FONTS.mono}`;
    ctx.fillText(coordsText, x + 16, y + labelOffsetY + 18);
    ctx.restore();
  };

  drawCityPin(puneX, puneY, 'PUNE', '18.52°N 73.86°E', 14, -4);
  drawCityPin(kolX, kolY, 'KOLHAPUR', '16.71°N 74.24°E', 32, 4);

  // Short local hairline link Kolhapur -> Pune
  if (f >= 44) {
    const lkP = snapExpo(seg(f, 44, 58));
    ctx.strokeStyle = 'rgba(230, 225, 214, 0.55)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(kolX, kolY);
    ctx.lineTo(lerp(kolX, puneX, lkP), lerp(kolY, puneY, lkP));
    ctx.stroke();
  }

  // Beat 2: Single dashed arterial crimson route line drawing smoothly across the real Arabian Sea to DUBAI
  const routeP = mechanicalEase(seg(f, 58, 124));
  if (routeP > 0.005) {
    const ctrlX = (puneX + dubX) / 2 - 20;
    const ctrlY = (puneY + dubY) / 2 - 58;
    const steps = 68;
    const maxI = Math.max(1, Math.floor(steps * routeP));

    ctx.save();
    ctx.strokeStyle = NOIR.crimson;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    for (let i = 0; i <= maxI; i++) {
      const u = i / steps;
      const inv = 1 - u;
      const rx = inv * inv * puneX + 2 * inv * u * ctrlX + u * u * dubX;
      const ry = inv * inv * puneY + 2 * inv * u * ctrlY + u * u * dubY;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Crimson terminal pin on DUBAI once the route arrives
  if (routeP > 0.94) {
    ctx.strokeStyle = NOIR.crimson;
    ctx.lineWidth = 2;
    ctx.strokeRect(dubX - 5, dubY - 5, 10, 10);

    // Subtle 1px static crimson target ring around Dubai
    ctx.strokeStyle = 'rgba(200, 40, 41, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(dubX, dubY, 24, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = NOIR.crimson;
    ctx.font = `700 22px ${NOIR_FONTS.mono}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('DUBAI', dubX - 18, dubY - 6);

    ctx.fillStyle = NOIR.muted;
    ctx.font = `400 12px ${NOIR_FONTS.mono}`;
    ctx.fillText('25.20°N 55.27°E', dubX - 18, dubY + 14);
  }
  ctx.restore();

  ctx.restore();
  drawGlobalOpticalPass(ctx, f, false);
}

// ----------------------------------------------------------------------------
// VOX_08 — BBC "GENTLE PEOPLE" QUOTE (Tight Macro Monochrome Newsprint Clipping)
// ----------------------------------------------------------------------------
function renderVox08(ctx: CanvasRenderingContext2D, f: number, total: number): void {
  drawPhysicalSubstrate(ctx, 'paper');

  // Subtle 1.00 -> 1.02 macro camera drift (holds nearly still!)
  const creep = opticalCreep(f, total, 1.02);
  ctx.save();
  ctx.translate(VOX_WIDTH / 2, VOX_HEIGHT / 2);
  ctx.scale(creep, creep);
  ctx.rotate((-0.8 * Math.PI) / 180);
  ctx.translate(-VOX_WIDTH / 2, -VOX_HEIGHT / 2);

  drawPaperCrease(ctx, -60, 560, VOX_WIDTH + 120, true);

  // Authentic newspaper vertical column rules left & right
  ctx.fillStyle = 'rgba(18, 19, 21, 0.22)';
  ctx.fillRect(280, -40, 1, VOX_HEIGHT + 80);
  ctx.fillRect(VOX_WIDTH - 280, -40, 1, VOX_HEIGHT + 80);

  // Soft-focus surrounding newsprint lines via cached optical defocus layer
  const blurredNews = getOpticalBlurLayer('vox08_bg', VOX_WIDTH, VOX_HEIGHT, 0.30, (bCtx) => {
    bCtx.fillStyle = NOIR.paperInk;
    bCtx.font = `400 34px ${NOIR_FONTS.serif}`;
    bCtx.textAlign = 'left';
    bCtx.textBaseline = 'top';
    bCtx.fillText('Neighbours in Kolhapur described the arrested men as quiet', 340, 232);
    bCtx.fillText('wage earners — a waiter, a driver, a local shoemaker — recruited', 340, 290);
    bCtx.fillText('for a small commission without knowing who controlled the cards.', 340, 348);

    bCtx.fillText('Investigators later confirmed that none of the street-level mules', 340, 686);
    bCtx.fillText('had ever spoken directly with the engineers who breached the switch.', 340, 744);
  });
  if (blurredNews) {
    ctx.save();
    ctx.globalAlpha = 0.44;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(blurredNews, 0, 0, VOX_WIDTH, VOX_HEIGHT);
    ctx.restore();
  }

  // Quiet hairline newsprint source tag
  ctx.fillStyle = NOIR.paperMuted;
  ctx.font = `500 18px ${NOIR_FONTS.mono}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('BBC NEWS · ARCHIVAL CLIPPING', 340, 444);

  // Huge, tactile monochrome serif letterforms
  const quoteText = '“They were gentle people.”';
  ctx.fillStyle = NOIR.paperInk;
  ctx.font = `italic 600 98px ${NOIR_FONTS.serif}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const qx = 336;
  const qy = 588;
  ctx.fillText(quoteText, qx, qy);

  const qW = ctx.measureText(quoteText).width;
  // Single focal motion: dry rough arterial crimson underline drawing steadily beneath the quote
  const ulP = mechanicalEase(seg(f, 28, 108));
  drawDryCrimsonUnderline(ctx, qx + 28, qx + qW - 24, qy + 20, ulP, 42);

  ctx.restore();
  drawGlobalOpticalPass(ctx, f, true);
}

// ----------------------------------------------------------------------------
// VOX_09 — UN S/2019/171 & VERDICT (Two-Beat Plate: Macro UN Scan -> Hard Cut)
// ----------------------------------------------------------------------------
function renderVox09(ctx: CanvasRenderingContext2D, f: number, total: number): void {
  const cutFrame = 86;

  if (f < cutFrame) {
    // BEAT 1 (frames 1–85): Macro scan of UN Security Council Report S/2019/171 · PARA 113
    drawPhysicalSubstrate(ctx, 'paper');

    const creep = opticalCreep(f, cutFrame, 1.022);
    ctx.save();
    ctx.translate(VOX_WIDTH / 2, VOX_HEIGHT / 2);
    ctx.scale(creep, creep);
    ctx.rotate((0.9 * Math.PI) / 180);
    ctx.translate(-VOX_WIDTH / 2, -VOX_HEIGHT / 2);

    drawPaperCrease(ctx, -60, 520, VOX_WIDTH + 120, true);

    const mx = 230;
    // Soft-focus surrounding UN document metadata via cached optical defocus layer
    const blurredUn = getOpticalBlurLayer('vox09_bg', VOX_WIDTH, VOX_HEIGHT, 0.32, (bCtx) => {
      bCtx.fillStyle = NOIR.paperInk;
      bCtx.font = `400 28px ${NOIR_FONTS.courier}`;
      bCtx.textAlign = 'left';
      bCtx.textBaseline = 'top';
      bCtx.fillText('UNITED NATIONS  ·  SECURITY COUNCIL  ·  5 MARCH 2019', mx, 198);
      bCtx.fillRect(mx, 240, VOX_WIDTH - mx * 2, 1.5);
      bCtx.fillText('112. The Panel continued its investigation into illicit cyber', mx, 282);
      bCtx.fillText('operations targeting financial institutions across Asia.', mx, 328);
      bCtx.fillText('114. Member States reported simultaneous ATM withdrawals', mx, 712);
      bCtx.fillText('in 28 jurisdictions totalling approximately $13.5 million.', mx, 758);
    });
    if (blurredUn) {
      ctx.save();
      ctx.globalAlpha = 0.46;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(blurredUn, 0, 0, VOX_WIDTH, VOX_HEIGHT);
      ctx.restore();
    }

    // Sharp focal typography: S/2019/171 · PARA 113
    ctx.fillStyle = NOIR.paperMuted;
    ctx.font = `600 22px ${NOIR_FONTS.mono}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('S/2019/171  ·  PAGE 51', mx, 420);

    // Clean mechanical crimson highlight on PARA 113
    const hlP = snapExpo(seg(f, 18, 44));
    drawDryCrimsonMarker(ctx, mx - 6, 466, 268, 58, hlP, 61);

    ctx.fillStyle = NOIR.paperInk;
    ctx.font = `700 48px ${NOIR_FONTS.courier}`;
    ctx.fillText('PARA 113.  Cosmos Bank cyberattack', mx, 474);
    ctx.font = `400 40px ${NOIR_FONTS.courier}`;
    ctx.fillText('attributed to DPRK / HIDDEN COBRA.', mx, 552);

    ctx.restore();
    drawGlobalOpticalPass(ctx, f, true);
  } else {
    // BEAT 2 (frames 86–180): HARD 1-FRAME CUT to stark dark ledger proportion bar!
    drawPhysicalSubstrate(ctx, 'slate');

    const creep = opticalCreep(f - cutFrame + 1, total - cutFrame + 1, 1.022);
    ctx.save();
    ctx.translate(VOX_WIDTH / 2, VOX_HEIGHT / 2);
    ctx.scale(creep, creep);
    ctx.translate(-VOX_WIDTH / 2, -VOX_HEIGHT / 2);

    const bx = 180;
    const bw = VOX_WIDTH - 360;
    const bh = 44;
    const by = VOX_HEIGHT / 2 - bh / 2;

    const fillP = snapExpo(seg(f, cutFrame + 6, cutFrame + 28));
    const recFrac = 5.72 / 100.22; // 5.707%
    const recW = bw * recFrac * fillP;

    // 94.3% dark crimson unrecovered void
    ctx.fillStyle = NOIR.crimsonVoid;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = NOIR.crimson;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, bw, bh);

    // 5.7% bone-white recovered slice
    ctx.fillStyle = NOIR.paper;
    ctx.fillRect(bx, by, recW, bh);

    // Minimal stark monospace labels directly aligned to the proportion bar
    ctx.fillStyle = NOIR.paper;
    ctx.font = `600 32px ${NOIR_FONTS.mono}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('₹5.72 CR RECOVERED', bx, by - 26);

    ctx.fillStyle = NOIR.crimson;
    ctx.textAlign = 'right';
    ctx.fillText('₹100.22 CR LOST', bx + bw, by - 26);

    ctx.fillStyle = NOIR.muted;
    ctx.font = `500 20px ${NOIR_FONTS.mono}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('5.7%', bx, by + bh + 22);

    ctx.textAlign = 'right';
    ctx.fillText('94.3% UNRECOVERED', bx + bw, by + bh + 22);

    ctx.restore();
    drawGlobalOpticalPass(ctx, f, false);
  }
}

// ----------------------------------------------------------------------------
// FILLER_01 — RAW ISO-8583 HEX STREAM (Monochrome Phosphor CRT · 10fps Stepped)
// ----------------------------------------------------------------------------
function renderFiller01(ctx: CanvasRenderingContext2D, f: number): void {
  drawPhysicalSubstrate(ctx, 'phosphor');

  // Stepped 10fps mechanical scroll tick
  const tick = steppedTick(f, 10);
  const rowH = 38;
  const visibleRows = 26;
  const startY = 48;

  // Deterministic crimson flash row (one row per second flashes crisp DE39:00 APPROVED)
  const secBucket = Math.floor((f - 1) / 24);
  const flashRowOffset = 5 + Math.floor(hash01(secBucket * 19.7 + 3) * 14);
  const flashActive = ((f - 1) % 24) < 12;

  ctx.save();
  ctx.font = `400 21px ${NOIR_FONTS.mono}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  for (let i = 0; i < visibleRows; i++) {
    const seq = tick + i;
    const y = startY + i * rowH;

    // Deterministic ISO-8583 raw packet row
    const sec = (seq * 2) % 60;
    const ms = Math.floor(hash01(seq * 7.3) * 999);
    const hexA = Math.floor(hash01(seq * 13.1) * 0xffff)
      .toString(16)
      .toUpperCase()
      .padStart(4, '0');
    const hexB = Math.floor(hash01(seq * 29.7) * 0xffffffff)
      .toString(16)
      .toUpperCase()
      .padStart(8, '0');
    const panTail = String(1000 + Math.floor(hash01(seq * 41.9) * 8999));
    const stan = String(100000 + Math.floor(hash01(seq * 53.3) * 899999));

    const isCrimsonFlash = flashActive && i === flashRowOffset;
    const prefix = `15:${String(14 + Math.floor(seq / 30)).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(ms).padStart(3, '0')}   0200   B238${hexA}${hexB}   4591XXXX${panTail}   STAN:${stan}   `;

    ctx.fillStyle = isCrimsonFlash ? NOIR.muted : 'rgba(122, 126, 133, 0.34)';
    ctx.fillText(prefix, 96, y);

    const statusX = 96 + ctx.measureText(prefix).width;
    ctx.fillStyle = isCrimsonFlash ? NOIR.crimson : 'rgba(122, 126, 133, 0.42)';
    ctx.font = `${isCrimsonFlash ? '700' : '400'} 21px ${NOIR_FONTS.mono}`;
    ctx.fillText(isCrimsonFlash ? 'DE39:00 APPROVED' : 'DE39:00', statusX, y);
    ctx.font = `400 21px ${NOIR_FONTS.mono}`;
  }

  // Faint horizontal CRT phosphor scanlines (strictly monochrome, zero glow!)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  for (let y = 0; y < VOX_HEIGHT; y += 4) {
    ctx.fillRect(0, y, VOX_WIDTH, 1.5);
  }
  ctx.restore();

  drawGlobalOpticalPass(ctx, f, false);
}

// ----------------------------------------------------------------------------
// FILLER_02 — MICROFILM / LEDGER SCAN (Macro Rostrum Pan + Narrow Shallow DoF)
// ----------------------------------------------------------------------------
function renderFiller02(ctx: CanvasRenderingContext2D, f: number, total: number): void {
  drawPhysicalSubstrate(ctx, 'paper');

  const t = total > 1 ? (f - 1) / (total - 1) : 0;
  const panY = lerp(40, -210, t);
  const panX = lerp(-24, 34, t);
  const creep = opticalCreep(f, total, 1.035);

  const sheetW = VOX_WIDTH;
  const sheetH = VOX_HEIGHT + 520;
  const drawLedgerContents = (tCtx: CanvasRenderingContext2D) => {
    const cols = [120, 420, 820, 1260, 1620];
    tCtx.strokeStyle = 'rgba(18, 19, 21, 0.22)';
    tCtx.lineWidth = 1;
    tCtx.beginPath();
    for (const cx of cols) {
      tCtx.moveTo(cx, 0);
      tCtx.lineTo(cx, sheetH);
    }
    for (let y = 20; y < sheetH; y += 54) {
      tCtx.moveTo(60, y);
      tCtx.lineTo(sheetW - 60, y);
    }
    tCtx.stroke();

    tCtx.fillStyle = NOIR.paperInk;
    tCtx.font = `500 22px ${NOIR_FONTS.mono}`;
    tCtx.textAlign = 'left';
    tCtx.textBaseline = 'middle';

    for (let r = 0; r < 26; r++) {
      const y = 47 + r * 54;
      const acct = `COSB-014-${String(4100 + r * 17)}`;
      const amt = (10000 + Math.floor(hash01(r * 13.7) * 8) * 5000).toLocaleString('en-IN');
      const ref = `TXN${String(881040 + r * 31)}`;
      tCtx.fillText('11-08-2018', 148, y);
      tCtx.fillText(acct, 448, y);
      tCtx.fillText(ref, 848, y);
      tCtx.fillText(`INR ${amt}.00`, 1288, y);
      tCtx.fillText('00', 1660, y);
    }
  };

  const blurredLedger = getOpticalBlurLayer('filler02_blur', sheetW, sheetH, 0.22, drawLedgerContents);

  // Full optically-defocused microfilm ledger layer
  if (blurredLedger) {
    ctx.save();
    ctx.translate(VOX_WIDTH / 2 + panX, VOX_HEIGHT / 2 + panY);
    ctx.scale(creep, creep);
    ctx.rotate((-1.2 * Math.PI) / 180);
    ctx.translate(-VOX_WIDTH / 2, -VOX_HEIGHT / 2 - 140);
    ctx.globalAlpha = 0.65;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(blurredLedger, 0, 0, sheetW, sheetH);
    ctx.restore();
  }

  // Feathered horizontal sharp-focus lens band composited smoothly via vertical alpha mask
  if (typeof document !== 'undefined') {
    if (!filler02SharpCanvas) {
      filler02SharpCanvas = document.createElement('canvas');
      filler02SharpCanvas.width = VOX_WIDTH;
      filler02SharpCanvas.height = VOX_HEIGHT;
    }
    const sCtx = filler02SharpCanvas.getContext('2d');
    if (sCtx) {
      sCtx.setTransform(1, 0, 0, 1, 0, 0);
      sCtx.clearRect(0, 0, VOX_WIDTH, VOX_HEIGHT);
      sCtx.save();
      drawPhysicalSubstrate(sCtx, 'paper');
      sCtx.translate(VOX_WIDTH / 2 + panX, VOX_HEIGHT / 2 + panY);
      sCtx.scale(creep, creep);
      sCtx.rotate((-1.2 * Math.PI) / 180);
      sCtx.translate(-VOX_WIDTH / 2, -VOX_HEIGHT / 2 - 140);
      drawLedgerContents(sCtx);
      sCtx.restore();

      // Feather top & bottom focus falloff cleanly into the blurred plate (zero hard clip seam)
      sCtx.save();
      sCtx.globalCompositeOperation = 'destination-in';
      const maskGrad = sCtx.createLinearGradient(0, 290, 0, 790);
      maskGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
      maskGrad.addColorStop(0.28, 'rgba(0,0,0,1)');
      maskGrad.addColorStop(0.72, 'rgba(0,0,0,1)');
      maskGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
      sCtx.fillStyle = maskGrad;
      sCtx.fillRect(0, 0, VOX_WIDTH, VOX_HEIGHT);
      sCtx.restore();

      ctx.drawImage(filler02SharpCanvas, 0, 0);
    }
  }

  drawGlobalOpticalPass(ctx, f, true);
}

// ----------------------------------------------------------------------------
// FILLER_03 — MECHANICAL DATELINE SLATE (1px Crimson Rule + 16fps Type-In)
// ----------------------------------------------------------------------------
function renderFiller03(
  ctx: CanvasRenderingContext2D,
  f: number,
  total: number,
  dateline: DatelineParams,
): void {
  drawPhysicalSubstrate(ctx, 'slate');

  const creep = opticalCreep(f, total, 1.02);
  ctx.save();
  ctx.translate(VOX_WIDTH / 2, VOX_HEIGHT / 2);
  ctx.scale(creep, creep);
  ctx.translate(-VOX_WIDTH / 2, -VOX_HEIGHT / 2);

  const x = 144;
  const ruleY = VOX_HEIGHT - 224;

  // Single 1px arterial crimson horizontal rule extending cleanly 0 -> 180px
  const ruleP = snapExpo(seg(f, 6, 18));
  ctx.fillStyle = NOIR.crimson;
  ctx.fillRect(x, ruleY, 180 * ruleP, 1.5);

  // Sharp IBM Plex Mono date & location clicking in character-by-character at 16fps
  const tick16 = steppedTick(Math.max(1, f - 12), 16);
  const dateText = (dateline.date || DEFAULT_DATELINE.date).toUpperCase();
  const locText = (dateline.location || DEFAULT_DATELINE.location).toUpperCase();

  const dateChars = Math.min(dateText.length, tick16);
  const locChars = Math.min(locText.length, Math.max(0, tick16 - dateText.length - 4));

  ctx.fillStyle = NOIR.paper;
  ctx.font = `500 32px ${NOIR_FONTS.mono}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(dateText.slice(0, dateChars), x, ruleY + 26);

  if (locChars > 0) {
    ctx.fillStyle = NOIR.muted;
    ctx.font = `400 22px ${NOIR_FONTS.mono}`;
    ctx.fillText(locText.slice(0, locChars), x, ruleY + 74);
  }

  ctx.restore();
  drawGlobalOpticalPass(ctx, f, false);
}

// ----------------------------------------------------------------------------
// Master Clip Dispatcher
// ----------------------------------------------------------------------------
export function renderVoxClipFrame(
  ctx: CanvasRenderingContext2D,
  clipId: VoxClipId,
  frameIndex: number,
  dateline: DatelineParams = DEFAULT_DATELINE,
): void {
  const clip = getClipById(clipId);
  const f = Math.max(1, Math.min(clip.totalFrames, Math.round(frameIndex)));
  const total = clip.totalFrames;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, VOX_WIDTH, VOX_HEIGHT);

  switch (clip.id) {
    case 'vox_01':
      renderVox01(ctx, f, total);
      break;
    case 'vox_02':
      renderVox02(ctx, f, total);
      break;
    case 'vox_03':
      renderVox03(ctx, f, total);
      break;
    case 'vox_04':
      renderVox04(ctx, f, total);
      break;
    case 'vox_05':
      renderVox05(ctx, f, total);
      break;
    case 'vox_06':
      renderVox06(ctx, f, total);
      break;
    case 'vox_07':
      renderVox07(ctx, f, total);
      break;
    case 'vox_08':
      renderVox08(ctx, f, total);
      break;
    case 'vox_09':
      renderVox09(ctx, f, total);
      break;
    case 'filler_01':
      renderFiller01(ctx, f);
      break;
    case 'filler_02':
      renderFiller02(ctx, f, total);
      break;
    case 'filler_03':
      renderFiller03(ctx, f, total, dateline);
      break;
  }

  ctx.restore();
}
