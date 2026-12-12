#!/usr/bin/env node
/**
 * Deterministic 24fps 1920x1080 Clean-Plate Master Exporter (Single-Session Playwright CLI + FFmpeg)
 *
 * Captures frames inside ONE persistent browser session via `playwright-cli run-code`
 * using visually lossless quality-98 JPEG intermediate frames -> libx264 CRF 14 yuv420p master MP4.
 * Supports chunked rendering (`--start=1 --end=96 --no-encode`) and final assembly (`--encode-only`)
 * plus optional Lanczos super-sampling (`--render-width=1280 --render-height=720 --width=1920 --height=1080`).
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
const startFrame = Number(args.start || 1);
const endFrame = Number(args.end || totalFrames);
const fps = Number(args.fps || 24);
const outWidth = Number(args.width || 1920);
const outHeight = Number(args.height || 1080);
const renderWidth = Number(args['render-width'] || outWidth);
const renderHeight = Number(args['render-height'] || outHeight);
const baseUrl = args.url || 'http://localhost:3000';
const outFile = args.out || `renders/ep01_${scene}_${camera}.mp4`;
const extraQuery = args.query ? `&${args.query}` : '';
const noEncode = args['no-encode'] === 'true';
const encodeOnly = args['encode-only'] === 'true';
const keepFrames = args['keep-frames'] === 'true';
const framesDir = path.resolve(args['frames-dir'] || path.join('renders', `_tmp_${scene}_${camera}`));

if (!encodeOnly && startFrame === 1 && !args.resume) {
  fs.rmSync(framesDir, { recursive: true, force: true });
}
fs.mkdirSync(framesDir, { recursive: true });
fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });

const targetUrl = `${baseUrl}/?scene=${scene}&clean=1${extraQuery}`;
const startedAt = Date.now();

if (!encodeOnly) {
  console.log(
    `[render_video] Capturing frames ${startFrame}..${endFrame}/${totalFrames} @ ${renderWidth}x${renderHeight} (out ${outWidth}x${outHeight} ${fps}fps) -> ${outFile}`,
  );

  const captureCode = `async (page) => {
    await page.setViewportSize({ width: ${renderWidth}, height: ${renderHeight} });
    await page.evaluate(async (cam) => {
      await window.__DOC_ENGINE__?.isReady?.();
      window.__DOC_ENGINE__?.setCamera(cam);
    }, ${JSON.stringify(camera)});
    let captured = 0;
    for (let f = ${startFrame}; f <= ${endFrame}; f++) {
      const pad = String(f).padStart(4, '0');
      const outPath = ${JSON.stringify(framesDir)} + '/frame_' + pad + '.jpg';
      await page.evaluate((idx) => {
        window.__DOC_ENGINE__?.setFrame(idx);
      }, f);
      await page.screenshot({ path: outPath, type: 'jpeg', quality: 98, timeout: 60000 });
      captured++;
    }
    return captured;
  }`;

  try {
    execFileSync('playwright-cli', ['open', '--browser=chromium', targetUrl], { stdio: 'inherit' });
    execFileSync('playwright-cli', ['run-code', captureCode], {
      stdio: 'inherit',
      maxBuffer: 20 * 1024 * 1024,
    });
  } finally {
    try {
      execFileSync('playwright-cli', ['close'], { stdio: 'pipe' });
    } catch {
      // ignore close errors
    }
  }
}

if (!noEncode) {
  const ffmpegArgs = [
    '-y',
    '-framerate',
    String(fps),
    '-i',
    path.join(framesDir, 'frame_%04d.jpg'),
  ];

  if (renderWidth !== outWidth || renderHeight !== outHeight) {
    ffmpegArgs.push('-vf', `scale=${outWidth}:${outHeight}:flags=lanczos`);
  }

  ffmpegArgs.push(
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '14',
    '-preset',
    'medium',
    '-movflags',
    '+faststart',
    outFile,
  );

  execFileSync('ffmpeg', ffmpegArgs, { stdio: 'inherit' });

  if (!keepFrames) {
    fs.rmSync(framesDir, { recursive: true, force: true });
  }
}

const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
console.log(
  `[render_video] Done (${noEncode ? `frames ${startFrame}..${endFrame}` : outFile}) in ${elapsedSec}s`,
);
