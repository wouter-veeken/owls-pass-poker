// Phone view (narrower than 768 px), for betting, countering and voting quickly on the side.
// The round, its bets and the clock fill the screen. Hand, ranks, the Bounty Pile and everything else sit
// behind the bottom bar. The bet slip, the counter-bet and those panels open as full-screen sheets.

import { BET_TYPES, H2H_VERBS, MIN_EXACT_PLACE, PHASE, VOTE_URGENT_S, ordinal } from '../config.js';
import { formatClock } from '../core/clock.js';
import { html, raw } from '../core/html.js';
import { ghostSprite, getCardArt } from '../data/art.js';
import { isCurseCard, suggestNextRoundName } from '../model.js';
import {
  isGhost, getHumanPlayers, betSecondsLeft, canCounterBet, countBetVotes, countPodiumVotes, getActivePodiumPositions, getBet, getBountyCards, getCard,
  getClaimedPodiumPlayerIds, getCurrentPlayer, getMyBet, getNomination, getNominationQuorum, getPlayableHand, getPlayer,
  getPlayerPoints, getRankedPlayers, getReadyStatus, getResolution, hasPlayerBet, hasPlayerCountered, isDuplicateRoundBet,
  isInactive, isPodiumDerivedBet, playerName, voteSecondsLeft,
} from '../selectors.js';
import { session, state, ui } from '../state.js';
import { inspectableCard } from './card-view.js';
import { roundLivePanel } from './live.js';
import { byId } from './dom.js';
import { avatar, OUTCOME_CLASS, OUTCOME_LABEL } from './fragments.js';

export const mobileQuery = window.matchMedia('(max-width: 767px)');

/* ---------- Small pieces ---------- */

const bigAvatar = (player, size = 'w-5 h-5') => html`<span class="inline-block ${size} shrink-0 [&>svg]:w-full [&>svg]:h-full">${avatar(player)}</span>`;

const thumb = (card) => html`
  <span class="m-thumb inline-block w-9 h-6 rounded border border-ink overflow-hidden shrink-0 ${isCurseCard(card) ? 'bg-ash' : 'bg-paper'}">
    ${getCardArt(card.artKey, isCurseCard(card) ? 'curse_skull' : 'bank_mint')}
  </span>`;

const cardIcon = (card) => (isCurseCard(card) ? '☠ ' : card.isLegendary ? '👑 ' : card.isHolo ? '✦ ' : card.memory ? '✧ ' : '');

/** A card as a full-width row. `pick` makes it a toggle for the bet slip or counter-bet. */
function cardTile(card, { pick = false, selected = false, disabled = false } = {}) {
  const action = pick ? html`data-action="m-pick-card" data-card="${card.id}"` : html`data-action="inspect-card" data-card-id="${card.id}"`;
  return html`
    <button type="button" ${action} ${disabled ? 'disabled' : ''}
            class="w-full flex items-center gap-2 p-2 rounded-xl border-2 border-ink bg-paper text-left ${selected ? 'm-tile-selected' : ''} ${disabled ? 'opacity-40' : ''}">
      ${thumb(card)}
      <span class="flex-1 min-w-0 text-[13px] font-bold truncate">${cardIcon(card)}${card.title}</span>
      <span class="font-display text-[12px] px-1.5 rounded border border-ink ${isCurseCard(card) ? 'bg-rust text-paper' : 'bg-gold'}">${card.points}</span>
      ${pick && html`<span class="w-5 text-center text-forest font-bold">${selected ? '✓' : ''}</span>`}
    </button>`;
}

const sectionTitle = (text, extra = '') => html`
  <div class="pt-1 flex items-center justify-between"><span class="font-display text-[11px] text-ink-muted">${text}</span>${extra}</div>`;

const bigButton = (label, action, cls, attrs = '') => html`
  <button type="button" data-action="${action}" ${raw(attrs)} class="w-full px-btn py-3 rounded-xl font-display text-[15px] ${cls}">${label}</button>`;

/* ---------- Top: round, clock and the main round action ---------- */

function clockBox(title, seconds, mode) {
  const urgent = seconds !== null && seconds <= VOTE_URGENT_S;
  return html`
    <div class="shrink-0 text-right">
      <div class="font-display text-[9px] text-ink-muted">${title}</div>
      <div ${mode ? html`data-countdown="${mode}"` : ''} class="font-display text-2xl leading-none ${urgent ? 'text-rust' : 'text-ink'}">${seconds === null ? '2:00' : formatClock(seconds)}</div>
    </div>`;
}

function roundAction() {
  const r = state.round;
  const me = getCurrentPlayer();
  if (r.phase === PHASE.OPEN) {
    const { readyCount, needed } = getReadyStatus();
    const isReady = r.readyPlayerIds.includes(session.playerId);
    const away = me && !me.active;
    return html`
      <div class="mt-2.5 flex items-center gap-2">
        <div class="flex-1 h-2 rounded-full bg-rail border border-ink overflow-hidden"><div class="h-full bg-sage" style="width:${Math.min(100, (readyCount / needed) * 100)}%"></div></div>
        <span class="text-[11px] font-bold text-ink-soft">${readyCount}/${needed} ready to lock</span>
      </div>
      ${bigButton(away ? 'YOU’RE AWAY' : isReady ? '✓ I’M READY (TAP TO UNDO)' : 'I’M READY', 'toggle-ready', `mt-2 ${isReady ? 'bg-sage' : 'bg-paper'}`, away || !me ? 'disabled' : '')}
      ${betSecondsLeft() === null && html`<p class="mt-1.5 text-[11px] font-semibold text-ink-muted text-center">The 2-minute betting clock starts at the first bet or ready-up.</p>`}`;
  }
  if (r.phase === PHASE.LOCKED) return html`<div class="mt-2.5">${roundLivePanel({ compact: true })}</div>`;
  if (r.phase === PHASE.VOTING) return html`<p class="mt-2 text-[11px] font-bold text-ink-soft">Vote before time runs out. The most votes wins.</p>`;
  if (getHumanPlayers().length === 0) return html`<div class="mt-2.5">${bigButton('+ REGISTER A PLAYER', 'open-auth', 'bg-sage')}</div>`;
  const nextNum = r.number + 1;
  const name = ui.nextRoundName ?? (state.nextRoundDraftName || suggestNextRoundName(r.gameName, nextNum));
  return html`
    <div class="mt-2.5 space-y-2">
      <input id="m-next-round-input" type="text" value="${name}" aria-label="Name for round ${nextNum}"
             class="w-full rounded-xl bg-cream border-2 border-ink px-3 py-2.5 text-[14px] font-bold text-ink" />
      ${bigButton(`+ START ROUND ${nextNum}`, 'm-start-round', 'bg-sage')}
    </div>`;
}

