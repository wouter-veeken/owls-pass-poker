// Away and inactive (docs/ideas.md, "Away and inactive"). Shared table on an isolated server, plus a solo check.
// Usage: node inactive-check.mjs <sharedUrl> <soloUrl>
import { launch, out } from './lib/harness.mjs';
const [SHARED, SOLO] = [process.argv[2] || 'http://localhost:8098/', process.argv[3] || 'http://localhost:8099/'];
const browser = await launch();
const errors = [];
let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };

async function open(url, viewport = { width: 1440, height: 900 }) {
  const page = await (await browser.newContext({ viewport })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style'); s.textContent = '#toast-container{display:none!important}'; document.head.appendChild(s);
  }));
  await page.goto(url); await page.waitForTimeout(1500);
  return page;
}
// Runs game code in the page; moves go through runAction so a shared table saves them.
const run = (page, src) => page.evaluate(new Function(`return (async () => {
  const m = { state: await import('/js/state.js'), round: await import('/js/game/round.js'), resolution: await import('/js/game/resolution.js'),
    selectors: await import('/js/selectors.js'), sync: await import('/js/sync.js') };
  const S = m.state.state;
  // Ends the current round and starts the next, without any player action.
  const nextRound = () => m.sync.runAction(() => {
    if (S.round.phase === 'OPEN') m.round.lockRound();
    if (S.round.phase === 'LOCKED') m.round.startVoting();
    if (S.round.phase === 'VOTING') {
      ['first', 'second', 'third'].forEach((p, i) => m.resolution.quickSettlePodiumSlot(S.round.number, p, ['johnny', 'wouter', 'bram'][i]));
      S.round.bets.filter((b) => !b.settled).forEach((b) => m.resolution.quickSettleBet(b.id, 'VOID'));
      if (S.bountyDraft) m.resolution.finishBountyDraft();
    }
    m.round.startNewRound('Test ' + (S.round.number + 1));
  });
  const me = () => m.selectors.getCurrentPlayer();
  const inactive = (id) => m.selectors.isInactive(m.selectors.getPlayer(id));
  ${src}
})()`));
const overlay = (page) => page.evaluate(() => {
  const el = document.getElementById('inactive-overlay');
  return { shown: Boolean(el && !el.classList.contains('hidden')), text: el?.innerText.replace(/\s+/g, ' ').trim() ?? '' };
});

// ---------- Shared table ----------
const a = await open(SHARED);
await a.fill('#auth-name-input', 'Wouter'); await a.fill('#auth-pin-input', '1234'); await a.locator('[data-action="submit-sign-in"]').click(); await a.waitForTimeout(900);
const start = await run(a, `return { round: S.round.number, wouter: inactive('wouter'), dave: inactive('dave') };`);
check('start: nobody is inactive', !start.wouter && !start.dave, JSON.stringify(start));

const r1 = await run(a, `await nextRound(); await nextRound(); return { round: S.round.number, wouter: inactive('wouter') };`); // the start round counts as acted
check('one round without action: still active', !r1.wouter, JSON.stringify(r1));
const r2 = await run(a, `await nextRound(); return { round: S.round.number, wouter: inactive('wouter'), dave: inactive('dave'),
  ready: m.selectors.getReadyStatus() };`);
await a.waitForTimeout(500);
const o2 = await overlay(a);
check('two rounds without action: inactive', r2.wouter && r2.dave, JSON.stringify(r2));
check('inactive players leave the ready check', r2.ready.activeCount === 0, JSON.stringify(r2.ready));
check('overlay with the INACTIVE text and the reason', o2.shown && /You are INACTIVE/.test(o2.text) && /votes don’t count/.test(o2.text) && /two rounds/.test(o2.text), o2.text);

// Moves are refused while inactive (click the Ready button by script; the overlay blocks real clicks)
await a.evaluate(() => document.querySelector('[data-action="toggle-ready"]')?.click()); await a.waitForTimeout(800);
const blocked = await run(a, `return { ready: S.round.readyPlayerIds.includes('wouter'), wouter: inactive('wouter') };`);
check('a move while inactive is refused', !blocked.ready && blocked.wouter, JSON.stringify(blocked));

// I'm back
await a.locator('#inactive-overlay [data-action="come-back"]').click(); await a.waitForTimeout(800);
const back = await run(a, `return { wouter: inactive('wouter'), last: me().lastActionRound, round: S.round.number };`);
const o3 = await overlay(a);
check('I’M BACK makes you active again and hides the overlay', !back.wouter && back.last === back.round && !o3.shown, JSON.stringify({ ...back, overlay: o3.shown }));

// A move marks you as active for this round
await a.evaluate(() => document.querySelector('[data-action="toggle-ready"]')?.click()); await a.waitForTimeout(800);
const acted = await run(a, `return { ready: S.round.readyPlayerIds.includes('wouter'), last: me().lastActionRound, round: S.round.number };`);
check('a move counts as action this round', acted.ready && acted.last === acted.round, JSON.stringify(acted));

// Inactive players can't be voted onto the podium
const pod = await run(a, `
  await m.sync.runAction(() => { if (S.round.phase === 'OPEN') m.round.lockRound(); if (S.round.phase === 'LOCKED') m.round.startVoting(); });
  await m.sync.runAction(() => m.resolution.castPodiumVote(S.round.number, 'first', 'dave'));
  const votes = m.selectors.getResolution(S.round.number).podium.slots.first.votes;
  return { daveVoted: Object.values(votes).includes('dave'), daveInactive: inactive('dave') };`);
await a.waitForTimeout(400);
const podiumButtons = await a.evaluate(() => [...document.querySelectorAll('[data-action="podium-vote"][data-pos="first"]')].map((b) => b.dataset.playerId));
check('inactive players can’t get podium votes and aren’t offered', !pod.daveVoted && pod.daveInactive && !podiumButtons.includes('dave'), JSON.stringify({ ...pod, podiumButtons }));

// Stepping away by hand: inactive right away, with its own reason
await a.evaluate(() => document.querySelector('#presence-pill')?.click()); await a.waitForTimeout(800);
const away = await run(a, `return { wouter: inactive('wouter') };`);
const o4 = await overlay(a);
check('stepping away by hand makes you inactive', away.wouter && o4.shown && /stepped away/.test(o4.text), o4.text);
await a.locator('#inactive-overlay [data-action="come-back"]').click(); await a.waitForTimeout(800);
check('I’M BACK after stepping away', !(await run(a, `return inactive('wouter');`)) && !(await overlay(a)).shown);

// Phone: the overlay covers the phone view too
const p = await open(SHARED, { width: 390, height: 844 });
await p.fill('#auth-name-input', 'Bram'); await p.fill('#auth-pin-input', '1234'); await p.locator('[data-action="submit-sign-in"]').click(); await p.waitForTimeout(900);
const op = await overlay(p);
const bramInactive = await run(p, `return inactive('bram');`);
check('phone: overlay shown for an inactive player', bramInactive && op.shown, JSON.stringify({ bramInactive, shown: op.shown }));
await p.screenshot({ path: out('inactive-phone.png') });
await a.screenshot({ path: out('inactive-desktop-after.png') });

// ---------- Solo: only stepping away by hand counts ----------
const s = await open(SOLO);
const solo = await run(s, `await nextRound(); await nextRound(); await nextRound(); return { dave: inactive('dave'), round: S.round.number };`);
check('solo: missed rounds don’t make anyone inactive', !solo.dave, JSON.stringify(solo));

console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
if (errors.length) failures++;
console.log(failures ? `${failures} FAILED` : 'ALL PASS');
await browser.close();
process.exit(failures ? 1 : 0);
