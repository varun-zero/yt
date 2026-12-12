import * as THREE from 'three';
import type { Sc02FrameState } from './timeline';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PbrMapSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap?: THREE.CanvasTexture;
}

export interface Sc02Textures {
  slateWall: PbrMapSet;
  slateFloor: PbrMapSet;
  brushedMetal: { roughnessMap: THREE.CanvasTexture; normalMap: THREE.CanvasTexture };
  cardSlotWear: { roughnessMap: THREE.CanvasTexture; normalMap: THREE.CanvasTexture };
  screenGlassRoughness: THREE.CanvasTexture;
  clonedCard: PbrMapSet;
  brassMarkerE01: THREE.CanvasTexture;
  receiptTex: THREE.CanvasTexture;
  currencyTopTex: THREE.CanvasTexture;
  atmTopperTex: THREE.CanvasTexture;
  atmTopperEmissive: THREE.CanvasTexture;
  indianNoticePlaqueTex: THREE.CanvasTexture;
  doorNoticeTex: THREE.CanvasTexture;
  acLedDisplayTex: THREE.CanvasTexture;
  fireExtLabelTex: THREE.CanvasTexture;
  doormatBumpTex: THREE.CanvasTexture;
  dustbinPerforatedTex: THREE.CanvasTexture;
  networkDecalsTex: THREE.CanvasTexture;
  frostedDoorTex: THREE.CanvasTexture;
  frostedDoorRoughness: THREE.CanvasTexture;
  keypadLabels: Record<string, THREE.CanvasTexture>;
  keypadWearRoughness: THREE.CanvasTexture;
  atmScreenCanvas: HTMLCanvasElement;
  atmScreenCtx: CanvasRenderingContext2D;
  atmScreenTex: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  updateAtmScreen: (state: Sc02FrameState) => void;
  disposeAll: () => void;
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  aniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = aniso;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a grayscale height canvas into a crisp linear tangent-space normal map.
 */
function heightCanvasToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.0): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d')!;
  const dst = oCtx.createImageData(w, h);

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, nz);
      const i = (y * w + x) * 4;
      dst.data[i] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst.data[i + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      dst.data[i + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      dst.data[i + 3] = 255;
    }
  }

  oCtx.putImageData(dst, 0, 0);
  return out;
}

/**
 * Muted matte Indian commercial plaster / ACP booth wall panels (#181C22-#242933)
 */
function createCabinWallPbr(aniso: number, isSoftwareGl: boolean): PbrMapSet {
  const size = isSoftwareGl ? 1024 : 2048;
  const rand = mulberry32(901);
  const colC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  colC.width = rghC.width = bmpC.width = size;
  colC.height = rghC.height = bmpC.height = size;

  const cCtx = colC.getContext('2d')!;
  const rCtx = rghC.getContext('2d')!;
  const bCtx = bmpC.getContext('2d')!;

  cCtx.fillStyle = '#1b2028';
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c2c2c2'; // ~0.76 matte commercial finish
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Broad architectural plaster/stone tonal mottling (never noisy sandpaper)
  for (let i = 0; i < 140; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = size * (0.06 + rand() * 0.18);
    const bright = rand() > 0.45;

    const cg = cCtx.createRadialGradient(x, y, 4, x, y, r);
    cg.addColorStop(0, bright ? 'rgba(38, 45, 56, 0.22)' : 'rgba(15, 18, 24, 0.24)');
    cg.addColorStop(1, 'rgba(27, 32, 40, 0)');
    cCtx.fillStyle = cg;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    const rg = rCtx.createRadialGradient(x, y, 4, x, y, r);
    rg.addColorStop(0, bright ? 'rgba(215, 215, 215, 0.22)' : 'rgba(165, 165, 165, 0.22)');
    rg.addColorStop(1, 'rgba(194, 194, 194, 0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(x, y, r, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Subtle vertical architectural ACP seam grooves
  for (let s = 1; s < 4; s++) {
    const sx = Math.round((s / 4) * size);
    cCtx.fillStyle = 'rgba(8, 10, 14, 0.55)';
    cCtx.fillRect(sx - 1, 0, 3, size);
    bCtx.fillStyle = '#4a4a4a';
    bCtx.fillRect(sx - 1, 0, 3, size);
  }

  return {
    map: finalizeTex(colC, true, aniso),
    roughnessMap: finalizeTex(rghC, false, aniso),
    bumpMap: finalizeTex(bmpC, false, aniso),
  };
}

/**
 * 0.60m x 0.60m Vitrified Indian ATM Floor Tiles (2048x2048 GPU / 1024x1024 software GL):
 * - Recessed 2mm dark grout joints
 * - Subtle stone mottling (#181C22-#242933)
 * - Realistic scuffed foot-traffic roughness variation (0.22-0.48):
 *   duller/scuffed directly in front of the ATM, glossier near cabin edges so warm ATM light & exterior street
 *   headlight create soft, broken specular reflections.
 */
function createVitrifiedFloorPbr(aniso: number, isSoftwareGl: boolean): PbrMapSet {
  const size = isSoftwareGl ? 1024 : 2048;
  const rand = mulberry32(917);
  const colC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  colC.width = rghC.width = bmpC.width = size;
  colC.height = rghC.height = bmpC.height = size;

  const cCtx = colC.getContext('2d')!;
  const rCtx = rghC.getContext('2d')!;
  const bCtx = bmpC.getContext('2d')!;

  // 4x4 grid across 2.50m x 2.25m cabin -> exact ~0.60m x 0.58m vitrified tiles with full-room wear map!
  const tilesX = 4;
  const tilesY = 4;
  const tileW = size / tilesX;
  const tileH = size / tilesY;
  const groutPx = Math.max(3, Math.round(size * 0.0028));

  // Recessed dark matte grout base
  cCtx.fillStyle = '#090b0f';
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dedede'; // matte grout ~0.87
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#303030';
  bCtx.fillRect(0, 0, size, size);

  for (let gx = 0; gx < tilesX; gx++) {
    for (let gy = 0; gy < tilesY; gy++) {
      const tx = gx * tileW + groutPx;
      const ty = gy * tileH + groutPx;
      const tw = tileW - groutPx * 2;
      const th = tileH - groutPx * 2;

      const tone = 29 + Math.round((rand() - 0.5) * 7);
      cCtx.fillStyle = `rgb(${tone}, ${tone + 4}, ${tone + 10})`;
      cCtx.fillRect(tx, ty, tw, th);

      // Base glossier vitrified porcelain roughness (~0.24..0.30) before standing-zone scuff overlay
      const roughBase = Math.round(64 + (rand() - 0.5) * 14);
      rCtx.fillStyle = `rgb(${roughBase}, ${roughBase}, ${roughBase})`;
      rCtx.fillRect(tx, ty, tw, th);

      // Subtle beveled tile edge highlight in bump map
      bCtx.fillStyle = '#888888';
      bCtx.fillRect(tx, ty, tw, th);
      bCtx.strokeStyle = '#6c6c6c';
      bCtx.lineWidth = Math.max(2, groutPx);
      bCtx.strokeRect(tx + 1, ty + 1, tw - 2, th - 2);

      // Subtle ceramic stone mottling inside each tile
      for (let k = 0; k < 14; k++) {
        const cx = tx + rand() * tw;
        const cy = ty + rand() * th;
        const rad = tw * (0.18 + rand() * 0.42);
        const darker = rand() > 0.5;
        const cg = cCtx.createRadialGradient(cx, cy, 2, cx, cy, rad);
        cg.addColorStop(0, darker ? 'rgba(13, 16, 22, 0.24)' : 'rgba(46, 54, 68, 0.16)');
        cg.addColorStop(1, 'rgba(28, 32, 40, 0)');
        cCtx.save();
        cCtx.beginPath();
        cCtx.rect(tx, ty, tw, th);
        cCtx.clip();
        cCtx.fillStyle = cg;
        cCtx.beginPath();
        cCtx.arc(cx, cy, rad, 0, Math.PI * 2);
        cCtx.fill();
        cCtx.restore();

        const rg = rCtx.createRadialGradient(cx, cy, 2, cx, cy, rad);
        rg.addColorStop(0, darker ? 'rgba(54, 54, 54, 0.30)' : 'rgba(104, 104, 104, 0.24)');
        rg.addColorStop(1, 'rgba(66, 66, 66, 0)');
        rCtx.save();
        rCtx.beginPath();
        rCtx.rect(tx, ty, tw, th);
        rCtx.clip();
        rCtx.fillStyle = rg;
        rCtx.beginPath();
        rCtx.arc(cx, cy, rad, 0, Math.PI * 2);
        rCtx.fill();
        rCtx.restore();
      }
    }
  }

  // Foot-traffic wear zone directly in front of the ATM (u ≈ 0.36..0.62, v ≈ 0.40..0.68)
  // Dulls roughness locally up to ~0.46 while cabin perimeter tiles stay glossier (~0.23)
  const scuffX = size * 0.42;
  const scuffY = size * 0.52;
  const scuffGrad = rCtx.createRadialGradient(scuffX, scuffY, size * 0.04, scuffX, scuffY, size * 0.28);
  scuffGrad.addColorStop(0, 'rgba(128, 128, 128, 0.72)');
  scuffGrad.addColorStop(0.55, 'rgba(116, 116, 116, 0.36)');
  scuffGrad.addColorStop(1, 'rgba(100, 100, 100, 0)');
  rCtx.fillStyle = scuffGrad;
  rCtx.beginPath();
  rCtx.arc(scuffX, scuffY, size * 0.28, 0, Math.PI * 2);
  rCtx.fill();

  // Subtle fine shoe-sole micro-scuffs in the ATM standing zone
  for (let i = 0; i < 65; i++) {
    const a = rand() * Math.PI * 2;
    const dist = rand() * size * 0.22;
    const x0 = scuffX + Math.cos(a) * dist;
    const y0 = scuffY + Math.sin(a) * dist;
    const len = size * (0.015 + rand() * 0.045);
    const ang = (rand() - 0.5) * Math.PI;
    rCtx.strokeStyle = `rgba(138, 138, 138, ${0.12 + rand() * 0.16})`;
    rCtx.lineWidth = Math.max(1.5, size * 0.002);
    rCtx.beginPath();
    rCtx.moveTo(x0, y0);
    rCtx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
    rCtx.stroke();
  }

  return {
    map: finalizeTex(colC, true, aniso, 1, 1),
    roughnessMap: finalizeTex(rghC, false, aniso, 1, 1),
    bumpMap: finalizeTex(bmpC, false, aniso, 1, 1),
  };
}

/**
 * Anisotropic directional hairline-brushed stainless steel roughness + normal map pair
 */
function createBrushedMetalPbr(aniso: number): {
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const size = 512;
  const rand = mulberry32(412);
  const rghC = document.createElement('canvas');
  const hgtC = document.createElement('canvas');
  rghC.width = hgtC.width = size;
  rghC.height = hgtC.height = size;
  const rCtx = rghC.getContext('2d')!;
  const hCtx = hgtC.getContext('2d')!;

  rCtx.fillStyle = '#4c4c4c'; // ~0.30 brushed sheen
  rCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const rv = Math.round(74 + (rand() - 0.5) * 26);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, size, 1);

    const hv = Math.round(128 + (rand() - 0.5) * 22);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(0, y, size, 1);
  }

  // Faint machined grain streaks
  for (let i = 0; i < 180; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 40 + rand() * 180;
    const v = rand() > 0.5 ? 105 : 55;
    rCtx.fillStyle = `rgba(${v},${v},${v},0.22)`;
    rCtx.fillRect(x, y, w, 1.5);
  }

  const normC = heightCanvasToNormalCanvas(hgtC, 1.35);
  return {
    roughnessMap: finalizeTex(rghC, false, aniso, 2, 2),
    normalMap: finalizeTex(normC, false, aniso, 2, 2),
  };
}

