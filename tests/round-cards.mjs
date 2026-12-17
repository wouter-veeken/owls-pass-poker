// Round cards (docs/ideas.md, "Round cards"), solo mode.
import { launch, out } from './lib/harness.mjs';
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(process.argv[2] || 'http://localhost:8099/'); await page.waitForTimeout(1200);
let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
const run = (src) => page.evaluate(new Function(`return (async () => {
  const m = { state: await import('/js/state.js'), round: await import('/js/game/round.js'), resolution: await import('/js/game/resolution.js'),
    selectors: await import('/js/selectors.js'), catalog: await import('/js/data/catalog.js'), art: await import('/js/data/art.js'), model: await import('/js/model.js') };
  const S = m.state.state;
  const DECK = ['eye_bleach', 'courtesy_flush', 'chainsaw_lullaby', 'dropshot', 'beer_farts', 'patio_chair_hernia', 'cable_spaghetti', 'vr_uppercut'];
  const roundCards = (id) => S.cards.filter((c) => DECK.includes(c.templateKey) && c.currentOwnerId === id).length;
  const nextRound = () => {
    if (S.round.phase === 'OPEN') m.round.lockRound();
    if (S.round.phase === 'LOCKED') m.round.startVoting();
    if (S.round.phase === 'VOTING') {
      ['first', 'second', 'third'].forEach((p, i) => m.resolution.quickSettlePodiumSlot(S.round.number, p, ['johnny', 'dave', 'bram'][i]));
      S.round.bets.filter((b) => !b.settled).forEach((b) => m.resolution.quickSettleBet(b.id, 'VOID'));
      if (S.bountyDraft) m.resolution.finishBountyDraft();
    }
    m.round.startNewRound('Test ' + (S.round.number + 1));
  };
  ${src}
})()`));

const cat = await run(`return DECK.map((k) => { const c = m.catalog.CARD_CATALOG[k]; return c && { k, points: c.points, set: c.set, lore: c.lore, art: Boolean(m.art.CARD_ART[c.artKey]) }; });`);
check('eight 1 PT round cards in Occupational Hazards, each with art',
  cat.every((c) => c && c.points === 1 && c.set === 'occupational_hazards' && c.art), JSON.stringify(cat.map((c) => c && `${c.k}:${c.points}:${c.set}:${c.art}`)));
check('the lines', cat[0]?.lore?.includes('100-inch projector') && cat[1]?.lore?.includes('We all know') && cat[2]?.lore?.includes('dying walrus') && cat[3]?.lore?.includes('bad decisions')
  && cat[4]?.lore?.includes('beer talking') && cat[5]?.lore?.includes('file a complaint') && cat[6]?.lore?.includes('Only scissors') && cat[7]?.lore?.includes('windmilling'));
check('the deck the game deals from has all eight', await run(`return JSON.stringify(m.catalog.ROUND_CARD_DECK) === JSON.stringify(DECK);`));

const dealt = await run(`
  m.state.getCard; const bas = m.selectors.getPlayer('bas'); bas.awayByChoice = true; bas.active = false;
  const before = Object.fromEntries(S.players.map((p) => [p.id, roundCards(p.id)]));
  nextRound();
  const after = Object.fromEntries(S.players.map((p) => [p.id, roundCards(p.id)]));
  return { before, after, feed: S.feedEvents.some((e) => /round card/i.test((e.text || '').replace(/<[^>]+>/g, ''))) };`);
const gained = Object.fromEntries(Object.keys(dealt.after).map((id) => [id, dealt.after[id] - dealt.before[id]]));
check('each active player gets one round card at round start', ['wouter', 'dave', 'johnny', 'bram'].every((id) => gained[id] === 1), JSON.stringify(gained));
check('a player who stepped away gets none', gained.bas === 0, JSON.stringify(gained));
check('the feed announces the round cards', dealt.feed);

const bonus = await run(`
  DECK.forEach((k) => m.state.addCard(m.model.cardFromTemplate(k), { owner: 'wouter' }));
  const prog = [null, m.selectors.getSetProgress('wouter').occupational_hazards];
  const card = S.cards.find((c) => c.templateKey === 'eye_bleach' && c.currentOwnerId === 'wouter');
  return { multiplier: prog?.[1]?.multiplier, cardMultiplier: m.selectors.cardMultiplier(card) };`);
check('no set bonus even with all eight', bonus.multiplier === 1 && bonus.cardMultiplier === 1, JSON.stringify(bonus));

console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
console.log(failures || errors.length ? `${failures} FAILED` : 'ALL PASS');
await browser.close();
process.exit(failures || errors.length ? 1 : 0);
