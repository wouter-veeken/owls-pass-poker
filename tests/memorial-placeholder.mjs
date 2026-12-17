// Memorial corner: a placeholder portrait when the photo is missing. Shared test server with its own memories dir.
import { launch, out } from './lib/harness.mjs';
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(process.argv[2] || 'http://localhost:8098/'); await page.waitForTimeout(1500);
const r = await page.evaluate(() => {
  const canvas = document.getElementById('memorial-photo');
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let painted = 0; for (let i = 3; i < data.length; i += 4) if (data[i] > 0) painted++;
  return { memorialShown: !document.getElementById('memorial').classList.contains('hidden'), canvasShown: !canvas.classList.contains('hidden'), painted,
    name: document.getElementById('memorial-name').textContent };
});
const ok = r.memorialShown && r.canvasShown && r.painted > 200;
console.log(`${ok ? 'PASS' : 'FAIL'}  placeholder portrait when the photo is missing  (${JSON.stringify(r)})`);
await page.locator('#memorial').screenshot({ path: out('memorial-placeholder.png') });
console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close();
process.exit(ok && !errors.length ? 0 : 1);
