// Rules on a fake clock (solo): starter values, the betting clock, the exact-place bonus and Prescient, and
// purging bets from old saves. Usage: node tests/rules.mjs <solo-url>
import { launch, reporter } from './lib/harness.mjs';
const URL = process.argv[2] || 'http://localhost:8099/';
const browser = await launch();
const r = reporter();
const { check } = r;
const page = r.watch(await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage());
await page.clock.install({ time: new Date('2026-12-17T20:00:00') });
await page.goto(URL); await page.clock.runFor(1500);

const game = (fn, arg) => page.evaluate(async ([src, a]) => {
  const m = {
    state: await import('/js/state.js'), wagers: await import('/js/game/wagers.js'), round: await import('/js/game/round.js'),
    resolution: await import('/js/game/resolution.js'), selectors: await import('/js/selectors.js'),
  };
  return new Function('m', 'a', `return (async () => { ${src} })()`)(m, a);
}, [fn, arg]);

// 1. Betting timer: starts at the first ready-up, locks the round after 120 s
const starters = await game(`
  const { CARD_CATALOG, STARTER_HAND } = await import('/js/data/catalog.js');
  return STARTER_HAND.map((k) => CARD_CATALOG[k].title + ' ' + CARD_CATALOG[k].points).join(', ');`);
check('starter hand values', starters === 'Babi Pangang Spek 3, Lukewarm Beer 1, Blue Screen of Death 2', starters);
check('the betting clock hasn’t started before anyone readies up', (await game('return m.state.state.round.betEndsAt')) === null);
await game('m.round.toggleReady(); return true;');
const left = await game('return m.selectors.betSecondsLeft()');
check('the first ready-up starts a 2-minute betting clock', left === 120, `${left} s`);
await page.clock.runFor(121000);
const phase = await game('return m.state.state.round.phase');
check('when the clock runs out, the round locks', phase === 'LOCKED', phase);

// 2. Three correct exact-place calls: +2 bonus each time, Prescient on the third
const hits = [];
for (let i = 1; i <= 4; i++) {
  const res = await game(`
    const { state, session } = m.state;
    const n = state.round.number;
    if (state.round.phase === 'LOCKED') m.round.startVoting();
    else {
      // The Ghost of Xaverius bets from round 4: take his bet out, so it can't clash with ours.
      state.round.bets.filter((b) => b.bettorId === 'ghost-xaverius').forEach((b) => m.state.moveCards(b.stakedCardIds, b.bettorId));
      state.round.bets = state.round.bets.filter((b) => b.bettorId !== 'ghost-xaverius');
      const card = m.selectors.getPlayableHand(session.playerId).find((c) => c.points > 0);
      m.wagers.postBet({ type: 'PLACE', targetA: 'bas', place: 2 }, [card.id]);
      m.round.lockRound();
      m.round.startVoting();
    }
    m.resolution.quickSettlePodiumSlot(n, 'first', 'johnny');
    m.resolution.quickSettlePodiumSlot(n, 'second', 'bas');
    m.resolution.quickSettlePodiumSlot(n, 'third', 'dave');
    state.round.bets.filter((b) => !b.settled).forEach((b) => m.resolution.quickSettleBet(b.id, 'VOID'));
    if (state.bountyDraft) m.resolution.finishBountyDraft();
    const mine = state.round.bets.find((b) => b.bettorId === session.playerId);
    const result = { round: n, myBet: mine && mine.label + ' -> ' + mine.outcome, phase: state.round.phase,
      spotOn: state.cards.filter((c) => c.title === 'Spot On' && c.currentOwnerId === 'wouter').length,
      prescient: state.cards.filter((c) => c.templateKey === 'prescient').map((c) => c.currentOwnerId) };
    m.round.startNewRound('Test round ' + (n + 1));
    return result;`);
  hits.push(res);
}
const spotOns = hits.map((h) => h.spotOn).join(',');
check('every correct exact-place call mints a Spot On bonus card', spotOns === '0,1,2,3', spotOns);
check('the third correct call earns Prescient, once', hits[2].prescient.length === 0 && hits[3].prescient.join() === 'wouter', JSON.stringify(hits.map((h) => h.prescient)));
const prescientLine = await game(`return m.state.state.feedEvents.filter((e) => /Prescient/.test(e.text || '')).map((e) => e.text.replace(/<[^>]+>/g, ''))[0]`);
check('the feed announces Prescient', /Saw that coming/.test(prescientLine ?? ''), prescientLine);

// 3. An old save with a Top 2 bet: purged on load, as if it never existed
await game(`
  const { state, saveState } = m.state;
  const card = state.cards.find((c) => c.currentOwnerId === 'wouter' && c.points > 0);
  card.currentOwnerId = 'STAKED'; card.stakedOwnerId = 'wouter';
  state.round.bets.push({ id: 'bet-top2', bettorId: 'wouter', type: 'PODIUM', targetA: 'wouter', label: 'Wouter finishes Top 2', stakedCardIds: [card.id], points: card.points, counter: null, votes: {}, settled: false, outcome: null });
  state.feedEvents.push({ id: 'e-top2', kind: 'BET', betId: 'bet-top2', time: '20:00' });
  saveState();
  const saved = JSON.parse(localStorage.getItem('owls_pass_poker_v1'));
  saved.version = 4;
  localStorage.setItem('owls_pass_poker_v1', JSON.stringify(saved));
  window.__top2Card = card.id;
  localStorage.setItem('top2card', card.id);
  return true;`);
await page.reload(); await page.clock.runFor(1500);
const oldSave = await game(`
  const { state } = m.state;
  const id = localStorage.getItem('top2card');
  const card = state.cards.find((c) => c.id === id);
  return { top2Bets: [...state.round.bets, ...state.pastBets].filter((b) => b.type === 'PODIUM').length,
           feedEvent: state.feedEvents.some((e) => e.betId === 'bet-top2'), cardBackWith: card.currentOwnerId, version: JSON.parse(localStorage.getItem('owls_pass_poker_v1')).version };`);
check('an old save’s Top 2 bet is purged and its card returned', oldSave.top2Bets === 0 && !oldSave.feedEvent && oldSave.cardBackWith === 'wouter', JSON.stringify(oldSave));
await r.finish(browser);
