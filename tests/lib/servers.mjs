// Throwaway servers for the checks: a static server for solo play, and LAN table servers that each get their own
// empty data and memories folders, so tests never touch the real table in data/.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from './harness.mjs';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain' };

/** Serves the repo like GitHub Pages does (solo play). Resolves to { url, close }. */
export function startStaticServer(port) {
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.join(ROOT, name);
    if (!file.startsWith(ROOT) || name.split('/').some((p) => p.startsWith('.')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, () => resolve({ url: `http://localhost:${port}/`, close: () => server.close() })));
}

/**
 * Starts server.js on a fresh, empty table (it sets up the demo table on first start).
 * memorial: optional contents for memories/memorial.json. Resolves to { url, close }.
 */
export async function startTableServer(port, { memorial } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'owls-test-'));
  const dataDir = path.join(dir, 'data');
  const memoriesDir = path.join(dir, 'memories');
  fs.mkdirSync(dataDir);
  fs.mkdirSync(memoriesDir);
  if (memorial) fs.writeFileSync(path.join(memoriesDir, 'memorial.json'), JSON.stringify(memorial));
  const child = spawn(process.execPath, ['server.js', String(port)], {
    cwd: ROOT, env: { ...process.env, OWLS_DATA_DIR: dataDir, OWLS_MEMORIES_DIR: memoriesDir }, stdio: 'ignore',
  });
  const url = `http://localhost:${port}/`;
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(url)).ok) break;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  return { url, close: () => { child.kill(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
