// Ghost of Xaverius (docs/ideas.md, "Ghost of Xaverius"), solo mode on the demo table (starts at round 3).
import { launch, out } from './lib/harness.mjs';
const URL = process.argv[2] || 'http://localhost:8099/';
const browser = await launch();
const errors = [];
let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
async function open(viewport) {
  const page = await (await browser.newContext({ viewport, ...(viewport.width < 768 ? { isMobile: true, hasTouch: true } : {}) })).newPage();
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style'); s.textContent = '#toast-container{display:none!important}'; document.head.appendChild(s);
  }));
  await page.goto(URL); await page.waitForTimeout(1200);
  return page;
}
const run = (page, src) => page.evaluate(new Function(`return (async () => {
  const m = { state: await import('/js/state.js'), round: await import('/js/game/round.js'), resolution: await import('/js/game/resolution.js'),
    wagers: await import('/js/game/wagers.js'), selectors: await import('/js/selectors.js'), config: await import('/js/config.js'),
    catalog: await import('/js/data/catalog.js'), render: await import('/js/ui/render.js') };
  const S = m.state.state;
  const GHOST = m.config.GHOST_ID;
  const ghostBet = () => S.round.bets.find((b) => b.bettorId === GHOST);
  const finish = (outcome = 'VOID') => {
    if (S.round.phase === 'OPEN') m.round.lockRound();
    if (S.round.phase === 'LOCKED') m.round.startVoting();
    if (S.round.phase === 'VOTING') {
      ['first', 'second', 'third'].forEach((p, i) => m.resolution.quickSettlePodiumSlot(S.round.number, p, ['johnny', 'dave', 'bram'][i]));
      S.round.bets.filter((b) => !b.settled).forEach((b) => m.resolution.quickSettleBet(b.id, b.bettorId === GHOST ? outcome : 'VOID'));
      if (S.bountyDraft) m.resolution.finishBountyDraft();
    }
  };
  const nextRound = (outcome) => { finish(outcome); m.round.startNewRound('Test ' + (S.round.number + 1)); m.render.renderAll(); };
  ${src}
})()`));

const page = await open({ width: 1440, height: 900 });

// Round 4: he joins and bets with an unrevealed memory card
const r4 = await run(page, `
  const memoryKeys = Object.entries(m.catalog.CARD_CATALOG).filter(([, t]) => t.memory).map(([k]) => k);
  const revealedBefore = memoryKeys.filter((k) => S.cards.some((c) => c.templateKey === k));
  const before = { ghost: Boolean(m.selectors.getPlayer(GHOST)), round: S.round.number };
  nextRound();
  const bet = ghostBet();
  const stake = bet && bet.stakedCardIds.map((id) => m.selectors.getCard(id));
  return { before, round: S.round.number, ghost: Boolean(m.selectors.getPlayer(GHOST)),
    onLeaderboard: m.selectors.getRankedPlayers().some((p) => p.id === GHOST),
    joinLine: S.feedEvents.some((e) => /Ghost of Xaverius/.test((e.text || '').replace(/<[^>]+>/g, ''))),
    bet: bet && { type: bet.type, a: bet.targetA, b: bet.targetB, verb: bet.verb, label: bet.label },
    stake: stake && stake.map((c) => ({ key: c.templateKey, memory: Boolean(c.memory), wasRevealed: revealedBefore.includes(c.templateKey), staked: c.currentOwnerId })),
    clock: S.round.betEndsAt, verbs: m.config.GHOST_VERBS };`);
