import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const output = path.resolve(import.meta.dirname, '..', 'qa', 'startup-frame-sources');
fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=d3d11'] });
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await context.addInitScript(() => {
  localStorage.setItem('chase-after-dark-graphics', 'Medium');
  window.__longTasks = [];
  try { new PerformanceObserver(list => { for (const e of list.getEntries()) window.__longTasks.push({ t: e.startTime, ms: e.duration }); }).observe({ type: 'longtask', buffered: true }); } catch {}
});
const page = await context.newPage();
await page.goto('http://127.0.0.1:8000/?qa=1&intro=1', { waitUntil: 'domcontentloaded' });
await page.locator('#startButton').click({ timeout: 60000 });
await page.evaluate(() => window.__afterDarkQA.clearProfile());
await page.keyboard.down('w');
await page.waitForTimeout(15000);
await page.keyboard.up('w');
const result = await page.evaluate(() => ({ top: window.__afterDarkQA.profileTimeline(), profile: window.__afterDarkQA.profile(), longTasks: window.__longTasks, snapshot: window.__afterDarkQA.snapshot() }));
fs.writeFileSync(path.join(output, 'metrics.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ top: result.top.slice(0, 12), longTasks: result.longTasks.slice(-12), profile: result.profile }));
await browser.close();
