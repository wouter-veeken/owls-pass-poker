// The center event feed: round markers, log lines, bets, nominations, round results
// and the next-round panel.

import { BET_TYPES, HOLO_POINTS, PHASE, VOTE_DURATION_S, VOTE_URGENT_S } from '../config.js';
import { formatClock } from '../core/clock.js';
import { html, raw } from '../core/html.js';
import { ghostSprite, getCardArt } from '../data/art.js';
import { safeImageUrl, suggestNextRoundName } from '../model.js';
import {
  isGhost, getHumanPlayers, betSecondsLeft, canCounterBet, countBetVotes, countPodiumVotes, cursePointsFor, getActivePlayers, getActivePodiumPositions,
  draftSecondsLeft, getBet, getCard, getCards, getClaimedPodiumPlayerIds, getCounterStage, getNomination, getNominationQuorum,
  getPlayer, getResolution, getStrictMajority, isCurrentRoundBet, isInactive, isPodiumComplete, isPodiumDerivedBet, playerName, sumCardPoints, voteSecondsLeft,
} from '../selectors.js';
import { freshEventIds, session, state, ui } from '../state.js';
import { inspectableCard } from './card-view.js';
import { byId } from './dom.js';
import { avatar, outcomeStamp, playerChip, ptPill } from './fragments.js';

const TONE_BG = {
  brown: 'bg-[#efe6d5]',
  orange: 'bg-clay-pale',
  gold: 'bg-[#f5e8c2]',
  green: 'bg-sage-pale',
  rust: 'bg-[#f2d8c4]',
};

const isTimerUrgent = (secs) => secs <= VOTE_URGENT_S && secs > 0;

/** Timestamped row wrapper shared by most feed items. */
const feedRow = (evt, body, timeOffset = 'mt-2') => html`
  <div class="${freshEventIds.delete(evt.id) ? 'animate-feed-pop' : ''} flex items-start gap-2.5">
    <span class="font-display text-[9px] text-ink-faint ${timeOffset} shrink-0">${evt.time}</span>
    ${body}
  </div>`;

const miniCard = (card) => inspectableCard(card, { size: 'xxs' });

/* ---------- Simple events ---------- */

const roundStartItem = (evt) => html`
  <div class="${freshEventIds.delete(evt.id) ? 'animate-feed-pop' : ''} pt-1 pb-0.5 flex items-center gap-2.5">
    <span class="font-display text-[9px] text-ink-faint shrink-0">${evt.time}</span>
    <div class="flex-1 flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-parchment border-2 border-ink shadow-hard-3">
      <span class="font-display text-[10px] px-2 py-0.5 rounded bg-sage border border-ink text-ink shrink-0">ROUND ${evt.roundNum}</span>
      <span class="font-display text-xs font-bold text-ink truncate">${evt.gameName || 'Match Started'}</span>
    </div>
  </div>`;

const roundEndItem = (evt) => html`
  <div class="${freshEventIds.delete(evt.id) ? 'animate-feed-pop' : ''} py-2 flex items-center gap-3">
    <div class="h-[3px] flex-1 bg-ink/25 rounded"></div>
    <span class="font-display text-[9.5px] px-2.5 py-0.5 rounded-full bg-rail border-2 border-ink text-ink-warm shrink-0">
      END OF ROUND ${evt.roundNum} • ${evt.time}
    </span>
    <div class="h-[3px] flex-1 bg-ink/25 rounded"></div>
  </div>`;

function logItem(evt) {
  const actor = evt.actorId ? getPlayer(evt.actorId) : null;
  const lead = actor ? playerChip(actor) : evt.icon ? html`<span class="text-sm leading-none">${evt.icon}</span>` : '';
  const pot = evt.potPts ? html` ${ptPill(`1v1 POT: ${evt.potPts} PT`, 'text-[9px] px-1.5 py-0.5')}` : '';
  return feedRow(evt, html`
    <div class="flex-1 rounded-xl border-2 border-ink/55 px-3 py-2 text-xs text-ink flex items-center gap-2 flex-wrap ${TONE_BG[evt.tone] ?? TONE_BG.brown}">
      ${lead}
      <span class="leading-snug">${raw(evt.text)}${pot}</span>
    </div>`);
}

/* ---------- Bets ---------- */

const lockIcon = raw(`
  <svg viewBox="0 0 16 16" class="w-5 h-5 pixel-art" aria-hidden="true">
    <path d="M5 6V4.2C5 2.7 6.2 1.5 7.7 1.5C9.2 1.5 10.4 2.7 10.4 4.2V6" fill="none" stroke="#2d1f14" stroke-width="1.6"/>
    <rect x="3" y="6" width="9.4" height="7.5" rx="1.5" fill="#e6c267" stroke="#2d1f14" stroke-width="1.4"/>
    <path d="M5.5 10L7.3 11.8L12.5 6.4" fill="none" stroke="#1f4d1a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`);

