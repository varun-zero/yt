#!/usr/bin/env node
/**
 * Deterministic QA still capture (1920x1080) for look-dev Before/After comparisons.
 *
 *   node scripts/qa_stills.mjs --out=renders/qa_refine_before
 *   node scripts/qa_stills.mjs --out=renders/qa_refine_after --scenes=sc02,sc03
 *
 * Each shot: scene, camera, frame, optional nopost. Uses the public window.__DOC_ENGINE__ API only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const args = Object.fromEntries(
  process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
    const [k, ...v] = a.slice(2).split('=');
    return [k, v.join('=') || 'true'];
  }),
);
const outRoot = path.resolve(args.out || 'renders/qa_refine_after');
const baseUrl = args.url || 'http://127.0.0.1:3000';
const only = args.scenes ? args.scenes.split(',') : null;
const perSceneDirs = args.flat !== 'true';

const SHOTS = [
  { scene: 'sc01', cam: null, frame: 60, tag: 'wide' },
  { scene: 'sc01', cam: null, frame: 200, tag: 'peak' },
  { scene: 'sc01', cam: null, frame: 200, tag: 'nopost', nopost: true },
  { scene: 'sc02', cam: 'cam1', frame: 120, tag: 'wide' },
  { scene: 'sc02', cam: 'cam2', frame: 150, tag: 'macro' },
  { scene: 'sc02', cam: 'cam3', frame: 240, tag: 'cash' },
  { scene: 'sc02', cam: 'cam1', frame: 120, tag: 'nopost', nopost: true },
  { scene: 'sc03', cam: 'cam1', frame: 120, tag: 'wide' },
  { scene: 'sc03', cam: 'cam2', frame: 200, tag: 'macro' },
  { scene: 'sc03', cam: 'cam4', frame: 240, tag: 'severed' },
  { scene: 'sc03', cam: 'cam1', frame: 120, tag: 'nopost', nopost: true },
  { scene: 'sc04', cam: 'cam1', frame: 120, tag: 'wide' },
  { scene: 'sc04', cam: 'cam2', frame: 200, tag: 'macro' },
  { scene: 'sc04', cam: 'cam3', frame: 250, tag: 'peak' },
  { scene: 'sc04', cam: 'cam1', frame: 120, tag: 'nopost', nopost: true },
];

const browser = await chromium.launch({
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
let page = null;

const FINAL_SHOTS = [
  { scene: 'sc01', cam: null, frame: 200, tag: 'final' },
  { scene: 'sc02', cam: 'cam1', frame: 120, tag: 'final' },
  { scene: 'sc03', cam: 'cam1', frame: 120, tag: 'final' },
  { scene: 'sc04', cam: 'cam1', frame: 120, tag: 'final' },
];
const shotList = args.set === 'final' ? FINAL_SHOTS : SHOTS;
let currentUrl = '';
for (const s of shotList) {
  if (only && !only.includes(s.scene)) continue;
  const url = `${baseUrl}/?scene=${s.scene}&clean=1&hud=0${s.nopost ? '&nopost=1' : ''}`;
  if (url !== currentUrl) {
    // Fresh page per scene URL: releases the previous WebGL context before the next scene creates one.
    if (page) await page.close();
    page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.error('[pageerror]', e.message));
    await page.goto(url, { waitUntil: 'networkidle', timeout: 180000 });
    await page.waitForFunction(() => !!window.__DOC_ENGINE__, null, { timeout: 120000 });
    await page.evaluate(async () => { await window.__DOC_ENGINE__?.isReady?.(); });
    currentUrl = url;
  }
  await page.evaluate(({ cam, frame }) => {
    const e = window.__DOC_ENGINE__;
    e.setHudVisible?.(false);
    if (cam) e.setCamera?.(cam);
    e.setFrame(frame);
  }, { cam: s.cam, frame: s.frame });
  await page.waitForTimeout(1500);
  await page.evaluate((frame) => window.__DOC_ENGINE__.setFrame(frame), s.frame);
  const dir = perSceneDirs ? path.join(outRoot, s.scene) : outRoot;
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${s.scene}_${s.tag}_${s.cam || 'main'}_f${s.frame}.png`);
  // Read the WebGL canvas back in the same task as setFrame (exact pixels; page.screenshot can
  // return a black compositor frame on integrated GPUs).
  const dataUrl = await page.evaluate((frame) => {
    window.__DOC_ENGINE__.setFrame(frame);
    const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    return c.toDataURL('image/png');
  }, s.frame);
  fs.writeFileSync(file, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
  console.log('saved', path.relative(process.cwd(), file));
}
const gl = await page.evaluate(() => {
  const c = document.createElement('canvas').getContext('webgl2');
  const d = c?.getExtension('WEBGL_debug_renderer_info');
  return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unknown';
});
console.log('GL renderer:', gl);
await browser.close();


