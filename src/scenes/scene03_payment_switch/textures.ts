import * as THREE from 'three';
import { deterministicHash, evaluateSc03State, frameToSec, type Sc03FrameState } from './timeline';

export interface Sc03Textures {
  kvmScreen: THREE.CanvasTexture;
  updateKvmScreen: (state: Sc03FrameState) => void;
  assetTagRackA: THREE.CanvasTexture;
  assetTagRackB: THREE.CanvasTexture;
  portStripRackA: THREE.CanvasTexture;
  cbsTelemetryLabel: THREE.CanvasTexture;
  kvmKeyboard: THREE.CanvasTexture;
  fm200Sign: THREE.CanvasTexture;
  brushedSteelMap: THREE.CanvasTexture;
  brushedSteelRough: THREE.CanvasTexture;
  brushedSteelBump: THREE.CanvasTexture;
  bezelLouversMap: THREE.CanvasTexture;
  bezelLouversBump: THREE.CanvasTexture;
  floorGrateMap: THREE.CanvasTexture;
  floorGrateAlpha: THREE.CanvasTexture;
  floorGrateBump: THREE.CanvasTexture;
  rackMeshAlpha: THREE.CanvasTexture;
  rackMeshBump: THREE.CanvasTexture;
  disposeAll: () => void;
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

const MONO_FAMILY = '"Courier New", Consolas, "Lucida Console", monospace';
const LABEL_FAMILY = 'Arial, "Helvetica Neue", Helvetica, sans-serif';

/**
 * Sets ctx.font to the largest size <= basePx at which `text` fits inside maxWidth.
 * Returns the pixel size that was applied.
 */
function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  basePx: number,
  family: string,
  weight = '',
  minPx = 8,
): number {
  let px = basePx;
  for (;;) {
    ctx.font = `${weight ? `${weight} ` : ''}${px}px ${family}`;
    if (px <= minPx || ctx.measureText(text).width <= maxWidth) return px;
    px -= 0.5;
  }
}

