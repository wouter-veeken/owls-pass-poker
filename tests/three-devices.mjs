// Three devices at one shared table: moves reach every device, simultaneous votes all count (the server's
// version check makes devices redo a move when another moved first), and the vote timer settles the rest once.
// Takes about two minutes because it waits for the real vote timer. Usage: node tests/three-devices.mjs <table-server-url>
import { launch, out, reporter, signInAs } from './lib/harness.mjs';

const URL = process.argv[2] || 'http://localhost:8098/';
const browser = await launch();
const r = reporter();
const { check } = r;

async function device(label, viewport = { width: 1440, height: 900 }) {
  const page = r.watch(await (await browser.newContext({ viewport })).newPage(), `${label}: `);
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style'); s.textContent = '#toast-container,#toast-container *{pointer-events:none!important}'; document.head.appendChild(s);
  }));
  await page.goto(URL);
  await page.waitForTimeout(1200);
  return page;
}
const table = () => fetch(`${URL}api/state`).then((res) => res.json());
async function dragTo(page, cardTitle, target) {
  const source = page.locator('#hand-deck-list .deck-card-slot', { hasText: cardTitle }).first();
  await target.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await source.evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
  const sb = await source.boundingBox();
  await page.mouse.move(sb.x + sb.width / 2, sb.y + 20); await page.mouse.down();
  await page.mouse.move(sb.x + sb.width / 2 + 12, sb.y + 32, { steps: 3 });
  const tb = await target.boundingBox();
  await page.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2, { steps: 10 }); await page.mouse.up();
  await page.waitForTimeout(300);
}
const feedText = (page) => page.locator('#event-feed-stream').innerText();
const phoneText = (page) => page.locator('#mobile-app').innerText();

// 1. Three devices join; the first one sets up the demo table on the empty server.
const a = await device('A');
check('a fresh device has to sign in, and the test tools are hidden', await a.locator('#auth-name-input').isVisible()
  && !(await a.getByRole('button', { name: 'DEMO', exact: true }).isVisible()));
await signInAs(a, 'Wouter');
const b = await device('B', { width: 390, height: 844 });
await signInAs(b, 'Bram');
const c = await device('C');
await signInAs(c, 'Bas');
let t = await table();
check('the server has the table, without anyone’s session in it', t.state.players.length >= 5 && !('currentPlayerId' in t.state), `version ${t.version}`);
const handOwners = [await a.locator('#hand-owner-name').innerText(), await c.locator('#hand-owner-name').innerText()];
check('each device plays as its own player', /Wouter/.test(handOwners[0]) && /Bas/.test(handOwners[1]), handOwners.join(' / '));

// 2. A places a bet; B and C see it.
await dragTo(a, 'Babi Pangang Spek', a.locator('#new-wager-mat'));
await a.locator('#bet-type-select').selectOption('FINISH');
await a.locator('#bet-finish-select').selectOption('WINNER');
await a.locator('#bet-target-a').selectOption('wouter');
await a.getByRole('button', { name: 'POST BET' }).click();
await a.waitForTimeout(1500);
check('C and B (phone) see A’s bet', (await feedText(c)).includes('Wouter finishes 1st') && (await phoneText(b)).includes('Wouter finishes 1st'));

// 3. C counters Dave's bet; A sees the 1v1.
await dragTo(c, 'R2 1st Place', c.locator('[data-drop-zone="counter-bet"][data-bet-id="d-bet-301"]'));
await c.getByRole('button', { name: 'Lock in 1v1 counter-bet' }).click();
await c.waitForTimeout(1500);
check('A sees C’s counter-bet', (await feedText(a)).includes('countered Dave'));

// 4. Lock, end the match, then three devices vote for 1st place at the same instant.
await a.getByRole('button', { name: 'LOCK 75%', exact: true }).click(); await a.waitForTimeout(800);
await a.getByRole('button', { name: 'END MATCH → VOTE', exact: true }).click(); await a.waitForTimeout(1500);
// Both layouts are rendered (one is hidden), so click the visible button.
const voteJohnny = (p) => p.locator('[data-action="podium-vote"][data-pos="first"][data-player-id="johnny"]:visible').first().click();
await Promise.all([voteJohnny(a), voteJohnny(b), voteJohnny(c)]);
await a.waitForTimeout(2500);
t = await table();
const first = t.state.roundResolutions[3].podium.slots.first;
check('three votes at the same instant all count, and settle 1st place', first.winnerId === 'johnny' && Object.keys(first.votes).length === 3,
  `winner ${first.winnerId}, votes ${Object.keys(first.votes).length}, version ${t.version}`);
check('the phone has no instant-settle test buttons', !(await b.locator('[data-action="podium-settle"]').first().isVisible()));

// 5. One vote for 2nd, nothing else; the vote timer settles the rest (and any bounty draft times out after it).
await b.locator('[data-action="podium-vote"][data-pos="second"][data-player-id="dave"]:visible').first().click();
console.log('waiting for the vote timer (about a minute)…');
await a.waitForTimeout(62000);
t = await table();
if (t.state.round.phase !== 'CLOSED' && t.state.bountyDraft) {
  console.log('waiting for a bounty draft to time out…');
  await a.waitForTimeout(62000);
  t = await table();
}
const slots = t.state.roundResolutions[3].podium.slots;
check('the timer settles the podium and closes the round', slots.second.winnerId === 'dave' && slots.third.settled && t.state.round.phase === 'CLOSED',
  `2nd ${slots.second.winnerId}, 3rd ${slots.third.winnerId}, phase ${t.state.round.phase}`);
const badges = [await a.locator('#round-phase-badge').innerText(), await c.locator('#round-phase-badge').innerText()];
check('the devices agree on the round’s state', badges[0] === badges[1], badges.join(' / '));
const roundEnds = t.state.feedEvents.filter((e) => e.kind === 'ROUND_END' && e.roundNum === 3).length;
check('the round ends exactly once', roundEnds === 1, `${roundEnds} ROUND_END events`);
await a.screenshot({ path: out('three-devices.png') });
await r.finish(browser);
