// Memory card effects (the cards are in js/data/catalog.js). Each effect applies to the bet its card is
// staked on. One-time cards go to the Bounty Pile after their effect, ready for the next owner.

import { OWNER } from '../config.js';
import { html } from '../core/html.js';
import { isCurseCard, runnersHighCard } from '../model.js';
import { getBountyCards, getCard, getPlayableHand, playerName } from '../selectors.js';
import { addCard, logEvent, moveCards, state } from '../state.js';
import { toast } from '../ui/dom.js';

/** The card with this catalog key among these card ids, if any. */
const findByKey = (cardIds, key) => cardIds.map(getCard).find((card) => card?.templateKey === key);

/**
 * One-time effects: the card goes to the Bounty Pile once it has been used. If its holder still has a
 * bounty draft open or waiting, it goes there when their last draft ends, so they can't draft it straight back.
 */
export function sendToBountyAfterUse(cardIds, holderId) {
  if (cardIds.length === 0) return;
  const holderDrafts = [state.bountyDraft, ...(state.bountyDraftQueue ?? [])].filter((d) => d && d.winnerId === holderId);
  const lastDraft = holderDrafts[holderDrafts.length - 1];
  if (lastDraft) {
    lastDraft.returnToBounty = [...(lastDraft.returnToBounty ?? []), ...cardIds];
    return;
  }
  moveCards(cardIds, OWNER.BOUNTY, `Returned to the Bounty Pile after its effect (Round ${state.round.number})`);
}

/** Frozen Pond: once, a losing stake goes back to its owner. Returns true when it did. */
export function protectLosingStake(stakeIds, ownerId) {
  const pond = findByKey(stakeIds, 'frozen_pond');
  if (!pond) return false;
  const kept = moveCards(stakeIds.filter((id) => id !== pond.id), ownerId, `Saved by ${pond.title} (Round ${state.round.number})`);
  sendToBountyAfterUse([pond.id], ownerId);
  if (kept.length > 0) {
    const titles = kept.map((c) => c.title).join(', ');
    logEvent('brown', html`got saved by 🧊 <strong>${pond.title}</strong>: the ice held! Kept <strong>${titles}</strong>, and ${pond.title} melted into the Bounty Pile.`, { actorId: ownerId });
    toast(`🧊 ${pond.title} saved ${playerName(ownerId)}'s other cards!`, 'success');
  } else {
    logEvent('brown', html`staked 🧊 <strong>${pond.title}</strong> on its own, so there was nothing to keep. It melted into the Bounty Pile.`, { actorId: ownerId });
  }
  return true;
}

const pickRandom = (items) => items[Math.floor(Math.random() * items.length)];

/**
 * Effects of a won bet. Facing Worlds takes the most valuable card from the Bounty Pile, Saturday Run pays
 * 1 PT extra, and in a 1v1 (loserId given) Those Damn Dogs take a random card from the loser's hand.
 * Returns the ids of cards to pass to sendToBountyAfterUse once the caller has set up any bounty draft for
 * this win (a used Facing Worlds), so the winner can't draft it straight back.
 */
export function applyWinEffects({ winnerId, stakeIds, loserId = null }) {
  const round = state.round.number;
  const winner = playerName(winnerId);
  const afterDraft = [];

  const flag = findByKey(stakeIds, 'facing_worlds');
  const prize = flag && getBountyCards().filter((c) => !isCurseCard(c)).sort((a, b) => b.points - a.points)[0];
  if (prize) {
    moveCards([prize.id], winnerId, `Captured from the Bounty Pile with ${flag.title} (Round ${round})`);
    afterDraft.push(flag.id);
    logEvent('green', html`captured the flag 🚩 and took <strong>${prize.title} (${prize.points} PT)</strong> from the Bounty Pile. ${flag.title} returns to base.`, { actorId: winnerId });
    toast(`🚩 ${winner} captured ${prize.title} from the Bounty Pile!`, 'success');
  }

  const run = findByKey(stakeIds, 'saturday_run');
  if (run) {
    addCard(runnersHighCard(round), { owner: winnerId, history: `Paid by ${run.title} (Round ${round})` });
    logEvent('green', html`felt the runner’s high 🏃: +1 PT from <strong>${run.title}</strong>.`, { actorId: winnerId });
    toast(`🏃 ${run.title}: +1 PT for ${winner}!`, 'success');
  }

  const dogs = loserId && findByKey(stakeIds, 'those_damn_dogs');
  const loot = dogs && pickRandom(getPlayableHand(loserId).filter((c) => !isCurseCard(c)));
  if (loot) {
    const loser = playerName(loserId);
    moveCards([loot.id], winnerId, `Taken by ${dogs.title} from ${loser} (Round ${round})`);
    sendToBountyAfterUse([dogs.id], winnerId);
    logEvent('green', html`let 🐕 <strong>${dogs.title}</strong> loose: they ran off with <strong>${loot.title}</strong> from ${loser}’s hand, then into the Bounty Pile. "Dat doet-ie normaal nooit!"`, { actorId: winnerId });
    toast(`🐕 ${dogs.title} ran off with ${loser}'s ${loot.title}!`, 'success');
  }

  return afterDraft;
}

/**
 * De Keet: use it or lose it. At the end of a round it gains 1 PT if it was staked (even on a lost bet)
 * and loses 1 PT (never below 1) if its owner kept it out of the stake. In the Bounty Pile it stays as is.
 */
export function ageDeKeet(round) {
  const stakedIds = new Set(round.bets.flatMap((bet) => [...bet.stakedCardIds, ...(bet.counter?.stakedCardIds ?? [])]));
  const isPlayer = (id) => state.players.some((p) => p.id === id);
  state.cards.filter((card) => card.templateKey === 'the_keet_years').forEach((keet) => {
    if (stakedIds.has(keet.id)) {
      keet.points += 1;
      keet.history.push({ text: `Staked in Round ${round.number}: now ${keet.points} PT` });
      logEvent('gold', html`<strong>${keet.title}</strong> was staked: now worth ${keet.points} PT.`, { icon: '🏚️' });
    } else if (isPlayer(keet.currentOwnerId) && keet.points > 1) {
      keet.points -= 1;
      keet.history.push({ text: `Kept out of the stake in Round ${round.number}: down to ${keet.points} PT` });
      logEvent('brown', html`<strong>${keet.title}</strong> stayed home: down to ${keet.points} PT. Use it or lose it!`, { icon: '🏚️' });
    }
  });
}
