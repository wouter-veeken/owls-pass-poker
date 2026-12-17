// Full-screen sheets on a POCO-sized phone with a fake 110 px browser toolbar over the bottom of the page.
// Usage: node tests/phone-sheets.mjs <table-server-url>
import { launch, out, reporter, signInAs } from './lib/harness.mjs';
const URL = process.argv[2] || 'http://localhost:8097/';
const TOOLBAR = 110;
const browser = await launch();
const r = reporter();
const errors = r.errors;

for (const [w, h] of [[393, 873], [393, 640], [360, 560]]) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 12; POCO X3 NFC) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${w}x${h}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${w}x${h}: ${m.text()}`); });
  await page.addInitScript((tb) => document.addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style');
    s.textContent = `#toast-container{display:none!important} #fake-toolbar{position:fixed;left:0;right:0;bottom:0;height:${tb}px;background:rgba(200,0,0,.45);z-index:9999;pointer-events:none}`;
    document.head.appendChild(s);
    const bar = document.createElement('div'); bar.id = 'fake-toolbar'; document.body.appendChild(bar);
  }), TOOLBAR);
  await page.goto(URL); await page.waitForTimeout(1200);
  await signInAs(page, 'Wouter');
  const m = page.locator('#mobile-app');
  const tap = async (sel) => { await m.locator(sel).first().tap(); await page.waitForTimeout(250); };
  const cdp = await ctx.newCDPSession(page);

  // Measure a sheet: primary button and clock in view, and whether a real touch swipe brings the last row above the toolbar.
  const measureSheet = async (label, primarySel) => {
    const before = await page.evaluate(({ sel, tb }) => {
      const sheet = document.querySelector('#mobile-app .m-sheet');
      const btn = sel ? sheet.querySelector(sel) : null;
      const clock = sheet.querySelector('[data-countdown]');
      const b = btn?.getBoundingClientRect();
      return {
        sheetTop: Math.round(sheet.getBoundingClientRect().top),
        btn: btn ? (b.top >= 0 && b.bottom <= window.innerHeight - tb ? 'clear' : 'COVERED') : 'none',
        clock: clock ? clock.textContent.trim() : 'no clock',
      };
    }, { sel: primarySel, tb: TOOLBAR });
    const body = m.locator('.m-sheet [data-keep-scroll]');
    const bb = await body.boundingBox();
    await cdp.send('Input.synthesizeScrollGesture', { x: Math.round(bb.x + bb.width / 2), y: Math.round(bb.y + bb.height * 0.6), yDistance: -2000, speed: 3000, gestureSourceType: 'touch' });
    await page.waitForTimeout(400);
    const after = await page.evaluate((tb) => {
      const body = document.querySelector('#mobile-app .m-sheet [data-keep-scroll]');
      const rows = [...body.children].filter((el) => el.offsetHeight > 0);
      const last = rows[rows.length - 1].getBoundingClientRect();
      return { scrolled: body.scrollTop, lastRow: last.bottom <= window.innerHeight - tb ? 'above toolbar' : `HIDDEN (bottom ${Math.round(last.bottom)} of ${window.innerHeight - tb})` };
    }, TOOLBAR);
    r.check(`${w}x${h} ${label}: sheet fills the screen, the button is clear of the toolbar, the last row scrolls above it`,
      before.sheetTop === 0 && before.btn !== 'COVERED' && after.lastRow === 'above toolbar',
      `clock ${before.clock}, button ${before.btn}, swiped ${after.scrolled}px, last row ${after.lastRow}`);
  };

  if (!(await m.locator('[data-countdown="bet"]').count())) await tap('[data-action="toggle-ready"]');
  await tap('[data-action="m-open-slip"]');
  await tap('[data-action="m-slip-set"][data-field="finish"][data-value="PLACE"]');
  await measureSheet('step 1 finish', '[data-slip-next]');
  await tap('[data-action="m-slip-set"][data-field="kind"][data-value="H2H"]');
  await tap('[data-action="m-slip-set"][data-field="verb"][data-value="custom"]');
  await measureSheet('step 1 custom h2h', '[data-slip-next]');
  await m.locator('.m-sheet [data-keep-scroll]').evaluate((el) => el.scrollTo(0, 0));
  await tap('[data-action="m-slip-set"][data-field="verb"][data-value="beats"]');
  await tap('[data-slip-next]');
  await measureSheet('step 2', '[data-action="m-slip-step"][data-step="3"]');
  await tap('[data-action="m-quick-stake"]');
  await tap('[data-action="m-slip-step"][data-step="3"]');
  await measureSheet('step 3', '[data-action="m-place-bet"]');
  if (w === 393 && h === 640) await page.screenshot({ path: out('sheet-step3.png') });
  await tap('[data-action="m-slip-step"][data-step="2"]');
  const backOk = await m.locator('.m-sheet').innerText().then((t) => t.includes('2 · YOUR STAKE'));
  await tap('[data-action="m-close-sheet"]');
  await tap('[data-action="m-sheet"][data-sheet="ranks"]');
  await measureSheet('ranks', null);
  await tap('[data-action="m-close-sheet"]');
  r.check(`${w}x${h}: the back button works and the sheet closes`, backOk && !(await m.locator('.m-sheet').count()));
  await ctx.close();
}
await r.finish(browser);