function statusBar() {
  const r = state.round;
  let clock;
  if (r.phase === PHASE.OPEN) clock = betSecondsLeft() === null ? clockBox('BETTING CLOCK', null) : clockBox('BETTING CLOSES IN', betSecondsLeft(), 'bet');
  else if (r.phase === PHASE.VOTING) clock = clockBox('VOTING ENDS IN', voteSecondsLeft(), 'vote');
  else clock = html`<span class="shrink-0 font-display text-[10px] px-2 py-1 rounded-lg border-2 border-ink ${r.phase === PHASE.LOCKED ? 'bg-gold' : 'bg-rail'}">${r.phase === PHASE.LOCKED ? 'MATCH LIVE' : r.number === 0 ? 'FRESH TABLE' : 'ROUND OVER'}</span>`;
  return html`
    <div class="shrink-0 bg-parchment border-b-[3px] border-ink px-3 pt-3 pb-2.5">
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="font-display text-[10px] text-ink-muted">${r.number ? `ROUND ${r.number}` : 'OWL’S PASS POKER'}</div>
          <div class="font-display text-sm text-ink truncate">${r.gameName || 'Ready for Round 1'}</div>
        </div>
        ${clock}
      </div>
      ${roundAction()}
    </div>`;
}

/* ---------- Main area ---------- */

/** A bet's staked cards as small chips; anyone can tap one to see the full card. */
const stakeChips = (cardIds) => html`
  <div class="flex flex-wrap gap-1">${cardIds.map(getCard).filter(Boolean).map((c) => html`
    <button type="button" data-action="inspect-card" data-card-id="${c.id}"
            class="inline-flex items-center gap-1 max-w-full rounded-lg border border-ink/40 bg-paper/80 pl-0.5 pr-1.5 py-0.5 text-[11px] font-semibold text-ink-soft">
      ${thumb(c)}<span class="truncate">${c.title} (${c.points})</span>
    </button>`)}
  </div>`;

const GHOST_MOTES = raw(`<div class="ghost-motes" aria-hidden="true">${'<span></span>'.repeat(8)}</div>`);
const animatedGhostBets = new Set(); // each ghost bet materializes once per device

/** The Ghost of Xaverius's bet on the phone. Anyone can tap his card to see it in full. */
function ghostBetCard(bet) {
  const stake = bet.stakedCardIds.map(getCard).filter(Boolean);
  const titles = stake.map((c) => `${c.title} (${c.points} PT)`).join(', ');
  const enter = animatedGhostBets.has(bet.id) ? '' : 'ghost-materialize';
  animatedGhostBets.add(bet.id);
  let footer;
  if (bet.settled) {
    footer = html`<span class="font-display text-[11px] px-2 py-0.5 rounded-md border-2 border-ink ${OUTCOME_CLASS[bet.outcome] ?? ''}">${OUTCOME_LABEL[bet.outcome] ?? bet.outcome}</span>`;
  } else if (bet.counter) {
    const challenger = getPlayer(bet.counter.challengerId);
    footer = html`<div class="ghost-text flex items-center gap-1.5">⚔ 1v1 with ${bigAvatar(challenger, 'w-4 h-4')} ${challenger?.name} · pot ${bet.points + bet.counter.points} PT</div>`;
  } else if (canCounterBet(bet)) {
    footer = html`<button type="button" data-action="m-counter" data-bet-id="${bet.id}" class="ghost-btn w-full">⚔ COUNTER THE GHOST · ${bet.points} PT</button>`;
  } else {
    footer = html`<div class="ghost-text">${state.round.phase === PHASE.OPEN ? 'Against the house' : 'Nobody countered him.'}</div>`;
  }
  return html`
    <div class="ghost-bet p-3 ${enter}">
      ${GHOST_MOTES}
      <div class="relative z-[2] flex items-center gap-2.5">
        ${ghostSprite(3)}
        <div class="min-w-0">
          <div class="ghost-kicker">${bet.ghostReveal ? 'A MEMORY SURFACES' : 'THE GHOST RETURNS'}</div>
          <div class="ghost-name text-[14px]">The Ghost of Xaverius bets:</div>
        </div>
      </div>
      <div class="relative z-[2] mt-2 flex items-center gap-3">
        ${stake.map((c) => inspectableCard(c, { size: 'sm' }, ''))}
        <div class="min-w-0">
          <div class="ghost-label text-[17px]">${bet.label}</div>
          <div class="ghost-text mt-1">Stakes ${titles}. Win the 1v1 and it’s yours.</div>
        </div>
      </div>
      <div class="relative z-[2] mt-3">${footer}</div>
    </div>`;
}

