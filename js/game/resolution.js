// End-of-round resolution: the vote timer, podium votes, Yes/No bet votes, bet settlement
// (1v1 steals, curse hot potatoes, Bounty Pile forfeits and bank payouts) and closing the round.

import { OUTCOME, OWNER, PHASE, PODIUM_POSITIONS } from '../config.js';
import { html, raw } from '../core/html.js';
import { bankMintCard, podiumCard } from '../model.js';
import {
  countBetVotes, countPodiumVotes, getActivePodiumPositions, getBet, getBountyCards, getCard, getClaimedPodiumPlayerIds,
  getPlayer, getResolution, getStrictMajority, isPodiumComplete, playerName, sumCardPoints,
} from '../selectors.js';
import { addCard, emptyPodiumSlots, logEvent, moveCards, pushFeedEvent, state } from '../state.js';
import { closeModal, rectOf, scrollFeedToBottom, toast } from '../ui/dom.js';
import { animateCardFlight } from '../ui/effects.js';
import { updateTimerDisplays } from '../ui/feed.js';
import { renderBountyDraftModal } from '../ui/modals.js';
import { commit } from '../ui/render.js';

const { YES, NO, VOID } = OUTCOME;

/** Creates the round's results block (podium + questions) in the feed if it doesn't exist yet. */
export function ensureResolution(roundNum) {
  if (!state.roundResolutions[roundNum]) {
    state.roundResolutions[roundNum] = {
      roundNum,
      gameName: state.round.gameName || `Round ${roundNum}`,
      betIds: state.round.bets.map((b) => b.id),
      podium: { slots: emptyPodiumSlots() },
    };
  }
  if (!state.feedEvents.some((e) => e.kind === 'RESOLUTION' && e.roundNum === roundNum)) {
    pushFeedEvent({ kind: 'RESOLUTION', roundNum });
  }
  return state.roundResolutions[roundNum];
}

const allBetsSettled = () => state.round.bets.every((b) => b.settled);

/* ---------- Vote timer ---------- */

let voteTimerHandle = null;

export function stopVoteTimer() {
  clearInterval(voteTimerHandle);
  voteTimerHandle = null;
}

export function startVoteTimer() {
  stopVoteTimer();
  voteTimerHandle = setInterval(tickVoteTimer, 1000);
}

function tickVoteTimer() {
  const res = getResolution(state.round.number);
  if (state.round.phase !== PHASE.VOTING || (allBetsSettled() && isPodiumComplete(res))) {
    stopVoteTimer();
    return;
  }
  state.round.voteTimer = Math.max(0, state.round.voteTimer - 1);
  updateTimerDisplays();
  if (state.round.voteTimer <= 0) {
    stopVoteTimer();
    settleByPlurality(res);
  }
}

/** Timer ran out: each open vote goes to its leader, ties void. */
function settleByPlurality(res) {
  if (res) {
    getActivePodiumPositions().forEach((pos) => {
      const slot = res.podium.slots[pos.key];
      if (!slot || slot.settled) return;
      const claimed = getClaimedPodiumPlayerIds(res);
      const ranked = Object.entries(countPodiumVotes(slot))
        .filter(([playerId, count]) => count > 0 && !claimed.includes(playerId))
        .sort((a, b) => b[1] - a[1]);
      const hasLeader = ranked.length === 1 || (ranked.length > 1 && ranked[0][1] > ranked[1][1]);
      settlePodiumSlot(state.round.number, pos.key, hasLeader ? ranked[0][0] : VOID);
    });
  }
  state.round.bets.forEach((bet) => {
    if (bet.settled) return;
    const { yes, no } = countBetVotes(bet);
    settleBet(bet.id, yes > no ? YES : no > yes ? NO : VOID);
  });
}

/* ---------- Podium ---------- */

