// Entry point: load state, wire events, first render.

import { initActions } from './actions.js';
import { resumeAfterLoad } from './game/round.js';
import { initPresenceTracking } from './game/roster.js';
import { stageCardForCounterBet, stageCardForNewBet } from './game/wagers.js';
import { loadInitialState } from './state.js';
import { byId, scrollFeedToBottom } from './ui/dom.js';
import { initDrag, isDragging } from './ui/drag.js';
import { initCardTilt } from './ui/effects.js';
import { watchHandBreakpoint } from './ui/hand.js';
import { openCardInspector } from './ui/modals.js';
import { commit } from './ui/render.js';

function onCardDrop(zone, cardId) {
  if (zone.dataset.dropZone === 'new-wager') stageCardForNewBet(cardId);
  else if (zone.dataset.dropZone === 'counter-bet') stageCardForCounterBet(zone.dataset.betId, cardId);
}

loadInitialState();
initActions();
initDrag(byId('hand-deck-list'), { onDrop: onCardDrop, onTap: openCardInspector });
initCardTilt({ isDragging });
initPresenceTracking();
watchHandBreakpoint();
resumeAfterLoad();
commit();
scrollFeedToBottom(false);
