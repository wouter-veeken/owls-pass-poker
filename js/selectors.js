// Read-only queries over `state` and `ui`. No mutations, no DOM.

import { now } from './core/clock.js';
import { GHOST_ID, INACTIVE_AFTER_ROUNDS, OWNER, PHASE, PODIUM_POSITIONS, READY_RATIO } from './config.js';
import { AWARDS, CARD_CATALOG, SETS, setMembers } from './data/catalog.js';
import { betSignature, cardIdentity, setMultiplier, sumPoints } from './model.js';
import { getCard, session, state, ui } from './state.js';
import { isShared } from './sync.js';

export { getCard };

/* ---------- Players ---------- */

export const getPlayer = (id) => state.players.find((p) => p.id === id);
/** The signed-in player. Never the ghost: nobody can play as him. */
export const getCurrentPlayer = () => {
  const player = getPlayer(session.playerId);
  return isGhost(player) ? undefined : player;
};
/** The Ghost of Xaverius is on the leaderboard and bets, but isn't a player in any other way. */
export const isGhost = (player) => player?.id === GHOST_ID;

/** Everyone who actually plays: the ones who vote, ready up, get podium places, nominations and round cards. */
export const getHumanPlayers = () => state.players.filter((p) => !isGhost(p));

/** Finished rounds since the player's last action (bet, vote, ready-up, ...). */
const roundsWithoutAction = (player) => {
  const finished = state.round.phase === PHASE.CLOSED ? state.round.number : state.round.number - 1;
  return finished - (player.lastActionRound ?? state.round.number);
};

/**
 * Inactive players stepped away by hand or (on a shared table) did nothing for two rounds in a row. Their
 * moves are refused, they can't get podium places or round cards, and they don't count toward any vote.
 * Single-device play only counts stepping away: one device plays everyone there.
 */
export const isInactive = (player) =>
  Boolean(player && !isGhost(player) && (player.awayByChoice || (isShared() && roundsWithoutAction(player) >= INACTIVE_AFTER_ROUNDS)));

/** Online and not inactive: these players count toward the ready check, vote majorities and quorums. */
export const getActivePlayers = () => getHumanPlayers().filter((p) => p.active && !isInactive(p));
export const playerName = (id, fallback = 'Player') => getPlayer(id)?.name ?? fallback;
export const findPlayerByName = (name) => getHumanPlayers().find((p) => p.name.toLowerCase() === name.trim().toLowerCase());

export const getRankedPlayers = () =>
  [...state.players].sort((a, b) => getPlayerPoints(b.id) - getPlayerPoints(a.id));

/** Majority of active players needed to settle a vote immediately. */
export const getStrictMajority = () => Math.floor(Math.max(1, getActivePlayers().length) / 2) + 1;

export function getReadyStatus() {
  const activeIds = getActivePlayers().map((p) => p.id);
  return {
    activeCount: activeIds.length,
    readyCount: state.round.readyPlayerIds.filter((id) => activeIds.includes(id)).length,
    needed: Math.max(1, Math.ceil(activeIds.length * READY_RATIO)),
  };
}

/* ---------- Cards ---------- */

/** Player who currently holds the card (resolving stakes), or OWNER.BOUNTY. */
export const cardHolderId = (card) => (card.currentOwnerId === OWNER.STAKED ? card.stakedOwnerId : card.currentOwnerId);

export const getCards = (ids) => ids.map(getCard).filter(Boolean);
export const sumCardPoints = (ids) => sumPoints(getCards(ids));

export const getBountyCards = () => state.cards.filter((c) => c.currentOwnerId === OWNER.BOUNTY);

/** Cards a player holds, including ones staked on open bets. */
export const getAllOwnedCards = (playerId) => state.cards.filter((c) => cardHolderId(c) === playerId);

/** Cards a player unlocked that someone else (or the Bounty Pile) now holds. */
export const getGhostedCards = (playerId) =>
  state.cards.filter((c) => c.originallyUnlockedBy === playerId && cardHolderId(c) !== playerId);

