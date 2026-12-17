// Card markup: full TCG card (5 sizes), compact spine row, and clickable card wrapper.

import { html, raw } from '../core/html.js';
import { getCardArt } from '../data/art.js';
import { SETS, setMembers } from '../data/catalog.js';
import { isCurseCard, safeImageUrl } from '../model.js';
import { cardMultiplier, cardSetKey, playerName } from '../selectors.js';

const SIZES = {
  xxs: { scene: 'size-xxs', pad: 'p-1', title: 'text-[7px] line-clamp-1', art: 'h-[34px]', gem: 'w-3.5 h-3.5 text-[7.5px]', border: 'border', footer: 'text-[6.5px]', tiny: true },
  xs:  { scene: 'size-xs', pad: 'p-1', title: 'text-[8.5px] line-clamp-2', art: 'h-[42px]', gem: 'w-4 h-4 text-[9px]', border: 'border-2', footer: 'text-[7.5px]', tiny: true },
  sm:  { scene: 'size-sm', pad: 'p-1.5', title: 'text-[9.5px] line-clamp-2', art: 'h-[54px]', gem: 'w-5 h-5 text-[10px]', border: 'border-2', lore: 'text-[8px] leading-tight' },
  md:  { scene: '', pad: 'p-2', title: 'text-[11px] line-clamp-2', art: 'h-[74px]', gem: 'w-6 h-6 text-[11px]', border: 'border-2', lore: 'text-[9.5px] leading-snug' },
  lg:  { scene: 'size-lg', pad: 'p-3.5', title: 'text-base line-clamp-2', art: 'h-[146px]', gem: 'w-9 h-9 text-sm', border: 'border-2', lore: 'text-xs leading-relaxed', detailed: true },
};

// Visual treatment per card type. Foil (legendary/holo) or the memory finish wins over the points-based stock.
const VARIANTS = {
  cursed: {
    gem: 'bg-rust text-paper',
    icon: '☠', tag: '☠ CURSE', badge: '☠ CURSE',
    badgeClass: 'bg-ember/95 border-clay-pale text-paper',
    spine: 'bg-[#331c17] border-ember text-paper',
  },
  legendary: {
    gem: 'bg-gradient-to-br from-[#fde047] via-[#c084fc] to-[#eab308] text-ink',
    icon: '👑', tag: '👑 1-OFF', badge: '👑 LEGENDARY',
    badgeClass: 'bg-[#4c1d95]/95 border-[#fde047] text-[#fef08a]',
    spine: 'bg-gradient-to-r from-[#f3e4ff] via-vellum to-[#e9d5ff] border-ink text-ink',
  },
  holo: {
    gem: 'bg-gradient-to-br from-[#ffffff] via-silver to-[#aeb9ca] text-ink',
    icon: '✦', tag: '✦ HOLO', badge: '✦ SILVER HOLO',
    badgeClass: 'bg-ink/90 border-silver text-silver-light',
    spine: 'bg-gradient-to-r from-silver-light via-silver to-[#f1f5f9] border-ink text-ink',
  },
  memory: {
    gem: 'tcg-memory-gem text-ink',
    icon: '✧', tag: '📼 RAM', badge: '📼 RAM', // the set's name, in the memory badge's style
    badgeClass: 'bg-[#08142e]/90 border-[#8fffc8] text-[#b8ffd9]',
    spine: 'bg-gradient-to-r from-[#0f2a3e] to-[#1c1440] border-ink text-[#eafff4]',
  },
  mint:  { scene: 'rarity-mint', gem: 'bg-sage-dark text-ink', spine: 'bg-[#eaf3df] border-ink text-ink' },
  gold:  { scene: 'rarity-3', gem: 'bg-gold text-ink', spine: 'bg-[#fbf0ca] border-ink text-ink' },
  clay:  { scene: 'rarity-2', gem: 'bg-clay text-ink', spine: 'bg-[#fae8d5] border-ink text-ink' },
  plain: { scene: 'rarity-1', gem: 'bg-[#d9c5a7] text-ink', spine: 'bg-[#f8f0df] border-ink text-ink' },
};