function counterSide(bet) {
  const challenger = getPlayer(bet.counter.challengerId);
  const curse = bet.counter.curseCardId ? getCard(bet.counter.curseCardId) : null;
  return html`
    <div class="flex items-center gap-2">
      <span class="font-display text-[9.5px] px-1.5 py-0.5 rounded bg-gold border-2 border-ink shadow-hard-2">VS</span>
      <div class="flex flex-col items-end gap-1">
        ${playerChip(challenger, 'gap-1 text-[10.5px] font-bold text-rust-deep')}
        <div class="flex items-center gap-1.5">
          ${getCards(bet.counter.stakedCardIds).map(miniCard)}
          ${curse && html`<div class="pl-1.5 border-l-2 border-dashed border-ember">${miniCard(curse)}</div>`}
        </div>
      </div>
    </div>`;
}

const stagedCounterCard = (betId, card, buttonClass) => html`
  <div class="relative shrink-0 group">
    ${inspectableCard(card, { size: 'xxs' }, 'hover:-translate-y-0.5')}
    <button type="button" data-action="unstage-counter" data-bet-id="${betId}" data-card-id="${card.id}" aria-label="Remove ${card.title}"
            class="absolute -top-1.5 -right-1.5 z-20 w-4 h-4 rounded-full border border-ink font-display text-[8px] font-bold flex items-center justify-center shadow-hard-1 ${buttonClass}">×</button>
  </div>`;

function counterDropZone(bet) {
  const stage = getCounterStage(bet.id);
  const stagedPts = sumCardPoints(stage.positiveIds);
  const remaining = Math.max(0, bet.points - stagedPts);
  const readyToLock = stagedPts >= bet.points;
  const curse = stage.curseId ? getCard(stage.curseId) : null;
  const hasStaged = stage.positiveIds.length > 0 || Boolean(curse);

  const stagedBody = html`
    <div class="flex items-center justify-between gap-2">
      <span class="font-display text-[8.5px] text-rust-deep">Counter: ${stagedPts} PT${remaining > 0 ? ` • NEED ${remaining} PT` : ''}</span>
    </div>
    <div class="flex items-end justify-between gap-2 pt-0.5">
      <div class="flex items-center gap-2 flex-wrap">
        <div class="flex items-center gap-1.5">
          ${stage.positiveIds.length
            ? getCards(stage.positiveIds).map((c) => stagedCounterCard(bet.id, c, 'bg-clay hover:bg-clay-burnt text-ink'))
            : html`
              <div class="w-[58px] h-[80px] rounded-[6px] border-2 border-dashed border-forest/60 bg-sage-pale/70 flex flex-col items-center justify-center text-center px-1">
                <span class="font-display text-[8px] text-forest">+${bet.points} PT</span>
                <span class="text-[8px] font-semibold text-ink-warm leading-tight">drop card</span>
              </div>`}
        </div>
        ${curse && html`
          <div class="pl-2 border-l-2 border-dashed border-rust flex items-center">
            ${stagedCounterCard(bet.id, curse, 'bg-rust hover:bg-ember text-paper')}
          </div>`}
      </div>
      <button type="button" data-action="confirm-counter" data-bet-id="${bet.id}" ${readyToLock ? '' : 'disabled'}
              title="${readyToLock ? 'Lock in 1v1 counter-bet' : `Add ${remaining} more PT to unlock`}" aria-label="Lock in 1v1 counter-bet"
              class="px-btn w-9 h-9 rounded-xl bg-sage hover:bg-sage-dark text-ink flex items-center justify-center shrink-0">
        ${lockIcon}
      </button>
    </div>`;

  return html`
    <div data-drop-zone="counter-bet" data-bet-id="${bet.id}"
         class="drop-zone relative rounded-xl border-2 border-dashed border-rust-deep/75 bg-[#f7ead9] px-2.5 py-2 min-w-[186px] flex flex-col justify-center overflow-hidden">
      <!-- Shown while a curse card is dragged over this zone -->
      <div class="curse-split-overlay hidden grid grid-cols-2 items-stretch min-h-[76px]">
        <div class="pr-2 flex flex-col items-center justify-center text-center">
          <span class="font-display text-[8px] text-forest">POSITIVE</span>
          <span class="text-[9px] font-bold text-ink-warm">${bet.points} PT stake</span>
        </div>
        <div class="pl-2 border-l-2 border-dashed border-rust flex flex-col items-center justify-center text-center bg-[#f2d8c4]/60 rounded-r-lg">
          <span class="font-display text-[8px] text-ember">☠ CURSE</span>
          <span class="text-[9px] font-bold text-ember">Drop rider</span>
        </div>
      </div>
      <div class="counter-default-body flex flex-col gap-1.5">
        ${hasStaged
          ? stagedBody
          : html`
            <div class="text-center py-0.5">
              <div class="font-display text-[8.5px] text-rust-deep">1v1 COUNTER-BET</div>
              <div class="text-[9.5px] font-semibold text-ink-muted">Drag ${bet.points} PT card(s) (+ optional curse)</div>
            </div>`}
      </div>
    </div>`;
}

