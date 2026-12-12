import * as THREE from 'three';
import { deterministicHash, type Sc04FrameState } from './timeline';

export interface Sc04Textures {
  primarySwiftTex: THREE.CanvasTexture;
  updatePrimarySwift: (state: Sc04FrameState) => void;
  secondaryAuditTex: THREE.CanvasTexture;
  updateSecondaryAudit: (state: Sc04FrameState) => void;
  paperSlipTex: THREE.CanvasTexture;
  clockDialTex: THREE.CanvasTexture;
  wallPlacardTex: THREE.CanvasTexture;
  kraftFolderTex: THREE.CanvasTexture;
  deskNameplateTex: THREE.CanvasTexture;
  usbTokenTopTex: THREE.CanvasTexture;
  phoneLcdTex: THREE.CanvasTexture;
  keyboardTopTex: THREE.CanvasTexture;
  keyboardRoughTex: THREE.CanvasTexture;
  rainWindowBumpTex: THREE.CanvasTexture;
  rainWindowRoughTex: THREE.CanvasTexture;
  monsoonSkyTex: THREE.CanvasTexture;
  brushedMetalMap: THREE.CanvasTexture;
  brushedMetalRough: THREE.CanvasTexture;
  brushedMetalBump: THREE.CanvasTexture;
  ceilingGridMap: THREE.CanvasTexture;
  ceilingGridBump: THREE.CanvasTexture;
  disposeAll: () => void;
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAniso: number,
  repeat = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Primary 24" 16:9 Institutional SWIFT Messaging Interface (1024x576)
 * Authentic 2018 enterprise bank UI: dark slate-navy header bar + muted grey-bone ledger panels
 * (zero cyberpunk neon, zero Matrix black-green tropes).
 */
function createPrimarySwiftScreen(maxAniso: number): {
  tex: THREE.CanvasTexture;
  update: (state: Sc04FrameState) => void;
} {
  const w = 1024;
  const h = 576;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const tex = finalizeTex(canvas, true, maxAniso);

  let lastKey = '';

  const update = (state: Sc04FrameState) => {
    const key = `${state.dispatchedCount}-${state.traceAlertActive ? 1 : 0}-${state.clockSecondTick}-${state.frameIndex >= 72 ? 1 : 0}-${state.printerBusy > 0.1 ? 1 : 0}`;
    if (key === lastKey) return;
    lastKey = key;

    // 1. Muted institutional enterprise workspace background (matte cool grey-bone)
    ctx.fillStyle = '#c4cad1';
    ctx.fillRect(0, 0, w, h);

    // Subtle LCD matte edge vignette
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 90, w * 0.5, h * 0.5, w * 0.65);
    grad.addColorStop(0, 'rgba(255,255,255,0.06)');
    grad.addColorStop(1, 'rgba(18,24,34,0.14)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 2. Top Institutional Slate-Navy Header Bar
    ctx.fillStyle = '#182436';
    ctx.fillRect(0, 0, w, 58);
    ctx.fillStyle = '#2d405a';
    ctx.fillRect(0, 56, w, 2);

    ctx.fillStyle = '#e5e9ef';
    ctx.font = '600 18px "IBM Plex Mono", monospace';
    ctx.fillText('SWIFT INTERFACE // TERM TR-04 · COSMOS CO-OP BANK · PUNE', 24, 35);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#a9b8ca';
    ctx.font = '500 15px "IBM Plex Mono", monospace';
    ctx.fillText(`MON 13 AUG 2018 · ${state.istTime}`, w - 24, 34);
    ctx.textAlign = 'left';

    // 3. Sub-header / Session Ribbon
    ctx.fillStyle = '#d9dee4';
    ctx.fillRect(0, 58, w, 40);
    ctx.fillStyle = '#aeb6c0';
    ctx.fillRect(0, 97, w, 1);

    ctx.fillStyle = '#263242';
    ctx.font = '600 13px "IBM Plex Mono", monospace';
    ctx.fillText('BIC: COSBINBBXXX   |   CHANNEL: FIN-MT103   |   HSM TOKEN: HSM-04', 24, 83);

    const hsmActive = state.frameIndex >= 72;
    ctx.fillStyle = state.traceAlertActive
      ? '#b81f17'
      : hsmActive
        ? '#c9261c'
        : '#2b6a48';
    ctx.fillRect(w - 236, 67, 212, 22);
    ctx.fillStyle = '#f4f6f8';
    ctx.font = '600 12px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      state.traceAlertActive
        ? 'ALERT: TRACE ACTIVE'
        : hsmActive
          ? 'HSM SIGNING // AUTO'
          : 'HSM READY // IDLE',
      w - 130,
      82,
    );
    ctx.textAlign = 'left';

    // 4. Optional Restrained Vermilion Alert Banner (f210..288)
    let contentTop = 114;
    if (state.traceAlertActive) {
      ctx.fillStyle = '#b91f17';
      ctx.fillRect(24, 108, w - 48, 38);
      ctx.fillStyle = '#f8f5f0';
      ctx.font = '700 15px "IBM Plex Mono", monospace';
      ctx.fillText(
        'ALERT: UNAUTHORIZED WIRE — TRACE ACTIVE  |  15-MIN WINDOW  |  HANG SENG FREEZE INITIATED',
        38,
        132,
      );
      contentTop = 156;
    }

    // 5. Summary Ledger Strip (MT103 Type + Cumulative Value)
    ctx.fillStyle = '#e4e7ec';
    ctx.fillRect(24, contentTop, w - 48, 74);
    ctx.strokeStyle = '#9aa3af';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(24, contentTop, w - 48, 74);

    ctx.fillStyle = '#4e5a68';
    ctx.font = '600 12px "IBM Plex Mono", monospace';
    ctx.fillText('MESSAGE CLASS', 42, contentTop + 24);
    ctx.fillText('BENEFICIARY', 378, contentTop + 24);
    ctx.fillText('CUMULATIVE VALUE', w - 252, contentTop + 24);

    ctx.fillStyle = '#151f2d';
    ctx.font = '700 17px "IBM Plex Mono", monospace';
    ctx.fillText('TYPE: MT103 · CREDIT TRANSFER', 42, contentTop + 52);
    ctx.fillText('ALM TRADING LIMITED', 378, contentTop + 52);

    ctx.fillStyle = state.dispatchedCount > 0 ? '#b91f17' : '#1b2636';
    ctx.font = '700 22px "IBM Plex Mono", monospace';
    ctx.fillText(`INR ${state.cumulativeCrore.toFixed(2)} CR`, w - 252, contentTop + 54);

    // 6. Three Sequential MT103 Wire Queue Rows
    const tableTop = contentTop + 90;
    ctx.fillStyle = '#253347';
    ctx.fillRect(24, tableTop, w - 48, 32);
    ctx.fillStyle = '#d7dee7';
    ctx.font = '600 12px "IBM Plex Mono", monospace';
    ctx.fillText('ORDER', 38, tableTop + 20);
    ctx.fillText('BENEFICIARY & RECEIVING BANK', 152, tableTop + 20);
    ctx.fillText('VALUE', 625, tableTop + 20);
    ctx.fillText('DISPATCH STATUS', 755, tableTop + 20);

    const rowH = state.traceAlertActive ? 74 : 84;
    state.wireOrders.forEach((order, idx) => {
      const y = tableTop + 34 + idx * (rowH + 6);
      const isSent = order.status !== 'QUEUED';

      ctx.fillStyle = isSent ? '#e8dfdc' : '#e0e4e9';
      ctx.fillRect(24, y, w - 48, rowH);
      ctx.strokeStyle = isSent ? '#c98882' : '#adb5c0';
      ctx.lineWidth = 1;
      ctx.strokeRect(24, y, w - 48, rowH);

      ctx.fillStyle = isSent ? '#d6281e' : '#6c7a8c';
      ctx.fillRect(24, y, 5, rowH);

      ctx.fillStyle = '#16202e';
      ctx.font = '700 16px "IBM Plex Mono", monospace';
      ctx.fillText(order.id, 40, y + 30);
      ctx.fillStyle = '#536070';
      ctx.font = '500 12px "IBM Plex Mono", monospace';
      ctx.fillText(order.reference, 40, y + 52);

      ctx.fillStyle = '#141e2b';
      ctx.font = '700 16px "IBM Plex Mono", monospace';
      ctx.fillText(`BENEFICIARY: ${order.beneficiary}`, 152, y + 30);
      ctx.fillStyle = '#384658';
      ctx.font = '500 13px "IBM Plex Mono", monospace';
      ctx.fillText(`BANK: ${order.bank}`, 152, y + 54);

      ctx.fillStyle = '#16202e';
      ctx.font = '700 16px "IBM Plex Mono", monospace';
      ctx.fillText(`INR ${order.amountCrore.toFixed(2)} CR`, 616, y + 42);

      const badgeX = 755;
      const badgeY = y + (rowH - 32) / 2;
      const badgeW = 228;
      if (order.status === 'QUEUED') {
        ctx.fillStyle = '#c5ccd5';
        ctx.fillRect(badgeX, badgeY, badgeW, 32);
        ctx.strokeStyle = '#7e8997';
        ctx.strokeRect(badgeX, badgeY, badgeW, 32);
        ctx.fillStyle = '#2e3948';
      } else {
        ctx.fillStyle = '#d6281e';
        ctx.fillRect(badgeX, badgeY, badgeW, 32);
        ctx.fillStyle = '#f8f5f0';
      }
      ctx.font = '700 13px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        order.status === 'TRACE ACTIVE' ? 'UNAUTHORIZED · TRACE' : order.status,
        badgeX + badgeW / 2,
        badgeY + 21,
      );
      ctx.textAlign = 'left';
    });

