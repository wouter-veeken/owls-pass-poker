// Nominate modal: one-off Legendary awards (select, inspect, confirm) and custom Praise/Curse cards.

import { html } from '../core/html.js';
import { getCardArt } from '../data/art.js';
import { getLegendaryAward, LEGENDARY_AWARDS } from '../data/catalog.js';
import { historyOf, legendaryCard, makeCard, safeImageUrl } from '../model.js';
import { isLegendaryAwardTaken, playerName } from '../selectors.js';
import { state, ui } from '../state.js';
import { byId, openModal } from './dom.js';
import { inspectCard } from './modals.js';

const POLARITY = {
  PRAISE: {
    praiseBtn: 'bg-sage text-ink',
    curseBtn: 'bg-paper text-[#8a2f15]',
    desc: html`Peer-voted Praise card: <strong>2 co-signs</strong> = +1 PT; <strong>unanimous</strong> = +5 PT Silver Star Holo!`,
    titlePlaceholder: 'e.g., Midnight Bitterballen Hero',
    lorePlaceholder: 'Saved the party at 01:30 AM with crisp airfryer mastery.',
    submitLabel: 'POST TO FEED',
    submitClass: 'bg-clay hover:bg-[#d8945e] text-ink',
  },
  CURSE: {
    praiseBtn: 'bg-paper text-ink-warm',
    curseBtn: 'bg-rust text-paper',
    desc: html`Cursed Hot-Potato card: <strong>2 co-signs</strong> = -1 PT, <strong>majority</strong> = -2 PT, <strong>unanimous</strong> = -3 PT! Attach to 1v1 counter-bets to pass it.`,
    titlePlaceholder: 'e.g., Screen-Peeking Gremlin',
    lorePlaceholder: 'Caught glancing across the table during a 1v1 clutch.',
    submitLabel: 'POST CURSE VOTE',
    submitClass: 'bg-rust hover:bg-[#963f1d] text-paper',
  },
};

const selectedTargetId = () => byId('nom-player-select').value;

export function setNomPolarity(polarity) {
  ui.nomPolarity = polarity === 'CURSE' ? 'CURSE' : 'PRAISE';
  const p = POLARITY[ui.nomPolarity];
  byId('btn-nom-polarity-praise').className = `px-2.5 py-1 font-display text-[9px] ${p.praiseBtn}`;
  byId('btn-nom-polarity-curse').className = `px-2.5 py-1 font-display text-[9px] border-l-2 border-ink ${p.curseBtn}`;
  byId('btn-nom-polarity-praise').setAttribute('aria-pressed', String(ui.nomPolarity === 'PRAISE'));
  byId('btn-nom-polarity-curse').setAttribute('aria-pressed', String(ui.nomPolarity === 'CURSE'));
  byId('nom-polarity-desc').innerHTML = p.desc;
  byId('nom-title-input').placeholder = p.titlePlaceholder;
  byId('nom-lore-input').placeholder = p.lorePlaceholder;
  const submit = byId('btn-submit-custom-nom');
  submit.textContent = p.submitLabel;
  submit.className = `px-btn px-4 py-2 rounded-xl font-display text-[10px] font-bold ${p.submitClass}`;
}

function awardButtonStyle(taken, selected) {
  if (taken) return { button: 'bg-rail/70 border-ink-ghost opacity-55 cursor-not-allowed', badge: 'bg-[#d9c5a7] text-ink-warm' };
  if (selected) {
    return {
      button: 'bg-gradient-to-r from-[#ede9fe] via-[#fae8ff] to-[#fef08a] border-ink ring-2 ring-[#9333ea] shadow-hard-3 -translate-y-0.5',
      badge: 'bg-[#9333ea] text-paper',
    };
  }
  return {
    button: 'bg-gradient-to-r from-[#faf5ff] to-[#fef9c3] border-ink shadow-hard-2 hover:-translate-y-0.5',
    badge: 'bg-gold border border-ink text-ink',
  };
}

