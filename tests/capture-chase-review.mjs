import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const output = path.resolve(import.meta.dirname, '..', process.env.CHASE_REVIEW_OUTPUT || 'qa/chase-review');
fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true,
  args: ['--enable-webgl', '--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.goto(new URL('?qa=1', process.env.AFTER_DARK_URL || 'http://127.0.0.1:8000/').toString(), { waitUntil: 'domcontentloaded' });
await page.locator('#afterDarkControls').waitFor();
await page.waitForFunction(() => window.__afterDarkQA.snapshot().bodyReady);
await page.locator('#startButton').click();
await page.evaluate(() => window.__afterDarkQA.visit(-18, 18, 0));
await page.waitForTimeout(4500);
await page.addStyleTag({ content: '#afterDarkControls, #toast { display: none !important; }' });
const checkHead = async (phase) => {
  const all = await page.evaluate(() => window.__afterDarkQA.inspectChaseHead());
  const entry = Object.values(all).find(v => v.active);
  assert(entry, `${phase}: active body missing`);
  const [width, height] = entry.headSize;
  const bottom = entry.headCenter[1] - height / 2;
  const neckTop = entry.neckBridgeCenter[1] + .17;
  assert(width > .72 && width < .9, `${phase}: head width ${width}`);
  assert(height > .63 && height < .8, `${phase}: head height ${height}`);
  assert(Math.abs(entry.headCenter[0] - entry.neckWorld[0]) < .05, `${phase}: head misaligned left/right`);
  assert(bottom < neckTop && bottom > neckTop - .28, `${phase}: head disconnected from neck`);
  assert(entry.neckBridgeVisible, `${phase}: neck hidden`);
  return { phase, ...entry, bottom, neckTop };
};
const measurements = [await checkHead('idle-long-sleeve')];
await page.screenshot({ path: path.join(output, 'gameplay-distance.png') });
const beforeWalk = await page.evaluate(() => window.__afterDarkQA.snapshot());
await page.keyboard.down('w');
await page.waitForTimeout(900);
await page.screenshot({ path: path.join(output, 'walking.png') });
measurements.push(await checkHead('walking-long-sleeve'));
await page.keyboard.up('w');
const afterWalk = await page.evaluate(() => window.__afterDarkQA.snapshot());
assert(Math.hypot(afterWalk.x - beforeWalk.x, afterWalk.z - beforeWalk.z) > .2, 'walking did not move Chase');
await page.evaluate(() => window.__afterDarkQA.visit(-18, 18, 0));
await page.waitForTimeout(600);
for (const [label, yaw, pitch, distance, height] of [
  ['front-close', 0, 0, 1.2, 3.02],
  ['side-close', Math.PI / 2, 0, 1.2, 3.02],
  ['rear-close', Math.PI, 0, 1.2, 3.02],
  ['full-body', 0, 0.08, 6.2, 1.6]
]) {
  await page.evaluate(([a, b, c, d]) => window.__afterDarkQA.frameChase(a, b, c, d), [yaw, pitch, distance, height]);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.screenshot({ path: path.join(output, `${label}.png`) });
}
await page.waitForFunction(() => !!window.__afterDarkQA.inspectChaseHead().man, undefined, { timeout: 20000 });
const bodyMaterials = await page.evaluate(() => window.__afterDarkQA.inspectChaseBody());
for (const [variant, parts] of Object.entries(bodyMaterials)) {
  const shirt = parts.find(part => part.name === 'Shirt');
  assert(shirt && shirt.roughness >= .9 && shirt.metallic < .03 && shirt.fabric && shirt.uv, `${variant}: shirt is not matte textured fabric`);
  assert.equal(shirt.morphTargets, 0, `${variant}: unexpected morph targets`);
}
await page.evaluate(() => document.querySelector('.bodySwitcherBtn[data-body="man"]').click());
measurements.push(await checkHead('idle-man'));
await page.evaluate(() => window.__afterDarkQA.frameChase(0, .08, 6.2, 1.6));
await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
await page.screenshot({ path: path.join(output, 'man-variant-unmasked.png') });
await page.evaluate(() => document.querySelector('.bodySwitcherBtn[data-body="longsleeve"]').click());
await page.keyboard.press('p');
await page.evaluate(() => window.__afterDarkQA.visit(-33, -16.5, 0));
await page.keyboard.press('e');
await page.waitForFunction(() => window.__afterDarkQA.snapshot().disguised, undefined, { timeout: 5000 });
measurements.push(await checkHead('disguised-long-sleeve'));
await page.evaluate(() => window.__afterDarkQA.visit(-18, 18, 0));
await page.keyboard.down('w');
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(output, 'disguised-walking.png') });
measurements.push(await checkHead('disguised-walking-long-sleeve'));
await page.keyboard.up('w');
await page.evaluate(() => window.__afterDarkQA.visit(-18, 18, 0));
await page.waitForTimeout(600);
await page.evaluate(() => window.__afterDarkQA.frameChase(0, .08, 6.2, 1.6));
await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
await page.screenshot({ path: path.join(output, 'disguise-full-body.png') });
await page.waitForFunction(() => !!window.__afterDarkQA.inspectChaseHead().man, undefined, { timeout: 20000 });
await page.evaluate(() => document.querySelector('.bodySwitcherBtn[data-body="man"]').click());
measurements.push(await checkHead('disguised-man'));
await page.evaluate(() => window.__afterDarkQA.frameChase(0, .08, 6.2, 1.6));
await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
await page.screenshot({ path: path.join(output, 'man-variant-full-body.png') });
fs.writeFileSync(path.join(output, 'measurements.json'), JSON.stringify({ beforeWalk, afterWalk, measurements, bodyMaterials }, null, 2));
await browser.close();
if (errors.length) throw Error(errors.join('\n'));
console.log(output);
