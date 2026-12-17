// Small DOM helpers: element lookup, modals, toasts, feed scrolling.

export const byId = (id) => document.getElementById(id);

export const openModal = (id) => byId(id)?.classList.remove('hidden');
export const closeModal = (id) => byId(id)?.classList.add('hidden');
export const isModalOpen = (id) => Boolean(byId(id) && !byId(id).classList.contains('hidden'));

// Escape closes the topmost dismissable modal. The bounty draft is not dismissable: it must be finished.
const DISMISS_ORDER = ['clear-all-modal', 'card-inspector-modal', 'player-modal', 'nominate-modal', 'auth-modal'];

export function closeTopModal() {
  const id = DISMISS_ORDER.find(isModalOpen);
  if (id) closeModal(id);
}

const TOAST_TONES = {
  info: 'bg-gold',
  success: 'bg-sage',
  warn: 'bg-clay',
  neutral: 'bg-rail',
  curse: 'bg-rust',
  legendary: 'bg-[#e9d5ff]',
  holo: 'bg-silver',
};

const TOAST_VISIBLE_MS = 2800;
const TOAST_FADE_MS = 260;

// While a move is being saved to the LAN server, its feedback (toasts, card flights) is held back
// and only shown once the server accepts the move, so a retried move doesn't show it twice.
let heldEffects = null;

export function holdEffects() {
  heldEffects = [];
}

export function releaseEffects() {
  const effects = heldEffects ?? [];
  heldEffects = null;
  effects.forEach((show) => show());
}

export function dropEffects() {
  heldEffects = null;
}

/** Runs `show` now, or once the current move has been saved. */
export function whenSaved(show) {
  if (heldEffects) heldEffects.push(show);
  else show();
}

export function toast(message, tone = 'info') {
  whenSaved(() => showToast(message, tone));
}

function showToast(message, tone) {
  const el = document.createElement('div');
  el.className = `animate-toast pointer-events-auto px-3.5 py-2 rounded-xl border-2 border-ink shadow-hard-4 text-xs font-bold text-ink ${TOAST_TONES[tone] ?? TOAST_TONES.info}`;
  el.textContent = message;
  byId('toast-container').appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
    el.style.opacity = '0';
    el.style.transform = 'translateX(14px)';
    setTimeout(() => el.remove(), TOAST_FADE_MS);
  }, TOAST_VISIBLE_MS);
}

export function scrollFeedToBottom(smooth = true) {
  const el = byId('event-feed-stream');
  if (!el) return;
  requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' }));
}

/** Rect of an element by selector or id, for card flight animations. */
export const rectOf = (selector) => document.querySelector(selector)?.getBoundingClientRect() ?? null;
