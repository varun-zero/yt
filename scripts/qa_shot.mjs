#!/usr/bin/env node
// Quick look-dev contact sheet for one sc05 shot:  node scripts/qa_shot.mjs shot_03_title_card 20,90,140,190
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const shot = process.argv[2];
const frames = (process.argv[3] || '20,90,140,190').split(',').map(Number);
const dir = `renders/qa_sc05_reimagined/${shot}`;
fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
p.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)));
p.on('console', (m) => { if (m.type() === 'error') console.log('[err]', m.text().slice(0, 300)); });
await p.goto('http://127.0.0.1:3000/?scene=sc05&clean=1&hud=0', { waitUntil: 'networkidle' });
await p.waitForFunction(() => !!window.__DOC_ENGINE__, null, { timeout: 90000 });
await p.evaluate(async (s) => { const e = window.__DOC_ENGINE__; await e.isReady?.(); e.setShot(s, 1); }, shot);
await p.waitForTimeout(3000);
const files = [];
for (const f of frames) {
  const d = await p.evaluate((f) => {
    window.__DOC_ENGINE__.setFrame(f);
    const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    return c.toDataURL('image/jpeg', 0.9);
  }, f);
  const file = `${dir}/f${String(f).padStart(3, '0')}.jpg`;
  fs.writeFileSync(file, Buffer.from(d.split(',')[1], 'base64'));
  files.push(file);
}
await b.close();
const py = `from PIL import Image\nfs=${JSON.stringify(files)}\ns=Image.new('RGB',(1920,1080))\nfor i,f in enumerate(fs[:4]): s.paste(Image.open(f).resize((960,540)),((i%2)*960,(i//2)*540))\ns.save('${dir}/sheet.jpg',quality=85)`;
execFileSync('python', ['-c', py]);
console.log(`${dir}/sheet.jpg`);