    // 7. Bottom Footer Bar
    ctx.fillStyle = '#1d2838';
    ctx.fillRect(0, h - 32, w, 32);
    ctx.fillStyle = '#9aa8ba';
    ctx.font = '500 12px "IBM Plex Mono", monospace';
    ctx.fillText(
      `QUEUE: ${state.dispatchedCount}/3 DISPATCHED   |   PRINT SPOOLER: ${state.printerBusy > 0.1 ? 'PRINTING SLIP' : state.paperFeedProgress > 0.9 ? 'SLIP COMPLETE' : 'READY'}   |   OPERATOR: [UNATTENDED]`,
      24,
      h - 11,
    );

    tex.needsUpdate = true;
  };

  return { tex, update };
}

/**
 * Secondary 22" 16:9 Network / Queue Audit Log Monitor (768x432)
 */
function createSecondaryAuditScreen(maxAniso: number): {
  tex: THREE.CanvasTexture;
  update: (state: Sc04FrameState) => void;
} {
  const w = 768;
  const h = 432;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const tex = finalizeTex(canvas, true, maxAniso);

  let lastKey = '';

  const baseEntries = [
    '09:13:42  [SYS]  SWIFT ALLIANCE GATEWAY LINK UP (COSBINBB)',
    '09:13:48  [HSM]  USB SMART-CARD HSM-04 PRESENT · SLOT 01',
    '09:13:55  [AUD]  NOSTRO LEDGER POLL · IDLE',
    '09:14:00  [QUE]  BATCH #TR04-813 LOADED · 3x MT103 PENDING',
    '09:14:03  [HSM]  PKI SIGNATURE GENERATED · KEY #4401-A',
    '09:14:03  [FIN]  TX MSG 01/03 -> HASEHKHH (HANG SENG HK) · 4.64 CR',
    '09:14:04  [ACK]  FIN ACK RECEIVED · MIR 180813COSB00419',
    '09:14:05  [FIN]  TX MSG 02/03 -> HASEHKHH (HANG SENG HK) · 4.64 CR',
    '09:14:06  [ACK]  FIN ACK RECEIVED · MIR 180813COSB00420',
    '09:14:07  [FIN]  TX MSG 03/03 -> HASEHKHH (HANG SENG HK) · 4.64 CR',
    '09:14:08  [ACK]  FIN ACK RECEIVED · CUMULATIVE INR 13.92 CR',
    '09:14:08  [PRT]  DOT-MATRIX CONFIRMATION SLIP SPOOLED',
    '09:14:09  [SEC]  ANOMALY: ZERO DUAL-CONTROL CHECKER SESSION',
    '09:14:09  [TRC]  UNAUTHORIZED WIRE DETECTED · TRACE: 15 MIN',
    '09:14:10  [FRZ]  MT199 RECALL DISPATCHED -> HANG SENG BANK HK',
  ];

  const update = (state: Sc04FrameState) => {
    const visibleLines = Math.min(
      baseEntries.length,
      4 + Math.floor(state.auditLogScroll * 11) + (state.traceAlertActive ? 3 : 0),
    );
    const key = `${visibleLines}-${state.traceAlertActive ? 1 : 0}-${state.clockSecondTick}`;
    if (key === lastKey) return;
    lastKey = key;

    ctx.fillStyle = '#151a21';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#202833';
    ctx.fillRect(0, 0, w, 40);
    ctx.fillStyle = '#b9c2ce';
    ctx.font = '600 14px "IBM Plex Mono", monospace';
    ctx.fillText('SWIFT ALLIANCE // FIN AUDIT & QUEUE MONITOR [TERM TR-04]', 18, 25);

    ctx.fillStyle = '#323e4e';
    ctx.fillRect(0, 40, w, 1);

    let topY = 66;
    if (state.traceAlertActive) {
      ctx.fillStyle = '#a8221a';
      ctx.fillRect(16, 52, w - 32, 54);
      ctx.fillStyle = '#f5f2eb';
      ctx.font = '700 15px "IBM Plex Mono", monospace';
      ctx.fillText('UNAUTHORIZED WIRE DETECTED // TRACE: 15 MIN', 30, 74);
      ctx.font = '600 13px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#f2d4cf';
      ctx.fillText('HANG SENG BANK HK FREEZE INITIATED · CALL TREASURY DESK', 30, 96);
      topY = 128;
    }

    ctx.font = '500 13px "IBM Plex Mono", monospace';
    const startIdx = Math.max(0, visibleLines - (state.traceAlertActive ? 11 : 13));
    for (let i = startIdx; i < visibleLines; i++) {
      const line = baseEntries[i];
      const y = topY + (i - startIdx) * 24;
      if (line.includes('[SEC]') || line.includes('[TRC]') || line.includes('[FRZ]')) {
        ctx.fillStyle = '#e06b60';
      } else if (line.includes('[ACK]') || line.includes('[FIN]')) {
        ctx.fillStyle = '#d3cbbd';
      } else {
        ctx.fillStyle = '#8b96a4';
      }
      ctx.fillText(line, 20, y);
    }

    ctx.fillStyle = '#1d242e';
    ctx.fillRect(0, h - 28, w, 28);
    ctx.fillStyle = '#7e8a98';
    ctx.font = '500 11px "IBM Plex Mono", monospace';
    ctx.fillText(
      `LOG STREAM: LIVE   |   HASEHKHH ORDERS: ${state.dispatchedCount}/3   |   ${state.istTime}`,
      18,
      h - 10,
    );

    tex.needsUpdate = true;
  };

  return { tex, update };
}

