import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(import.meta.dirname, '..');
const output = path.join(root, 'qa', process.env.AFTER_DARK_URL ? 'hosted-preview' : 'after-dark');
const baseUrl = process.env.AFTER_DARK_URL || 'http://127.0.0.1:8000/';
fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader']
});
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: output, size: { width: 1280, height: 720 } }, acceptDownloads: true });
await context.addInitScript(() => localStorage.setItem('chase-after-dark-graphics', 'Low'));
let baselineFps = fs.existsSync(path.join(output, 'metrics.json'))
  ? JSON.parse(fs.readFileSync(path.join(output, 'metrics.json'), 'utf8')).baselineFps ?? null
  : null;
if (!process.env.SKIP_BASELINE && fs.existsSync(path.join(root, 'baseline-preview.html'))) {
  const before = await context.newPage();
  await before.goto(new URL('baseline-preview.html', baseUrl).href, { waitUntil: 'domcontentloaded' });
  await before.waitForTimeout(3000);
  await before.screenshot({ path: path.join(output, 'before-start.png') });
  baselineFps = await before.evaluate(() => new Promise(resolve => {
    let frames = 0;
    const start = performance.now();
    function count() {
      frames++;
      const seconds = (performance.now() - start) / 1000;
      if (seconds >= 2) resolve(Math.round(frames / seconds)); else requestAnimationFrame(count);
    }
    requestAnimationFrame(count);
  }));
  const beforeVideo = before.video();
  await before.close();
  if (beforeVideo) fs.unlinkSync(await beforeVideo.path());
}
const page = await context.newPage();
const errors = [];
const missing = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error' && !message.text().includes('404')) errors.push(message.text()); });
page.on('response', response => { if (response.status() >= 400) missing.push(`${response.status()} ${response.url()}`); });
const started = Date.now();
await page.goto(`${baseUrl}?qa=1`, { waitUntil: 'domcontentloaded' });
await page.locator('#afterDarkControls').waitFor({ timeout: 30000 });
const loadMs = Date.now() - started;
await page.waitForTimeout(8000);
const initial = await page.locator('#afterDarkPerf').textContent();
if (initial === 'Measuring…') console.log('Startup errors:', errors);
assert.match(initial, /fps/);
await page.screenshot({ path: path.join(output, 'after-start.png') });
await page.locator('#startButton').click();
const beforeMove = await page.evaluate(() => window.__afterDarkQA.snapshot());
await page.keyboard.down('w');
await page.waitForFunction(({ z }) => Math.abs(window.__afterDarkQA.snapshot().z - z) > 0.005, beforeMove, { timeout: 12000 });
await page.keyboard.up('w');
const afterMove = await page.evaluate(() => window.__afterDarkQA.snapshot());
assert.notEqual(afterMove.z, beforeMove.z, 'Walking should move Chase');
await page.evaluate(() => window.__afterDarkQA.visit(14, -5, 0));
await page.keyboard.press('e');
await page.waitForFunction(() => window.__afterDarkQA.snapshot().driving, undefined, { timeout: 7000 });
assert.equal((await page.evaluate(() => window.__afterDarkQA.snapshot())).driving, true, 'E should enter a car');
const carBefore = await page.evaluate(() => window.__afterDarkQA.snapshot());
await page.keyboard.down('w');
await page.waitForFunction(({ x, z }) => {
  const current = window.__afterDarkQA.snapshot();
  return current.carSpeed > 0 && Math.hypot(current.x - x, current.z - z) > 0.005;
}, carBefore, { timeout: 12000 });
await page.keyboard.up('w');
const carAfter = await page.evaluate(() => window.__afterDarkQA.snapshot());
assert.ok(carAfter.carSpeed > 0 && Math.hypot(carAfter.x - carBefore.x, carAfter.z - carBefore.z) > 0.005, 'Throttle should move the car');
await page.keyboard.press('e');
await page.waitForFunction(() => !window.__afterDarkQA.snapshot().driving, undefined, { timeout: 7000 });
assert.equal((await page.evaluate(() => window.__afterDarkQA.snapshot())).driving, false, 'E should exit a car');
await page.locator('#graphicsPreset').selectOption('Low');
assert.equal(await page.locator('#graphicsPreset').inputValue(), 'Low');
await page.locator('#graphicsPreset').selectOption('High');
await page.locator('#graphicsPreset').selectOption('Ultra');
await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
await page.locator('#graphicsPreset').selectOption('High');
await page.keyboard.press('p');
assert.equal(await page.locator('body').evaluate(el => el.classList.contains('photo-mode')), true);
const downloadPromise = page.waitForEvent('download');
await page.keyboard.press('c');
const download = await downloadPromise;
await download.saveAs(path.join(output, 'photo-capture.png'));
await page.keyboard.press('p');
assert.equal(await page.locator('body').evaluate(el => el.classList.contains('photo-mode')), false);
await page.evaluate(() => window.__afterDarkQA.visit(60, 48, Math.PI));
assert.equal((await page.evaluate(() => window.__afterDarkQA.snapshot())).attraction, 'Carousel');
await page.keyboard.press('e');
await page.waitForFunction(() => document.querySelector('#toast')?.textContent?.toLowerCase().includes('carousel'), undefined, { timeout: 7000 });
assert.match(await page.locator('#toast').textContent(), /carousel/i);
await page.evaluate(() => window.__afterDarkQA.visit(70, 35, Math.PI));
await page.waitForTimeout(1000);
await page.screenshot({ path: path.join(output, 'carnival-gameplay.png') });
await page.keyboard.press('p');
await page.screenshot({ path: path.join(output, 'carnival-photo-mode.png') });
await page.keyboard.press('p');
await page.waitForTimeout(1200);
await page.screenshot({ path: path.join(output, 'after-play.png') });
const perf = await page.locator('#afterDarkPerf').textContent();
const title = await page.title();
const hasWebgl = await page.locator('#scene').evaluate(el => !!el.getContext('webgl2'));
const gpuRenderer = await page.locator('#scene').evaluate(el => {
  const gl = el.getContext('webgl2');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unavailable';
});
const video = page.video();
await context.close();
if (video) {
  const source = await video.path();
  fs.copyFileSync(source, path.join(output, 'gameplay.webm'));
  fs.unlinkSync(source);
}
const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
await mobileContext.addInitScript(() => localStorage.setItem('chase-after-dark-graphics', 'Low'));
const mobilePage = await mobileContext.newPage();
mobilePage.on('pageerror', error => errors.push(`mobile: ${error.message}`));
await mobilePage.goto(baseUrl, { waitUntil: 'domcontentloaded' });
await mobilePage.locator('#afterDarkControls').waitFor({ timeout: 30000 });
await mobilePage.locator('#startButton').click();
await mobilePage.screenshot({ path: path.join(output, 'mobile-gameplay.png') });
const mobileControlsVisible = await mobilePage.locator('#afterDarkControls').isVisible();
assert.equal(mobileControlsVisible, true);
await mobileContext.close();
await browser.close();
fs.writeFileSync(path.join(output, 'metrics.json'), JSON.stringify({ baselineFps, loadMs, perf, gpuRenderer, title, hasWebgl, mobileControlsVisible, errors, missing }, null, 2));
assert.equal(errors.length, 0, `Browser errors: ${errors.join('\n')}`);
assert.equal(hasWebgl, true);
console.log(JSON.stringify({ baselineFps, loadMs, perf, gpuRenderer, title, hasWebgl, mobileControlsVisible, errors, missing, output }, null, 2));
