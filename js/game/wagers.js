// Placing bets: staging cards on the betting mat, posting a bet, and 1v1 counter-bets
// (matching positive stake plus at most one curse rider).

import { PHASE } from '../config.js';
import { html } from '../core/html.js';
import { createBet, isCurseCard, sumPoints } from '../model.js';
import {
  canCounterBet, getBet, getCard, getCounterStage, getPlayer, hasPlayerBet, hasPlayerCountered, isDuplicateRoundBet,
  playerName, sumCardPoints,
} from '../selectors.js';
import { clearStaging, logEvent, nextId, pushFeedEvent, session, stakeCards, state, ui } from '../state.js';
import { scrollFeedToBottom, toast } from '../ui/dom.js';
import { commit, renderAll } from '../ui/render.js';
import { startBettingClock } from './round.js';

/* ---------- Staging ---------- */

/** After another device's move: drop staged cards that are no longer this player's to stake. */
export function pruneStaging() {
  const me = session.playerId;
  if (state.round.phase !== PHASE.OPEN || !me) {
    clearStaging();
    return;
  }
  const inHand = (cardId) => getCard(cardId)?.currentOwnerId === me;
  ui.wagerStagingCardIds = hasPlayerBet(me) ? [] : ui.wagerStagingCardIds.filter(inHand);
  Object.keys(ui.counterStaging).forEach((betId) => {
    const bet = getBet(betId);
    const stage = getCounterStage(betId);
    if (!bet || !canCounterBet(bet)) delete ui.counterStaging[betId];
    else ui.counterStaging[betId] = { positiveIds: stage.positiveIds.filter(inHand), curseId: inHand(stage.curseId) ? stage.curseId : null };
  });
}

/* ---------- Betting mat ---------- */

export function stageCardForNewBet(cardId) {
  if (state.round.phase !== PHASE.OPEN) return toast('Round is locked — wait for next round!', 'warn');
  if (hasPlayerBet(session.playerId)) return toast('You already placed your 1 bet for this round!', 'warn');
  const card = getCard(cardId);
  if (!card) return;
  if (isCurseCard(card)) return toast('Cursed cards can only be attached to 1v1 counter-bets!', 'warn');
  if (!ui.wagerStagingCardIds.includes(cardId)) {
    ui.wagerStagingCardIds.push(cardId);
    renderAll();
  }
}

export function unstageWagerCard(cardId) {
  ui.wagerStagingCardIds = ui.wagerStagingCardIds.filter((id) => id !== cardId);
  renderAll();
}

export function clearWagerStaging() {
  ui.wagerStagingCardIds = [];
  renderAll();
}

/** Cards this player holds right now (not staked), optionally only positive ones. */
const ownCards = (ids, { positiveOnly = false } = {}) =>
  ids.map(getCard).filter((card) => card && card.currentOwnerId === session.playerId && (!positiveOnly || !isCurseCard(card)));

/**
 * Places this player's one bet of the round.
 * form: { type: 'WINNER' | 'LAST' | 'PLACE' | 'H2H', targetA, targetB, verb, place }; cardIds: the stake.
 * Returns true when the bet was placed. Bets are final.
 */
export function postBet(form, cardIds) {
  const me = session.playerId;
  if (state.round.phase !== PHASE.OPEN) return toast('Round is already locked!', 'warn');
  if (hasPlayerBet(me)) return toast('You already placed your 1 bet for this round!', 'warn');
  const stake = ownCards(cardIds, { positiveOnly: true });
  if (stake.length === 0) return toast('Pick at least one card to stake.', 'warn');
  if (form.type === 'H2H' && form.targetA === form.targetB) return toast('Pick two different players for Head-to-Head!', 'warn');
  if (form.type === 'H2H' && !(form.verb || '').trim()) return toast('Type a verb for your head-to-head.', 'warn');
  if (isDuplicateRoundBet(form)) {
    toast("Someone's already betting this!", 'warn');
    renderAll();
    return false;
  }

  const stakedCardIds = stake.map((c) => c.id);
  const bet = createBet(
    { id: nextId('bet'), bettorId: me, ...form, stakedCardIds, points: sumCardPoints(stakedCardIds) },
    (id) => playerName(id, id),
  );
  stakeCards(stakedCardIds, me);
  state.round.bets.push(bet);
  ui.wagerStagingCardIds = [];
  startBettingClock();

  pushFeedEvent({ kind: 'BET', betId: bet.id });
  toast(`Posted ${bet.points} PT bet: ${bet.label}`, 'success');
  commit();
  scrollFeedToBottom();
  return true;
}

