// Zero-auth roster (unique names, no passwords) and automatic Online/Away presence for this tab.

import { AWAY_TIMEOUT_MS, GHOST_NAME, PRESENCE_POLL_MS } from '../config.js';
import { html } from '../core/html.js';
import { AVATARS, DEFAULT_AVATAR_KEY } from '../data/art.js';
import { STARTER_HAND } from '../data/catalog.js';
import { cardFromTemplate, createPlayer, sumPoints } from '../model.js';
import { findPlayerByName, getCurrentPlayer, getPlayer, isGhost, isInactive } from '../selectors.js';
import { addCard, clearStaging, logEvent, session, setAwayOnPurpose, setSessionPlayer, state, ui } from '../state.js';
import { isShared, runAction } from '../sync.js';
import { openAuthModal } from '../ui/auth-modal.js';
import { closeModal, isModalOpen, scrollFeedToBottom, toast } from '../ui/dom.js';
import { commit, renderAll } from '../ui/render.js';
import { checkAutoLock } from './round.js';

function switchToPlayer(player) {
  setSessionPlayer(player.id);
  setAwayOnPurpose(false);
  player.active = true;
  clearStaging();
  ui.handFilter = 'ALL';
  ui.handSearch = '';
}

export function signIn(playerId) {
  const player = getPlayer(playerId);
  if (!player || isGhost(player)) return;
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
  if (name.toLowerCase() === GHOST_NAME.toLowerCase()) return { error: `That name belongs to the ${GHOST_NAME}.` };
  const duplicate = findPlayerByName(name);
  if (duplicate) return { duplicate };

  const player = createPlayer(uniquePlayerId(name), name, AVATARS[avatarKey] ? avatarKey : DEFAULT_AVATAR_KEY);
  player.lastActionRound = state.round.number;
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

/**
 * Makes sure this device plays as a player who exists. Single-device play falls back to the first
 * player; on a shared table the device asks who you are.
 */
export function ensureIdentity() {
  if (getCurrentPlayer()) return;
  if (!isShared()) {
    setSessionPlayer(state.players[0]?.id);
    return;
  }
  setSessionPlayer(null);
  if (!isModalOpen('auth-modal')) openAuthModal();
}

/** Signs this device out (a shared table then asks who's playing). The player stays at the table. */
export function signOut() {
  setSessionPlayer(null);
  setAwayOnPurpose(false);
  clearStaging();
  renderAll();
  ensureIdentity();
}

/*
 * Presence. Away players don't count toward the ready check, vote majorities or co-sign quorums.
 * You can step away by hand (it sticks until you come back, and makes you inactive: see isInactive),
 * and a tab that's been out of focus for 15 minutes goes away automatically.
 */

let awayTimer = null;
let blurredAt = null;

function setPresence(active, message) {
  return runAction(() => applyPresence(active, message));
}

/** This tab just opened, so its player is online (unless they stepped away on purpose). */
export const markOnline = () => !session.awayOnPurpose && setPresence(true);

/** The online/away button. Run through runAction. */
export function toggleAway() {
  const me = getCurrentPlayer();
  if (!me) return;
  if (me.active && !isInactive(me)) {
    setAwayOnPurpose(true);
    me.awayByChoice = true;
    applyPresence(false, 'You stepped away: you’re inactive until you’re back.');
  } else {
    comeBack();
  }
}

/** The I'M BACK button (and the away button while away or inactive). Run through runAction. */
export function comeBack() {
  const me = getCurrentPlayer();
  if (!me) return;
  setAwayOnPurpose(false);
  me.awayByChoice = false;
  noteAction();
  applyPresence(true);
  commit();
  toast(`Welcome back, ${me.name}! You’re in the game again.`, 'success');
}

/** The signed-in player did something this round, so they're not inactive. Run inside runAction. */
export function noteAction() {
  const me = getCurrentPlayer();
  if (me) me.lastActionRound = state.round.number;
}

function applyPresence(active, message) {
  const me = getCurrentPlayer();
  if (!me || me.active === active) return;
  me.active = active;
  if (!active) {
    state.round.readyPlayerIds = state.round.readyPlayerIds.filter((id) => id !== me.id);
    checkAutoLock();
  }
  commit();
  if (message) toast(message, active ? 'success' : 'neutral');
}

function onTabActive() {
  clearTimeout(awayTimer);
  awayTimer = null;
  blurredAt = null;
  const me = getCurrentPlayer();
  if (session.awayOnPurpose || !me || me.active) return;
  setPresence(true, `Welcome back, ${me.name}! Status set to ONLINE.`);
}

function onTabInactive() {
  if (blurredAt !== null) return;
  blurredAt = Date.now();
  clearTimeout(awayTimer);
  awayTimer = setTimeout(() => setPresence(false, `${getCurrentPlayer()?.name} marked AWAY after 15 min out of focus.`), AWAY_TIMEOUT_MS);
}

export function initPresenceTracking() {
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'visible' ? onTabActive() : onTabInactive()));
  window.addEventListener('focus', onTabActive);
  window.addEventListener('blur', onTabInactive);
  // Browsers throttle background timers, so also poll.
  setInterval(() => {
    if (blurredAt !== null && Date.now() - blurredAt >= AWAY_TIMEOUT_MS && getCurrentPlayer()?.active) setPresence(false);
  }, PRESENCE_POLL_MS);
}
