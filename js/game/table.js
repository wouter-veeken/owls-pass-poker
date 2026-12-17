// Table-wide actions: load the demo, clear everything, and +50 preview fills.

import { OWNER, PREVIEW_FILL_TARGET } from '../config.js';
import { PREVIEW_POOL } from '../data/catalog.js';
import { buildDemoSnapshot } from '../data/demo.js';
import { cardFromTemplate } from '../model.js';
import { getBountyCards, getPlayableHand, getPlayer } from '../selectors.js';
import { addCard, emptySnapshot, replaceState, resetUi, session, state, ui } from '../state.js';
import { closeModal, scrollFeedToBottom, toast } from '../ui/dom.js';
import { openBountyViewer } from '../ui/modals.js';
import { commit } from '../ui/render.js';
import { ensureIdentity } from './roster.js';

export function loadDemo() {
  replaceState(buildDemoSnapshot());
  resetUi();
  closeModal('auth-modal');
  ensureIdentity();
  commit();
  scrollFeedToBottom();
  toast('Loaded Rich Demo State (5 players, curses, holos & 2 played rounds)!', 'success');
}

export function clearAll() {
  // Keep the id counters so ids stay unique across the wipe.
  replaceState({ ...emptySnapshot(), counters: state.counters });
  resetUi();
  ['clear-all-modal', 'player-modal', 'card-inspector-modal', 'bounty-draft-modal'].forEach(closeModal);
  ensureIdentity();
  commit();
  toast('Cleared all players, scores, cards, and events!', 'warn');
}

/* ---------- +50 previews for stress-testing large hands and piles ---------- */

function addPreviewCard(index, owner) {
  const template = cardFromTemplate(PREVIEW_POOL[index % PREVIEW_POOL.length]);
  const label = `#${index + 1}`;
  const toBounty = owner === OWNER.BOUNTY;
  const origin = toBounty ? state.players[index % state.players.length] : getPlayer(owner);
  addCard(
    { ...template, title: `${template.title} ${label}`, trigger: `Preview card ${label} (${template.category}).` },
    {
      owner,
      origin: origin?.id ?? 'BANK',
      timesWagered: index % 4,
      history: [
        `Unlocked by ${origin?.name ?? (toBounty ? 'Table' : 'Player')}`,
        ...(toBounty ? [`Forfeited to Bounty Pile (Preview ${label})`] : []),
      ],
    },
  );
}

export function fillHandPreview() {
  const me = session.playerId;
  if (!me) return toast('Sign in or register a player first!', 'warn');
  const handSize = getPlayableHand(me).length;
  const needed = Math.max(0, PREVIEW_FILL_TARGET - handSize);
  if (needed === 0) return toast(`You already have ${handSize} cards in hand!`, 'info');

  for (let i = 0; i < needed; i++) addPreviewCard(handSize + i, me);
  if (ui.handViewMode === 'stack') ui.handViewMode = 'list';
  toast(`Dealt +${needed} preview cards (${handSize + needed} total) — switched to compact List view!`, 'success');
  commit();
}

export function fillBountyPreview({ reopenViewer = false } = {}) {
  const pileSize = getBountyCards().length;
  const needed = Math.max(0, PREVIEW_FILL_TARGET - pileSize);
  if (needed === 0) {
    toast(`Bounty Pile already has ${pileSize} cards!`, 'info');
  } else {
    for (let i = 0; i < needed; i++) addPreviewCard(pileSize + i, OWNER.BOUNTY);
    toast(`Stacked +${needed} cards into the Bounty Pile (now ${pileSize + needed} total)!`, 'info');
    commit();
  }
  if (reopenViewer) openBountyViewer();
}