/**
 * Dedicated Card-Slot Worn Brushed Steel PBR:
 * Directional hairline steel + concentrated horizontal PVC card-scrape micro-scratches right around the mouth
 * (shines crisply in CAM_02 95mm f/2.0 macro!).
 */
function createCardSlotWearPbr(aniso: number): {
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const rand = mulberry32(8821);
  const rghC = document.createElement('canvas');
  const hgtC = document.createElement('canvas');
  rghC.width = hgtC.width = size;
  rghC.height = hgtC.height = size;
  const rCtx = rghC.getContext('2d')!;
  const hCtx = hgtC.getContext('2d')!;

  rCtx.fillStyle = '#484848'; // ~0.28 steel
  rCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  // Fine directional hairline steel grain
  for (let y = 0; y < size; y++) {
    const rv = Math.round(70 + (rand() - 0.5) * 24);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, size, 1);

    const hv = Math.round(128 + (rand() - 0.5) * 18);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(0, y, size, 1);
  }

  // Polished finger/card contact sheen band near throat lip
  const wearG = rCtx.createRadialGradient(size * 0.5, size * 0.5, 24, size * 0.5, size * 0.5, size * 0.36);
  wearG.addColorStop(0, 'rgba(38, 38, 38, 0.55)');
  wearG.addColorStop(1, 'rgba(72, 72, 72, 0)');
  rCtx.fillStyle = wearG;
  rCtx.fillRect(0, 0, size, size);

  // Fine horizontal card-scrape micro-scratches across the bezel funnel
  for (let i = 0; i < 240; i++) {
    const cx = size * (0.12 + rand() * 0.76);
    const cy = size * (0.16 + rand() * 0.68);
    const len = 32 + rand() * 210;
    const tilt = (rand() - 0.5) * 0.14;
    const isBrightScratch = rand() > 0.35;

    rCtx.strokeStyle = isBrightScratch ? 'rgba(135, 135, 135, 0.36)' : 'rgba(34, 34, 34, 0.32)';
    rCtx.lineWidth = 0.8 + rand() * 1.4;
    rCtx.beginPath();
    rCtx.moveTo(cx - len / 2, cy - tilt * len);
    rCtx.lineTo(cx + len / 2, cy + tilt * len);
    rCtx.stroke();

    hCtx.strokeStyle = isBrightScratch ? 'rgba(92, 92, 92, 0.45)' : 'rgba(162, 162, 162, 0.35)';
    hCtx.lineWidth = 1.0 + rand() * 1.3;
    hCtx.beginPath();
    hCtx.moveTo(cx - len / 2, cy - tilt * len);
    hCtx.lineTo(cx + len / 2, cy + tilt * len);
    hCtx.stroke();
  }

  const normC = heightCanvasToNormalCanvas(hgtC, 2.2);
  return {
    roughnessMap: finalizeTex(rghC, false, aniso),
    normalMap: finalizeTex(normC, false, aniso),
  };
}

/**
 * Outer Anti-Glare Protective Display Glass Roughness Map (0.05-0.22):
 * Faint finger-oil smudges and subtle circular cleaning wipe arcs so angled cameras catch real glass sheen
 * without blurring the crisp banking UI behind it.
 */
