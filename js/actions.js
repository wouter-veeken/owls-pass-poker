// Event wiring. Markup declares intent with data-action="..." (clicks) or a known element id
// (input/change/Enter); one delegated listener per event type routes it here.
//
// Moves that change the table go through runAction, which saves them to the LAN server (when there
// is one) and re-runs them if another device changed the table first. Read any form values before
// calling runAction, so a re-run uses the same input.

import { html } from './core/html.js';
import { HAND_SORTS, renderHand } from './ui/hand.js';
import { cosignAll, cosignNomination, nominateAward, submitCustomNomination } from './game/nominations.js';
import { castBetVote, castPodiumVote, draftBountyCard, finishBountyDraft, quickSettleBet, quickSettlePodiumSlot } from './game/resolution.js';
import { lockRound, startNewRound, startVoting, toggleReady } from './game/round.js';
import { registerPlayer, signIn, signInByName, signOut, toggleAway } from './game/roster.js';
import { clearAll, fillBountyPreview, fillHandPreview, loadDemo } from './game/table.js';
import {
  clearWagerStaging, confirmCounterBet, postStagedBet, unstageCounterCard, unstageWagerCard,
} from './game/wagers.js';
import { PHASE } from './config.js';
import { session, state, ui } from './state.js';
import { runAction } from './sync.js';
import { getCurrentPlayer } from './selectors.js';
import { hideAuthErrors, mustPickPlayer, openAuthModal, renderAuthModal, showAuthError } from './ui/auth-modal.js';
import { byId, closeModal, closeTopModal, isModalOpen, openModal, toast } from './ui/dom.js';
import {
  flipInspectorCard, openBountyViewer, openCardInspector, openLeaderboardModal, openPlayerAlbum,
} from './ui/modals.js';
import {
  openNominateModal, readNominationForm, selectAward, setNomPolarity, updateAwardConfirm, updateNomImagePreview,
} from './ui/nominate-modal.js';
import { readBetForm, renderWagerMat, syncBetTypeFields } from './ui/panels.js';

function setPlayerMenu(open) {
  byId('player-menu').classList.toggle('hidden', !open);
  byId('player-menu-button').setAttribute('aria-expanded', String(open));
}

function togglePlayerMenu() {
  if (!getCurrentPlayer()) return openAuthModal();
  setPlayerMenu(byId('player-menu').classList.contains('hidden'));
}

function openNominate() {
  if (!session.playerId || state.players.length < 2) return toast('Register at least 2 players to nominate a friend!', 'warn');
  openNominateModal();
}

/** A click handler that runs `fn(dataset)` as a table-changing move. */
const move = (fn) => (data) => runAction(() => fn(data));

async function submitSignIn() {
  hideAuthErrors();
  const name = byId('signin-name-input').value;
  const error = await runAction(() => signInByName(name));
  if (error) showAuthError('signin', error);
}

async function submitRegistration() {
  hideAuthErrors();
  const name = byId('register-name-input').value;
  const avatarKey = ui.registerAvatarKey;
  const { error, duplicate } = (await runAction(() => registerPlayer(name, avatarKey))) ?? {};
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
  'toggle-player-menu': togglePlayerMenu,
  'toggle-away': move(toggleAway),
  'sign-out': signOut,
  'open-auth': openAuthModal,
  'open-ranks': openLeaderboardModal,
  'open-bounty': openBountyViewer,
  'open-nominate': openNominate,
  'open-clear-all': () => openModal('clear-all-modal'),
  'close-modal': ({ modal }) => closeModal(modal),
  'load-demo': move(loadDemo),
  'confirm-clear-all': move(clearAll),

  // Cards & album
  'inspect-card': ({ cardId }) => openCardInspector(cardId),
  'flip-inspector': flipInspectorCard,
  'open-album': ({ playerId }) => openPlayerAlbum(playerId),
  'open-my-album': () => session.playerId && openPlayerAlbum(session.playerId),
  'bounty-filter': ({ filter }) => {
    ui.bountyFilter = filter;
    openBountyViewer();
  },
  'fill-bounty': move(({ reopen }) => fillBountyPreview({ reopenViewer: reopen === 'true' })),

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
  'fill-hand': move(fillHandPreview),

  // Round
  'toggle-ready': move(toggleReady),
  'lock-round': move(lockRound),
  'end-match': move(startVoting),
  'start-round': () => startRoundFromInput(),

  // Wagers
  'post-bet': () => {
    const form = readBetForm();
    runAction(() => postStagedBet(form));
  },
  'clear-staging': clearWagerStaging,
  'unstage-wager': ({ cardId }) => unstageWagerCard(cardId),
  'unstage-counter': ({ betId, cardId }) => unstageCounterCard(betId, cardId),
  'confirm-counter': move(({ betId }) => confirmCounterBet(betId)),

  // Resolution
  'podium-vote': move(({ round, pos, playerId }) => castPodiumVote(Number(round), pos, playerId)),
  'podium-settle': move(({ round, pos, playerId }) => quickSettlePodiumSlot(Number(round), pos, playerId)),
  'bet-vote': move(({ betId, choice }) => castBetVote(betId, choice)),
  'bet-settle': move(({ betId, choice }) => quickSettleBet(betId, choice)),
  'draft-bounty': move(({ cardId }) => draftBountyCard(cardId)),
  'finish-draft': move(finishBountyDraft),

  // Nominations
  'select-award': ({ award }) => selectAward(award),
  'confirm-award': () => {
    const awardKey = ui.selectedAwardKey;
    const targetId = byId('nom-player-select').value;
    runAction(() => nominateAward(awardKey, targetId));
  },
  'nom-polarity': ({ polarity }) => setNomPolarity(polarity),
  'submit-nomination': () => {
    const form = readNominationForm();
    runAction(() => submitCustomNomination(form));
  },
  cosign: move(({ nomId }) => cosignNomination(nomId)),
  'cosign-all': move(({ nomId }) => cosignAll(nomId)),

  // Roster
  'sign-in': move(({ playerId }) => signIn(playerId)),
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
    ui.nextRoundName = el.value;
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
  'nom-player-select': updateAwardConfirm,
};

const ENTER_HANDLERS = {
  'signin-name-input': submitSignIn,
  'register-name-input': submitRegistration,
  'next-round-game-input': () => state.round.phase === PHASE.CLOSED && startRoundFromInput(),
};

function startRoundFromInput() {
  const name = byId('next-round-game-input')?.value;
  runAction(() => startNewRound(name));
}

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
    // Clicking anywhere except the menu button closes the player menu (a menu item still runs its action).
    if (!event.target.closest?.('#player-menu-button')) setPlayerMenu(false);
    // A click on a modal's backdrop (not its panel) closes it, unless the device still has to pick a player.
    if (event.target.hasAttribute?.('data-backdrop-close')) {
      if (!(event.target.id === 'auth-modal' && mustPickPlayer())) closeModal(event.target.id);
      return;
    }
    const el = event.target.closest('[data-action]');
    if (!el || el.matches(':disabled')) return;
    CLICK_ACTIONS[el.dataset.action]?.(el.dataset);
  });

  document.addEventListener('input', (event) => INPUT_HANDLERS[event.target.id]?.(event.target));
  document.addEventListener('change', (event) => CHANGE_HANDLERS[event.target.id]?.(event.target));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      setPlayerMenu(false);
      if (!(isModalOpen('auth-modal') && mustPickPlayer())) closeTopModal();
    }
    else if (event.key === 'Enter') ENTER_HANDLERS[event.target.id]?.(event.target);
  });
  document.addEventListener('error', onImageError, true); // error events don't bubble; capture them
}
