// Owl's Pass Poker LAN server: serves the game to every device on the network and stores the
// shared table. No dependencies: needs only Node.js 18 or newer.
//
//   node server.js          (port 8080)
//   node server.js 9000     (another port)
//
// The table is saved to data/state.json after every move, so restarting loses nothing.
// Set OWLS_DATA_DIR to keep the table somewhere else (for example a separate test table).
//
// Personal files (the memorial photo, later memory-card photos) go in memories/, which git ignores.
// They're only served here, never on GitHub Pages. OWLS_MEMORIES_DIR points somewhere else.
//
// API (used by js/sync.js):
//   GET /api/state    -> { version, state, serverTime }
//   PUT /api/state    <- { baseVersion, state }; 409 with the current table if baseVersion is outdated
//   GET /api/events   -> server-sent events, one message per table change
//   GET /api/memories -> { memorial: { name, line, photoUrl } | null }, from memories/memorial.json

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.OWLS_DATA_DIR ? path.resolve(process.env.OWLS_DATA_DIR) : path.join(ROOT, 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const MEMORIES_DIR = process.env.OWLS_MEMORIES_DIR ? path.resolve(process.env.OWLS_MEMORIES_DIR) : path.join(ROOT, 'memories');
const PORT = Number(process.argv[2] || process.env.PORT || 8080);
const MAX_BODY_BYTES = 20 * 1024 * 1024;
const HEARTBEAT_MS = 20_000;

// Only these files are served; anything else (data/, docs/, dotfiles, .md notes) is not.
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};
const PRIVATE_DIRS = new Set(['data', 'docs', 'memories', 'node_modules']); // memories/ goes through serveMemory

/* ---------- Table storage ---------- */

function loadTable() {
  try {
    const saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    if (Number.isInteger(saved.version)) return saved;
  } catch {
    // No saved table yet (or unreadable): start empty; the first device sets up the demo table.
  }
  return { version: 0, state: null };
}

let table = loadTable();
let saving = Promise.resolve();

function saveTable() {
  const json = JSON.stringify(table);
  saving = saving
    .then(async () => {
      await fsp.mkdir(DATA_DIR, { recursive: true });
      const tmp = `${STATE_FILE}.tmp`;
      await fsp.writeFile(tmp, json);
      await fsp.rename(tmp, STATE_FILE); // replace in one step, so a crash never leaves half a file
    })
    .catch((err) => console.error(`Could not save the table: ${err.message}`));
}

/* ---------- Live updates ---------- */

const listeners = new Set();

const tableMessage = () => JSON.stringify({ version: table.version, state: table.state, serverTime: Date.now() });

function broadcast() {
  const message = `data: ${tableMessage()}\n\n`;
  listeners.forEach((res) => res.write(message));
}

setInterval(() => listeners.forEach((res) => res.write(': ping\n\n')), HEARTBEAT_MS).unref();

function openEventStream(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.write(`retry: 2000\ndata: ${tableMessage()}\n\n`);
  listeners.add(res);
  req.on('close', () => listeners.delete(res));
}

/* ---------- Memories (personal files, LAN only) ---------- */

const PHOTO_FILE = /^[\w.-]+\.(jpe?g|png|webp|gif)$/i;

async function readMemorial() {
  let config;
  try {
    config = JSON.parse(await fsp.readFile(path.join(MEMORIES_DIR, 'memorial.json'), 'utf8'));
  } catch {
    return null; // no memorial configured
  }
  const text = (value) => (typeof value === 'string' ? value.trim().slice(0, 120) : '');
  if (!text(config.name)) return null;
  let photoUrl = null;
  if (PHOTO_FILE.test(config.photo || '')) {
    try {
      await fsp.access(path.join(MEMORIES_DIR, config.photo));
      photoUrl = `memories/${encodeURIComponent(config.photo)}`;
    } catch {
      // Photo not added yet: show the memorial without it.
    }
  }
  return { name: text(config.name), line: text(config.line), photoUrl };
}

async function serveMemory(relative, res) {
  const name = relative.slice('memories/'.length);
  if (!PHOTO_FILE.test(name)) return sendJson(res, 404, { error: 'Not found' });
  try {
    const content = await fsp.readFile(path.join(MEMORIES_DIR, name));
    res.writeHead(200, { 'Content-Type': MIME_TYPES[path.extname(name).toLowerCase()], 'Cache-Control': 'no-cache' });
    res.end(content);
  } catch {
    sendJson(res, 404, { error: 'Not found' });
  }
}

