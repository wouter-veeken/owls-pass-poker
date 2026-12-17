// Card inspector, player album, card collection, Bounty Pile viewer, mobile leaderboard and bounty draft.
// The album, collection, Bounty Pile and leaderboard share the #player-modal shell.

import { OWNER, PREVIEW_FILL_TARGET } from '../config.js';
import { formatClock } from '../core/clock.js';
import { html } from '../core/html.js';
import { getAvatar } from '../data/art.js';
import { CARD_CATALOG, getAward, SETS, setMembers } from '../data/catalog.js';
import { awardCard, cardFromTemplate, cardIdentity, historyOf, makeCard, sumPoints } from '../model.js';
import {
  cardHolderId, draftSecondsLeft, getAllOwnedCards, getBountyCards, getCard, getGhostedCards, getPlayer, getPlayerPoints, getRankedPlayers,
  getSetProgress, isCardDiscovered, playerName,
} from '../selectors.js';
import { session, state, ui } from '../state.js';
import { isShared } from '../sync.js';
import { cardHTML, inspectableCard } from './card-view.js';
import { byId, closeModal, openModal } from './dom.js';
import { flipCard } from './effects.js';
import { avatar, closeButton, emptyNote, ptPill } from './fragments.js';

/* ---------- Card inspector ---------- */

/** Shows a card (or an unsaved preview card) enlarged; clicking it flips it. */
export function inspectCard(card) {
  if (!card) return;
  const slot = byId('inspector-card-slot');
  slot.innerHTML = cardHTML(card, { size: 'lg' });
  slot.querySelector('.tcg-card-scene')?.classList.add('animate-mint-pop');
  openModal('card-inspector-modal');
}

export const openCardInspector = (cardId) => inspectCard(getCard(cardId));

export const flipInspectorCard = () => flipCard(document.querySelector('#inspector-card-slot .tcg-card-scene'));

/* ---------- Shared #player-modal shell ---------- */

function showPlayerModal(header, body) {
  byId('player-modal-header').innerHTML = header;
  byId('player-modal-body').innerHTML = body;
  openModal('player-modal');
}

const cardGrid = (cards, opts, gap = 'gap-5', align = 'justify-center sm:justify-start') => html`
  <div class="flex flex-wrap ${align} ${gap}">${cards.map((c) => inspectableCard(c, opts))}</div>`;

/* ---------- Player album ---------- */

function ghostLabel(card) {
  if (card.currentOwnerId === OWNER.BOUNTY) return 'In Bounty Pile';
  return `Held by ${playerName(cardHolderId(card), 'Unknown')}`;
}

/** "🌙 Night Shift 2/4 ×2" chips for every set the player has cards in. */
const setProgressChips = (playerId) => Object.values(getSetProgress(playerId)).map(({ set, held, total, multiplier }) => html`
  <span class="font-display text-[9px] px-1.5 py-0.5 rounded border border-ink ${multiplier > 1 ? 'bg-gold' : 'bg-paper text-ink-warm'}"
        title="${held} of ${total} ${set.name} cards">${set.icon} ${set.name} ${held}/${total}${multiplier > 1 ? ` ×${multiplier}` : ''}</span>`);

