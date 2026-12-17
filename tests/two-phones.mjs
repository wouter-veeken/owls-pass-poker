// Two phones and a computer at one shared table: betting clock, the three-step bet slip, a counter-bet with a
// curse rider, a head-to-head, and the ballot. Usage: node tests/two-phones.mjs <table-server-url>
import { launch, out, reporter, signInAs } from './lib/harness.mjs';
const URL = process.argv[2] || 'http://localhost:8098/';
const browser = await launch();
const r = reporter();
const { check, errors } = r;
async function device(label, viewport) {
  const page = await (await browser.newContext({ viewport, hasTouch: viewport.width < 768 })).newPage();
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${label}: ${m.text()}`); });
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style'); s.textContent = '#toast-container{display:none!important}'; document.head.appendChild(s);
  }));
  await page.goto(URL); await page.waitForTimeout(1200);
  return page;
}
const phone = { width: 390, height: 844 };
const tap = async (page, sel) => { await page.locator('#mobile-app').locator(sel).first().click(); await page.waitForTimeout(250); };
const signIn = (page, name) => signInAs(page, name);
const text = (page) => page.locator('#mobile-app').innerText();

const a = await device('phone A', phone); await signIn(a, 'Wouter');
const b = await device('phone B', phone); await signIn(b, 'Bram');
check('phones get the phone view, not the computer layout', !(await a.locator('main').isVisible()) && await a.locator('#mobile-app').isVisible());
check('before anyone bets or readies, the betting clock hasn’t started', (await text(a)).includes('BETTING CLOCK'));

await tap(a, '[data-action="toggle-ready"]'); await a.waitForTimeout(1200);
const countdown = await b.locator('#mobile-app [data-countdown="bet"]').innerText();
check('after A readies, B sees the countdown running', /^[12]:\d\d$/.test(countdown), countdown);

// A: exact-place bet through the three steps
await tap(a, '[data-action="m-open-slip"]');
await tap(a, '[data-action="m-slip-set"][data-field="who"][data-value="bram"]');
await tap(a, '[data-action="m-slip-set"][data-field="finish"][data-value="PLACE"]');
await tap(a, '[data-action="m-place-step"][data-delta="1"]');
const slipLabel = await a.locator('[data-slip-label]').innerText();
check('an exact-place bet reads "Bram finishes 4th", and Prescient stays secret', slipLabel === 'Bram finishes 4th' && !(await text(a)).includes('Prescient'), slipLabel);
await a.locator('.m-sheet').screenshot({ path: out('phone-slip-finish.png') });
await tap(a, '[data-action="m-slip-step"][data-step="2"]');
await tap(a, '[data-action="m-quick-stake"][data-pts="2"]');
const quickPick = (await a.locator('[data-action="m-slip-step"][data-step="3"]').innerText()).trim();
check('quick pick picks cards for a stake', /\d PT/.test(quickPick), quickPick);
await tap(a, '[data-action="m-slip-step"][data-step="3"]');
await tap(a, '[data-action="m-place-bet"]'); await a.waitForTimeout(1000);
check('after placing the bet, the sheet closes and the bet shows as "You bet:"', !(await a.locator('.m-sheet').isVisible()) && (await text(a)).includes('You bet:'));
await a.screenshot({ path: out('phone-main.png') });

// B: counter A's bet with a curse rider
await b.waitForTimeout(600);
await b.locator('#mobile-app .rounded-2xl', { hasText: 'Bram finishes 4th' }).locator('[data-action="m-counter"]').click();
await b.waitForTimeout(300);
check('B can open the counter sheet for A’s bet', /COUNTER WOUTER/.test(await b.locator('.m-sheet').innerText()));
await tap(b, '[data-action="m-toggle-curse"]');
await b.locator('.m-sheet').screenshot({ path: out('phone-counter.png') });
await tap(b, '[data-action="m-lock-counter"]'); await b.waitForTimeout(1200);
check('A sees the 1v1', (await text(a)).includes('1v1: Wouter vs'));

// B: head-to-head with a preset verb
await tap(b, '[data-action="m-open-slip"]');
await tap(b, '[data-action="m-slip-set"][data-field="kind"][data-value="H2H"]');
await tap(b, '[data-action="m-slip-set"][data-field="verb"][data-value="melee-kills"]');
await tap(b, '[data-action="m-slip-set"][data-field="b"][data-value="dave"]');
const h2hLabel = await b.locator('[data-slip-label]').innerText();
check('a head-to-head reads "Bram melee-kills Dave"', h2hLabel === 'Bram melee-kills Dave', h2hLabel);
await b.locator('.m-sheet').screenshot({ path: out('phone-slip-h2h.png') });
await tap(b, '[data-action="m-slip-step"][data-step="2"]'); await tap(b, '[data-action="m-quick-stake"][data-pts="3"]');
await tap(b, '[data-action="m-slip-step"][data-step="3"]'); await tap(b, '[data-action="m-place-bet"]'); await b.waitForTimeout(1000);
check('B’s own bet is placed', (await text(b)).includes('Bram melee-kills Dave'));

// Lock (from a computer), end the match on the phone, vote
const desk = await device('desktop', { width: 1440, height: 900 }); await signIn(desk, 'Dave');
await desk.getByRole('button', { name: 'LOCK 75%', exact: true }).click(); await desk.waitForTimeout(1200);
await tap(a, '[data-action="end-match"]'); await a.waitForTimeout(1200);
const ballot = (await b.locator('#mobile-app .font-display.text-\\[14px\\]').allInnerTexts()).join(' | ');
check('B’s ballot asks about the round’s bets', /Did Bram finish 4th\?/.test(ballot) && /Bram melee-kills Dave/.test(ballot), ballot);
await tap(a, '[data-action="bet-vote"][data-choice="YES"]'); await a.waitForTimeout(800);
await a.screenshot({ path: out('phone-ballot.png') });
await r.finish(browser);