const houseSide = (bet) => html`
  <div class="px-2.5 py-1 rounded-xl bg-oat border border-sand text-center">
    <div class="font-display text-[8.5px] text-ink-muted">VS. HOUSE</div>
    <div class="text-[9.5px] font-semibold text-ink-faint">${bet.points} PT pot</div>
  </div>`;

function betStatusPill(bet, isVoting) {
  if (bet.settled) {
    return outcomeStamp(bet.outcome, 'animate-stamp px-2 py-0.5 rounded-md shadow-hard-2');
  }
  if (isVoting) {
    return html`<span class="font-display text-[9px] px-2 py-0.5 rounded-md bg-gold-light border border-ink text-ink-warm">${isPodiumDerivedBet(bet) ? 'AUTO FROM PODIUM ↓' : 'VOTE BELOW ↓'}</span>`;
  }
  return ptPill(bet.counter ? `1v1 • ${bet.points + bet.counter.points} PT` : `${bet.points} PT`, 'text-[9.5px] px-2 py-0.5 rounded-md text-ink');
}

const GHOST_MOTES = raw(`<div class="ghost-motes" aria-hidden="true">${'<span></span>'.repeat(8)}</div>`);

/** The Ghost of Xaverius's bet: rare, so it stands out from everything else in the feed. Anyone can open his card. */
function ghostBetItem(evt, bet, side, isVoting) {
  const fresh = freshEventIds.has(evt.id);
  const stake = getCards(bet.stakedCardIds);
  const titles = stake.map((c) => `${c.title} (${c.points} PT)`).join(', ');
  return feedRow(evt, html`
    <div data-bet-card="${bet.id}" class="ghost-bet flex-1 p-4 ${fresh ? 'ghost-materialize' : ''}">
      ${GHOST_MOTES}
      <div class="relative z-[2] flex items-center gap-3">
        ${ghostSprite(4)}
        <div class="min-w-0 flex-1">
          <div class="ghost-kicker">${bet.ghostReveal ? 'A MEMORY SURFACES' : 'THE GHOST RETURNS'}</div>
          <div class="ghost-name">The Ghost of Xaverius bets:</div>
        </div>
        ${betStatusPill(bet, isVoting)}
      </div>
      <div class="relative z-[2] ghost-label mt-2">${bet.label}</div>
      <div class="relative z-[2] mt-3 flex flex-wrap items-center gap-4">
        ${stake.map((c) => inspectableCard(c, { size: 'md' }))}
        <div class="flex-1 min-w-[220px] space-y-2 ghost-text">
          <p>Stakes <strong class="text-white">${titles}</strong>${bet.ghostReveal ? ', seen here for the first time' : ''}.</p>
          <p>Counter him and win: the card is yours. If he’s wrong and nobody countered, it drops into the Bounty Pile.</p>
          <div class="ghost-controls">${side}</div>
        </div>
      </div>
    </div>`);
}

function betItem(evt) {
  const bet = getBet(evt.betId);
  if (!bet) return '';
  const bettor = getPlayer(bet.bettorId);
  const isVoting = isCurrentRoundBet(bet) && state.round.phase === PHASE.VOTING;
  const side = bet.counter ? counterSide(bet) : canCounterBet(bet) ? counterDropZone(bet) : houseSide(bet);
  if (isGhost(bettor)) return ghostBetItem(evt, bet, side, isVoting);

  return feedRow(evt, html`
    <div data-bet-card="${bet.id}"
         class="flex-1 rounded-2xl border-2 border-ink/85 shadow-[3px_3px_0_rgba(45,31,20,0.28)] px-3 py-2.5 transition ${bet.settled ? 'bg-[#f4ede0]/80' : 'bg-[#fdfaf2]'}">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-1.5">
        <div class="flex items-center gap-1.5 text-xs min-w-0">
          ${avatar(bettor)}
          <span class="font-bold text-ink">${bettor?.name || 'Player'}</span>
          <span class="text-ink-muted">bets:</span>
          <span class="font-display text-xs text-ink truncate">${bet.label}</span>
        </div>
        ${betStatusPill(bet, isVoting)}
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex items-center gap-1.5 flex-wrap">${getCards(bet.stakedCardIds).map(miniCard)}</div>
        ${side}
      </div>
    </div>`);
}

