// The side turned away is hidden outright (not just by backface-visibility), switching when the card is edge-on.
import { launch, out } from './lib/harness.mjs';
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1200, height: 900 } })).newPage();
await page.goto(process.argv[2] || 'http://localhost:8099/'); await page.waitForTimeout(1000);
await page.evaluate(async () => {
  const { addCard } = await import('/js/state.js'); const { cardFromTemplate } = await import('/js/model.js');
  (await import('/js/ui/modals.js')).openCardInspector(addCard(cardFromTemplate('frozen_pond'), { owner: 'wouter' }).id);
});
await page.waitForTimeout(400);
const sides = () => page.evaluate(() => {
  const scene = document.querySelector('#inspector-card-slot .tcg-card-scene');
  return [getComputedStyle(scene.querySelector('.tcg-card-front')).visibility, getComputedStyle(scene.querySelector('.tcg-card-back')).visibility].join('/');
});
const flip = () => page.evaluate(async () => (await import('/js/ui/modals.js')).flipInspectorCard());
const seen = { start: await sides() };
await flip(); await page.waitForTimeout(20); seen.flipStart = await sides();
await page.waitForTimeout(400); seen.flipped = await sides();
await flip(); await page.waitForTimeout(20); seen.backStart = await sides();
await page.waitForTimeout(400); seen.back = await sides();
const ok = seen.start === 'visible/hidden' && seen.flipStart === 'visible/hidden' && seen.flipped === 'hidden/visible'
  && seen.backStart === 'hidden/visible' && seen.back === 'visible/hidden';
console.log(`${ok ? 'PASS' : 'FAIL'}  only the side facing you is visible, switching when the card is edge-on  ${JSON.stringify(seen)}`);
await browser.close();
process.exit(ok ? 0 : 1);