export function castPodiumVote(roundNum, posKey, candidateId) {
  const res = getResolution(roundNum);
  if (!res || state.round.phase !== PHASE.VOTING || state.round.number !== roundNum) return;
  const slot = res.podium.slots[posKey];
  if (!slot || slot.settled) return;
  if (getClaimedPodiumPlayerIds(res).includes(candidateId)) return toast('That player already won another podium spot!', 'warn');

  // A voter can back a candidate for only one open podium spot.
  const voterId = state.currentPlayerId;
  getActivePodiumPositions().forEach((pos) => {
    const other = res.podium.slots[pos.key];
    if (pos.key !== posKey && other && !other.settled && other.votes[voterId] === candidateId) delete other.votes[voterId];
  });
  slot.votes[voterId] = candidateId;

  if ((countPodiumVotes(slot)[candidateId] || 0) >= getStrictMajority()) settlePodiumSlot(roundNum, posKey, candidateId);
  else commit();
}

export function quickSettlePodiumSlot(roundNum, posKey, candidateId) {
  if (state.round.phase !== PHASE.VOTING || state.round.number !== roundNum) return;
  settlePodiumSlot(roundNum, posKey, candidateId);
}

function settlePodiumSlot(roundNum, posKey, winnerId) {
  const res = getResolution(roundNum);
  const pos = PODIUM_POSITIONS.find((p) => p.key === posKey);
  const slot = res?.podium.slots[posKey];
  if (!pos || !slot || slot.settled) return;
  if (winnerId !== VOID && getClaimedPodiumPlayerIds(res).includes(winnerId)) {
    toast('That player already claimed another podium spot!', 'warn');
    return;
  }

  slot.settled = true;
  slot.winnerId = winnerId;

  if (winnerId === VOID) {
    logEvent('brown', html`Round ${roundNum} <strong>${pos.label}</strong> vote tied/expired — no podium card awarded.`, { icon: '↩️' });
  } else {
    // The winner can't also take another spot, so drop pending votes for them elsewhere.
    getActivePodiumPositions().forEach((other) => {
      const otherSlot = res.podium.slots[other.key];
      if (!otherSlot || otherSlot.settled) return;
      Object.keys(otherSlot.votes).forEach((voterId) => {
        if (otherSlot.votes[voterId] === winnerId) delete otherSlot.votes[voterId];
      });
    });

    const winner = getPlayer(winnerId);
    if (winner) {
      const card = addCard(podiumCard(pos, roundNum, res.gameName), {
        owner: winner.id,
        history: `Awarded to ${winner.name} for ${pos.label} (Round ${roundNum})`,
      });
      slot.mintedCardId = card.id;
      if (winner.id === state.currentPlayerId) {
        animateCardFlight(card, rectOf(`[data-resolution-card="${roundNum}"]`), rectOf('#hand-column'));
      }
      logEvent('gold', html`claimed ${pos.medal} <strong>${pos.label}</strong>! Minted <strong>${card.title} (+${pos.pts} PT)</strong>`, { actorId: winner.id });
      toast(`${pos.medal} ${winner.name} won ${pos.label} (+${pos.pts} PT card)!`, 'success');
    }
  }

  settlePodiumDerivedBets(roundNum);
  checkRoundCompletion();
  commit();
  scrollFeedToBottom();
}

/** "1st Place" and "Top 2" bets resolve from the podium as soon as the answer is known. */
function settlePodiumDerivedBets(roundNum) {
  const res = getResolution(roundNum);
  const { first, second } = res.podium.slots;
  const podiumDone = isPodiumComplete(res);

  state.round.bets.forEach((bet) => {
    if (bet.settled) return;
    if (bet.type === 'WINNER' && first?.settled) {
      settleBet(bet.id, first.winnerId === VOID ? VOID : first.winnerId === bet.targetA ? YES : NO);
    } else if (bet.type === 'PODIUM') {
      const wonByTarget = [first, second].some((slot) => slot?.settled && slot.winnerId === bet.targetA);
      if (wonByTarget) settleBet(bet.id, YES);
      else if (first?.settled && second?.settled) settleBet(bet.id, first.winnerId === VOID && second.winnerId === VOID ? VOID : NO);
      else if (podiumDone) settleBet(bet.id, NO);
    }
  });
}

/* ---------- Yes/No bets ---------- */

