// Header (signed-in badge, presence), left rail (leaderboard, Bounty Pile),
// round header and the betting mat.

import { H2H_VERBS, PHASE, VOTE_URGENT_S } from '../config.js';
import { formatClock } from '../core/clock.js';
import { html } from '../core/html.js';
import { plural, sumPoints } from '../model.js';
import {
  getHumanPlayers, betSecondsLeft, getBountyCards, getCards, getCurrentPlayer, getPlayerPoints, getRankedPlayers, getReadyStatus, hasPlayerBet,
  isDuplicateRoundBet, voteSecondsLeft,
} from '../selectors.js';
import { session, state, ui } from '../state.js';
import { cardHTML, inspectableCard } from './card-view.js';
import { roundLivePanel } from './live.js';
import { byId } from './dom.js';
import { avatar, ptPill } from './fragments.js';

/* ---------- Header ---------- */

export function renderHeader() {
  const me = getCurrentPlayer();
  byId('signed-in-badge').innerHTML = me
    ? html`${avatar(me)}<span>${me.name}</span>${ptPill(`${getPlayerPoints(me.id)} PT`, 'text-[9px] px-1.5 py-0.5 hidden sm:inline')}`
    : html`<span class="font-display text-[10px]">SIGN IN</span>`;

  const online = Boolean(me?.active);
  const pill = byId('presence-pill');
  pill.disabled = !me;
  pill.classList.toggle('is-away', !online);
  pill.setAttribute('aria-pressed', String(Boolean(me) && !online));
  pill.title = !me
    ? 'Sign in first'
    : online
      ? 'You’re online. Click to step away: you won’t count toward the ready check or votes.'
      : 'You’re away. Click when you’re back.';
  byId('active-label').textContent = !me ? 'OFFLINE' : online ? 'ONLINE' : 'AWAY';
}

/* ---------- Left rail ---------- */

function renderLeaderboard() {
  const ranked = getRankedPlayers();
  byId('leaderboard-list').innerHTML = ranked.length === 0
    ? html`
      <div class="rounded-xl bg-[#f4ece0] border border-dashed border-sand p-3 text-center text-[11px] font-semibold text-ink-muted">
        No players yet.<br/>
        <button type="button" data-action="open-auth" class="underline font-bold text-ink mt-1">Register a player →</button>
      </div>`
    : html`${ranked.map((p, idx) => {
      const isMe = p.id === session.playerId;
      return html`
        <button type="button" data-action="open-album" data-player-id="${p.id}"
                class="w-full px-2.5 py-2 rounded-xl border-2 text-left flex items-center justify-between gap-1.5 transition ${isMe ? 'bg-paper border-ink shadow-hard-3' : 'bg-[#f4ece0] border-sand hover:border-ink hover:bg-paper'}">
          <div class="flex items-center gap-2 min-w-0">
            <span class="font-display text-[10px] text-rust-deep w-3.5">${idx + 1}</span>
            ${avatar(p)}
            <div class="min-w-0">
              <div class="text-xs font-bold text-ink truncate flex items-center gap-1">
                ${p.name}
                ${!p.active && html`<span class="text-[8px] font-display text-ink-faint">(Zzz)</span>`}
              </div>
            </div>
          </div>
          ${ptPill(`${getPlayerPoints(p.id)} PT`, 'text-[10px] px-1.5 py-0.5 shrink-0')}
        </button>`;
    })}`;
}

