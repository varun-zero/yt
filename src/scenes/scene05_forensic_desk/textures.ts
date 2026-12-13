import * as THREE from 'three';

export interface Sc05Textures {
  paperFiberBumpTex: THREE.CanvasTexture;
  kraftEnvelopeTex: THREE.CanvasTexture;
  brassRulerTex: THREE.CanvasTexture;
  slateTitleTex: THREE.CanvasTexture;
  fbiAlertTex: THREE.CanvasTexture;
  cosmosPhotoTex: THREE.CanvasTexture;
  atmLedgerTex: THREE.CanvasTexture;
  debitCardTex: THREE.CanvasTexture;
  arMacroTex: THREE.CanvasTexture;
  mulesCardTex: THREE.CanvasTexture;
  bombayHcTex: THREE.CanvasTexture;
  unP51MacroTex: THREE.CanvasTexture;
  fourRecordsTex: THREE.CanvasTexture;
  verdictSlip1Tex: THREE.CanvasTexture;
  verdictSlip2Tex: THREE.CanvasTexture;
  cosmosPhotoReady: Promise<void>;
  updateFbiAlert: (stampProgress: number) => void;
  updateArMacro: (highlightProgress: number) => void;
  updateUnP51Macro: (h1: number, h2: number) => void;
  dispose: () => void;
}

