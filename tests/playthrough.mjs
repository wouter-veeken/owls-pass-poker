// Scripted playthrough used to compare the original prototype with the refactor.
// Usage: node tests/playthrough.mjs <solo-url> [<output-folder>]
import fs from 'node:fs';
import path from 'node:path';

import { launch, out } from './lib/harness.mjs';

const [baseUrl = 'http://localhost:8099/', outDir = out('playthrough')] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const browser = await launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();

const log = [];
const errors = [];
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('console', (msg) => {
  if (msg.type() === 'error' || msg.type() === 'warning') errors.push(`console.${msg.type()}: ${msg.text()}`);
});

await page.addInitScript(() => {
  window.__toasts = [];
  document.addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = '#toast-container, #toast-container * { pointer-events: none !important; }';
    document.head.appendChild(style);
    const c = document.getElementById('toast-container');
    if (!c) return;
    new MutationObserver((muts) => {
      muts.forEach((m) => m.addedNodes.forEach((n) => window.__toasts.push(n.textContent.trim())));
    }).observe(c, { childList: true });
  });
});

await page.clock.install({ time: new Date('2026-12-16T20:30:00') });

let shotNo = 0;
async function settle(ms = 400) {
  await page.clock.runFor(ms);
}
async function shot(name) {
  await settle(200);
  const file = path.join(outDir, `${String(shotNo++).padStart(2, '0')}-${name}.png`);
  await page.screenshot({
    path: file,
    animations: 'disabled',
    style: '#toast-container{display:none !important} *{caret-color:transparent !important}',
  });
}
async function step(name, fn) {
  try {
    await fn();
    log.push(`OK   ${name}`);
  } catch (err) {
    log.push(`FAIL ${name}: ${err.message.split('\n')[0]}`);
  }
}
async function dumpState(name) {
  const raw = await page.evaluate(() => localStorage.getItem('owls_pass_poker_v1'));
  fs.writeFileSync(path.join(outDir, `state-${name}.json`), raw || 'null');
}
async function dragTo(source, target, grabY = 24) {
  await target.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await source.evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
  await settle(100);
  const sb = await source.boundingBox();
  const sx = sb.x + sb.width / 2;
  const sy = sb.y + grabY;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 12, sy + 12, { steps: 3 });
  const tb = await target.boundingBox();
  await page.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2, { steps: 12 });
  await page.mouse.up();
  await settle(300);
}
const btn = (name, exact = true) => page.getByRole('button', { name, exact });
const handSlot = (title) => page.locator('#hand-deck-list .deck-card-slot', { hasText: title }).first();
const feedItem = (text) => page.locator('#event-feed-stream > div', { hasText: text });
async function menuItem(name) {
  await page.locator('#player-menu-button').click();
  await page.getByRole('menuitem', { name, exact: true }).click();
  await settle();
}
// Solo mode has no player switching any more: the sign-in window opens through the game code, and switching
// players (to act as several people on one device) is something only this test does.
async function openAuth() {
  await page.evaluate(async () => (await import('/js/ui/auth-modal.js')).openAuthModal());
  await settle();
}
async function signInAs(name) {
  await page.evaluate(async (n) => {
    const { findPlayerByName } = await import('/js/selectors.js');
    (await import('/js/game/roster.js')).signIn(findPlayerByName(n).id);
  }, name);
  await settle();
}
async function typeName(name) {
  await page.locator('#auth-name-input').fill(name);
  await btn('PLAY').click();
  await settle();
}

await page.goto(baseUrl);
await settle(1500);
await shot('initial');

await step('load demo', async () => { await menuItem('Load demo table'); await settle(); });
await shot('demo');
await dumpState('demo');

await step('mobile layout', async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await settle();
  await shot('demo-mobile');
  await page.setViewportSize({ width: 1440, height: 900 });
  await settle();
});

await step('album', async () => { await btn('ALBUM').click(); await shot('album'); await page.keyboard.press('Escape'); });
await step('bounty viewer', async () => {
  await page.locator('#bounty-pile-widget').click({ position: { x: 30, y: 14 } });
  await shot('bounty-viewer');
  await page.keyboard.press('Escape');
});
await step('leaderboard row opens album', async () => {
  await page.locator('#leaderboard-list button').nth(1).click();
  await shot('album-leaderboard');
  await page.keyboard.press('Escape');
});
await step('inspector + flip', async () => {
  const slot = page.locator('#hand-deck-list .deck-card-slot').first();
  const b = await slot.boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + 24);
  await shot('inspector');
  await page.locator('#inspector-card-slot').click();
  await settle(700);
  await shot('inspector-flipped');
  await page.keyboard.press('Escape');
  await settle();
});