export function castBetVote(betId, choice) {
  const bet = getBet(betId);
  if (!bet || bet.settled || state.round.phase !== PHASE.VOTING) return;
  bet.votes[state.currentPlayerId] = choice;
  const { yes, no } = countBetVotes(bet);
  const majority = getStrictMajority();
  if (yes >= majority) settleBet(betId, YES);
  else if (no >= majority) settleBet(betId, NO);
  else commit();
}

export function quickSettleBet(betId, result) {
  if (state.round.phase !== PHASE.VOTING) return;
  settleBet(betId, result);
}

function settleBet(betId, result) {
  const bet = getBet(betId);
  if (!bet || bet.settled) return;
  bet.settled = true;
  bet.outcome = result;
  const fromRect = rectOf(`[data-bet-card="${betId}"]`);

  if (result === VOID) {
    moveCards(bet.stakedCardIds, bet.bettorId);
    if (bet.counter) {
      moveCards([...bet.counter.stakedCardIds, bet.counter.curseCardId].filter(Boolean), bet.counter.challengerId);
    }
    logEvent('brown', html`Bet <em>"${bet.label}"</em> ended in a tie — <strong>voided</strong> &amp; cards returned.`, { icon: '↩️' });
  } else if (bet.counter) {
    settleCounterBet(bet, result, fromRect);
  } else if (result === NO) {
    forfeitToBounty(bet, fromRect);
  } else {
    payHouseWin(bet);
  }

  checkRoundCompletion();
  commit();
  if (result !== VOID) scrollFeedToBottom();
}

function settleCounterBet(bet, result, fromRect) {
  const round = state.round.number;
  const bettorWon = result === YES;
  const bettor = getPlayer(bet.bettorId);
  const challenger = getPlayer(bet.counter.challengerId);
  const winner = bettorWon ? bettor : challenger;
  const loser = bettorWon ? challenger : bettor;
  const wonIds = bettorWon ? bet.counter.stakedCardIds : bet.stakedCardIds;
  const stolenPts = sumCardPoints(wonIds);

  moveCards(bettorWon ? bet.stakedCardIds : bet.counter.stakedCardIds, winner.id);
  const stolen = moveCards(wonIds, winner.id, `Stolen by ${winner.name} from ${loser.name} (Round ${round})`);
  const handRect = rectOf('#hand-column');
  stolen.forEach((card) => animateCardFlight(card, fromRect, handRect));

  // The curse rider is a hot potato: it always ends with the loser of the 1v1.
  let curseNote = '';
  const curse = getCard(bet.counter.curseCardId);
  if (curse) {
    const challengerWon = !bettorWon;
    moveCards([curse.id], loser.id, challengerWon
      ? `Hot-potato cursed onto ${loser.name} by ${winner.name} (Round ${round})`
      : `Curse rider bounced back to ${challenger.name} after losing 1v1 (Round ${round})`);
    curseNote = challengerWon
      ? html` &amp; dumped <strong>☠ ${curse.title} (${curse.points} PT)</strong> onto ${loser.name}!`
      : html` (<strong>☠ ${curse.title}</strong> bounced back to ${challenger.name})`;
  }

  const titles = stolen.map((c) => c.title).join(', ');
  logEvent('green', html`won 1v1 vs. <strong>${loser.name}</strong> and stole <strong>${titles}</strong>! <strong>${winner.name} earns +${stolenPts} PT</strong>${curseNote}`, { actorId: winner.id });
  toast(`${winner.name} stole ${titles} (+${stolenPts} PT)!`, 'success');
}

function forfeitToBounty(bet, fromRect) {
  const bettor = getPlayer(bet.bettorId);
  const lost = moveCards(bet.stakedCardIds, OWNER.BOUNTY, `Forfeited by ${bettor.name} to Bounty Pile (Round ${state.round.number})`);
  const bountyRect = rectOf('#bounty-pile-widget');
  lost.forEach((card) => animateCardFlight(card, fromRect, bountyRect));
  const titles = lost.map((c) => `${c.title} (${c.points} PT)`).join(', ');
  logEvent('rust', html`lost vs. House — <strong>${titles}</strong> dropped into the <strong>Bounty Pile</strong>`, { actorId: bettor.id });
  toast(`${bettor.name}'s cards dropped into the Bounty Pile!`, 'warn');
}

