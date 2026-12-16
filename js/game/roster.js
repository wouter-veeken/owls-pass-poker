// Zero-auth roster (unique names, no passwords) and automatic Online/Away presence for this tab.

import { AWAY_TIMEOUT_MS, PRESENCE_POLL_MS } from '../config.js';
import { html } from '../core/html.js';
import { AVATARS, DEFAULT_AVATAR_KEY } from '../data/art.js';
import { STARTER_HAND } from '../data/catalog.js';
import { cardFromTemplate, createPlayer, sumPoints } from '../model.js';
import { findPlayerByName, getCurrentPlayer, getPlayer } from '../selectors.js';
import { addCard, clearStaging, logEvent, state, ui } from '../state.js';
import { closeModal, scrollFeedToBottom, toast } from '../ui/dom.js';
import { commit } from '../ui/render.js';
import { checkAutoLock } from './round.js';

function switchToPlayer(player) {
  state.currentPlayerId = player.id;
  player.active = true;
  clearStaging();
  ui.handFilter = 'ALL';
  ui.handSearch = '';
}

export function signIn(playerId) {
  const player = getPlayer(playerId);
  if (!player) return;
  switchToPlayer(player);
  closeModal('auth-modal');
  commit({ resetBetTargets: true });
  toast(`Signed in as ${player.name} — welcome back!`, 'success');
}

/** Returns an error message, or null when signed in. Names match case-insensitively. */
export function signInByName(rawName) {
  const name = rawName.trim();
  if (!name) return 'Enter a player name to sign in.';
  const player = findPlayerByName(name);
  if (!player) return `No player named "${name}" found. Register below to create it!`;
  signIn(player.id);
  return null;
}

function uniquePlayerId(name) {
  const base = name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'player';
  let id = base;
  for (let n = 2; getPlayer(id); n++) id = `${base}${n}`;
  return id;
}

/** Returns { error } or { duplicate: player } when registration is refused, otherwise { player }. */
export function registerPlayer(rawName, avatarKey) {
  const name = rawName.trim();
  if (name.length < 2) return { error: 'Name must be at least 2 characters.' };
  const duplicate = findPlayerByName(name);
  if (duplicate) return { duplicate };

  const player = createPlayer(uniquePlayerId(name), name, AVATARS[avatarKey] ? avatarKey : DEFAULT_AVATAR_KEY);
  state.players.push(player);
  const starters = STARTER_HAND.map(cardFromTemplate);
  starters.forEach((fields) => addCard(fields, { owner: player.id, history: `Starter card dealt to ${player.name}` }));
  switchToPlayer(player);

  logEvent('green', html`joined the roster and received a <strong>${sumPoints(starters)} PT</strong> starter hand!`, { actorId: player.id });
  closeModal('auth-modal');
  toast(`Registered "${player.name}"! Your hand & progress will persist.`, 'success');
  commit({ resetBetTargets: true });
  scrollFeedToBottom();
  return { player };
}

/* ---------- Presence: Online while the tab is in use, Away after 10 minutes out of focus ---------- */

let awayTimer = null;
let blurredAt = null;

function setPresence(active, announce) {
  const me = getCurrentPlayer();
  if (!me || me.active === active) return;
  me.active = active;
  if (!active) {
    // Away players don't count toward the ready check.
    state.round.readyPlayerIds = state.round.readyPlayerIds.filter((id) => id !== me.id);
    checkAutoLock();
  }
  commit();
  if (announce) {
    toast(active ? `Welcome back, ${me.name}! Status set to ONLINE.` : `${me.name} marked AWAY after 10 min tab inactivity.`,
      active ? 'success' : 'neutral');
  }
}

function onTabActive() {
  clearTimeout(awayTimer);
  awayTimer = null;
  blurredAt = null;
  setPresence(true, getCurrentPlayer()?.active === false);
}

function onTabInactive() {
  if (blurredAt !== null) return;
  blurredAt = Date.now();
  clearTimeout(awayTimer);
  awayTimer = setTimeout(() => setPresence(false, true), AWAY_TIMEOUT_MS);
}

export function initPresenceTracking() {
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'visible' ? onTabActive() : onTabInactive()));
  window.addEventListener('focus', onTabActive);
  window.addEventListener('blur', onTabInactive);
  // Browsers throttle background timers, so also poll.
  setInterval(() => {
    if (blurredAt !== null && Date.now() - blurredAt >= AWAY_TIMEOUT_MS) setPresence(false, false);
  }, PRESENCE_POLL_MS);
}