/**
 * High-DPI Matte Bone Paper Dot-Matrix Wire Confirmation Slip (512x768)
 * Leading curl edge displays: MT103 DISPATCH // ALM TRADING LTD // HANG SENG HK // 3 ORDERS
 */
function createPaperSlipTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#eae3d5';
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 4000; i++) {
    const x = deterministicHash(i * 1.3) * w;
    const y = deterministicHash(i * 2.9) * h;
    const v = 214 + Math.floor(deterministicHash(i * 4.7) * 24);
    ctx.fillStyle = `rgba(${v},${v - 5},${v - 14},0.35)`;
    ctx.fillRect(x, y, 2, 1);
  }

  // Tractor-feed perforation holes along both margins
  ctx.fillStyle = '#b4ab9a';
  for (let y = 26; y < h - 16; y += 34) {
    ctx.beginPath();
    ctx.arc(18, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w - 18, y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#202328';
  ctx.font = '700 24px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('THE COSMOS CO-OP BANK LTD', w / 2, 66);
  ctx.font = '600 17px "IBM Plex Mono", monospace';
  ctx.fillText('TREASURY / SWIFT TERM TR-04 · PUNE', w / 2, 96);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#363b42';
  ctx.font = '600 16px "IBM Plex Mono", monospace';
  ctx.fillText('==========================================', 42, 128);

  // Hero Macro Readout (positioned on the front curling portion so CAM_02 sees it crisply!)
  ctx.fillStyle = '#181b20';
  ctx.font = '700 24px "IBM Plex Mono", monospace';
  ctx.fillText('MT103 DISPATCH CONFIRM', 46, 170);

  ctx.fillStyle = '#a82218';
  ctx.font = '700 21px "IBM Plex Mono", monospace';
  ctx.fillText('ALM TRADING LIMITED', 46, 208);

  ctx.fillStyle = '#1e2228';
  ctx.font = '700 19px "IBM Plex Mono", monospace';
  ctx.fillText('HANG SENG HK // 3 ORDERS', 46, 242);
  ctx.fillText('CUMULATIVE : INR 13.92 CR', 46, 276);

  ctx.fillStyle = '#40454c';
  ctx.font = '600 15px "IBM Plex Mono", monospace';
  ctx.fillText('------------------------------------------', 42, 310);

  const lines = [
    'DATE : 13-AUG-2018  09:14 IST',
    'BIC  : HASEHKHHXXX (HONG KONG)',
    'AUTH : HSM-04 PKI TOKEN',
    '------------------------------------------',
    '01/03  COSB18081300419   4.64 CR  ACK',
    '02/03  COSB18081300420   4.64 CR  ACK',
    '03/03  COSB18081300421   4.64 CR  ACK',
    '------------------------------------------',
    'TOTAL DEBIT  :  INR 13.92 CR',
    'STATUS       :  FIN SENT // ACK',
    'DUAL CHECKER :  [BYPASSED]',
    '==========================================',
  ];
  ctx.fillStyle = '#252930';
  ctx.font = '600 15px "IBM Plex Mono", monospace';
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, 44, 344 + idx * 32);
  });

  return finalizeTex(canvas, true, maxAniso);
}

