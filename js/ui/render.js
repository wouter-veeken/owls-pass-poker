// Full-screen render and the commit step (persist + render) used after every state change.

import { saveState } from '../state.js';
import { isShared, markChanged } from '../sync.js';
import { renderFeed } from './feed.js';
import { renderHand } from './hand.js';
import { renderInactiveOverlay } from './inactive.js';
import { renderMobile } from './mobile.js';
import { populateBetTargets, renderHeader, renderLeftRail, renderRoundHeader, renderWagerMat } from './panels.js';

export function renderAll({ resetBetTargets = false } = {}) {
  renderHeader();
  renderLeftRail();
  renderRoundHeader();
  populateBetTargets(resetBetTargets);
  renderFeed();
  renderWagerMat();
  renderHand();
  renderMobile();
  renderInactiveOverlay();
}

/** Saves the table (to the LAN server via runAction, or to localStorage) and re-renders. Call after changing state. */
export function commit(options) {
  if (isShared()) markChanged();
  else saveState();
  renderAll(options);
}