await step('nominate legendary', async () => {
  await btn('NOMINATE').click();
  await shot('nominate');
  await page.locator('#award-grid').getByRole('button', { name: /Foul Owl/ }).click();
  await shot('legendary-inspect');
  await page.keyboard.press('Escape');
  await settle();
  await page.locator('#btn-confirm-award').click();
  await settle();
});
await step('cosign demo nomination', async () => { await btn('CO-SIGN').click(); await settle(); });
await step('custom praise nomination', async () => {
  await btn('NOMINATE').click();
  await page.locator('#nom-player-select').selectOption('johnny');
  await page.locator('#nom-title-input').fill('Test Praise');
  await page.locator('#nom-lore-input').fill('Did a nice thing');
  await page.locator('#btn-submit-custom-nom').click();
  await settle();
});
await step('custom curse nomination', async () => {
  await btn('NOMINATE').click();
  await page.locator('#nom-player-select').selectOption('bram');
  await page.locator('#btn-nom-polarity-curse').click();
  await shot('nominate-curse');
  await page.locator('#nom-title-input').fill('Test Curse');
  await page.locator('#btn-submit-custom-nom').click();
  await settle();
});
await shot('feed-nominations');
await step('quick unanimous curse', async () => { await feedItem('Test Curse').getByRole('button', { name: '☠ ALL' }).click(); await settle(); });
await step('quick unanimous praise', async () => { await feedItem('Test Praise').getByRole('button', { name: '✦ ALL' }).click(); await settle(); });
await step('quick unanimous legendary', async () => { await feedItem('Foul Owl').getByRole('button', { name: '✦ ALL' }).click(); await settle(); });
await shot('feed-nominations-minted');
await dumpState('nominations');

await step('stage + post house bet', async () => {
  await dragTo(handSlot('Babi Pangang Spek'), page.locator('#new-wager-mat'));
  await shot('bet-staged');
  await page.locator('#bet-finish-select').selectOption('WINNER');
  await page.locator('#bet-target-a').selectOption('wouter');
  await btn('POST BET').click();
  await settle();
});
await step('counter as Bas', async () => {
  await signInAs('Bas');
  await dragTo(handSlot('R2 1st Place'), page.locator('[data-drop-zone="counter-bet"][data-bet-id="d-bet-301"]'));
  await shot('counter-staged');
  await btn('Lock in 1v1 counter-bet').click();
  await settle();
});
await step('counter with curse rider as Bram', async () => {
  await signInAs('Bram');
  const zone = page.locator('[data-drop-zone="counter-bet"][data-bet-id="d-bet-302"]');
  await dragTo(handSlot('Comeback King II'), zone);
  await dragTo(handSlot('USB Cable Tripper'), zone);
  await shot('counter-curse-staged');
  await btn('Lock in 1v1 counter-bet').click();
  await settle();
});
await shot('bets-locked-in');
await step('lock round', async () => { await btn('LOCK 75%').click(); await settle(); });
await shot('round-locked');
await step('end match', async () => { await btn('END MATCH → VOTE').click(); await settle(); });
await shot('voting');
await step('podium 1st -> Wouter (opens bounty draft)', async () => {
  await page.locator('button[title="Instant consensus: award 1st Place to Wouter"]').click();
  await settle();
});
await shot('bounty-draft');
await step('draft 1 PT bounty card', async () => {
  await page.getByText('CLAIM (1 PT)').click(); await settle();
  if (await page.locator('#bounty-draft-modal').isVisible()) { await page.locator('#btn-finish-bounty-draft').click(); await settle(); }
});
await step('podium 2nd/3rd', async () => {
  await page.locator('button[title="Instant consensus: award 2nd Place to Dave"]').click();
  await settle();
  await page.locator('button[title="Instant consensus: award 3rd Place to Johnny"]').click();
  await settle();
});
await shot('podium-settled');
await step('settle yes/no bets', async () => {
  await page.locator('button[title="Pass NO immediately"]').first().click();
  await settle();
  await page.locator('button[title="Pass NO immediately"]').first().click();
  await settle();
});
await shot('round-closed');
await dumpState('round3');

