// Zero-auth sign-in / registration modal.

import { html } from '../core/html.js';
import { AVATARS } from '../data/art.js';
import { getHumanPlayers, getCurrentPlayer, getPlayerPoints } from '../selectors.js';
import { session, state, ui } from '../state.js';
import { isShared } from '../sync.js';
import { byId, openModal } from './dom.js';
import { avatar } from './fragments.js';

const ERROR_IDS = { signin: 'signin-error', register: 'register-error' };

export function showAuthError(which, content) {
  const el = byId(ERROR_IDS[which]);
  el.innerHTML = html`${content}`;
  el.classList.remove('hidden');
}

export function hideAuthErrors() {
  Object.values(ERROR_IDS).forEach((id) => {
    byId(id).classList.add('hidden');
    byId(id).innerHTML = '';
  });
}

/** On a shared table, a device has to pick a player before it can play. */
export const mustPickPlayer = () => isShared() && !getCurrentPlayer();

export function renderAuthModal() {
  byId('auth-close').classList.toggle('hidden', mustPickPlayer());

  byId('auth-roster-list').innerHTML = getHumanPlayers().length === 0
    ? html`<span class="text-[11px] font-semibold text-ink-muted italic">No players registered yet.</span>`
    : html`${getHumanPlayers().map((p) => html`
      <button type="button" data-action="sign-in" data-player-id="${p.id}"
              class="px-btn px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 text-ink ${p.id === session.playerId ? 'bg-sage' : 'bg-paper'}">
        ${avatar(p)}
        <span>${p.name}</span>
        <span class="font-display text-[9px] text-ink-muted">(${getPlayerPoints(p.id)})</span>
      </button>`)}`;

  byId('register-avatar-picker').innerHTML = html`${Object.values(AVATARS).map((a) => {
    const selected = ui.registerAvatarKey === a.key;
    return html`
      <button type="button" data-action="pick-avatar" data-avatar="${a.key}" aria-label="Avatar: ${a.key}" aria-pressed="${selected ? 'true' : 'false'}"
              class="w-9 h-9 rounded-xl border-2 flex items-center justify-center transition ${selected ? 'border-ink shadow-hard-3 scale-105' : 'border-sand opacity-70 hover:opacity-100'}"
              style="background:${a.badgeBg}">${a.svg}</button>`;
  })}`;
}

export function openAuthModal() {
  byId('signin-name-input').value = '';
  byId('register-name-input').value = '';
  hideAuthErrors();
  renderAuthModal();
  openModal('auth-modal');
  setTimeout(() => byId('signin-name-input').focus(), 50);
}
