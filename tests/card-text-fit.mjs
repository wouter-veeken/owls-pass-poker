// No card's flavor text (or effect hint) is cut off on its front, at the sizes with text (sm, md).
import { launch, out } from './lib/harness.mjs';
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(process.argv[2] || 'http://localhost:8099/'); await page.waitForTimeout(1200);
const sizes = (process.argv[3] || 'md,sm').split(',');
const r = await page.evaluate(async (sizes) => {
  const { cardHTML } = await import('/js/ui/card-view.js');
  const { cardFromTemplate, awardCard } = await import('/js/model.js');
  const { CARD_CATALOG, AWARDS } = await import('/js/data/catalog.js');
  const cards = [...Object.keys(CARD_CATALOG).map((k) => cardFromTemplate(k)), ...AWARDS.map((a) => awardCard(a))];
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:0;top:0;display:flex;flex-wrap:wrap;gap:8px;z-index:99999;background:#fff';
  document.body.appendChild(host);
  const cropped = [];
  for (const size of sizes) {
    for (const card of cards) {
      host.innerHTML = String(cardHTML({ id: 'c', history: [], ...card }, { size, interactive: false }));
      await new Promise((res) => requestAnimationFrame(res));
      const front = host.querySelector('.tcg-card-front');
      const box = [...front.querySelectorAll('p')].map((p) => p.parentElement.parentElement).find(Boolean);
      const ps = [...front.querySelectorAll('p')];
      ps.forEach((p, i) => {
        const cut = p.scrollHeight > p.clientHeight + 1;
        const rect = p.getBoundingClientRect();
        const outside = box && rect.bottom > box.getBoundingClientRect().bottom + 1;
        const next = ps[i + 1]?.getBoundingClientRect();
        const overlaps = next && rect.bottom > next.top + 0.5;
        if (cut || outside || overlaps) {
          cropped.push(`${size} ${card.title}: "${p.textContent.trim().slice(0, 40)}…"${outside ? ' (spills out of the box)' : ''}${overlaps ? ' (runs into the next line)' : ''}`);
        }
      });
    }
  }
  host.remove();
  return { count: cards.length, cropped };
}, sizes);
console.log(`checked ${r.count} cards at ${sizes.join(', ')}`);
r.cropped.forEach((c) => console.log(`  cropped: ${c}`));
const ok = r.cropped.length === 0 && errors.length === 0;
console.log(ok ? 'PASS  no flavor text is cut off' : `FAIL  ${r.cropped.length} cut off`);
await browser.close();
process.exit(ok ? 0 : 1);