/* ---------- Round results (podium + yes/no questions) ---------- */

function podiumSettledRow(pos, slot) {
  const winner = slot.winnerId && slot.winnerId !== 'VOID' ? getPlayer(slot.winnerId) : null;
  return html`
    <div class="rounded-xl border-2 border-ink px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${pos.bg}">
      <div class="flex items-center gap-2">
        <span class="font-display text-[10px] ${pos.text}">${pos.medal} ${pos.shortLabel}</span>
        <span class="font-display text-[9px] px-1.5 py-0.5 rounded border border-ink ${pos.badgeBg}">+${pos.pts} PT</span>
        ${winner
          ? playerChip(winner, 'text-xs font-extrabold text-ink')
          : html`<span class="text-xs font-bold text-ink-muted">No winner recorded</span>`}
      </div>
      <div class="flex items-center gap-2">
        ${slot.mintedCardId && html`
          <button type="button" data-action="inspect-card" data-card-id="${slot.mintedCardId}" class="px-btn px-2 py-0.5 rounded-lg bg-paper font-display text-[9px] text-ink">VIEW CARD</button>`}
        <span class="font-display text-[9px] px-2 py-0.5 rounded bg-sage border border-ink">✓ LOCKED</span>
      </div>
    </div>`;
}

function podiumVotingRow(res, pos, slot, isActive) {
  const tallies = countPodiumVotes(slot);
  const myVote = slot.votes?.[session.playerId];
  const claimed = getClaimedPodiumPlayerIds(res);
  const candidates = getHumanPlayers().filter((p) => !isInactive(p)).map((p) => {
    const taken = claimed.includes(p.id);
    const count = tallies[p.id] || 0;
    const voteData = html`data-round="${res.roundNum}" data-pos="${pos.key}" data-player-id="${p.id}"`;
    return html`
      <div class="inline-flex items-center rounded-xl border-2 border-ink overflow-hidden ${taken ? 'opacity-40' : 'shadow-hard-2'}">
        <button type="button" data-action="podium-vote" ${voteData} ${taken || !isActive ? 'disabled' : ''}
                class="px-2.5 py-1.5 text-xs font-bold flex items-center gap-1.5 transition text-ink ${myVote === p.id ? 'bg-sage' : 'bg-cream hover:bg-gold-light'}">
          ${avatar(p)}
          <span>${p.name}</span>
          <span class="font-display text-[9.5px] px-1 rounded ${count > 0 ? 'bg-gold border border-ink' : 'text-ink-faint'}">(${count})</span>
        </button>
        ${!taken && isActive && html`
          <button type="button" data-action="podium-settle" ${voteData} data-test-tool title="Instant consensus: award ${pos.label} to ${p.name}"
                  class="px-1.5 py-1.5 border-l-2 border-ink bg-oat hover:bg-sage font-display text-[9px] text-forest">✓</button>`}
      </div>`;
  });

  return html`
    <div class="rounded-xl bg-paper border-2 border-ink p-2.5">
      <div class="flex flex-wrap items-center justify-between gap-1.5 mb-2">
        <div class="flex items-center gap-1.5">
          <span class="font-display text-[10px] ${pos.text}">${pos.medal} ${pos.label.toUpperCase()}</span>
          <span class="font-display text-[9px] px-1.5 py-0.5 rounded border border-ink ${pos.badgeBg}">+${pos.pts} PT</span>
        </div>
        <span class="text-[10px] font-bold text-ink-muted">${getStrictMajority()}/${Math.max(1, getActivePlayers().length)} votes settles</span>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">${candidates}</div>
    </div>`;
}

function formatBetQuestion(bet) {
  const type = BET_TYPES[bet.type];
  if (!type) return `${bet.label}—true?`;
  return type.question(playerName(bet.targetA, 'Player A'), playerName(bet.targetB, 'Player B'), bet.verb || 'owns', bet.place);
}