/** Analogue Quartz Wall Clock Dial (512x512, crisp matte bone dial) */
function createClockDialTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;

  ctx.fillStyle = '#dad6cc';
  ctx.fillRect(0, 0, s, s);

  const rad = ctx.createRadialGradient(cx, cy, 40, cx, cy, s * 0.5);
  rad.addColorStop(0, '#e3dfd5');
  rad.addColorStop(0.85, '#d2cdc1');
  rad.addColorStop(1, '#b5afa1');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, s, s);

  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isHour = i % 5 === 0;
    const rOuter = 224;
    const rInner = isHour ? 196 : 210;
    ctx.strokeStyle = isHour ? '#1b1e23' : '#50555e';
    ctx.lineWidth = isHour ? 6 : 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rInner, cy + Math.sin(a) * rInner);
    ctx.lineTo(cx + Math.cos(a) * rOuter, cy + Math.sin(a) * rOuter);
    ctx.stroke();
  }

  ctx.fillStyle = '#181b20';
  ctx.font = '700 38px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let n = 1; n <= 12; n++) {
    const a = (n / 12) * Math.PI * 2 - Math.PI / 2;
    const r = 162;
    ctx.fillText(String(n), cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }

  ctx.fillStyle = '#4f555f';
  ctx.font = '600 15px "IBM Plex Mono", monospace';
  ctx.fillText('AJANTA QUARTZ', cx, cy - 66);
  ctx.font = '500 12px "IBM Plex Mono", monospace';
  ctx.fillText('IST · PUNE', cx, cy + 74);

  return finalizeTex(c, true, maxAniso);
}