/** Deterministic pseudo-random helper so every paper grain speckle is identical across frames. */
function hash2(i: number, seed: number): number {
  const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/** Paints subtle cotton-rag paper fibers & aged warm vignette (never blinding #FFFFFF). */
function paintArchivalPaperBase(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseHex = '#d1c8b4',
  edgeDark = 0.14,
  seed = 1,
): void {
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(w * 0.48, h * 0.45, w * 0.15, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  grad.addColorStop(0, 'rgba(232, 224, 206, 0.16)');
  grad.addColorStop(1, `rgba(68, 56, 40, ${edgeDark})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 4200; i++) {
    const x = hash2(i, seed) * w;
    const y = hash2(i + 71, seed + 3) * h;
    const len = 2 + hash2(i + 19, seed + 7) * 6;
    const alpha = 0.016 + hash2(i + 37, seed + 11) * 0.028;
    ctx.fillStyle = i % 3 === 0 ? `rgba(242, 236, 224, ${alpha})` : `rgba(52, 42, 30, ${alpha})`;
    ctx.fillRect(x, y, len, 1.2);
  }
}

/** Paints dark matte archival charcoal stock with fine slate-cotton texture. */
function paintDarkArchivalStock(ctx: CanvasRenderingContext2D, w: number, h: number, baseHex = '#1b1f25', seed = 5): void {
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(w * 0.46, h * 0.44, w * 0.1, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  grad.addColorStop(0, 'rgba(46, 52, 62, 0.20)');
  grad.addColorStop(1, 'rgba(8, 10, 13, 0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 3600; i++) {
    const x = hash2(i, seed) * w;
    const y = hash2(i + 41, seed + 9) * h;
    const alpha = 0.015 + hash2(i + 13, seed + 17) * 0.022;
    ctx.fillStyle = i % 2 === 0 ? `rgba(218, 210, 194, ${alpha})` : `rgba(6, 8, 10, ${alpha})`;
    ctx.fillRect(x, y, 2.2, 1.2);
  }
}

/** Draws an organic, hand-swept vermilion highlighter stroke blended with multiply so printed ink stays razor-sharp. */
function drawMultiplyVermilionHighlight(
  ctx: CanvasRenderingContext2D,
  x: number,
  yTop: number,
  fullWidth: number,
  height: number,
  progress: number,
  seed = 1,
): void {
  if (progress <= 0.005) return;
  const sweepW = fullWidth * Math.min(1, Math.max(0, progress));
  if (sweepW < 2) return;

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';

  // Soft slightly organic tapered chisel-tip marker stroke
  const grad = ctx.createLinearGradient(x, yTop, x + sweepW, yTop);
  grad.addColorStop(0, 'rgba(206, 36, 24, 0.64)');
  grad.addColorStop(0.82, 'rgba(196, 30, 20, 0.60)');
  grad.addColorStop(1, 'rgba(176, 24, 16, 0.48)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x + 2, yTop + 1);
  const segs = 12;
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const jitter = (hash2(i, seed) - 0.5) * 3.0;
    ctx.lineTo(x + sweepW * t, yTop + jitter);
  }
  // Angled chisel tip leading edge
  ctx.lineTo(x + sweepW - 5, yTop + height + 1);
  for (let i = segs - 1; i >= 0; i--) {
    const t = i / segs;
    const jitter = (hash2(i + 30, seed + 2) - 0.5) * 3.0;
    ctx.lineTo(x + sweepW * t, yTop + height + jitter);
  }
  ctx.closePath();
  ctx.fill();

  // Subtle darker pigment pooling along top and bottom chisel edges
  ctx.strokeStyle = 'rgba(165, 24, 16, 0.24)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(x + 2, yTop + 2);
  ctx.lineTo(x + sweepW - 2, yTop + 2);
  ctx.moveTo(x + 1, yTop + height - 1);
  ctx.lineTo(x + sweepW - 5, yTop + height - 1);
  ctx.stroke();

  ctx.restore();
}

function makeCanvasTexture(canvas: HTMLCanvasElement, maxAniso: number, isLinear = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/** Word-wraps a paragraph cleanly onto a 2D canvas and returns the final baseline Y. */
function drawWrappedParagraph(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
): number {
  const words = text.split(' ');
  let line = '';
  let curY = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, curY);
      line = w;
      curY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

/**
 * Draws a single line, shrinking the current font's pixel size (never growing it) until the text fits maxWidth.
 * Respects the current textAlign. Restores the original font afterwards.
 */
function fillTextFit(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number): void {
  const original = ctx.font;
  const m = /(\d+(?:\.\d+)?)px/.exec(original);
  if (m) {
    let size = parseFloat(m[1]);
    const minSize = size * 0.6;
    while (ctx.measureText(text).width > maxWidth && size > minSize) {
      size -= 0.5;
      ctx.font = original.replace(m[0], `${size}px`);
    }
  }
  ctx.fillText(text, x, y);
  ctx.font = original;
}

interface RichSegment {
  text: string;
  /** Emphasised segments are kept on one line and their position is reported back for highlighter sweeps. */
  emphasis?: boolean;
}

interface RichPlacement {
  x: number;
  y: number;
  w: number;
}

/**
 * Word-wraps a paragraph made of plain and emphasised segments. Each emphasised segment is never split
 * across lines, so a single highlighter sweep can cover it. Returns the next baseline Y and the placement
 * (x, baseline y, width) of every emphasised segment in order.
 */
function drawRichParagraph(
  ctx: CanvasRenderingContext2D,
  segments: ReadonlyArray<RichSegment>,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  regularFont: string,
  regularFill: string,
  emphasisFont: string,
  emphasisFill: string,
): { endY: number; placements: RichPlacement[] } {
  type Token = { text: string; emphasis: boolean; segIndex: number };
  const tokens: Token[] = [];
  segments.forEach((seg, segIndex) => {
    if (seg.emphasis) {
      tokens.push({ text: seg.text, emphasis: true, segIndex });
    } else {
      for (const w of seg.text.split(' ')) {
        if (w) tokens.push({ text: w, emphasis: false, segIndex });
      }
    }
  });

  const placements: RichPlacement[] = [];
  const measure = (t: Token) => {
    ctx.font = t.emphasis ? emphasisFont : regularFont;
    return ctx.measureText(t.text).width;
  };
  ctx.font = regularFont;
  const spaceW = ctx.measureText(' ').width;

  // Tokens attach to the previous one without a space when the segment boundary has no whitespace
  const joinsPrev = (i: number) => {
    if (i === 0) return false;
    const prev = tokens[i - 1];
    const cur = tokens[i];
    if (prev.segIndex === cur.segIndex) return true;
    const prevSeg = segments[prev.segIndex].text;
    const curSeg = segments[cur.segIndex].text;
    return !/\s$/.test(prevSeg) && !/^\s/.test(curSeg);
  };

  let curX = x;
  let curY = y;
  let lineHasContent = false;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const w = measure(t);
    const sameSeg = i > 0 && tokens[i - 1].segIndex === t.segIndex;
    const gap = lineHasContent && (sameSeg || !joinsPrev(i)) ? spaceW : 0;
    if (lineHasContent && curX + gap + w > x + maxWidth) {
      curX = x;
      curY += lineHeight;
      lineHasContent = false;
    }
    const drawX = curX + (lineHasContent ? gap : 0);
    ctx.font = t.emphasis ? emphasisFont : regularFont;
    ctx.fillStyle = t.emphasis ? emphasisFill : regularFill;
    ctx.fillText(t.text, drawX, curY);
    if (t.emphasis) placements.push({ x: drawX, y: curY, w });
    curX = drawX + w;
    lineHasContent = true;
  }
  ctx.font = regularFont;
  ctx.fillStyle = regularFill;
  return { endY: curY + lineHeight, placements };
}

export function createSc05Textures(maxAniso: number): Sc05Textures {
  const disposables: THREE.Texture[] = [];

  // ---------------------------------------------------------------------------
  // 0. Cotton-Rag Paper Micro-Fiber Bump Map (512 x 512)
  // ---------------------------------------------------------------------------
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bumpCtx = bumpCanvas.getContext('2d')!;
  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9500; i++) {
    const x = hash2(i, 101) * 512;
    const y = hash2(i + 53, 103) * 512;
    const v = 104 + Math.floor(hash2(i + 17, 107) * 48);
    bumpCtx.fillStyle = `rgb(${v},${v},${v})`;
    bumpCtx.fillRect(x, y, 1 + (i % 3), 1 + ((i + 1) % 2));
  }
  const paperFiberBumpTex = makeCanvasTexture(bumpCanvas, maxAniso, true);
  paperFiberBumpTex.wrapS = THREE.RepeatWrapping;
  paperFiberBumpTex.wrapT = THREE.RepeatWrapping;
  paperFiberBumpTex.repeat.set(3, 4);
  disposables.push(paperFiberBumpTex);

  // ---------------------------------------------------------------------------
  // 1. Weathered Manila Kraft Clasp Envelope Texture (1024 x 1280)
  // ---------------------------------------------------------------------------
  const kraftCanvas = document.createElement('canvas');
  kraftCanvas.width = 1024;
  kraftCanvas.height = 1280;
  const kCtx = kraftCanvas.getContext('2d')!;
  kCtx.fillStyle = '#8e7350';
  kCtx.fillRect(0, 0, 1024, 1280);
  const kGrad = kCtx.createLinearGradient(0, 0, 1024, 1280);
  kGrad.addColorStop(0, 'rgba(170, 140, 98, 0.24)');
  kGrad.addColorStop(0.5, 'rgba(116, 92, 60, 0.08)');
  kGrad.addColorStop(1, 'rgba(54, 41, 26, 0.34)');
  kCtx.fillStyle = kGrad;
  kCtx.fillRect(0, 0, 1024, 1280);
  // Cellulose kraft pulp fibers
  for (let i = 0; i < 6200; i++) {
    const x = hash2(i, 21) * 1024;
    const y = hash2(i + 19, 23) * 1280;
    const len = 3 + hash2(i + 5, 29) * 12;
    const a = 0.03 + hash2(i + 11, 31) * 0.05;
    kCtx.fillStyle = i % 3 === 0 ? `rgba(210, 184, 142, ${a})` : `rgba(48, 34, 18, ${a})`;
    kCtx.fillRect(x, y, len, 1.3);
  }
  // Top flap seam & fold crease
  kCtx.strokeStyle = 'rgba(42, 30, 16, 0.36)';
  kCtx.lineWidth = 3;
  kCtx.beginPath();
  kCtx.moveTo(0, 210);
  kCtx.lineTo(1024, 210);
  kCtx.stroke();
  kCtx.strokeStyle = 'rgba(210, 184, 146, 0.18)';
  kCtx.lineWidth = 2;
  kCtx.beginPath();
  kCtx.moveTo(0, 213);
  kCtx.lineTo(1024, 213);
  kCtx.stroke();
  // Quiet docket ink stamp on kraft folder
  kCtx.fillStyle = 'rgba(34, 26, 18, 0.65)';
  kCtx.font = '600 22px "IBM Plex Mono", monospace';
  kCtx.fillText('EVIDENCE FILE · COSMOS BANK · PUNE / AUG 2018', 74, 320);
  kCtx.fillStyle = 'rgba(34, 26, 18, 0.42)';
  kCtx.fillRect(74, 336, 460, 2);
  kCtx.font = '500 18px "IBM Plex Mono", monospace';
  kCtx.fillText('CONFIDENTIAL DISTRIBUTION · DO NOT DUPLICATE', 74, 372);
  const kraftEnvelopeTex = makeCanvasTexture(kraftCanvas, maxAniso);
  disposables.push(kraftEnvelopeTex);

  // ---------------------------------------------------------------------------
  // 2. Brushed Brass Architect Ruler (2048 x 256)
  // ---------------------------------------------------------------------------
  const rulerCanvas = document.createElement('canvas');
  rulerCanvas.width = 2048;
  rulerCanvas.height = 256;
  const rCtx = rulerCanvas.getContext('2d')!;
  rCtx.fillStyle = '#9c814f';
  rCtx.fillRect(0, 0, 2048, 256);
  // Horizontal brushed grain streaks
  for (let i = 0; i < 900; i++) {
    const y = hash2(i, 41) * 256;
    const a = 0.03 + hash2(i + 7, 43) * 0.06;
    rCtx.fillStyle = i % 2 === 0 ? `rgba(235, 208, 148, ${a})` : `rgba(42, 32, 16, ${a})`;
    rCtx.fillRect(0, y, 2048, 1.4);
  }
  // Etched dark-oxide millimeter & centimeter ticks along top edge (0..30 cm)
  rCtx.fillStyle = '#1f1910';
  const marginX = 64;
  const usableW = 2048 - marginX * 2;
  const totalMm = 300;
  for (let mm = 0; mm <= totalMm; mm++) {
    const x = marginX + (mm / totalMm) * usableW;
    const isCm = mm % 10 === 0;
    const isHalf = mm % 5 === 0;
    const tickH = isCm ? 72 : isHalf ? 48 : 28;
    rCtx.fillRect(x - (isCm ? 1.5 : 0.8), 0, isCm ? 3 : 1.6, tickH);
    if (isCm) {
      rCtx.font = '600 28px "IBM Plex Mono", monospace';
      rCtx.textAlign = 'center';
      rCtx.fillText(String(mm / 10), x, 112);
    }
  }
  rCtx.textAlign = 'left';
  rCtx.fillStyle = 'rgba(32, 24, 14, 0.72)';
  rCtx.font = '600 24px "IBM Plex Mono", monospace';
  rCtx.fillText('METRIC · 300 MM', marginX + 12, 212);
  const brassRulerTex = makeCanvasTexture(rulerCanvas, maxAniso);
  disposables.push(brassRulerTex);

  // ---------------------------------------------------------------------------
  // 3. Shot 03: Recessed Honed-Slate Title Plate ("THE SWITCH THAT LIED")
  // ---------------------------------------------------------------------------
  const titleCanvas = document.createElement('canvas');
  titleCanvas.width = 2048;
  titleCanvas.height = 1024;
  const tCtx = titleCanvas.getContext('2d')!;
  // Transparent outer skirt so the title blends directly into the physical honed-slate desk slab
  tCtx.clearRect(0, 0, 2048, 1024);

  // Recessed shadow beneath etched bone typography
  tCtx.textAlign = 'center';
  tCtx.textBaseline = 'middle';
  tCtx.font = '600 132px "Barlow Condensed", "Oswald", sans-serif';
  tCtx.fillStyle = 'rgba(4, 5, 7, 0.85)';
  tCtx.fillText('THE SWITCH THAT LIED', 1026, 466);

  // Warm archival bone-white lettering (never clipped white)
  tCtx.fillStyle = '#ddd5c5';
  tCtx.fillText('THE SWITCH THAT LIED', 1024, 462);

  // Fine vermilion-brass horizontal rule
  tCtx.fillStyle = 'rgba(186, 48, 36, 0.82)';
  tCtx.fillRect(884, 548, 280, 3);

  // Restrained archival subtitle
  tCtx.font = '500 32px "IBM Plex Mono", monospace';
  tCtx.fillStyle = 'rgba(186, 178, 164, 0.78)';
  tCtx.fillText('PUNE  ·  AUGUST 11–13, 2018', 1024, 608);
  tCtx.textAlign = 'left';

  const slateTitleTex = makeCanvasTexture(titleCanvas, maxAniso);
  disposables.push(slateTitleTex);

  // ---------------------------------------------------------------------------
  // 4. Shot 02: FBI Confidential Alert (Tractor-Feed Slip + Animated Stamp)
  // ---------------------------------------------------------------------------
  const fbiW = 1600;
  const fbiH = 2048;
  const fbiBaseCanvas = document.createElement('canvas');
  fbiBaseCanvas.width = fbiW;
  fbiBaseCanvas.height = fbiH;
  const fbBase = fbiBaseCanvas.getContext('2d')!;
  paintArchivalPaperBase(fbBase, fbiW, fbiH, '#cfc6b3', 0.16, 12);

  // Tractor-feed side strips & sprocket holes
  fbBase.strokeStyle = 'rgba(72, 66, 56, 0.34)';
  fbBase.setLineDash([12, 10]);
  fbBase.lineWidth = 2;
  fbBase.beginPath();
  fbBase.moveTo(106, 0);
  fbBase.lineTo(106, fbiH);
  fbBase.moveTo(fbiW - 106, 0);
  fbBase.lineTo(fbiW - 106, fbiH);
  fbBase.stroke();
  fbBase.setLineDash([]);

  for (let y = 70; y < fbiH - 40; y += 96) {
    for (const sx of [54, fbiW - 54]) {
      fbBase.fillStyle = '#181b20';
      fbBase.beginPath();
      fbBase.arc(sx, y, 16, 0, Math.PI * 2);
      fbBase.fill();
      fbBase.strokeStyle = 'rgba(60, 50, 38, 0.45)';
      fbBase.lineWidth = 2;
      fbBase.stroke();
    }
  }

  // Subtle green-grey alternating computer-form bands
  for (let y = 260; y < fbiH - 120; y += 116) {
    fbBase.fillStyle = 'rgba(96, 114, 100, 0.08)';
    fbBase.fillRect(128, y, fbiW - 256, 58);
  }

  // Top classification bar
  fbBase.fillStyle = '#1d1c19';
  fbBase.fillRect(156, 118, fbiW - 312, 4);
  fbBase.font = '700 24px "IBM Plex Mono", monospace';
  fbBase.fillStyle = '#252320';
  fillTextFit(fbBase, 'FBI  //  CONFIDENTIAL ALERT · SHARED PRIVATELY WITH BANKS', 156, 166, fbiW - 312 - 300);
  fbBase.textAlign = 'right';
  fbBase.fillText('FRI 10 AUG 2018', fbiW - 156, 166);
  fbBase.textAlign = 'left';
  fbBase.fillRect(156, 188, fbiW - 312, 2);

  // Main headline
  fbBase.font = '700 72px "Barlow Condensed", sans-serif';
  fbBase.fillStyle = '#171614';
  fbBase.fillText('GLOBAL ATM CASH-OUT SCHEME', 156, 294);

  fbBase.font = '600 28px "IBM Plex Mono", monospace';
  fbBase.fillStyle = '#5a221d';
  fillTextFit(fbBase, '“UNLIMITED OPERATION” · LIKELY UNKNOWN CARD ISSUER BREACH', 156, 352, fbiW - 312);

  fbBase.fillStyle = 'rgba(28, 26, 22, 0.35)';
  fbBase.fillRect(156, 384, fbiW - 312, 2);

  // Body copy: FBI alert wording as publicly quoted (KrebsOnSecurity, 12 Aug 2018)
  fbBase.font = '500 30px "IBM Plex Mono", monospace';
  fbBase.fillStyle = '#22201d';
  let fbiY = 456;
  fbiY = drawWrappedParagraph(
    fbBase,
    'The FBI has obtained unspecified reporting indicating cyber criminals are planning to conduct a global Automated Teller Machine (ATM) cash-out scheme in the coming days, likely associated with an unknown card issuer breach and commonly referred to as an “unlimited operation”.',
    156,
    fbiY,
    fbiW - 312,
    48,
  );
  fbiY += 32;
  fbiY = drawWrappedParagraph(
    fbBase,
    'Historic compromises have included small-to-medium size financial institutions, likely due to less robust implementation of cyber security controls, budgets, or third-party vendor vulnerabilities. The FBI expects the ubiquity of this activity to continue or possibly increase in the near future.',
    156,
    fbiY,
    fbiW - 312,
    48,
  );
  fbiY += 32;
  fbiY = drawWrappedParagraph(
    fbBase,
    'The cyber criminals typically create fraudulent copies of legitimate cards by sending stolen card data to co-conspirators who imprint the data on reusable magnetic strip cards, such as gift cards purchased at retail stores. At a pre-determined time, the co-conspirators withdraw account funds from ATMs using these cards.',
    156,
    fbiY,
    fbiW - 312,
    48,
  );

  // Footer metadata block
  fbBase.fillStyle = 'rgba(28, 26, 22, 0.35)';
  fbBase.fillRect(156, 1520, fbiW - 312, 2);
  fbBase.font = '600 26px "IBM Plex Mono", monospace';
  fbBase.fillStyle = '#2b2824';
  fillTextFit(fbBase, 'TARGET INSTITUTION:   NOT NAMED (“UNKNOWN CARD ISSUER BREACH”)', 156, 1582, fbiW - 312);
  fillTextFit(fbBase, 'EXPECTED WINDOW:      “IN THE COMING DAYS”', 156, 1632, fbiW - 312);
  fillTextFit(fbBase, 'RECOMMENDED ACTION:   DUAL AUTHENTICATION FOR BALANCE / WITHDRAWAL INCREASES', 156, 1682, fbiW - 312);
  fbBase.font = '500 22px "IBM Plex Mono", monospace';
  fbBase.fillStyle = 'rgba(40, 36, 32, 0.65)';
  fillTextFit(fbBase, 'TEXT AS QUOTED BY KREBSONSECURITY.COM · 12 AUG 2018', 156, 1860, fbiW - 312);

  // Live canvas for animated vermilion rubber stamp
  const fbiLiveCanvas = document.createElement('canvas');
  fbiLiveCanvas.width = fbiW;
  fbiLiveCanvas.height = fbiH;
  const fbiLiveCtx = fbiLiveCanvas.getContext('2d')!;
  fbiLiveCtx.drawImage(fbiBaseCanvas, 0, 0);
  const fbiAlertTex = makeCanvasTexture(fbiLiveCanvas, maxAniso);
  disposables.push(fbiAlertTex);

  let lastFbiStampQ = -1;
  const updateFbiAlert = (stampProgress: number) => {
    const q = Math.round(Math.max(0, Math.min(1, stampProgress)) * 40);
    if (q === lastFbiStampQ) return;
    lastFbiStampQ = q;

    fbiLiveCtx.clearRect(0, 0, fbiW, fbiH);
    fbiLiveCtx.drawImage(fbiBaseCanvas, 0, 0);

    const p = q / 40;
    if (p > 0.02) {
      fbiLiveCtx.save();
      fbiLiveCtx.translate(880, 1295);
      fbiLiveCtx.rotate(-0.18);
      const scale = 1.18 - 0.18 * Math.min(1, p * 1.4);
      fbiLiveCtx.scale(scale, scale);
      fbiLiveCtx.globalAlpha = Math.min(0.88, p * 1.25);
      fbiLiveCtx.globalCompositeOperation = 'multiply';

      // Distressed double-border rubber stamp frame
      fbiLiveCtx.strokeStyle = '#b42016';
      fbiLiveCtx.lineWidth = 10;
      fbiLiveCtx.strokeRect(-430, -82, 860, 164);
      fbiLiveCtx.lineWidth = 3;
      fbiLiveCtx.strokeRect(-414, -66, 828, 132);

      fbiLiveCtx.font = '700 84px "Barlow Condensed", sans-serif';
      fbiLiveCtx.textAlign = 'center';
      fbiLiveCtx.textBaseline = 'middle';
      fbiLiveCtx.fillStyle = '#b42016';
      fillTextFit(fbiLiveCtx, 'UNKNOWN CARD ISSUER', 0, 4, 800);

      // Subtle dry-ink speckles punched out of rubber stamp so it looks authentic
      fbiLiveCtx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 240; i++) {
        const rx = -425 + hash2(i, 61) * 850;
        const ry = -78 + hash2(i + 13, 67) * 156;
        fbiLiveCtx.fillStyle = 'rgba(207, 198, 179, 0.45)';
        fbiLiveCtx.fillRect(rx, ry, 3 + (i % 5), 2 + (i % 3));
      }

      fbiLiveCtx.restore();
    }
    fbiAlertTex.needsUpdate = true;
  };

  // ---------------------------------------------------------------------------
  // 5. Shot 04: Physical Glossy Print of Unaltered Cosmos_Bank.JPG
  // ---------------------------------------------------------------------------
  const photoCanvas = document.createElement('canvas');
  photoCanvas.width = 1600;
  photoCanvas.height = 1280;
  const pCtx = photoCanvas.getContext('2d')!;

  const drawPhotoFrame = (img?: HTMLImageElement) => {
    paintArchivalPaperBase(pCtx, 1600, 1280, '#cbc2b0', 0.12, 33);

    // Subtle matte photographic border frame
    const bx = 92;
    const by = 82;
    const bw = 1416;
    const bh = 1044;

    pCtx.fillStyle = '#181a1e';
    pCtx.fillRect(bx, by, bw, bh);

    if (img && img.naturalWidth > 0) {
      // Unaltered aspect-preserving cover crop inside archival print frame
      const srcAspect = img.naturalWidth / img.naturalHeight;
      const dstAspect = bw / bh;
      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;
      if (srcAspect > dstAspect) {
        sw = img.naturalHeight * dstAspect;
        sx = (img.naturalWidth - sw) * 0.5;
      } else {
        sh = img.naturalWidth / dstAspect;
        sy = (img.naturalHeight - sh) * 0.5;
      }
      pCtx.drawImage(img, sx, sy, sw, sh, bx, by, bw, bh);
    } else {
      pCtx.fillStyle = '#252930';
      pCtx.fillRect(bx, by, bw, bh);
    }

    // Crisp hairline print border
    pCtx.strokeStyle = 'rgba(24, 22, 18, 0.55)';
    pCtx.lineWidth = 3;
    pCtx.strokeRect(bx, by, bw, bh);

    // Archival matte bottom border caption + required CC BY-SA 3.0 attribution (author named per licence)
    // Commons "File:Cosmos Bank.JPG" is described "near omkareshwar" (Pune, 2012); it is not the Ganeshkhind head office.
    pCtx.fillStyle = '#26231e';
    pCtx.font = '600 28px "Newsreader", Georgia, serif';
    fillTextFit(pCtx, 'The Cosmos Co-op. Bank Ltd. — building near Omkareshwar, Pune (2012)', bx, 1178, bw);
    pCtx.font = '500 22px "IBM Plex Mono", monospace';
    pCtx.fillStyle = '#524c42';
    pCtx.textAlign = 'right';
    fillTextFit(pCtx, 'Photo: Rushikesh.nijampurkar / Wikimedia Commons · CC BY-SA 3.0', bx + bw, 1228, bw);
    pCtx.textAlign = 'left';
  };

  drawPhotoFrame();
  const cosmosPhotoTex = makeCanvasTexture(photoCanvas, maxAniso);
  disposables.push(cosmosPhotoTex);

  const cosmosPhotoReady = new Promise<void>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      drawPhotoFrame(img);
      cosmosPhotoTex.needsUpdate = true;
      resolve();
    };
    img.onerror = () => {
      resolve();
    };
    img.src = '/assets/docs/Cosmos_Bank.JPG';
  });

  // ---------------------------------------------------------------------------
  // 6. Shot 05: ATM Cash-Out Ledger + Matte-Black Cloned Debit Card
  // ---------------------------------------------------------------------------
  const ledgerCanvas = document.createElement('canvas');
  ledgerCanvas.width = 1600;
  ledgerCanvas.height = 2048;
  const lgCtx = ledgerCanvas.getContext('2d')!;
  paintDarkArchivalStock(lgCtx, 1600, 2048, '#1a1e24', 44);

  // Subtle brass-ivory archival double border
  lgCtx.strokeStyle = 'rgba(196, 174, 134, 0.24)';
  lgCtx.lineWidth = 2;
  lgCtx.strokeRect(72, 72, 1456, 1904);

  lgCtx.fillStyle = '#b49a6c';
  lgCtx.font = '600 24px "IBM Plex Mono", monospace';
  lgCtx.fillText('FORENSIC RECONCILIATION · ATM SWITCH ATTACK', 132, 174);

  lgCtx.fillStyle = '#e0d8c7';
  lgCtx.font = '700 80px "Barlow Condensed", sans-serif';
  lgCtx.fillText('ATM CASH-OUT LEDGER', 132, 272);

  lgCtx.fillStyle = '#9a9f9e';
  lgCtx.font = '500 26px "IBM Plex Mono", monospace';
  fillTextFit(lgCtx, '11 AUG 2018  ·  12,000+ VISA  ·  2,800 RUPAY ATM TRANSACTIONS', 132, 336, 1336);

  lgCtx.fillStyle = 'rgba(218, 210, 194, 0.22)';
  lgCtx.fillRect(132, 384, 1336, 2);

  // Table column headers
  lgCtx.fillStyle = '#8b929c';
  lgCtx.font = '600 22px "IBM Plex Mono", monospace';
  lgCtx.fillText('CARD NETWORK / CHANNEL', 132, 446);
  lgCtx.textAlign = 'right';
  lgCtx.fillText('SETTLED LOSS', 1468, 446);
  lgCtx.textAlign = 'left';

  // Row 1: Visa
  lgCtx.fillStyle = 'rgba(218, 210, 194, 0.12)';
  lgCtx.fillRect(132, 474, 1336, 1.5);
  lgCtx.fillStyle = '#ded6c5';
  lgCtx.font = '600 44px "Newsreader", Georgia, serif';
  lgCtx.fillText('VISA Debit Cards', 132, 578);
  lgCtx.fillStyle = '#9299a3';
  lgCtx.font = '500 24px "IBM Plex Mono", monospace';
  fillTextFit(lgCtx, 'More than 12,000 ATM Transactions · Overseas', 132, 628, 900);
  lgCtx.textAlign = 'right';
  lgCtx.fillStyle = '#e3dac8';
  lgCtx.font = '700 68px "Barlow Condensed", sans-serif';
  lgCtx.fillText('₹ 81.99 CR', 1468, 600);
  lgCtx.textAlign = 'left';

  // Row 2: RuPay
  lgCtx.fillStyle = 'rgba(218, 210, 194, 0.12)';
  lgCtx.fillRect(132, 704, 1336, 1.5);
  lgCtx.fillStyle = '#ded6c5';
  lgCtx.font = '600 44px "Newsreader", Georgia, serif';
  lgCtx.fillText('RuPay Cards', 132, 808);
  lgCtx.fillStyle = '#9299a3';
  lgCtx.font = '500 24px "IBM Plex Mono", monospace';
  fillTextFit(lgCtx, '2,800 Transactions · Domestic ATMs', 132, 858, 900);
  lgCtx.textAlign = 'right';
  lgCtx.fillStyle = '#d4cab6';
  lgCtx.font = '700 68px "Barlow Condensed", sans-serif';
  lgCtx.fillText('₹ 2.75 CR', 1468, 830);
  lgCtx.textAlign = 'left';

  // Vermilion accent subtotal rule
  lgCtx.fillStyle = '#ba2b20';
  lgCtx.fillRect(132, 956, 1336, 4);

  // Total Row
  lgCtx.fillStyle = '#c4a672';
  lgCtx.font = '600 26px "IBM Plex Mono", monospace';
  lgCtx.fillText('COMBINED ATM CASH-OUT TOTAL', 132, 1044);
  lgCtx.fillStyle = '#959ca6';
  lgCtx.font = '500 24px "IBM Plex Mono", monospace';
  fillTextFit(lgCtx, 'TRANSACTIONS DID NOT REACH BANK’S SWITCHING SYSTEM', 132, 1094, 860);
  lgCtx.textAlign = 'right';
  lgCtx.fillStyle = '#e8dfd0';
  lgCtx.font = '700 106px "Barlow Condensed", sans-serif';
  lgCtx.fillText('₹ 84.74 CR', 1468, 1092);
  lgCtx.textAlign = 'left';

  // Proportional bar breakdown
  const barX = 132;
  const barY = 1208;
  const barW = 1336;
  const visaW = Math.round(barW * (81.99 / 84.74));
  lgCtx.fillStyle = '#8e1f18';
  lgCtx.fillRect(barX, barY, visaW, 24);
  lgCtx.fillStyle = '#a98c58';
  lgCtx.fillRect(barX + visaW + 4, barY, barW - visaW - 4, 24);

  lgCtx.font = '500 22px "IBM Plex Mono", monospace';
  lgCtx.fillStyle = '#9c978d';
  lgCtx.fillText('96.75% INTERNATIONAL (VISA)', barX, barY + 62);
  lgCtx.textAlign = 'right';
  lgCtx.fillText('3.25% DOMESTIC (RUPAY)', barX + barW, barY + 62);
  lgCtx.textAlign = 'left';

  // Quiet forensic notes at bottom
  lgCtx.fillStyle = 'rgba(218, 210, 194, 0.14)';
  lgCtx.fillRect(132, 1410, 1336, 1.5);
  lgCtx.font = '500 26px "Newsreader", Georgia, serif';
  lgCtx.fillStyle = '#a8a296';
  drawWrappedParagraph(
    lgCtx,
    'Note: Above figures exclude ₹13.92 crore transferred fraudulently through the SWIFT Payment Gateway on 13 August 2018 to M/s. ALM Trading Limited, Hang Seng Bank, Hong Kong. ATM + SWIFT = ₹98.66 crore, the net loss stated in the Chairman’s Address.',
    132,
    1480,
    1336,
    46,
  );

  lgCtx.font = '500 20px "IBM Plex Mono", monospace';
  lgCtx.fillStyle = 'rgba(155, 160, 168, 0.65)';
  fillTextFit(lgCtx, 'SOURCE: COSMOS BANK 113TH ANNUAL REPORT 2018–19 · PP. 3, 26–27', 132, 1874, 1336);

  const atmLedgerTex = makeCanvasTexture(ledgerCanvas, maxAniso);
  disposables.push(atmLedgerTex);

  // Matte-black cloned EMV debit card texture (1024 x 648)
  const cardCanvas = document.createElement('canvas');
  cardCanvas.width = 1024;
  cardCanvas.height = 648;
  const cdCtx = cardCanvas.getContext('2d')!;
  paintDarkArchivalStock(cdCtx, 1024, 648, '#16181c', 77);
  cdCtx.strokeStyle = 'rgba(205, 178, 120, 0.25)';
  cdCtx.lineWidth = 4;
  cdCtx.strokeRect(24, 24, 976, 600);
  // Embossed silver PAN digits
  cdCtx.fillStyle = 'rgba(218, 214, 204, 0.84)';
  cdCtx.font = '600 44px "IBM Plex Mono", monospace';
  // Blank reusable magstripe stock: no issuer branding, only a masked account number
  cdCtx.fillText('XXXX   XXXX   XXXX   XXXX', 74, 412);
  const debitCardTex = makeCanvasTexture(cardCanvas, maxAniso);
  disposables.push(debitCardTex);

  // ---------------------------------------------------------------------------
  // 7. Shot 06: Cosmos Bank AR 2018–19 Chairman's Address Macro (2048 x 2650)
  // ---------------------------------------------------------------------------
  const arW = 2048;
  const arH = 2650;
  const arBaseCanvas = document.createElement('canvas');
  arBaseCanvas.width = arW;
  arBaseCanvas.height = arH;
  const arBase = arBaseCanvas.getContext('2d')!;
  paintArchivalPaperBase(arBase, arW, arH, '#c6bca8', 0.22, 55);

  // Running header as printed on every page of the real 113th Annual Report 2018-2019
  arBase.fillStyle = '#38342e';
  arBase.font = '600 26px "IBM Plex Mono", monospace';
  arBase.fillText('THE COSMOS CO-OPERATIVE BANK LTD.', 176, 170);
  arBase.textAlign = 'right';
  arBase.fillText('113TH ANNUAL REPORT  2018–2019', arW - 176, 170);
  arBase.textAlign = 'left';
  arBase.fillStyle = 'rgba(42, 38, 32, 0.42)';
  arBase.fillRect(176, 196, arW - 352, 2.5);

  // Section heading
  arBase.fillStyle = '#1b1916';
  arBase.font = '600 66px "Newsreader", Georgia, serif';
  arBase.fillText("Chairman's Address", 176, 336);
  arBase.fillStyle = '#6c241d';
  arBase.fillRect(176, 368, 220, 4);

  // Body text: verbatim from the Chairman's Address (Milind Kale), Cosmos Bank Annual Report 2018-19, p. 3
  const arRegularFont = '400 41px "Newsreader", Georgia, serif';
  const arEmphasisFont = '600 41px "Newsreader", Georgia, serif';
  arBase.font = arRegularFont;
  arBase.fillStyle = '#24211d';
  const arColW = arW - 352;
  const arLH = 66;
  let arY = 472;

  arBase.fillText('Dear Shareholders,', 176, arY);
  arY += arLH + 12;
  arY = drawWrappedParagraph(
    arBase,
    'Banking Sector is undergoing digitalization on a large scale. Due to this transition, like all the sectors, the threat of cyber security breach has increased considerably. Your Bank too suffered the cyber-attack hit.',
    176,
    arY,
    arColW,
    arLH,
  );
  arY += 46;

  // Focal paragraph: the highlighted sentence is printed exactly as in the report
  const arHighlightPhrase = 'SWIFT Payment was traced in just 15 minutes.';
  const arFocal = drawRichParagraph(
    arBase,
    [
      {
        text: 'In its history of 113 years, the Bank faced the most acrimonious incident of cyber-attack in which we had to incur net loss of ₹98.66 crore. On 11th August 2018 and 13th August 2018, Switch of ATM Payment Gateway System and SWIFT Payment Gateway were consecutively hacked and compromised by the hackers. The amount of ₹13.92 crore transferred through ',
      },
      { text: arHighlightPhrase, emphasis: true },
      {
        text: ' Immediate action was taken and we requested Hang Seng Bank in Hong Kong to hold the amount. With the assistance of Hong Kong Police and the judicial support we will recover ₹8 crore shortly.',
      },
    ],
    176,
    arY,
    arColW,
    arLH,
    arRegularFont,
    '#24211d',
    arEmphasisFont,
    '#141210',
  );
  const arPhraseX = arFocal.placements[0].x;
  const arTargetLineY = arFocal.placements[0].y;
  const arPhraseW = arFocal.placements[0].w;
  arY = arFocal.endY + 46;

  arY = drawWrappedParagraph(
    arBase,
    "Due to this cyber-attack, the Bank not only lost money, but the day to day operating system and all payment systems were affected causing direct impact on Bank's transactions until the entire security system was analyzed and restored.",
    176,
    arY,
    arColW,
    arLH,
  );
  arY += 46;
  arY = drawWrappedParagraph(
    arBase,
    'This cyber-attack that took place in spite of all security systems being in place, shocked not only your Bank, but the entire Banking Sector. Before reinstating the necessary security systems a detailed audit and inspection was carried out. Considering the need of the time, and taking advice from the consultants, we have introduced more efficient and robust security systems in the Bank and your Bank has made additional capital investments in hardening the new systems.',
    176,
    arY,
    arColW,
    arLH,
  );
  arY += 46;
  drawWrappedParagraph(
    arBase,
    'The cyber-attack and restoration of payment systems back to normalcy caused an impact on the customers and their transactions. Bank faced premature withdrawal of term deposit of approx. ₹500 crore and saving deposits amounting to ₹415 crore and lost ₹3.70 crore from card commission due to this cyber-incident.',
    176,
    arY,
    arColW,
    arLH,
  );

  // Page footer
  arBase.fillStyle = 'rgba(42, 38, 32, 0.32)';
  arBase.fillRect(176, arH - 160, arW - 352, 2);
  arBase.font = '500 24px "IBM Plex Mono", monospace';
  arBase.fillStyle = '#4c463d';
  arBase.fillText("CHAIRMAN'S ADDRESS · MILIND KALE, CHAIRMAN", 176, arH - 108);
  arBase.textAlign = 'right';
  arBase.fillText('3', arW - 176, arH - 108);
  arBase.textAlign = 'left';

  const arLiveCanvas = document.createElement('canvas');
  arLiveCanvas.width = arW;
  arLiveCanvas.height = arH;
  const arLiveCtx = arLiveCanvas.getContext('2d')!;
  arLiveCtx.drawImage(arBaseCanvas, 0, 0);
  const arMacroTex = makeCanvasTexture(arLiveCanvas, maxAniso);
  disposables.push(arMacroTex);

  let lastArQ = -1;
  const updateArMacro = (highlightProgress: number) => {
    const q = Math.round(Math.max(0, Math.min(1, highlightProgress)) * 60);
    if (q === lastArQ) return;
    lastArQ = q;

    arLiveCtx.clearRect(0, 0, arW, arH);
    arLiveCtx.drawImage(arBaseCanvas, 0, 0);

    const p = q / 60;
    drawMultiplyVermilionHighlight(arLiveCtx, arPhraseX - 8, arTargetLineY - 38, arPhraseW + 18, 52, p, 88);
    arMacroTex.needsUpdate = true;
  };

  // ---------------------------------------------------------------------------
  // 8. Shot 07: Mules Dossier Index Card + Bombay HC Order Sheet
  // ---------------------------------------------------------------------------
  const mulesCanvas = document.createElement('canvas');
  mulesCanvas.width = 1400;
  mulesCanvas.height = 920;
  const mCtx = mulesCanvas.getContext('2d')!;
  paintDarkArchivalStock(mCtx, 1400, 920, '#191d23', 64);

  mCtx.strokeStyle = 'rgba(206, 194, 172, 0.22)';
  mCtx.lineWidth = 3;
  mCtx.strokeRect(42, 42, 1316, 836);

  mCtx.fillStyle = '#ba2c20';
  mCtx.fillRect(92, 108, 92, 5);
  mCtx.fillStyle = '#a89b84';
  mCtx.font = '600 24px "IBM Plex Mono", monospace';
  mCtx.fillText('AMONG THOSE ARRESTED IN INDIA', 92, 158);

  mCtx.fillStyle = '#e2dac9';
  mCtx.font = '700 84px "Barlow Condensed", sans-serif';
  mCtx.fillText('A WAITER.', 92, 306);
  mCtx.fillText('A DRIVER.', 92, 408);
  mCtx.fillText('A SHOEMAKER.', 92, 510);
  mCtx.fillText('A PHARMACY GRADUATE.', 92, 612);

  mCtx.fillStyle = 'rgba(218, 210, 194, 0.2)';
  mCtx.fillRect(92, 686, 1216, 2);

  mCtx.fillStyle = '#9a9fa8';
  mCtx.font = '500 25px "IBM Plex Mono", monospace';
  fillTextFit(mCtx, '18 ARRESTED · MOST WITHDREW CASH WITH CLONED COSMOS CARDS', 92, 756, 1216);
  fillTextFit(mCtx, 'SOME WERE TOLD THEY WERE EXTRAS IN A BOLLYWOOD FILM', 92, 800, 1216);

  const mulesCardTex = makeCanvasTexture(mulesCanvas, maxAniso);
  disposables.push(mulesCardTex);

  // Bombay HC Bail Order Sheet (1600 x 2048)
  const hcCanvas = document.createElement('canvas');
  hcCanvas.width = 1600;
  hcCanvas.height = 2048;
  const hcCtx = hcCanvas.getContext('2d')!;
  paintArchivalPaperBase(hcCtx, 1600, 2048, '#cfc6b3', 0.16, 73);

  // Legal red margin rule on left
  hcCtx.strokeStyle = 'rgba(164, 46, 38, 0.34)';
  hcCtx.lineWidth = 2.5;
  hcCtx.beginPath();
  hcCtx.moveTo(156, 0);
  hcCtx.lineTo(156, 2048);
  hcCtx.moveTo(166, 0);
  hcCtx.lineTo(166, 2048);
  hcCtx.stroke();

  hcCtx.textAlign = 'center';
  hcCtx.fillStyle = '#1b1916';
  hcCtx.font = '700 42px "Newsreader", Georgia, serif';
  hcCtx.fillText('IN THE HIGH COURT OF JUDICATURE AT BOMBAY', 860, 198);
  hcCtx.font = '600 28px "IBM Plex Mono", monospace';
  hcCtx.fillStyle = '#3c3730';
  hcCtx.fillText('CRIMINAL APPELLATE JURISDICTION', 860, 254);

  hcCtx.fillStyle = 'rgba(28, 25, 21, 0.38)';
  hcCtx.fillRect(224, 294, 1260, 3);

  // Case caption in the standard Bombay HC format. No verified order number or date exists in public sources,
  // so the number, year and parties are left blank rather than invented.
  hcCtx.textAlign = 'left';
  hcCtx.fillStyle = '#9c2018';
  hcCtx.font = '700 54px "Barlow Condensed", sans-serif';
  const hcBanner = 'BAIL APPLICATION NO.  ______  OF  ______';
  fillTextFit(hcCtx, hcBanner, 224, 404, 1240);
  hcCtx.fillStyle = '#9c2018';
  hcCtx.fillRect(224, 426, Math.min(1240, hcCtx.measureText(hcBanner).width), 4);

  hcCtx.fillStyle = '#24211d';
  hcCtx.font = '400 35px "Newsreader", Georgia, serif';
  hcCtx.fillText('________________________', 224, 500);
  hcCtx.textAlign = 'right';
  hcCtx.fillText('… Applicant', 1464, 500);
  hcCtx.textAlign = 'center';
  hcCtx.fillText('Versus', 844, 556);
  hcCtx.textAlign = 'left';
  hcCtx.fillText('The State of Maharashtra', 224, 612);
  hcCtx.textAlign = 'right';
  hcCtx.fillText('… Respondent', 1464, 612);
  hcCtx.textAlign = 'left';
  hcCtx.fillStyle = 'rgba(28, 25, 21, 0.38)';
  hcCtx.fillRect(224, 650, 1240, 2);

  hcCtx.fillStyle = '#24211d';
  let hcY = 730;
  hcY = drawWrappedParagraph(
    hcCtx,
    '1. Heard learned Counsel for the Applicant and learned APP for the State.',
    224,
    hcY,
    1240,
    56,
  );
  hcY += 38;
  hcY = drawWrappedParagraph(
    hcCtx,
    '2. The Applicant is an accused in the crime registered with Chaturshringi Police Station, Pune, under Sections 120-B, 420, 467, 468, 469 and 471 read with 34 of the Indian Penal Code and the Information Technology Act, relating to the malware attack on The Cosmos Co-operative Bank Ltd. in August 2018.',
    224,
    hcY,
    1240,
    56,
  );
  hcY += 38;
  hcY = drawWrappedParagraph(
    hcCtx,
    '3. According to the prosecution, cloned debit cards of the Bank were used for ATM withdrawals in India and abroad on 11 August 2018, and ₹13.92 crore was transferred through SWIFT to a Hong Kong-based entity on 13 August 2018.',
    224,
    hcY,
    1240,
    56,
  );

  // Stamp seal mark bottom right
  hcCtx.strokeStyle = 'rgba(42, 46, 56, 0.42)';
  hcCtx.lineWidth = 3;
  hcCtx.beginPath();
  hcCtx.arc(1240, 1740, 96, 0, Math.PI * 2);
  hcCtx.stroke();
  hcCtx.font = '600 20px "IBM Plex Mono", monospace';
  hcCtx.textAlign = 'center';
  hcCtx.fillStyle = 'rgba(42, 46, 56, 0.54)';
  hcCtx.fillText('CERTIFIED COPY', 1240, 1748);
  hcCtx.textAlign = 'left';

  const bombayHcTex = makeCanvasTexture(hcCanvas, maxAniso);
  disposables.push(bombayHcTex);

  // ---------------------------------------------------------------------------
  // 9. Shot 08: UN Security Council S/2019/171 Page 51 Macro (2048 x 2650)
  // ---------------------------------------------------------------------------
  const unW = 2048;
  const unH = 2650;
  const unBaseCanvas = document.createElement('canvas');
  unBaseCanvas.width = unW;
  unBaseCanvas.height = unH;
  const unBase = unBaseCanvas.getContext('2d')!;
  paintArchivalPaperBase(unBase, unW, unH, '#c5bba7', 0.22, 89);

  // Running header of S/2019/171 (final report of the Panel of Experts, 5 March 2019), page 51
  unBase.fillStyle = '#1c1a17';
  unBase.font = '700 32px "Newsreader", Georgia, serif';
  unBase.fillText('S/2019/171', 176, 172);
  unBase.fillStyle = 'rgba(28, 26, 22, 0.45)';
  unBase.fillRect(176, 198, unW - 352, 2.5);

  unBase.font = '600 24px "IBM Plex Mono", monospace';
  unBase.fillStyle = '#4a453c';
  fillTextFit(unBase, 'UNITED NATIONS SECURITY COUNCIL · PANEL OF EXPERTS FINAL REPORT (5 MARCH 2019)', 176, 250, unW - 352);

  // Body text: verbatim from S/2019/171 page 51 (paragraph 113 continues from page 50)
  const unRegularFont = '400 39px "Newsreader", Georgia, serif';
  const unEmphasisFont = '600 39px "Newsreader", Georgia, serif';
  unBase.font = unRegularFont;
  unBase.fillStyle = '#24211d';
  const unColW = unW - 352;
  const unLH = 62;
  let unY = 468;

  const unL1Phrase = 'about $13.5 million was withdrawn from Cosmos Bank';
  const unL2PhraseA = 'bypassed three main layers of defence';
  const unL4PhraseB = 'INTERPOL';
  const un113 = drawRichParagraph(
    unBase,
    [
      {
        text: 'illegally force the transfer of over $20 million. In May 2018, a Democratic People’s Republic of Korea cyberattack by an advanced persistent threat group resulted in $10 million being transferred from Banco de Chile mainly to accounts in Hong Kong via unauthorized transactions using SWIFT. Using IP addresses and other details published by the United States Department of Justice, open-source technical analysis has linked the perpetrators with Lab 110,¹¹³ which according to the United States is part of the Reconnaissance General Bureau.¹¹⁴ Then, in August 2018, ',
      },
      { text: unL1Phrase, emphasis: true },
      {
        text: ' in India in more than 14,000 simultaneous automatic teller machine (ATM) withdrawals in 28 countries as well as in additional transfers to an account belonging to a Hong Kong-based company using SWIFT. On 2 October 2018, the United States responded to these ATM withdrawal attacks by issuing a “FASTCash Campaign” alert for the Democratic People’s Republic of Korea.¹¹⁵ These more recent attacks show how the Democratic People’s Republic of Korea has become an increasingly sophisticated actor in cyberattacks for financial gain, with tools and tactics steadily improving. The Cosmos attack was a more advanced, well-planned and highly coordinated operation that ',
      },
      { text: unL2PhraseA, emphasis: true },
      { text: ' contained in International Criminal Police Organization (' },
      { text: unL4PhraseB, emphasis: true },
      {
        text: ') banking/ATM attack mitigation guidance.¹¹⁶ Not only were the actors able to compromise the SWIFT network in the Cosmos case to transfer the funds to other accounts, but they simultaneously compromised internal bank processes to bypass transaction verification procedures and order worldwide transfers to almost 30 countries where funds were physically withdrawn by individuals in more than 10,000 separate transactions over a weekend.',
      },
    ],
    176,
    unY,
    unColW,
    unLH,
    unRegularFont,
    '#24211d',
    unEmphasisFont,
    '#141210',
  );
  const unH1X = un113.placements[0].x;
  const unL1Y = un113.placements[0].y;
  const unH1W = un113.placements[0].w;
  const unH2aX = un113.placements[1].x;
  const unL2Y = un113.placements[1].y;
  const unH2aW = un113.placements[1].w;
  const unH2bX = un113.placements[2].x;
  const unL4Y = un113.placements[2].y;
  const unH2bW = un113.placements[2].w;
  unY = un113.endY + 42;

  unY = drawWrappedParagraph(
    unBase,
    '114.  The Panel notes that in addition to attacks on fiat currency, cyberattacks involving cryptocurrencies provide the Democratic People’s Republic of Korea with more ways to evade sanctions given that they are harder to trace, can be laundered many times and are independent from government regulation. In the 2017 WannaCry attack by the Reconnaissance General Bureau, the ransom demand was made in cryptocurrency.',
    176,
    unY,
    unColW,
    unLH,
  );
  unY += 42;
  // Only set paragraph 115 if it fits above the footer rule
  if (unY + unLH * 4 < unH - 190) drawWrappedParagraph(
    unBase,
    '115.  In its most recent final report, the Panel included information showing that the Reconnaissance General Bureau agents (and family members) responsible for illegal financial activities in Europe, including large bank transfers to accounts in the European Union and Asia, were both highly trained and skilled in the field of information technology.',
    176,
    unY,
    unColW,
    unLH,
  );

  // UN document footer: page number and job number as printed on page 51
  unBase.fillStyle = 'rgba(28, 26, 22, 0.30)';
  unBase.fillRect(176, unH - 160, unW - 352, 2);
  unBase.font = '500 22px "IBM Plex Mono", monospace';
  unBase.fillStyle = '#4a443b';
  unBase.fillText('51/379', 176, unH - 108);
  unBase.textAlign = 'right';
  unBase.fillText('19-01704', unW - 176, unH - 108);
  unBase.textAlign = 'left';

  const unLiveCanvas = document.createElement('canvas');
  unLiveCanvas.width = unW;
  unLiveCanvas.height = unH;
  const unLiveCtx = unLiveCanvas.getContext('2d')!;
  unLiveCtx.drawImage(unBaseCanvas, 0, 0);
  const unP51MacroTex = makeCanvasTexture(unLiveCanvas, maxAniso);
  disposables.push(unP51MacroTex);

  let lastUnKey = '';
  const updateUnP51Macro = (h1: number, h2: number) => {
    const q1 = Math.round(Math.max(0, Math.min(1, h1)) * 50);
    const q2 = Math.round(Math.max(0, Math.min(1, h2)) * 50);
    const key = `${q1}_${q2}`;
    if (key === lastUnKey) return;
    lastUnKey = key;

    unLiveCtx.clearRect(0, 0, unW, unH);
    unLiveCtx.drawImage(unBaseCanvas, 0, 0);

    const p1 = q1 / 50;
    const p2 = q2 / 50;
    drawMultiplyVermilionHighlight(unLiveCtx, unH1X - 8, unL1Y - 36, unH1W + 16, 48, p1, 131);

    // Second sweep animates smoothly across "bypassed three main layers of defence" then "INTERPOL"
    const p2a = Math.min(1, p2 * 1.45);
    const p2b = Math.max(0, Math.min(1, (p2 - 0.58) / 0.42));
    drawMultiplyVermilionHighlight(unLiveCtx, unH2aX - 8, unL2Y - 36, unH2aW + 16, 48, p2a, 149);
    drawMultiplyVermilionHighlight(unLiveCtx, unH2bX - 8, unL4Y - 36, unH2bW + 16, 48, p2b, 157);
    unP51MacroTex.needsUpdate = true;
  };

  // ---------------------------------------------------------------------------
  // 10. Shot 09: Four Records Attribution Split Ledger (2048 x 1400)
  // ---------------------------------------------------------------------------
  const frCanvas = document.createElement('canvas');
  frCanvas.width = 2048;
  frCanvas.height = 1400;
  const frCtx = frCanvas.getContext('2d')!;
  paintDarkArchivalStock(frCtx, 2048, 1400, '#191d23', 91);

  frCtx.strokeStyle = 'rgba(196, 174, 134, 0.24)';
  frCtx.lineWidth = 2.5;
  frCtx.strokeRect(56, 56, 1936, 1288);

  frCtx.fillStyle = '#c4a66a';
  frCtx.font = '600 24px "IBM Plex Mono", monospace';
  frCtx.fillText('PRIMARY SOURCE RECORD  ·  ATTRIBUTION SPLIT', 120, 148);

  frCtx.fillStyle = '#e0d8c7';
  frCtx.font = '700 72px "Barlow Condensed", sans-serif';
  frCtx.fillText('FOUR RECORDS, ONE TRAIL', 120, 232);

  frCtx.fillStyle = 'rgba(218, 210, 194, 0.22)';
  frCtx.fillRect(120, 272, 1808, 2);

  const rows: ReadonlyArray<{ org: string; tag: string; finding: string; accent: string }> = [
    {
      org: 'UN PANEL OF EXPERTS',
      tag: 'S/2019/171 · 5 MAR 2019',
      finding: 'Para. 113 lists the Cosmos Bank attack among DPRK cyberattacks: about $13.5 million via 14,000+ ATM withdrawals in 28 countries and SWIFT transfers to Hong Kong.',
      accent: '#ba2b20',
    },
    {
      org: 'U.S. DHS, TREASURY & FBI',
      tag: 'TA18-275A · 2 OCT 2018',
      finding: 'HIDDEN COBRA – FASTCash Campaign: attributed an ATM cash-out scheme run through compromised bank payment switch servers to the North Korean government.',
      accent: '#ba2b20',
    },
    {
      org: 'PUNE POLICE CYBER CELL',
      tag: 'CHARGE SHEET · DEC 2018',
      finding: 'SIT arrested 18 people and filed a 1,700-page charge sheet against nine accused, followed by two supplementary charge sheets.',
      accent: '#b89b62',
    },
    {
      org: 'PUNE MAGISTRATE COURT',
      tag: 'JMFC PUNE · 15 APR 2023',
      finding: 'Convicted 11 accused, mostly ATM cash-out mules. Four others are still wanted; police suspect three are in Dubai.',
      accent: '#b89b62',
    },
  ];

  let rowY = 338;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (i > 0) {
      frCtx.fillStyle = 'rgba(218, 210, 194, 0.12)';
      frCtx.fillRect(120, rowY - 38, 1808, 1.5);
    }

    // Quiet vertical accent bar
    frCtx.fillStyle = row.accent;
    frCtx.fillRect(120, rowY + 4, 6, 128);

    frCtx.fillStyle = '#e3dac8';
    frCtx.font = '700 40px "Barlow Condensed", sans-serif';
    frCtx.fillText(row.org, 154, rowY + 50);

    frCtx.fillStyle = '#9b9485';
    frCtx.font = '500 22px "IBM Plex Mono", monospace';
    frCtx.fillText(row.tag, 154, rowY + 96);

    frCtx.fillStyle = '#cfc7b8';
    frCtx.font = '400 31px "Newsreader", Georgia, serif';
    drawWrappedParagraph(frCtx, row.finding, 765, rowY + 44, 1145, 48);

    rowY += 238;
  }

  const fourRecordsTex = makeCanvasTexture(frCanvas, maxAniso);
  disposables.push(fourRecordsTex);

  // ---------------------------------------------------------------------------
  // 11. Shot 10: Two Fanned Bone-Paper Verdict Slips (1400 x 640 each)
  // ---------------------------------------------------------------------------
  const buildVerdictSlip = (dateLabel: string, headline: string, detail: string, accentHex: string, seed: number) => {
    const c = document.createElement('canvas');
    c.width = 1400;
    c.height = 640;
    const ctx = c.getContext('2d')!;
    paintArchivalPaperBase(ctx, 1400, 640, '#cec5b2', 0.16, seed);

    ctx.strokeStyle = 'rgba(38, 34, 28, 0.28)';
    ctx.lineWidth = 3;
    ctx.strokeRect(32, 32, 1336, 576);

    ctx.fillStyle = accentHex;
    ctx.fillRect(80, 96, 10, 448);

    ctx.fillStyle = '#5a5348';
    ctx.font = '600 28px "IBM Plex Mono", monospace';
    ctx.fillText(dateLabel, 126, 154);

    ctx.fillStyle = '#181613';
    ctx.font = '700 102px "Barlow Condensed", sans-serif';
    ctx.fillText(headline, 126, 286);

    ctx.fillStyle = 'rgba(36, 32, 26, 0.25)';
    ctx.fillRect(126, 336, 1170, 2);

    ctx.fillStyle = '#2c2823';
    ctx.font = '400 36px "Newsreader", Georgia, serif';
    drawWrappedParagraph(ctx, detail, 126, 412, 1170, 52);

    const tex = makeCanvasTexture(c, maxAniso);
    disposables.push(tex);
    return tex;
  };

  const verdictSlip1Tex = buildVerdictSlip(
    'FEB 2020  ·  ASSET RECOVERY',
    '₹ 5.72 CR RECOVERED',
    'First instalment returned to Cosmos Bank under a Hong Kong court order, out of at least ₹10 crore frozen at Hang Seng Bank.',
    '#8f7240',
    111,
  );
  const verdictSlip2Tex = buildVerdictSlip(
    '15 APR 2023  ·  MAGISTRATE COURT, PUNE',
    '11 CONVICTED',
    'Seven sentenced to 4 years 7 months, two to 4 years and two to 3 years. Four other accused are still wanted.',
    '#a32219',
    117,
  );

  return {
    paperFiberBumpTex,
    kraftEnvelopeTex,
    brassRulerTex,
    slateTitleTex,
    fbiAlertTex,
    cosmosPhotoTex,
    atmLedgerTex,
    debitCardTex,
    arMacroTex,
    mulesCardTex,
    bombayHcTex,
    unP51MacroTex,
    fourRecordsTex,
    verdictSlip1Tex,
    verdictSlip2Tex,
    cosmosPhotoReady,
    updateFbiAlert,
    updateArMacro,
    updateUnP51Macro,
    dispose: () => {
      for (const t of disposables) t.dispose();
    },
  };
}