function renderBountyWidget() {
  const cards = getBountyCards();
  byId('bounty-count-badge').textContent = cards.length;
  byId('bounty-pile-summary').textContent = cards.length === 0
    ? 'Lost house bets stack here. Win vs. House to draft!'
    : `${plural(cards.length, 'card')} • ${sumPoints(cards)} PT up for grabs (click to browse)`;

  if (cards.length === 0) {
    byId('bounty-pile-stack').innerHTML = html`<div class="text-[11px] font-semibold text-ink-faint italic text-center">Empty pile</div>`;
    return;
  }

  // A few face-down slices suggest pile depth; the 3 most recent cards fan on top.
  const depth = Math.min(10, Math.floor(Math.max(0, cards.length - 3) / 4));
  const slices = Array.from({ length: depth }, (_, i) => html`
    <div class="absolute w-[78px] h-[108px] rounded-[7px] border-2 border-ink bg-rail"
         style="transform: translate(${-6 + (i % 2)}px, ${10 + (depth - i) * 2}px) rotate(${i % 2 === 0 ? -3 : 2}deg);"></div>`);
  const top = cards.slice(-3).map((c, i) => html`
    <div class="absolute transition group-hover:scale-105" style="transform: translate(${i * 4}px, ${-i * 4 - (depth > 0 ? 4 : 0)}px) rotate(${(i - 1) * 5}deg);">
      ${cardHTML(c, { size: 'xs', interactive: false })}
    </div>`);
  byId('bounty-pile-stack').innerHTML = html`${slices}${top}`;
}

export function renderLeftRail() {
  renderLeaderboard();
  renderBountyWidget();
}

/* ---------- Round header ---------- */

const PHASE_BADGE = {
  FRESH: { label: 'FRESH TABLE', cls: 'bg-rail' },
  [PHASE.OPEN]: { label: 'OPEN', cls: 'bg-sage' },
  [PHASE.LOCKED]: { label: 'LIVE MATCH', cls: 'bg-gold' },
  [PHASE.VOTING]: { label: 'RESOLVING', cls: 'bg-gold-light' },
  [PHASE.CLOSED]: { label: 'CLOSED', cls: 'bg-rail' },
};

const statusTag = (text, bg) => html`
  <span class="font-display text-[9.5px] px-2.5 py-1 rounded-lg ${bg} border-2 border-ink text-ink">${text}</span>`;

function roundHeaderContent(r) {
  const hasPlayers = getHumanPlayers().length > 0;
  if (r.number === 0 && r.phase === PHASE.CLOSED) {
    return {
      badge: PHASE_BADGE.FRESH,
      subtitle: hasPlayers
        ? 'Table ready — launch Round 1 from the panel below!'
        : 'Register players using Sign In / Register, then start Round 1 below.',
      controls: hasPlayers
        ? statusTag('READY TO START', 'bg-gold')
        : html`<button type="button" data-action="open-auth" class="px-btn px-3 py-1.5 rounded-xl bg-sage font-display text-[10px] text-ink">+ REGISTER PLAYER</button>`,
    };
  }

  switch (r.phase) {
    case PHASE.OPEN: {
      const { readyCount, needed } = getReadyStatus();
      const isMeReady = r.readyPlayerIds.includes(session.playerId);
      const isAway = getCurrentPlayer()?.active === false;
      const betLeft = betSecondsLeft();
      return {
        badge: PHASE_BADGE.OPEN,
        subtitle: betLeft === null
          ? `Bets open — the 2-minute betting clock starts at the first bet or ready-up (${readyCount}/${needed} ready to lock)`
          : `Bets open — 1 bet + 1 counter-bet per player (${readyCount}/${needed} ready to lock)`,
        controls: html`
          ${betLeft !== null && html`
            <span class="font-display text-[10px] px-2.5 py-1.5 rounded-xl border-2 border-ink bg-paper" title="Betting closes when this runs out">
              ⏱ <span data-countdown="bet">${formatClock(betLeft)}</span>
            </span>`}
          <button type="button" data-action="toggle-ready" ${isAway ? 'disabled' : ''} title="${isAway ? 'You’re away. Set yourself online to ready up.' : ''}"
                  class="px-btn px-2.5 py-1.5 rounded-xl font-display text-[10px] ${isMeReady ? 'bg-sage' : 'bg-paper'} text-ink">
            ${isMeReady ? '✓ READY' : 'READY UP'} (${readyCount}/${needed})
          </button>
          <button type="button" data-action="lock-round" class="px-btn px-2.5 py-1.5 rounded-xl bg-gold hover:bg-gold-dark font-display text-[10px] text-ink" title="Fast-forward 75% Ready Check">
            LOCK 75%
          </button>`,
      };
    }
    case PHASE.LOCKED:
      return {
        badge: PHASE_BADGE.LOCKED,
        subtitle: 'Round locked! Play the game, then click End Match to vote on bets.',
        controls: html`
          <button type="button" data-action="end-match" class="px-btn px-3 py-1.5 rounded-xl bg-clay hover:bg-[#d8945e] font-display text-[10px] text-ink">END MATCH → VOTE</button>`,
      };
    case PHASE.VOTING: {
      const secs = voteSecondsLeft();
      const urgent = secs <= VOTE_URGENT_S && secs > 0;
      return {
        badge: PHASE_BADGE.VOTING,
        subtitle: 'Vote on Podium winners & Yes/No bet questions at the bottom of the feed.',
        controls: html`
          <div class="flex items-center gap-2 px-3 py-1.5 rounded-xl border-[3px] border-ink shadow-hard-3 bg-clay text-ink ${urgent ? 'timer-urgent' : ''}" data-vote-timer-wrap>
            <span class="font-display text-[10px] uppercase tracking-wider opacity-85">VOTE TIMER</span>
            <span data-vote-timer class="font-display text-lg sm:text-xl leading-none font-bold">${secs}s</span>
          </div>`,
      };
    }
    default:
      return {
        badge: PHASE_BADGE.CLOSED,
        subtitle: `Round ${r.number} is closed — use the New Round panel at the bottom of the feed!`,
        controls: statusTag('✓ COMPLETE', 'bg-sage'),
      };
  }
}

