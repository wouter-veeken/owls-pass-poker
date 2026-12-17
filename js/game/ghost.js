// The Ghost of Xaverius. He joins the table in round 4 and, every third round from then on, bets with a card
// from his secret deck of memory cards. His bets follow the normal rules: anyone can counter him, he can win
// or lose cards, and he's on the leaderboard. He doesn't vote, ready up or play the matches themselves.

import { GHOST_EVERY_ROUNDS, GHOST_FIRST_ROUND, GHOST_ID, GHOST_NAME, GHOST_VERBS, MIN_EXACT_PLACE } from '../config.js';
import { html } from '../core/html.js';
import { CARD_CATALOG } from '../data/catalog.js';
import { cardFromTemplate, createBet, createPlayer, isCurseCard } from '../model.js';
import { getBountyCards, getHumanPlayers, getPlayableHand, getPlayer, isInactive, playerName } from '../selectors.js';
import { addCard, logEvent, moveCards, nextId, pushFeedEvent, stakeCards, state } from '../state.js';

const pick = (items) => items[Math.floor(Math.random() * items.length)];

export const isGhostRound = (roundNum) => roundNum >= GHOST_FIRST_ROUND && (roundNum - GHOST_FIRST_ROUND) % GHOST_EVERY_ROUNDS === 0;

/** Called when a round starts (see startNewRound): the ghost joins from round 4 and bets in his rounds. */
export function ghostRoundStart() {
  if (state.round.number < GHOST_FIRST_ROUND) return;
  joinTable();
  if (isGhostRound(state.round.number)) placeGhostBet();
}

function joinTable() {
  if (getPlayer(GHOST_ID)) return;
  state.players.push({ ...createPlayer(GHOST_ID, GHOST_NAME, 'ghost'), lastActionRound: state.round.number });
  logEvent('gold', html`<strong>The ${GHOST_NAME}</strong> joins the table. Every third round, a memory surfaces.`, { icon: '👻' });
}

/** A random bet, with variety first: a finish bet on one player, or (half the time) a head-to-head with one of his verbs. */
function chooseBet() {
  const players = getHumanPlayers().filter((p) => !isInactive(p)).map((p) => p.id);
  if (players.length === 0) return null;
  const highestPlace = getHumanPlayers().length - 1; // exact places run from 2nd up to second-to-last
  const finishBets = ['WINNER', 'LAST', ...(highestPlace >= MIN_EXACT_PLACE ? ['PLACE'] : [])];
  const type = players.length >= 2 && Math.random() < 0.5 ? 'H2H' : pick(finishBets);

  if (type === 'H2H') {
    const targetA = pick(players);
    const lastVerb = [...state.pastBets, ...state.round.bets].reverse().find((b) => b.bettorId === GHOST_ID && b.verb)?.verb;
    return { type, targetA, targetB: pick(players.filter((id) => id !== targetA)), verb: pick(GHOST_VERBS.filter((v) => v !== lastVerb)) };
  }
  if (type === 'PLACE') {
    return { type, targetA: pick(players), place: MIN_EXACT_PLACE + Math.floor(Math.random() * (highestPlace - MIN_EXACT_PLACE + 1)) };
  }
  return { type, targetA: pick(players) };
}

/**
 * One card: an unrevealed memory card from his secret deck, else a card he holds, else one from the Bounty Pile.
 * Returns { card, reveal } or null when there's nothing to stake.
 */
function chooseStake() {
  const round = state.round.number;
  const inPlay = new Set(state.cards.map((c) => c.templateKey).filter(Boolean));
  const unrevealed = Object.keys(CARD_CATALOG).filter((key) => CARD_CATALOG[key].memory && !inPlay.has(key));
  if (unrevealed.length > 0) {
    const card = addCard(cardFromTemplate(pick(unrevealed)), { owner: GHOST_ID, history: `Surfaced from the ghost’s secret deck (Round ${round})` });
    return { card, reveal: true };
  }
  const held = getPlayableHand(GHOST_ID).filter((c) => !isCurseCard(c));
  if (held.length > 0) return { card: pick(held), reveal: false };
  const pile = getBountyCards().filter((c) => !isCurseCard(c));
  if (pile.length === 0) return null;
  const card = pick(pile);
  moveCards([card.id], GHOST_ID, `Taken from the Bounty Pile by the ${GHOST_NAME} (Round ${round})`);
  return { card, reveal: false };
}

/** His bet is placed when the round starts. It doesn't start the betting clock; the players' first move does. */
function placeGhostBet() {
  const form = chooseBet();
  const stake = form && chooseStake();
  if (!stake) return;
  const { card, reveal } = stake;
  const bet = createBet({ id: nextId('bet'), bettorId: GHOST_ID, ...form, stakedCardIds: [card.id], points: card.points }, (id) => playerName(id, id));
  bet.ghostReveal = reveal;
  stakeCards([card.id], GHOST_ID);
  state.round.bets.push(bet);
  pushFeedEvent({ kind: 'BET', betId: bet.id });
}