function questionRow(bet) {
  const question = formatBetQuestion(bet);
  const bettorName = playerName(bet.bettorId);
  const subtext = bet.counter
    ? `${bettorName} vs. ${playerName(bet.counter.challengerId, 'Challenger')} • ${bet.points + bet.counter.points} PT 1v1`
    : `${bettorName}'s ${bet.points} PT house bet`;

  if (bet.settled) {
    return html`
      <div class="py-2 first:pt-1 last:pb-0 flex flex-wrap items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="text-xs font-bold text-ink-warm line-through decoration-ink-faint/60">${question}</div>
          <div class="text-[10.5px] font-semibold text-ink-faint">${subtext}</div>
        </div>
        ${outcomeStamp(bet.outcome, 'px-2.5 py-1 rounded-lg')}
      </div>`;
  }

  const { yes, no } = countBetVotes(bet);
  const myVote = bet.votes?.[session.playerId];
  return html`
    <div class="py-2.5 first:pt-1 last:pb-0 flex flex-wrap items-center justify-between gap-2.5">
      <div class="min-w-0 flex-1">
        <div class="text-sm font-extrabold text-ink leading-snug">${question}</div>
        <div class="text-[10.5px] font-semibold text-ink-muted">${subtext}</div>
      </div>
      <div class="flex items-center gap-1.5 flex-wrap">
        <button type="button" data-action="bet-vote" data-bet-id="${bet.id}" data-choice="YES"
                class="px-btn px-3 py-1.5 rounded-xl font-display text-[10px] text-ink ${myVote === 'YES' ? 'bg-[#9bb87e] ring-2 ring-ink' : 'bg-sage-pale hover:bg-sage'}">YES (${yes})</button>
        <button type="button" data-action="bet-vote" data-bet-id="${bet.id}" data-choice="NO"
                class="px-btn px-3 py-1.5 rounded-xl font-display text-[10px] ${myVote === 'NO' ? 'bg-clay-burnt text-paper ring-2 ring-ink' : 'bg-clay-pale hover:bg-clay text-ink'}">NO (${no})</button>
        <div class="flex items-center gap-1 pl-1 ml-0.5 border-l border-ink/20" title="Instant consensus settle" data-test-tool>
          <button type="button" data-action="bet-settle" data-bet-id="${bet.id}" data-choice="YES" title="Pass YES immediately"
                  class="px-1.5 py-1 rounded-lg bg-paper border border-ink/50 hover:bg-sage font-display text-[9px] text-forest">✓</button>
          <button type="button" data-action="bet-settle" data-bet-id="${bet.id}" data-choice="NO" title="Pass NO immediately"
                  class="px-1.5 py-1 rounded-lg bg-paper border border-ink/50 hover:bg-clay font-display text-[9px] text-rust">✗</button>
        </div>
      </div>
    </div>`;
}

