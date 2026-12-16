// Round lifecycle: OPEN (bets + 75% ready check) -> LOCKED (match live) -> VOTING -> CLOSED -> next round.

import { PHASE, VOTE_DURATION_S } from '../config.js';
import { html } from '../core/html.js';
import { createRound, isPodiumDerivedBet, suggestNextRoundName } from '../model.js';
import { getCurrentPlayer, getReadyStatus, isPodiumComplete } from '../selectors.js';
import { clearStaging, logEvent, pushFeedEvent, state } from '../state.js';
import { openAuthModal } from '../ui/auth-modal.js';
import { scrollFeedToBottom, toast } from '../ui/dom.js';
import { renderBountyDraftModal } from '../ui/modals.js';
import { commit } from '../ui/render.js';
import { ensureResolution, startVoteTimer, stopVoteTimer } from './resolution.js';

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
  state.round.voteTimer = VOTE_DURATION_S;
  state.nextRoundDraftName = suggestNextRoundName(state.round.gameName, state.round.number + 1);
  ensureResolution(state.round.number);
  startVoteTimer();
  toast('Match ended! Vote on Podium & Bet outcomes at the bottom of the feed.', 'info');
  commit();
  scrollFeedToBottom();
}

export function startNewRound() {
  const { number, gameName } = state.round;
  if (state.round.phase !== PHASE.CLOSED) return toast(`Close Round ${number} first before starting a new round!`, 'warn');
  if (state.players.length === 0) {
    toast('Register at least one player before starting a round!', 'warn');
    openAuthModal();
    return;
  }

  stopVoteTimer();
  state.pastBets.push(...state.round.bets);
  const nextNum = number + 1;
  const name = state.nextRoundDraftName.trim() || suggestNextRoundName(gameName, nextNum);
  state.nextRoundDraftName = '';
  clearStaging();
  state.round = createRound(nextNum, name, PHASE.OPEN);

  pushFeedEvent({ kind: 'ROUND_START', roundNum: nextNum, gameName: name });
  toast(`Started Round ${nextNum}: ${name}`, 'success');
  commit();
  scrollFeedToBottom();
}

/** After a reload: restart an unfinished vote timer and reopen an unfinished bounty draft. */
export function resumeAfterLoad() {
  if (state.round.phase === PHASE.VOTING) {
    const res = ensureResolution(state.round.number);
    const openQuestions = state.round.bets.some((b) => !b.settled && !isPodiumDerivedBet(b));
    if (openQuestions || !isPodiumComplete(res)) startVoteTimer();
  }
  if (state.bountyDraft) setTimeout(renderBountyDraftModal, 150);
}
