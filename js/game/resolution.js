// End-of-round resolution: the vote timer, podium votes, Yes/No bet votes, bet settlement
// (1v1 steals, curse hot potatoes, Bounty Pile forfeits and bank payouts) and closing the round.

import { DRAFT_DURATION_S, EXACT_PLACE_BONUS, GHOST_ID, OUTCOME, OWNER, PHASE, PODIUM_POSITIONS, PRESCIENT_AFTER } from '../config.js';
import { now } from '../core/clock.js';
import { html, raw } from '../core/html.js';
import { bankMintCard, cardFromTemplate, exactPlaceBonusCard, isCurseCard, podiumCard } from '../model.js';
import {
  countBetVotes, countPodiumVotes, getActivePodiumPositions, getBet, getBountyCards, getCard, getClaimedPodiumPlayerIds,
  getPlayer, getResolution, getStrictMajority, isDraftTimeUp, isInactive, isPodiumComplete, isPodiumDerivedBet, isVotingTimeUp, playerName, sumCardPoints,
} from '../selectors.js';
import { addCard, emptyPodiumSlots, logEvent, moveCards, pushFeedEvent, session, state } from '../state.js';
import { closeModal, rectOf, scrollFeedToBottom, toast } from '../ui/dom.js';
import { animateCardFlight } from '../ui/effects.js';
import { ageDeKeet, applyWinEffects, protectLosingStake, sendToBountyAfterUse } from './memory-effects.js';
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

/**
 * Called by every device's round clock once voting time is up (see main.js).
 * Safe to run more than once: only votes that are still open get settled.
 */
