import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const output = path.resolve(import.meta.dirname, '..', 'qa', 'chase-review');
fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true,
  args: ['--enable-webgl', '--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.goto('http://127.0.0.1:8000/?qa=1', { waitUntil: 'domcontentloaded' });
await page.locator('#afterDarkControls').waitFor();
await page.waitForFunction(() => window.__afterDarkQA.snapshot().bodyReady);
await page.locator('#startButton').click();
await page.evaluate(() => window.__afterDarkQA.visit(-18, 18, 0));
await page.waitForTimeout(4500);
await page.addStyleTag({ content: '#afterDarkControls, #toast { display: none !important; }' });
for (const [label, yaw, pitch, distance, height] of [
  ['front-close', 0, 0, 1.2, 3.02],
  ['side-close', Math.PI / 2, 0, 1.2, 3.02],
  ['full-body', 0, 0.08, 6.2, 1.6]
]) {
  await page.evaluate(([a, b, c, d]) => window.__afterDarkQA.frameChase(a, b, c, d), [yaw, pitch, distance, height]);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.screenshot({ path: path.join(output, `${label}.png`) });
}
await browser.close();
if (errors.length) throw Error(errors.join('\n'));
console.log(output);
