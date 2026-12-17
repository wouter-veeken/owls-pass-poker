// "Round in progress" panel while a round is locked (solo, demo table at round 3 with two bets).
import { launch, out } from './lib/harness.mjs';
const browser = await launch();
let failures = 0; const errors = [];
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
for (const [label, viewport] of [['computer', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
  const page = await (await browser.newContext({ viewport, deviceScaleFactor: 2 })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(process.argv[2] || 'http://localhost:8099/'); await page.waitForTimeout(1200);
  const panel = () => page.evaluate((lab) => {
    const el = lab === 'phone' ? document.querySelector('#mobile-app .round-live') : document.querySelector('#round-live-panel:not(.hidden) .round-live');
    return el ? { text: el.innerText.replace(/\s+/g, ' '), ticker: el.querySelector('.live-ticker')?.innerText.replace(/\s+/g, ' ') ?? '',
      end: Boolean(el.querySelector('[data-action="end-match"]')), owl: Boolean(el.querySelector('.live-owl svg')) } : null;
  }, label);
  const open = await panel();
  check(`${label}: no panel while betting is open`, open === null, JSON.stringify(open));
  await page.evaluate(async () => {
    const { lockRound } = await import('/js/game/round.js');
    const { renderAll } = await import('/js/ui/render.js');
    lockRound(); renderAll();
  });
  await page.waitForTimeout(600);
  const live = await panel();
  check(`${label}: a locked round shows the panel with the owl, the round and END MATCH`,
    live && /MATCH IN PROGRESS|IN PROGRESS/.test(live.text) && /locked/i.test(live.text) && live.end && live.owl, JSON.stringify(live));
  check(`${label}: the ticker runs through this round's bets`, live && /Dave owns Wouter/.test(live.ticker) && /Bram finishes last/.test(live.ticker), live?.ticker);
  const el = label === 'phone' ? '#mobile-app .round-live' : '#round-live-panel .round-live';
  await page.locator(el).screenshot({ path: out(`live-${label}.png`) });
}
console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close();
process.exit(failures || errors.length ? 1 : 0);
