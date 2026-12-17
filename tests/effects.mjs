// Memory card effects (plan: docs/superpowers/plans/2026-12-17-memory-card-effects.md), solo mode.
// Usage: node effects-check.mjs [baseUrl]   Prints PASS/FAIL per check; exit code 1 on any failure.
import { launch, out } from './lib/harness.mjs';
const URL = process.argv[2] || 'http://localhost:8099/';
const browser = await launch();
const errors = [];
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(URL); await page.waitForTimeout(1200);

// Test helpers, defined once in the page.
await page.evaluate(async () => {
  const m = {
    state: await import('/js/state.js'), wagers: await import('/js/game/wagers.js'), round: await import('/js/game/round.js'),
    resolution: await import('/js/game/resolution.js'), selectors: await import('/js/selectors.js'),
    model: await import('/js/model.js'), table: await import('/js/game/table.js'), catalog: await import('/js/data/catalog.js'),
  };
  const S = () => m.state.state;
  const T = {
    m,
    owner: (id) => m.selectors.getCard(id)?.currentOwnerId,
    give: (key, owner) => m.state.addCard(m.model.cardFromTemplate(key), { owner }).id,
    plain: (points, owner, title = `Test ${points}`) => m.state.addCard({ title, points, category: 'Bank Mint', artKey: 'bank_mint' }, { owner }).id,
    curse: (owner) => m.state.addCard({ title: 'Test Curse', points: -2, isCursed: true, category: 'Curse', artKey: 'curse_skull' }, { owner }).id,
    setBounty(points) { // empty the Bounty Pile, then fill it with plain cards of these values
      m.state.moveCards(m.selectors.getBountyCards().map((c) => c.id), 'bram');
      return points.map((p) => T.plain(p, 'BOUNTY', `Bounty ${p}`));
    },
    feedHas: (re) => S().feedEvents.some((e) => re.test((e.text || '').replace(/<[^>]+>/g, ''))),
    feedCount: (re) => S().feedEvents.filter((e) => re.test((e.text || '').replace(/<[^>]+>/g, ''))).length,
    // Ends the current round (everything voided) and opens a fresh one without bets.
    freshRound() {
      const r = () => S().round;
      if (r().phase === 'OPEN') m.round.lockRound();
      if (r().phase === 'LOCKED') m.round.startVoting();
      if (r().phase === 'VOTING') T.finishVoting();
      if (r().phase !== 'CLOSED') throw new Error(`round did not close: ${r().phase}`);
      m.round.startNewRound(`Test round ${r().number + 1}`);
    },
    finishVoting(outcome = 'VOID', { keepDraftOpen = false } = {}) {
      const n = S().round.number;
      // The Ghost of Xaverius bets in some rounds too: his bet is voided first, so it can't take what the tests expect.
      S().round.bets.filter((b) => !b.settled && b.bettorId === 'ghost-xaverius').forEach((b) => m.resolution.quickSettleBet(b.id, 'VOID'));
      ['first', 'second', 'third'].forEach((pos, i) => m.resolution.quickSettlePodiumSlot(n, pos, ['johnny', 'dave', 'bram'][i]));
      S().round.bets.filter((b) => !b.settled).forEach((b) => m.resolution.quickSettleBet(b.id, outcome));
      if (S().bountyDraft && !keepDraftOpen) m.resolution.finishBountyDraft();
    },
    // wouter bets (H2H) with these card ids; optional counter by bas with a matching plain card (+ curse rider).
    bet(stakeIds, { counter = false, curseRider = false } = {}) {
      m.state.setSessionPlayer('wouter');
      const n = S().round.number;
      m.wagers.postBet({ type: 'H2H', targetA: 'wouter', targetB: 'bram', verb: `owns${n}` }, stakeIds);
      const bet = S().round.bets.find((b) => b.bettorId === 'wouter');
      if (!bet) throw new Error('bet was not placed');
      let counterId = null; let curseId = null;
      if (counter) {
        counterId = T.plain(bet.points, 'bas', 'Counter stake');
        curseId = curseRider ? T.curse('bas') : null;
        m.state.setSessionPlayer('bas');
        m.wagers.counterBet(bet.id, [counterId], curseId);
        m.state.setSessionPlayer('wouter');
      }
      m.round.lockRound();
      m.round.startVoting();
      return { betId: bet.id, counterId, curseId };
    },
    playable: (playerId) => m.selectors.getPlayableHand(playerId).filter((c) => !m.model.isCurseCard(c)).map((c) => c.id),
  };
  window.T = T;
});
const run = (src) => page.evaluate(new Function(`return (async () => { const T = window.T; const m = T.m; ${src} })()`));

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };

