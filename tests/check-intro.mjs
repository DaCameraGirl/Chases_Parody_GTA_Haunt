import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.goto('http://127.0.0.1:8000/?qa=1&intro=1', { waitUntil: 'domcontentloaded' });
await page.locator('#startButton').click({ timeout: 60000 });
const samples = await page.evaluate(() => new Promise(resolve => {
  const start = performance.now();
  const samples = [];
  const frame = () => {
    const t = performance.now() - start;
    samples.push({ t, intro: window.__afterDarkQA.snapshot().introActive, position: window.__afterDarkQA.cameraPose().position });
    if (t >= 5000) resolve(samples);
    else requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}));
const nearEnd = samples.filter(s => s.t > 3900 && s.t < 4700);
const distances = nearEnd.slice(1).map((s, i) => Math.hypot(...s.position.map((v, axis) => v - nearEnd[i].position[axis])));
const maxTransitionStep = Math.max(...distances);
assert(samples.some(s => s.intro) && samples.some(s => !s.intro), 'Opening did not complete');
assert(maxTransitionStep < .25, `Camera snapped ${maxTransitionStep.toFixed(3)} world units at intro end`);
assert.equal(errors.length, 0, errors.join('\n'));
console.log(JSON.stringify({ frames: samples.length, maxTransitionStep, errors }));
await browser.close();
