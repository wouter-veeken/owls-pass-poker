// Event wiring. Markup declares intent with data-action="..." (clicks) or a known element id
// (input/change/Enter); one delegated listener per event type routes it here.

import { html } from './core/html.js';
import { HAND_SORTS, renderHand } from './ui/hand.js';
import { cosignAll, cosignNomination, nominateLegendary, submitCustomNomination } from './game/nominations.js';
import { castBetVote, castPodiumVote, draftBountyCard, finishBountyDraft, quickSettleBet, quickSettlePodiumSlot } from './game/resolution.js';
import { lockRound, startNewRound, startVoting, toggleReady } from './game/round.js';
import { registerPlayer, signIn, signInByName } from './game/roster.js';
import { clearAll, fillBountyPreview, fillHandPreview, loadDemo } from './game/table.js';
import {
  clearWagerStaging, confirmCounterBet, postStagedBet, unstageCounterCard, unstageWagerCard,
} from './game/wagers.js';
import { PHASE } from './config.js';
import { state, ui } from './state.js';
import { hideAuthErrors, openAuthModal, renderAuthModal, showAuthError } from './ui/auth-modal.js';
import { byId, closeModal, closeTopModal, openModal, toast } from './ui/dom.js';
import {
  flipInspectorCard, openBountyViewer, openCardInspector, openLeaderboardModal, openPlayerAlbum,
} from './ui/modals.js';
import {
  openNominateModal, readNominationForm, selectLegendary, setNomPolarity, updateLegendaryConfirm, updateNomImagePreview,
} from './ui/nominate-modal.js';
import { readBetForm, renderWagerMat, syncBetTypeFields } from './ui/panels.js';

function openNominate() {
  if (!state.currentPlayerId || state.players.length < 2) return toast('Register at least 2 players to nominate a friend!', 'warn');
  openNominateModal();
}

function submitSignIn() {
  hideAuthErrors();
  const error = signInByName(byId('signin-name-input').value);
  if (error) showAuthError('signin', error);
}

function submitRegistration() {
  hideAuthErrors();
  const { error, duplicate } = registerPlayer(byId('register-name-input').value, ui.registerAvatarKey);
  if (error) showAuthError('register', error);
  if (duplicate) {
    showAuthError('register', html`
      "${duplicate.name}" is already registered!
      <button type="button" data-action="sign-in" data-player-id="${duplicate.id}" class="underline ml-1 text-ink">Sign in as ${duplicate.name} instead →</button>`);
  }
}

