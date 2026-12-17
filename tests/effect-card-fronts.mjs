// Memory cards: every front (small and the big inspector card) only points to the back (chip); the back has the effect.
import { launch, out } from './lib/harness.mjs';
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1200, height: 900 } })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(process.argv[2] || 'http://localhost:8099/'); await page.waitForTimeout(1000);
const r = await page.evaluate(async () => {
  const { cardHTML } = await import('/js/ui/card-view.js');
  const { cardFromTemplate } = await import('/js/model.js');
  const card = { id: 'x', history: [], ...cardFromTemplate('frozen_pond') };
  return ['sm', 'md', 'lg'].map((size) => {
    const box = document.createElement('div');
    box.innerHTML = String(cardHTML(card, { size, interactive: false }));
    const front = box.querySelector('.tcg-card-front').textContent;
    const back = box.querySelector('.tcg-card-back').textContent;
    return { size, frontHasEffect: front.includes(card.effect), frontPoints: /Special effect! See back of card\./.test(front), backHasEffect: back.includes(card.effect) };
  });
});
const ok = r.every((x) => !x.frontHasEffect && x.frontPoints && x.backHasEffect);
console.log(`${ok ? 'PASS' : 'FAIL'}  fronts point to the back at every size  ${JSON.stringify(r)}`);
console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close();
process.exit(ok && !errors.length ? 0 : 1);