check('no ghost before round 4', !r4.before.ghost && r4.before.round === 3, JSON.stringify(r4.before));
check('round 4: he joins, with a feed line, and is on the leaderboard', r4.ghost && r4.onLeaderboard && r4.joinLine);
check('round 4: he bets one unrevealed memory card', r4.stake?.length === 1 && r4.stake[0].memory && !r4.stake[0].wasRevealed && r4.stake[0].staked === 'STAKED', JSON.stringify(r4.stake));
const humans = ['wouter', 'dave', 'johnny', 'bram', 'bas'];
const validBet = (b, verbs) => b && ['WINNER', 'LAST', 'PLACE', 'H2H'].includes(b.type) && humans.includes(b.a) && (b.type !== 'H2H' || (humans.includes(b.b) && b.b !== b.a && verbs.includes(b.verb)));
check('his bet targets players (never himself), with one of his verbs', validBet(r4.bet, r4.verbs), JSON.stringify(r4.bet));
check('his bet doesn’t start the betting clock', r4.clock === null, String(r4.clock));

// He's not a player in other ways
const notPlayer = await run(page, `
  m.round.lockRound(); m.round.startVoting(); m.render.renderAll();
  const podiumButtons = [...document.querySelectorAll('[data-action="podium-vote"]')].map((b) => b.dataset.playerId);
  const targets = [...document.querySelectorAll('#bet-target-a option')].map((o) => o.value);
  const typed = (await import('/js/game/roster.js')).signInWithPin('Ghost of Xaverius', '1234');
  return { active: m.selectors.getActivePlayers().map((p) => p.id), podiumButtons, targets, rosterHasGhost: !typed.error,
    roundCards: S.cards.filter((c) => c.category === 'Round Card' && c.currentOwnerId === GHOST).length };`);
check('not in the ready check or votes', !notPlayer.active.includes(r4.ghost && 'ghost-xaverius') && notPlayer.active.length > 0, JSON.stringify(notPlayer.active));
check('not offered for the podium', !notPlayer.podiumButtons.includes('ghost-xaverius') && notPlayer.podiumButtons.length > 0);
check('players can’t bet on him', !notPlayer.targets.includes('ghost-xaverius') && notPlayer.targets.length > 0);
check('nobody can sign in as him', !notPlayer.rosterHasGhost);
check('he gets no round cards', notPlayer.roundCards === 0);

// Rounds 5 and 6: no bet; round 7: a bet. Then many rounds: variety, no verb twice in a row, valid stakes
const many = await run(page, `
  const seen = [];
  for (let i = 0; i < 39; i++) {
    nextRound();
    const b = ghostBet();
    seen.push({ round: S.round.number, type: b?.type ?? null, verb: b?.verb ?? null, a: b?.targetA, b: b?.targetB, stakes: b?.stakedCardIds.length ?? 0 });
  }
  return seen;`);
const ghostRounds = many.filter((r) => r.type).map((r) => r.round);
check('he bets in rounds 7, 10, 13 … and not in between', ghostRounds.slice(0, 4).join() === '7,10,13,16' && ghostRounds.every((n) => (n - 4) % 3 === 0), ghostRounds.join());
const h2h = many.filter((r) => r.type === 'H2H');
check('variety: finish bets and head-to-heads both appear', h2h.length > 0 && many.some((r) => r.type && r.type !== 'H2H'), many.filter((r) => r.type).map((r) => r.type).join());
const consecutive = many.filter((r) => r.type).every((r, i, arr) => i === 0 || !r.verb || r.verb !== [...arr.slice(0, i)].reverse().find((x) => x.verb)?.verb);
check('never the same verb twice in a row', consecutive, h2h.map((r) => r.verb).join(', '));
check('every ghost bet stakes exactly one card', many.filter((r) => r.type).every((r) => r.stakes === 1));

// House win: he drafts automatically, so the round can close
const draft = await run(page, `
  while (!ghostBet() || ghostBet().settled) nextRound();
  m.state.moveCards(m.selectors.getBountyCards().map((c) => c.id), 'bram');
  const ids = [1, 2, 3].map((p) => m.state.addCard({ title: 'Bounty ' + p, points: p, category: 'Bank Mint', artKey: 'bank_mint' }, { owner: 'BOUNTY' }).id);
  const points = ghostBet().points;
  // Settle his bet as a win before the podium vote could settle a "finishes 1st" bet for him.
  m.round.lockRound(); m.round.startVoting();
  m.resolution.quickSettleBet(ghostBet().id, 'YES');
  finish('VOID');
  return { points, draftOpen: Boolean(S.bountyDraft), owners: ids.map((id) => m.selectors.getCard(id).currentOwnerId), phase: S.round.phase };`);