// data-action -> handler(dataset of the clicked element)
const CLICK_ACTIONS = {
  // Header & modals
  'open-auth': openAuthModal,
  'open-ranks': openLeaderboardModal,
  'open-bounty': openBountyViewer,
  'open-nominate': openNominate,
  'open-clear-all': () => openModal('clear-all-modal'),
  'close-modal': ({ modal }) => closeModal(modal),
  'load-demo': loadDemo,
  'confirm-clear-all': clearAll,

  // Cards & album
  'inspect-card': ({ cardId }) => openCardInspector(cardId),
  'flip-inspector': flipInspectorCard,
  'open-album': ({ playerId }) => openPlayerAlbum(playerId),
  'open-my-album': () => state.currentPlayerId && openPlayerAlbum(state.currentPlayerId),
  'bounty-filter': ({ filter }) => {
    ui.bountyFilter = filter;
    openBountyViewer();
  },
  'fill-bounty': ({ reopen }) => fillBountyPreview({ reopenViewer: reopen === 'true' }),

  // Hand
  'hand-view': ({ mode }) => {
    ui.handViewMode = mode;
    renderHand();
  },
  'hand-sort': () => {
    ui.handSort = HAND_SORTS[(HAND_SORTS.indexOf(ui.handSort) + 1) % HAND_SORTS.length];
    renderHand();
  },
  'hand-filter': ({ filter }) => {
    ui.handFilter = filter;
    renderHand();
  },
  'fill-hand': fillHandPreview,

  // Round
  'toggle-ready': toggleReady,
  'lock-round': lockRound,
  'end-match': startVoting,
  'start-round': startNewRound,

  // Wagers
  'post-bet': () => postStagedBet(readBetForm()),
  'clear-staging': clearWagerStaging,
  'unstage-wager': ({ cardId }) => unstageWagerCard(cardId),
  'unstage-counter': ({ betId, cardId }) => unstageCounterCard(betId, cardId),
  'confirm-counter': ({ betId }) => confirmCounterBet(betId),

  // Resolution
  'podium-vote': ({ round, pos, playerId }) => castPodiumVote(Number(round), pos, playerId),
  'podium-settle': ({ round, pos, playerId }) => quickSettlePodiumSlot(Number(round), pos, playerId),
  'bet-vote': ({ betId, choice }) => castBetVote(betId, choice),
  'bet-settle': ({ betId, choice }) => quickSettleBet(betId, choice),
  'draft-bounty': ({ cardId }) => draftBountyCard(cardId),
  'finish-draft': finishBountyDraft,

  // Nominations
  'select-legendary': ({ award }) => selectLegendary(award),
  'confirm-legendary': () => nominateLegendary(ui.selectedLegendaryKey, byId('nom-player-select').value),
  'nom-polarity': ({ polarity }) => setNomPolarity(polarity),
  'submit-nomination': () => submitCustomNomination(readNominationForm()),
  cosign: ({ nomId }) => cosignNomination(nomId),
  'cosign-all': ({ nomId }) => cosignAll(nomId),

  // Roster
  'sign-in': ({ playerId }) => signIn(playerId),
  'submit-sign-in': submitSignIn,
  'submit-registration': submitRegistration,
  'pick-avatar': ({ avatar }) => {
    ui.registerAvatarKey = avatar;
    renderAuthModal();
  },
};

// element id -> handler(element)
const INPUT_HANDLERS = {
  'hand-search-input': (el) => {
    ui.handSearch = el.value;
    renderHand();
  },
  'bet-h2h-verb': renderWagerMat,
  'nom-image-input': updateNomImagePreview,
  'next-round-game-input': (el) => {
    state.nextRoundDraftName = el.value;
  },
};

const CHANGE_HANDLERS = {
  'bet-type-select': () => {
    syncBetTypeFields();
    renderWagerMat();
  },
  'bet-h2h-a': (el) => {
    byId('bet-target-a').value = el.value;
    renderWagerMat();
  },
  'bet-target-a': renderWagerMat,
  'bet-target-b': renderWagerMat,
  'nom-player-select': updateLegendaryConfirm,
};

const ENTER_HANDLERS = {
  'signin-name-input': submitSignIn,
  'register-name-input': submitRegistration,
  'next-round-game-input': () => state.round.phase === PHASE.CLOSED && startNewRound(),
};

/** Remote card images fall back to their pixel art when they fail to load. */
function onImageError(event) {
  const img = event.target;
  if (!(img instanceof HTMLImageElement) || !img.hasAttribute('data-fallback')) return;
  img.classList.add('hidden');
  const fallback = img.nextElementSibling;
  if (fallback?.hasAttribute('data-fallback-art')) fallback.classList.remove('hidden');
}

export function initActions() {
  document.addEventListener('click', (event) => {
    // A click on a modal's backdrop (not its panel) closes it.
    if (event.target.hasAttribute?.('data-backdrop-close')) {
      closeModal(event.target.id);
      return;
    }
    const el = event.target.closest('[data-action]');
    if (!el || el.matches(':disabled')) return;
    CLICK_ACTIONS[el.dataset.action]?.(el.dataset);
  });

  document.addEventListener('input', (event) => INPUT_HANDLERS[event.target.id]?.(event.target));
  document.addEventListener('change', (event) => CHANGE_HANDLERS[event.target.id]?.(event.target));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeTopModal();
    else if (event.key === 'Enter') ENTER_HANDLERS[event.target.id]?.(event.target);
  });
  document.addEventListener('error', onImageError, true); // error events don't bubble; capture them
}
