// Memory card effects (the cards are in js/data/catalog.js). Each effect applies to the bet its card is
// staked on. One-time cards go to the Bounty Pile after their effect, ready for the next owner.

import { OWNER } from '../config.js';
import { html } from '../core/html.js';
import { getCard, playerName } from '../selectors.js';
import { logEvent, moveCards, state } from '../state.js';
import { toast } from '../ui/dom.js';

/** The card with this catalog key among these card ids, if any. */
const findByKey = (cardIds, key) => cardIds.map(getCard).find((card) => card?.templateKey === key);

/** One-time effects: the card goes to the Bounty Pile once it has been used. */
export function sendToBountyAfterUse(cardIds) {
  moveCards(cardIds, OWNER.BOUNTY, `Returned to the Bounty Pile after its effect (Round ${state.round.number})`);
}

/** Frozen Pond: once, a losing stake goes back to its owner. Returns true when it did. */
export function protectLosingStake(stakeIds, ownerId) {
  const pond = findByKey(stakeIds, 'frozen_pond');
  if (!pond) return false;
  moveCards(stakeIds.filter((id) => id !== pond.id), ownerId, `Saved by ${pond.title} (Round ${state.round.number})`);
  sendToBountyAfterUse([pond.id]);
  logEvent('brown', html`got saved by 🧊 <strong>${pond.title}</strong>: the ice held! The whole stake came back, and ${pond.title} melted into the Bounty Pile.`, { actorId: ownerId });
  toast(`🧊 ${pond.title} saved ${playerName(ownerId)}'s stake!`, 'success');
  return true;
}