export function openPlayerAlbum(playerId) {
  const player = getPlayer(playerId);
  if (!player) return;
  const owned = getAllOwnedCards(playerId);
  const ghosted = getGhostedCards(playerId);
  const sets = setProgressChips(playerId);

  const header = html`
    <div class="flex items-center gap-3">
      <div class="w-9 h-9 rounded-xl border-2 border-ink shadow-hard-3 flex items-center justify-center" style="background:${getAvatar(player).badgeBg}">
        ${avatar(player)}
      </div>
      <div>
        <div class="flex items-center gap-2 flex-wrap">
          <h3 id="player-modal-title" class="font-display text-sm font-bold text-ink">${player.name}'s Collection</h3>
          <span class="font-display text-[10px] px-2 py-0.5 rounded-md bg-gold border-2 border-ink">${getPlayerPoints(playerId)} PT</span>
          <span class="font-display text-[9px] px-1.5 py-0.5 rounded border border-ink ${player.active ? 'bg-sage' : 'bg-rail text-ink-muted'}">${player.active ? 'ONLINE' : 'AWAY'}</span>
        </div>
        <p class="text-[11px] font-semibold text-ink-muted">${owned.length} held${ghosted.length > 0 ? ` • ${ghosted.length} lost in wagers` : ''} — click any card to inspect &amp; flip</p>
        ${sets.length > 0 && html`<div class="flex flex-wrap gap-1 mt-1">${sets}</div>`}
      </div>
    </div>
    ${closeButton('player-modal', 'Close collection')}`;

  let body;
  if (owned.length === 0 && ghosted.length === 0) {
    body = emptyNote('No cards in this collection yet.');
  } else {
    const ownedSection = owned.length > 0
      ? cardGrid(owned, { size: 'md' })
      : html`<div class="rounded-xl bg-paper/75 border-2 border-dashed border-[#9c7e5d] py-6 px-4 text-center text-xs font-semibold text-ink-muted">No cards currently held in hand.</div>`;
    const ghostSection = ghosted.length > 0 && html`
      <div class="mt-7 pt-5 border-t-[3px] border-dashed border-sand">
        <div class="flex items-center gap-2 mb-3.5">
          <span class="font-display text-[10.5px] px-2 py-0.5 rounded-md bg-rail border-2 border-ink text-ink-warm">LOST IN WAGERS (${ghosted.length})</span>
          <span class="text-[11px] font-semibold text-ink-muted">Achievements unlocked by ${player.name}, currently held elsewhere</span>
        </div>
        <div class="flex flex-wrap justify-center sm:justify-start gap-5">
          ${ghosted.map((c) => inspectableCard(c, { size: 'md', ghostLabel: ghostLabel(c) }))}
        </div>
      </div>`;
    body = html`${ownedSection}${ghostSection}`;
  }
  showPlayerModal(header, body);
}

/* ---------- Card collection: every set and its cards ---------- */

const isMemoryIdentity = (identity) => identity.startsWith('card:') && Boolean(CARD_CATALOG[identity.slice(5)]?.memory);

/** On the LAN table, memory cards stay hidden until someone has one. Solo play shows everything. */
const isSecret = (identity) => isShared() && isMemoryIdentity(identity) && !isCardDiscovered(identity);

/** The card as it is in play, or a preview built from the catalog if nobody has it. */
function collectionCard(identity) {
  const inPlay = state.cards.find((c) => cardIdentity(c) === identity);
  if (inPlay) return inPlay;
  const [kind, key] = identity.split(':');
  const fields = kind === 'award' ? awardCard(getAward(key)) : cardFromTemplate(key);
  return makeCard(`collection-${kind}-${key}`, fields, {
    owner: null,
    history: historyOf(kind === 'award' ? 'Not awarded yet' : 'Not found yet'),
  });
}

function whereIsIt(identity) {
  const card = state.cards.find((c) => cardIdentity(c) === identity);
  if (!card) return isMemoryIdentity(identity) ? 'Not found yet' : 'Not awarded yet';
  if (card.currentOwnerId === OWNER.BOUNTY) return 'In the Bounty Pile';
  return `Held by ${playerName(cardHolderId(card), 'someone')}`;
}

export function inspectCollectionCard(identity) {
  if (!isSecret(identity)) inspectCard(collectionCard(identity));
}

