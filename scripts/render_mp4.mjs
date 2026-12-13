#!/usr/bin/env node
/**
 * Deterministic 24 fps clean-plate MP4 exporter (Playwright + ffmpeg), resumable.
 *
 *   node scripts/render_mp4.mjs --scene=sc03 --camera=cam1 --out=renders/ep01_sc03_cam1_aisle.mp4
 *
 * Each frame: window.__DOC_ENGINE__.setFrame(n) renders synchronously, then the WebGL canvas is read
 * back in the same task (toDataURL) -> exact canvas pixels, no HUD, no compositor wait.
 * Frames already on disk are skipped, and the browser is relaunched on a lost WebGL context, so a
 * crash on an integrated GPU resumes instead of restarting.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const args = Object.fromEntries(
  process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
    const [k, ...v] = a.slice(2).split('=');
    return [k, v.join('=') || 'true'];
  }),
);
const scene = args.scene;
const camera = args.camera || null;
const shot = args.shot || null; // sc05: shot id passed to __DOC_ENGINE__.setShot
const total = Number(args.frames || 288);
const fps = Number(args.fps || 24);
const W = Number(args.width || 1920);
const H = Number(args.height || 1080);
const baseUrl = args.url || 'http://127.0.0.1:3000';
const out = path.resolve(args.out || `renders/ep01_${scene}_${shot || camera || 'main'}.mp4`);
const framesDir = path.resolve(args['frames-dir'] || `renders/_frames_${scene}_${shot || camera || 'main'}`);
if (!scene) throw new Error('--scene required');
fs.mkdirSync(framesDir, { recursive: true });
fs.mkdirSync(path.dirname(out), { recursive: true });

const frameFile = (n) => path.join(framesDir, `frame_${String(n).padStart(4, '0')}.jpg`);
const missing = () => Array.from({ length: total }, (_, i) => i + 1).filter((n) => !fs.existsSync(frameFile(n)));

const t0 = Date.now();
for (let attempt = 1; missing().length && attempt <= 12; attempt++) {
  const todo = missing();
  console.log(`[render] ${scene}/${camera || 'main'} attempt ${attempt}: ${todo.length} frames left`);
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    let lost = false;
    page.on('pageerror', (e) => { if (/WebGL context/i.test(e.message)) lost = true; });
    page.on('console', (m) => { if (/context lost/i.test(m.text())) lost = true; });
    await page.goto(`${baseUrl}/?scene=${scene}&clean=1&hud=0`, { waitUntil: 'networkidle', timeout: 180000 });
    await page.waitForFunction(() => !!window.__DOC_ENGINE__, null, { timeout: 120000 });
    await page.evaluate(async ({ cam, shot }) => {
      const e = window.__DOC_ENGINE__;
      await e.isReady?.();
      e.setHudVisible?.(false);
      if (shot) e.setShot?.(shot, 1);
      if (cam) e.setCamera?.(cam);
    }, { cam: camera, shot });
    // Warm-up: compile every program and let streamed textures settle before frame 1.
    await page.evaluate((n) => window.__DOC_ENGINE__.setFrame(n), todo[0]);
    await page.waitForTimeout(2500);
    for (const n of todo) {
      if (lost) throw new Error('WebGL context lost');
      const dataUrl = await page.evaluate((f) => {
        window.__DOC_ENGINE__.setFrame(f);
        const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
        return c.toDataURL('image/jpeg', 0.96);
      }, n);
      const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      if (b64.length < 20000) throw new Error(`frame ${n} looks blank (${b64.length} b64 bytes)`);
      fs.writeFileSync(frameFile(n), Buffer.from(b64, 'base64'));
      if (n % 24 === 0) {
        const el = (Date.now() - t0) / 1000;
        console.log(`[render] ${scene}/${camera || 'main'} frame ${n}/${total} (${el.toFixed(0)}s)`);
      }
    }
  } catch (err) {
    console.log(`[render] attempt ${attempt} stopped: ${err.message.split('\n')[0]}`);
  } finally {
    await browser.close().catch(() => {});
  }
}

const left = missing();
if (left.length) {
  console.error(`[render] FAILED: ${left.length} frames missing (first ${left[0]})`);
  process.exit(1);
}
execFileSync('ffmpeg', [
  '-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(framesDir, 'frame_%04d.jpg'),
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-pix_fmt', 'yuv420p', '-r', String(fps),
  '-movflags', '+faststart', out,
], { stdio: 'inherit' });
console.log(`[render] wrote ${path.relative(process.cwd(), out)} in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
if (args['keep-frames'] !== 'true') fs.rmSync(framesDir, { recursive: true, force: true });