function createScreenGlassSmudgeRoughness(aniso: number): THREE.CanvasTexture {
  const size = 512;
  const rand = mulberry32(5519);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#141414'; // ~0.08 clean anti-glare glass
  ctx.fillRect(0, 0, size, size);

  // Subtle circular cloth-wipe streaks across screen pane
  for (let i = 0; i < 28; i++) {
    const cx = size * (0.25 + rand() * 0.5);
    const cy = size * (0.25 + rand() * 0.5);
    const r = size * (0.18 + rand() * 0.34);
    ctx.strokeStyle = `rgba(48, 48, 48, ${0.14 + rand() * 0.14})`;
    ctx.lineWidth = 6 + rand() * 14;
    ctx.beginPath();
    ctx.arc(cx, cy, r, rand() * Math.PI * 2, rand() * Math.PI * 2 + 1.4);
    ctx.stroke();
  }

  // Faint finger-oil smudges near softkey touch edges & center-lower display
  for (let i = 0; i < 22; i++) {
    const x = size * (0.12 + rand() * 0.76);
    const y = size * (0.18 + rand() * 0.68);
    const r = 16 + rand() * 34;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(62, 62, 62, 0.52)'); // ~0.22 roughness peak
    g.addColorStop(1, 'rgba(20, 20, 20, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTex(c, false, aniso);
}

/**
 * Hero Cloned Debit Card PBR (ISO ID-1 85.6mm x 53.98mm):
 * - Matte obsidian PVC (#111419) with longitudinal roller scrape lines in roughnessMap
 * - Crisp embossed 16-digit relief normal map ("4532  8910  4120  4819")
 * - Recessed brushed-gold EMV chip (#C8A252) with etched contact-pad normal grooves
 * - Sharp Stamp Vermilion (#D92B21) top diagnostic stripe
 */
function createClonedCardPbr(aniso: number): PbrMapSet {
  const W = 1024;
  const H = 646;
  const rand = mulberry32(4532);
  const colC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  const hgtC = document.createElement('canvas');
  colC.width = rghC.width = hgtC.width = W;
  colC.height = rghC.height = hgtC.height = H;

  const cCtx = colC.getContext('2d')!;
  const rCtx = rghC.getContext('2d')!;
  const hCtx = hgtC.getContext('2d')!;

  // Matte obsidian PVC body (#111419)
  cCtx.fillStyle = '#111419';
  cCtx.fillRect(0, 0, W, H);
  rCtx.fillStyle = '#626262'; // ~0.38 satin-matte PVC
  rCtx.fillRect(0, 0, W, H);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, W, H);

  // Fine longitudinal ATM roller scratches across the PVC surface
  for (let i = 0; i < 160; i++) {
    const y = rand() * H;
    const x0 = rand() * W * 0.4;
    const len = W * (0.25 + rand() * 0.75);
    const v = rand() > 0.45 ? 118 : 68;
    rCtx.strokeStyle = `rgba(${v},${v},${v},${0.16 + rand() * 0.22})`;
    rCtx.lineWidth = 0.8 + rand() * 1.4;
    rCtx.beginPath();
    rCtx.moveTo(x0, y);
    rCtx.lineTo(x0 + len, y + (rand() - 0.5) * 2);
    rCtx.stroke();

    hCtx.strokeStyle = rand() > 0.5 ? 'rgba(116,116,116,0.22)' : 'rgba(140,140,140,0.20)';
    hCtx.lineWidth = 1;
    hCtx.beginPath();
    hCtx.moveTo(x0, y);
    hCtx.lineTo(x0 + len, y);
    hCtx.stroke();
  }

  // Sharp Stamp Vermilion (#D92B21) top diagnostic stripe
  cCtx.fillStyle = '#d92b21';
  cCtx.fillRect(0, 30, W, 42);
  rCtx.fillStyle = '#4c4c4c';
  rCtx.fillRect(0, 30, W, 42);

  // Subtle issuer header text
  cCtx.fillStyle = '#9aa2ae';
  cCtx.font = '600 22px "IBM Plex Mono", monospace';
  cCtx.fillText('COSMOS CO-OP BANK · TRACK-2 CLONE', 66, 126);

  // Recessed brushed-gold EMV chip (#C8A252) placed on the protruding half so CAM_02 f16 captures it razor-sharp!
  // Note: Card slides along -X; UV X=0 is leading (-X) edge inside slot, UV X=1 is trailing (+X) protruding half!
  // Let's position the chip & prominent digits so they read crisply right in front of the card throat at f16!
  const chipX = 528;
  const chipY = 186;
  const chipW = 152;
  const chipH = 118;
  const chipGrad = cCtx.createLinearGradient(chipX, chipY, chipX + chipW, chipY + chipH);
  chipGrad.addColorStop(0, '#d8b464');
  chipGrad.addColorStop(0.5, '#c8a252');
  chipGrad.addColorStop(1, '#a98338');
  cCtx.fillStyle = chipGrad;
  cCtx.fillRect(chipX, chipY, chipW, chipH);

  // Etched EMV contact-pad grooves (color + height relief)
  const drawChipGrooves = (ctx: CanvasRenderingContext2D, color: string, lw: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.strokeRect(chipX + 3, chipY + 3, chipW - 6, chipH - 6);
    ctx.beginPath();
    ctx.moveTo(chipX + 50, chipY + 3);
    ctx.lineTo(chipX + 50, chipY + chipH - 3);
    ctx.moveTo(chipX + 102, chipY + 3);
    ctx.lineTo(chipX + 102, chipY + chipH - 3);
    ctx.moveTo(chipX + 3, chipY + 40);
    ctx.lineTo(chipX + chipW - 3, chipY + 40);
    ctx.moveTo(chipX + 3, chipY + 78);
    ctx.lineTo(chipX + chipW - 3, chipY + 78);
    ctx.stroke();
  };
  drawChipGrooves(cCtx, '#2c220e', 4.5);
  rCtx.fillStyle = '#2c2c2c'; // bright metallic chip sheen
  rCtx.fillRect(chipX, chipY, chipW, chipH);
  hCtx.fillStyle = '#6c6c6c'; // subtly recessed chip pad
  hCtx.fillRect(chipX, chipY, chipW, chipH);
  drawChipGrooves(hCtx, '#303030', 5.0);

  // Embossed 16-digit card number relief ("4532  8910  4120  4819")
  const digits = '4532  8910  4120  4819';
  cCtx.fillStyle = '#d6dae2';
  cCtx.font = '700 50px "IBM Plex Mono", monospace';
  cCtx.fillText(digits, 84, 434);

  // Strong raised height relief for crisp embossed normal map highlights
  hCtx.fillStyle = '#f2f2f2';
  hCtx.font = '700 50px "IBM Plex Mono", monospace';
  hCtx.fillText(digits, 84, 434);

  rCtx.fillStyle = '#383838';
  rCtx.font = '700 50px "IBM Plex Mono", monospace';
  rCtx.fillText(digits, 84, 434);

  // Validity & proxy metadata
  cCtx.fillStyle = '#8b93a0';
  cCtx.font = '500 22px "IBM Plex Mono", monospace';
  cCtx.fillText('VALID THRU 08/21', 86, 512);
  cCtx.fillText('PROXY_SW_01 // BATCH #14849', 494, 512);

  // Crisp bottom vermilion hairline accent
  cCtx.fillStyle = '#d92b21';
  cCtx.fillRect(0, H - 20, W, 20);

  const normC = heightCanvasToNormalCanvas(hgtC, 2.8);
  return {
    map: finalizeTex(colC, true, aniso),
    roughnessMap: finalizeTex(rghC, false, aniso),
    bumpMap: finalizeTex(hgtC, false, aniso),
    normalMap: finalizeTex(normC, false, aniso),
  };
}

/**
 * Brushed-brass floor evidence marker E-01 (exact Scene 01 forensic continuity)
 */
function createBrassMarkerE01Texture(aniso: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#c69f52');
  g.addColorStop(0.5, '#b89246');
  g.addColorStop(1, '#9a7531');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(40, 28, 10, 0.14)';
  ctx.lineWidth = 1;
  for (let y = 0; y < size; y += 3) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  ctx.strokeStyle = '#181510';
  ctx.lineWidth = 8;
  ctx.strokeRect(24, 24, size - 48, size - 48);

  ctx.fillStyle = '#11100d';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 176px "IBM Plex Mono", monospace';
  ctx.fillText('E-01', size / 2, size * 0.48);

  ctx.font = '600 28px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#241e15';
  ctx.fillText('ATM VESTIBULE', size / 2, size * 0.74);

  ctx.fillStyle = '#b42018';
  ctx.fillRect(size * 0.30, size * 0.82, size * 0.40, 6);

  return finalizeTex(c, true, aniso);
}

/**
 * Matte thermal paper receipt strip (#C4BCB0) with crisp dot-matrix print
 */
function createReceiptTexture(aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 640;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#c4bcb0';
  ctx.fillRect(0, 0, 512, 640);

  ctx.fillStyle = '#202124';
  ctx.textAlign = 'center';
  ctx.font = '700 30px "IBM Plex Mono", monospace';
  ctx.fillText('COSMOS CO-OP BANK', 256, 62);
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.fillText('CB-4419 // PUNE ATM', 256, 100);

  ctx.strokeStyle = '#4e4b45';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(36, 128);
  ctx.lineTo(476, 128);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = 'left';
  ctx.font = '500 21px "IBM Plex Mono", monospace';
  const rows: Array<[string, string]> = [
    ['DATE', '11 AUG 2018'],
    ['TIME', '15:14:08 IST'],
    ['CARD', '4532 XXXX XXXX 4819'],
    ['SWITCH', 'PROXY_SW_01'],
    ['ISO-8583', '00 APPROVED'],
    ['BATCH', '#14,849'],
    ['DISPENSED', 'INR 25,000.00'],
  ];

  rows.forEach(([k, v], i) => {
    const y = 176 + i * 44;
    ctx.fillStyle = '#484640';
    ctx.fillText(k, 38, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = i === 4 ? '#9e1c14' : '#18191c';
    ctx.fillText(v, 474, y);
    ctx.textAlign = 'left';
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#2b2926';
  ctx.font = '700 23px "IBM Plex Mono", monospace';
  ctx.fillText('ISO-8583: 00 APPROVED', 256, 540);
  ctx.font = '500 18px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#534f48';
  ctx.fillText('PLEASE COLLECT NOTES', 256, 578);

  return finalizeTex(c, true, aniso);
}

/**
 * Desaturated archival ochre-slate currency note (#8D8779) with engraved guilloché detail
 * and subtle teller paper strap (zero bright green toy money).
 */
function createCurrencyTexture(aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Desaturated archival ochre-slate cotton banknote paper (#8D8779)
  ctx.fillStyle = '#8d8779';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle watermarked cotton fiber gradient
  const g = ctx.createLinearGradient(0, 0, 512, 256);
  g.addColorStop(0, 'rgba(255, 252, 244, 0.08)');
  g.addColorStop(0.5, 'rgba(38, 35, 30, 0.06)');
  g.addColorStop(1, 'rgba(255, 252, 244, 0.05)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Double engraved architectural border
  ctx.strokeStyle = '#4c473e';
  ctx.lineWidth = 6;
  ctx.strokeRect(16, 16, 480, 224);
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, 456, 200);

  // Intricate guilloché rosette rings
  ctx.strokeStyle = 'rgba(56, 52, 44, 0.52)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(122, 128, 56 - i * 6, 70 - i * 7, i * 0.14, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Subtle horizontal micro-engraving lines
  ctx.strokeStyle = 'rgba(62, 58, 50, 0.20)';
  ctx.lineWidth = 1;
  for (let y = 36; y < 220; y += 6) {
    ctx.beginPath();
    ctx.moveTo(34, y);
    ctx.lineTo(478, y);
    ctx.stroke();
  }

  ctx.fillStyle = '#38342d';
  ctx.font = '700 42px "IBM Plex Mono", monospace';
  ctx.fillText('₹2000', 312, 92);
  ctx.font = '600 15px "IBM Plex Mono", monospace';
  ctx.fillText('RESERVE BANK SERIES · 2018', 250, 198);

  // Subtle matte kraft teller currency strap around center
  ctx.fillStyle = '#bfb8a8';
  ctx.fillRect(202, 0, 68, 256);
  ctx.strokeStyle = '#706a5d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(202, 0);
  ctx.lineTo(202, 256);
  ctx.moveTo(270, 0);
  ctx.lineTo(270, 256);
  ctx.stroke();

  ctx.fillStyle = '#2d2a24';
  ctx.font = '700 14px "IBM Plex Mono", monospace';
  ctx.save();
  ctx.translate(236, 128);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillText('COSMOS BANK · 18 SHEETS', 0, 4);
  ctx.restore();

  return finalizeTex(c, true, aniso);
}

/**
 * Restrained Dark-Lit Cosmos Bank Header Fascia:
 * Deep desaturated navy-blue (#111F36) + subtle red/blue geometric emblem + "ATM · 24 HOURS"
 */
function createIndianAtmTopperTexture(aniso: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 320;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 1024, 320);
  g.addColorStop(0, '#0d192c');
  g.addColorStop(0.5, '#13223b');
  g.addColorStop(1, '#0c1627');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 320);

  ctx.strokeStyle = 'rgba(180, 196, 218, 0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 1008, 304);
  ctx.fillStyle = '#b0221a';
  ctx.fillRect(0, 294, 1024, 14);
  ctx.fillStyle = '#224470';
  ctx.fillRect(0, 286, 1024, 8);

  // Subtle red/blue Cosmos geometric emblem
  ctx.save();
  ctx.translate(106, 146);
  ctx.strokeStyle = '#3b6ea8';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.lineTo(56, 0);
  ctx.lineTo(0, 56);
  ctx.lineTo(-56, 0);
  ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = '#c82b22';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0.55, Math.PI * 2 - 0.55);
  ctx.stroke();
  ctx.fillStyle = '#c82b22';
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e5e0d6';
  ctx.font = '700 44px "IBM Plex Sans", system-ui, sans-serif';
  ctx.fillText('THE COSMOS CO-OP. BANK LTD.', 186, 116);

  ctx.fillStyle = '#9db0c7';
  ctx.font = '500 24px "IBM Plex Mono", monospace';
  ctx.fillText('MULTISTATE SCHEDULED BANK  ·  PUNE', 188, 174);

  ctx.fillStyle = '#c82b22';
  ctx.fillRect(188, 214, 150, 4);
  ctx.fillStyle = '#d4d0c7';
  ctx.font = '700 26px "IBM Plex Mono", monospace';
  ctx.fillText('ATM  ·  24 HOURS', 356, 218);

  // Subtle realistic internal LED-tube luminance falloff baked into acrylic header + paired emissive map
  const e = document.createElement('canvas');
  e.width = 1024;
  e.height = 320;
  const eCtx = e.getContext('2d')!;
  eCtx.drawImage(c, 0, 0);

  // Uneven twin horizontal internal fluorescent/LED tube falloff (brighter warm-neutral center, darker acrylic corners)
  const tubeMask = eCtx.createRadialGradient(512, 152, 60, 512, 160, 580);
  tubeMask.addColorStop(0.0, 'rgba(255, 246, 232, 0.22)');
  tubeMask.addColorStop(0.45, 'rgba(230, 236, 248, 0.08)');
  tubeMask.addColorStop(0.78, 'rgba(6, 10, 18, 0.36)');
  tubeMask.addColorStop(1.0, 'rgba(2, 4, 8, 0.68)');
  eCtx.fillStyle = tubeMask;
  eCtx.fillRect(0, 0, 1024, 320);

  // Subtle horizontal tube bands (2 tubes behind translucent acrylic)
  const bandG = eCtx.createLinearGradient(0, 0, 0, 320);
  bandG.addColorStop(0.0, 'rgba(0,0,0,0.28)');
  bandG.addColorStop(0.28, 'rgba(255,250,242,0.08)');
  bandG.addColorStop(0.50, 'rgba(0,0,0,0.08)');
  bandG.addColorStop(0.72, 'rgba(255,250,242,0.07)');
  bandG.addColorStop(1.0, 'rgba(0,0,0,0.34)');
  eCtx.fillStyle = bandG;
  eCtx.fillRect(0, 0, 1024, 320);

  return {
    map: finalizeTex(c, true, aniso),
    emissiveMap: finalizeTex(e, true, aniso),
  };
}

/**
 * Weathered VISA / RuPay / NFS / Maestro interbank acceptance decal strip
 */
function createNetworkDecalsTexture(aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#171b22';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#323a46';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 504, 120);

  // VISA
  ctx.fillStyle = '#1b345b';
  ctx.fillRect(14, 24, 112, 80);
  ctx.fillStyle = '#c29a4f';
  ctx.fillRect(14, 96, 112, 8);
  ctx.fillStyle = '#dde3ec';
  ctx.font = '700 30px "IBM Plex Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VISA', 70, 62);

  // RuPay
  ctx.fillStyle = '#1f2632';
  ctx.fillRect(138, 24, 116, 80);
  ctx.fillStyle = '#b45922';
  ctx.fillRect(138, 24, 116, 6);
  ctx.fillStyle = '#2d6a45';
  ctx.fillRect(138, 98, 116, 6);
  ctx.fillStyle = '#dbe0e8';
  ctx.font = '700 26px "IBM Plex Sans", system-ui, sans-serif';
  ctx.fillText('RuPay', 196, 64);

  // NFS
  ctx.fillStyle = '#232a36';
  ctx.fillRect(266, 24, 106, 80);
  ctx.fillStyle = '#a5b0bf';
  ctx.font = '700 25px "IBM Plex Mono", monospace';
  ctx.fillText('NFS', 319, 55);
  ctx.fillStyle = '#747f90';
  ctx.font = '600 11px "IBM Plex Mono", monospace';
  ctx.fillText('INTERBANK', 319, 85);

  // Maestro
  ctx.fillStyle = '#1e2430';
  ctx.fillRect(384, 24, 114, 80);
  ctx.fillStyle = '#b83228';
  ctx.beginPath();
  ctx.arc(428, 56, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a5a96';
  ctx.beginPath();
  ctx.arc(452, 56, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#cfd5df';
  ctx.font = '600 13px "IBM Plex Sans", system-ui, sans-serif';
  ctx.fillText('Maestro', 441, 88);

  // Slight real-world corner scuffing & matte wear
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  ctx.fillRect(0, 0, 512, 128);

  return finalizeTex(c, true, aniso);
}

/**
 * Paired Frosted PUSH / PULL Glass Door Albedo + Roughness Maps:
 * Alternating frosted privacy bands (roughness 0.46), clear glass gaps (roughness 0.08),
 * subtle Cosmos striping, AND faint fingerprint/palm smudges near the stainless pull handle!
 */
function createFrostedDoorTextures(aniso: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const rand = mulberry32(4119);
  const c = document.createElement('canvas');
  const r = document.createElement('canvas');
  c.width = r.width = 512;
  c.height = r.height = 1024;
  const ctx = c.getContext('2d')!;
  const rCtx = r.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, 1024);
  g.addColorStop(0, '#131e2c');
  g.addColorStop(0.5, '#182638');
  g.addColorStop(1, '#0e1620');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 1024);

  rCtx.fillStyle = '#141414'; // ~0.08 clear glass
  rCtx.fillRect(0, 0, 512, 1024);

  const bands: Array<[number, number]> = [
    [352, 24],
    [392, 24],
    [432, 140],
    [588, 24],
    [628, 24],
  ];
  bands.forEach(([y, h]) => {
    ctx.fillStyle = 'rgba(186, 200, 220, 0.25)';
    ctx.fillRect(0, y, 512, h);
    rCtx.fillStyle = '#767676'; // 0.46 frosted vinyl
    rCtx.fillRect(0, y, 512, h);
  });

  // Subtle fingerprint/palm grease smudges near the stainless handle zone (left edge x: 40..170, y: 540..760)
  for (let i = 0; i < 14; i++) {
    const sx = 45 + rand() * 125;
    const sy = 530 + rand() * 230;
    const rad = 14 + rand() * 26;
    const sg = rCtx.createRadialGradient(sx, sy, 2, sx, sy, rad);
    sg.addColorStop(0, 'rgba(92, 92, 92, 0.55)'); // ~0.36 oily finger smudge
    sg.addColorStop(1, 'rgba(20, 20, 20, 0.0)');
    rCtx.fillStyle = sg;
    rCtx.beginPath();
    rCtx.arc(sx, sy, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  ctx.fillStyle = 'rgba(176, 40, 32, 0.48)';
  ctx.fillRect(0, 562, 512, 10);
  ctx.fillStyle = 'rgba(28, 58, 104, 0.54)';
  ctx.fillRect(0, 432, 512, 10);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.74)';
  ctx.font = '700 28px "IBM Plex Sans", system-ui, sans-serif';
  ctx.fillText('THE COSMOS CO-OP. BANK', 256, 486);
  ctx.font = '600 21px "IBM Plex Mono", monospace';
  ctx.fillStyle = 'rgba(202, 214, 230, 0.68)';
  ctx.fillText('24×7 ATM  ·  PUSH / PULL', 256, 526);

  ctx.fillStyle = 'rgba(218, 226, 236, 0.62)';
  ctx.strokeStyle = 'rgba(218, 226, 236, 0.38)';
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 690, 114, 42);
  ctx.font = '700 20px "IBM Plex Mono", monospace';
  ctx.fillText('PUSH', 105, 712);

  return {
    map: finalizeTex(c, true, aniso),
    roughnessMap: finalizeTex(r, false, aniso),
  };
}

/**
 * Bilingual Marathi / English Indian ATM Door Notice:
 * "कृपया दरवाजा नीट बंद करा / Please Close The Door Properly"
 */
function createDoorNoticeTexture(aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#d4d0c6';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#132544';
  ctx.fillRect(10, 10, 492, 62);
  ctx.fillStyle = '#b4261e';
  ctx.fillRect(10, 72, 492, 6);
  ctx.strokeStyle = '#243146';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 236);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ebe7de';
  ctx.font = '700 22px "IBM Plex Mono", monospace';
  ctx.fillText('YOU ARE UNDER CCTV SURVEILLANCE', 256, 42);

  ctx.fillStyle = '#151c27';
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.fillText('कृपया दरवाजा नीट बंद करा', 256, 134);

  ctx.fillStyle = '#263040';
  ctx.font = '600 22px "IBM Plex Sans", system-ui, sans-serif';
  ctx.fillText('Please Close The Door Properly', 256, 184);

  ctx.fillStyle = '#5c6675';
  ctx.font = '600 15px "IBM Plex Mono", monospace';
  ctx.fillText('REMOVE CARD & CASH BEFORE LEAVING', 256, 224);

  return finalizeTex(c, true, aniso);
}

