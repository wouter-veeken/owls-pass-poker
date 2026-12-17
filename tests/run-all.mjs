// Runs the browser checks: `npm test` runs all of them, `npm test -- ghost sign-in` only the ones named.
// Solo checks share one static server; every shared-table check gets its own server with an empty table.
// Needs Google Chrome (or CHROME_PATH) and `npm install` for playwright-core. Output: tests/output/.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { ROOT } from './lib/harness.mjs';
import { startStaticServer, startTableServer } from './lib/servers.mjs';

// kind: 'solo' gets the static server's address; 'table' a fresh table server's; 'both' the table server, then the static one.
const CHECKS = [
  { name: 'effects', kind: 'solo' },
  { name: 'draft-timeout', kind: 'solo' },
  { name: 'round-cards', kind: 'solo' },
  { name: 'rules', kind: 'solo' },
  { name: 'ghost', kind: 'solo' },
  { name: 'card-text-fit', kind: 'solo' },
  { name: 'effect-card-fronts', kind: 'solo' },
  { name: 'card-flip', kind: 'solo' },
  { name: 'card-flip-back', kind: 'solo' },
  { name: 'card-back-scroll', kind: 'solo' },
  { name: 'round-in-progress', kind: 'solo' },
  { name: 'phone-slip-effects', kind: 'solo' },
  { name: 'phone-stake-cards', kind: 'solo' },
  { name: 'playthrough', kind: 'solo' },
  { name: 'sign-in', kind: 'both' },
  { name: 'away', kind: 'both' },
  { name: 'two-phones', kind: 'table' },
  { name: 'phone-sheets', kind: 'table' },
  { name: 'page-height', kind: 'table' },
  { name: 'memorial-placeholder', kind: 'table', memorial: { name: 'Test Name', line: '', photo: 'missing.jpg' } },
  { name: 'three-devices', kind: 'table' },
];

const wanted = process.argv.slice(2);
const unknown = wanted.filter((w) => !CHECKS.some((c) => c.name === w));
if (unknown.length) {
  console.error(`Unknown check: ${unknown.join(', ')}. Checks: ${CHECKS.map((c) => c.name).join(', ')}`);
  process.exit(2);
}
const checks = wanted.length ? CHECKS.filter((c) => wanted.includes(c.name)) : CHECKS;

function runCheck(name, args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(ROOT, 'tests', `${name}.mjs`), ...args], { cwd: ROOT });
    let output = '';
    child.stdout.on('data', (d) => { output += d; });
    child.stderr.on('data', (d) => { output += d; });
    child.on('close', (code) => resolve({ code, output }));
  });
}

const solo = await startStaticServer(8099);
const results = [];
let port = 8110;
for (const check of checks) {
  const table = check.kind === 'solo' ? null : await startTableServer(port++, { memorial: check.memorial });
  const args = check.kind === 'solo' ? [solo.url] : check.kind === 'table' ? [table.url] : [table.url, solo.url];
  const started = Date.now();
  process.stdout.write(`${check.name.padEnd(22)} `);
  const { code, output } = await runCheck(check.name, args);
  table?.close();
  const seconds = Math.round((Date.now() - started) / 1000);
  console.log(`${code === 0 ? 'ok' : 'FAILED'}  (${seconds} s)`);
  if (code !== 0) console.log(output.split('\n').filter((l) => /FAIL|Error|error/.test(l)).slice(0, 12).map((l) => `    ${l}`).join('\n'));
  results.push({ name: check.name, ok: code === 0 });
}
solo.close();

const failed = results.filter((r) => !r.ok);
console.log(failed.length ? `\n${failed.length} of ${results.length} checks failed: ${failed.map((f) => f.name).join(', ')}` : `\nAll ${results.length} checks passed.`);
process.exit(failed.length ? 1 : 0);
