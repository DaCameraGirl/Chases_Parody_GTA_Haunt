import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(import.meta.dirname, '..');
const label = process.env.PROFILE_LABEL || 'before';
const entry = process.env.PROFILE_ENTRY || 'index.html';
const output = path.join(root, 'qa', `performance-${label}`);
fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--enable-webgl', '--use-gl=angle', '--use-angle=d3d11']
});
const results = [];
for (const preset of (process.env.PROFILE_PRESETS || 'Low,Medium,High,Ultra').split(',')) {
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    ...(preset === 'Medium' ? { recordVideo: { dir: output, size: { width: 1280, height: 720 } } } : {})
  });
  await context.addInitScript(value => localStorage.setItem('chase-after-dark-graphics', value), preset);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const started = Date.now();
  await page.goto(`http://127.0.0.1:8000/${entry}?qa=1${process.env.PROFILE_QUERY || ''}`, { waitUntil: 'domcontentloaded' });
  await page.locator('#afterDarkControls').waitFor({ timeout: 30000 });
  const controlsMs = Date.now() - started;
  await page.waitForFunction(() => {
    const s = window.__afterDarkQA?.snapshot();
    return s?.bodyReady && s?.clowns >= 7;
  }, undefined, { timeout: 30000 });
  const assetsMs = Date.now() - started;
  let upgradedAssetsMs = null;
  if (!process.env.PROFILE_QUERY?.includes('baseline-models')) {
    await page.waitForFunction(() => {
      const s = window.__afterDarkQA.snapshot();
      return s.heroCarReady && s.carnivalClownReady;
    }, undefined, { timeout: 30000 });
    upgradedAssetsMs = Date.now() - started;
  }
  const gpuRenderer = await page.locator('#scene').evaluate(canvas => {
    const gl = canvas.getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unavailable';
  });
  await page.locator('#startButton').click();
  await page.waitForFunction(() => window.__afterDarkQA.snapshot().musicPlaying, undefined, { timeout: 15000 });
  await page.waitForFunction(() => !window.__afterDarkQA.snapshot().introActive, undefined, { timeout: 15000 });
  await page.evaluate(() => window.__afterDarkQA.stageDrive());
  await page.keyboard.press('e');
  await page.waitForFunction(() => window.__afterDarkQA.snapshot().driving, undefined, { timeout: 10000 });
  await page.evaluate(() => window.__afterDarkQA.clearProfile());
  const routeStart = await page.evaluate(() => window.__afterDarkQA.snapshot());
  await page.keyboard.down('w');
  if (process.env.PROFILE_ROUTE === 'carnival') {
    await page.waitForTimeout(3000);
    await page.keyboard.down('d');
    await page.waitForTimeout(750);
    await page.keyboard.up('d');
    await page.waitForTimeout(3250);
  } else {
    await page.waitForTimeout(7000);
  }
  await page.keyboard.up('w');
  const routeEnd = await page.evaluate(() => window.__afterDarkQA.snapshot());
  const profile = await page.evaluate(() => window.__afterDarkQA.profile());
  const fpsText = await page.locator('#afterDarkPerf').textContent();
  await page.screenshot({ path: path.join(output, `${preset.toLowerCase()}-end.png`) });
  const video = page.video();
  await context.close();
  if (video) {
    const source = await video.path();
    fs.renameSync(source, path.join(output, 'medium-drive.webm'));
  }
  if (errors.length || routeStart.musicStarts !== 1 || routeEnd.musicStarts !== 1 || routeEnd.musicTime <= routeStart.musicTime || !routeEnd.driving) {
    throw new Error(`Gameplay or audio regression on ${preset}: ${JSON.stringify({ routeStart, routeEnd, errors })}`);
  }
  results.push({ preset, controlsMs, assetsMs, upgradedAssetsMs, gpuRenderer, routeStart, routeEnd, profile, fpsText, errors });
  console.log(JSON.stringify(results.at(-1)));
}
await browser.close();
fs.writeFileSync(path.join(output, 'metrics.json'), JSON.stringify(results, null, 2));