function betCard(bet) {
  if (isGhost(getPlayer(bet.bettorId))) return ghostBetCard(bet);
  const mine = bet.bettorId === session.playerId;
  const bettor = getPlayer(bet.bettorId);
  let footer;
  if (bet.settled) {
    footer = html`<span class="font-display text-[11px] px-2 py-0.5 rounded-md border-2 border-ink ${OUTCOME_CLASS[bet.outcome] ?? ''}">${OUTCOME_LABEL[bet.outcome] ?? bet.outcome}</span>`;
  } else if (bet.counter) {
    const challenger = getPlayer(bet.counter.challengerId);
    footer = html`<div class="flex items-center gap-1.5 text-[12px] font-bold text-rust-deep">⚔ 1v1: ${bettor?.name} vs ${bigAvatar(challenger, 'w-4 h-4')} ${challenger?.name} · pot ${bet.points + bet.counter.points} PT</div>`;
  } else if (canCounterBet(bet)) {
    footer = html`<button type="button" data-action="m-counter" data-bet-id="${bet.id}" class="w-full px-btn py-2.5 rounded-xl bg-clay font-display text-[13px]">⚔ COUNTER · ${bet.points} PT</button>`;
  } else {
    footer = html`<div class="text-[12px] font-bold text-ink-muted">Against the house${mine ? ' · nobody has countered yet' : ''}</div>`;
  }
  return html`
    <div class="rounded-2xl border-2 border-ink ${mine ? 'bg-sage-pale' : 'bg-paper'} shadow-hard-2 p-3">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5 text-[11px] font-bold text-ink-muted">${bigAvatar(bettor, 'w-4 h-4')} ${mine ? 'You bet:' : `${bettor?.name ?? 'Player'} bets:`}</div>
          <div class="font-display text-[15px] leading-snug text-ink mt-0.5">${bet.label}</div>
          <div class="mt-1">${stakeChips(bet.stakedCardIds)}</div>
        </div>
        <span class="shrink-0 font-display text-sm px-2 py-0.5 rounded-lg bg-gold border-2 border-ink">${bet.points} PT</span>
      </div>
      <div class="mt-2.5">${footer}</div>
    </div>`;
}

function openNominations() {
  const open = state.nominations.filter((n) => n.cosigners.length < getNominationQuorum(n));
  if (open.length === 0) return '';
  const me = session.playerId;
  return html`
    ${sectionTitle(`OPEN NOMINATIONS · ${open.length}`)}
    ${open.map((nom) => {
      const signed = nom.cosigners.includes(me);
      const forMe = nom.targetId === me;
      return html`
        <div class="rounded-xl border-2 ${nom.isCursed ? 'border-ember bg-[#3b211b] text-paper' : 'border-ink bg-gold-light'} p-2.5 flex items-center gap-2">
          <div class="min-w-0 flex-1">
            <div class="font-display text-[13px] truncate">${nom.isCursed ? '☠ ' : '👑 '}${nom.title}</div>
            <div class="text-[11px] font-semibold opacity-80">for ${playerName(nom.targetId)} · ${nom.cosigners.length}/${getNominationQuorum(nom)} co-signs</div>
          </div>
          <button type="button" data-action="cosign" data-nom-id="${nom.id}" ${signed || forMe ? 'disabled' : ''}
                  class="px-btn px-2.5 py-2 rounded-lg bg-sage font-display text-[11px] text-ink shrink-0">${forMe ? 'FOR YOU' : signed ? '✓ SIGNED' : 'CO-SIGN'}</button>
        </div>`;
    })}`;
}

function activityText(evt) {
  if (evt.kind === 'ROUND_START') return html`Round ${evt.roundNum} started: <strong>${evt.gameName}</strong>`;
  if (evt.kind === 'ROUND_END') return html`Round ${evt.roundNum} is over`;
  if (evt.kind === 'RESOLUTION') return html`Round ${evt.roundNum}: time to vote`;
  if (evt.kind === 'BET') {
    const bet = getBet(evt.betId);
    return bet ? html`<strong>${playerName(bet.bettorId)}</strong> bet ${bet.points} PT: ${bet.label}` : '';
  }
  if (evt.kind === 'NOMINATION') {
    const nom = getNomination(evt.nomId);
    return nom ? html`<strong>${playerName(nom.nominatorId)}</strong> nominated <strong>${playerName(nom.targetId)}</strong> for “${nom.title}”` : '';
  }
  const actor = evt.actorId ? getPlayer(evt.actorId) : null;
  return html`${actor && html`<strong>${actor.name}</strong> `}${raw(evt.text)}`; // LOG text is trusted markup from the game
}

function latestLine() {
  const last = [...state.feedEvents].reverse().find((e) => activityText(e));
  if (!last) return '';
  return html`
    <div class="rounded-xl border border-dashed border-sand px-3 py-2 text-[11px] font-semibold text-ink-muted">
      Latest: ${activityText(last)} · <button type="button" class="underline" data-action="m-sheet" data-sheet="activity">all activity</button>
    </div>`;
}