// ---------- Task 1: card text, refreshed on load ----------
const t1 = await run(`
  const C = m.catalog.CARD_CATALOG;
  m.state.replaceState({ players: [], cards: [
    { id: 'x1', templateKey: 'facing_worlds', title: 'Facing Worlds', effect: 'old', points: 4, currentOwnerId: 'BOUNTY', history: [] },
    { id: 'x2', templateKey: 'the_keet_years', title: 'The Keet Years', effect: 'old', points: 5, currentOwnerId: 'BOUNTY', history: [] },
  ] });
  const [fw, keet] = m.state.state.cards;
  const out = { keetTitle: C.the_keet_years.title, fwText: C.facing_worlds.effect, srText: C.saturday_run.effect,
    fwRefreshed: fw.effect === C.facing_worlds.effect, keet: keet.title + ' ' + keet.points };
  m.table.loadDemo();
  return out;`);
check('T1 De Keet title', t1.keetTitle === 'De Keet', t1.keetTitle);
check('T1 Facing Worlds and Saturday Run need the stake', /with this card in the stake/.test(t1.fwText) && /with this card in the stake/.test(t1.srText));
check('T1 old card text refreshed on load, points kept', t1.fwRefreshed && t1.keet === 'De Keet 5', t1.keet);
const t1p = await run(`
  const C = m.catalog.CARD_CATALOG;
  m.state.replaceState({ players: [], cards: [
    { id: 'p1', templateKey: 'frozen_pond', title: 'Frozen Pond', effect: 'old', points: 4, currentOwnerId: 'BOUNTY', history: [] },
  ] });
  const pond = m.state.state.cards[0].points;
  m.table.loadDemo();
  return { points: C.frozen_pond.points, effect: C.frozen_pond.effect, loaded: pond };`);
check('T1 Frozen Pond costs 1 PT, with the new text, also on loaded tables',
  t1p.points === 1 && /keep any other staked cards, even if you lose the bet/.test(t1p.effect) && t1p.loaded === 1, JSON.stringify(t1p));

const t1d = await run(`
  m.state.replaceState({ players: [], cards: [
    { id: 'x3', awardKey: 'stair_master', title: 'Stair Master', lore: 'old', points: 3, isLegendary: true, currentOwnerId: 'BOUNTY', history: [] },
  ] });
  const card = m.state.state.cards[0];
  const sets = m.catalog.SETS.are_we_cooked.name;
  const out = { lore: card.lore, points: card.points, sets };
  m.table.loadDemo();
  return out;`);
check('T1 award card text refreshed on load (Stair Master), points kept', t1d.lore.includes('You getting up?') && t1d.points === 3, JSON.stringify(t1d));
check('T1 set renamed to Chopped ’n cooked', t1d.sets === 'Chopped ’n cooked', t1d.sets);

// ---------- Task 2: Frozen Pond ----------
const t2a = await run(`
  T.freshRound();
  const pond = T.give('frozen_pond', 'wouter'); const other = T.plain(1, 'wouter');
  const { betId } = T.bet([pond, other]);
  T.finishVoting('NO');
  return { pond: T.owner(pond), other: T.owner(other), feed: T.feedHas(/the ice held/) && T.feedHas(/kept Test 1/i) && !T.feedHas(/whole stake/) };`);
check('T2 house loss: stake comes back, Frozen Pond to the Bounty Pile', t2a.other === 'wouter' && t2a.pond === 'BOUNTY' && t2a.feed, JSON.stringify(t2a));

const t2b = await run(`
  T.freshRound();
  const pond = T.give('frozen_pond', 'wouter'); const other = T.plain(1, 'wouter');
  const { counterId, curseId } = T.bet([pond, other], { counter: true, curseRider: true });
  T.finishVoting('NO');
  return { pond: T.owner(pond), other: T.owner(other), counter: T.owner(counterId), curse: T.owner(curseId),
    stealClaim: T.feedHas(/stole .*Test 1/) };`);
check('T2 1v1 loss: stake back, winner keeps only own stake, curse to loser, no steal claim',
  t2b.other === 'wouter' && t2b.pond === 'BOUNTY' && t2b.counter === 'bas' && t2b.curse === 'wouter' && !t2b.stealClaim, JSON.stringify(t2b));