/** Acrylic Wall Placard: TREASURY & FOREX // RESTRICTED ACCESS — SWIFT TERMINAL */
function createWallPlacardTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 768;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#19202a';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#5c6675';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.fillStyle = '#b42b21';
  ctx.fillRect(26, 26, 8, h - 52);

  ctx.fillStyle = '#dce2ea';
  ctx.font = '700 32px "IBM Plex Mono", monospace';
  ctx.fillText('TREASURY & FOREX', 58, 92);

  ctx.fillStyle = '#9aa5b5';
  ctx.font = '600 21px "IBM Plex Mono", monospace';
  ctx.fillText('RESTRICTED ACCESS — SWIFT TERMINAL', 58, 140);

  ctx.fillStyle = '#6f7b8c';
  ctx.font = '500 15px "IBM Plex Mono", monospace';
  ctx.fillText('DUAL-CONTROL HSM AUTHORIZATION MANDATORY  |  CABIN TR-04', 58, 194);

  return finalizeTex(c, true, maxAniso);
}

/** Manila Kraft Register File Cover: FOREX / SWIFT LOG */
function createKraftFolderTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 640;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#a4875e';
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 6000; i++) {
    const x = deterministicHash(i * 1.9) * w;
    const y = deterministicHash(i * 3.7) * h;
    const dark = deterministicHash(i * 5.1) > 0.5;
    ctx.fillStyle = dark ? 'rgba(65,48,26,0.12)' : 'rgba(218,195,155,0.12)';
    ctx.fillRect(x, y, 3, 1);
  }

  ctx.fillStyle = '#3a332a';
  ctx.fillRect(0, 0, 44, h);

  ctx.fillStyle = '#ddd4c2';
  ctx.fillRect(92, 130, 356, 224);
  ctx.strokeStyle = '#3a352d';
  ctx.lineWidth = 3;
  ctx.strokeRect(98, 136, 344, 212);

  ctx.fillStyle = '#1b1d20';
  ctx.font = '700 28px "IBM Plex Mono", monospace';
  ctx.fillText('FOREX / SWIFT LOG', 124, 198);

  ctx.fillStyle = '#3e4249';
  ctx.font = '600 17px "IBM Plex Mono", monospace';
  ctx.fillText('MT103 DISPATCH REGISTER', 124, 238);
  ctx.fillText('TERM TR-04 · PUNE HQ', 124, 272);

  ctx.save();
  ctx.translate(310, 315);
  ctx.rotate(-0.12);
  ctx.strokeStyle = 'rgba(168,36,28,0.78)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(-92, -20, 184, 38);
  ctx.fillStyle = 'rgba(168,36,28,0.82)';
  ctx.font = '700 16px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CONFIDENTIAL', 0, 5);
  ctx.restore();

  return finalizeTex(c, true, maxAniso);
}