function ballot() {
  const r = state.round;
  const res = getResolution(r.number);
  if (!res) return '';
  const me = session.playerId;
  const claimed = getClaimedPodiumPlayerIds(res);
  const podium = getActivePodiumPositions().map((pos) => {
    const slot = res.podium.slots[pos.key];
    const header = html`<div class="flex items-center justify-between mb-2"><span class="font-display text-[13px]">${pos.medal} Who finished ${ordinal(pos.pts === 3 ? 1 : pos.pts === 2 ? 2 : 3)}?</span><span class="font-display text-[10px] px-1.5 rounded bg-gold border border-ink">+${pos.pts} PT</span></div>`;
    if (slot.settled) {
      const winner = slot.winnerId !== 'VOID' ? getPlayer(slot.winnerId) : null;
      return html`<div class="rounded-2xl border-2 border-ink bg-sage-pale p-3">${header}
        <div class="text-[14px] font-bold">${winner ? html`${bigAvatar(winner)} ${winner.name}` : 'Tie: nobody gets this place'}</div></div>`;
    }
    const tallies = countPodiumVotes(slot);
    return html`
      <div class="rounded-2xl border-2 border-ink bg-paper shadow-hard-2 p-3">${header}
        <div class="flex flex-wrap gap-1.5">
          ${getHumanPlayers().filter((p) => !isInactive(p)).map((p) => {
            const taken = claimed.includes(p.id);
            const count = tallies[p.id] || 0;
            return html`
              <button type="button" data-action="podium-vote" data-round="${r.number}" data-pos="${pos.key}" data-player-id="${p.id}" ${taken ? 'disabled' : ''}
                      class="px-btn px-2.5 py-2 rounded-xl text-[13px] font-bold flex items-center gap-1.5 ${slot.votes?.[me] === p.id ? 'bg-sage' : 'bg-paper'}">
                ${bigAvatar(p)} ${p.name}${count > 0 && html` <span class="font-display text-[10px] px-1 rounded bg-gold border border-ink">${count}</span>`}
              </button>`;
          })}
        </div>
      </div>`;
  });
  const bets = (res.betIds || []).map(getBet).filter(Boolean);
  const questions = bets.filter((b) => !isPodiumDerivedBet(b)).map((bet) => {
    const type = BET_TYPES[bet.type];
    const question = type ? type.question(playerName(bet.targetA), playerName(bet.targetB), bet.verb, bet.place) : bet.label;
    const sub = `${playerName(bet.bettorId)}’s ${bet.points} PT bet${bet.counter ? ` · 1v1 with ${playerName(bet.counter.challengerId)}` : ''}`;
    if (bet.settled) {
      return html`<div class="rounded-2xl border-2 border-ink bg-rail/60 p-3 flex items-center justify-between gap-2">
        <div class="min-w-0"><div class="font-display text-[13px] line-through decoration-ink-faint/60">${question}</div><div class="text-[11px] font-semibold text-ink-muted">${sub}</div></div>
        <span class="font-display text-[11px] px-2 py-0.5 rounded-md border-2 border-ink ${OUTCOME_CLASS[bet.outcome] ?? ''}">${OUTCOME_LABEL[bet.outcome]}</span></div>`;
    }
    const { yes, no } = countBetVotes(bet);
    const myVote = bet.votes?.[me];
    return html`
      <div class="rounded-2xl border-2 border-ink bg-paper shadow-hard-2 p-3">
        <div class="font-display text-[14px] leading-snug">${question}</div>
        <div class="text-[11px] font-semibold text-ink-muted mb-2">${sub}</div>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" data-action="bet-vote" data-bet-id="${bet.id}" data-choice="YES" class="px-btn py-3 rounded-xl font-display text-[14px] ${myVote === 'YES' ? 'bg-sage-dark' : 'bg-sage-pale'}">YES${yes ? ` · ${yes}` : ''}</button>
          <button type="button" data-action="bet-vote" data-bet-id="${bet.id}" data-choice="NO" class="px-btn py-3 rounded-xl font-display text-[14px] ${myVote === 'NO' ? 'bg-clay-burnt text-paper' : 'bg-clay-pale'}">NO${no ? ` · ${no}` : ''}</button>
        </div>
      </div>`;
  });
  const fromPodium = bets.filter(isPodiumDerivedBet).length;
  return html`${podium}${questions}${fromPodium > 0 && html`<p class="text-[11px] font-semibold text-ink-muted text-center">${fromPodium} bet${fromPodium === 1 ? '' : 's'} settle from the podium vote above.</p>`}`;
}

function mainView() {
  const r = state.round;
  const me = getCurrentPlayer();
  let content;
  if (r.phase === PHASE.VOTING) {
    content = ballot();
  } else if (r.number === 0) {
    content = html`<div class="rounded-2xl border-2 border-dashed border-sand bg-oat p-5 text-center text-[13px] font-semibold text-ink-muted">
      ${getHumanPlayers().length ? 'Name the first round above and start it when everyone’s ready.' : 'Register your crew to get started.'}</div>`;
  } else {
    const myBet = getMyBet();
    const others = r.bets.filter((b) => b.bettorId !== session.playerId);
    const canBet = r.phase === PHASE.OPEN && me && !hasPlayerBet(me.id);
    content = html`
      ${myBet ? betCard(myBet) : canBet && html`
        <button type="button" data-action="m-open-slip" class="w-full px-btn py-4 rounded-2xl bg-sage font-display text-base">+ PLACE YOUR BET</button>
        <p class="-mt-1 text-center text-[11px] font-semibold text-ink-muted">One bet and one counter-bet per round. Bets are final.</p>`}
      ${sectionTitle(`THIS ROUND · ${r.bets.length} BET${r.bets.length === 1 ? '' : 'S'}`, me && hasPlayerCountered(me.id) ? html`<span class="text-[11px] font-bold text-forest">✓ You countered</span>` : '')}
      ${others.length ? others.map(betCard) : html`<p class="text-[12px] font-semibold text-ink-muted">${r.phase === PHASE.OPEN ? 'No bets from others yet.' : 'Nobody else bet this round.'}</p>`}`;
  }
  return html`
    <div class="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-3" data-keep-scroll="main">
      ${content}
      ${openNominations()}
      ${latestLine()}
    </div>`;
}