/* ---------- Sets ---------- */

/** The set a card belongs to (looked up from the catalog, so set changes apply to existing cards). */
export function cardSetKey(card) {
  if (card.awardKey) return AWARDS.find((a) => a.key === card.awardKey)?.set ?? null;
  return card.templateKey ? CARD_CATALOG[card.templateKey]?.set ?? null : null;
}

/** Per set the player has cards in: { [setKey]: { set, held, total, multiplier } }. Staked cards count. */
export function getSetProgress(playerId) {
  const heldBySet = {};
  getAllOwnedCards(playerId).forEach((card) => {
    const setKey = cardSetKey(card);
    if (setKey) (heldBySet[setKey] ??= new Set()).add(cardIdentity(card));
  });
  return Object.fromEntries(Object.entries(heldBySet).map(([setKey, held]) => {
    const total = setMembers(setKey).length;
    return [setKey, { set: SETS[setKey], held: held.size, total, multiplier: SETS[setKey].noBonus ? 1 : setMultiplier(held.size, total) }];
  }));
}

/** How many times a card's points count for whoever holds it right now. */
export function cardMultiplier(card) {
  const setKey = cardSetKey(card);
  const holderId = cardHolderId(card);
  if (!setKey || !getPlayer(holderId)) return 1;
  return getSetProgress(holderId)[setKey]?.multiplier ?? 1;
}

/** Points including set multipliers. */
export function getPlayerPoints(playerId) {
  const progress = getSetProgress(playerId);
  return getAllOwnedCards(playerId)
    .reduce((sum, card) => sum + (card.points || 0) * (progress[cardSetKey(card)]?.multiplier ?? 1), 0);
}

/** Whether anyone has a card with this identity yet (memory cards stay secret until then). */
export const isCardDiscovered = (identity) => state.cards.some((c) => cardIdentity(c) === identity);

export function getCounterStage(betId) {
  const entry = ui.counterStaging[betId];
  return { positiveIds: entry?.positiveIds ?? [], curseId: entry?.curseId ?? null };
}

const hasStagedCounter = (betId) => {
  const stage = getCounterStage(betId);
  return stage.positiveIds.length > 0 || Boolean(stage.curseId);
};

export const isCardStaged = (cardId) =>
  ui.wagerStagingCardIds.includes(cardId) ||
  Object.keys(ui.counterStaging).some((betId) => {
    const stage = getCounterStage(betId);
    return stage.positiveIds.includes(cardId) || stage.curseId === cardId;
  });

/** Cards in hand that can still be dragged (staged cards are hidden from the current player's hand). */
export const getPlayableHand = (playerId) =>
  state.cards.filter((c) => c.currentOwnerId === playerId && (playerId !== session.playerId || !isCardStaged(c.id)));

/* ---------- Bets ---------- */

export const getBet = (id) => state.round.bets.find((b) => b.id === id) || state.pastBets.find((b) => b.id === id);
export const isCurrentRoundBet = (bet) => state.round.bets.some((b) => b.id === bet.id);
export const hasPlayerBet = (playerId) => state.round.bets.some((b) => b.bettorId === playerId);
export const hasPlayerCountered = (playerId) => state.round.bets.some((b) => b.counter?.challengerId === playerId);

export const isDuplicateRoundBet = (candidate) => {
  const signature = betSignature(candidate);
  return state.round.bets.some((b) => betSignature(b) === signature);
};

/** Whether the current player may drop cards onto this bet to counter it. */
export function canCounterBet(bet) {
  const me = session.playerId;
  return (
    state.round.phase === PHASE.OPEN &&
    isCurrentRoundBet(bet) &&
    !bet.counter &&
    !bet.settled &&
    bet.bettorId !== me &&
    !hasPlayerCountered(me) &&
    // Only one counter can be staged at a time.
    (hasStagedCounter(bet.id) || !Object.keys(ui.counterStaging).some((id) => id !== bet.id && hasStagedCounter(id)))
  );
}