/** Desk Nameplate: SWIFT TERMINAL TR-04 */
function createDeskNameplateTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#161a20';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#a4894d';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  ctx.fillStyle = '#dfd6c2';
  ctx.font = '700 28px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SWIFT TERMINAL TR-04', w / 2, 58);

  ctx.fillStyle = '#b49a60';
  ctx.font = '600 16px "IBM Plex Mono", monospace';
  ctx.fillText('TREASURY & FOREX OPS · PUNE', w / 2, 94);

  return finalizeTex(c, true, maxAniso);
}

/** Physical USB HSM Token Top Engraving */
function createUsbTokenTopTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#20242c';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#3b424f';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 24, w - 36, h - 48);

  ctx.fillStyle = '#c8cfd8';
  ctx.font = '700 28px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SWIFT PKI', w / 2, 165);

  ctx.fillStyle = '#8b95a4';
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.fillText('HSM-04', w / 2, 210);

  ctx.fillStyle = '#606978';
  ctx.font = '500 14px "IBM Plex Mono", monospace';
  ctx.fillText('SAFE-NET // FIPS 140-2', w / 2, 340);

  return finalizeTex(c, true, maxAniso);
}

/** Cisco/Avaya Desk Phone Monochrome LCD */
function createPhoneLcdTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 384;
  const h = 192;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#4c5e63';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#3a4a4e';
  ctx.fillRect(0, 0, w, 40);

  ctx.fillStyle = '#c9dad6';
  ctx.font = '700 22px "IBM Plex Mono", monospace';
  ctx.fillText('09:14  MON 13 AUG', 18, 28);

  ctx.fillStyle = '#182224';
  ctx.font = '700 24px "IBM Plex Mono", monospace';
  ctx.fillText('EXT 4402 · TREASURY', 18, 86);
  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.fillText('LINE 1: SWIFT DESK', 18, 124);
  ctx.fillText('LINE 2: FOREX HOTLINE', 18, 156);

  return finalizeTex(c, true, maxAniso);
}

/** Matte-Black Office Keyboard Keycaps + Subtle Finger-Oil Roughness Sheen on Center Keys */
function createKeyboardMaps(maxAniso: number): {
  map: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 384;
  const cM = document.createElement('canvas');
  const cR = document.createElement('canvas');
  cM.width = cR.width = w;
  cM.height = cR.height = h;
  const ctxM = cM.getContext('2d')!;
  const ctxR = cR.getContext('2d')!;

  ctxM.fillStyle = '#111419';
  ctxM.fillRect(0, 0, w, h);
  ctxR.fillStyle = '#b8b8b8';
  ctxR.fillRect(0, 0, w, h);

  const rows = 5;
  const cols = 15;
  const padX = 24;
  const padY = 26;
  const keyW = (w - padX * 2) / cols;
  const keyH = (h - padY * 2) / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 4 && c >= 4 && c <= 8) {
        if (c > 4) continue;
        const x = padX + c * keyW + 3;
        const y = padY + r * keyH + 4;
        const sw = keyW * 5 - 6;
        const sh = keyH - 8;
        ctxM.fillStyle = '#1c2028';
        ctxM.fillRect(x, y, sw, sh);
        ctxM.strokeStyle = '#090b0e';
        ctxM.lineWidth = 2;
        ctxM.strokeRect(x, y, sw, sh);
        ctxR.fillStyle = '#626262';
        ctxR.fillRect(x + sw * 0.25, y + 6, sw * 0.5, sh - 12);
        continue;
      }

      const x = padX + c * keyW + 3;
      const y = padY + r * keyH + 4;
      const kw = keyW - 6;
      const kh = keyH - 8;
      ctxM.fillStyle = '#1c2027';
      ctxM.fillRect(x, y, kw, kh);
      ctxM.strokeStyle = '#090b0f';
      ctxM.lineWidth = 2;
      ctxM.strokeRect(x, y, kw, kh);

      ctxM.fillStyle = '#5c6472';
      ctxM.fillRect(x + 8, y + 9, 10, 4);

      const isHomeCluster = r >= 1 && r <= 3 && c >= 2 && c <= 10;
      ctxR.fillStyle = isHomeCluster ? '#747474' : '#a8a8a8';
      ctxR.fillRect(x + 4, y + 4, kw - 8, kh - 8);
    }
  }

  return {
    map: finalizeTex(cM, true, maxAniso),
    rough: finalizeTex(cR, false, maxAniso),
  };
}