/**
 * Dim-green 7-segment Split AC temperature display ("24°C")
 */
function createAcLedDisplayTexture(aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#090d12';
  ctx.fillRect(0, 0, 256, 96);
  ctx.fillStyle = '#42d97c';
  ctx.font = '700 54px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('24°C', 112, 50);

  // Tiny cool-mode dot
  ctx.fillStyle = '#2ba860';
  ctx.beginPath();
  ctx.arc(216, 48, 8, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTex(c, true, aniso);
}

/**
 * Authentic Indian 2kg ABC Powder Wall-Mounted Fire Extinguisher Label
 */
function createFireExtLabelTexture(aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Rich crimson-red Indian industrial fire extinguisher enamel paint
  ctx.fillStyle = '#9e1512';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle vertical brushed-enamel sheen band
  const sheen = ctx.createLinearGradient(0, 0, 512, 0);
  sheen.addColorStop(0.0, 'rgba(0,0,0,0.18)');
  sheen.addColorStop(0.35, 'rgba(255,255,255,0.06)');
  sheen.addColorStop(0.65, 'rgba(0,0,0,0.08)');
  sheen.addColorStop(1.0, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 512, 512);

  // Compact realistic industrial compliance sticker band on the front face only
  ctx.fillStyle = '#141820';
  ctx.fillRect(166, 148, 180, 44);
  ctx.fillStyle = '#d4cfc4';
  ctx.fillRect(166, 192, 180, 152);
  ctx.strokeStyle = '#141820';
  ctx.lineWidth = 4;
  ctx.strokeRect(166, 148, 180, 196);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f2eee6';
  ctx.font = '700 18px "IBM Plex Sans", system-ui, sans-serif';
  ctx.fillText('ABC POWDER', 256, 170);

  ctx.fillStyle = '#9e1512';
  ctx.font = '700 32px "IBM Plex Mono", monospace';
  ctx.fillText('2 KG', 256, 224);

  ctx.fillStyle = '#1b2029';
  ctx.font = '700 13px "IBM Plex Mono", monospace';
  ctx.fillText('CLASS A · B · C', 256, 258);

  ctx.fillStyle = '#363e4a';
  ctx.font = '600 11px "IBM Plex Mono", monospace';
  ctx.fillText('PULL PIN · AIM · SQUEEZE', 256, 290);
  ctx.fillStyle = '#7e1714';
  ctx.font = '700 11px "IBM Plex Mono", monospace';
  ctx.fillText('IS:15683 · AUG 2018', 256, 322);

  return finalizeTex(c, true, aniso);
}

/**
 * Dark ribbed rubber/coir Indian ATM entrance doormat bump map
 */
function createDoormatBumpTexture(aniso: number): THREE.CanvasTexture {
  const rand = mulberry32(821);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#383838';
  ctx.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 12) {
    ctx.fillStyle = '#a8a8a8';
    ctx.fillRect(14, y, 484, 6);
    ctx.fillStyle = '#202020';
    ctx.fillRect(14, y + 6, 484, 6);
  }
  for (let i = 0; i < 1600; i++) {
    const v = 50 + Math.floor(rand() * 90);
    ctx.fillStyle = `rgba(${v},${v},${v},0.25)`;
    ctx.fillRect(rand() * 512, rand() * 256, 3, 2);
  }
  ctx.strokeStyle = '#686868';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 498, 242);

  return finalizeTex(c, false, aniso);
}

