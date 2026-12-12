import * as THREE from 'three';
import { deterministicHash, type Sc03FrameState } from './timeline';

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

/**
 * Crisp 1024x768 AIX 7.1 Banking Payment Switch Diagnostic Console (KVM 1U LCD)
 * Dark monochrome substrate (#0B0E12), bone-grey monospace (#C8C4B8),
 * muted green (#2E8B57) healthy sync, single Stamp Vermilion (#E82418) intercept beat.
 * ZERO hacker skulls, ZERO Matrix rain — pure realistic enterprise ISO-8583 stdout.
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

  let lastKey = '';

  const draw = (state: Sc03FrameState) => {
    const severed = !state.cbsAlive;
    const key = `${state.kvmPhase}|${state.kvmScrollTick}|${severed ? 1 : 0}|${Math.round(state.cbsPktPerSec)}`;
    if (key === lastKey) return;
    lastKey = key;

    // Deep dark monochrome LCD substrate (zero washed-out grey)
    ctx.fillStyle = '#090c10';
    ctx.fillRect(0, 0, 1024, 768);

    // Subtle LCD matte border recess
    ctx.strokeStyle = '#1b222c';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 1004, 748);

    // Top enterprise AIX status bar
    ctx.fillStyle = '#121821';
    ctx.fillRect(14, 14, 996, 68);
    ctx.fillStyle = severed ? '#e82418' : '#2e8b57';
    ctx.fillRect(14, 80, 996, 3);

    ctx.font = 'bold 26px "Courier New", Consolas, monospace';
    ctx.fillStyle = '#d4d0c5';
    ctx.fillText('AIX 7.1 // ATM_SW_PROD  [HOST: CB-AIX-SW01]', 34, 56);

    ctx.font = 'bold 22px "Courier New", Consolas, monospace';
    ctx.fillStyle = severed ? '#e82418' : '#35a667';
    ctx.textAlign = 'right';
    ctx.fillText(
      severed ? 'CBS_LINK: DOWN' : 'CBS_LINK: UP',
      988,
      56,
    );
    ctx.textAlign = 'left';

    // Telemetry sub-header strip
    ctx.fillStyle = '#0d1218';
    ctx.fillRect(14, 86, 996, 52);
    ctx.font = '20px "Courier New", Consolas, monospace';
    ctx.fillStyle = '#8b95a5';
    ctx.fillText(`IST ${state.istTime.replace(' IST', '')}`, 34, 120);
    ctx.fillText(`SFP-24 CBS: ${state.cbsPktPerSec.toFixed(2)} PKT/S`, 270, 120);
    ctx.fillStyle = state.kvmPhase === 'flood' ? '#e82418' : '#a8b2bf';
    ctx.fillText(`OUTBOUND: ${String(state.approvalsPerSec).padStart(3, '0')} TX/S`, 680, 120);

    // Horizontal hairline separator
    ctx.fillStyle = '#1d2633';
    ctx.fillRect(28, 148, 968, 2);

    // Primary stdout body
    let y = 194;
    const lineH = 38;

    const normalLines = [
      { t: 'ISO-8583 MTI 0200 -> ROUTE: CBS_LEDGER [SFP-24]', c: '#c8c4b8' },
      { t: 'CBS_CHECK [PIN / BAL / LIMIT] -> RESP: 00 [OK]', c: '#35a667' },
      { t: 'ISO-8583 MTI 0200 -> PAN 4591****8812 | ACQ: NPCI', c: '#a4abb6' },
      { t: 'CBS_CHECK [PIN / BAL / LIMIT] -> RESP: 00 [OK]', c: '#35a667' },
      { t: 'ISO-8583 MTI 0200 -> ROUTE: CBS_LEDGER [SFP-24]', c: '#c8c4b8' },
      { t: 'CBS_CHECK [DAILY_CAP: 25000 INR] -> RESP: 00', c: '#35a667' },
      { t: 'ISO-8583 MTI 0200 -> PAN 5126****3304 | ACQ: VISA', c: '#a4abb6' },
      { t: 'CBS_CHECK [PIN / BAL / LIMIT] -> RESP: 00 [OK]', c: '#35a667' },
    ];

    if (state.kvmPhase === 'normal') {
      ctx.font = '24px "Courier New", Consolas, monospace';
      for (let i = 0; i < 12; i++) {
        const idx = (i + state.kvmScrollTick) % normalLines.length;
        const entry = normalLines[idx];
        const seq = String(40120 + state.kvmScrollTick * 3 + i).padStart(6, '0');
        ctx.fillStyle = '#5c6675';
        ctx.fillText(`[${seq}]`, 34, y);
        ctx.fillStyle = entry.c;
        ctx.fillText(entry.t, 162, y);
        y += lineH;
      }
    } else if (state.kvmPhase === 'hijack') {
      // Preceding 3 normal lines
      ctx.font = '23px "Courier New", Consolas, monospace';
      for (let i = 0; i < 3; i++) {
        const entry = normalLines[i];
        ctx.fillStyle = '#525b68';
        ctx.fillText(`[4014${i}]`, 34, y);
        ctx.fillStyle = '#8b9099';
        ctx.fillText(entry.t, 156, y);
        y += 36;
      }

      y += 14;
      // Sharp Stamp Vermilion (#E82418) process-injection interrupt box
      ctx.fillStyle = 'rgba(232, 36, 24, 0.14)';
      ctx.fillRect(28, y - 34, 968, 174);
      ctx.strokeStyle = '#e82418';
      ctx.lineWidth = 3;
      ctx.strokeRect(28, y - 34, 968, 174);

      ctx.font = 'bold 28px "Courier New", Consolas, monospace';
      ctx.fillStyle = '#ff3b30';
      ctx.fillText('[WARN] PROXY_SW_01 // FASTCash HOOK ACTIVE', 48, y + 6);

      ctx.font = 'bold 26px "Courier New", Consolas, monospace';
      ctx.fillStyle = '#ece6da';
      ctx.fillText('FUNC: GenerateResponse* [ISO-8583]', 48, y + 54);

      ctx.font = 'bold 26px "Courier New", Consolas, monospace';
      ctx.fillStyle = severed ? '#ff3b30' : '#d6993a';
      ctx.fillText(
        severed
          ? 'CBS_UPLINK: SEVERED (0.00 PKT/S)'
          : 'CBS_UPLINK: DETACHING ROUTE [SFP-24]...',
        48,
        y + 102,
      );

      y += 186;
      ctx.font = '23px "Courier New", Consolas, monospace';
      ctx.fillStyle = '#c8c4b8';
      ctx.fillText('> HOOKED LIB: /opt/switch/lib/iso8583_core.so', 34, y);
      y += 38;
      ctx.fillStyle = severed ? '#e82418' : '#b89f68';
      ctx.fillText(
        severed
          ? '> ROUTE TABLE: 0200 -> LOCAL_STUB [DE39=00 FORCED]'
          : '> SUSPENDING CBS_LEDGER FORWARDING QUEUE...',
        34,
        y,
      );
      y += 38;
      ctx.fillStyle = '#8b95a5';
      ctx.fillText('> STANDBY VALIDATION: BYPASSED // PID 11842', 34, y);
    } else {
      // FLOOD BEAT (f156..288): Compact crimson hook header + rapid scrolling DE39: 00 [APPROVED] stdout
      ctx.fillStyle = 'rgba(232, 36, 24, 0.16)';
      ctx.fillRect(28, 162, 968, 114);
      ctx.strokeStyle = '#e82418';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(28, 162, 968, 114);

      ctx.font = 'bold 25px "Courier New", Consolas, monospace';
      ctx.fillStyle = '#ff3b30';
      ctx.fillText('[WARN] PROXY_SW_01 // FASTCash HOOK ACTIVE', 46, 198);
      ctx.font = 'bold 23px "Courier New", Consolas, monospace';
      ctx.fillStyle = '#ece6da';
      ctx.fillText('FUNC: GenerateResponse*  |  CBS_UPLINK: SEVERED (0.00 PKT/S)', 46, 242);

      y = 314;
      ctx.font = 'bold 23px "Courier New", Consolas, monospace';
      const nodes = ['VISA-HK', 'VISA-CA', 'NPCI-IN', 'VISA-UK', 'VISA-AE', 'NPCI-PN'];
      for (let i = 0; i < 10; i++) {
        const rowId = state.kvmScrollTick + i;
        const rrn = String(82231500 + rowId * 7).slice(-6);
        const node = nodes[rowId % nodes.length];
        const isLatest = i >= 8;

        ctx.fillStyle = isLatest ? '#ece6da' : '#b4b9c2';
        ctx.fillText(`MTI 0210 | DE39: `, 34, y);
        ctx.fillStyle = '#ff3b30';
        ctx.fillText(`00 [APPROVED]`, 262, y);
        ctx.fillStyle = isLatest ? '#d8d3c8' : '#8b95a5';
        ctx.fillText(` | CBS: BYPASSED`, 458, y);
        ctx.fillStyle = '#6c7687';
        ctx.fillText(`[${node} #${rrn}]`, 714, y);
        y += 39;
      }
    }

    // Bottom status footer
    ctx.fillStyle = '#11161e';
    ctx.fillRect(14, 712, 996, 42);
    ctx.font = '18px "Courier New", Consolas, monospace';
    ctx.fillStyle = '#6f7989';
    ctx.fillText('KVM PORT 01: SYS-01 AIX SWITCH   |   CONSOLE: /dev/tty0   |   9600-8N1', 34, 739);

    texture.needsUpdate = true;
  };

  return { texture, update: draw };
}

/** Riveted brushed-brass / dark-anodized enterprise rack asset tag plate */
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

  // Dark anodized aluminum plate with fine horizontal grain
  const bg = ctx.createLinearGradient(0, 0, 1024, 160);
  bg.addColorStop(0, '#1e2228');
  bg.addColorStop(0.5, '#272c34');
  bg.addColorStop(1, '#1a1e24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 160);

  for (let y = 0; y < 160; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, 1024, 1);
  }

  // Machined brass/steel border bevel
  ctx.strokeStyle = '#8b7a52';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 1008, 144);

  // Accent index stripe on left
  ctx.fillStyle = accentHex;
  ctx.fillRect(24, 24, 14, 112);

  // Corner steel rivets
  const rivets = [
    [38, 32],
    [986, 32],
    [38, 128],
    [986, 128],
  ];
  for (const [rx, ry] of rivets) {
    ctx.beginPath();
    ctx.arc(rx, ry, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#585f6b';
    ctx.fill();
    ctx.strokeStyle = '#111418';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.font = 'bold 42px "Courier New", Consolas, monospace';
  ctx.fillStyle = '#e2dccd';
  ctx.fillText(code, 68, 76);

  ctx.font = 'bold 28px "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = '#a89d84';
  ctx.fillText(subtitle, 68, 124);

  return finalizeTex(canvas, true, maxAniso);
}

/** Engraved metal port strip directly beneath Rack A's 24-port switch */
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

  // Left zone: Ports 01-20 (EXT NETWORK // VISA · NPCI)
  ctx.fillStyle = '#252b34';
  ctx.fillRect(16, 16, 730, 96);
  ctx.strokeStyle = '#6c7585';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, 730, 96);

  ctx.font = 'bold 24px "Courier New", Consolas, monospace';
  ctx.fillStyle = '#c8c4b8';
  ctx.fillText('PORTS 01–20  //  EXT NETWORK : VISA · NPCI', 36, 58);

  ctx.font = '18px "Courier New", Consolas, monospace';
  ctx.fillStyle = '#8b94a3';
  for (let i = 1; i <= 20; i += 2) {
    const x = 38 + ((i - 1) / 20) * 695;
    ctx.fillText(String(i).padStart(2, '0'), x, 96);
  }

  // Right zone: Port SFP-24 (CBS LEDGER UPLINK) with high-contrast amber-yellow industrial label
  ctx.fillStyle = '#2d2618';
  ctx.fillRect(764, 16, 244, 96);
  ctx.strokeStyle = '#d4a62a';
  ctx.lineWidth = 3;
  ctx.strokeRect(764, 16, 244, 96);

  ctx.font = 'bold 22px "Courier New", Consolas, monospace';
  ctx.fillStyle = '#f0cb5c';
  ctx.fillText('SFP-24', 782, 52);
  ctx.font = 'bold 20px "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = '#e8e2d5';
  ctx.fillText('CBS LEDGER UPLINK', 782, 92);

  return finalizeTex(canvas, true, maxAniso);
}

