// Shared table through the LAN server (server.js). Without a server, the game saves to localStorage instead.
//
// Every move runs on the device first. The new table then goes to the server, together with the
// version it was based on. If another device saved first, the server answers with its newer table,
// and the move runs again on top of that. Other devices' moves arrive through an event stream.

import { syncWithServerTime } from './core/clock.js';
import { freshEventIds, replaceState, state } from './state.js';
import { dropEffects, holdEffects, releaseEffects, toast } from './ui/dom.js';

const MAX_ATTEMPTS = 6;
const LOST_CONNECTION_NOTICE_MS = 3000;

let shared = false;
let version = 0;
let changed = false;
let stale = false; // a move failed to reach the server, so the local table may be ahead of it
let queue = Promise.resolve();
let onRemoteChange = () => {};

export const isShared = () => shared;

/** Whether the server had no table yet when this device connected (its first start). */
export const isServerEmpty = () => shared && version === 0;

/** Called (through commit) whenever a move changed the table. */
export function markChanged() {
  changed = true;
}

/**
 * Connects to the LAN server if the page was served by one; resolves to false otherwise.
 * onChange runs after another device's move replaced the table.
 */
export async function connectToServer(onChange) {
  // server.js marks the page it serves; elsewhere (GitHub Pages, a static server) there's nothing to connect to.
  if (!document.querySelector('meta[name="table-server"]')) return false;
  let body;
  try {
    const res = await fetch('api/state', { cache: 'no-store' });
    if (!res.ok) return false;
    body = await res.json();
  } catch {
    return false;
  }
  shared = true;
  onRemoteChange = onChange;
  syncWithServerTime(body.serverTime);
  version = body.version;
  if (body.state) replaceState(body.state);
  openEventStream();
  return true;
}

function applyRemote(nextVersion, nextState) {
  if (stale) {
    stale = false;
  } else if (nextVersion <= version) {
    return;
  }
  version = nextVersion;
  const known = new Set(state.feedEvents.map((e) => e.id));
  replaceState(nextState);
  state.feedEvents.forEach((e) => {
    if (!known.has(e.id)) freshEventIds.add(e.id);
  });
  onRemoteChange();
}

function openEventStream() {
  const events = new EventSource('api/events');
  let noticeTimer = null;
  let lost = false;

  events.onmessage = (message) => {
    const body = JSON.parse(message.data);
    syncWithServerTime(body.serverTime);
    if (body.state) applyRemote(body.version, body.state);
  };
  events.onopen = () => {
    clearTimeout(noticeTimer);
    if (lost) toast('Reconnected to the table.', 'success');
    lost = false;
  };
  // The browser reconnects by itself; only mention it if that takes a while.
  events.onerror = () => {
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => {
      if (!lost) toast('Lost the connection to the table. Reconnecting…', 'warn');
      lost = true;
    }, LOST_CONNECTION_NOTICE_MS);
  };
}

/**
 * Runs a move that may change the table and resolves to the move's return value.
 * With a LAN server, the changed table is saved there; if another device changed the table
 * first, the move runs again on the newer table. Moves from one device run one at a time.
 * Toasts and card animations from a move only show once it has been saved.
 */
export function runAction(move) {
  const run = queue.then(() => perform(move));
  queue = run.catch(() => {});
  return run;
}

async function perform(move) {
  if (!shared) return move();

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    changed = false;
    holdEffects();
    const result = move();
    if (!changed) {
      releaseEffects();
      return result;
    }

    let reply;
    try {
      reply = await send();
    } catch {
      dropEffects();
      stale = true;
      toast('Couldn’t reach the table server. Your last move wasn’t saved.', 'warn');
      return undefined;
    }
    if (reply.ok) {
      version = reply.version;
      releaseEffects();
      return result;
    }
    dropEffects();
    applyRemote(reply.version, reply.state);
  }
  toast('The table is busy. Try that again.', 'warn');
  return undefined;
}

async function send() {
  const res = await fetch('api/state', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseVersion: version, state }),
  });
  const body = await res.json();
  syncWithServerTime(body.serverTime);
  if (res.status === 409) return { ok: false, version: body.version, state: body.state };
  if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
  return { ok: true, version: body.version };
}
