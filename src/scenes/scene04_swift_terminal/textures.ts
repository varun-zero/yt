import * as THREE from 'three';
import { BASE_WIRE_ORDERS, deterministicHash, type Sc04FrameState } from './timeline';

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

/** Windows 7-era system UI font stack and printer/terminal monospace stack. */
const UI_FONT = '"Segoe UI", Tahoma, Arial, sans-serif';
const MONO_FONT = '"Courier New", Courier, "Lucida Console", monospace';

/**
 * Draws text at (x, y) and, if it is wider than maxW, compresses it horizontally so it fits.
 * Honours the current ctx.textAlign (scaling is applied about the anchor point).
 */
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
): void {
  const width = ctx.measureText(text).width;
  if (width <= maxW || width <= 0) {
    ctx.fillText(text, x, y);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(maxW / width, 1);
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

/** Formats an INR crore figure as Indian-grouped rupees, e.g. 4.64 -> "4,64,00,000.00". */
function formatInrFromCrore(crore: number): string {
  const rupees = Math.round(crore * 1e7);
  const s = String(rupees);
  if (s.length <= 3) return `${s}.00`;
  const last3 = s.slice(-3);
  let rest = s.slice(0, -3);
  const groups: string[] = [];
  while (rest.length > 2) {
    groups.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest.length > 0) groups.unshift(rest);
  return `${groups.join(',')},${last3}.00`;
}

/** SWIFT FIN amount syntax (comma decimal, no grouping), e.g. 4.64 crore -> "46400000,". */
function finAmountFromCrore(crore: number): string {
  return `${Math.round(crore * 1e7)},`;
}

/** 16-character sender's references (field :20:) for the three outgoing MT103s and the MT192 recall. */
const MT103_REFS = ['COSB180813FX0419', 'COSB180813FX0420', 'COSB180813FX0421'];
const MT103_SUFFIXES = ['180813000412', '180813000413', '180813000414'];
const MT103_ISNS = ['000123', '000124', '000125'];
const MT192_REF = 'COSB180813RC0001';
const MT192_SUFFIX = '180813000431';
const MT192_ISN = '000126';
/** Frame at which the MT192 recall request receives its network ACK (trace beat starts at f210). */
const MT192_ACK_FRAME = 252;

const ORDERING_ACCOUNT = '/00120100004417';
const BENEFICIARY_ACCOUNT = '/787-482915-883';

/** Windows 7 Basic-style window chrome: title bar + caption buttons. */
function drawWindowChrome(
  ctx: CanvasRenderingContext2D,
  w: number,
  title: string,
  barH: number,
): void {
  const g = ctx.createLinearGradient(0, 0, 0, barH);
  g.addColorStop(0, '#dbe5f1');
  g.addColorStop(1, '#c9d7e8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, barH);
  ctx.fillStyle = '#9fb1c8';
  ctx.fillRect(0, barH - 1, w, 1);

  // Small application icon
  ctx.fillStyle = '#2f5c8f';
  ctx.fillRect(9, Math.round(barH / 2) - 7, 14, 14);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(12, Math.round(barH / 2) - 3, 8, 2);
  ctx.fillRect(12, Math.round(barH / 2) + 1, 8, 2);

  ctx.fillStyle = '#1e1e1e';
  ctx.font = `400 ${Math.round(barH * 0.5)}px ${UI_FONT}`;
  ctx.textBaseline = 'middle';
  fitText(ctx, title, 30, barH / 2 + 1, w - 170);

  // Minimise / maximise / close caption buttons
  const bw = Math.round(barH * 1.3);
  const bh = barH - 9;
  const by = 3;
  const labels = ['–', '□', '×'];
  for (let i = 0; i < 3; i++) {
    const bx = w - 6 - (3 - i) * (bw + 1);
    ctx.fillStyle = i === 2 ? '#c75050' : '#e6ecf4';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = i === 2 ? '#8f3030' : '#8ea1b9';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    ctx.fillStyle = i === 2 ? '#ffffff' : '#2a2a2a';
    ctx.font = `700 ${Math.round(bh * 0.7)}px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(labels[i], bx + bw / 2, by + bh / 2 + 1);
    ctx.textAlign = 'left';
  }
  ctx.textBaseline = 'alphabetic';
}

/**
 * Primary 24" 16:9 SWIFT Alliance Access workstation (1024x576):
 * "Message File" list of the day's outgoing FIN messages with a message-text preview pane.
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

  const columns: Array<{ label: string; width: number; align?: 'right' }> = [
    { label: 'Suffix', width: 118 },
    { label: 'Sender', width: 112 },
    { label: 'Receiver', width: 112 },
    { label: 'MT', width: 46 },
    { label: 'Reference', width: 162 },
    { label: 'Currency', width: 72 },
    { label: 'Amount', width: 140, align: 'right' },
    { label: 'Status', width: 102 },
    { label: 'Network', width: 0 },
  ];

  const update = (state: Sc04FrameState) => {
    const signing = state.frameIndex >= 72;
    const recallAcked = state.traceAlertActive && state.frameIndex >= MT192_ACK_FRAME;
    const printing = state.printerBusy > 0.1;
    const key = `${state.dispatchedCount}-${state.traceAlertActive ? 1 : 0}-${state.clockSecondTick}-${signing ? 1 : 0}-${printing ? 1 : 0}-${recallAcked ? 1 : 0}`;
    if (key === lastKey) return;
    lastKey = key;

    // Window background (Windows 7 "button face" grey)
    ctx.fillStyle = '#f0f0f0';
    ctx.fillRect(0, 0, w, h);

    // 1. Title bar
    drawWindowChrome(ctx, w, 'Alliance Access - Message File', 30);

    // 2. Menu bar
    ctx.fillStyle = '#f5f6f7';
    ctx.fillRect(0, 30, w, 22);
    ctx.fillStyle = '#1e1e1e';
    ctx.font = `400 13px ${UI_FONT}`;
    let mx = 10;
    ['File', 'Edit', 'Search', 'Message', 'View', 'Window', 'Help'].forEach((m) => {
      ctx.fillText(m, mx, 46);
      mx += ctx.measureText(m).width + 18;
    });
    ctx.fillStyle = '#d9d9d9';
    ctx.fillRect(0, 52, w, 1);

    // 3. Toolbar (text buttons)
    let bx = 8;
    ctx.font = `400 13px ${UI_FONT}`;
    ['Search', 'Open', 'Print', 'Route', 'Refresh'].forEach((b) => {
      const bw = ctx.measureText(b).width + 22;
      ctx.fillStyle = '#fbfbfb';
      ctx.fillRect(bx, 57, bw, 22);
      ctx.strokeStyle = '#adadad';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, 57.5, bw - 1, 21);
      ctx.fillStyle = '#1e1e1e';
      ctx.fillText(b, bx + 11, 73);
      bx += bw + 5;
    });
    ctx.fillStyle = '#d9d9d9';
    ctx.fillRect(0, 84, w, 1);

    // 4. Search criteria line
    ctx.fillStyle = '#333333';
    ctx.font = `400 13px ${UI_FONT}`;
    fitText(
      ctx,
      'Creation date: 13/08/2018    Direction: Emission    Instance type: Original    Network: SWIFT    Unit: None',
      10,
      102,
      w - 20,
    );

    // 5. Message list
    const listX = 8;
    const listY = 112;
    const listW = w - 16;
    const headerH = 24;
    const rowH = 26;
    const listH = 4 * rowH + headerH + 6;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(listX, listY, listW, listH);
    ctx.strokeStyle = '#828790';
    ctx.lineWidth = 1;
    ctx.strokeRect(listX + 0.5, listY + 0.5, listW - 1, listH - 1);

    ctx.fillStyle = '#f3f3f3';
    ctx.fillRect(listX + 1, listY + 1, listW - 2, headerH);
    ctx.fillStyle = '#d5d5d5';
    ctx.fillRect(listX + 1, listY + headerH, listW - 2, 1);

    const colX: number[] = [];
    let cx = listX + 1;
    columns.forEach((col) => {
      colX.push(cx);
      cx += col.width;
    });
    const lastColW = listX + listW - 1 - colX[colX.length - 1];

    ctx.font = `400 13px ${UI_FONT}`;
    columns.forEach((col, i) => {
      const cw = col.width || lastColW;
      ctx.fillStyle = '#1e1e1e';
      if (col.align === 'right') {
        ctx.textAlign = 'right';
        fitText(ctx, col.label, colX[i] + cw - 8, listY + 17, cw - 12);
        ctx.textAlign = 'left';
      } else {
        fitText(ctx, col.label, colX[i] + 6, listY + 17, cw - 12);
      }
      if (i < columns.length - 1) {
        ctx.fillStyle = '#dedede';
        ctx.fillRect(colX[i] + cw - 1, listY + 3, 1, headerH - 6);
      }
    });

    type Row = { cells: string[]; selected: boolean };
    const rows: Row[] = [];

    // Selection: last dispatched MT103 (or first queued) until the recall exists, then the MT192.
    const selectedMt103 = Math.max(0, state.dispatchedCount - 1);

    state.wireOrders.forEach((order, idx) => {
      const sent = order.status !== 'QUEUED';
      const status = sent ? 'Completed' : 'Live';
      const network = sent ? 'Network Ack' : signing ? 'Waiting' : '';
      rows.push({
        cells: [
          MT103_SUFFIXES[idx] ?? '',
          'COSBINBBXXX',
          'HASEHKHHXXX',
          '103',
          MT103_REFS[idx] ?? order.reference,
          'INR',
          formatInrFromCrore(order.amountCrore),
          status,
          network,
        ],
        selected: !state.traceAlertActive && idx === selectedMt103,
      });
    });

    if (state.traceAlertActive) {
      rows.push({
        cells: [
          MT192_SUFFIX,
          'COSBINBBXXX',
          'HASEHKHHXXX',
          '192',
          MT192_REF,
          '',
          '',
          recallAcked ? 'Completed' : 'Live',
          recallAcked ? 'Network Ack' : 'Waiting',
        ],
        selected: true,
      });
    }

    rows.forEach((row, r) => {
      const y = listY + headerH + 2 + r * rowH;
      if (row.selected) {
        ctx.fillStyle = '#cce8ff';
        ctx.fillRect(listX + 2, y, listW - 4, rowH - 2);
        ctx.strokeStyle = '#99d1ff';
        ctx.strokeRect(listX + 2.5, y + 0.5, listW - 5, rowH - 3);
      }
      ctx.font = `400 14px ${UI_FONT}`;
      row.cells.forEach((cell, i) => {
        if (!cell) return;
        const col = columns[i];
        const cw = col.width || lastColW;
        ctx.fillStyle = '#1a1a1a';
        if (col.align === 'right') {
          ctx.textAlign = 'right';
          fitText(ctx, cell, colX[i] + cw - 8, y + 18, cw - 12);
          ctx.textAlign = 'left';
        } else {
          fitText(ctx, cell, colX[i] + 6, y + 18, cw - 12);
        }
      });
    });

    // 6. Message text preview pane (FIN block format, Courier like Alliance's text view)
    const paneY = listY + listH + 8;
    const paneH = h - 26 - paneY - 6;
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(listX, paneY, listW, 22);
    ctx.fillStyle = '#1e1e1e';
    ctx.font = `400 13px ${UI_FONT}`;

    let previewTitle: string;
    let previewLines: string[];
    if (state.traceAlertActive) {
      previewTitle = `Message text - MT 192 Request for Cancellation - ${MT192_REF}`;
      previewLines = [
        `{1:F01COSBINBBAXXX0419${MT192_ISN}}{2:I192HASEHKHHXXXXN}{3:{108:RC0001}}`,
        `{4:`,
        `:20:${MT192_REF}`,
        `:21:${MT103_REFS[0]}`,
        `:11S:103`,
        `180813`,
        `:79:URGENT - REQUEST FOR CANCELLATION`,
        `PLEASE STOP PAYMENT AND RETURN FUNDS IF ALREADY CREDITED.`,
        `OUR MT103 REF ${MT103_REFS[0]}, ${MT103_REFS[1]}, ${MT103_REFS[2]}`,
        `DD 13.08.2018 FOR TOTAL INR ${formatInrFromCrore(state.cumulativeCrore)}`,
        `IFO ALM TRADING LIMITED. PAYMENTS NOT AUTHORISED BY US.`,
        `-}`,
      ];
    } else {
      const idx = Math.min(selectedMt103, state.wireOrders.length - 1);
      const order = state.wireOrders[idx];
      const ref = MT103_REFS[idx] ?? order.reference;
      previewTitle = `Message text - MT 103 Single Customer Credit Transfer - ${ref}`;
      previewLines = [
        `{1:F01COSBINBBAXXX0419${MT103_ISNS[idx]}}{2:I103HASEHKHHXXXXN}{3:{108:FX${ref.slice(-4)}}}`,
        `{4:`,
        `:20:${ref}`,
        `:23B:CRED`,
        `:32A:180813INR${finAmountFromCrore(order.amountCrore)}`,
        `:50K:${ORDERING_ACCOUNT}`,
        `THE COSMOS CO-OPERATIVE BANK LTD`,
        `PUNE 411007 INDIA`,
        `:59:${BENEFICIARY_ACCOUNT}`,
        `ALM TRADING LIMITED`,
        `HONG KONG`,
        `:71A:OUR`,
        `-}`,
      ];
    }
    fitText(ctx, previewTitle, listX + 8, paneY + 16, listW - 16);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(listX, paneY + 22, listW, paneH - 22);
    ctx.strokeStyle = '#828790';
    ctx.strokeRect(listX + 0.5, paneY + 0.5, listW - 1, paneH - 1);

    ctx.fillStyle = '#111111';
    ctx.font = `400 15px ${MONO_FONT}`;
    const lineH = Math.min(18, (paneH - 34) / previewLines.length);
    previewLines.forEach((ln, i) => {
      fitText(ctx, ln, listX + 12, paneY + 40 + i * lineH, listW - 24);
    });

    // 7. Status bar
    ctx.fillStyle = '#f0f0f0';
    ctx.fillRect(0, h - 24, w, 24);
    ctx.fillStyle = '#d7d7d7';
    ctx.fillRect(0, h - 24, w, 1);
    ctx.fillStyle = '#1e1e1e';
    ctx.font = `400 13px ${UI_FONT}`;
    const left = printing ? 'Printing message to Local Printer...' : 'Ready';
    fitText(ctx, left, 8, h - 8, 300);
    ctx.fillText(`${rows.length} message(s)`, 330, h - 8);
    ctx.fillText('LT COSBINBBA  -  FIN session 0419', 470, h - 8);
    ctx.textAlign = 'right';
    ctx.fillText(`13/08/2018  ${state.istTime.replace(' IST', '')}`, w - 10, h - 8);
    ctx.textAlign = 'left';
    for (let i = 1; i < 4; i++) {
      ctx.fillStyle = '#d0d0d0';
      ctx.fillRect([320, 460, 790][i - 1], h - 20, 1, 16);
    }

    tex.needsUpdate = true;
  };

  return { tex, update };
}

/**
 * Secondary 22" 16:9 monitor (768x432): Alliance Access Event Journal list.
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

  // [time, severity, class, description]
  const baseEntries: Array<[string, string, string, string]> = [
    ['09:13:42', 'Info', 'SIS', 'Logical terminal COSBINBBA: login acknowledged'],
    ['09:13:43', 'Info', 'SIS', 'COSBINBBA FIN select acknowledged, session 0419'],
    ['09:13:48', 'Info', 'Security', 'Operator signed on from TRSY-PC04'],
    ['09:13:55', 'Info', 'MXS', 'Message file: 3 message(s) created, MT 103'],
    ['09:14:00', 'Info', 'Routing', '3 message(s) routed to _SI_to_SWIFT'],
    ['09:14:03', 'Info', 'SIS', `MT 103 ${MT103_REFS[0]} sent, ISN ${MT103_ISNS[0]}`],
    ['09:14:04', 'Info', 'SIS', `ACK received for ISN ${MT103_ISNS[0]}`],
    ['09:14:05', 'Info', 'SIS', `MT 103 ${MT103_REFS[1]} sent, ISN ${MT103_ISNS[1]}`],
    ['09:14:06', 'Info', 'SIS', `ACK received for ISN ${MT103_ISNS[1]}`],
    ['09:14:07', 'Info', 'SIS', `MT 103 ${MT103_REFS[2]} sent, ISN ${MT103_ISNS[2]}`],
    ['09:14:08', 'Info', 'SIS', `ACK received for ISN ${MT103_ISNS[2]}`],
    ['09:14:08', 'Info', 'Printer', `Message ${MT103_SUFFIXES[0]} printed on Local Printer`],
    ['09:14:09', 'Info', 'MXS', `MT 192 ${MT192_REF} created, related ref ${MT103_REFS[0]}`],
    ['09:14:10', 'Info', 'SIS', `MT 192 ${MT192_REF} sent, ISN ${MT192_ISN}`],
    ['09:14:11', 'Info', 'SIS', `ACK received for ISN ${MT192_ISN}`],
  ];

  const update = (state: Sc04FrameState) => {
    const visibleLines = Math.min(
      baseEntries.length,
      4 + Math.floor(state.auditLogScroll * 11) + (state.traceAlertActive ? 3 : 0),
    );
    const key = `${visibleLines}-${state.traceAlertActive ? 1 : 0}-${state.clockSecondTick}`;
    if (key === lastKey) return;
    lastKey = key;

    ctx.fillStyle = '#f0f0f0';
    ctx.fillRect(0, 0, w, h);

    drawWindowChrome(ctx, w, 'Alliance Access - Event Journal', 28);

    // Menu bar
    ctx.fillStyle = '#f5f6f7';
    ctx.fillRect(0, 28, w, 20);
    ctx.fillStyle = '#1e1e1e';
    ctx.font = `400 12px ${UI_FONT}`;
    let mx = 9;
    ['File', 'Edit', 'Search', 'View', 'Window', 'Help'].forEach((m) => {
      ctx.fillText(m, mx, 42);
      mx += ctx.measureText(m).width + 16;
    });
    ctx.fillStyle = '#d9d9d9';
    ctx.fillRect(0, 48, w, 1);

    ctx.fillStyle = '#333333';
    fitText(ctx, 'Search criteria:  Date 13/08/2018    Severity: All    Class: All', 9, 64, w - 18);

    // Event list
    const listX = 6;
    const listY = 72;
    const listW = w - 12;
    const listH = h - 24 - listY - 4;
    const headerH = 22;
    const rowH = 22;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(listX, listY, listW, listH);
    ctx.strokeStyle = '#828790';
    ctx.lineWidth = 1;
    ctx.strokeRect(listX + 0.5, listY + 0.5, listW - 1, listH - 1);
    ctx.fillStyle = '#f3f3f3';
    ctx.fillRect(listX + 1, listY + 1, listW - 2, headerH);
    ctx.fillStyle = '#d5d5d5';
    ctx.fillRect(listX + 1, listY + headerH, listW - 2, 1);

    const colW = [140, 56, 74, listW - 2 - 140 - 56 - 74];
    const colX = [listX + 1];
    for (let i = 1; i < colW.length; i++) colX.push(colX[i - 1] + colW[i - 1]);
    ctx.font = `400 12px ${UI_FONT}`;
    ['Date/Time', 'Severity', 'Class', 'Description'].forEach((lbl, i) => {
      ctx.fillStyle = '#1e1e1e';
      fitText(ctx, lbl, colX[i] + 6, listY + 15, colW[i] - 10);
      if (i < 3) {
        ctx.fillStyle = '#dedede';
        ctx.fillRect(colX[i] + colW[i] - 1, listY + 3, 1, headerH - 6);
      }
    });

    const maxRows = Math.floor((listH - headerH - 4) / rowH);
    const startIdx = Math.max(0, visibleLines - maxRows);
    ctx.font = `400 13px ${UI_FONT}`;
    for (let i = startIdx; i < visibleLines; i++) {
      const [t, sev, cls, desc] = baseEntries[i];
      const y = listY + headerH + 2 + (i - startIdx) * rowH;
      if (i === visibleLines - 1) {
        ctx.fillStyle = '#cce8ff';
        ctx.fillRect(listX + 2, y, listW - 4, rowH - 2);
      }
      ctx.fillStyle = '#1a1a1a';
      const cells = [`13/08/2018 ${t}`, sev, cls, desc];
      cells.forEach((cell, c) => {
        fitText(ctx, cell, colX[c] + 6, y + 15, colW[c] - 10);
      });
    }

    // Status bar
    ctx.fillStyle = '#f0f0f0';
    ctx.fillRect(0, h - 22, w, 22);
    ctx.fillStyle = '#d7d7d7';
    ctx.fillRect(0, h - 22, w, 1);
    ctx.fillStyle = '#1e1e1e';
    ctx.font = `400 12px ${UI_FONT}`;
    ctx.fillText(`${visibleLines} event(s)`, 8, h - 7);
    ctx.textAlign = 'right';
    ctx.fillText(state.istTime.replace(' IST', ''), w - 8, h - 7);
    ctx.textAlign = 'left';

    tex.needsUpdate = true;
  };

  return { tex, update };
}

/**
 * Alliance Access message printout on continuous tractor-feed paper (512x768).
 * The slip mesh maps ~98mm width to 512px and ~88mm length to ~691px, so content is drawn in a
 * logical 512x512 space stretched 1.5x vertically to read with correct proportions on the paper.
 * The top of the canvas emerges from the printer first.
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
    ctx.arc(14, y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w - 14, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  const amount = formatInrFromCrore(BASE_WIRE_ORDERS[0].amountCrore);
  const lines = [
    'Alliance Access          Message Printout          Page 1',
    'Instance Type and Transmission',
    '  Notification (Transmission) of Original sent to SWIFT (ACK)',
    '  Network Delivery Status   : Network Ack',
    '  Priority/Delivery         : Normal',
    `  Message Input Reference   : 0914 180813COSBINBBAXXX0419${MT103_ISNS[0]}`,
    '--------------------- Message Header ---------------------',
    'Swift Input : FIN 103 Single Customer Credt Transfer',
    'Sender      : COSBINBBXXX',
    '              THE COSMOS CO-OPERATIVE BANK LTD',
    '              PUNE IN',
    'Receiver    : HASEHKHHXXX',
    '              HANG SENG BANK LTD',
    '              HONG KONG HK',
    '---------------------- Message Text ----------------------',
    ":20: Sender's Reference",
    `     ${MT103_REFS[0]}`,
    ':23B: Bank Operation Code',
    '     CRED',
    ':32A: Value Date/Currency/Interbank Settled Amount',
    '     Date     : 13 August 2018',
    '     Currency : INR (INDIAN RUPEE)',
    `     Amount   : ${amount}`,
    ':50K: Ordering Customer',
    `     ${ORDERING_ACCOUNT}`,
    '     THE COSMOS CO-OPERATIVE BANK LTD',
    '     PUNE 411007 IN',
    ':59: Beneficiary Customer',
    `     ${BENEFICIARY_ACCOUNT}`,
    '     ALM TRADING LIMITED',
    '     HONG KONG',
    ':71A: Details of Charges',
    '     OUR',
    '--------------------- Message Trailer --------------------',
    '{CHK:3A5F0C21B9E4}',
    'PKI Signature: MAC-Equivalent',
  ];

  ctx.save();
  ctx.scale(1, 1.5);
  ctx.fillStyle = '#25272b';
  ctx.font = `400 11px ${MONO_FONT}`;
  const left = 30;
  const maxW = w - left * 2;
  lines.forEach((ln, idx) => {
    fitText(ctx, ln, left, 16 + idx * 12.4, maxW);
  });
  ctx.restore();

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
  ctx.font = `700 38px Arial, Helvetica, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let n = 1; n <= 12; n++) {
    const a = (n / 12) * Math.PI * 2 - Math.PI / 2;
    const r = 162;
    ctx.fillText(String(n), cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }

  ctx.fillStyle = '#3d424a';
  ctx.font = `700 22px Arial, Helvetica, sans-serif`;
  ctx.fillText('AJANTA', cx, cy - 72);
  ctx.font = `400 13px Arial, Helvetica, sans-serif`;
  ctx.fillText('QUARTZ', cx, cy - 50);

  return finalizeTex(c, true, maxAniso);
}

/** Wall sign: TREASURY & FOREX / AUTHORISED PERSONNEL ONLY */
function createWallPlacardTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 768;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#1d2a44';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#c9ced6';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2f3f5';
  ctx.font = `700 54px Arial, Helvetica, sans-serif`;
  fitText(ctx, 'TREASURY & FOREX', w / 2, 116, w - 80);

  ctx.fillStyle = '#d4d9e1';
  ctx.font = `400 28px Arial, Helvetica, sans-serif`;
  fitText(ctx, 'AUTHORISED PERSONNEL ONLY', w / 2, 176, w - 80);
  ctx.textAlign = 'left';

  return finalizeTex(c, true, maxAniso);
}

/** Manila kraft file cover with printed label and handwritten entries (outward SWIFT register). */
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

  // Cloth spine strip
  ctx.fillStyle = '#4a3f33';
  ctx.fillRect(0, 0, 40, h);

  // Printed file-cover heading
  ctx.fillStyle = '#2b2620';
  ctx.textAlign = 'center';
  ctx.font = `700 20px "Times New Roman", Times, serif`;
  fitText(ctx, 'THE COSMOS CO-OPERATIVE BANK LTD.', 276, 82, 420);
  ctx.font = `400 15px "Times New Roman", Times, serif`;
  ctx.fillText('(Multi-State Scheduled Bank)', 276, 104);
  ctx.textAlign = 'left';

  // Printed label fields with ruled lines
  const fields = ['Department', 'File No.', 'Subject', 'From', 'To'];
  const hand = [
    'Treasury / Forex',
    'TRY/SWIFT/18-19/07',
    'SWIFT Outward Msg Register',
    '01/04/2018',
    '',
  ];
  ctx.font = `400 16px "Times New Roman", Times, serif`;
  fields.forEach((f, i) => {
    const y = 176 + i * 52;
    ctx.fillStyle = '#2b2620';
    ctx.fillText(`${f} :`, 70, y);
    ctx.strokeStyle = 'rgba(43,38,32,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(170, y + 4);
    ctx.lineTo(462, y + 4);
    ctx.stroke();
  });

  // Blue ball-pen handwriting
  ctx.fillStyle = 'rgba(28,48,120,0.9)';
  ctx.font = `400 21px "Segoe Print", "Ink Free", "Bradley Hand", "Comic Sans MS", cursive`;
  hand.forEach((t, i) => {
    if (!t) return;
    const y = 176 + i * 52;
    ctx.save();
    ctx.translate(176, y - 2);
    ctx.rotate(-0.02 + (deterministicHash(i * 3.3) - 0.5) * 0.02);
    fitText(ctx, t, 0, 0, 284);
    ctx.restore();
  });

  // Faint ring stain from a tea cup
  ctx.strokeStyle = 'rgba(92,64,34,0.16)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(392, 520, 44, 0.3, Math.PI * 1.85);
  ctx.stroke();

  return finalizeTex(c, true, maxAniso);
}

/** Desk nameplate (designation plate, no personal name) */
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

  ctx.fillStyle = '#e2d9c4';
  ctx.font = `700 34px Arial, Helvetica, sans-serif`;
  ctx.textAlign = 'center';
  fitText(ctx, 'MANAGER', w / 2, 58, w - 48);

  ctx.fillStyle = '#c0a76c';
  ctx.font = `400 20px Arial, Helvetica, sans-serif`;
  fitText(ctx, 'Treasury & Forex Back Office', w / 2, 94, w - 48);

  return finalizeTex(c, true, maxAniso);
}

/** USB PKI token top label (SafeNet eToken 5110), printed along the token's length */
function createUsbTokenTopTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#20242c';
  ctx.fillRect(0, 0, w, h);

  // Text runs along the long axis, as printed on the real token
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d6dbe2';
  ctx.font = `700 64px Arial, Helvetica, sans-serif`;
  fitText(ctx, 'SafeNet', 0, -6, 380);
  ctx.fillStyle = '#9aa3b0';
  ctx.font = `400 34px Arial, Helvetica, sans-serif`;
  fitText(ctx, 'eToken 5110', 0, 44, 380);
  ctx.fillStyle = '#6c7482';
  ctx.font = `400 22px Arial, Helvetica, sans-serif`;
  fitText(ctx, 'S/N 0284A1F6', 0, 92, 380);
  ctx.restore();

  return finalizeTex(c, true, maxAniso);
}