/* ---------- Requests ---------- */

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request too large'));
        req.destroy();
      } else {
        chunks.push(chunk);
      }
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const looksLikeTable = (value) => value && typeof value === 'object' && Array.isArray(value.players) && Array.isArray(value.cards);

async function saveMove(req, res) {
  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch {
    return sendJson(res, 400, { error: 'Expected a JSON body' });
  }
  if (!Number.isInteger(body?.baseVersion) || !looksLikeTable(body.state)) {
    return sendJson(res, 400, { error: 'Expected { baseVersion, state }' });
  }
  if (body.baseVersion !== table.version) {
    // Another device saved first: send the newer table so this device can redo its move on top.
    return sendJson(res, 409, { version: table.version, state: table.state, serverTime: Date.now() });
  }
  table = { version: table.version + 1, state: body.state };
  saveTable();
  broadcast();
  return sendJson(res, 200, { version: table.version, serverTime: Date.now() });
}

async function serveFile(pathname, res) {
  let relative;
  try {
    relative = decodeURIComponent(pathname).replace(/^\/+/, '') || 'index.html';
  } catch {
    return sendJson(res, 400, { error: 'Bad path' });
  }
  if (relative.startsWith('memories/')) return serveMemory(relative, res);
  const filePath = path.resolve(ROOT, relative);
  const parts = path.relative(ROOT, filePath).split(path.sep);
  const type = MIME_TYPES[path.extname(filePath).toLowerCase()];
  const allowed = type && !parts.includes('..') && !parts.some((p) => p.startsWith('.')) && !PRIVATE_DIRS.has(parts[0]);
  if (!allowed || filePath === fileURLToPath(import.meta.url)) return sendJson(res, 404, { error: 'Not found' });

  try {
    let content = await fsp.readFile(filePath);
    // Tell the page it came from the table server, so it connects instead of playing solo (see js/sync.js).
    if (filePath === path.join(ROOT, 'index.html')) {
      content = content.toString('utf8').replace('<head>', '<head>\n  <meta name="table-server" content="shared" />');
    }
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    res.end(content);
  } catch {
    sendJson(res, 404, { error: 'Not found' });
  }
}

const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  try {
    if (pathname === '/api/state' && req.method === 'GET') {
      return sendJson(res, 200, { version: table.version, state: table.state, serverTime: Date.now() });
    }
    if (pathname === '/api/state' && req.method === 'PUT') return await saveMove(req, res);
    if (pathname === '/api/events' && req.method === 'GET') return openEventStream(req, res);
    if (pathname === '/api/memories' && req.method === 'GET') return sendJson(res, 200, { memorial: await readMemorial() });
    if (req.method === 'GET' || req.method === 'HEAD') return await serveFile(pathname, res);
    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    if (!res.headersSent) sendJson(res, 500, { error: 'Server error' });
  }
});

/* ---------- Start & stop ---------- */

function lanAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((net) => net && net.family === 'IPv4' && !net.internal)
    .map((net) => net.address);
}

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') console.error(`Port ${PORT} is already in use. Try another one: node server.js ${PORT + 1}`);
  else console.error(err.message);
  process.exit(1);
});

server.listen(PORT, () => {
  const addresses = lanAddresses();
  console.log("\nOwl's Pass Poker table server is running.\n");
  console.log('Open the game on any phone or computer on this network:');
  addresses.forEach((ip) => console.log(`  http://${ip}:${PORT}`));
  if (addresses.length === 0) console.log('  (no network connection found; connect to the LAN and restart)');
  console.log(`  http://${os.hostname()}.local:${PORT}   (works on most devices too)`);
  console.log(`\nOn this computer: http://localhost:${PORT}`);
  console.log(`Table saved in ${path.relative(process.cwd(), STATE_FILE) || STATE_FILE}${table.version ? ` (version ${table.version})` : ' (new table)'}.`);
  console.log('Press Ctrl+C to stop.\n');
});

function stop() {
  console.log('\nStopping. Saving the table…');
  server.close();
  listeners.forEach((res) => res.end());
  saving.finally(() => process.exit(0));
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);