// Flavor text gets a smaller font as it gets longer, so it fits the front instead of being cut off. Small cards
// leave out flavor text that doesn't fit; the big card and the back always show all of it. (Up to: characters.)
const LORE_FIT = {
  sm: [[26, 'text-[8px] leading-tight'], [48, 'text-[7px] leading-tight']],
  md: [[46, 'text-[9.5px] leading-snug'], [72, 'text-[8.5px] leading-snug'], [Infinity, 'text-[7.5px] leading-snug line-clamp-4']],
};
// With the effect pointer at the bottom of the box there's less room (small effect cards show only the pointer).
const LORE_FIT_WITH_EFFECT = {
  sm: [],
  md: [[26, 'text-[9.5px] leading-snug'], [46, 'text-[8.5px] leading-snug'], [Infinity, 'text-[7.5px] leading-snug line-clamp-3']],
};
const EFFECT_HINT = { sm: 'text-[7px] leading-tight', md: 'text-[7.5px] leading-tight', lg: 'text-xs' };

function loreClass(text, size, s, hasEffect) {
  const steps = (hasEffect ? LORE_FIT_WITH_EFFECT : LORE_FIT)[size];
  if (!steps) return s.lore; // the big card has room for everything
  return steps.find(([max]) => text.length <= max)?.[1] ?? null;
}

// Memory cards: twinkling sparkles on the front and specks of light drifting up around the card (css/cards.css).
const MEMORY_SPARKLES = `<div class="tcg-memory-sparkles">${'<span></span>'.repeat(5)}</div>`;
const MEMORY_MOTES = `<div class="tcg-memory-motes" aria-hidden="true">${'<span></span>'.repeat(6)}</div>`;

function cardLook(card) {
  const cursed = isCurseCard(card);
  const stock = cursed ? 'cursed' : card.category === 'Bank Mint' ? 'mint' : card.points >= 3 ? 'gold' : card.points === 2 ? 'clay' : 'plain';
  const foil = cursed ? null : card.isLegendary ? 'legendary' : card.isHolo ? 'holo' : null;
  const finish = foil ?? (!cursed && card.memory ? 'memory' : null);
  return {
    cursed,
    foil,
    memory: finish === 'memory',
    variant: VARIANTS[finish ?? stock],
    sceneClasses: [cursed ? 'is-cursed' : VARIANTS[stock].scene, finish && `is-${finish}`].filter(Boolean).join(' '),
  };
}

/** Pixel art, or the card's remote image with the pixel art as fallback if it fails to load. */
function cardArtwork(card, cursed) {
  const art = getCardArt(card.artKey, cursed ? 'curse_skull' : 'bank_mint');
  const url = safeImageUrl(card.imageUrl);
  if (!url) return art;
  return html`<img src="${url}" alt="${card.title}" class="w-full h-full object-cover" loading="lazy" data-fallback /><div class="hidden w-full h-full" data-fallback-art>${art}</div>`;
}