/**
 * Perforated brushed stainless steel receipt trash bin pattern
 */
function createDustbinPerforatedTexture(aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#b4bcc8';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle horizontal brushed sheen lines
  for (let y = 0; y < 512; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(0, y, 512, 1);
  }

  // Perforated circular holes across middle body (leaving solid top & bottom stainless bands)
  ctx.fillStyle = '#181c22';
  for (let row = 0; row < 20; row++) {
    const y = 76 + row * 18;
    const xOff = (row % 2) * 9;
    for (let x = 10 + xOff; x < 504; x += 18) {
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return finalizeTex(c, true, aniso);
}

/**
 * Quiet Multilingual Indian Wall Notice sitting softly in shadow
 */
function createIndianNoticePlaqueTexture(aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 640;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#181e27';
  ctx.fillRect(0, 0, 512, 640);
  ctx.strokeStyle = '#384250';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 484, 612);

  ctx.fillStyle = '#111f36';
  ctx.fillRect(18, 18, 476, 92);
  ctx.fillStyle = '#a8221b';
  ctx.fillRect(18, 110, 476, 6);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#dedad1';
  ctx.font = '700 26px "IBM Plex Sans", system-ui, sans-serif';
  ctx.fillText('THE COSMOS CO-OP. BANK', 256, 54);
  ctx.fillStyle = '#8fa0b5';
  ctx.font = '600 17px "IBM Plex Mono", monospace';
  ctx.fillText('ATM SECURITY NOTICE · PUNE', 256, 88);

  ctx.strokeStyle = '#b4b9c2';
  ctx.lineWidth = 4;
  ctx.strokeRect(194, 146, 124, 68);
  ctx.beginPath();
  ctx.arc(256, 180, 18, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#dad6cd';
  ctx.font = '700 23px "IBM Plex Mono", monospace';
  ctx.fillText('CCTV SURVEILLANCE', 256, 256);

  ctx.fillStyle = '#b5becb';
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillText('कृपया एक समय में एक व्यक्ति', 256, 298);

  ctx.strokeStyle = '#2e3847';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, 336);
  ctx.lineTo(464, 336);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#a6b0be';
  ctx.font = '600 19px "IBM Plex Mono", monospace';
  ctx.fillText('• ONE PERSON AT A TIME', 52, 382);
  ctx.fillText('• SHIELD YOUR PIN ENTRY', 52, 426);
  ctx.fillText('• COLLECT CARD & RECEIPT', 52, 470);

  ctx.fillStyle = '#11161f';
  ctx.fillRect(18, 548, 476, 74);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8590a2';
  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.fillText('ATM ID: CB-4419  |  VISA / RuPay / NFS', 256, 586);

  return finalizeTex(c, true, aniso);
}

/**
 * Laser-etched brushed metal keypad keycap labels + center finger-wear roughness map (0.18 center vs 0.38 edges)
 */
function createKeypadLabels(aniso: number): {
  labels: Record<string, THREE.CanvasTexture>;
  wearRoughness: THREE.CanvasTexture;
} {
  const keys: Array<{ id: string; text: string; bg: string; fg: string; sub?: string }> = [
    { id: '1', text: '1', bg: '#505762', fg: '#e5e7eb' },
    { id: '2', text: '2', bg: '#505762', fg: '#e5e7eb', sub: 'ABC' },
    { id: '3', text: '3', bg: '#505762', fg: '#e5e7eb', sub: 'DEF' },
    { id: 'CANCEL', text: 'CANCEL', bg: '#5e2220', fg: '#e6d8d5' },
    { id: '4', text: '4', bg: '#505762', fg: '#e5e7eb', sub: 'GHI' },
    { id: '5', text: '5', bg: '#505762', fg: '#e5e7eb', sub: 'JKL' },
    { id: '6', text: '6', bg: '#505762', fg: '#e5e7eb', sub: 'MNO' },
    { id: 'CLEAR', text: 'CLEAR', bg: '#6b5628', fg: '#ebe2cc' },
    { id: '7', text: '7', bg: '#505762', fg: '#e5e7eb', sub: 'PQRS' },
    { id: '8', text: '8', bg: '#505762', fg: '#e5e7eb', sub: 'TUV' },
    { id: '9', text: '9', bg: '#505762', fg: '#e5e7eb', sub: 'WXYZ' },
    { id: 'ENTER', text: 'ENTER', bg: '#244a34', fg: '#d6e6db' },
    { id: 'STAR', text: '*', bg: '#454b55', fg: '#aeb5bf' },
    { id: '0', text: '0', bg: '#505762', fg: '#e5e7eb' },
    { id: 'HASH', text: '#', bg: '#454b55', fg: '#aeb5bf' },
    { id: 'BLANK', text: '', bg: '#3a4049', fg: '#9aa1ac' },
  ];

  const labels: Record<string, THREE.CanvasTexture> = {};
  for (const k of keys) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = k.bg;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 120, 120);

    ctx.save();
    ctx.translate(64, 64);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = k.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (k.text.length > 2) {
      ctx.font = '700 24px "IBM Plex Mono", monospace';
      ctx.fillText(k.text, 0, 0);
    } else if (k.text) {
      ctx.font = '700 54px "IBM Plex Mono", monospace';
      ctx.fillText(k.text, 0, k.sub ? -12 : 0);
      if (k.sub) {
        ctx.font = '600 18px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#aeb5c0';
        ctx.fillText(k.sub, 0, 32);
      }
    }
    ctx.restore();
    labels[k.id] = finalizeTex(c, true, aniso);
  }

  // Shiny rubbed center finger-wear (0.18 center -> 0.38 outer keycap rim)
  const wc = document.createElement('canvas');
  wc.width = wc.height = 128;
  const wCtx = wc.getContext('2d')!;
  wCtx.fillStyle = '#626262'; // 0.38 edges
  wCtx.fillRect(0, 0, 128, 128);
  const wg = wCtx.createRadialGradient(64, 64, 8, 64, 64, 52);
  wg.addColorStop(0, '#2e2e2e'); // 0.18 polished center wear
  wg.addColorStop(1, '#626262');
  wCtx.fillStyle = wg;
  wCtx.fillRect(0, 0, 128, 128);

  return { labels, wearRoughness: finalizeTex(wc, false, aniso) };
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.88)');
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0.42)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Deterministic 1024x768 2018 Indian Banking ATM Display Renderer:
 *  - f1..40:   COSMOS CO-OP BANK // TERMINAL CB-4419 · CARD DETECTED — INITIALIZING
 *  - f41..95:  EMV READ COMPLETE · ISO-8583 AUTH -> SWITCH (progress bar)
 *  - f96..134: ROUTE INTERCEPTED // PROXY_SW_01 (Stamp Vermilion banner) · ISO-8583 RESP: 00 [APPROVED]
 *              + batch counter TXN #14,849 // 28 JURISDICTIONS
 *  - f135..240: DISPENSING CASH · PLEASE COLLECT NOTES (updating cleanly as notes feed out)
 */