const bestFit = Math.min(3, draft.points); // bounty cards are worth 1, 2 and 3 PT
check('house win: he drafts by himself, most valuable card that fits first, and the round closes',
  !draft.draftOpen && draft.owners[bestFit - 1] === 'ghost-xaverius' && draft.phase === 'CLOSED', JSON.stringify(draft));

// Countering him and winning takes his card
const counter = await run(page, `
  do { nextRound(); } while (!ghostBet());
  const bet = ghostBet();
  const stakeId = bet.stakedCardIds[0];
  const mine = m.state.addCard({ title: 'Counter stake', points: bet.points, category: 'Bank Mint', artKey: 'bank_mint' }, { owner: 'wouter' });
  m.state.setSessionPlayer('wouter');
  m.wagers.counterBet(bet.id, [mine.id]);
  // Settle his bet as a loss before the podium vote could settle a "finishes 1st" bet for him.
  m.round.lockRound(); m.round.startVoting();
  m.resolution.quickSettleBet(bet.id, 'NO');
  finish('VOID');
  return { stakeOwner: m.selectors.getCard(stakeId).currentOwnerId };`);
check('counter him and win: his card is yours', counter.stakeOwner === 'wouter', JSON.stringify(counter));

// Stake fallbacks: a card he holds, then a Bounty Pile card, then no bet
const fallback = await run(page, `
  const memoryKeys = Object.entries(m.catalog.CARD_CATALOG).filter(([, t]) => t.memory).map(([k]) => k);
  const allRevealed = memoryKeys.every((k) => S.cards.some((c) => c.templateKey === k));
  const toNextGhostRound = () => { do { nextRound(); } while (!((S.round.number - 4) % 3 === 0)); };
  m.state.moveCards(m.selectors.getBountyCards().map((c) => c.id), 'bram');
  const keepsake = m.state.addCard({ title: 'Ghost hand card', points: 2, category: 'Bank Mint', artKey: 'bank_mint' }, { owner: GHOST });
  const held = m.selectors.getPlayableHand(GHOST).length;
  toNextGhostRound();
  const fromHand = { held, staked: m.selectors.getPlayableHand(GHOST).length === held - 1 && ghostBet()?.stakedCardIds.length === 1 };
  finish('VOID');
  m.state.moveCards(m.selectors.getPlayableHand(GHOST).map((c) => c.id), 'bram');
  const pile = m.state.addCard({ title: 'Pile card', points: 2, category: 'Bank Mint', artKey: 'bank_mint' }, { owner: 'BOUNTY' });
  m.state.moveCards(m.selectors.getBountyCards().filter((c) => c.id !== pile.id).map((c) => c.id), 'bram');
  toNextGhostRound();
  const fromPile = ghostBet()?.stakedCardIds[0] === pile.id;
  finish('VOID');
  m.state.moveCards(m.selectors.getPlayableHand(GHOST).map((c) => c.id), 'bram');
  m.state.moveCards(m.selectors.getBountyCards().map((c) => c.id), 'bram');
  toNextGhostRound();
  return { allRevealed, fromHand, fromPile, none: !ghostBet() };`);
check('when all memory cards are out: he stakes a card he holds', fallback.allRevealed && fallback.fromHand.held > 0 && fallback.fromHand.staked, JSON.stringify(fallback));
check('with an empty hand: a card from the Bounty Pile', fallback.fromPile);
check('with nothing at all: no bet', fallback.none);

