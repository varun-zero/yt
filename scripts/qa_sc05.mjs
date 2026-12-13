#!/usr/bin/env node
// Scene 05 QA stills via canvas readback (exact pixels).  node scripts/qa_sc05.mjs --url=http://127.0.0.1:3000 --out=renders/qa_sc05_refine/after
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.join('=') || 'true'];
}));
const baseUrl = args.url || 'http://127.0.0.1:3000';
const out = path.resolve(args.out || 'renders/qa_sc05_refine/after');
const only = args.shots ? args.shots.split(',') : null;
const SHOTS = [
  ['shot_01_map_spread', 36], ['shot_01_map_spread', 255], ['shot_02_fbi_alert', 120],
  ['shot_03_title_card', 120], ['shot_04_cosmos_photo', 120], ['shot_05_atm_ledger', 120],
  ['shot_06_ar_macro', 120], ['shot_07_mules_dossier', 120], ['shot_08_un_p51_macro', 120],
  ['shot_09_four_records', 120], ['shot_10_verdict', 120],
];
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('[pageerror]', e.message.slice(0, 200)));
await page.goto(`${baseUrl}/?scene=sc05&clean=1&hud=0`, { waitUntil: 'networkidle', timeout: 180000 });
await page.waitForFunction(() => !!window.__DOC_ENGINE__, null, { timeout: 120000 });
await page.evaluate(async () => { await window.__DOC_ENGINE__.isReady?.(); window.__DOC_ENGINE__.setHudVisible?.(false); });
for (const [shot, frame] of SHOTS) {
  if (only && !only.some((s) => shot.includes(s))) continue;
  await page.evaluate(({ shot, frame }) => window.__DOC_ENGINE__.setShot(shot, frame), { shot, frame });
  await page.waitForTimeout(1200);
  const d = await page.evaluate(({ shot, frame }) => {
    window.__DOC_ENGINE__.setShot(shot, frame);
    window.__DOC_ENGINE__.setFrame(frame);
    const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    return c.toDataURL('image/png');
  }, { shot, frame });
  const file = path.join(out, `${shot}_f${String(frame).padStart(3, '0')}.png`);
  fs.writeFileSync(file, Buffer.from(d.slice(d.indexOf(',') + 1), 'base64'));
  console.log('saved', path.basename(file));
}
await browser.close();
