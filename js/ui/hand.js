// The right-hand deck: the current player's playable cards, with stack/grid/list views,
// sorting, search and point filters.

import { DESKTOP_MEDIA_QUERY } from '../config.js';
import { html } from '../core/html.js';
import { AVATARS, DEFAULT_AVATAR_KEY } from '../data/art.js';
import { isCurseCard, plural } from '../model.js';
import { getCurrentPlayer, getPlayableHand, getPlayerPoints } from '../selectors.js';
import { ui } from '../state.js';
import { cardHTML, cardSpineHTML } from './card-view.js';
import { byId } from './dom.js';
import { avatar } from './fragments.js';

export const HAND_SORTS = ['default', 'pts-desc', 'pts-asc', 'title'];
const SORT_LABELS = { default: 'SORT', 'pts-desc': 'PT ↓', 'pts-asc': 'PT ↑', title: 'A–Z' };
const SORTERS = {
  'pts-desc': (a, b) => b.points - a.points,
  'pts-asc': (a, b) => a.points - b.points,
  title: (a, b) => a.title.localeCompare(b.title),
};

const FILTERS = [
  { key: 'ALL', label: 'ALL', test: () => true },
  { key: '1', label: '1PT', test: (c) => c.points === 1 },
  { key: '2', label: '2PT', test: (c) => c.points === 2 },
  { key: '3+', label: '3+', test: (c) => c.points >= 3 },
  { key: 'HOLO', label: '✦', test: (c) => c.isHolo || c.isLegendary },
  { key: 'CURSE', label: '☠', test: isCurseCard },
];

const FILTER_BAR_MIN_CARDS = 7;
const desktopQuery = window.matchMedia(DESKTOP_MEDIA_QUERY);

const emptyHand = (text) => html`
  <div class="my-auto px-3 py-4 rounded-xl bg-paper border-2 border-dashed border-ink-faint text-xs font-bold text-ink-muted text-center">${text}</div>`;

/** How far each stacked card tucks under the previous one, by hand size. */
function stackOverlapPx(count) {
  if (count > 16) return 148;
  if (count > 8) return 132;
  if (count > 5) return 88;
  if (count > 3) return 60;
  return 36;
}

function renderControls() {
  ['stack', 'grid', 'list'].forEach((mode) => {
    const btn = byId(`btn-hand-${mode}`);
    btn.classList.toggle('bg-sage', ui.handViewMode === mode);
    btn.classList.toggle('bg-paper', ui.handViewMode !== mode);
    btn.setAttribute('aria-pressed', String(ui.handViewMode === mode));
  });
  byId('btn-hand-sort').textContent = SORT_LABELS[ui.handSort] ?? 'SORT';
}

function renderFilterBar(handSize) {
  const search = byId('hand-search-input');
  if (search.value !== ui.handSearch && document.activeElement !== search) search.value = ui.handSearch;
  const show = handSize >= FILTER_BAR_MIN_CARDS || ui.handFilter !== 'ALL' || ui.handSearch.trim() !== '';
  byId('hand-filter-bar').classList.toggle('hidden', !show);
  if (!show) return;
  byId('hand-filter-pills').innerHTML = html`${FILTERS.map((f) => html`
    <button type="button" data-action="hand-filter" data-filter="${f.key}" aria-pressed="${ui.handFilter === f.key ? 'true' : 'false'}"
            class="px-1.5 py-0.5 rounded border border-ink font-display text-[8px] ${ui.handFilter === f.key ? 'bg-gold text-ink' : 'bg-paper text-ink-muted'}">${f.label}</button>`)}`;
}

function visibleCards(hand) {
  const query = ui.handSearch.trim().toLowerCase();
  const filter = FILTERS.find((f) => f.key === ui.handFilter) ?? FILTERS[0];
  const cards = hand.filter((c) =>
    filter.test(c) && (!query || c.title.toLowerCase().includes(query) || (c.category || '').toLowerCase().includes(query)));
  return SORTERS[ui.handSort] ? cards.sort(SORTERS[ui.handSort]) : cards;
}

function slotHTML(card, idx, count, layout) {
  if (layout === 'list') {
    return html`<div class="deck-card-slot shrink-0" data-hand-card-id="${card.id}" style="z-index:${10 + idx}">${cardSpineHTML(card)}</div>`;
  }
  if (layout === 'grid') {
    return html`<div class="deck-card-slot shrink-0" data-hand-card-id="${card.id}" style="z-index:${10 + idx}">${cardHTML(card, { size: 'sm' })}</div>`;
  }
  if (layout === 'stack') {
    // Slight alternating tilt so the stacked deck reads as a physical pile.
    const even = idx % 2 === 0;
    const crowded = count > 12;
    const tilt = crowded ? (even ? -0.8 : 0.8) : (even ? -1.8 : 1.6);
    const shift = crowded ? (even ? -2 : 2) : (even ? -4 : 4);
    const marginTop = idx === 0 ? 0 : -stackOverlapPx(count);
    return html`
      <div class="deck-card-slot shrink-0" data-hand-card-id="${card.id}"
           style="z-index:${10 + idx}; margin-top:${marginTop}px; transform: translateX(${shift}px) rotate(${tilt}deg)">${cardHTML(card)}</div>`;
  }
  // Mobile: a horizontal row of full cards.
  return html`<div class="deck-card-slot shrink-0" data-hand-card-id="${card.id}">${cardHTML(card)}</div>`;
}

export function renderHand() {
  const me = getCurrentPlayer();
  const container = byId('hand-deck-list');
  renderControls();
  container.classList.remove('hand-grid-mode', 'hand-list-mode');

  if (!me) {
    byId('hand-owner-avatar').innerHTML = AVATARS[DEFAULT_AVATAR_KEY].svg;
    byId('hand-owner-name').textContent = 'No Player';
    byId('hand-count-label').textContent = 'Sign in or register above';
    byId('hand-points-label').textContent = '0 PT';
    byId('btn-hand-album').disabled = true;
    byId('hand-filter-bar').classList.add('hidden');
    container.innerHTML = emptyHand('Register a player to deal a starter hand!');
    return;
  }

  const hand = getPlayableHand(me.id);
  byId('btn-hand-album').disabled = false;
  byId('hand-owner-avatar').innerHTML = avatar(me);
  byId('hand-owner-name').textContent = me.name;
  byId('hand-count-label').textContent = `${plural(hand.length, 'card')} in hand`;
  byId('hand-points-label').textContent = `${getPlayerPoints(me.id)} PT`;
  renderFilterBar(hand.length);

  const cards = visibleCards(hand);
  if (cards.length === 0) {
    container.innerHTML = emptyHand(hand.length === 0 ? 'No unstaked cards in hand right now!' : 'No cards match your filter.');
    return;
  }

  // View modes apply on desktop; mobile always shows a horizontal row.
  const layout = desktopQuery.matches ? ui.handViewMode : 'row';
  container.classList.toggle('hand-grid-mode', layout === 'grid');
  container.classList.toggle('hand-list-mode', layout === 'list');
  container.innerHTML = html`${cards.map((card, idx) => slotHTML(card, idx, cards.length, layout))}`;
}

/** Re-render when crossing the desktop breakpoint (the only width the hand layout depends on). */
export function watchHandBreakpoint() {
  desktopQuery.addEventListener('change', renderHand);
}