/** House win: draft forfeited cards from the Bounty Pile first; the bank mints whatever is left. */
function payHouseWin(bet) {
  const bettor = getPlayer(bet.bettorId);
  moveCards(bet.stakedCardIds, bettor.id);
  if (getBountyCards().some((c) => c.points <= bet.points)) {
    state.bountyDraft = { winnerId: bettor.id, betLabel: bet.label, totalPts: bet.points, remainingPts: bet.points, draftedTitles: [] };
    renderBountyDraftModal();
    return;
  }
  const minted = mintBankPayout(bettor.id, bet.label, bet.points);
  logEvent('green', html`won vs. House! Bank minted <strong>${minted.title}</strong> — <strong>${bettor.name} earns +${bet.points} PT</strong>`, { actorId: bettor.id });
  toast(`Bank minted "${minted.title}" (+${bet.points} PT) for ${bettor.name}!`, 'success');
}

function mintBankPayout(ownerId, betLabel, points) {
  const round = state.round.number;
  return addCard(bankMintCard(betLabel, points, round), {
    owner: ownerId,
    history: `Auto-minted by Bank for ${playerName(ownerId)} (Round ${round})`,
  });
}

/* ---------- Bounty draft ---------- */

export function draftBountyCard(cardId) {
  const draft = state.bountyDraft;
  const card = getCard(cardId);
  if (!draft || !card || card.currentOwnerId !== OWNER.BOUNTY || card.points > draft.remainingPts) return;

  const winnerName = playerName(draft.winnerId);
  moveCards([card.id], draft.winnerId, `Drafted from Bounty Pile by ${winnerName} (Round ${state.round.number})`);
  draft.remainingPts -= card.points;
  draft.draftedTitles.push(`${card.title} (${card.points} PT)`);
  toast(`${playerName(draft.winnerId, 'Winner')} drafted "${card.title}" from the Bounty Pile!`, 'success');

  if (draft.remainingPts <= 0 || !getBountyCards().some((c) => c.points <= draft.remainingPts)) {
    finishBountyDraft();
  } else {
    renderBountyDraftModal();
    commit();
  }
}

export function finishBountyDraft() {
  const draft = state.bountyDraft;
  if (!draft) {
    closeModal('bounty-draft-modal');
    return;
  }

  const parts = [];
  if (draft.draftedTitles.length > 0) {
    parts.push(html`drafted <strong>${draft.draftedTitles.join(', ')}</strong> from the Bounty Pile`);
  }
  if (draft.remainingPts > 0) {
    const minted = mintBankPayout(draft.winnerId, draft.betLabel, draft.remainingPts);
    parts.push(html`Bank minted <strong>${minted.title} (${draft.remainingPts} PT)</strong>`);
  }
  logEvent('green', html`won vs. House — ${raw(parts.join(' and '))}! <strong>${playerName(draft.winnerId)} earns +${draft.totalPts || draft.remainingPts} PT</strong>`, {
    actorId: draft.winnerId,
  });

  state.bountyDraft = null;
  closeModal('bounty-draft-modal');
  checkRoundCompletion();
  commit();
  scrollFeedToBottom();
}

/* ---------- Closing the round ---------- */

function checkRoundCompletion() {
  if (state.round.phase !== PHASE.VOTING || state.bountyDraft) return;
  if (isPodiumComplete(getResolution(state.round.number)) && allBetsSettled()) closeCurrentRound();
}

function closeCurrentRound() {
  if (state.round.phase === PHASE.CLOSED) return;
  stopVoteTimer();
  state.round.phase = PHASE.CLOSED;
  const { number } = state.round;
  pushFeedEvent({ kind: 'ROUND_END', roundNum: number });
  toast(`Round ${number} closed! Start Round ${number + 1} at the bottom of the feed.`, 'success');
  commit();
  scrollFeedToBottom();
}