/** Cisco IP phone (79xx-series) greyscale LCD: header, line keys on the right, softkeys */
function createPhoneLcdTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 384;
  const h = 192;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#b9c6c4';
  ctx.fillRect(0, 0, w, h);

  // Header: time/date left, own extension right
  ctx.fillStyle = '#3d4a4c';
  ctx.fillRect(0, 0, w, 30);
  ctx.fillStyle = '#e6eeec';
  ctx.font = `700 17px Arial, Helvetica, sans-serif`;
  ctx.fillText('09:14  13/08/18', 10, 21);
  ctx.textAlign = 'right';
  ctx.fillText('4402', w - 10, 21);
  ctx.textAlign = 'left';

  // Line / speed-dial labels aligned to the hardware buttons on the right edge
  const lines = ['4402', 'Treasury', 'Forex Desk'];
  ctx.font = `400 17px Arial, Helvetica, sans-serif`;
  lines.forEach((ln, i) => {
    const y = 56 + i * 28;
    ctx.fillStyle = '#1c2526';
    ctx.textAlign = 'right';
    ctx.fillText(ln, w - 34, y);
    ctx.textAlign = 'left';
    // Simple handset / speed-dial glyph
    ctx.strokeStyle = '#1c2526';
    ctx.lineWidth = 2;
    if (i === 0) {
      ctx.beginPath();
      ctx.arc(w - 18, y - 5, 7, Math.PI * 0.15, Math.PI * 0.85, true);
      ctx.stroke();
    } else {
      ctx.strokeRect(w - 25, y - 12, 13, 13);
    }
    ctx.fillStyle = 'rgba(28,37,38,0.22)';
    ctx.fillRect(w * 0.45, y + 8, w * 0.55 - 6, 1);
  });

  ctx.fillStyle = '#1c2526';
  ctx.font = `400 14px Arial, Helvetica, sans-serif`;
  ctx.fillText('Your current options', 10, 140);

  // Softkey row
  ctx.fillStyle = '#3d4a4c';
  ctx.fillRect(0, h - 30, w, 30);
  ctx.fillStyle = '#e6eeec';
  ctx.font = `400 15px Arial, Helvetica, sans-serif`;
  ctx.textAlign = 'center';
  ['Redial', 'NewCall', 'CFwdALL', 'more'].forEach((k, i) => {
    ctx.fillText(k, (w / 4) * (i + 0.5), h - 10);
    if (i > 0) {
      ctx.fillStyle = '#8a9798';
      ctx.fillRect((w / 4) * i, h - 26, 1, 22);
      ctx.fillStyle = '#e6eeec';
    }
  });
  ctx.textAlign = 'left';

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
