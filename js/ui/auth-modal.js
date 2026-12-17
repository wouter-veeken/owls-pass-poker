// Sign-in window: your name (and a 4-digit PIN on a shared table). A new name becomes a new player.

import { html } from '../core/html.js';
import { AVATARS } from '../data/art.js';
import { getCurrentPlayer } from '../selectors.js';
import { ui } from '../state.js';
import { isShared } from '../sync.js';
import { byId, openModal } from './dom.js';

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
  const shared = isShared();
  byId('auth-subtitle').textContent = shared
    ? 'Type your name and your 4-digit PIN. New here? Pick a name and a PIN.'
    : 'Type your name. New here? Pick a name.';
  document.querySelectorAll('#auth-modal [data-pin-field]').forEach((el) => el.classList.toggle('hidden', !shared));
  const newName = ui.authNewName;
  byId('auth-sign-in-step').classList.toggle('hidden', Boolean(newName));
  byId('auth-new-player-step').classList.toggle('hidden', !newName);
  byId('auth-new-name').textContent = newName ?? '';

  byId('register-avatar-picker').innerHTML = html`${Object.values(AVATARS).map((a) => {
    const selected = ui.registerAvatarKey === a.key;
    return html`
      <button type="button" data-action="pick-avatar" data-avatar="${a.key}" aria-label="Avatar: ${a.key}" aria-pressed="${selected ? 'true' : 'false'}"
              class="w-9 h-9 rounded-xl border-2 flex items-center justify-center transition ${selected ? 'border-ink shadow-hard-3 scale-105' : 'border-sand opacity-70 hover:opacity-100'}"
              style="background:${a.badgeBg}">${a.svg}</button>`;
  })}`;
}

export function openAuthModal() {
  ['auth-name-input', 'auth-pin-input', 'auth-pin-confirm'].forEach((id) => { byId(id).value = ''; });
  ui.authNewName = null;
  ui.authPendingPin = null;
  hideAuthErrors();
  renderAuthModal();
  openModal('auth-modal');
  setTimeout(() => byId('auth-name-input').focus(), 50);
}
