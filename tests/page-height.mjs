// Brave on Android: the page loads while the bottom toolbar is hidden (innerHeight too tall), then the toolbar
// comes back and innerHeight shrinks without a resize event. The page must shrink with it.
// Usage: node tests/page-height.mjs <table-server-url>
import { launch, out, reporter, signInAs } from './lib/harness.mjs';

const URL = process.argv[2] || 'http://localhost:8098/';
const browser = await launch();
const r = reporter();
const page = r.watch(await (await browser.newContext({ viewport: { width: 393, height: 688 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true })).newPage());
await page.addInitScript(() => {
  window.__fakeH = 744; // toolbar hidden while loading
  Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => window.__fakeH });
});
await page.goto(URL); await page.waitForTimeout(1200);
await signInAs(page, 'Wouter');
const measure = () => page.evaluate(() => ({
  appHeight: getComputedStyle(document.documentElement).getPropertyValue('--app-height').trim(),
  tabBarBottom: Math.round(document.querySelector('#mobile-app [data-sheet="hand"]').parentElement.getBoundingClientRect().bottom),
}));
const during = await measure();
await page.evaluate(() => { window.__fakeH = 688; }); // toolbar back, no resize event
await page.waitForTimeout(400);
const after = await measure();
r.check('the page follows the visible height without a resize event', after.appHeight === '688px' && after.tabBarBottom === 688,
  `toolbar hidden ${JSON.stringify(during)} -> back ${JSON.stringify(after)}`);
await page.screenshot({ path: out('page-height.png') });
await r.finish(browser);
