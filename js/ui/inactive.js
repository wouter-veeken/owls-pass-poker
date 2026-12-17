// The grey overlay over the game while the signed-in player is inactive (see isInactive in selectors.js).
// On a computer it leaves the header uncovered; on a phone it covers the whole phone view.

import { getCurrentPlayer, isInactive } from '../selectors.js';
import { byId } from './dom.js';

export function renderInactiveOverlay() {
  const overlay = byId('inactive-overlay');
  const me = getCurrentPlayer();
  const inactive = isInactive(me);
  overlay.classList.toggle('hidden', !inactive);
  if (!inactive) return;
  overlay.style.top = `${document.querySelector('header')?.offsetHeight ?? 0}px`;
  byId('inactive-reason').textContent = me.awayByChoice
    ? 'You stepped away.'
    : 'You haven’t bet, voted or readied up for two rounds.';
}