// ---------- Task 3: win effects ----------
const t3a = await run(`
  T.freshRound();
  const [b2, b3] = T.setBounty([2, 3]);
  const flag = T.give('facing_worlds', 'wouter');
  T.bet([flag]);
  T.finishVoting('YES', { keepDraftOpen: true });
  const during = { draftOpen: Boolean(m.state.state.bountyDraft), flag: T.owner(flag), took3: T.owner(b3),
    flagOffered: m.selectors.getBountyCards().some((c) => c.id === flag) };
  if (m.state.state.bountyDraft) m.resolution.finishBountyDraft();
  return { ...during, flagAfter: T.owner(flag), feed: T.feedHas(/captured the flag/) };`);
check('T3 Facing Worlds: takes the most valuable bounty card, not draftable, returns after the draft',
  t3a.draftOpen && t3a.took3 === 'wouter' && t3a.flag === 'wouter' && !t3a.flagOffered && t3a.flagAfter === 'BOUNTY' && t3a.feed, JSON.stringify(t3a));

const t3b = await run(`
  T.freshRound();
  T.setBounty([]);
  const before = T.feedCount(/captured the flag/);
  const flag = T.give('facing_worlds', 'wouter');
  T.bet([flag]);
  T.finishVoting('YES');
  return { flag: T.owner(flag), newLines: T.feedCount(/captured the flag/) - before };`);
check('T3 Facing Worlds with an empty Bounty Pile: stays, no feed line', t3b.flag === 'wouter' && t3b.newLines === 0, JSON.stringify(t3b));

const t3c = await run(`
  T.freshRound();
  T.setBounty([]);
  const run = T.give('saturday_run', 'wouter');
  T.bet([run]);
  T.finishVoting('YES');
  const highs = m.state.state.cards.filter((c) => c.title === 'Runner’s High' && c.currentOwnerId === 'wouter');
  return { run: T.owner(run), highs: highs.map((c) => c.points) };`);
check('T3 Saturday Run: +1 PT Runner’s High card, Saturday Run stays', t3c.run === 'wouter' && t3c.highs.length === 1 && t3c.highs[0] === 1, JSON.stringify(t3c));

const t3d = await run(`
  T.freshRound();
  const dogs = T.give('those_damn_dogs', 'wouter');
  T.plain(2, 'bas', 'Bas extra A'); T.plain(3, 'bas', 'Bas extra B');
  const { betId } = T.bet([dogs], { counter: true });
  const basBefore = T.playable('bas');
  T.finishVoting('YES');
  const basAfter = T.playable('bas');
  const taken = basBefore.filter((id) => !basAfter.includes(id));
  return { dogs: T.owner(dogs), taken: taken.length, takenBy: taken.map(T.owner), feed: T.feedHas(/ran off with/) };`);
check('T3 Dogs 1v1 win: one random card from the loser’s hand, dogs to the Bounty Pile',
  t3d.dogs === 'BOUNTY' && t3d.taken === 1 && t3d.takenBy[0] === 'wouter' && t3d.feed, JSON.stringify(t3d));

const t3e = await run(`
  T.freshRound();
  T.setBounty([]);
  const before = T.feedCount(/ran off with/);
  const dogs = T.give('those_damn_dogs', 'wouter');
  T.bet([dogs]);
  T.finishVoting('YES');
  return { dogs: T.owner(dogs), newLines: T.feedCount(/ran off with/) - before };`);
check('T3 Dogs in a house win: nothing happens', t3e.dogs === 'wouter' && t3e.newLines === 0, JSON.stringify(t3e));

const t3f = await run(`
  T.freshRound();
  m.state.moveCards(T.playable('bas'), 'bram');
  T.curse('bas');
  const dogs = T.give('those_damn_dogs', 'wouter');
  T.bet([dogs], { counter: true });
  T.finishVoting('YES');
  return { dogs: T.owner(dogs) };`);
check('T3 Dogs when the loser holds only curses: dogs stay', t3f.dogs === 'wouter', JSON.stringify(t3f));

// ---------- Task 4: De Keet at round end ----------
const t4 = await run(`
  T.freshRound();
  const keet = T.give('the_keet_years', 'wouter');
  const pts = () => m.selectors.getCard(keet).points;
  const seen = [];
  T.freshRound(); seen.push(pts());                  // kept out of the stake: 2 -> 1
  T.freshRound(); seen.push(pts());                  // floor: stays 1
  T.setBounty([]); T.bet([keet]); T.finishVoting('YES'); m.round.startNewRound('Keet win'); seen.push(pts());   // staked, won: 2
  T.bet([keet]); T.finishVoting('NO'); const lostTo = T.owner(keet); m.round.startNewRound('Keet loss'); seen.push(pts()); // staked, lost: 3
  T.freshRound(); seen.push(pts());                  // in the Bounty Pile: 3
  return { seen, lostTo, feed: T.feedHas(/De Keet (was staked|stayed home)/) };`);
