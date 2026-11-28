import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const output = path.resolve(import.meta.dirname, '..', 'qa', 'startup-cpu');
fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=d3d11'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
await context.addInitScript(() => localStorage.setItem('chase-after-dark-graphics', 'Medium'));
for (let i = 0; i < 2; i++) {
  const warm = await context.newPage();
  await warm.goto('http://127.0.0.1:8000/', { waitUntil: 'domcontentloaded' });
  await warm.locator('#startButton').click({ timeout: 60000 });
  await warm.waitForTimeout(3000);
  await warm.close();
}
const page = await context.newPage();
await page.goto('http://127.0.0.1:8000/', { waitUntil: 'domcontentloaded' });
const cdp = await context.newCDPSession(page);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.start');
await page.locator('#startButton').click({ timeout: 60000 });
await page.keyboard.down('w');
await page.waitForTimeout(60000);
await page.keyboard.up('w');
const { profile } = await cdp.send('Profiler.stop');
const byId = new Map(profile.nodes.map(node => [node.id, node]));
const totals = new Map();
for (let i = 0; i < profile.samples.length; i++) {
  const node = byId.get(profile.samples[i]);
  const frame = node?.callFrame;
  const label = frame ? `${frame.functionName || '(anonymous)'} @ ${frame.url.split('/').pop()}:${frame.lineNumber + 1}` : '(unknown)';
  totals.set(label, (totals.get(label) || 0) + (profile.timeDeltas?.[i] || 0) / 1000);
}
const topSelfMs = [...totals].sort((a, b) => b[1] - a[1]).slice(0, 30);
const result = { durationMs: (profile.endTime - profile.startTime) / 1000, samples: profile.samples.length, topSelfMs, heap: await page.evaluate(() => performance.memory?.usedJSHeapSize ?? null) };
fs.writeFileSync(path.join(output, 'summary.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
await browser.close();