export function renderLegendaryGrid() {
  byId('legendary-awards-grid').innerHTML = html`${LEGENDARY_AWARDS.map((award) => {
    const taken = isLegendaryAwardTaken(award.key);
    const selected = !taken && ui.selectedLegendaryKey === award.key;
    const style = awardButtonStyle(taken, selected);
    return html`
      <button type="button" data-action="select-legendary" data-award="${award.key}" ${taken ? 'disabled' : ''} aria-pressed="${selected ? 'true' : 'false'}"
              class="text-left rounded-xl p-2.5 border-2 transition flex items-center gap-2.5 ${style.button}">
        <div class="w-10 h-10 rounded-lg border-2 border-ink overflow-hidden shrink-0 bg-[#2e1842]">${getCardArt(award.artKey, 'leg_mvp')}</div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-1">
            <span class="font-display text-[10px] text-ink truncate">${award.title}</span>
            <span class="font-display text-[8px] px-1.5 rounded shrink-0 ${style.badge}">${taken ? 'AWARDED' : selected ? '✓ SELECTED' : award.badge}</span>
          </div>
          <p class="text-[10px] font-semibold text-ink-warm line-clamp-1 mt-0.5">${award.lore}</p>
        </div>
      </button>`;
  })}`;
  updateLegendaryConfirm();
}

export function updateLegendaryConfirm() {
  const btn = byId('btn-confirm-legendary');
  const hint = byId('legendary-selection-hint');
  const award = getLegendaryAward(ui.selectedLegendaryKey);
  if (!award || isLegendaryAwardTaken(award.key)) {
    btn.disabled = true;
    btn.textContent = 'CONFIRM NOMINATION';
    hint.textContent = 'Select a Legendary card above to inspect & highlight it.';
    return;
  }
  btn.disabled = false;
  btn.textContent = `CONFIRM: ${award.title.toUpperCase()}`;
  hint.innerHTML = html`Selected <strong>${award.title}</strong> for <strong>${playerName(selectedTargetId(), 'friend')}</strong>`;
}

/** Highlights a Legendary award and opens a flippable preview of the card it would mint. */
export function selectLegendary(awardKey) {
  const award = getLegendaryAward(awardKey);
  if (!award || isLegendaryAwardTaken(awardKey)) return;
  ui.selectedLegendaryKey = awardKey;
  renderLegendaryGrid();

  const targetId = selectedTargetId() || state.currentPlayerId;
  inspectCard(makeCard(`preview-leg-${award.key}`, legendaryCard(award), {
    owner: targetId,
    history: historyOf(`One-off weekend award (${award.badge}) — close preview & click Confirm Nomination`),
  }));
}

export function updateNomImagePreview() {
  const url = byId('nom-image-input').value.trim();
  const wrap = byId('nom-image-preview-wrap');
  const img = byId('nom-image-preview');
  const status = byId('nom-image-preview-status');

  wrap.classList.toggle('hidden', !url);
  if (!url) {
    img.removeAttribute('src');
    return;
  }
  if (!safeImageUrl(url)) {
    img.classList.add('hidden');
    status.textContent = 'Enter a valid http:// or https:// image URL.';
    return;
  }
  img.classList.remove('hidden');
  status.textContent = 'Loading image preview...';
  img.onload = () => { status.textContent = 'Custom card artwork ready!'; };
  img.onerror = () => {
    img.classList.add('hidden');
    status.textContent = 'Could not load image — card will fall back to pixel art.';
  };
  img.src = url;
}

export function readNominationForm() {
  return {
    targetId: selectedTargetId(),
    title: byId('nom-title-input').value.trim(),
    lore: byId('nom-lore-input').value.trim(),
    imageUrl: byId('nom-image-input').value.trim(),
    isCurse: ui.nomPolarity === 'CURSE',
  };
}

export function openNominateModal() {
  byId('nom-player-select').innerHTML = html`${state.players
    .filter((p) => p.id !== state.currentPlayerId)
    .map((p) => html`<option value="${p.id}">${p.name}</option>`)}`;
  ui.selectedLegendaryKey = null;
  setNomPolarity('PRAISE');
  renderLegendaryGrid();
  ['nom-title-input', 'nom-lore-input', 'nom-image-input'].forEach((id) => { byId(id).value = ''; });
  updateNomImagePreview();
  openModal('nominate-modal');
}