/** Wet Monsoon Window Raindrop Bump + Roughness Maps */
function createRainWindowMaps(maxAniso: number): {
  bump: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
} {
  const s = 512;
  const cB = document.createElement('canvas');
  const cR = document.createElement('canvas');
  cB.width = cR.width = s;
  cB.height = cR.height = s;
  const ctxB = cB.getContext('2d')!;
  const ctxR = cR.getContext('2d')!;

  ctxB.fillStyle = '#787878';
  ctxB.fillRect(0, 0, s, s);
  ctxR.fillStyle = '#4c4c4c';
  ctxR.fillRect(0, 0, s, s);

  for (let i = 0; i < 420; i++) {
    const x = deterministicHash(i * 1.7) * s;
    const y = deterministicHash(i * 3.1) * s;
    const r = 1.5 + deterministicHash(i * 5.3) * 4.5;
    const streak = deterministicHash(i * 7.1) > 0.72 ? 22 + deterministicHash(i * 8.9) * 58 : 0;

    if (streak > 0) {
      ctxB.strokeStyle = 'rgba(215,215,215,0.45)';
      ctxB.lineWidth = Math.max(1.2, r * 0.45);
      ctxB.beginPath();
      ctxB.moveTo(x, y - streak);
      ctxB.lineTo(x + (deterministicHash(i * 9.3) - 0.5) * 4, y);
      ctxB.stroke();

      ctxR.strokeStyle = 'rgba(18,18,18,0.75)';
      ctxR.lineWidth = Math.max(2, r * 0.7);
      ctxR.beginPath();
      ctxR.moveTo(x, y - streak);
      ctxR.lineTo(x, y);
      ctxR.stroke();
    }

    const gB = ctxB.createRadialGradient(x, y, 0, x, y, r);
    gB.addColorStop(0, '#f0f0f0');
    gB.addColorStop(1, 'rgba(120,120,120,0)');
    ctxB.fillStyle = gB;
    ctxB.beginPath();
    ctxB.arc(x, y, r, 0, Math.PI * 2);
    ctxB.fill();

    ctxR.fillStyle = '#121212';
    ctxR.beginPath();
    ctxR.arc(x, y, r * 0.9, 0, Math.PI * 2);
    ctxR.fill();
  }

  return {
    bump: finalizeTex(cB, false, maxAniso, true),
    rough: finalizeTex(cR, false, maxAniso, true),
  };
}

/** Cool Overcast Pune Monsoon Dawn Sky + Defocused Exterior City Silhouette Backdrop */
function createMonsoonSkyBackdrop(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#4d6580');
  g.addColorStop(0.45, '#728ca8');
  g.addColorStop(0.76, '#8ea4bc');
  g.addColorStop(1, '#324050');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 18; i++) {
    const y = deterministicHash(i * 2.1) * h * 0.65;
    const bandH = 26 + deterministicHash(i * 4.3) * 44;
    ctx.fillStyle = `rgba(182, 204, 224, ${0.06 + deterministicHash(i * 6.7) * 0.08})`;
    ctx.fillRect(0, y, w, bandH);
  }

  ctx.fillStyle = 'rgba(28, 38, 50, 0.58)';
  ctx.fillRect(0, h * 0.72, w, h * 0.28);
  ctx.fillRect(42, h * 0.56, 130, h * 0.2);
  ctx.fillRect(280, h * 0.60, 175, h * 0.16);

  return finalizeTex(c, true, maxAniso);
}

/** Anisotropic Brushed Aluminum / Steel Procedural Fallback Maps */
function createBrushedMetalMaps(maxAniso: number): {
  map: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const s = 512;
  const cM = document.createElement('canvas');
  const cR = document.createElement('canvas');
  const cB = document.createElement('canvas');
  cM.width = cR.width = cB.width = s;
  cM.height = cR.height = cB.height = s;
  const ctxM = cM.getContext('2d')!;
  const ctxR = cR.getContext('2d')!;
  const ctxB = cB.getContext('2d')!;

  ctxM.fillStyle = '#7c8490';
  ctxM.fillRect(0, 0, s, s);
  ctxR.fillStyle = '#5c5c5c';
  ctxR.fillRect(0, 0, s, s);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, s, s);

  for (let i = 0; i < 1100; i++) {
    const y = Math.floor(deterministicHash(i * 1.9) * s);
    const v = 104 + Math.floor(deterministicHash(i * 3.7) * 42);
    const r = 68 + Math.floor(deterministicHash(i * 5.9) * 52);
    const b = 112 + Math.floor(deterministicHash(i * 7.3) * 32);
    ctxM.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
    ctxM.fillRect(0, y, s, 1);
    ctxR.fillStyle = `rgb(${r},${r},${r})`;
    ctxR.fillRect(0, y, s, 1);
    ctxB.fillStyle = `rgb(${b},${b},${b})`;
    ctxB.fillRect(0, y, s, 1);
  }

  return {
    map: finalizeTex(cM, true, maxAniso, true),
    rough: finalizeTex(cR, false, maxAniso, true),
    bump: finalizeTex(cB, false, maxAniso, true),
  };
}

