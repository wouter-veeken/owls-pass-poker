// Round lifecycle: OPEN (bets + 75% ready check) -> LOCKED (match live) -> VOTING -> CLOSED -> next round.

import { BET_DURATION_S, PHASE, VOTE_DURATION_S } from '../config.js';
import { now } from '../core/clock.js';
import { html, raw } from '../core/html.js';
import { ROUND_CARD_DECK } from '../data/catalog.js';
import { cardFromTemplate, createRound, suggestNextRoundName } from '../model.js';
import { getHumanPlayers, getCurrentPlayer, getReadyStatus, isBettingTimeUp, isInactive } from '../selectors.js';
import { addCard, clearStaging, logEvent, pushFeedEvent, session, state, ui } from '../state.js';
import { openAuthModal } from '../ui/auth-modal.js';
import { scrollFeedToBottom, toast } from '../ui/dom.js';
import { commit } from '../ui/render.js';
import { ghostRoundStart } from './ghost.js';
import { ensureResolution } from './resolution.js';

/** Betting closes BET_DURATION_S after the round's first bet or ready-up. */
export function startBettingClock() {
  if (state.round.phase === PHASE.OPEN && !state.round.betEndsAt) state.round.betEndsAt = now() + BET_DURATION_S * 1000;
}

/** Called by every device's round clock once betting time is up (see main.js). Safe to run more than once. */
export function expireBetting() {
  if (isBettingTimeUp()) lockRound({ timeUp: true });
}

export function toggleReady() {
  const me = getCurrentPlayer();
  if (state.round.phase !== PHASE.OPEN || !me?.active) return;
  const ready = state.round.readyPlayerIds;
  const readying = !ready.includes(me.id);
  state.round.readyPlayerIds = readying ? [...ready, me.id] : ready.filter((id) => id !== me.id);
  if (readying) startBettingClock();
  checkAutoLock();
  commit();
}

/** Locks the round once enough active players are ready. */
export function checkAutoLock() {
  const { readyCount, needed } = getReadyStatus();
  if (state.round.phase === PHASE.OPEN && readyCount >= needed) lockRound();
}

export function lockRound({ timeUp = false } = {}) {
  if (state.round.phase !== PHASE.OPEN) return;
  clearStaging();
  state.round.phase = PHASE.LOCKED;
  state.round.betEndsAt = null;
  const { activeCount, needed } = getReadyStatus();
  logEvent('gold', timeUp
    ? html`<strong>Round ${state.round.number} Locked</strong> (betting time is up — Match is Live!)`
    : html`<strong>Round ${state.round.number} Locked</strong> (${needed}/${activeCount} Ready — Match is Live!)`, { icon: '🔒' });
  toast(`Round ${state.round.number} Locked! Match in progress.`, 'info');
  commit();
  scrollFeedToBottom();
}

export function startVoting() {
  if (state.round.phase !== PHASE.LOCKED) return;
  state.round.phase = PHASE.VOTING;
  state.round.voteEndsAt = now() + VOTE_DURATION_S * 1000;
  state.nextRoundDraftName = suggestNextRoundName(state.round.gameName, state.round.number + 1);
  ensureResolution(state.round.number);
  toast('Match ended! Vote on Podium & Bet outcomes at the bottom of the feed.', 'info');
  commit();
  scrollFeedToBottom();
}

/** name: what the starting player typed for the round; empty falls back to a suggestion. */
export function startNewRound(name = state.nextRoundDraftName) {
  const { number, gameName } = state.round;
  if (state.round.phase !== PHASE.CLOSED) return toast(`Close Round ${number} first before starting a new round!`, 'warn');
  if (getHumanPlayers().length === 0) {
    toast('Register at least one player before starting a round!', 'warn');
    openAuthModal();
    return;
  }

  state.pastBets.push(...state.round.bets);
  const nextNum = number + 1;
  const roundName = (name || '').trim() || suggestNextRoundName(gameName, nextNum);
  state.nextRoundDraftName = '';
  ui.nextRoundName = null;
  clearStaging();
  state.round = createRound(nextNum, roundName, PHASE.OPEN);

  pushFeedEvent({ kind: 'ROUND_START', roundNum: nextNum, gameName: roundName });
  dealRoundCards();
  ghostRoundStart();
  toast(`Started Round ${nextNum}: ${roundName}`, 'success');
  commit();
  scrollFeedToBottom();
}

/**
 * Every player who isn't inactive gets a round card (1 PT) from the endless Occupational Hazards deck, so
 * nobody runs out of cards for good.
 */
function dealRoundCards() {
  const round = state.round.number;
  const dealt = getHumanPlayers().filter((p) => !isInactive(p)).map((player) => {
    const key = ROUND_CARD_DECK[Math.floor(Math.random() * ROUND_CARD_DECK.length)];
    const card = addCard(cardFromTemplate(key), { owner: player.id, history: `Round card for ${player.name} (Round ${round})` });
    return { player, card };
  });
  if (dealt.length === 0) return;
  const list = dealt.map(({ player, card }) => html`${player.name}: <strong>${card.title}</strong>`).join(', ');
  logEvent('green', html`<strong>Round cards dealt</strong> (+1 PT each): ${raw(list)}`, { icon: '🃏' });
  const mine = dealt.find(({ player }) => player.id === session.playerId);
  if (mine) toast(`🃏 Your round card: ${mine.card.title} (+1 PT)`, 'success');
}