/** Rack B recessed CBS Telemetry Strip nameplate */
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

  // Port IN-01 callout on left side (matching the gap side!)
  ctx.fillStyle = '#242015';
  ctx.fillRect(18, 18, 224, 92);
  ctx.strokeStyle = '#c49828';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(18, 18, 224, 92);

  ctx.font = 'bold 22px "Courier New", Consolas, monospace';
  ctx.fillStyle = '#e5bf52';
  ctx.fillText('PORT IN-01', 34, 54);
  ctx.font = '18px "Courier New", Consolas, monospace';
  ctx.fillStyle = '#c8c4b8';
  ctx.fillText('SW-01 TRUNK', 34, 90);

  ctx.font = 'bold 30px "Courier New", Consolas, monospace';
  ctx.fillStyle = '#d4d0c5';
  ctx.fillText('CBS LEDGER // AUTH ENGINE', 274, 58);

  ctx.font = '20px "Courier New", Consolas, monospace';
  ctx.fillStyle = '#7e8896';
  ctx.fillText('PIN · BALANCE · DAILY LIMIT VALIDATOR  [NODE-B]', 274, 98);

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

/** Authentic Indian Bank Server Room FM-200 Clean-Agent Fire Suppression Placard */
function createFm200SignTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d6d1c6';
  ctx.fillRect(0, 0, 512, 256);

  // Industrial muted crimson header band
  ctx.fillStyle = '#9c221d';
  ctx.fillRect(12, 12, 488, 74);

  ctx.font = 'bold 34px "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = '#efeae0';
  ctx.textAlign = 'center';
  ctx.fillText('CAUTION · FM-200 ZONE', 256, 61);

  ctx.font = 'bold 22px "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = '#1b1f25';
  ctx.fillText('CLEAN AGENT FIRE SUPPRESSION', 256, 128);
  ctx.font = '18px "Courier New", Consolas, monospace';
  ctx.fillStyle = '#363c46';
  ctx.fillText('VACATE COLD AISLE IMMEDIATELY ON ALARM', 256, 168);
  ctx.fillText('COSMOS BANK DC-01 · PUNE DATA CENTER', 256, 212);

  ctx.strokeStyle = '#22262e';
  ctx.lineWidth = 5;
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
    'SYS-01 // ATM PAYMENT SWITCH',
    'IBM POWER · AIX 7.1 HOST  |  COSMOS BANK DC-01',
    '#b89246',
    maxAniso,
  );
  const assetTagRackB = createAssetTagTexture(
    'SYS-02 // CORE BANKING (CBS)',
    'LEDGER & AUTH ENGINE  |  PRIMARY NODE-B',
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
