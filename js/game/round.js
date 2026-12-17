// Round lifecycle: OPEN (bets + 75% ready check) -> LOCKED (match live) -> VOTING -> CLOSED -> next round.

import { PHASE, VOTE_DURATION_S } from '../config.js';
import { now } from '../core/clock.js';
import { html } from '../core/html.js';
import { createRound, suggestNextRoundName } from '../model.js';
import { getCurrentPlayer, getReadyStatus } from '../selectors.js';
import { clearStaging, logEvent, pushFeedEvent, state, ui } from '../state.js';
import { openAuthModal } from '../ui/auth-modal.js';
import { scrollFeedToBottom, toast } from '../ui/dom.js';
import { commit } from '../ui/render.js';
import { ensureResolution } from './resolution.js';

export function toggleReady() {
  const me = getCurrentPlayer();
  if (state.round.phase !== PHASE.OPEN || !me?.active) return;
  const ready = state.round.readyPlayerIds;
  state.round.readyPlayerIds = ready.includes(me.id) ? ready.filter((id) => id !== me.id) : [...ready, me.id];
  checkAutoLock();
  commit();
}

/** Locks the round once enough active players are ready. */
export function checkAutoLock() {
  const { readyCount, needed } = getReadyStatus();
  if (state.round.phase === PHASE.OPEN && readyCount >= needed) lockRound();
}

export function lockRound() {
  if (state.round.phase !== PHASE.OPEN) return;
  clearStaging();
  state.round.phase = PHASE.LOCKED;
  const { activeCount, needed } = getReadyStatus();
  logEvent('gold', html`<strong>Round ${state.round.number} Locked</strong> (${needed}/${activeCount} Ready — Match is Live!)`, { icon: '🔒' });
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
  if (state.players.length === 0) {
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
  toast(`Started Round ${nextNum}: ${roundName}`, 'success');
  commit();
  scrollFeedToBottom();
}