export function renderRoundHeader() {
  const r = state.round;
  byId('round-number').textContent = r.number;
  byId('round-game-name').textContent = r.gameName || 'Ready for Round 1';

  const { badge, subtitle, controls } = roundHeaderContent(r);
  const badgeEl = byId('round-phase-badge');
  badgeEl.textContent = badge.label;
  badgeEl.className = `font-display text-[9px] px-2 py-0.5 rounded-md border-2 border-ink text-ink ${badge.cls}`;
  byId('round-subtitle').textContent = subtitle;
  byId('round-controls-area').innerHTML = controls;
}

/* ---------- Betting mat ---------- */

/** Current values of the bet form, as { type, targetA, targetB, verb, place }. */
export function readBetForm() {
  if (byId('bet-type-select').value === 'H2H') {
    const verb = byId('bet-verb-select').value;
    return {
      type: 'H2H',
      targetA: byId('bet-h2h-a').value,
      targetB: byId('bet-target-b').value,
      verb: verb === 'custom' ? byId('bet-h2h-verb').value.trim() : verb,
    };
  }
  const type = byId('bet-finish-select').value;
  return { type, targetA: byId('bet-target-a').value, place: type === 'PLACE' ? Number(byId('bet-place-input').value) : null };
}

/** Shows the fields for the chosen bet type (Finish or Head-to-head) and its options. */
export function syncBetTypeFields() {
  const isH2H = byId('bet-type-select').value === 'H2H';
  byId('bet-finish-fields').classList.toggle('hidden', isH2H);
  byId('bet-h2h-fields').classList.toggle('hidden', !isH2H);
  byId('bet-place-input').classList.toggle('hidden', byId('bet-finish-select').value !== 'PLACE');
  byId('bet-h2h-verb').classList.toggle('hidden', byId('bet-verb-select').value !== 'custom');
  if (isH2H && !byId('bet-h2h-a').value) byId('bet-h2h-a').value = byId('bet-target-a').value;
}