/** Printed label tape (Brady / P-touch stock) stuck onto a surface, with a faint drop shadow. */
function drawLabelStock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  stock: string,
): void {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(x + 2, y + 3, w, h);
  ctx.fillStyle = stock;
  ctx.fillRect(x, y, w, h);
  const sheen = ctx.createLinearGradient(0, y, 0, y + h);
  sheen.addColorStop(0, 'rgba(255,255,255,0.10)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.07)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, h);
}

// ---------------------------------------------------------------------------
// CBSW01 transaction log (deterministic, built once from the scene timeline)
// ---------------------------------------------------------------------------

type SwitchLogKind = 'cmd' | 'req' | 'ok' | 'decl' | 'err' | 'stat';

interface SwitchLogLine {
  /** Scene frame at which the line is written to the console */
  frame: number;
  text: string;
  kind: SwitchLogKind;
}

/** Same clock origin as timeline formatIstClock(): Sat 11 Aug 2018, 15:14:02 IST at frame 1 */
const LOG_CLOCK_BASE_SEC = 15 * 3600 + 14 * 60 + 2;
const CBS_HOST_IP = '10.21.4.17';
const CBS_CONNECT_FAIL = `cbs_link: connect to ${CBS_HOST_IP}:7004 failed: Connection timed out (errno 78)`;
const ALNUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';
/** DE4 amounts in paise (INR, DE49 = 356) */
const INR_AMOUNTS = ['000000200000', '000000500000', '000001000000', '000000150000', '000000040000'] as const;
/** Foreign ATM withdrawals routed back over Visa: [DE49 currency, DE4 amount] */
const FOREIGN_AMOUNTS: ReadonlyArray<readonly [string, string]> = [
  ['344', '000000400000'],
  ['840', '000000050000'],
  ['978', '000000040000'],
  ['784', '000000200000'],
  ['826', '000000030000'],
  ['124', '000000060000'],
  ['344', '000000300000'],
];

function frameClockMs(frame: number): number {
  return (LOG_CLOCK_BASE_SEC + frameToSec(frame)) * 1000;
}

function formatLogClock(ms: number): string {
  const total = Math.floor(ms);
  const msPart = String(total % 1000).padStart(3, '0');
  const sec = Math.floor(total / 1000);
  const hh = String(Math.floor(sec / 3600) % 24).padStart(2, '0');
  const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}.${msPart}`;
}

function hashDigits(seed: number, n: number): string {
  let s = '';
  for (let i = 0; i < n; i++) s += String(Math.floor(deterministicHash(seed + i * 13.7) * 10) % 10);
  return s;
}

function hashAlnum(seed: number, n: number): string {
  let s = '';
  for (let i = 0; i < n; i++) {
    s += ALNUM[Math.floor(deterministicHash(seed + i * 17.3) * ALNUM.length) % ALNUM.length];
  }
  return s;
}

function hashPick<T>(arr: ReadonlyArray<T>, seed: number): T {
  return arr[Math.floor(deterministicHash(seed) * arr.length) % arr.length];
}

function buildSwitchLog(): SwitchLogLine[] {
  const lines: SwitchLogLine[] = [];
  const push = (frame: number, text: string, kind: SwitchLogKind) => lines.push({ frame, text, kind });
  let stan = 4806;
  let txnId = 0;

  /** One ISO 8583 exchange: 0200 request line + 0210 response line. */
  const txn = (frame: number, startMs: number, mode: 'cbs' | 'cashout') => {
    const s = 9001 + txnId * 7.31;
    txnId++;
    stan++;
    const stanStr = String(stan).padStart(6, '0');
    const ts = formatLogClock(startMs);
    // RRN = Y + DDD (day 223 = 11 Aug) + HH + STAN
    const rrn = `8223${ts.slice(0, 2)}${stanStr}`;
    let pan: string;
    let tid: string;
    let amt: string;
    let cur: string;
    if (mode === 'cashout') {
      pan = `4532********${hashDigits(s + 1, 4)}`;
      tid = hashAlnum(s + 2, 8);
      [cur, amt] = hashPick(FOREIGN_AMOUNTS, s + 3);
    } else {
      pan = `${hashPick(['4532', '6522', '4591', '6070'], s + 1)}********${hashDigits(s + 4, 4)}`;
      tid = `S1${hashPick(['CN', 'BW', 'PN', 'KT'], s + 2)}${hashDigits(s + 5, 4)}`;
      cur = '356';
      amt = hashPick(INR_AMOUNTS, s + 3);
    }
    push(frame, `${ts} 0200 STAN ${stanStr} RRN ${rrn} TID ${tid} PAN ${pan} AMT ${amt} ${cur}`, 'req');

    let rc = '00';
    let rt: number;
    if (mode === 'cbs') {
      // Real round trip to CBSDB01; the core actually checks PIN, balance and limits.
      rt = 18 + Math.floor(deterministicHash(s + 6) * 41);
      const r = deterministicHash(s + 7);
      rc = r > 0.9 ? '55' : r > 0.8 ? '51' : r > 0.74 ? '61' : '00';
    } else {
      // No host round trip: answered in single-digit milliseconds.
      rt = 2 + Math.floor(deterministicHash(s + 6) * 3);
    }
    const auth = rc === '00' ? hashAlnum(s + 8, 6) : '------';
    push(
      frame,
      `${formatLogClock(startMs + rt)} 0210 STAN ${stanStr} DE39=${rc} AUTH ${auth} RT ${rt}ms`,
      rc === '00' ? 'ok' : 'decl',
    );
  };

  const stat = (frame: number) => {
    const st = evaluateSc03State(frame);
    push(
      frame,
      `${formatLogClock(frameClockMs(frame))} STAT tps ${st.approvalsPerSec} cbs_rx ${st.cbsPktPerSec.toFixed(1)}/s ` +
        `link CBSDB01 ${st.cbsAlive ? 'UP' : 'DOWN'}`,
      'stat',
    );
  };

  const err = (frame: number, ms: number, text: string) => push(frame, `${formatLogClock(ms)} ${text}`, 'err');

  // f001: operator's tail -f prints the last lines of the day's log, then follows it.
  push(1, 'cbsw01:/switch/prod> tail -f log/txn_20180811.log', 'cmd');
  const t0 = frameClockMs(1);
  for (let i = 0; i < 5; i++) txn(1, t0 - 3200 + i * 610, 'cbs');

  // f014..095 normal: one exchange per KVM tick (every 14 frames), CBS answering with real codes
  for (let tick = 1; tick <= 6; tick++) {
    const f = tick * 14;
    if (tick === 3 || tick === 6) stat(f);
    txn(f, frameClockMs(f) + 30 + deterministicHash(tick * 3.3) * 160, 'cbs');
  }

  // f096..111 hook is live but silent: log still looks normal
  txn(96, frameClockMs(96) + 40, 'cbs');
  txn(106, frameClockMs(106) + 25, 'cbs');

  // f112 CBS uplink dies; the switch keeps returning 0210 RC 00
  err(112, frameClockMs(112) + 12, CBS_CONNECT_FAIL);
  err(112, frameClockMs(112) + 14, 'CBS host CBSDB01 not responding - retry 1/3');
  stat(116);
  txn(116, frameClockMs(116) + 60, 'cashout');
  txn(126, frameClockMs(126) + 20, 'cashout');
  err(126, frameClockMs(126) + 180, CBS_CONNECT_FAIL);
  err(126, frameClockMs(126) + 182, 'CBS host CBSDB01 not responding - retry 2/3');
  txn(136, frameClockMs(136) + 35, 'cashout');
  txn(136, frameClockMs(136) + 190, 'cashout');
  err(146, frameClockMs(146) + 10, CBS_CONNECT_FAIL);
  err(146, frameClockMs(146) + 12, 'CBS host CBSDB01 not responding - retry 3/3');
  err(146, frameClockMs(146) + 13, 'cbs_link: CBSDB01 state DOWN');
  txn(146, frameClockMs(146) + 90, 'cashout');

  // f156..288 cash-out: three exchanges per KVM tick (every 4 frames), all RC 00
  for (let tick = 0; tick <= 33; tick++) {
    const f = 156 + tick * 4;
    const base = frameClockMs(f);
    if (tick % 8 === 0) stat(f);
    for (let j = 0; j < 3; j++) txn(f, base + 6 + j * 48 + deterministicHash(tick * 5.1 + j) * 30, 'cashout');
    if (tick % 8 === 5) {
      err(f, base + 160, CBS_CONNECT_FAIL);
      err(f, base + 161, 'CBS host CBSDB01 not responding - retry 3/3');
    }
  }

  return lines;
}

/**
 * 1024x768 KVM drawer LCD showing the CBSW01 (IBM AIX 7.1) console: an operator's
 * `tail -f` of the switch transaction log. Plain monospace on black, no effects.
 * The story is carried only by real fields: MTI 0200/0210, RC, RT and the
 * cbs_link errors that appear while 0210 RC 00 keeps scrolling.
 */
function createKvmScreenController(maxAniso: number): {
  texture: THREE.CanvasTexture;
  update: (state: Sc03FrameState) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;
  const texture = finalizeTex(canvas, true, maxAniso);

  const log = buildSwitchLog();
  const textX = 26;
  const textMaxW = 1024 - textX * 2;
  let longest = log[0].text;
  for (const l of log) if (l.text.length > longest.length) longest = l.text;
  const fontPx = fitFont(ctx, longest, textMaxW, 17, MONO_FAMILY);
  const font = `${fontPx}px ${MONO_FAMILY}`;
  const lineH = Math.round(fontPx * 1.32);
  const textTop = 30 + lineH;
  const textBottom = 708;
  const rows = Math.floor((textBottom - textTop) / lineH) + 1;

  const colors: Record<SwitchLogKind, string> = {
    cmd: '#ebe7dc',
    req: '#a9afb7',
    ok: '#4fd184',
    decl: '#dcd8cc',
    err: '#f2eee2',
    stat: '#8590a0',
  };

  let lastKey = '';

  const draw = (state: Sc03FrameState) => {
    const severed = !state.cbsAlive;
    const key = `${state.kvmPhase}|${state.kvmScrollTick}|${severed ? 1 : 0}|${Math.round(state.cbsPktPerSec)}`;
    if (key === lastKey) return;
    lastKey = key;

    ctx.fillStyle = '#040507';
    ctx.fillRect(0, 0, 1024, 768);

    // LCD panel recess
    ctx.strokeStyle = '#1b222c';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 1004, 748);

    let end = 0;
    while (end < log.length && log[end].frame <= state.frameFloat + 1e-6) end++;
    // Last row is reserved for the cursor that tail -f leaves on the next line.
    const start = Math.max(0, end - (rows - 1));

    ctx.font = font;
    ctx.textAlign = 'left';
    let y = textTop;
    for (let i = start; i < end; i++) {
      const line = log[i];
      ctx.fillStyle = colors[line.kind];
      ctx.fillText(line.text, textX, y);
      y += lineH;
    }

    // Steady block cursor
    ctx.fillStyle = '#c8c4b8';
    ctx.fillRect(textX, y - fontPx * 0.8, fontPx * 0.6, fontPx * 0.95);

    // KVM switch OSD port tag (bottom-left, as shown after selecting a channel)
    ctx.font = `bold 15px ${MONO_FAMILY}`;
    const osd = '01  CBSW01';
    const osdW = ctx.measureText(osd).width + 20;
    ctx.fillStyle = '#1e2b3b';
    ctx.fillRect(20, 722, osdW, 26);
    ctx.strokeStyle = '#5d6f86';
    ctx.lineWidth = 1;
    ctx.strokeRect(20.5, 722.5, osdW - 1, 25);
    ctx.fillStyle = '#d8dee6';
    ctx.fillText(osd, 30, 740);

    texture.needsUpdate = true;
  };

  return { texture, update: draw };
}

/** Printed asset label (white P-touch stock, black text, barcode) stuck on the rack door */
function createAssetTagTexture(
  code: string,
  subtitle: string,
  accentHex: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  // Rack door powder-coat behind the label
  ctx.fillStyle = '#1e2228';
  ctx.fillRect(0, 0, 1024, 160);

  drawLabelStock(ctx, 12, 12, 1000, 136, '#f3f1ea');

  // Colour-coded environment tab printed on the label's left edge
  ctx.fillStyle = accentHex;
  ctx.fillRect(12, 12, 12, 136);

  let seed = 0;
  for (let i = 0; i < code.length; i++) seed += code.charCodeAt(i) * (i + 1);

  // Barcode (Code 128 look) with asset number beneath
  const bcX = 780;
  const bcW = 206;
  let bx = bcX;
  let bi = 0;
  ctx.fillStyle = '#111111';
  while (bx < bcX + bcW - 6) {
    const barW = 2 + Math.floor(deterministicHash(seed + bi * 1.37) * 4);
    const gapW = 2 + Math.floor(deterministicHash(seed + bi * 2.11 + 50) * 3);
    ctx.fillRect(bx, 28, barW, 76);
    bx += barW + gapW;
    bi++;
  }
  const assetNo = `IT-${hashDigits(seed, 6)}`;
  ctx.font = `16px ${MONO_FAMILY}`;
  ctx.fillStyle = '#111111';
  ctx.textAlign = 'center';
  ctx.fillText(assetNo, bcX + bcW / 2, 128);
  ctx.textAlign = 'left';

  const textMaxW = bcX - 48 - 30;
  fitFont(ctx, code, textMaxW, 48, LABEL_FAMILY, 'bold');
  ctx.fillStyle = '#111111';
  ctx.fillText(code, 48, 72);

  fitFont(ctx, subtitle, textMaxW, 30, LABEL_FAMILY);
  ctx.fillStyle = '#1c1c1c';
  ctx.fillText(subtitle, 48, 120);

  return finalizeTex(canvas, true, maxAniso);
}

/** Port strip beneath Rack A's 24-port switch: silkscreened numbers + printed labels */
function createPortStripTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1c2026';
  ctx.fillRect(0, 0, 1024, 128);

  ctx.strokeStyle = '#4c5460';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 1016, 120);

  // Patch-panel label tape
  const ppText = 'PP-A03-1  01–24';
  fitFont(ctx, ppText, 400, 24, LABEL_FAMILY, 'bold');
  const ppW = ctx.measureText(ppText).width + 28;
  drawLabelStock(ctx, 30, 22, ppW, 40, '#f3f1ea');
  ctx.fillStyle = '#111111';
  ctx.fillText(ppText, 44, 51);

  // Silkscreened port numbers (white paint on the metal)
  ctx.font = `16px ${LABEL_FAMILY}`;
  ctx.fillStyle = '#b9bec6';
  for (let i = 1; i <= 20; i += 2) {
    const x = 38 + ((i - 1) / 20) * 695;
    ctx.fillText(String(i).padStart(2, '0'), x, 96);
  }

  // Yellow fiber flag label at TE1/0/24
  drawLabelStock(ctx, 768, 18, 236, 92, '#f2c94c');
  ctx.fillStyle = '#111111';
  const fiberTo = 'TE1/0/24 → CBSDB01';
  fitFont(ctx, fiberTo, 212, 22, LABEL_FAMILY, 'bold');
  ctx.fillText(fiberTo, 780, 50);
  fitFont(ctx, 'CBS UPLINK', 212, 36, LABEL_FAMILY, 'bold');
  ctx.fillText('CBS UPLINK', 780, 96);

  return finalizeTex(canvas, true, maxAniso);
}

/** Rack B (CBSDB01) port-side labels: yellow fiber flag + white host label */
function createCbsTelemetryTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#151920';
  ctx.fillRect(0, 0, 1024, 128);
  ctx.strokeStyle = '#3d4552';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 1016, 120);

  // Far-end fiber flag (left, on the gap side facing Rack A)
  drawLabelStock(ctx, 18, 18, 224, 92, '#f2c94c');
  ctx.fillStyle = '#111111';
  fitFont(ctx, 'CBS UPLINK', 200, 34, LABEL_FAMILY, 'bold');
  ctx.fillText('CBS UPLINK', 30, 58);
  const fiberFrom = 'P1 ← CBSW01 TE1/0/24';
  fitFont(ctx, fiberFrom, 200, 20, LABEL_FAMILY, 'bold');
  ctx.fillText(fiberFrom, 30, 94);

  // Host label
  const host = 'CBSDB01  CBS CORE (PROD)';
  const net = `${CBS_HOST_IP}  VLAN 214  PP-A04-1`;
  const hostPx = fitFont(ctx, host, 700, 36, LABEL_FAMILY, 'bold');
  const hostW = ctx.measureText(host).width;
  ctx.font = `${Math.min(24, hostPx * 0.66)}px ${LABEL_FAMILY}`;
  const netW = ctx.measureText(net).width;
  drawLabelStock(ctx, 264, 20, Math.max(hostW, netW) + 32, 88, '#f3f1ea');
  ctx.fillStyle = '#111111';
  ctx.font = `bold ${hostPx}px ${LABEL_FAMILY}`;
  ctx.fillText(host, 280, 60);
  ctx.font = `${Math.min(24, hostPx * 0.66)}px ${LABEL_FAMILY}`;
  ctx.fillStyle = '#1c1c1c';
  ctx.fillText(net, 280, 94);

  return finalizeTex(canvas, true, maxAniso);
}

/** Low-profile dark scissor-key KVM keyboard & trackpad texture */
function createKvmKeyboardTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181c22';
  ctx.fillRect(0, 0, 512, 256);

  // Key grid
  const rows = 5;
  const cols = 15;
  const startX = 24;
  const startY = 20;
  const keyW = 28;
  const keyH = 24;
  const gap = 3;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 4 && c >= 4 && c <= 9) continue; // spacebar
      const x = startX + c * (keyW + gap);
      const y = startY + r * (keyH + gap);
      ctx.fillStyle = '#252a32';
      ctx.fillRect(x, y, keyW, keyH);
      ctx.strokeStyle = '#0e1116';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, keyW, keyH);
      ctx.fillStyle = '#7d8592';
      ctx.fillRect(x + 4, y + 4, 8, 2);
    }
  }
  // Spacebar
  ctx.fillStyle = '#252a32';
  ctx.fillRect(startX + 4 * (keyW + gap), startY + 4 * (keyH + gap), 6 * (keyW + gap) - gap, keyH);

  // Trackpad below keys
  ctx.fillStyle = '#13171d';
  ctx.fillRect(196, 168, 120, 68);
  ctx.strokeStyle = '#38404d';
  ctx.lineWidth = 2;
  ctx.strokeRect(196, 168, 120, 68);

  return finalizeTex(canvas, true, maxAniso);
}

/** FM-200 clean-agent warning sign (ANSI-style yellow CAUTION header, black on white) */
function createFm200SignTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f4f2ec';
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#f2c200';
  ctx.fillRect(12, 12, 488, 66);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#111111';
  fitFont(ctx, 'CAUTION', 440, 46, LABEL_FAMILY, 'bold');
  ctx.fillText('CAUTION', 256, 62);

  const body: Array<[string, number, number]> = [
    ['THIS ROOM IS PROTECTED BY AN', 22, 110],
    ['FM-200 FIRE SUPPRESSION SYSTEM', 24, 140],
    ['EVACUATE IMMEDIATELY', 24, 182],
    ['WHEN ALARM SOUNDS', 24, 210],
  ];
  for (const [text, px, y] of body) {
    fitFont(ctx, text, 470, px, LABEL_FAMILY, 'bold');
    ctx.fillText(text, 256, y);
  }

  ctx.textAlign = 'right';
  ctx.font = `11px ${LABEL_FAMILY}`;
  ctx.fillStyle = '#4a4a4a';
  ctx.fillText('DC1-PUN', 492, 240);
  ctx.textAlign = 'left';

  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 500, 244);

  return finalizeTex(canvas, true, maxAniso);
}

/** Anisotropic brushed dark enterprise steel maps */
function createBrushedSteelMaps(maxAniso: number): {
  map: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const cMap = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cMap.width = cRough.width = cBump.width = size;
  cMap.height = cRough.height = cBump.height = size;

  const ctxM = cMap.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;
  const ctxB = cBump.getContext('2d')!;

  ctxM.fillStyle = '#5a626e';
  ctxM.fillRect(0, 0, size, size);
  ctxR.fillStyle = '#545454';
  ctxR.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  for (let i = 0; i < 1200; i++) {
    const y = Math.floor(deterministicHash(i * 1.7) * size);
    const v = 76 + Math.floor(deterministicHash(i * 3.1) * 44);
    const r = 64 + Math.floor(deterministicHash(i * 5.3) * 48);
    const b = 112 + Math.floor(deterministicHash(i * 7.9) * 32);
    ctxM.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
    ctxM.fillRect(0, y, size, 1);
    ctxR.fillStyle = `rgb(${r},${r},${r})`;
    ctxR.fillRect(0, y, size, 1);
    ctxB.fillStyle = `rgb(${b},${b},${b})`;
    ctxB.fillRect(0, y, size, 1);
  }

  return {
    map: finalizeTex(cMap, true, maxAniso),
    rough: finalizeTex(cRough, false, maxAniso),
    bump: finalizeTex(cBump, false, maxAniso),
  };
}

/** Dark IBM Power / AIX horizontal bezel intake louvers */
function createBezelLouversMaps(maxAniso: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 256;
  const cM = document.createElement('canvas');
  const cB = document.createElement('canvas');
  cM.width = cB.width = w;
  cM.height = cB.height = h;
  const ctxM = cM.getContext('2d')!;
  const ctxB = cB.getContext('2d')!;

  ctxM.fillStyle = '#1b2028';
  ctxM.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#909090';
  ctxB.fillRect(0, 0, w, h);

  // Recessed honeycomb / louver intake slats
  for (let y = 14; y < h - 14; y += 16) {
    ctxM.fillStyle = '#080a0e';
    ctxM.fillRect(14, y, w - 28, 9);
    ctxM.fillStyle = '#2d3540';
    ctxM.fillRect(14, y + 9, w - 28, 3);

    ctxB.fillStyle = '#181818';
    ctxB.fillRect(14, y, w - 28, 9);
    ctxB.fillStyle = '#e0e0e0';
    ctxB.fillRect(14, y + 9, w - 28, 3);
  }

  // Vertical structural louver ribs
  for (let x = 96; x < w - 40; x += 96) {
    ctxM.fillStyle = '#202630';
    ctxM.fillRect(x, 0, 10, h);
    ctxB.fillStyle = '#c8c8c8';
    ctxB.fillRect(x, 0, 10, h);
  }

  return {
    map: finalizeTex(cM, true, maxAniso),
    bump: finalizeTex(cB, false, maxAniso),
  };
}

/** Perforated raised-floor airflow grate tile (600x600mm with stamped slots & solid border) */
function createFloorGrateMaps(maxAniso: number): {
  map: THREE.CanvasTexture;
  alpha: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const cM = document.createElement('canvas');
  const cA = document.createElement('canvas');
  const cB = document.createElement('canvas');
  cM.width = cA.width = cB.width = size;
  cM.height = cA.height = cB.height = size;
  const ctxM = cM.getContext('2d')!;
  const ctxA = cA.getContext('2d')!;
  const ctxB = cB.getContext('2d')!;

  ctxM.fillStyle = '#2f343c';
  ctxM.fillRect(0, 0, size, size);
  ctxA.fillStyle = '#ffffff';
  ctxA.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#c8c8c8';
  ctxB.fillRect(0, 0, size, size);

  // Outer chamfered steel frame rim
  ctxM.strokeStyle = '#404752';
  ctxM.lineWidth = 18;
  ctxM.strokeRect(9, 9, size - 18, size - 18);

  // Stamped perforated airflow slots (alpha cut-outs revealing dark sub-floor plenum)
  const pad = 42;
  const cols = 10;
  const rows = 20;
  const cellW = (size - pad * 2) / cols;
  const cellH = (size - pad * 2) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = pad + c * cellW + 5;
      const y = pad + r * cellH + 4;
      const sw = cellW - 10;
      const sh = cellH - 8;
      ctxM.fillStyle = '#0c0f14';
      ctxM.fillRect(x, y, sw, sh);
      ctxA.fillStyle = '#000000';
      ctxA.fillRect(x, y, sw, sh);
      ctxB.fillStyle = '#181818';
      ctxB.fillRect(x, y, sw, sh);
    }
  }

  // Center structural cross-brace
  ctxM.fillStyle = '#343a44';
  ctxM.fillRect(size / 2 - 8, 24, 16, size - 48);
  ctxA.fillStyle = '#ffffff';
  ctxA.fillRect(size / 2 - 8, 24, 16, size - 48);
  ctxB.fillStyle = '#dcdcdc';
  ctxB.fillRect(size / 2 - 8, 24, 16, size - 48);

  return {
    map: finalizeTex(cM, true, maxAniso),
    alpha: finalizeTex(cA, false, maxAniso),
    bump: finalizeTex(cB, false, maxAniso),
  };
}

/** Perforated hex-mesh server door alpha & bump maps for background depth racks */
function createRackMeshMaps(maxAniso: number): {
  alpha: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 256;
  const cA = document.createElement('canvas');
  const cB = document.createElement('canvas');
  cA.width = cB.width = size;
  cA.height = cB.height = size;
  const ctxA = cA.getContext('2d')!;
  const ctxB = cB.getContext('2d')!;

  ctxA.fillStyle = '#ffffff';
  ctxA.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#c8c8c8';
  ctxB.fillRect(0, 0, size, size);

  const step = 16;
  for (let y = 0; y < size; y += step) {
    const offset = (y / step) % 2 === 0 ? 0 : step / 2;
    for (let x = -step; x < size + step; x += step) {
      ctxA.beginPath();
      ctxA.arc(x + offset, y + step / 2, 4.8, 0, Math.PI * 2);
      ctxA.fillStyle = '#303030';
      ctxA.fill();

      ctxB.beginPath();
      ctxB.arc(x + offset, y + step / 2, 4.8, 0, Math.PI * 2);
      ctxB.fillStyle = '#242424';
      ctxB.fill();
    }
  }

  return {
    alpha: finalizeTex(cA, false, maxAniso, 3, 9),
    bump: finalizeTex(cB, false, maxAniso, 3, 9),
  };
}

export function createSc03Textures(maxAniso: number): Sc03Textures {
  const kvm = createKvmScreenController(maxAniso);
  const assetTagRackA = createAssetTagTexture(
    'CBSW01  IBM Power S822',
    'RACK A03  U21–U22  ATM SWITCH PROD',
    '#b89246',
    maxAniso,
  );
  const assetTagRackB = createAssetTagTexture(
    'CBSDB01  CBS CORE (PROD)',
    'RACK A04  U08–U30  10.21.4.17',
    '#4d6e8a',
    maxAniso,
  );
  const portStripRackA = createPortStripTexture(maxAniso);
  const cbsTelemetryLabel = createCbsTelemetryTexture(maxAniso);
  const kvmKeyboard = createKvmKeyboardTexture(maxAniso);
  const fm200Sign = createFm200SignTexture(maxAniso);
  const steel = createBrushedSteelMaps(maxAniso);
  const louvers = createBezelLouversMaps(maxAniso);
  const grate = createFloorGrateMaps(maxAniso);
  const mesh = createRackMeshMaps(maxAniso);

  const all: THREE.Texture[] = [
    kvm.texture,
    assetTagRackA,
    assetTagRackB,
    portStripRackA,
    cbsTelemetryLabel,
    kvmKeyboard,
    fm200Sign,
    steel.map,
    steel.rough,
    steel.bump,
    louvers.map,
    louvers.bump,
    grate.map,
    grate.alpha,
    grate.bump,
    mesh.alpha,
    mesh.bump,
  ];

  return {
    kvmScreen: kvm.texture,
    updateKvmScreen: kvm.update,
    assetTagRackA,
    assetTagRackB,
    portStripRackA,
    cbsTelemetryLabel,
    kvmKeyboard,
    fm200Sign,
    brushedSteelMap: steel.map,
    brushedSteelRough: steel.rough,
    brushedSteelBump: steel.bump,
    bezelLouversMap: louvers.map,
    bezelLouversBump: louvers.bump,
    floorGrateMap: grate.map,
    floorGrateAlpha: grate.alpha,
    floorGrateBump: grate.bump,
    rackMeshAlpha: mesh.alpha,
    rackMeshBump: mesh.bump,
    disposeAll: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