export function expireVotes() {
  if (!isVotingTimeUp()) return;
  settleByPlurality(getResolution(state.round.number));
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
  if (isInactive(getPlayer(candidateId))) return toast(`${playerName(candidateId)} is inactive and can’t get a podium place.`, 'warn');

  // A voter can back a candidate for only one open podium spot.
  const voterId = session.playerId;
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
      if (winner.id === session.playerId) {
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

/** "1st" bets and exact places the podium covers settle as soon as that podium place is decided. */
function settlePodiumDerivedBets(roundNum) {
  const res = getResolution(roundNum);
  const slotForPlace = getActivePodiumPositions().map((pos) => res.podium.slots[pos.key]); // [1st, 2nd, 3rd]
  state.round.bets.forEach((bet) => {
    if (bet.settled || !isPodiumDerivedBet(bet)) return;
    const slot = slotForPlace[(bet.type === 'WINNER' ? 1 : bet.place) - 1];
    if (!slot?.settled) return;
    settleBet(bet.id, slot.winnerId === VOID ? VOID : slot.winnerId === bet.targetA ? YES : NO);
  });
}

/* ---------- Yes/No bets ---------- */

export function castBetVote(betId, choice) {
  const bet = getBet(betId);
  if (!bet || bet.settled || state.round.phase !== PHASE.VOTING) return;
  bet.votes[session.playerId] = choice;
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
    if (!protectLosingStake(bet.stakedCardIds, bet.bettorId)) forfeitToBounty(bet, fromRect);
  } else {
    payHouseWin(bet);
  }
  if (result === YES && bet.type === 'PLACE') rewardExactPlace(bet);

  checkRoundCompletion();
  commit();
  if (result !== VOID) scrollFeedToBottom();
}

/** Calling the exact place right pays a bonus; the third correct call (ever) quietly earns Prescient. */
function rewardExactPlace(bet) {
  const bettor = getPlayer(bet.bettorId);
  const round = state.round.number;
  const bonus = addCard(exactPlaceBonusCard(bet.label, EXACT_PLACE_BONUS, round), {
    owner: bettor.id,
    history: `Bonus for calling the exact place (Round ${round})`,
  });
  logEvent('gold', html`called the exact place! Bank minted <strong>${bonus.title} (+${EXACT_PLACE_BONUS} PT)</strong>`, { actorId: bettor.id });
  toast(`🎯 ${bettor.name} called the exact place: +${EXACT_PLACE_BONUS} PT bonus!`, 'success');

  const hits = [...state.pastBets, ...state.round.bets]
    .filter((b) => b.type === 'PLACE' && b.bettorId === bettor.id && b.settled && b.outcome === YES).length;
  const hasPrescient = state.cards.some((c) => c.templateKey === 'prescient' && c.originallyUnlockedBy === bettor.id);
  if (hits < PRESCIENT_AFTER || hasPrescient) return;
  const card = addCard(cardFromTemplate('prescient'), { owner: bettor.id, history: `Earned in Round ${round}` });
  logEvent('gold', html`earned <strong>🔮 ${card.title} (${card.points} PT)</strong>! Saw that coming.`, { actorId: bettor.id });
  toast(`🔮 ${bettor.name} earned ${card.title}!`, 'legendary');
}

function settleCounterBet(bet, result, fromRect) {
  const round = state.round.number;
  const bettorWon = result === YES;
  const bettor = getPlayer(bet.bettorId);
  const challenger = getPlayer(bet.counter.challengerId);
  const winner = bettorWon ? bettor : challenger;
  const loser = bettorWon ? challenger : bettor;
  const ownIds = bettorWon ? bet.stakedCardIds : bet.counter.stakedCardIds;
  const wonIds = bettorWon ? bet.counter.stakedCardIds : bet.stakedCardIds;
  const stolenPts = sumCardPoints(wonIds);

  moveCards(ownIds, winner.id);
  const saved = protectLosingStake(wonIds, loser.id);
  const stolen = saved ? [] : moveCards(wonIds, winner.id, `Stolen by ${winner.name} from ${loser.name} (Round ${round})`);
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

  if (saved) {
    logEvent('green', html`won the 1v1 vs. <strong>${loser.name}</strong>, but their stake was saved${curseNote}`, { actorId: winner.id });
  } else {
    const titles = stolen.map((c) => c.title).join(', ');
    logEvent('green', html`won 1v1 vs. <strong>${loser.name}</strong> and stole <strong>${titles}</strong>! <strong>${winner.name} earns +${stolenPts} PT</strong>${curseNote}`, { actorId: winner.id });
    toast(`${winner.name} stole ${titles} (+${stolenPts} PT)!`, 'success');
  }
  sendToBountyAfterUse(applyWinEffects({ winnerId: winner.id, stakeIds: ownIds, loserId: loser.id }), winner.id);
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
  const afterDraft = applyWinEffects({ winnerId: bettor.id, stakeIds: bet.stakedCardIds });
  // Only one winner drafts at a time; later winners wait in line (see finishBountyDraft).
  if (state.bountyDraft || getBountyCards().some((c) => c.points <= bet.points)) {
    const draft = { winnerId: bettor.id, betLabel: bet.label, totalPts: bet.points, remainingPts: bet.points, draftedTitles: [], returnToBounty: [] };
    if (state.bountyDraft) state.bountyDraftQueue.push(draft);
    else openDraft(draft);
    sendToBountyAfterUse(afterDraft, bettor.id);
    renderBountyDraftModal();
    return;
  }
  sendToBountyAfterUse(afterDraft, bettor.id);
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
  state.bountyDraft = null;
  closeDraft(draft);
  // Next winner in line. If nothing in the Bounty Pile fits their winnings, the bank pays them right away.
  while (state.bountyDraftQueue.length > 0 && !state.bountyDraft) {
    const next = state.bountyDraftQueue.shift();
    if (getBountyCards().some((c) => c.points <= next.remainingPts)) openDraft(next);
    else closeDraft(next);
  }
  renderBountyDraftModal();
  checkRoundCompletion();
  commit();
  scrollFeedToBottom();
}

/**
 * Opens a winner's draft. A winner who doesn't finish in time gets the rest from the bank (see expireDraft).
 * The ghost has no device to draft on, so he drafts right away.
 */
function openDraft(draft) {
  if (draft.winnerId === GHOST_ID) ghostDraft(draft);
  else state.bountyDraft = { ...draft, endsAt: now() + DRAFT_DURATION_S * 1000 };
}

/** The ghost's draft: the most valuable cards that fit his winnings, then the bank pays the rest. */
function ghostDraft(draft) {
  for (;;) {
    const card = getBountyCards().filter((c) => !isCurseCard(c) && c.points <= draft.remainingPts).sort((a, b) => b.points - a.points)[0];
    if (!card) break;
    moveCards([card.id], draft.winnerId, `Drafted from Bounty Pile by ${playerName(draft.winnerId)} (Round ${state.round.number})`);
    draft.remainingPts -= card.points;
    draft.draftedTitles.push(`${card.title} (${card.points} PT)`);
  }
  closeDraft(draft);
}

/** The round clock: a draft whose time is up ends as if its winner pressed finish, so the round can close. */
export function expireDraft() {
  if (isDraftTimeUp()) finishBountyDraft();
}

/** Ends a draft (no longer open): the bank mints what's left, and cards held back for it go to the Bounty Pile. */
function closeDraft(draft) {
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
  sendToBountyAfterUse(draft.returnToBounty ?? [], draft.winnerId);
}

/* ---------- Closing the round ---------- */

function checkRoundCompletion() {
  if (state.round.phase !== PHASE.VOTING || state.bountyDraft) return;
  if (isPodiumComplete(getResolution(state.round.number)) && allBetsSettled()) closeCurrentRound();
}

function closeCurrentRound() {
  if (state.round.phase === PHASE.CLOSED) return;
  state.round.phase = PHASE.CLOSED;
  state.round.voteEndsAt = null;
  const { number } = state.round;
  ageDeKeet(state.round);
  pushFeedEvent({ kind: 'ROUND_END', roundNum: number });
  toast(`Round ${number} closed! Start Round ${number + 1} at the bottom of the feed.`, 'success');
  commit();
  scrollFeedToBottom();
}