export function openCardCollection() {
  const mine = getSetProgress(session.playerId);
  const header = html`
    <div class="min-w-0">
      <h3 id="player-modal-title" class="font-display text-sm font-bold text-ink">CARD COLLECTION</h3>
      <p class="text-[11px] font-semibold text-ink-muted">Hold half of a set (rounded up) and its cards count ×2; the whole set counts ×4.</p>
    </div>
    ${closeButton('player-modal', 'Close card collection')}`;

  const body = Object.entries(SETS).map(([setKey, set]) => {
    const members = setMembers(setKey);
    const half = Math.ceil(members.length / 2);
    const progress = mine[setKey];
    return html`
      <section class="mb-7 last:mb-0">
        <div class="flex flex-wrap items-center gap-2 mb-3">
          <span class="font-display text-[11px] px-2 py-0.5 rounded-md bg-paper border-2 border-ink text-ink">${set.icon} ${set.name.toUpperCase()}</span>
          <span class="text-[11px] font-semibold text-ink-muted">${members.length} cards · ${half} for ×2 · all ${members.length} for ×4</span>
          ${progress && html`<span class="font-display text-[9px] px-1.5 py-0.5 rounded border border-ink ${progress.multiplier > 1 ? 'bg-gold' : 'bg-paper'}">You: ${progress.held}/${progress.total}${progress.multiplier > 1 ? ` ×${progress.multiplier}` : ''}</span>`}
        </div>
        <div class="flex flex-wrap justify-center sm:justify-start gap-5">
          ${members.map((identity) => html`
            <div class="flex flex-col items-center gap-1.5">
              ${isSecret(identity)
                ? html`<div class="card-placeholder" title="Not found yet">?</div>`
                : html`<div class="cursor-pointer transition hover:-translate-y-1" data-action="inspect-collection" data-identity="${identity}">${cardHTML(collectionCard(identity), { size: 'md' })}</div>`}
              <span class="text-[10px] font-semibold text-ink-muted">${whereIsIt(identity)}</span>
            </div>`)}
        </div>
      </section>`;
  });
  showPlayerModal(header, html`${body}`);
}

/* ---------- Bounty Pile viewer ---------- */

const BOUNTY_FILTERS = [
  { key: 'ALL', label: (n) => `ALL (${n})`, test: () => true },
  { key: '1', label: () => '1 PT', test: (c) => c.points === 1 },
  { key: '2', label: () => '2 PT', test: (c) => c.points === 2 },
  { key: '3+', label: () => '3+ PT', test: (c) => c.points >= 3 },
  { key: 'HOLO', label: () => '✦ HOLO', test: (c) => Boolean(c.isHolo) },
];
const BOUNTY_FILTER_MIN_CARDS = 7;
const COMPACT_GRID_OVER = 12;

export function openBountyViewer() {
  const cards = getBountyCards();
  const filter = BOUNTY_FILTERS.find((f) => f.key === ui.bountyFilter) ?? BOUNTY_FILTERS[0];
  const filtered = cards.filter(filter.test);
  const compact = filtered.length > COMPACT_GRID_OVER;

  const header = html`
    <div class="min-w-0">
      <div class="flex items-center gap-2 flex-wrap">
        <h3 id="player-modal-title" class="font-display text-sm font-bold text-rust-deep">SHARED BOUNTY PILE (${cards.length})</h3>
        <span class="font-display text-[10px] px-2 py-0.5 rounded-md bg-gold border-2 border-ink">${sumPoints(cards)} PT TOTAL</span>
      </div>
      <p class="text-[11px] font-semibold text-ink-muted">Forfeited house bets wait here. Win a House Bet to draft them!</p>
    </div>
    <div class="flex items-center gap-2">
      ${cards.length < PREVIEW_FILL_TARGET && html`
        <button type="button" data-action="fill-bounty" data-reopen="true" data-test-tool class="px-btn px-2.5 py-1.5 rounded-xl bg-gold-light hover:bg-gold font-display text-[9.5px] text-ink">+ PREVIEW 50</button>`}
      ${closeButton('player-modal', 'Close bounty pile')}
    </div>`;

  const filterBar = cards.length >= BOUNTY_FILTER_MIN_CARDS && html`
    <div class="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b-2 border-ink/15">
      <div class="flex flex-wrap items-center gap-1.5">
        ${BOUNTY_FILTERS.map((f) => html`
          <button type="button" data-action="bounty-filter" data-filter="${f.key}" aria-pressed="${f === filter ? 'true' : 'false'}"
                  class="px-btn px-2.5 py-1 rounded-lg font-display text-[9.5px] ${f === filter ? 'bg-sage text-ink' : 'bg-paper text-ink-warm'}">${f.label(cards.length)}</button>`)}
      </div>
      <span class="text-[11px] font-bold text-ink-muted">Showing ${filtered.length} of ${cards.length} cards</span>
    </div>`;

  let body;
  if (cards.length === 0) body = emptyNote('The Bounty Pile is empty — no forfeited house bets yet.');
  else if (filtered.length === 0) body = html`${filterBar}${emptyNote('No Bounty Pile cards match this filter.', 'py-10')}`;
  else body = html`${filterBar}${cardGrid(filtered, { size: compact ? 'sm' : 'md' }, compact ? 'gap-3' : 'gap-5', 'justify-center')}`;

  showPlayerModal(header, body);
}

