#!/usr/bin/env node
/**
 * Fast Deterministic 24fps 1920x1080 Clean-Plate Master Exporter (Single-Session Playwright CLI + FFmpeg)
 *
 * Renders all frames inside ONE persistent browser session via `playwright-cli run-code`,
 * eliminating per-frame CLI spawn overhead while preserving frame-exact determinism.
 *
 * Usage:
 *   node scripts/render_video.mjs --scene=sc02 --camera=cam1 --frames=288 --out=renders/ep01_sc02_cam1_proveit.mp4
 *   node scripts/render_video.mjs --scene=sc02 --camera=cam2 --frames=288 --out=renders/ep01_sc02_cam2_macro_proveit.mp4
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((a) => a.startsWith('--'))
    .map((a) => {
      const [k, ...v] = a.slice(2).split('=');
      return [k, v.join('=') || 'true'];
    }),
);

const scene = args.scene || 'sc02';
const camera = args.camera || 'cam1';
const totalFrames = Number(args.frames || 288);
const fps = 24;
const width = Number(args.width || 1920);
const height = Number(args.height || 1080);
const baseUrl = args.url || 'http://localhost:3000';
const outFile = args.out || `renders/ep01_${scene}_${camera}.mp4`;
const extraQuery = args.query ? `&${args.query}` : '';
const framesDir = path.resolve('renders', `_tmp_${scene}_${camera}`);

fs.rmSync(framesDir, { recursive: true, force: true });
fs.mkdirSync(framesDir, { recursive: true });
fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });

const targetUrl = `${baseUrl}/?scene=${scene}&clean=1${extraQuery}`;
const startedAt = Date.now();
console.log(`[render_video] Rendering ${totalFrames} frames @ ${width}x${height} ${fps}fps -> ${outFile}`);

const captureCode = `async (page) => {
  await page.setViewportSize({ width: ${width}, height: ${height} });
  await page.evaluate(async (cam) => {
    await window.__DOC_ENGINE__?.isReady?.();
    window.__DOC_ENGINE__?.setCamera(cam);
  }, ${JSON.stringify(camera)});
  for (let f = 1; f <= ${totalFrames}; f++) {
    const pad = String(f).padStart(4, '0');
    const outPath = ${JSON.stringify(framesDir)} + '/frame_' + pad + '.png';
    await page.evaluate((idx) => {
      window.__DOC_ENGINE__?.setFrame(idx);
    }, f);
    await page.screenshot({ path: outPath, type: 'png' });
  }
  return ${totalFrames};
}`;

try {
  execFileSync('playwright-cli', ['open', '--browser=chromium', targetUrl], { stdio: 'inherit' });
  execFileSync('playwright-cli', ['run-code', captureCode], { stdio: 'inherit', maxBuffer: 10 * 1024 * 1024 });
} finally {
  try {
    execFileSync('playwright-cli', ['close'], { stdio: 'pipe' });
  } catch {
    // ignore close errors
  }
}

execFileSync(
  'ffmpeg',
  [
    '-y',
    '-framerate',
    String(fps),
    '-i',
    path.join(framesDir, 'frame_%04d.png'),
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '14',
    '-preset',
    'medium',
    outFile,
  ],
  { stdio: 'inherit' },
);

fs.rmSync(framesDir, { recursive: true, force: true });

const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
console.log(`[render_video] Completed ${outFile} in ${elapsedSec}s`);
