// Shared bits for the browser checks: launching Chrome, where screenshots go, and pass/fail reporting.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const OUT_DIR = path.join(ROOT, 'tests', 'output');
fs.mkdirSync(OUT_DIR, { recursive: true });

/** Headless Chrome: the installed Chrome (channel "chrome"), or the browser at $CHROME_PATH. */
export const launch = () => chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
});

/** Path for a screenshot or other output file (tests/output, ignored by git). */
export const out = (name) => path.join(OUT_DIR, name);

/** check() prints PASS/FAIL lines; finish() prints a summary and exits with 1 on any failure or page error. */
export function reporter() {
  let failures = 0;
  const errors = [];
  return {
    errors,
    check(name, ok, detail = '') {
      if (!ok) failures++;
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      return ok;
    },
    watch(page, label = '') {
      page.on('pageerror', (e) => errors.push(`${label}${e.message}`));
      // A 409 from the table server is expected: two devices moved at once, and one redoes its move (js/sync.js).
      page.on('console', (m) => { if (m.type() === 'error' && !/status of 409/.test(m.text())) errors.push(`${label}${m.text()}`); });
      return page;
    },
    async finish(browser) {
      console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
      const failed = failures + (errors.length ? 1 : 0);
      console.log(failed ? `${failures} FAILED` : 'ALL PASS');
      await browser?.close();
      process.exit(failed ? 1 : 0);
    },
  };
}

/** Signs in on a shared table if the sign-in window is open: name plus PIN (players without a PIN set it now). */
export async function signInAs(page, name, pin = '1234') {
  if (!(await page.locator('#auth-name-input').isVisible())) return;
  await page.fill('#auth-name-input', name);
  await page.fill('#auth-pin-input', pin);
  await page.locator('[data-action="submit-sign-in"]').click();
  await page.waitForTimeout(800);
}