await step('start round 4', async () => { await btn('+ START ROUND 4').click(); await settle(); });
await shot('round4-open');
await step('round 4 bet + timer expiry', async () => {
  await signInAs('Wouter');
  await dragTo(handSlot('H8rs Gonna H8'), page.locator('#new-wager-mat'));
  await page.locator('#bet-finish-select').selectOption('LAST');
  await page.locator('#bet-target-a').selectOption('bram');
  await btn('POST BET').click();
  await settle();
  await btn('LOCK 75%').click();
  await settle();
  await btn('END MATCH → VOTE').click();
  await settle();
  await page.getByRole('button', { name: /^Dave \(0\)$/ }).first().click();
  await settle();
  await btn('YES (0)').first().click(); // round 4 also has the Ghost of Xaverius's bet
  await settle();
  await shot('round4-votes-cast');
  await page.clock.runFor(61000);
  await settle();
});
await shot('round4-expired');
await dumpState('round4');

await step('register Zed', async () => {
  await openAuth();
  await settle();
  await typeName('Zed');
  await page.locator('#register-avatar-picker button').nth(3).click();
  await shot('auth-modal');
  await btn('+ JOIN & DEAL STARTER HAND').click();
  await settle();
  if (!(await page.evaluate(async () => (await import('/js/selectors.js')).getCurrentPlayer()?.name === 'Zed'))) throw new Error('Zed not signed in');
});
await step('typing an existing name signs in, a new one asks to join', async () => {
  await signInAs('Wouter');
  await openAuth();
  await typeName('zed');
  if (!(await page.evaluate(async () => (await import('/js/selectors.js')).getCurrentPlayer()?.name === 'Zed'))) throw new Error('typing zed did not sign in as Zed');
  await openAuth();
  await typeName('nobody');
  if (!(await page.locator('#auth-new-player-step').isVisible())) throw new Error('no new-player step');
  await shot('auth-new-player');
  await page.keyboard.press('Escape');
});
await step('hand +50 list/grid/stack/sort/filter', async () => {
  await page.locator('button[title="Preview your hand with 50 cards"]').click();
  await settle();
  await shot('hand-list');
  await btn('GRID').click();
  await shot('hand-grid');
  await btn('STACK').click();
  await page.locator('#btn-hand-sort').click();
  await page.locator('#btn-hand-sort').click();
  await shot('hand-stack-sorted');
  await page.locator('#hand-search-input').fill('babi');
  await page.locator('#hand-filter-pills').getByRole('button', { name: '3+' }).click();
  await shot('hand-filtered');
});
await step('bounty +50 + filter', async () => {
  await page.locator('button[title="Preview 50 cards in the Bounty Pile"]').click();
  await settle();
  await shot('bounty-50-rail');
  await page.locator('#bounty-pile-widget').click({ position: { x: 30, y: 14 } });
  await btn('✦ HOLO').click();
  await shot('bounty-viewer-holo');
  await page.keyboard.press('Escape');
});
await step('phone view: ranks sheet', async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await settle();
  try {
    await page.locator('[data-action="m-sheet"][data-sheet="ranks"]').click();
    await shot('mobile-ranks');
    await page.keyboard.press('Escape');
  } finally {
    await page.setViewportSize({ width: 1440, height: 900 });
    await settle();
  }
});
await step('presence away/online', async () => {
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.clock.runFor(10 * 60 * 1000 + 1000);
  await shot('presence-away');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await settle();
});
await dumpState('before-clear');
await step('clear all', async () => {
  await menuItem('Clear the table…');
  await shot('clear-confirm');
  await btn('YES, CLEAR ALL').click();
  await settle();
});
await shot('cleared');
await step('fresh table: register + start round 1', async () => {
  await openAuth();
  await typeName('Ann');
  await btn('+ JOIN & DEAL STARTER HAND').click();
  await settle();
  await btn('+ START ROUND 1').click();
  await settle();
});
await shot('fresh-round1');
await dumpState('final');

const toasts = await page.evaluate(() => window.__toasts);
fs.writeFileSync(path.join(outDir, 'toasts.txt'), toasts.join('\n'));
fs.writeFileSync(path.join(outDir, 'log.txt'), [...log, '', 'ERRORS:', ...errors].join('\n'));
// Tailwind's bundled build warns that it isn't meant for production; that's expected (see vendor/README.md).
const realErrors = errors.filter((e) => !e.includes('should not be used in production'));
console.log([...log, '', `errors: ${realErrors.length}`, ...realErrors.slice(0, 20)].join('\n'));
const failedSteps = log.filter((line) => !line.startsWith('OK')).length;
console.log(failedSteps || realErrors.length ? `${failedSteps} FAILED` : 'ALL PASS');
process.exit(failedSteps || realErrors.length ? 1 : 0);
await browser.close();