function resolutionItem(evt) {
  const res = getResolution(evt.roundNum);
  if (!res) return '';

  const isActive = state.round.number === evt.roundNum && state.round.phase === PHASE.VOTING;
  const bets = (res.betIds || []).map(getBet).filter(Boolean);
  const questionBets = bets.filter((b) => !isPodiumDerivedBet(b));
  const everythingDone = isPodiumComplete(res) && bets.every((b) => b.settled);
  const secs = voteSecondsLeft();
  const urgent = isTimerUrgent(secs);

  const podiumRows = getActivePodiumPositions().map((pos) => {
    const slot = res.podium.slots[pos.key];
    if (!slot) return '';
    return slot.settled ? podiumSettledRow(pos, slot) : podiumVotingRow(res, pos, slot, isActive);
  });

  const podiumBetCount = bets.length - questionBets.length;
  const questions = questionBets.length === 0
    ? html`
      <div class="rounded-xl bg-oat border border-dashed border-ink-faint px-3 py-2 text-xs font-semibold text-ink-muted">
        ${podiumBetCount > 0
          ? `All ${podiumBetCount} bet${podiumBetCount === 1 ? '' : 's'} in Round ${evt.roundNum} are resolved automatically from the Podium votes above.`
          : `No additional Yes/No bets in Round ${evt.roundNum}.`}
      </div>`
    : html`
      <div class="rounded-xl bg-paper border-2 border-ink p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div class="font-display text-[10.5px] text-ink">2. OTHER BET OUTCOMES (YES / NO)</div>
          ${isActive && !questionBets.every((b) => b.settled) && html`
            <span class="text-[10px] font-bold text-ink-muted">Strict majority (${getStrictMajority()}/${Math.max(1, getActivePlayers().length)}) settles immediately</span>`}
        </div>
        <div class="divide-y divide-ink/15">${questionBets.map(questionRow)}</div>
      </div>`;

  const headerStatus = everythingDone
    ? html`<span class="font-display text-[9.5px] px-2.5 py-1 rounded-lg bg-sage border-2 border-ink">✓ SETTLED</span>`
    : isActive
      ? html`
        <div class="flex items-center gap-2 px-3 py-1 rounded-xl border-2 border-ink bg-paper shadow-hard-2 ${urgent ? 'timer-urgent' : ''}" data-vote-timer-wrap>
          <span class="font-display text-[9px] opacity-80">TIME LEFT</span>
          <span data-vote-timer class="font-display text-base sm:text-lg leading-none font-bold">${secs}s</span>
        </div>`
      : html`<span class="font-display text-[9.5px] px-2 py-0.5 rounded bg-paper border border-ink">ACTION NEEDED</span>`;

  return feedRow(evt, html`
    <div data-resolution-card="${evt.roundNum}" class="flex-1 rounded-2xl border-[3px] border-ink shadow-hard-5 overflow-hidden bg-parchment">
      <div class="px-3.5 py-2.5 border-b-2 border-ink bg-gold flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="font-display text-xs font-bold text-ink">🏁 ROUND ${evt.roundNum} RESULTS</span>
          <span class="text-[11px] font-bold text-ink-soft hidden sm:inline">${res.gameName}</span>
        </div>
        ${headerStatus}
      </div>
      ${!everythingDone && isActive && html`
        <div class="h-2 w-full bg-[#d9c5a7] border-b-2 border-ink">
          <div data-vote-timer-bar class="vote-timer-bar h-full transition-all duration-500 ${urgent ? 'is-urgent' : ''}" style="width:${timerPercent(secs)}%"></div>
        </div>`}
      <div class="p-3 space-y-2.5 bg-[#f4ebd8]">
        <div class="rounded-xl bg-vellum border-2 border-ink p-3 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="font-display text-[10.5px] text-ink">1. VOTE PODIUM WINNERS</div>
            <span class="text-[10.5px] font-semibold text-ink-muted">1st (+3 PT) • 2nd (+2 PT) • 3rd (+1 PT)</span>
          </div>
          <div class="space-y-2">${podiumRows}</div>
        </div>
        ${questions}
      </div>
    </div>`, 'mt-2.5');
}

/* ---------- Nominations ---------- */

const NOMINATION_STYLES = {
  curse: {
    box: 'nom-curse-card',
    header: 'border-ember bg-ember/45',
    kicker: 'text-clay-pale',
    count: 'bg-rust border-clay-pale text-paper',
    intro: 'text-[#f2d4c2]',
    nominator: 'text-paper',
    target: 'bg-ash/80 border border-[#e06338] text-paper',
    title: 'text-[#fde68a]',
    lore: 'text-clay',
    cosign: 'bg-clay hover:bg-clay-burnt text-ink',
    done: 'bg-rust text-paper',
    allLabel: '☠ ALL',
    artBg: 'bg-ash',
  },
  legendary: {
    box: 'nom-legendary-card',
    header: 'border-ink/45 bg-paper/55',
    kicker: 'text-[#581c87]',
    count: 'bg-paper border-ink text-ink',
    intro: 'text-ink-soft',
    nominator: 'text-ink',
    target: 'bg-paper/85 border border-ink/40 text-ink',
    title: 'text-ink',
    lore: 'text-ink-soft',
    cosign: 'bg-sage hover:bg-sage-dark text-ink',
    done: 'bg-gradient-to-r from-[#e9d5ff] via-[#fef08a] to-[#d8b4fe] text-ink',
    allLabel: '✦ ALL',
    artBg: 'bg-paper',
  },
  praise: {
    box: 'nom-gold-card',
    header: 'border-ink/45 bg-paper/55',
    kicker: 'text-[#5c3d10]',
    count: 'bg-paper border-ink text-ink',
    intro: 'text-ink-soft',
    nominator: 'text-ink',
    target: 'bg-paper/85 border border-ink/40 text-ink',
    title: 'text-ink',
    lore: 'text-ink-soft',
    cosign: 'bg-sage hover:bg-sage-dark text-ink',
    done: 'bg-gradient-to-r from-silver-light via-silver to-[#cbd5e1] text-ink',
    allLabel: '✦ ALL',
    artBg: 'bg-paper',
  },
};

function nominationKicker(nom) {
  if (nom.isCursed) return nom.awardKey ? `☠ ONE-OFF CURSE • ${nom.badge}` : '☠ CURSE NOMINATION (HOT POTATO)';
  if (nom.isLegendary) return `👑 ONE-OFF LEGENDARY AWARD${nom.badge ? ` • ${nom.badge}` : ''}`;
  return '👑 CROWN IRL NOMINATION';
}

