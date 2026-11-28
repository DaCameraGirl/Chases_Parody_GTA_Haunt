import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const output = path.resolve(import.meta.dirname, '..', 'qa', 'startup-click');
fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=d3d11'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
await context.addInitScript(() => {
  localStorage.setItem('chase-after-dark-graphics', 'Low');
  window.__tasks = [];
  try { new PerformanceObserver(list => { for (const e of list.getEntries()) window.__tasks.push({ t: e.startTime, ms: e.duration }); }).observe({ type: 'longtask', buffered: true }); } catch {}
});
const page = await context.newPage();
await page.goto('http://127.0.0.1:8000/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !document.getElementById('startButton').disabled, undefined, { timeout: 60000 });
const cdp = await context.newCDPSession(page);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.start');
const clickedAt = await page.evaluate(() => { window.__clickedAt = performance.now(); return window.__clickedAt; });
await page.locator('#startButton').click();
await page.waitForTimeout(3000);
const { profile } = await cdp.send('Profiler.stop');
const nodes = new Map(profile.nodes.map(node => [node.id, node]));
const totals = new Map();
for (let i = 0; i < profile.samples.length; i++) {
  const frame = nodes.get(profile.samples[i])?.callFrame;
  const label = frame ? `${frame.functionName || '(anonymous)'} @ ${frame.url.split('/').pop()}:${frame.lineNumber + 1}` : '(unknown)';
  totals.set(label, (totals.get(label) || 0) + (profile.timeDeltas?.[i] || 0) / 1000);
}
const result = { clickedAt, tasks: await page.evaluate(() => window.__tasks.filter(t => t.t >= window.__clickedAt)), topSelfMs: [...totals].sort((a, b) => b[1] - a[1]).slice(0, 25) };
fs.writeFileSync(path.join(output, 'summary.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
await browser.close();