function bottomBar() {
  const me = getCurrentPlayer();
  const rank = me ? getRankedPlayers().findIndex((p) => p.id === me.id) + 1 : 0;
  const item = (sheet, icon, label, sub) => html`
    <button type="button" class="flex-1 py-2 flex flex-col items-center gap-0.5" data-action="m-sheet" data-sheet="${sheet}">
      <span class="text-base leading-none">${icon}</span>
      <span class="font-display text-[9px] text-ink">${label}</span>
      <span class="text-[9px] font-bold text-ink-muted">${sub}</span>
    </button>`;
  return html`
    <div class="shrink-0 border-t-[3px] border-ink bg-parchment flex divide-x-2 divide-ink/15">
      ${item('hand', '🂠', 'HAND', me ? `${getPlayableHand(me.id).length} cards` : '—')}
      ${item('ranks', '★', 'RANKS', me ? `#${rank} · ${getPlayerPoints(me.id)} PT` : '—')}
      ${item('bounty', '💰', 'BOUNTY', `${getBountyCards().length} cards`)}
      ${item('more', '☰', 'MORE', 'nominate…')}
    </div>`;
}

/* ---------- Sheets ---------- */

/** The round clock to keep in view on a sheet, if one is running. */
function runningClock() {
  if (state.round.phase === PHASE.OPEN && betSecondsLeft() !== null) return { label: 'BETTING CLOSES IN', seconds: betSecondsLeft(), mode: 'bet' };
  if (state.round.phase === PHASE.VOTING) return { label: 'VOTING ENDS IN', seconds: voteSecondsLeft(), mode: 'vote' };
  return null;
}

const backButton = (step) => html`
  <button type="button" data-action="m-slip-step" data-step="${step}" aria-label="Back" class="px-btn w-11 h-11 shrink-0 rounded-xl bg-paper font-display text-[15px]">←</button>`;

const primaryButton = (label, action, { disabled = false, cls = 'bg-sage', attrs = '' } = {}) => html`
  <button type="button" data-action="${action}" ${disabled ? 'disabled' : ''} ${raw(attrs)}
          class="px-btn shrink-0 px-3 py-2.5 rounded-xl font-display text-[12px] ${cls}">${label}</button>`;

/**
 * A sheet covering the whole phone view. The strip at the top keeps the round clock in view, and the
 * step's buttons sit right under it: some phone browsers lay their own controls over the bottom of
 * the page. The extra space at the end lets every row scroll out from under those controls.
 */
function sheetFrame(key, title, body, { back = '', primary = '' } = {}) {
  const enter = ui.mobileSheetAnimate ? 'm-sheet-enter' : '';
  ui.mobileSheetAnimate = false;
  const r = state.round;
  const clock = runningClock();
  return html`
    <div class="m-sheet ${enter}" role="dialog" aria-modal="true" aria-label="${title}">
      <div class="shrink-0 bg-parchment border-b-[3px] border-ink px-3 py-2 flex items-center gap-3">
        <div class="min-w-0 flex-1">
          <div class="font-display text-[9px] text-ink-muted">${r.number ? `ROUND ${r.number}` : 'OWL’S PASS POKER'}${clock ? ` · ${clock.label}` : ''}</div>
          <div class="font-display text-[12px] text-ink truncate">${r.gameName || 'Ready for Round 1'}</div>
        </div>
        ${clock && html`<div data-countdown="${clock.mode}" class="font-display text-2xl leading-none ${clock.seconds <= VOTE_URGENT_S ? 'text-rust' : 'text-ink'}">${formatClock(clock.seconds)}</div>`}
        <button type="button" data-action="m-close-sheet" aria-label="Close" class="px-btn w-9 h-9 shrink-0 rounded-full bg-clay font-display text-xs">✕</button>
      </div>
      <div class="shrink-0 px-3 py-2 flex items-center gap-2 border-b-2 border-ink/15 bg-paper min-h-[3.5rem]">
        ${back}
        <span class="flex-1 min-w-0 font-display text-[13px] leading-tight">${title}</span>
        ${primary}
      </div>
      <div class="flex-1 min-h-0 overflow-y-auto px-4 pt-3 pb-40 space-y-3" data-keep-scroll="${key}">${body}</div>
    </div>`;
}

/** The bet as the game will record it. */
export function slipForm(slip) {
  if (slip.kind === 'H2H') {
    return { type: 'H2H', targetA: slip.a, targetB: slip.b, verb: slip.verb === 'custom' ? slip.customVerb.trim() : slip.verb };
  }
  return { type: slip.finish, targetA: slip.who, place: slip.finish === 'PLACE' ? slip.place : null };
}

function slipLabel(slip) {
  const form = slipForm(slip);
  return BET_TYPES[form.type].label(playerName(form.targetA), playerName(form.targetB), form.verb || '…', form.place);
}

/** Why the call (step 1) can't be used yet, or '' if it's fine. */
function slipProblem(slip) {
  const form = slipForm(slip);
  if (form.type === 'H2H' && form.targetA === form.targetB) return 'Pick two different players.';
  if (form.type === 'H2H' && !form.verb) return 'Type your verb.';
  if (isDuplicateRoundBet(form)) return 'Someone’s already betting this!';
  return '';
}

const slipSteps = (step) => html`<div class="flex gap-1.5">${[1, 2, 3].map((n) => html`<div class="flex-1 h-1.5 rounded-full ${n <= step ? 'bg-forest' : 'bg-rail'}"></div>`)}</div>`;

function slipSheet() {
  const s = ui.slip;
  const heading = (t) => html`<div class="font-display text-[11px] text-ink-muted pt-1">${t}</div>`;
  const option = (field, value, text) => html`<button type="button" data-action="m-slip-set" data-field="${field}" data-value="${value}" class="px-btn py-2.5 rounded-xl font-display text-[12px] ${s[field] === value ? 'bg-sage' : 'bg-paper'}">${text}</button>`;
  const players = (field, excluded) => html`<div class="flex flex-wrap gap-1.5">${getHumanPlayers().map((p) => html`
    <button type="button" data-action="m-slip-set" data-field="${field}" data-value="${p.id}" ${p.id === excluded ? 'disabled' : ''}
            class="px-btn px-2.5 py-2 rounded-xl text-[13px] font-bold flex items-center gap-1.5 ${s[field] === p.id ? 'bg-sage' : 'bg-paper'}">${bigAvatar(p)} ${p.name}</button>`)}</div>`;
  const label = slipLabel(s);

  if (s.step === 1) {
    const problem = slipProblem(s);
    const finish = html`
      ${heading('WHO?')}${players('who')}
      ${heading('FINISHES')}
      <div class="grid grid-cols-3 gap-2">${option('finish', 'WINNER', '1st')}${option('finish', 'LAST', 'Last')}${option('finish', 'PLACE', 'Exact place')}</div>
      ${s.finish === 'PLACE' && html`
        <div class="flex items-center justify-center gap-3 pt-1">
          <button type="button" data-action="m-place-step" data-delta="-1" ${s.place <= MIN_EXACT_PLACE ? 'disabled' : ''} aria-label="Earlier place" class="px-btn w-12 h-12 rounded-xl bg-paper font-display text-lg">−</button>
          <span class="font-display text-2xl w-16 text-center">${ordinal(s.place)}</span>
          <button type="button" data-action="m-place-step" data-delta="1" aria-label="Later place" class="px-btn w-12 h-12 rounded-xl bg-paper font-display text-lg">+</button>
        </div>
        <p class="text-[11px] font-semibold text-ink-muted text-center">Call the exact place right for a +2 PT bonus.</p>`}`;
    const h2h = html`
      ${heading('WHO?')}${players('a', s.b)}
      ${heading('VERB')}
      <div class="flex flex-wrap gap-1.5">${[...H2H_VERBS, 'custom'].map((v) => html`
        <button type="button" data-action="m-slip-set" data-field="verb" data-value="${v}" class="px-btn px-3 py-2 rounded-xl font-display text-[12px] ${s.verb === v ? 'bg-sage' : 'bg-paper'}">${v === 'custom' ? '✎ Your own' : v}</button>`)}</div>
      ${s.verb === 'custom' && html`<input id="m-custom-verb" type="text" maxlength="18" placeholder="e.g. narrowly beats" value="${s.customVerb}" aria-label="Your own verb"
                                         class="w-full rounded-xl bg-cream border-2 border-ink px-3 py-2.5 text-[14px] font-bold text-ink" />`}
      ${heading('WHOM?')}${players('b', s.a)}`;
    return sheetFrame('slip-1', '1 · YOUR CALL', html`${slipSteps(1)}
      <div class="grid grid-cols-2 gap-2">${option('kind', 'FINISH', 'Finish')}${option('kind', 'H2H', 'Head-to-head')}</div>
      ${s.kind === 'FINISH' ? finish : h2h}
      <div class="rounded-xl bg-parchment border-2 border-ink px-3 py-2 text-[13px] font-bold" data-slip-label>${label}</div>
      <div class="text-[12px] font-bold text-rust ${problem ? '' : 'hidden'}" data-slip-problem>${problem}</div>`,
      { primary: primaryButton('NEXT →', 'm-slip-step', { disabled: Boolean(problem), attrs: 'data-step="2" data-slip-next' }) });
  }

  const hand = getPlayableHand(session.playerId);
  const chosen = s.cards.map(getCard).filter(Boolean);
  const total = chosen.reduce((sum, c) => sum + c.points, 0);
  if (s.step === 2) {
    return sheetFrame('slip-2', '2 · YOUR STAKE', html`${slipSteps(2)}
      <div class="rounded-xl bg-parchment border-2 border-ink px-3 py-2 text-[13px] font-bold">${label}</div>
      <div class="flex items-center gap-1.5"><span class="text-[11px] font-bold text-ink-muted">Quick pick:</span>
        ${[1, 2, 3].map((n) => html`<button type="button" data-action="m-quick-stake" data-pts="${n}" class="px-btn px-3 py-1.5 rounded-lg bg-paper font-display text-[12px]">${n} PT</button>`)}</div>
      <div class="space-y-1.5">${hand.map((c) => cardTile(c, { pick: true, selected: s.cards.includes(c.id), disabled: isCurseCard(c) }))}</div>
      ${hand.some(isCurseCard) && html`<p class="text-[11px] font-semibold text-ink-muted">☠ Curses can only ride along on counter-bets.</p>`}`,
      { back: backButton(1), primary: primaryButton(`NEXT · ${total} PT →`, 'm-slip-step', { disabled: total <= 0, attrs: 'data-step="3"' }) });
  }

  const exact = s.kind === 'FINISH' && s.finish === 'PLACE';
  return sheetFrame('slip-3', '3 · CHECK', html`${slipSteps(3)}
    <div class="rounded-2xl border-[3px] border-ink bg-paper shadow-hard-3 p-3 space-y-2">
      <div class="font-display text-[17px] leading-snug">${label}</div>
      <div class="text-[13px] font-bold">Stake: ${total} PT</div>
      <div class="space-y-1">${chosen.map((c) => html`<div class="flex items-center gap-2 text-[12px] font-semibold">${thumb(c)} ${c.title} (${c.points})</div>`)}</div>
      ${chosen.filter((c) => c.effect).map((c) => html`<div class="text-[12px] font-semibold leading-snug">✨ <strong>${c.title}:</strong> ${c.effect}</div>`)}
    </div>
    <div class="text-[12px] font-semibold text-ink-soft space-y-1">
      <div>✓ <strong>Right:</strong> you keep your cards and take ${total} PT from the Bounty Pile or the bank${exact ? ', plus a 2 PT bonus for the exact place' : ''}.</div>
      <div>✗ <strong>Wrong:</strong> your cards go to the Bounty Pile.</div>
      <div>⚔ Someone can counter you for ${total} PT, turning it into a 1v1.</div>
      <div class="text-rust-deep font-bold">Bets are final once placed.</div>
    </div>`,
    { back: backButton(2), primary: primaryButton(`PLACE BET · ${total} PT`, 'm-place-bet') });
}

function counterSheet() {
  const d = ui.counterDraft;
  const bet = getBet(d.betId);
  const hand = getPlayableHand(session.playerId);
  const positives = hand.filter((c) => !isCurseCard(c));
  const curses = hand.filter(isCurseCard);
  const total = d.cards.map(getCard).filter(Boolean).reduce((sum, c) => sum + c.points, 0);
  const enough = total >= bet.points;
  const bettor = playerName(bet.bettorId);
  return sheetFrame('counter', `⚔ COUNTER ${bettor.toUpperCase()}`, html`
    <div class="rounded-xl bg-parchment border-2 border-ink px-3 py-2">
      <div class="text-[11px] font-bold text-ink-muted">${bettor} bets ${bet.points} PT that:</div>
      <div class="font-display text-[15px]">${bet.label}</div>
      <div class="my-1">${stakeChips(bet.stakedCardIds)}</div>
      <div class="text-[12px] font-semibold text-ink-muted">You say it won’t happen.</div>
    </div>
    <div class="flex items-center justify-between"><span class="font-display text-[11px] text-ink-muted">MATCH ${bet.points} PT</span>
      <span class="font-display text-[12px] ${enough ? 'text-forest' : 'text-rust'}">${total}/${bet.points} PT${enough ? ' ✓' : ''}</span></div>
    <div class="space-y-1.5">${positives.map((c) => cardTile(c, { pick: true, selected: d.cards.includes(c.id) }))}</div>
    ${curses.length > 0 && html`
      <div class="font-display text-[11px] text-ink-muted pt-1">☠ ADD A CURSE RIDER (OPTIONAL, MAX 1)</div>
      <div class="space-y-1.5">${curses.map((c) => html`
        <button type="button" data-action="m-toggle-curse" data-card="${c.id}"
                class="w-full flex items-center gap-2 p-2 rounded-xl border-2 ${d.curseId === c.id ? 'border-ink m-tile-selected' : 'border-ember'} bg-[#3b211b] text-left">
          ${thumb(c)}<span class="flex-1 text-[13px] font-bold ${d.curseId === c.id ? 'text-ink' : 'text-clay-pale'}">☠ ${c.title} (${c.points})</span>
          <span class="w-5 text-center font-bold ${d.curseId === c.id ? 'text-forest' : 'text-clay-pale'}">${d.curseId === c.id ? '✓' : ''}</span>
        </button>`)}</div>
      <p class="text-[11px] font-semibold text-ink-muted">Win the 1v1 and the curse goes to ${bettor}. Lose, and it comes back to you.</p>`}`,
    { primary: primaryButton(`LOCK IN · ${total} PT${d.curseId ? ' + ☠' : ''}`, 'm-lock-counter', { disabled: !enough, cls: 'bg-clay' }) });
}

function infoSheet(kind) {
  const me = getCurrentPlayer();
  if (kind === 'hand') {
    const hand = me ? getPlayableHand(me.id) : [];
    return sheetFrame('hand', `YOUR HAND · ${hand.length} CARDS`, html`
      ${hand.length ? html`<div class="space-y-1.5">${hand.map((c) => cardTile(c))}</div>` : html`<p class="text-[13px] font-semibold text-ink-muted">No cards in hand right now.</p>`}
      <p class="text-[11px] font-semibold text-ink-muted">Tap a card to see it big and flip it.</p>`);
  }
  if (kind === 'ranks') {
    return sheetFrame('ranks', 'RANKINGS', html`${getRankedPlayers().map((p, i) => html`
      <button type="button" data-action="open-album" data-player-id="${p.id}" class="w-full flex items-center gap-2 p-2.5 rounded-xl border-2 text-left ${p.id === session.playerId ? 'border-ink bg-sage-pale' : 'border-sand bg-paper'}">
        <span class="font-display w-5 text-rust-deep">${i + 1}</span>${bigAvatar(p)}
        <span class="flex-1 font-bold text-[14px]">${p.name}${!p.active ? html` <span class="text-[10px] text-ink-faint">(away)</span>` : ''}</span>
        <span class="font-display text-[12px] px-1.5 rounded bg-gold border border-ink">${getPlayerPoints(p.id)} PT</span>
      </button>`)}`);
  }
  if (kind === 'bounty') {
    const cards = getBountyCards();
    return sheetFrame('bounty', `BOUNTY PILE · ${cards.length} CARDS`, html`
      <p class="text-[12px] font-semibold text-ink-soft">Lost bets against the house end up here. Win one and you draft from this pile first.</p>
      <div class="space-y-1.5">${cards.map((c) => cardTile(c))}</div>`);
  }
  if (kind === 'activity') {
    const lines = [...state.feedEvents].reverse().map(activityText).filter((t) => String(t));
    return sheetFrame('activity', 'ALL ACTIVITY', html`${lines.map((t) => html`<div class="text-[13px] font-semibold border-b border-ink/10 pb-1.5">${t}</div>`)}`);
  }
  const away = me && !me.active;
  const item = (action, label, attrs = '') => html`<button type="button" data-action="${action}" ${raw(attrs)} class="w-full text-left px-3 py-3 rounded-xl border-2 border-ink bg-paper font-bold text-[14px]">${label}</button>`;
  return sheetFrame('more', 'MORE', html`
    ${item('open-nominate', '👑 Nominate a friend')}
    ${item('open-collection', '📼 Card collection')}
    ${item('open-my-album', '📖 My album')}
    ${me && item('toggle-away', away ? '🟢 I’m back' : '🌙 I’m away')}
    ${item('sign-out', '↩ Not you? Sign out', 'data-shared-only')}
    ${item('open-auth', '⇄ Switch player', 'data-test-tool')}
    ${item('load-demo', '🧪 Load demo table', 'data-test-tool')}
    ${item('open-clear-all', '🗑 Clear the table…')}`);
}

/* ---------- Sheet state (changed by actions.js) ---------- */

export function openMobileSheet(sheet) {
  ui.mobileSheet = sheet;
  ui.mobileSheetAnimate = true;
  renderMobile();
}

export function closeMobileSheet() {
  ui.mobileSheet = null;
  renderMobile();
}

export function openSlip() {
  const me = session.playerId;
  const other = getHumanPlayers().find((p) => p.id !== me)?.id ?? me;
  ui.slip = { step: 1, kind: 'FINISH', who: me, finish: 'WINNER', place: 3, a: me, verb: H2H_VERBS[0], customVerb: '', b: other, cards: [] };
  openMobileSheet('slip');
}

export function updateSlip(changes) {
  Object.assign(ui.slip, changes);
  ui.slip.place = Math.max(MIN_EXACT_PLACE, Math.min(99, ui.slip.place));
  renderMobile();
}

/** Typing your own verb: update the preview without re-rendering (keeps the keyboard open). */
export function updateCustomVerb(value) {
  ui.slip.customVerb = value;
  const problem = slipProblem(ui.slip);
  byId('mobile-app').querySelector('[data-slip-label]').textContent = slipLabel(ui.slip);
  const problemEl = byId('mobile-app').querySelector('[data-slip-problem]');
  problemEl.textContent = problem;
  problemEl.classList.toggle('hidden', !problem);
  byId('mobile-app').querySelector('[data-slip-next]').disabled = Boolean(problem);
}

/**
 * The cards that reach `target` points with the least overshoot, then the fewest cards.
 * Card points are small whole numbers, so this tracks the best pick for every reachable total.
 */
export function suggestStake(target, cards) {
  const limit = target + Math.max(0, ...cards.map((c) => c.points));
  let best = new Map([[0, []]]);
  cards.forEach((card) => {
    const next = new Map(best);
    best.forEach((pick, total) => {
      const sum = total + card.points;
      if (sum <= limit && (!next.has(sum) || next.get(sum).length > pick.length + 1)) next.set(sum, [...pick, card.id]);
    });
    best = next;
  });
  const reach = [...best.keys()].filter((total) => total >= target).sort((a, b) => a - b)[0];
  return reach === undefined ? cards.map((c) => c.id) : best.get(reach);
}

const myPositiveCards = () => getPlayableHand(session.playerId).filter((c) => !isCurseCard(c));

export function quickStake(points) {
  ui.slip.cards = suggestStake(points, myPositiveCards());
  renderMobile();
}

export function togglePickedCard(cardId) {
  const draft = ui.mobileSheet === 'counter' ? ui.counterDraft : ui.slip;
  draft.cards = draft.cards.includes(cardId) ? draft.cards.filter((id) => id !== cardId) : [...draft.cards, cardId];
  renderMobile();
}

export function openCounter(betId) {
  const bet = getBet(betId);
  if (!bet) return;
  ui.counterDraft = { betId, cards: suggestStake(bet.points, myPositiveCards()), curseId: null };
  openMobileSheet('counter');
}

export function toggleCurseRider(cardId) {
  ui.counterDraft.curseId = ui.counterDraft.curseId === cardId ? null : cardId;
  renderMobile();
}

/** Sheets that no longer apply after a change (the round locked, someone countered first, …) close. */
function closeStaleSheets() {
  const me = getCurrentPlayer();
  if (ui.mobileSheet === 'slip' && (state.round.phase !== PHASE.OPEN || !me || hasPlayerBet(me.id))) ui.mobileSheet = null;
  if (ui.mobileSheet === 'counter') {
    const bet = getBet(ui.counterDraft?.betId);
    if (!bet || !canCounterBet(bet)) ui.mobileSheet = null;
  }
  // Drop picked cards that are no longer in hand.
  const inHand = new Set(me ? getPlayableHand(me.id).map((c) => c.id) : []);
  if (ui.slip) ui.slip.cards = ui.slip.cards.filter((id) => inHand.has(id));
  if (ui.counterDraft) {
    ui.counterDraft.cards = ui.counterDraft.cards.filter((id) => inHand.has(id));
    if (!inHand.has(ui.counterDraft.curseId)) ui.counterDraft.curseId = null;
  }
}

/* ---------- Render ---------- */

export function renderMobile() {
  if (!mobileQuery.matches) return;
  const root = byId('mobile-app');
  // Another device's move re-renders everything; keep scroll positions and whatever is being typed.
  const scrolls = [...root.querySelectorAll('[data-keep-scroll]')].map((el) => [el.dataset.keepScroll, el.scrollTop]);
  const typing = root.contains(document.activeElement) && document.activeElement.id ? document.activeElement : null;
  const caret = typing?.type === 'text' ? [typing.selectionStart, typing.selectionEnd] : null;

  closeStaleSheets();
  let sheet = '';
  if (ui.mobileSheet === 'slip') sheet = slipSheet();
  else if (ui.mobileSheet === 'counter') sheet = counterSheet();
  else if (ui.mobileSheet) sheet = infoSheet(ui.mobileSheet);
  root.innerHTML = html`${statusBar()}${mainView()}${bottomBar()}${sheet}`;

  scrolls.forEach(([key, top]) => {
    const el = root.querySelector(`[data-keep-scroll="${key}"]`);
    if (el) el.scrollTop = top;
  });
  const input = typing && byId(typing.id);
  if (input) {
    input.focus();
    if (caret) input.setSelectionRange(...caret);
  }
}