function cosignLabel(nom, quorum) {
  const me = session.playerId;
  if (me === nom.targetId) return 'FOR YOU';
  if (nom.cosigners.includes(me)) return '✓ SIGNED';
  if (nom.isCursed) return nom.minted ? `DEEPEN (${cursePointsFor(nom.cosigners.length, quorum)} PT)` : 'CO-SIGN CURSE';
  return nom.minted && !nom.isLegendary ? `+1 HOLO (${HOLO_POINTS} PT)` : 'CO-SIGN';
}

/** Shown once every eligible player has co-signed. */
function unanimousLabel(nom) {
  if (nom.isCursed) return '☠ -3 PT CURSE';
  if (nom.isLegendary) return `👑 ${nom.points ?? HOLO_POINTS} PT LEGEND`;
  return `✦ ${HOLO_POINTS} PT SILVER HOLO`;
}

function nominationItem(evt) {
  const nom = getNomination(evt.nomId);
  if (!nom) return '';

  const style = NOMINATION_STYLES[nom.isCursed ? 'curse' : nom.isLegendary ? 'legendary' : 'praise'];
  const target = getPlayer(nom.targetId);
  const quorum = getNominationQuorum(nom);
  const me = session.playerId;
  const imageUrl = safeImageUrl(nom.imageUrl);
  const emblem = imageUrl
    ? html`<img src="${imageUrl}" alt="${nom.title}" data-fallback class="w-14 h-14 object-cover rounded-xl border-2 border-ink shadow-hard-2 bg-paper shrink-0" />`
    : html`<div class="w-12 h-12 rounded-xl border-2 border-ink shadow-hard-2 overflow-hidden shrink-0 ${style.artBg}">${getCardArt(nom.artKey, nom.isCursed ? 'curse_skull' : 'podium_1st')}</div>`;

  const actions = nom.cosigners.length >= quorum
    ? html`<span class="font-display text-[10px] px-2.5 py-1.5 rounded-xl border-2 border-ink shadow-hard-2 ${style.done}">${unanimousLabel(nom)}</span>`
    : html`
      <button type="button" data-action="cosign" data-nom-id="${nom.id}" ${nom.cosigners.includes(me) || me === nom.targetId ? 'disabled' : ''}
              class="px-btn px-3 py-1.5 rounded-xl font-display text-[10px] font-bold ${style.cosign}">${cosignLabel(nom, quorum)}</button>
      <button type="button" data-action="cosign-all" data-nom-id="${nom.id}" data-test-tool title="Instant consensus: everyone co-signs"
              class="px-btn px-2 py-1.5 rounded-xl bg-paper hover:bg-silver-light font-display text-[9px] text-forest">${style.allLabel}</button>`;

  return feedRow(evt, html`
    <div class="flex-1 rounded-2xl overflow-hidden ${style.box}">
      <div class="px-3.5 py-1.5 border-b-2 flex items-center justify-between gap-2 ${style.header}">
        <span class="font-display text-[9.5px] tracking-wide uppercase ${style.kicker}">${nominationKicker(nom)}</span>
        <span class="font-display text-[9px] px-2 py-0.5 rounded-md border ${style.count}">${nom.cosigners.length}/${quorum} CO-SIGNS</span>
      </div>
      <div class="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0 flex-1">
          ${emblem}
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap text-xs ${style.intro}">
              <span class="font-extrabold ${style.nominator}">${playerName(nom.nominatorId, 'Someone')}</span>
              <span>nominated</span>
              <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-extrabold ${style.target}">${avatar(target)}<span>${target?.name || 'Player'}</span></span>
            </div>
            <div class="font-display text-sm sm:text-base font-bold leading-snug mt-1 ${style.title}">“${nom.title}”</div>
            <p class="text-[11px] italic font-medium mt-0.5 ${style.lore}">${nom.lore}</p>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          ${nom.mintedCardId && html`
            <button type="button" data-action="inspect-card" data-card-id="${nom.mintedCardId}" class="px-btn px-2.5 py-1.5 rounded-xl bg-paper font-display text-[9.5px] text-ink">VIEW CARD</button>`}
          ${actions}
        </div>
      </div>
    </div>`, 'mt-3');
}

/* ---------- Next round panel ---------- */

