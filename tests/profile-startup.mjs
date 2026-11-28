import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(import.meta.dirname, '..');
const output = path.join(root, 'qa', `startup-${process.env.STARTUP_LABEL || 'before'}`);
fs.mkdirSync(output, { recursive: true });
const executablePath = process.env.STARTUP_BROWSER === 'edge' ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' : 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=d3d11'] });
const results = [];
const seconds = Number(process.env.STARTUP_SECONDS || 60);
const percentile = (values, fraction) => values.length ? values[Math.min(values.length - 1, Math.floor(values.length * fraction))] : null;
for (const preset of (process.env.STARTUP_PRESETS || 'Low,Medium').split(',')) {
  const context = await browser.newContext({ viewport: { width: Number(process.env.STARTUP_WIDTH || 1280), height: Number(process.env.STARTUP_HEIGHT || 900) }, deviceScaleFactor: 1 });
  await context.addInitScript(value => localStorage.setItem('chase-after-dark-graphics', value), preset);
  await context.addInitScript(() => {
    window.__startupQA = { frames: [], longTasks: [], started: 0 };
    let previous = 0;
    const frame = now => {
      if (window.__startupQA.started && previous) window.__startupQA.frames.push({ t: now - window.__startupQA.started, ms: now - previous });
      previous = now;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    try { new PerformanceObserver(list => { for (const e of list.getEntries()) window.__startupQA.longTasks.push({ t: e.startTime, ms: e.duration, name: e.name }); }).observe({ type: 'longtask', buffered: true }); } catch {}
  });
  let page = await context.newPage();
  for (const session of (process.env.STARTUP_SESSIONS || 'cold,refresh,repeated').split(',')) {
    if (session === 'repeated') { await page.close(); page = await context.newPage(); }
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const navStart = Date.now();
    if (session === 'refresh') await page.reload({ waitUntil: 'domcontentloaded' });
    else await page.goto(process.env.AFTER_DARK_URL || 'http://127.0.0.1:8000/', { waitUntil: 'domcontentloaded' });
    await page.locator('#startButton').waitFor({ timeout: 30000 });
    const domMs = Date.now() - navStart;
    await page.locator('#startButton').click({ timeout: 60000 });
    const controlsMs = Date.now() - navStart;
    await page.evaluate(() => { window.__startupQA.started = performance.now(); });
    await page.keyboard.down('w');
    const segments = Math.max(1, Math.ceil(seconds / 10));
    for (let i = 0; i < segments; i++) {
      await page.waitForTimeout(Math.min(10000, seconds * 1000 - i * 10000));
      await page.keyboard.up(i % 2 ? 'a' : 'w');
      await page.keyboard.down(i % 2 ? 'w' : 'a');
    }
    await page.keyboard.up('w'); await page.keyboard.up('a');
    const raw = await page.evaluate(() => ({ ...window.__startupQA, now: performance.now(), resources: performance.getEntriesByType('resource').filter(e => e.name.includes('.glb')).map(e => ({ name: e.name.split('/').pop(), startMs: e.startTime, durationMs: e.duration, transferSize: e.transferSize, decodedBodySize: e.decodedBodySize })), heap: performance.memory?.usedJSHeapSize ?? null, renderer: (() => { const gl = document.getElementById('scene').getContext('webgl2'); const ext = gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unavailable'; })() }));
    const frames = raw.frames.filter(f => f.t >= 0 && f.t <= seconds * 1000 && f.ms > 0);
    const frameMs = frames.map(f => f.ms).sort((a, b) => a - b);
    const lowCount = Math.max(1, Math.ceil(frameMs.length * .01));
    const worstOnePercent = frameMs.slice(-lowCount);
    const bins = [[0, 10], [10, 30], [30, 60]].map(([a, b]) => { const v = frames.filter(f => f.t >= a * 1000 && f.t < b * 1000).map(f => f.ms).sort((x, y) => x - y); return { seconds: `${a}-${b}`, frames: v.length, p50Ms: percentile(v, .5), p95Ms: percentile(v, .95), p99Ms: percentile(v, .99), worstMs: v.at(-1) ?? null }; });
    const result = { browser: process.env.STARTUP_BROWSER || 'chrome', url: process.env.AFTER_DARK_URL || 'http://127.0.0.1:8000/', preset, session, seconds, domMs, controlsMs, renderer: raw.renderer, startTimeMs: raw.started, frames: frames.length, p50Ms: percentile(frameMs, .5), p95Ms: percentile(frameMs, .95), p99Ms: percentile(frameMs, .99), worstMs: frameMs.at(-1) ?? null, onePercentLowFps: 1000 / (worstOnePercent.reduce((a, b) => a + b, 0) / lowCount), bins, topSpikes: [...frames].sort((a, b) => b.ms - a.ms).slice(0, 12), preStartLongTasks: raw.longTasks.filter(t => t.t < raw.started).sort((a, b) => b.ms - a.ms).slice(0, 20), longTasks: raw.longTasks.filter(t => t.t >= raw.started && t.t <= raw.started + seconds * 1000).sort((a, b) => b.ms - a.ms), resources: raw.resources, heap: raw.heap, errors };
    results.push(result);
    fs.writeFileSync(path.join(output, 'metrics.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify({ preset, session, controlsMs, p95Ms: result.p95Ms, worstMs: result.worstMs, onePercentLowFps: result.onePercentLowFps, longTasks: result.longTasks.slice(0, 3) }));
  }
  await context.close();
}
await browser.close();
