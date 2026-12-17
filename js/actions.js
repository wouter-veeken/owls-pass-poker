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
import { comeBack, noteAction, registerPlayer, signIn, signInByName, signOut, toggleAway } from './game/roster.js';
import { clearAll, fillBountyPreview, fillHandPreview, loadDemo } from './game/table.js';
import {
  clearWagerStaging, confirmCounterBet, counterBet, postBet, unstageCounterCard, unstageWagerCard,
} from './game/wagers.js';
import { PHASE } from './config.js';
import { session, state, ui } from './state.js';
import { runAction } from './sync.js';
import { getHumanPlayers, getCurrentPlayer, isInactive } from './selectors.js';
import { hideAuthErrors, mustPickPlayer, openAuthModal, renderAuthModal, showAuthError } from './ui/auth-modal.js';
import { byId, closeModal, closeTopModal, isModalOpen, openModal, toast } from './ui/dom.js';
import {
  flipInspectorCard, inspectCollectionCard, openBountyViewer, openCardCollection, openCardInspector, openLeaderboardModal,
  openPlayerAlbum,
} from './ui/modals.js';
import {
  openNominateModal, readNominationForm, selectAward, setNomPolarity, updateAwardConfirm, updateNomImagePreview,
} from './ui/nominate-modal.js';
import {
  closeMobileSheet, openCounter, openMobileSheet, openSlip, quickStake, slipForm, toggleCurseRider, togglePickedCard,
  updateCustomVerb, updateSlip,
} from './ui/mobile.js';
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
  if (!session.playerId || getHumanPlayers().length < 2) return toast('Register at least 2 players to nominate a friend!', 'warn');
  openNominateModal();
}

/**
 * A player's move, saved through runAction. It counts as action this round (see isInactive in selectors.js);
 * inactive players can't move until they press I'M BACK.
 */
const play = (fn) => runAction(() => {
  if (isInactive(getCurrentPlayer())) {
    toast('You’re inactive. Press I’M BACK first.', 'warn');
    return undefined;
  }
  noteAction();
  return fn();
});

/** A click handler that runs `fn(dataset)` as a player's move. */
const move = (fn) => (data) => play(() => fn(data));

