import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
for (const angle of ['d3d11', 'default']) {
  try {
    const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true,
      args: angle === 'default' ? ['--enable-webgl'] : ['--enable-webgl', '--use-gl=angle', '--use-angle=d3d11'] });
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:8000/?qa=1', { waitUntil: 'domcontentloaded' });
    await page.locator('#afterDarkControls').waitFor({ timeout: 30000 });
    const renderer = await page.locator('#scene').evaluate(canvas => {
      const gl = canvas.getContext('webgl2');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unavailable';
    });
    console.log(JSON.stringify({ angle, renderer }));
    await browser.close();
  } catch (error) { console.log(JSON.stringify({ angle, error: String(error) })); }
}