export function populateBetTargets(resetToCurrentPlayer = false) {
  const selA = byId('bet-target-a');
  const selH2HA = byId('bet-h2h-a');
  const selB = byId('bet-target-b');
  const hasPlayer = (id) => getHumanPlayers().some((p) => p.id === id);
  const prevA = resetToCurrentPlayer ? session.playerId : selA.value;
  const prevB = resetToCurrentPlayer ? '' : selB.value;

  const options = html`${getHumanPlayers().map((p) => html`<option value="${p.id}">${p.name}</option>`)}`;
  selA.innerHTML = options;
  selH2HA.innerHTML = options;
  selB.innerHTML = options;

  selA.value = hasPlayer(prevA) ? prevA : session.playerId;
  selH2HA.value = selA.value;
  const verbs = byId('bet-verb-select');
  if (!verbs.options.length) {
    verbs.innerHTML = html`${H2H_VERBS.map((v) => html`<option value="${v}">${v}</option>`)}<option value="custom">Your own…</option>`;
  }
  if (hasPlayer(prevB) && prevB !== selA.value) {
    selB.value = prevB;
  } else {
    const other = getHumanPlayers().find((p) => p.id !== selA.value);
    if (other) selB.value = other.id;
  }
  syncBetTypeFields();
}

const dropPlaceholder = (staged) => staged
  ? html`
    <div class="bet-card-placeholder flex flex-col items-center justify-center text-center p-1.5 shrink-0 opacity-75">
      <span class="font-display text-sm text-ink-warm">+</span>
      <span class="font-display text-[7.5px] text-ink-muted leading-tight">ADD MORE</span>
    </div>`
  : html`
    <div class="bet-card-placeholder flex flex-col items-center justify-center text-center p-1.5 shrink-0">
      <span class="w-6 h-6 rounded-md bg-gold border-2 border-ink font-display text-xs flex items-center justify-center mb-1">+</span>
      <span class="font-display text-[8px] text-ink-warm leading-tight">DROP CARD</span>
    </div>`;

/** The betting mat is shown only while the round is open and the current player hasn't bet yet. */
/** Rebuilds the "round in progress" panel only when it changes, so its animations don't restart. */
let livePanelHtml = '';
function renderLivePanel() {
  const panel = byId('round-live-panel');
  const live = state.round.phase === PHASE.LOCKED;
  panel.classList.toggle('hidden', !live);
  const next = live ? String(roundLivePanel()) : '';
  if (next !== livePanelHtml) {
    livePanelHtml = next;
    panel.innerHTML = next;
  }
}

export function renderWagerMat() {
  renderLivePanel();
  const canBet = state.round.phase === PHASE.OPEN && Boolean(getCurrentPlayer()) && !hasPlayerBet(session.playerId);
  byId('new-wager-mat').classList.toggle('hidden', !canBet);
  if (!canBet) return;

  const staged = getCards(ui.wagerStagingCardIds);
  const isDuplicate = isDuplicateRoundBet(readBetForm());

  byId('bet-duplicate-warning').classList.toggle('hidden', !isDuplicate);
  byId('staging-points-pill').textContent = `${sumPoints(staged)} PT`;
  byId('btn-clear-staging').classList.toggle('hidden', staged.length === 0);
  byId('wager-drop-empty-hint').classList.toggle('hidden', staged.length > 0);
  byId('staging-cards-area').innerHTML = html`
    ${staged.map((c) => html`
      <div class="relative animate-slap shrink-0 group">
        ${inspectableCard(c, { size: 'xs' }, '')}
        <button type="button" data-action="unstage-wager" data-card-id="${c.id}" title="Return card to hand" aria-label="Return ${c.title} to hand"
                class="absolute -top-1.5 -right-1.5 z-20 w-5 h-5 rounded-full bg-clay hover:bg-clay-burnt border-2 border-ink font-display text-[9px] text-ink flex items-center justify-center shadow-hard-1">✕</button>
      </div>`)}
    ${dropPlaceholder(staged.length > 0)}`;
  byId('btn-place-wager').disabled = staged.length === 0 || isDuplicate;
}