/** A click handler for table tools and identity (sign-in, demo, clearing): saved, but not a player's move. */
const tableMove = (fn) => (data) => runAction(() => fn(data));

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
  'toggle-away': tableMove(toggleAway),
  'come-back': tableMove(comeBack),
  'sign-out': signOut,
  'open-auth': openAuthModal,
  'open-ranks': openLeaderboardModal,
  'open-bounty': openBountyViewer,
  'open-nominate': openNominate,
  'open-clear-all': () => openModal('clear-all-modal'),
  'close-modal': ({ modal }) => closeModal(modal),
  'load-demo': tableMove(loadDemo),
  'confirm-clear-all': tableMove(clearAll),

  // Cards & album
  'inspect-card': ({ cardId }) => openCardInspector(cardId),
  'flip-inspector': flipInspectorCard,
  'open-album': ({ playerId }) => openPlayerAlbum(playerId),
  'open-my-album': () => session.playerId && openPlayerAlbum(session.playerId),
  'open-collection': openCardCollection,
  'inspect-collection': ({ identity }) => inspectCollectionCard(identity),
  'bounty-filter': ({ filter }) => {
    ui.bountyFilter = filter;
    openBountyViewer();
  },
  'fill-bounty': tableMove(({ reopen }) => fillBountyPreview({ reopenViewer: reopen === 'true' })),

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
  'fill-hand': tableMove(fillHandPreview),

  // Round
  'toggle-ready': move(toggleReady),
  'lock-round': move(lockRound),
  'end-match': move(startVoting),
  'start-round': () => startRoundFrom('next-round-game-input'),

  // Wagers
  'post-bet': () => {
    const form = readBetForm();
    const cardIds = [...ui.wagerStagingCardIds];
    play(() => postBet(form, cardIds));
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
    play(() => nominateAward(awardKey, targetId));
  },
  'nom-polarity': ({ polarity }) => setNomPolarity(polarity),
  'submit-nomination': () => {
    const form = readNominationForm();
    play(() => submitCustomNomination(form));
  },
  cosign: move(({ nomId }) => cosignNomination(nomId)),
  'cosign-all': move(({ nomId }) => cosignAll(nomId)),

  // Roster
  'sign-in': tableMove(({ playerId }) => signIn(playerId)),
  'submit-sign-in': submitSignIn,
  'submit-registration': submitRegistration,
  'pick-avatar': ({ avatar }) => {
    ui.registerAvatarKey = avatar;
    renderAuthModal();
  },

  // Phone view (js/ui/mobile.js)
  'm-sheet': ({ sheet }) => openMobileSheet(sheet),
  'm-close-sheet': closeMobileSheet,
  'm-open-slip': openSlip,
  'm-slip-set': ({ field, value }) => updateSlip({ [field]: value }),
  'm-slip-step': ({ step }) => updateSlip({ step: Number(step) }),
  'm-place-step': ({ delta }) => updateSlip({ place: ui.slip.place + Number(delta) }),
  'm-quick-stake': ({ pts }) => quickStake(Number(pts)),
  'm-pick-card': ({ card }) => togglePickedCard(card),
  'm-place-bet': async () => {
    const form = slipForm(ui.slip);
    const cardIds = [...ui.slip.cards];
    if (await play(() => postBet(form, cardIds))) closeMobileSheet();
  },
  'm-counter': ({ betId }) => openCounter(betId),
  'm-toggle-curse': ({ card }) => toggleCurseRider(card),
  'm-lock-counter': async () => {
    const { betId, cards, curseId } = ui.counterDraft;
    if (await play(() => counterBet(betId, [...cards], curseId))) closeMobileSheet();
  },
  'm-start-round': () => startRoundFrom('m-next-round-input'),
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
  'm-next-round-input': (el) => {
    ui.nextRoundName = el.value;
  },
  'm-custom-verb': (el) => updateCustomVerb(el.value),
};

const syncBetForm = () => {
  syncBetTypeFields();
  renderWagerMat();
};

const CHANGE_HANDLERS = {
  'bet-type-select': syncBetForm,
  'bet-finish-select': syncBetForm,
  'bet-verb-select': syncBetForm,
  'bet-place-input': renderWagerMat,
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
  'next-round-game-input': () => state.round.phase === PHASE.CLOSED && startRoundFrom('next-round-game-input'),
  'm-next-round-input': () => state.round.phase === PHASE.CLOSED && startRoundFrom('m-next-round-input'),
};

function startRoundFrom(inputId) {
  const name = byId(inputId)?.value;
  play(() => startNewRound(name));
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
    // On the phone, choosing something from a sheet (an album, Nominate, …) closes the sheet first.
    const { action } = el.dataset;
    if (el.closest('.m-sheet') && !action.startsWith('m-') && action !== 'inspect-card') closeMobileSheet();
    CLICK_ACTIONS[el.dataset.action]?.(el.dataset);
  });

  document.addEventListener('input', (event) => INPUT_HANDLERS[event.target.id]?.(event.target));
  document.addEventListener('change', (event) => CHANGE_HANDLERS[event.target.id]?.(event.target));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      setPlayerMenu(false);
      if (ui.mobileSheet && !document.querySelector('.fixed.inset-0:not(.hidden)[role="dialog"], .fixed.inset-0:not(.hidden)[role="alertdialog"]')) {
        closeMobileSheet();
        return;
      }
      if (!(isModalOpen('auth-modal') && mustPickPlayer())) closeTopModal();
    }
    else if (event.key === 'Enter') ENTER_HANDLERS[event.target.id]?.(event.target);
  });
  document.addEventListener('error', onImageError, true); // error events don't bubble; capture them
}