/* ---------- Mobile leaderboard ---------- */

export function openLeaderboardModal() {
  const header = html`
    <h3 id="player-modal-title" class="font-display text-sm font-bold text-ink">LEADERBOARD</h3>
    ${closeButton('player-modal', 'Close leaderboard')}`;
  const body = html`
    <div class="space-y-2 max-w-md mx-auto">
      ${getRankedPlayers().map((p, idx) => html`
        <button type="button" data-action="open-album" data-player-id="${p.id}" class="w-full px-btn p-3 rounded-xl bg-paper flex items-center justify-between text-left">
          <div class="flex items-center gap-2.5">
            <span class="font-display text-xs text-rust-deep">#${idx + 1}</span>
            ${avatar(p)}
            <span class="font-bold text-sm text-ink">${p.name}</span>
          </div>
          ${ptPill(`${getPlayerPoints(p.id)} PT`, 'text-xs px-2 py-0.5')}
        </button>`)}
    </div>`;
  showPlayerModal(header, body);
}

/* ---------- Bounty draft (after winning a house bet) ---------- */

export function renderBountyDraftModal() {
  const draft = state.bountyDraft;
  // On a shared table only the winner's device drafts; single-device play shows it to whoever is signed in.
  if (!draft || (isShared() && draft.winnerId !== session.playerId)) {
    closeModal('bounty-draft-modal');
    return;
  }
  const cards = getBountyCards();
  byId('bounty-draft-subtitle').textContent =
    `${playerName(draft.winnerId, 'Winner')} won "${draft.betLabel}"! Click forfeited Bounty cards to claim them first.`;
  byId('bounty-draft-remaining').textContent = `${draft.remainingPts} PT LEFT`;
  document.querySelector('#bounty-draft-modal [data-countdown="draft"]').textContent = formatClock(draftSecondsLeft());

  byId('bounty-draft-cards').innerHTML = cards.length === 0
    ? html`<p class="text-sm font-bold text-ink-muted py-6">Bounty Pile is now empty!</p>`
    : html`${cards.map((c) => {
      const affordable = c.points <= draft.remainingPts;
      return html`
        <div class="flex flex-col items-center gap-2 ${affordable ? 'cursor-pointer hover:-translate-y-1 transition' : 'opacity-45 cursor-not-allowed'}"
             ${affordable ? html`data-action="draft-bounty" data-card-id="${c.id}"` : ''}>
          ${cardHTML(c, { size: 'md', interactive: affordable })}
          <span class="font-display text-[9.5px] px-2.5 py-1 rounded-lg border-2 border-ink ${affordable ? 'bg-sage shadow-hard-2' : 'bg-rail text-ink-muted'}">
            ${affordable ? `CLAIM (${c.points} PT)` : `NEEDS ${c.points} PT`}
          </span>
        </div>`;
    })}`;

  const fullyPaid = draft.remainingPts <= 0;
  byId('bounty-draft-footer-hint').textContent = fullyPaid
    ? 'Full payout claimed from the Bounty Pile!'
    : `Remaining ${draft.remainingPts} PT will be auto-minted by the Bank.`;
  byId('btn-finish-bounty-draft').textContent = fullyPaid ? 'FINISH DRAFT' : `MINT REMAINING (${draft.remainingPts} PT)`;
  openModal('bounty-draft-modal');
}
