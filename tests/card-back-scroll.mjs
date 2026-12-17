// Card backs scroll when their content doesn't fit (big viewer, flipped), on a computer and on a phone.
import { launch, out } from './lib/harness.mjs';
const browser = await launch();
let failures = 0; const errors = [];
for (const [label, viewport, touch] of [['computer', { width: 1440, height: 900 }, false], ['phone', { width: 390, height: 844 }, true]]) {
  const page = await (await browser.newContext({ viewport, isMobile: touch, hasTouch: touch })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(process.argv[2] || 'http://localhost:8099/'); await page.waitForTimeout(1200);
  await page.evaluate(async () => {
    const { addCard } = await import('/js/state.js'); const { cardFromTemplate } = await import('/js/model.js');
    const { openCardInspector } = await import('/js/ui/modals.js');
    const card = addCard(cardFromTemplate('frozen_pond'), { owner: 'wouter', history: Array.from({ length: 14 }, (_, i) => `Passed around the table, step ${i + 1}`) });
    openCardInspector(card.id);
  });
  await page.waitForTimeout(400);
  await page.locator('#inspector-card-slot').click(); await page.waitForTimeout(900); // flip to the back
  const box = await page.locator('#inspector-card-slot .tcg-card-back').boundingBox();
  if (touch) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.synthesizeScrollGesture', { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height * 0.6), yDistance: -300, gestureSourceType: 'touch' });
  } else {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 300);
  }
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    const back = document.querySelector('#inspector-card-slot .tcg-card-back');
    const scrollers = [...back.querySelectorAll('*')].filter((el) => el.scrollHeight > el.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(el).overflowY));
    return { scrolled: scrollers.some((el) => el.scrollTop > 0), scrollers: scrollers.length,
      stillFlipped: document.querySelector('#inspector-card-slot .tcg-card-scene').classList.contains('is-flipped') };
  });
  const ok = r.scrolled && r.stillFlipped;
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}: the back of a card scrolls  ${JSON.stringify(r)}`);
  await page.screenshot({ path: out(`back-scroll-${label}.png`) });
}
console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close();
process.exit(failures || errors.length ? 1 : 0);