// Nobody can become him: not by name, not by id, not by registering his name
const signin = await run(page, `
  const roster = await import('/js/game/roster.js');
  const byName = m.selectors.findPlayerByName('ghost of xaverius');
  roster.signIn(GHOST);
  const signedInAsGhost = m.state.session.playerId === GHOST;
  const reg = roster.registerPlayer('Ghost of Xaverius', 'owl');
  m.state.setSessionPlayer(GHOST);
  const currentIsGhost = m.selectors.getCurrentPlayer()?.id === GHOST;
  m.state.setSessionPlayer('wouter');
  return { byName: byName?.id ?? null, signedInAsGhost, reg: reg && { error: reg.error ?? null, duplicate: reg.duplicate?.id ?? null }, currentIsGhost };`);
check('nobody can sign in as him by name or id', signin.byName === null && !signin.signedInAsGhost, JSON.stringify(signin));
check('nobody can register his name', Boolean(signin.reg?.error) && !signin.reg?.duplicate, JSON.stringify(signin.reg));
check('a device that somehow has his id counts as signed out', !signin.currentIsGhost);

// Feed: the night-sky block on a computer, the ghost card on a phone; anyone can open his card
const desktopBlock = await run(page, `
  m.state.addCard({ title: 'Ghost keepsake', points: 2, category: 'Bank Mint', artKey: 'bank_mint' }, { owner: GHOST });
  do { nextRound(); } while (!ghostBet());
  m.render.renderAll();
  const block = document.querySelector('.ghost-bet');
  return { block: Boolean(block), inspect: Boolean(block?.querySelector('[data-action="inspect-card"]')), text: block?.innerText.replace(/\\s+/g, ' ').slice(0, 120) };`);
check('computer feed: the ghost block, with his card to open', desktopBlock.block && desktopBlock.inspect && /Ghost of Xaverius bets:/.test(desktopBlock.text || ''), JSON.stringify(desktopBlock));
await page.screenshot({ path: out('ghost-desktop.png') });

const phone = await open({ width: 390, height: 844 });
const phoneCard = await run(phone, `
  nextRound(); // round 4: his first bet
  m.render.renderAll();
  const card = document.querySelector('#mobile-app .ghost-bet');
  return { card: Boolean(card), inspect: Boolean(card?.querySelector('[data-action="inspect-card"]')), counter: Boolean(card?.querySelector('[data-action="m-counter"]')),
    text: card?.innerText.replace(/\\s+/g, ' ').slice(0, 100) };`);
const footer = await run(phone, `
  m.state.setSessionPlayer('bas');
  const basCard = m.state.addCard({ title: 'Bas stake', points: 1, category: 'Bank Mint', artKey: 'bank_mint' }, { owner: 'bas' });
  m.wagers.postBet({ type: 'H2H', targetA: 'bas', targetB: 'dave', verb: 'outfoxes' }, [basCard.id]);
  const basBet = S.round.bets.find((b) => b.bettorId === 'bas');
  m.state.setSessionPlayer('wouter');
  const mine = m.state.addCard({ title: 'Wouter stake', points: 1, category: 'Bank Mint', artKey: 'bank_mint' }, { owner: 'wouter' });
  m.wagers.counterBet(basBet.id, [mine.id]);
  m.render.renderAll();
  return document.querySelector('#mobile-app .ghost-bet')?.innerText.replace(/\\s+/g, ' ') ?? '';`);
check('phone: while betting is open, it doesn’t claim nobody countered him', !/Nobody countered/.test(footer) && /Against the house/.test(footer), footer.slice(-80));
check('phone: the ghost card with his card to open and a counter button', phoneCard.card && phoneCard.inspect && phoneCard.counter && /Ghost of Xaverius bets:/.test(phoneCard.text || ''), JSON.stringify(phoneCard));
await phone.screenshot({ path: out('ghost-phone.png') });

console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
if (errors.length) failures++;
console.log(failures ? `${failures} FAILED` : 'ALL PASS');
await browser.close();
process.exit(failures ? 1 : 0);