function nextRoundPanel() {
  const r = state.round;
  if (r.phase !== PHASE.VOTING && r.phase !== PHASE.CLOSED) return '';

  const isClosed = r.phase === PHASE.CLOSED;
  const nextNum = r.number + 1;
  const draftName = ui.nextRoundName ?? (state.nextRoundDraftName || suggestNextRoundName(r.gameName, nextNum));
  const canStart = isClosed && getHumanPlayers().length > 0;
  let status;
  if (!isClosed) status = `Name Round ${nextNum} now — Start unlocks once Podium & bets settle above`;
  else if (getHumanPlayers().length === 0) status = 'Register at least 1 player to launch Round 1';
  else if (r.number === 0) status = 'Ready to kick off Round 1!';
  else status = `Round ${r.number} closed — ready to launch Round ${nextNum}!`;

  return html`
    <div class="pt-3 pb-1">
      <div class="rounded-2xl border-2 p-3.5 transition ${canStart ? 'border-ink bg-parchment shadow-hard-4' : 'border-ink/70 bg-[#f2ead9] shadow-[3px_3px_0_rgba(45,31,20,0.2)]'}">
        <div class="flex flex-wrap items-center gap-2 mb-2">
          <span class="font-display text-[10px] px-2 py-0.5 rounded border-2 border-ink ${canStart ? 'bg-sage' : 'bg-gold-light text-ink-warm'}">NEXT: ROUND ${nextNum}</span>
          <span class="text-[11px] font-bold ${canStart ? 'text-ink' : 'text-ink-muted'}">${status}</span>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <input id="next-round-game-input" type="text" value="${draftName}" placeholder="Label for Round ${nextNum}..." aria-label="Name for round ${nextNum}"
                 class="flex-1 min-w-[180px] rounded-xl bg-paper border-2 border-ink px-3 py-1.5 text-xs font-bold text-ink focus:outline-none focus:bg-[#fffdf6]" />
          <button type="button" data-action="start-round" ${canStart ? '' : 'disabled'}
                  class="px-btn px-4 py-1.5 rounded-xl bg-sage hover:bg-sage-dark font-display text-[10.5px] font-bold text-ink">+ START ROUND ${nextNum}</button>
        </div>
      </div>
    </div>`;
}

/* ---------- Feed ---------- */

const ITEM_RENDERERS = {
  ROUND_START: roundStartItem,
  ROUND_END: roundEndItem,
  LOG: logItem,
  BET: betItem,
  NOMINATION: nominationItem,
  RESOLUTION: resolutionItem,
};

const emptyFeed = html`
  <div class="my-6 rounded-2xl border-2 border-dashed border-sand bg-[#f2ead9]/80 p-6 text-center space-y-2">
    <div class="font-display text-sm text-ink">CLEAN TABLETOP</div>
    <p class="text-xs font-semibold text-ink-muted max-w-md mx-auto">
      All players, scores, and events have been cleared. Register your crew via <strong>SIGN IN / REGISTER</strong> (or hit <strong>DEMO</strong>) and start Round 1 below!
    </p>
  </div>`;

export function renderFeed() {
  const stream = byId('event-feed-stream');
  // Another device's move re-renders the feed; keep the cursor if someone is typing in it.
  const typing = stream.contains(document.activeElement) && document.activeElement.id ? document.activeElement : null;
  const caret = typing && [typing.selectionStart, typing.selectionEnd];

  const items = state.feedEvents.length === 0
    ? emptyFeed
    : state.feedEvents.map((evt) => ITEM_RENDERERS[evt.kind]?.(evt) ?? '');
  stream.innerHTML = html`${items}${nextRoundPanel()}`;
  updateTimerDisplays();

  const input = typing && byId(typing.id);
  if (input) {
    input.focus();
    if (caret) input.setSelectionRange(...caret);
  }
}

const timerPercent = (secs) => Math.max(0, Math.min(100, (secs / VOTE_DURATION_S) * 100));

/** Updates every vote-timer readout in place (called each second without a full re-render). */
const SECONDS_LEFT = { bet: betSecondsLeft, vote: voteSecondsLeft, draft: draftSecondsLeft };

export function updateTimerDisplays() {
  document.querySelectorAll('[data-countdown]').forEach((el) => {
    const left = (SECONDS_LEFT[el.dataset.countdown] ?? voteSecondsLeft)();
    if (left === null) return;
    el.textContent = formatClock(left);
    el.classList.toggle('text-rust', left <= VOTE_URGENT_S);
  });
  const secs = voteSecondsLeft();
  const urgent = isTimerUrgent(secs);
  document.querySelectorAll('[data-vote-timer]').forEach((el) => {
    el.textContent = `${secs}s`;
  });
  document.querySelectorAll('[data-vote-timer-wrap]').forEach((el) => el.classList.toggle('timer-urgent', urgent));
  document.querySelectorAll('[data-vote-timer-bar]').forEach((bar) => {
    bar.style.width = `${timerPercent(secs)}%`;
    bar.classList.toggle('is-urgent', urgent);
  });
}