/** Suspended Office Acoustic Tile Grid */
function createCeilingGridMaps(maxAniso: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const s = 512;
  const cM = document.createElement('canvas');
  const cB = document.createElement('canvas');
  cM.width = cB.width = s;
  cM.height = cB.height = s;
  const ctxM = cM.getContext('2d')!;
  const ctxB = cB.getContext('2d')!;

  ctxM.fillStyle = '#464d56';
  ctxM.fillRect(0, 0, s, s);
  ctxB.fillStyle = '#8a8a8a';
  ctxB.fillRect(0, 0, s, s);

  for (let i = 0; i < 3200; i++) {
    const x = deterministicHash(i * 1.7) * s;
    const y = deterministicHash(i * 3.3) * s;
    ctxM.fillStyle = 'rgba(20,24,30,0.22)';
    ctxM.fillRect(x, y, 2, 2);
    ctxB.fillStyle = '#525252';
    ctxB.fillRect(x, y, 2, 2);
  }

  ctxM.strokeStyle = '#606874';
  ctxM.lineWidth = 8;
  ctxM.strokeRect(4, 4, s - 8, s - 8);
  ctxB.strokeStyle = '#d4d4d4';
  ctxB.lineWidth = 8;
  ctxB.strokeRect(4, 4, s - 8, s - 8);

  return {
    map: finalizeTex(cM, true, maxAniso, true),
    bump: finalizeTex(cB, false, maxAniso, true),
  };
}

export function createSc04Textures(maxAniso: number): Sc04Textures {
  const primary = createPrimarySwiftScreen(maxAniso);
  const secondary = createSecondaryAuditScreen(maxAniso);
  const paperSlipTex = createPaperSlipTexture(maxAniso);
  const clockDialTex = createClockDialTexture(maxAniso);
  const wallPlacardTex = createWallPlacardTexture(maxAniso);
  const kraftFolderTex = createKraftFolderTexture(maxAniso);
  const deskNameplateTex = createDeskNameplateTexture(maxAniso);
  const usbTokenTopTex = createUsbTokenTopTexture(maxAniso);
  const phoneLcdTex = createPhoneLcdTexture(maxAniso);
  const kb = createKeyboardMaps(maxAniso);
  const rain = createRainWindowMaps(maxAniso);
  const monsoonSkyTex = createMonsoonSkyBackdrop(maxAniso);
  const metal = createBrushedMetalMaps(maxAniso);
  const ceiling = createCeilingGridMaps(maxAniso);

  const all: THREE.Texture[] = [
    primary.tex,
    secondary.tex,
    paperSlipTex,
    clockDialTex,
    wallPlacardTex,
    kraftFolderTex,
    deskNameplateTex,
    usbTokenTopTex,
    phoneLcdTex,
    kb.map,
    kb.rough,
    rain.bump,
    rain.rough,
    monsoonSkyTex,
    metal.map,
    metal.rough,
    metal.bump,
    ceiling.map,
    ceiling.bump,
  ];

  return {
    primarySwiftTex: primary.tex,
    updatePrimarySwift: primary.update,
    secondaryAuditTex: secondary.tex,
    updateSecondaryAudit: secondary.update,
    paperSlipTex,
    clockDialTex,
    wallPlacardTex,
    kraftFolderTex,
    deskNameplateTex,
    usbTokenTopTex,
    phoneLcdTex,
    keyboardTopTex: kb.map,
    keyboardRoughTex: kb.rough,
    rainWindowBumpTex: rain.bump,
    rainWindowRoughTex: rain.rough,
    monsoonSkyTex,
    brushedMetalMap: metal.map,
    brushedMetalRough: metal.rough,
    brushedMetalBump: metal.bump,
    ceilingGridMap: ceiling.map,
    ceilingGridBump: ceiling.bump,
    disposeAll: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
