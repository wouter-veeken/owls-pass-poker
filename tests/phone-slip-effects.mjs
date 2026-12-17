// Phone bet slip, step 3: lists the effects of memory cards in the stake (solo mode).
import { launch, out } from './lib/harness.mjs';
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 393, height: 760 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(process.argv[2] || 'http://localhost:8099/'); await page.waitForTimeout(1200);
await page.evaluate(async () => {
  const { addCard } = await import('/js/state.js'); const { cardFromTemplate } = await import('/js/model.js');
  const { renderAll } = await import('/js/ui/render.js');
  addCard(cardFromTemplate('saturday_run'), { owner: 'wouter' }); renderAll();
});
const m = page.locator('#mobile-app');
const tap = async (sel, text) => { await (text ? m.locator(sel, { hasText: text }) : m.locator(sel)).first().tap(); await page.waitForTimeout(250); };
await tap('[data-action="m-open-slip"]');
await tap('[data-action="m-slip-set"][data-field="who"][data-value="bram"]');
await tap('[data-action="m-slip-set"][data-field="finish"][data-value="PLACE"]');
await tap('[data-action="m-place-step"][data-delta="1"]');
await tap('[data-slip-next]');
await tap('[data-action="m-pick-card"]', 'Saturday Run');
await tap('[data-action="m-slip-step"][data-step="3"]');
const text = await m.locator('.m-sheet').innerText();
await page.screenshot({ path: out('slip-effects.png') });
const ok = /3 · CHECK/.test(text) && /Saturday Run:\s*Runner’s high/.test(text);
console.log(ok ? 'PASS  step 3 lists the Saturday Run effect' : `FAIL  step 3 lists the Saturday Run effect\n${text}`);
console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close();
process.exit(ok && !errors.length ? 0 : 1);
