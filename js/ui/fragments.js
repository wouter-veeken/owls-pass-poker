// Small markup pieces reused across panels, feed and modals.

import { html } from '../core/html.js';
import { getAvatar } from '../data/art.js';

export const avatar = (player) => getAvatar(player).svg;

/** Avatar + name, inline. */
export const playerChip = (player, cls = 'font-extrabold text-ink') => html`
  <span class="inline-flex items-center gap-1.5 ${cls}">${avatar(player)}<span>${player?.name ?? 'Player'}</span></span>`;

/** Gold points pill. */
export const ptPill = (text, cls = 'text-[10px] px-1.5 py-0.5') => html`
  <span class="font-display ${cls} rounded bg-gold border border-ink">${text}</span>`;

export const closeButton = (modalId, label, cls = 'px-2.5 py-1.5 rounded-xl bg-clay') => html`
  <button type="button" data-action="close-modal" data-modal="${modalId}" aria-label="${label}" class="px-btn ${cls} font-display text-[10px]">✕</button>`;

export const OUTCOME_LABEL = { YES: '✓ YES', NO: '✗ NO', VOID: '↩ VOID' };

export const OUTCOME_CLASS = {
  YES: 'bg-sage text-ink',
  NO: 'bg-clay text-ink',
  VOID: 'bg-rail text-ink-warm',
};

export const outcomeStamp = (outcome, cls) => html`
  <span class="font-display text-[9.5px] border-2 border-ink ${cls} ${OUTCOME_CLASS[outcome] ?? ''}">${OUTCOME_LABEL[outcome] ?? outcome}</span>`;

export const emptyNote = (text, cls = 'py-12') => html`
  <div class="text-center ${cls} font-semibold text-ink-muted">${text}</div>`;
