// Full-screen render and the commit step (persist + render) used after every state change.

import { saveState } from '../state.js';
import { renderFeed } from './feed.js';
import { renderHand } from './hand.js';
import { populateBetTargets, renderHeader, renderLeftRail, renderRoundHeader, renderWagerMat } from './panels.js';

export function renderAll({ resetBetTargets = false } = {}) {
  renderHeader();
  renderLeftRail();
  renderRoundHeader();
  populateBetTargets(resetBetTargets);
  renderFeed();
  renderWagerMat();
  renderHand();
}

/** Persists the game and re-renders. Call after mutating state. */
export function commit(options) {
  saveState();
  renderAll(options);
}
