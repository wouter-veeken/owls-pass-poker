// Name + PIN sign-in (shared table, fresh server with the demo seeded) and no player switching in solo mode.
// Usage: node signin-check.mjs <sharedUrl> <soloUrl>
import { launch, out } from './lib/harness.mjs';
const [SHARED, SOLO] = [process.argv[2] || 'http://localhost:8098/', process.argv[3] || 'http://localhost:8099/'];
const browser = await launch();
const errors = [];
let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };

async function device(url, viewport = { width: 1280, height: 860 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style'); s.textContent = '#toast-container{display:none!important}'; document.head.appendChild(s);
  }));
  await page.goto(url); await page.waitForTimeout(1300);
  return page;
}
const me = (page) => page.evaluate(async () => (await import('/js/selectors.js')).getCurrentPlayer()?.id ?? null);
const player = (page, id) => page.evaluate(async (pid) => {
  const p = (await import('/js/selectors.js')).getPlayer(pid);
  return p && { pinHash: p.pinHash ?? null, keys: Object.keys(p) };
}, id);
const errorText = (page, id) => page.locator(`#${id}`).innerText().catch(() => '');
async function play(page, name, pin) {
  await page.fill('#auth-name-input', name);
  if (pin !== undefined) await page.fill('#auth-pin-input', pin);
  await page.locator('[data-action="submit-sign-in"]').click(); await page.waitForTimeout(700);
}

// ---------- Shared table ----------
const a = await device(SHARED);
check('the sign-in window asks for a name and PIN, without a list of players to tap',
  await a.locator('#auth-name-input').isVisible() && await a.locator('#auth-pin-input').isVisible() && await a.locator('#auth-roster-list').count() === 0);

await play(a, 'Zed', '12');
check('a PIN must be 4 digits', /4 digits/.test(await errorText(a, 'signin-error')) && !(await me(a)));

await play(a, 'Zed', '1234');
check('a new name opens the new-player step', await a.locator('#auth-new-player-step').isVisible() && /Zed/.test(await a.locator('#auth-new-name').innerText()));
await a.fill('#auth-pin-confirm', '1243');
await a.locator('[data-action="submit-registration"]').click(); await a.waitForTimeout(600);
check('mismatched PINs are refused', /match/i.test(await errorText(a, 'register-error')) && !(await me(a)));
await a.fill('#auth-pin-confirm', '1234');
await a.locator('[data-action="pick-avatar"]').nth(2).click();
await a.locator('[data-action="submit-registration"]').click(); await a.waitForTimeout(900);
const zed = await player(a, 'zed');
check('joining creates the player and signs in', (await me(a)) === 'zed' && !(await a.locator('#auth-modal').isVisible()));
check('the PIN is stored scrambled, never as typed', zed?.pinHash && zed.pinHash !== '1234' && !zed.keys.includes('pin'), JSON.stringify(zed));

const b = await device(SHARED);
await play(b, 'Zed', '9999');
check('a wrong PIN is refused', /Wrong PIN/.test(await errorText(b, 'signin-error')) && !(await me(b)));
await play(b, 'zed', '1234');
check('the right PIN signs in, whatever the capitals', (await me(b)) === 'zed');
await b.reload(); await b.waitForTimeout(1300);
check('the device remembers you after a reload', (await me(b)) === 'zed' && !(await b.locator('#auth-modal').isVisible()));

const c = await device(SHARED);
await play(c, 'Wouter', '4321');
check('an existing player without a PIN sets one at sign-in', (await me(c)) === 'wouter' && Boolean((await player(c, 'wouter'))?.pinHash));
const d = await device(SHARED);
await play(d, 'Wouter', '0000');
check('after that, their PIN is required', /Wrong PIN/.test(await errorText(d, 'signin-error')) && !(await me(d)));
await play(d, 'Ghost of Xaverius', '1111');
check('nobody can sign in or register as the ghost', /Ghost of Xaverius/.test(await errorText(d, 'signin-error')) && !(await d.locator('#auth-new-player-step').isVisible()));

// Reset a PIN from the player menu
await a.locator('#player-menu-button').click(); await a.waitForTimeout(200);
const menuA = await a.locator('#player-menu [role="menuitem"]').allInnerTexts();
check('the menu has a PIN reset and no Switch player', menuA.some((t) => /Reset a player/.test(t)) && !menuA.some((t) => /Switch player/.test(t)), menuA.join(' | '));
await a.locator('[data-action="open-reset-pin"]').click(); await a.waitForTimeout(300);
await a.locator('#reset-pin-select').selectOption('wouter');
await a.locator('[data-action="confirm-reset-pin"]').click(); await a.waitForTimeout(900);
const reset = await a.evaluate(async () => {
  const { state } = await import('/js/state.js');
  return { pin: state.players.find((p) => p.id === 'wouter').pinHash ?? null,
    feed: state.feedEvents.some((e) => /reset .*Wouter.*PIN/.test((e.text || '').replace(/<[^>]+>/g, ''))) };
});
check('resetting clears the PIN and the feed shows it', reset.pin === null && reset.feed, JSON.stringify(reset));
await play(d, 'Wouter', '5555');
check('after a reset, the next sign-in sets a new PIN', (await me(d)) === 'wouter');

// ---------- Solo: no PIN, no switching ----------
const s = await device(SOLO);
await s.locator('#player-menu-button').click(); await s.waitForTimeout(200);
const menuS = await s.locator('#player-menu [role="menuitem"]').allInnerTexts();
check('solo: no Switch player in the menu', !menuS.some((t) => /Switch player/.test(t)), menuS.join(' | '));
check('solo: no PIN field', await s.evaluate(() => document.getElementById('auth-pin-input')?.closest('[data-pin-field]')?.classList.contains('hidden') ?? false));

console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
if (errors.length) failures++;
console.log(failures ? `${failures} FAILED` : 'ALL PASS');
await browser.close();
process.exit(failures ? 1 : 0);