/* ---------- Counter-bets ---------- */

export function stageCardForCounterBet(betId, cardId) {
  const bet = getBet(betId);
  const me = session.playerId;
  if (!bet || bet.counter || bet.settled || state.round.phase !== PHASE.OPEN) return;
  if (bet.bettorId === me) return toast('You cannot counter your own bet!', 'warn');
  if (hasPlayerCountered(me)) return toast('You already placed your 1 counter-bet for this round!', 'warn');
  const card = getCard(cardId);
  if (!card) return;

  const stage = getCounterStage(betId);
  if (isCurseCard(card)) {
    if (stage.curseId && stage.curseId !== cardId) return toast('Max 1 curse rider per counter-bet!', 'warn');
    stage.curseId = cardId;
  } else if (!stage.positiveIds.includes(cardId)) {
    stage.positiveIds.push(cardId);
  }
  ui.counterStaging[betId] = stage;

  const staged = sumCardPoints(stage.positiveIds);
  const missing = bet.points - staged;
  if (isCurseCard(card)) {
    toast(missing > 0
      ? `Attached curse rider! Now drag ${missing} PT of positive cards.`
      : 'Attached curse rider! Click the lock checkmark to lock 1v1.', 'warn');
  } else if (missing > 0) {
    toast(`Staged ${staged}/${bet.points} PT — drag ${missing} more PT!`, 'info');
  } else {
    toast(stage.curseId
      ? `Matched ${staged}/${bet.points} PT with curse rider — click the lock checkmark to lock 1v1!`
      : `Matched ${staged}/${bet.points} PT — attach a curse rider or click the lock checkmark!`, 'info');
  }
  renderAll();
}

export function unstageCounterCard(betId, cardId) {
  const stage = getCounterStage(betId);
  stage.positiveIds = stage.positiveIds.filter((id) => id !== cardId);
  if (stage.curseId === cardId) stage.curseId = null;
  if (stage.positiveIds.length === 0 && !stage.curseId) delete ui.counterStaging[betId];
  else ui.counterStaging[betId] = stage;
  renderAll();
}

/**
 * Turns someone's bet into a 1v1: positiveIds must match the bet's points; curseId is an optional curse rider.
 * Returns true when the counter-bet was placed.
 */
export function counterBet(betId, positiveIds, curseId = null) {
  const bet = getBet(betId);
  const me = session.playerId;
  if (!bet || bet.counter || bet.settled || state.round.phase !== PHASE.OPEN) return toast('That bet can’t be countered anymore.', 'warn');
  if (bet.bettorId === me) return toast('You cannot counter your own bet!', 'warn');
  if (hasPlayerCountered(me)) return toast('You already placed your 1 counter-bet for this round!', 'warn');
  const stake = ownCards(positiveIds, { positiveOnly: true });
  const staged = sumPoints(stake);
  if (staged < bet.points) return toast(`Stake at least ${bet.points} PT in positive cards to counter!`, 'warn');
  const curse = curseId ? ownCards([curseId]).find(isCurseCard) : null;

  const stakeIds = stake.map((c) => c.id);
  stakeCards([...stakeIds, ...(curse ? [curse.id] : [])], me);
  bet.counter = { challengerId: me, stakedCardIds: stakeIds, curseCardId: curse?.id ?? null, points: staged };
  ui.counterStaging = {};

  const bettor = getPlayer(bet.bettorId);
  logEvent('orange', html`countered <strong>${bettor.name}</strong> for <strong>${staged} PT${curse ? ' + ☠ curse rider' : ''}</strong>!`, {
    actorId: me,
    potPts: bet.points + staged,
  });
  toast(`1v1 Locked! ${playerName(me)} vs ${bettor.name}`, 'warn');
  commit();
  scrollFeedToBottom();
  return true;
}

/** The betting mat on the computer: counter with the cards staged on that bet. */
export function confirmCounterBet(betId) {
  const stage = getCounterStage(betId);
  return counterBet(betId, stage.positiveIds, stage.curseId);
}