function renderAtmScreen(ctx: CanvasRenderingContext2D, state: Sc02FrameState): void {
  const W = 1024;
  const H = 768;

  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, W, H);

  // Header bar
  ctx.fillStyle = '#141a23';
  ctx.fillRect(0, 0, W, 92);
  ctx.fillStyle = '#252e3c';
  ctx.fillRect(0, 92, W, 2);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#d4d0c6';
  ctx.font = '600 25px "IBM Plex Mono", monospace';
  ctx.fillText('COSMOS CO-OP BANK // TERMINAL CB-4419', 42, 46);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#8b95a5';
  ctx.font = '500 22px "IBM Plex Mono", monospace';
  ctx.fillText(state.istTime, W - 42, 46);

  // Subtle soft-key guide ticks
  ctx.fillStyle = '#263040';
  [210, 340, 470, 600].forEach((y) => {
    ctx.fillRect(14, y - 3, 22, 6);
    ctx.fillRect(W - 36, y - 3, 22, 6);
  });

  ctx.textAlign = 'left';
  if (state.screenPhase === 'detected') {
    ctx.fillStyle = '#c89b52';
    ctx.font = '600 22px "IBM Plex Mono", monospace';
    ctx.fillText('MOTORIZED READER // TRACK-2 ACTIVE', 78, 212);

    ctx.fillStyle = '#e3dfd6';
    ctx.font = '700 40px "IBM Plex Mono", monospace';
    ctx.fillText('CARD DETECTED — INITIALIZING', 78, 294);

    ctx.fillStyle = '#8b95a5';
    ctx.font = '500 24px "IBM Plex Mono", monospace';
    ctx.fillText('VISA / RUPAY / NFS INTERBANK GATEWAY', 78, 372);
    ctx.fillText('PUNE SWITCH NODE · 11 AUG 2018', 78, 418);

    ctx.strokeStyle = '#283242';
    ctx.lineWidth = 2;
    ctx.strokeRect(78, 506, W - 156, 86);
    ctx.fillStyle = '#a2abb9';
    ctx.font = '500 22px "IBM Plex Mono", monospace';
    ctx.fillText('ENGAGING INTERNAL EMV ROLLERS...', 108, 549);
  } else if (state.screenPhase === 'auth') {
    ctx.fillStyle = '#d49a4a';
    ctx.font = '600 24px "IBM Plex Mono", monospace';
    ctx.fillText('EMV READ COMPLETE', 78, 208);

    ctx.fillStyle = '#ece8df';
    ctx.font = '700 42px "IBM Plex Mono", monospace';
    ctx.fillText('ISO-8583 AUTH -> SWITCH', 78, 286);

    ctx.fillStyle = '#9aa5b5';
    ctx.font = '500 24px "IBM Plex Mono", monospace';
    ctx.fillText('PAN: 4532 8910 4120 4819  |  MODE: STAND-IN', 78, 356);

    const barX = 78;
    const barY = 434;
    const barW = W - 156;
    const barH = 36;
    ctx.fillStyle = '#18202c';
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = '#d49a4a';
    ctx.fillRect(barX, barY, Math.max(14, barW * state.authProgress), barH);

    ctx.fillStyle = '#8690a0';
    ctx.font = '500 22px "IBM Plex Mono", monospace';
    ctx.fillText(`SWITCH HANDSHAKE PROGRESS   ${Math.round(state.authProgress * 100)}%`, 78, 518);
  } else if (state.screenPhase === 'override') {
    // Sole Stamp Vermilion (#D92B21) screen alert banner
    ctx.fillStyle = '#d92b21';
    ctx.fillRect(78, 162, W - 156, 78);
    ctx.fillStyle = '#f5f2ec';
    ctx.font = '700 32px "IBM Plex Mono", monospace';
    ctx.fillText('ROUTE INTERCEPTED // PROXY_SW_01', 106, 202);

    ctx.fillStyle = '#f0ece3';
    ctx.font = '700 40px "IBM Plex Mono", monospace';
    ctx.fillText('ISO-8583 RESP: 00 [APPROVED]', 78, 314);

    ctx.fillStyle = '#c8a252';
    ctx.font = '600 27px "IBM Plex Mono", monospace';
    ctx.fillText(`TXN #${state.txCount.toLocaleString('en-US')} // 28 JURISDICTIONS`, 78, 392);

    ctx.fillStyle = '#95a0b0';
    ctx.font = '500 23px "IBM Plex Mono", monospace';
    ctx.fillText('CBS LEDGER CHECK: BYPASSED BY PROXY OVERRIDE', 78, 444);

    ctx.strokeStyle = '#3d2426';
    ctx.lineWidth = 2;
    ctx.strokeRect(78, 514, W - 156, 86);
    ctx.fillStyle = '#d92b21';
    ctx.font = '700 23px "IBM Plex Mono", monospace';
    ctx.fillText('PROXY OVERRIDE · AUTHORIZING DISPENSE SHUTTER', 106, 557);
  } else {
    // Dispensing cash (f135..240)
    ctx.fillStyle = '#d92b21';
    ctx.fillRect(78, 158, W - 156, 68);
    ctx.fillStyle = '#f5f2ec';
    ctx.font = '700 28px "IBM Plex Mono", monospace';
    ctx.fillText('PROXY OVERRIDE · ISO-8583 RESP: 00 [APPROVED]', 104, 193);

    ctx.fillStyle = '#f2efe8';
    ctx.font = '700 52px "IBM Plex Mono", monospace';
    ctx.fillText('DISPENSING CASH', 78, 310);

    ctx.fillStyle = '#d4d0c6';
    ctx.font = '600 30px "IBM Plex Mono", monospace';
    ctx.fillText('PLEASE COLLECT CASH', 78, 384);

    ctx.fillStyle = '#c8a252';
    ctx.font = '600 26px "IBM Plex Mono", monospace';
    ctx.fillText(`TXN #${state.txCount.toLocaleString('en-US')} // 28 JURISDICTIONS`, 78, 466);

    const feedPct = Math.min(100, Math.round((state.cashSlideMeters / 0.052) * 100));
    ctx.fillStyle = '#8b95a5';
    ctx.font = '500 22px "IBM Plex Mono", monospace';
    ctx.fillText(`DISPENSER FEED: ${feedPct}%   |   DRAIN: INR ${state.batchLossCrore.toFixed(2)} CR`, 78, 548);
  }

  // Subtle physical LCD pixel-grid & natural viewing-angle corner falloff
  ctx.fillStyle = 'rgba(0, 0, 0, 0.11)';
  for (let y = 0; y < H; y += 4) {
    ctx.fillRect(0, y, W, 1);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
  for (let x = 0; x < W; x += 4) {
    ctx.fillRect(x, 0, 1, H);
  }
  const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.24, W / 2, H / 2, W * 0.65);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.44)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  // Footer
  ctx.fillStyle = '#131821';
  ctx.fillRect(0, H - 56, W, 56);
  ctx.fillStyle = '#6c7686';
  ctx.font = '500 18px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('HOST LINK: LOCAL PROXY_SW_01', 42, H - 28);
  ctx.textAlign = 'right';
  ctx.fillText(`FRAME ${String(state.frameIndex).padStart(3, '0')} / 288`, W - 42, H - 28);
}