export function cardHTML(card, { size = 'md', ghostLabel = '', interactive = true, flipped = false } = {}) {
  const s = SIZES[size] ?? SIZES.md;
  const { cursed, foil, memory, variant, sceneClasses } = cardLook(card);
  const origin = playerName(card.originallyUnlockedBy, 'Bank');
  const wagered = card.timesWagered || 0;
  const history = card.history || [];
  const setKey = cardSetKey(card);
  const set = SETS[setKey];
  const multiplier = cardMultiplier(card);
  const textColor = cursed ? 'text-[#f2d4c2]' : memory ? 'text-[#eafff4]' : 'text-[#3a281a]';
  // Effect cards (memory cards) end their text box with a pointer to the back, where the whole effect is. On
  // standard-size cards their picture is a bit shorter, to make room for it.
  const hasEffect = Boolean(card.effect);
  const lore = card.lore ? loreClass(card.lore, size, s, hasEffect) : null;

  const front = html`
    <div class="tcg-card-face tcg-card-front ${s.pad}">
      ${cursed && raw('<div class="tcg-curse-cracks"></div>')}
      ${foil && raw('<div class="tcg-holo-stars"></div>')}
      ${memory && !s.tiny && raw(MEMORY_SPARKLES)}
      <div class="tcg-foil-underlay"></div>

      <div class="relative z-[2] flex items-start justify-between gap-0.5 mb-1">
        <div class="font-display ${s.title} font-bold ${cursed ? 'text-clay-pale' : memory ? 'tcg-memory-title' : 'text-ink'} leading-tight min-w-0">${card.title}</div>
        <div class="${s.gem} ${variant.gem} rounded-md ${s.border} border-ink font-display font-bold flex items-center justify-center shrink-0 shadow-hard-1">${card.points}</div>
      </div>

      <div class="relative z-[2] ${hasEffect && size === 'md' ? 'h-[60px]' : s.art} w-full rounded-md ${s.border} border-ink overflow-hidden ${cursed ? 'bg-ash' : 'bg-paper'} shrink-0">
        ${cardArtwork(card, cursed)}
        ${!s.tiny && variant.badge && html`
          <span class="absolute top-0.5 left-0.5 px-1 border rounded text-[7.5px] font-display ${variant.badgeClass}">${variant.badge}</span>`}
        ${memory && !s.tiny && card.effect && html`<span class="tcg-effect-chip">${size === 'sm' ? '✨' : '✨ EFFECT'}</span>`}
        ${multiplier > 1 && html`
          <span class="absolute top-0.5 right-0.5 px-1 rounded border border-ink bg-gold font-display text-[8px] font-bold text-ink shadow-hard-1"
                title="${set.name}: this card counts ×${multiplier} for its owner">×${multiplier}</span>`}
        ${!s.tiny && !memory && html`
          <span class="absolute bottom-0.5 right-0.5 max-w-[92%] truncate px-1 border rounded text-[7.5px] font-display ${cursed ? 'bg-[#2d1712]/90 border-[#e06338] text-clay-pale' : 'bg-paper/95 border-ink text-ink-warm'}"
                ${set ? html`title="Set: ${set.name}"` : ''}>${set ? `${set.icon} ${set.short}` : card.category || 'IRL'}</span>`}
      </div>

      ${s.tiny
        ? html`
          <div class="relative z-[2] mt-auto pt-0.5 flex items-center justify-between ${s.footer} font-display ${cursed ? 'text-clay' : memory ? 'text-[#b8ffd9]' : 'text-ink'}">
            <span class="truncate">${variant.tag ?? origin}</span>
          </div>`
        : html`
          <div class="relative z-[2] mt-1.5 flex-1 rounded-md border p-1.5 flex flex-col overflow-hidden ${cursed ? 'bg-[#2a1712]/95 border-ember/80' : memory ? 'tcg-memory-text' : 'bg-paper/92 border-ink/40'}">
            <div class="flex-1 min-h-0">
              ${lore && html`<p class="${lore} italic font-medium ${memory ? 'text-[#b8ffd9]' : textColor}">${card.lore}</p>`}
            </div>
            ${hasEffect && html`<p class="${EFFECT_HINT[size] ?? EFFECT_HINT.md} font-bold pt-0.5 ${textColor}">Special effect! See back of card.</p>`}
            ${s.detailed && html`
              <div class="pt-1.5 mt-1 border-t border-dashed flex items-center justify-between text-[10px] font-semibold ${cursed ? 'border-[#e06338]/35 text-clay' : 'border-ink/25 text-ink-muted'}">
                <span>Origin: ${origin}</span>
                <span>Wagered ${wagered}×</span>
              </div>`}
          </div>`}

      ${ghostLabel && html`
        <div class="absolute inset-x-1 bottom-2 z-10 px-1.5 py-1 rounded bg-ink/90 border border-gold text-center">
          <div class="font-display text-[8px] text-gold leading-tight">${ghostLabel}</div>
        </div>`}
    </div>`;

  const back = html`
    <div class="tcg-card-face tcg-card-back ${s.pad}">
      <div class="h-full w-full rounded-md bg-paper/95 border-2 border-ink p-2.5 flex flex-col overflow-hidden">
        <div class="tcg-back-scroll flex-1 min-h-0 overflow-y-auto pr-1">
          <div class="flex items-center justify-between gap-1 border-b-2 border-ink pb-1.5 mb-2">
            <span class="font-display ${s.detailed ? 'text-xs' : 'text-[9px]'} text-ink truncate">${card.title}</span>
            <span class="font-display text-[10px] px-1.5 py-0.5 rounded border border-ink ${cursed ? 'bg-rust text-paper' : 'bg-gold text-ink'}">${card.points} PT</span>
          </div>
          <div class="mb-2.5">
            <div class="font-display text-[8.5px] text-rust-deep uppercase mb-0.5">Achievement Trigger</div>
            <p class="${s.detailed ? 'text-[11px]' : 'text-[9px]'} font-semibold text-ink leading-snug bg-parchment border border-ink/30 rounded p-1.5">
              ${card.trigger || 'Special table achievement.'}${card.awardKey ? ' Awarded by nomination and group vote.' : ''}
            </p>
          </div>
          ${card.effect && html`
            <div class="mb-2.5">
              <div class="font-display text-[8.5px] text-[#4a3220] uppercase mb-0.5">Effect</div>
              <p class="${s.detailed ? 'text-[11px]' : 'text-[9px]'} font-semibold text-ink leading-snug bg-[#f3e7cf] border border-ink/30 rounded p-1.5">${card.effect}</p>
            </div>`}
          ${set && html`
            <div class="mb-2.5 ${s.detailed ? 'text-[10.5px]' : 'text-[9px]'} font-semibold text-ink-soft">
              <span class="font-display text-[8.5px] text-ink-muted uppercase">Set</span>
              ${set.icon} ${set.name} (${setMembers(setKey).length} cards)${set.noBonus ? ' · no set bonus' : ''}${multiplier > 1 ? ` · counts ×${multiplier} for its owner` : ''}
            </div>`}
          <div>
            <div class="font-display text-[8.5px] text-forest uppercase mb-1">Custody Trail</div>
            <ul class="space-y-1">
              ${history.length
                ? history.map((h) => html`
                  <li class="flex items-start gap-1.5 text-[10px] leading-snug text-ink-soft">
                    <span class="mt-1 w-1.5 h-1.5 bg-[#8a5a36] shrink-0"></span>
                    <span>${h.text}</span>
                  </li>`)
                : html`<li class="text-[10px] text-ink-muted">No custody transfers yet.</li>`}
            </ul>
          </div>
        </div>
        <div class="shrink-0 mt-1.5 pt-1.5 border-t border-dashed border-ink/30 flex items-center justify-between text-[9.5px] font-bold text-ink-muted">
          <span>Origin: ${origin}</span>
          <span>Wagered: ${wagered}×</span>
        </div>
      </div>
    </div>`;

  return html`
    <div class="tcg-card-scene ${s.scene} ${sceneClasses} ${ghostLabel ? 'ghosted-card' : ''} ${flipped ? 'is-flipped' : ''}"
         data-card-id="${card.id}" data-tilt="${interactive ? 'true' : 'false'}">
      <div class="tcg-card-inner">${front}${back}</div>
      ${memory && !s.tiny && raw(MEMORY_MOTES)}
    </div>`;
}

