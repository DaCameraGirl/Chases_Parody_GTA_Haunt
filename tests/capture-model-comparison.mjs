import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const output = path.resolve(import.meta.dirname, '..', 'qa', 'model-comparison');
fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true,
  args: ['--enable-webgl', '--use-gl=angle', '--use-angle=d3d11'] });
const poses = {};
for (const version of ['before', 'after']) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  await context.addInitScript(() => localStorage.setItem('chase-after-dark-graphics', 'Medium'));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`http://127.0.0.1:8000/?qa=1${version === 'before' ? '&baseline-models' : ''}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    const s = window.__afterDarkQA?.snapshot();
    return s?.bodyReady && s?.clowns === 7;
  }, undefined, { timeout: 30000 });
  if (version === 'after') await page.waitForFunction(() => {
    const s = window.__afterDarkQA.snapshot();
    return s.heroCarReady && s.carnivalClownReady;
  });
  await page.locator('#startButton').click();
  await page.waitForFunction(() => !window.__afterDarkQA.snapshot().introActive, undefined, { timeout: 20000 });
  await page.addStyleTag({ content: '#afterDarkControls, #toast, #hud, #missionBanner { display: none !important; }' });
  poses[version] = {};
  for (const [subject, action] of [['car', 'showcaseHeroCar'], ['clown', 'showcaseCarnivalClown']]) {
    await page.evaluate(action => window.__afterDarkQA[action](), action);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    poses[version][subject] = await page.evaluate(() => window.__afterDarkQA.cameraPose());
    await page.screenshot({ path: path.join(output, `${subject}-${version}.png`) });
  }
  assert.deepEqual(errors, []);
  await context.close();
}
await browser.close();
for (const subject of ['car', 'clown']) {
  const a = poses.before[subject];
  const b = poses.after[subject];
  for (let i = 0; i < 3; i++) assert(Math.abs(a.position[i] - b.position[i]) < .001, `${subject} camera differs`);
}
fs.writeFileSync(path.join(output, 'camera-poses.json'), JSON.stringify(poses, null, 2));
console.log(JSON.stringify(poses));
