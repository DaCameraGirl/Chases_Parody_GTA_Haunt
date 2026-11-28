import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(import.meta.dirname, '..');
const output = path.join(root, 'qa', process.env.TRACE_LABEL || 'medium-trace');
fs.mkdirSync(output, { recursive: true });
const seconds = Number(process.env.TRACE_SECONDS || 75);
const executablePath = process.env.TRACE_BROWSER === 'edge' ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' : 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const baseUrl = process.env.TRACE_URL || 'http://127.0.0.1:8000/';
const query = `${process.env.TRACE_INTRO === '1' ? '?qa=1&intro=1' : '?qa=1'}${process.env.TRACE_GPU_TIMING === '1' ? '&gpu-timing=1' : ''}`;
const browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=d3d11'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
await context.addInitScript(() => {
  localStorage.setItem('chase-after-dark-graphics', 'Medium');
  window.__traceQA = { frames: [], longTasks: [], draws: [] };
  let previous = 0;
  function frame(now) {
    if (window.__traceQA.active && previous) window.__traceQA.frames.push({ t: now, ms: now - previous });
    previous = now;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  try { new PerformanceObserver(list => { for (const e of list.getEntries()) window.__traceQA.longTasks.push({ t: e.startTime, ms: e.duration }); }).observe({ type: 'longtask', buffered: true }); } catch {}
});
for (let i = 0; i < Number(process.env.TRACE_WARM_PAGES ?? 2); i++) {
  const warm = await context.newPage();
  await warm.goto(new URL(query, baseUrl).toString(), { waitUntil: 'domcontentloaded' });
  await warm.locator('#startButton').click({ timeout: 60000 });
  await warm.waitForTimeout(2000);
  await warm.close();
}
const page = await context.newPage();
const navigationStarted = Date.now();
await page.goto(new URL(query, baseUrl).toString(), { waitUntil: 'domcontentloaded' });
await page.locator('#startButton').click({ timeout: 60000 });
const controlsReadyMs = Date.now() - navigationStarted;
const renderer = await page.evaluate(() => {
  const gl = document.getElementById('scene').getContext('webgl2');
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return { renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unavailable', timerQuery: !!gl.getExtension('EXT_disjoint_timer_query_webgl2') };
});
const cdp = await context.newCDPSession(page);
const traceEvents = [];
let traceComplete;
const completed = new Promise(resolve => { traceComplete = resolve; });
cdp.on('Tracing.dataCollected', ({ value }) => {
  for (const e of value) {
    if (e.ph !== 'X' && e.name !== 'trace-start') continue;
    if (e.ph === 'X' && (e.dur || 0) < 5000 && !/GC|Compile|Shader/i.test(e.name)) continue;
    traceEvents.push({ name: e.name, cat: e.cat, ts: e.ts, dur: e.dur || 0, pid: e.pid, tid: e.tid });
  }
});
cdp.on('Tracing.tracingComplete', traceComplete);
await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,blink.user_timing,v8,gpu', transferMode: 'ReportEvents' });
await cdp.send('Profiler.enable');
await cdp.send('Profiler.start');
const markNow = await page.evaluate(() => { performance.mark('trace-start'); window.__traceQA.active = true; return performance.now(); });
await page.keyboard.down('w');
for (let i = 0; i < Math.ceil(seconds / 5); i++) {
  await page.waitForTimeout(Math.min(5000, seconds * 1000 - i * 5000));
  const draw = await page.evaluate(() => ({ t: performance.now(), profile: window.__afterDarkQA.profile(), heap: performance.memory?.usedJSHeapSize ?? null, snapshot: window.__afterDarkQA.snapshot() }));
  await page.evaluate(value => window.__traceQA.draws.push(value), draw);
  await page.keyboard.up(i % 2 ? 'a' : 'w');
  await page.keyboard.down(i % 2 ? 'w' : 'a');
}
await page.keyboard.up('w'); await page.keyboard.up('a');
const { profile } = await cdp.send('Profiler.stop');
await cdp.send('Tracing.end');
await completed;
const data = await page.evaluate(() => ({ ...window.__traceQA, resources: performance.getEntriesByType('resource').filter(e => e.name.includes('.glb')).map(e => ({ name: e.name.split('/').pop(), startMs: e.startTime, durationMs: e.duration, transferSize: e.transferSize })), snapshot: window.__afterDarkQA.snapshot(), gpuTiming: window.__afterDarkQA.gpuTiming() }));
const mark = traceEvents.find(e => e.name === 'trace-start');
const offsetUs = mark ? mark.ts - markNow * 1000 : null;
const topFrames = data.frames.sort((a, b) => b.ms - a.ms).slice(0, 25);
const byName = new Map();
for (const e of traceEvents) {
  const item = byName.get(e.name) || { count: 0, totalMs: 0, maxMs: 0 };
  item.count++; item.totalMs += e.dur / 1000; item.maxMs = Math.max(item.maxMs, e.dur / 1000);
  byName.set(e.name, item);
}
const nodes = new Map(profile.nodes.map(n => [n.id, n]));
const cpu = new Map();
for (let i = 0; i < profile.samples.length; i++) {
  const f = nodes.get(profile.samples[i])?.callFrame;
  const name = f ? `${f.functionName || '(anonymous)'} @ ${f.url.split('/').pop()}:${f.lineNumber + 1}` : '(unknown)';
  cpu.set(name, (cpu.get(name) || 0) + (profile.timeDeltas?.[i] || 0) / 1000);
}
const result = {
  seconds, browser: process.env.TRACE_BROWSER || 'chrome', baseUrl, intro: process.env.TRACE_INTRO === '1', renderer, controlsReadyMs, markNow, traceMarkFound: !!mark, frameCount: data.frames.length,
  topFrames: topFrames.map(f => ({ ...f, events: offsetUs === null ? [] : traceEvents.filter(e => e.ts < f.t * 1000 + offsetUs && e.ts + e.dur > (f.t - f.ms) * 1000 + offsetUs).sort((a, b) => b.dur - a.dur).slice(0, 12).map(e => ({ name: e.name, ms: e.dur / 1000, category: e.cat })) })),
  preStartLongTasks: data.longTasks.filter(t => t.t < markNow), longTasks: data.longTasks.filter(t => t.t >= markNow), draws: data.draws, resources: data.resources, snapshot: data.snapshot, gpuTiming: data.gpuTiming,
  traceTopTotal: [...byName].sort((a, b) => b[1].totalMs - a[1].totalMs).slice(0, 40),
  traceTopMax: [...byName].sort((a, b) => b[1].maxMs - a[1].maxMs).slice(0, 30),
  gcEvents: traceEvents.filter(e => /GC|CollectGarbage|V8\.GC/i.test(e.name)).sort((a, b) => b.dur - a.dur).slice(0, 30),
  cpuTopSelfMs: [...cpu].sort((a, b) => b[1] - a[1]).slice(0, 35)
};
fs.writeFileSync(path.join(output, 'summary.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ renderer, frameCount: result.frameCount, topFrames: result.topFrames.slice(0, 8), longTasks: result.longTasks.slice(0, 8), traceTopMax: result.traceTopMax.slice(0, 10), cpuTop: result.cpuTopSelfMs.slice(0, 12) }));
await browser.close();