/** Dense one-line card row for the hand's LIST view. */
export function cardSpineHTML(card) {
  const { cursed, variant } = cardLook(card);
  return html`
    <div class="w-full rounded-xl border-2 ${variant.spine} shadow-hard-2 px-2 py-1.5 flex items-center justify-between gap-2">
      <div class="flex items-center gap-2 min-w-0">
        <div class="w-7 h-5 rounded border border-ink overflow-hidden shrink-0 ${cursed ? 'bg-ash' : 'bg-paper'}">
          ${cardArtwork(card, cursed)}
        </div>
        <div class="min-w-0">
          <div class="font-display text-[10px] font-bold truncate leading-tight">${variant.icon ? `${variant.icon} ` : ''}${card.title}</div>
          <div class="text-[9px] font-semibold truncate ${cursed ? 'text-clay' : card.memory ? 'text-[#b8ffd9]' : 'text-ink-muted'}">${card.category || 'IRL'}</div>
        </div>
      </div>
      <span class="w-6 h-6 rounded-md border-2 border-ink ${variant.gem} font-display text-[10px] font-bold flex items-center justify-center shrink-0 shadow-hard-1">${card.points}</span>
    </div>`;
}

/** A card that opens the inspector when clicked. */
export const inspectableCard = (card, opts, hoverClass = 'hover:-translate-y-1') => html`
  <div class="cursor-pointer transition ${hoverClass}" data-action="inspect-card" data-card-id="${card.id}">${cardHTML(card, opts)}</div>`;
