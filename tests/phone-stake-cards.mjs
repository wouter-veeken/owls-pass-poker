// Phone: anyone can open the full card from a bet's stake (solo mode, demo table).
import { launch, out } from './lib/harness.mjs';
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2.75 })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(process.argv[2] || 'http://localhost:8099/'); await page.waitForTimeout(1200);
let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };

// Dave's demo bet stakes card d-c6 (someone else's card)
const stake = page.locator('#mobile-app [data-action="inspect-card"][data-card-id="d-c6"]').first();
check('a stake in a phone bet card can be tapped', await stake.count() > 0);
if (await stake.count()) {
  await stake.tap(); await page.waitForTimeout(500);
  const open = await page.locator('#card-inspector-modal').isVisible().catch(() => false);
  const shown = await page.locator('#inspector-card-slot [data-card-id="d-c6"]').count();
  check('tapping it opens the full card', open && shown > 0);
  await page.screenshot({ path: out('phone-inspect.png') });
}
// The counter sheet's stake too
await page.keyboard.press('Escape'); await page.waitForTimeout(300);
await page.locator('#mobile-app [data-action="m-counter"]').first().tap(); await page.waitForTimeout(400);
check('the counter sheet’s stake can be tapped', await page.locator('#mobile-app .m-sheet [data-action="inspect-card"]').count() > 0);
console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close();
process.exit(failures || errors.length ? 1 : 0);
