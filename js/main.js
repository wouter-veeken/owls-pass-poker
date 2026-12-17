// Entry point. If the page came from the LAN server (server.js), every device shares one table;
// otherwise (GitHub Pages, or a plain static server) the game is played on this device alone.

import { initActions } from './actions.js';
import { expireDraft, expireVotes } from './game/resolution.js';
import { expireBetting } from './game/round.js';
import { ensureIdentity, initPresenceTracking, markOnline } from './game/roster.js';
import { loadDemo } from './game/table.js';
import { pruneStaging, stageCardForCounterBet, stageCardForNewBet } from './game/wagers.js';
import { getCurrentPlayer, hasOpenVotes, isBettingTimeUp, isDraftTimeUp, isVotingTimeUp } from './selectors.js';
import { loadLocalState } from './state.js';
import { connectToServer, isServerEmpty, runAction } from './sync.js';
import { byId, scrollFeedToBottom } from './ui/dom.js';
import { initDrag, isDragging } from './ui/drag.js';
import { initCardTilt } from './ui/effects.js';
import { updateTimerDisplays } from './ui/feed.js';
import { watchHandBreakpoint } from './ui/hand.js';
import { initMemorial } from './ui/memorial.js';
import { mobileQuery } from './ui/mobile.js';
import { openCardInspector, renderBountyDraftModal } from './ui/modals.js';
import { renderAll } from './ui/render.js';

function onCardDrop(zone, cardId) {
  if (zone.dataset.dropZone === 'new-wager') stageCardForNewBet(cardId);
  else if (zone.dataset.dropZone === 'counter-bet') stageCardForCounterBet(zone.dataset.betId, cardId);
}

/* ---------- Another device's move ---------- */

let refreshPending = false;

function refreshAfterRemoteChange() {
  // Re-rendering mid-drag would pull the card and drop zones out from under the pointer.
  if (isDragging()) {
    refreshPending = true;
    return;
  }
  refreshPending = false;
  pruneStaging();
  ensureIdentity();
  renderAll();
  renderBountyDraftModal();
}

/* ---------- Round clock: countdowns, closing betting and settling leftover votes when time is up ---------- */

let expiring = false;

function tickRoundClock() {
  if (refreshPending && !isDragging()) refreshAfterRemoteChange();
  updateTimerDisplays();
  if (expiring) return;
  let move = null;
  if (isBettingTimeUp()) move = expireBetting;
  else if (isVotingTimeUp() && hasOpenVotes()) move = expireVotes;
  else if (isDraftTimeUp()) move = expireDraft;
  if (!move) return;
  expiring = true;
  runAction(move).finally(() => {
    expiring = false;
  });
}

/* ---------- Start ---------- */

async function start() {
  initActions();
  initDrag(byId('hand-deck-list'), { onDrop: onCardDrop, onTap: openCardInspector });
  initCardTilt({ isDragging });
  watchHandBreakpoint();

  const shared = await connectToServer(refreshAfterRemoteChange);
  document.body.classList.toggle('shared-table', shared);
  if (shared) {
    initMemorial();
    // The server's very first start gets the demo table; press CLEAR ALL to start for real.
    if (isServerEmpty()) await runAction(loadDemo);
    ensureIdentity();
    if (getCurrentPlayer()) markOnline();
  } else {
    loadLocalState();
  }

  initPresenceTracking();
  setInterval(tickRoundClock, 1000);
  mobileQuery.addEventListener('change', () => renderAll()); // switch between phone and computer layouts
  // Keep the page as tall as the visible area as the address bar or keyboard comes and goes (see index.html).
  // Brave on Android can bring its bottom toolbar back after a page load without a resize event, which left
  // the tab bar half hidden. So besides the events, check the height a few times a second.
  let fittedHeight = 0;
  const fitToScreen = () => {
    if (window.innerHeight === fittedHeight) return;
    fittedHeight = window.innerHeight;
    document.documentElement.style.setProperty('--app-height', `${fittedHeight}px`);
  };
  window.addEventListener('resize', fitToScreen);
  window.addEventListener('pageshow', fitToScreen);
  document.addEventListener('visibilitychange', fitToScreen);
  window.visualViewport?.addEventListener('resize', fitToScreen);
  setInterval(fitToScreen, 250);
  fitToScreen();
  renderAll();
  renderBountyDraftModal();
  scrollFeedToBottom(false);
}

start();