check('T4 De Keet: 1, 1, 2, 3 (staked and lost), 3 (in the Bounty Pile)', JSON.stringify(t4.seen) === '[1,1,2,3,3]' && t4.lostTo === 'BOUNTY' && t4.feed, JSON.stringify(t4));

// ---------- Final review fixes: drafts wait in line; used cards wait for their holder's drafts ----------
const f1 = await run(`
  T.freshRound();
  T.setBounty([1, 2]);
  const flag = T.give('facing_worlds', 'wouter');
  const basCard = T.plain(3, 'bas', 'Bas stake');
  m.state.setSessionPlayer('wouter');
  m.wagers.postBet({ type: 'H2H', targetA: 'wouter', targetB: 'bram', verb: 'queues' }, [flag]);
  m.state.setSessionPlayer('bas');
  m.wagers.postBet({ type: 'H2H', targetA: 'bas', targetB: 'dave', verb: 'queues' }, [basCard]);
  m.state.setSessionPlayer('wouter');
  m.round.lockRound(); m.round.startVoting();
  const n = m.state.state.round.number;
  ['first', 'second', 'third'].forEach((pos, i) => m.resolution.quickSettlePodiumSlot(n, pos, ['johnny', 'dave', 'bram'][i]));
  m.state.state.round.bets.forEach((b) => m.resolution.quickSettleBet(b.id, 'YES')); // two house wins in one go
  const both = { open: m.state.state.bountyDraft?.winnerId, queued: (m.state.state.bountyDraftQueue || []).map((d) => d.winnerId), flag: T.owner(flag) };
  m.resolution.finishBountyDraft();
  const afterFirst = { open: m.state.state.bountyDraft?.winnerId, flag: T.owner(flag) };
  if (m.state.state.bountyDraft) m.resolution.finishBountyDraft();
  return { both, afterFirst, phase: m.state.state.round.phase };`);
check('F1 two house wins: second draft waits; Facing Worlds returns after the first draft; round closes',
  f1.both.open === 'wouter' && f1.both.queued.join() === 'bas' && f1.both.flag === 'wouter'
  && f1.afterFirst.open === 'bas' && f1.afterFirst.flag === 'BOUNTY' && f1.phase === 'CLOSED', JSON.stringify(f1));

const f2 = await run(`
  T.freshRound();
  T.setBounty([1, 2, 3]);
  const own = T.plain(2, 'wouter', 'Wouter house stake');
  const flag = T.give('facing_worlds', 'wouter');
  const basCard = T.plain(4, 'bas', 'Bas 1v1 stake');
  m.state.setSessionPlayer('bas');
  m.wagers.postBet({ type: 'H2H', targetA: 'bas', targetB: 'dave', verb: 'gets countered' }, [basCard]);
  const basBet = m.state.state.round.bets.find((b) => b.bettorId === 'bas');
  m.state.setSessionPlayer('wouter');
  m.wagers.postBet({ type: 'H2H', targetA: 'wouter', targetB: 'bram', verb: 'drafts' }, [own]);
  m.wagers.counterBet(basBet.id, [flag]);
  const myBet = m.state.state.round.bets.find((b) => b.bettorId === 'wouter');
  m.round.lockRound(); m.round.startVoting();
  const n = m.state.state.round.number;
  ['first', 'second', 'third'].forEach((pos, i) => m.resolution.quickSettlePodiumSlot(n, pos, ['johnny', 'dave', 'bram'][i]));
  m.resolution.quickSettleBet(myBet.id, 'YES');   // wouter's house win: his draft opens
  m.resolution.quickSettleBet(basBet.id, 'NO');   // wouter wins the 1v1 with Facing Worlds
  const during = { draft: m.state.state.bountyDraft?.winnerId, flag: T.owner(flag),
    flagOffered: m.selectors.getBountyCards().some((c) => c.id === flag) };
  m.resolution.finishBountyDraft();
  return { during, flagAfter: T.owner(flag) };`);
check('F2 1v1 Facing Worlds while its winner drafts: not draftable, returns after the draft',
  f2.during.draft === 'wouter' && f2.during.flag === 'wouter' && !f2.during.flagOffered && f2.flagAfter === 'BOUNTY', JSON.stringify(f2));

console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
if (errors.length) failures++;
console.log(failures ? `${failures} FAILED` : 'ALL PASS');
await browser.close();
process.exit(failures ? 1 : 0);