export function countBetVotes(bet) {
  const votes = Object.values(bet.votes || {});
  return { yes: votes.filter((v) => v === 'YES').length, no: votes.filter((v) => v === 'NO').length };
}

/* ---------- Podium & resolution ---------- */

export const getResolution = (roundNum) => state.roundResolutions[roundNum];

export const getActivePodiumPositions = () => PODIUM_POSITIONS.slice(0, Math.min(3, getHumanPlayers().length));

export const isPodiumComplete = (res) =>
  !res?.podium?.slots || getActivePodiumPositions().every((pos) => res.podium.slots[pos.key]?.settled);

export function countPodiumVotes(slot) {
  const counts = {};
  Object.values(slot?.votes || {}).forEach((candidateId) => {
    if (candidateId) counts[candidateId] = (counts[candidateId] || 0) + 1;
  });
  return counts;
}

/** "1st place" bets, and exact places the podium covers (2nd, 3rd), settle from the podium vote. */
export const isPodiumDerivedBet = (bet) =>
  bet.type === 'WINNER' || (bet.type === 'PLACE' && bet.place <= getActivePodiumPositions().length);

export const getMyBet = () => state.round.bets.find((b) => b.bettorId === session.playerId);

/** Whole seconds until betting closes, or null if the betting clock hasn't started yet. */
export const betSecondsLeft = () =>
  (state.round.betEndsAt ? Math.max(0, Math.ceil((state.round.betEndsAt - now()) / 1000)) : null);

export const isBettingTimeUp = () => state.round.phase === PHASE.OPEN && Boolean(state.round.betEndsAt) && now() >= state.round.betEndsAt;

/** Whole seconds until voting ends (0 when not voting). */
export const voteSecondsLeft = () =>
  (state.round.voteEndsAt ? Math.max(0, Math.ceil((state.round.voteEndsAt - now()) / 1000)) : 0);

/** Seconds left in the open bounty draft (0 for drafts saved without a deadline), or null without a draft. */
export const draftSecondsLeft = () => {
  const draft = state.bountyDraft;
  if (!draft) return null;
  return draft.endsAt ? Math.max(0, Math.ceil((draft.endsAt - now()) / 1000)) : 0;
};

export const isDraftTimeUp = () => draftSecondsLeft() === 0;

export const isVotingTimeUp = () => state.round.phase === PHASE.VOTING && Boolean(state.round.voteEndsAt) && now() >= state.round.voteEndsAt;

/** Podium spots or bets in the current round that haven't been settled. */
export const hasOpenVotes = () =>
  state.round.bets.some((b) => !b.settled) || !isPodiumComplete(getResolution(state.round.number));

export const getClaimedPodiumPlayerIds = (res) =>
  Object.values(res?.podium?.slots || {})
    .filter((slot) => slot.settled && slot.winnerId && slot.winnerId !== 'VOID')
    .map((slot) => slot.winnerId);

/* ---------- Nominations ---------- */

export const getNomination = (id) => state.nominations.find((n) => n.id === id);

/** Number of co-signs that counts as unanimous: every other active player (minimum 2). */
export const getNominationQuorum = (nom) =>
  Math.max(2, getActivePlayers().filter((p) => p.id !== nom.targetId).length);

/** Curse value scales with votes: 2 co-signs = -1, majority = -2, unanimous = -3. */
export function cursePointsFor(cosignCount, quorum) {
  if (cosignCount >= quorum) return -3;
  if (cosignCount >= Math.floor(quorum / 2) + 1) return -2;
  return -1;
}

/** Each weekend award can be nominated (and minted) only once. */
export const isAwardTaken = (awardKey) =>
  state.cards.some((c) => c.awardKey === awardKey) || state.nominations.some((n) => n.awardKey === awardKey);
