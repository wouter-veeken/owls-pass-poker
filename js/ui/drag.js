// Drag-and-drop of hand cards onto drop zones (the betting mat and open bets).
// A press without movement counts as a tap. What a drop or tap does is supplied by the caller.

import { PHASE } from '../config.js';
import { isCurseCard } from '../model.js';
import { getBet, getCard, hasPlayerBet, hasPlayerCountered } from '../selectors.js';
import { session, state } from '../state.js';
import { cardHTML } from './card-view.js';

const DRAG_THRESHOLD_PX = 8;
const MAX_SWING_DEG = 22;

const drag = {
  pointerId: null,
  cardId: null,
  sourceEl: null,
  floatingEl: null,
  startX: 0,
  startY: 0,
  lastX: 0,
  vx: 0,
  active: false,
  dropZone: null,
};

let handlers = { onDrop: () => {}, onTap: () => {} };

export const isDragging = () => drag.active;

function isZoneEligible(zone, card) {
  if (state.round.phase !== PHASE.OPEN) return false;
  const me = session.playerId;
  if (zone.dataset.dropZone === 'new-wager') return !isCurseCard(card) && !hasPlayerBet(me);
  if (zone.dataset.dropZone === 'counter-bet') {
    const bet = getBet(zone.dataset.betId);
    return Boolean(bet && !bet.counter && !bet.settled && bet.bettorId !== me && !hasPlayerCountered(me));
  }
  return false;
}

function highlightDropZones(card) {
  document.querySelectorAll('.drop-zone').forEach((zone) => {
    zone.classList.remove('drag-eligible', 'drag-over');
    if (card && isZoneEligible(zone, card)) zone.classList.add('drag-eligible');
  });
}

/** Counter-bet zones show a positive | curse split while a curse card hovers them. */
function toggleCurseSplit(zone, show) {
  const split = zone.querySelector('.curse-split-overlay');
  const body = zone.querySelector('.counter-default-body');
  if (!split || !body) return;
  split.classList.toggle('hidden', !show);
  body.classList.toggle('hidden', show);
}

function startDragging() {
  const card = getCard(drag.cardId);
  if (!card) return;
  drag.active = true;
  drag.sourceEl?.classList.add('is-dragging-source');

  const floating = document.createElement('div');
  floating.className = 'drag-floating-card';
  floating.innerHTML = cardHTML(card, { size: 'md', interactive: false });
  floating.querySelector('.tcg-card-scene')?.classList.add('drag-active');
  document.body.appendChild(floating);
  drag.floatingEl = floating;

  highlightDropZones(card);
}

function onPointerMove(event) {
  if (event.pointerId !== drag.pointerId) return;

  if (!drag.active) {
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_THRESHOLD_PX) return;
    startDragging();
    if (!drag.active) return;
  }

  drag.vx = drag.vx * 0.65 + (event.clientX - drag.lastX) * 0.35;
  drag.lastX = event.clientX;

  const el = drag.floatingEl;
  const swing = Math.max(-MAX_SWING_DEG, Math.min(MAX_SWING_DEG, drag.vx * 1.45));
  el.style.left = `${event.clientX - el.offsetWidth / 2}px`;
  el.style.top = `${event.clientY - el.offsetHeight / 2}px`;
  el.style.transform = `rotate(${swing.toFixed(1)}deg) scale(1.06)`;

  const cursedDrag = isCurseCard(getCard(drag.cardId));
  drag.dropZone = null;
  document.querySelectorAll('.drop-zone.drag-eligible').forEach((zone) => {
    const r = zone.getBoundingClientRect();
    const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    if (inside) drag.dropZone = zone;
    zone.classList.toggle('drag-over', inside);
    if (zone.dataset.dropZone === 'counter-bet') toggleCurseSplit(zone, inside && cursedDrag);
  });
}

function onPointerUp(event) {
  if (event.pointerId !== drag.pointerId) return;
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerUp);
  window.removeEventListener('pointercancel', onPointerUp);

  const { cardId, active: wasDrag, dropZone } = drag;
  drag.floatingEl?.remove();
  drag.sourceEl?.classList.remove('is-dragging-source');
  document.querySelectorAll('.drop-zone[data-drop-zone="counter-bet"]').forEach((zone) => toggleCurseSplit(zone, false));
  highlightDropZones(null);
  Object.assign(drag, { pointerId: null, cardId: null, sourceEl: null, floatingEl: null, active: false, dropZone: null });

  if (!wasDrag) handlers.onTap(cardId);
  else if (dropZone) handlers.onDrop(dropZone, cardId);
}

function onPointerDown(event, cardId, sourceEl) {
  if (event.button !== 0) return;
  Object.assign(drag, {
    pointerId: event.pointerId,
    cardId,
    sourceEl,
    startX: event.clientX,
    startY: event.clientY,
    lastX: event.clientX,
    vx: 0,
    active: false,
    dropZone: null,
  });
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
}

/** Cards inside `container` marked with data-hand-card-id become draggable. */
export function initDrag(container, { onDrop, onTap }) {
  handlers = { onDrop, onTap };
  container.addEventListener('pointerdown', (event) => {
    const slot = event.target.closest('[data-hand-card-id]');
    if (slot) onPointerDown(event, slot.dataset.handCardId, slot);
  });
}
