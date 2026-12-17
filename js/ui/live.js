// The "round in progress" panel while a round is locked: the owl at the controls, a LIVE dot, and a ticker
// running through this round's bets. Computer: in place of the betting mat (panels.js). Phone: at the top (mobile.js).

import { html } from '../core/html.js';
import { gamerOwlSprite } from '../data/art.js';
import { playerName } from '../selectors.js';
import { state } from '../state.js';

const POPS = [['GG', '78%', '-8px', '0s'], ['+1', '6%', '-6px', '0.8s'], ['!!', '44%', '-16px', '1.6s']];

function tickerText() {
  const bets = state.round.bets.map((bet) => {
    const counter = bet.counter ? ` (⚔ ${playerName(bet.counter.challengerId)})` : '';
    return `${playerName(bet.bettorId)}: ${bet.label}${counter}`;
  });
  return bets.length > 0 ? bets.join('  ★  ') : 'No bets this round  ★  Just play!';
}

export function roundLivePanel({ compact = false } = {}) {
  const r = state.round;
  const text = tickerText();
  const endButton = html`
    <button type="button" data-action="end-match" class="live-end ${compact ? 'w-full mt-3' : 'mt-3'}">MATCH OVER? END MATCH → VOTE</button>`;
  return html`
    <div class="round-live ${compact ? 'p-3' : 'p-4'}">
      <div class="flex items-center ${compact ? 'gap-3' : 'gap-5'}">
        <div class="live-owl relative shrink-0">
          ${gamerOwlSprite(compact ? 5 : 6)}
          ${POPS.map(([word, left, top, delay]) => html`<span class="live-pop" style="left:${left};top:${top};animation-delay:${delay}" aria-hidden="true">${word}</span>`)}
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <span class="live-dot" aria-hidden="true"></span>
            <span class="font-display text-[10px] tracking-[0.18em]">ROUND ${r.number} · ${compact ? 'IN PROGRESS' : 'MATCH IN PROGRESS'}</span>
          </div>
          <div class="font-display ${compact ? 'text-lg' : 'text-2xl'} leading-tight truncate">${r.gameName}</div>
          <div class="text-[12px] font-bold text-ink-soft">🔒 Bets are locked. Go play!</div>
          ${!compact && endButton}
        </div>
      </div>
      <div class="live-ticker mt-3">
        <span class="live-ticker-label">BETS</span>
        <div class="live-ticker-track"><span style="animation-duration:${Math.max(12, Math.round(text.length * 0.22))}s">${text}</span></div>
      </div>
      ${compact && endButton}
    </div>`;
}