export function createSc02Textures(aniso: number, isSoftwareGl: boolean): Sc02Textures {
  const slateWall = createCabinWallPbr(aniso, isSoftwareGl);
  const slateFloor = createVitrifiedFloorPbr(aniso, isSoftwareGl);
  const brushedMetal = createBrushedMetalPbr(aniso);
  const cardSlotWear = createCardSlotWearPbr(aniso);
  const screenGlassRoughness = createScreenGlassSmudgeRoughness(aniso);
  const clonedCard = createClonedCardPbr(aniso);
  const brassMarkerE01 = createBrassMarkerE01Texture(aniso);
  const receiptTex = createReceiptTexture(aniso);
  const currencyTopTex = createCurrencyTexture(aniso);
  const atmTopper = createIndianAtmTopperTexture(aniso);
  const indianNoticePlaqueTex = createIndianNoticePlaqueTexture(aniso);
  const doorNoticeTex = createDoorNoticeTexture(aniso);
  const acLedDisplayTex = createAcLedDisplayTexture(aniso);
  const fireExtLabelTex = createFireExtLabelTexture(aniso);
  const doormatBumpTex = createDoormatBumpTexture(aniso);
  const dustbinPerforatedTex = createDustbinPerforatedTexture(aniso);
  const networkDecalsTex = createNetworkDecalsTexture(aniso);
  const frostedDoor = createFrostedDoorTextures(aniso);
  const keypad = createKeypadLabels(aniso);
  const contactShadow = createContactShadowTexture();

  const atmScreenCanvas = document.createElement('canvas');
  atmScreenCanvas.width = 1024;
  atmScreenCanvas.height = 768;
  const atmScreenCtx = atmScreenCanvas.getContext('2d')!;
  const atmScreenTex = finalizeTex(atmScreenCanvas, true, aniso);

  let lastScreenKey = '';
  const updateAtmScreen = (state: Sc02FrameState) => {
    const key = `${state.screenPhase}:${Math.round(state.authProgress * 40)}:${Math.round(state.cashSlideMeters * 1000)}:${state.txCount}:${state.istTime}:${state.frameIndex}`;
    if (key === lastScreenKey) return;
    lastScreenKey = key;
    renderAtmScreen(atmScreenCtx, state);
    atmScreenTex.needsUpdate = true;
  };

  const disposeAll = () => {
    [
      slateWall.map,
      slateWall.roughnessMap,
      slateWall.bumpMap,
      slateFloor.map,
      slateFloor.roughnessMap,
      slateFloor.bumpMap,
      brushedMetal.roughnessMap,
      brushedMetal.normalMap,
      cardSlotWear.roughnessMap,
      cardSlotWear.normalMap,
      screenGlassRoughness,
      clonedCard.map,
      clonedCard.roughnessMap,
      clonedCard.bumpMap,
      clonedCard.normalMap,
      brassMarkerE01,
      receiptTex,
      currencyTopTex,
      atmTopper.map,
      atmTopper.emissiveMap,
      indianNoticePlaqueTex,
      doorNoticeTex,
      acLedDisplayTex,
      fireExtLabelTex,
      doormatBumpTex,
      dustbinPerforatedTex,
      networkDecalsTex,
      frostedDoor.map,
      frostedDoor.roughnessMap,
      keypad.wearRoughness,
      atmScreenTex,
      contactShadow,
      ...Object.values(keypad.labels),
    ]
      .filter((t): t is THREE.CanvasTexture => Boolean(t))
      .forEach((t) => t.dispose());
  };

  return {
    slateWall,
    slateFloor,
    brushedMetal,
    cardSlotWear,
    screenGlassRoughness,
    clonedCard,
    brassMarkerE01,
    receiptTex,
    currencyTopTex,
    atmTopperTex: atmTopper.map,
    atmTopperEmissive: atmTopper.emissiveMap,
    indianNoticePlaqueTex,
    doorNoticeTex,
    acLedDisplayTex,
    fireExtLabelTex,
    doormatBumpTex,
    dustbinPerforatedTex,
    networkDecalsTex,
    frostedDoorTex: frostedDoor.map,
    frostedDoorRoughness: frostedDoor.roughnessMap,
    keypadLabels: keypad.labels,
    keypadWearRoughness: keypad.wearRoughness,
    atmScreenCanvas,
    atmScreenCtx,
    atmScreenTex,
    contactShadow,
    updateAtmScreen,
    disposeAll,
  };
}
