// Rounds must not get stuck at resolution (solo mode, fake clock).
// 1. Nobody votes on the podium: the vote timer settles it and the round closes.
// 2. A house-bet winner never drafts: after 60 s the bank pays the rest and the round closes.
// 3. A draft saved without a deadline (older tables) expires on the next tick.
import { launch, out } from './lib/harness.mjs';
const URL = process.argv[2] || 'http://localhost:8099/';
const browser = await launch();
const errors = [];
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.clock.install({ time: new Date('2026-12-17T20:00:00') });
await page.goto(URL); await page.clock.runFor(1500);

const run = (src) => page.evaluate(new Function(`return (async () => {
  const m = { state: await import('/js/state.js'), wagers: await import('/js/game/wagers.js'), round: await import('/js/game/round.js'),
    resolution: await import('/js/game/resolution.js'), selectors: await import('/js/selectors.js') };
  const S = m.state.state;
  const closeAndOpen = () => {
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

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };

// 1. No podium votes at all
await run(`closeAndOpen(); m.round.lockRound(); m.round.startVoting();`);
await page.clock.runFor(62000);
const c1 = await run(`const res = m.selectors.getResolution(S.round.number);
  return { phase: S.round.phase, slots: Object.fromEntries(Object.entries(res.podium.slots).map(([k, v]) => [k, v.settled ? v.winnerId : 'open'])) };`);
check('no podium votes: timer settles the podium and the round closes', c1.phase === 'CLOSED', JSON.stringify(c1));

// 2. Dave wins a house bet and never drafts
await run(`
  closeAndOpen();
  m.state.moveCards(m.selectors.getBountyCards().map((c) => c.id), 'bram');
  m.state.addCard({ title: 'Bounty 1', points: 1, category: 'Bank Mint', artKey: 'bank_mint' }, { owner: 'BOUNTY' });
  const daveCard = m.state.addCard({ title: 'Dave stake', points: 2, category: 'Bank Mint', artKey: 'bank_mint' }, { owner: 'dave' });
  m.state.setSessionPlayer('dave');
  m.wagers.postBet({ type: 'H2H', targetA: 'dave', targetB: 'bram', verb: 'outdrafts' }, [daveCard.id]);
  m.state.setSessionPlayer('wouter');
  m.round.lockRound(); m.round.startVoting();
  ['first', 'second', 'third'].forEach((p, i) => m.resolution.quickSettlePodiumSlot(S.round.number, p, ['johnny', 'wouter', 'bram'][i]));
  m.resolution.quickSettleBet(S.round.bets.find((b) => b.bettorId === 'dave').id, 'YES');`);
const c2a = await run(`return { draft: S.bountyDraft?.winnerId, phase: S.round.phase,
  countdown: document.querySelector('#bounty-draft-modal [data-countdown="draft"]')?.textContent?.trim() };`);
await page.clock.runFor(62000);
const c2b = await run(`return { draft: S.bountyDraft?.winnerId ?? null, phase: S.round.phase,
  bankPaid: S.feedEvents.some((e) => /Bank minted/.test(e.text || '') && e.actorId === 'dave') };`);
check('absent winner: the draft shows a countdown', c2a.draft === 'dave' && /^[01]:\d\d$/.test(c2a.countdown || ''), JSON.stringify(c2a));
check('absent winner: after 60 s the bank pays and the round closes', c2b.draft === null && c2b.phase === 'CLOSED' && c2b.bankPaid, JSON.stringify(c2b));

// 3. A draft saved without a deadline
await run(`
  closeAndOpen(); m.round.lockRound(); m.round.startVoting();
  ['first', 'second', 'third'].forEach((p, i) => m.resolution.quickSettlePodiumSlot(S.round.number, p, ['johnny', 'wouter', 'bram'][i]));
  S.round.phase = 'VOTING';
  S.bountyDraft = { winnerId: 'dave', betLabel: 'Old bet', totalPts: 1, remainingPts: 1, draftedTitles: [] };`);
await page.clock.runFor(2500);
const c3 = await run(`return { draft: S.bountyDraft?.winnerId ?? null, phase: S.round.phase };`);
check('draft without a deadline expires on the next tick and the round closes', c3.draft === null && c3.phase === 'CLOSED', JSON.stringify(c3));

console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
if (errors.length) failures++;
console.log(failures ? `${failures} FAILED` : 'ALL PASS');
await browser.close();
process.exit(failures ? 1 : 0);
