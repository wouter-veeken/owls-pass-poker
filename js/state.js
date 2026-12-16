// Application state.
//   state: the game, persisted to localStorage.
//   ui:    per-session view state (staging, filters, open selections); never persisted.

import { OWNER, PODIUM_POSITIONS, SAVE_VERSION, STORAGE_KEY } from './config.js';
import { DEFAULT_AVATAR_KEY } from './data/art.js';
import { buildDemoSnapshot } from './data/demo.js';
import { createRound } from './model.js';

export function emptySnapshot() {
  return {
    counters: { card: 1, bet: 1, nom: 1, event: 1 },
    currentPlayerId: null,
    players: [],
    cards: [],
    round: createRound(),
    nominations: [],
    feedEvents: [],
    bountyDraft: null,
    pastBets: [],
    roundResolutions: {},
    nextRoundDraftName: '',
  };
}

export const state = emptySnapshot();

const initialUi = () => ({
  wagerStagingCardIds: [],
  counterStaging: {}, // betId -> { positiveIds: [], curseId: null }
  handViewMode: 'stack',
  handSort: 'default',
  handFilter: 'ALL',
  handSearch: '',
  bountyFilter: 'ALL',
  selectedAwardKey: null,
  nomPolarity: 'PRAISE',
  registerAvatarKey: DEFAULT_AVATAR_KEY,
});

export const ui = initialUi();

export function resetUi() {
  Object.assign(ui, initialUi());
}

export function clearStaging() {
  ui.wagerStagingCardIds = [];
  ui.counterStaging = {};
}

/** Replaces the whole game state in place (other modules hold a reference to `state`). */
export function replaceState(snapshot) {
  const { version, ...next } = structuredClone(snapshot);
  Object.keys(state).forEach((key) => delete state[key]);
  Object.assign(state, emptySnapshot(), next);
}

/** First visit (or unreadable save) starts at the demo table. */
export function loadInitialState() {
  replaceState(loadSavedSnapshot() ?? buildDemoSnapshot());
  if (!state.players.some((p) => p.id === state.currentPlayerId)) {
    state.currentPlayerId = state.players[0]?.id ?? null;
  }
  // This tab is in use, so the signed-in player is online.
  const current = state.players.find((p) => p.id === state.currentPlayerId);
  if (current) current.active = true;
}

/* ---------- Persistence ---------- */

export function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: SAVE_VERSION, ...state }));
  } catch (err) {
    console.warn('Could not persist state to localStorage:', err);
  }
}

/** Returns the saved snapshot (migrated to the current format), or null if there is none. */
export function loadSavedSnapshot() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (!saved || !Array.isArray(saved.players) || !Array.isArray(saved.cards)) return null;
    let snapshot = saved;
    for (let version = saved.version ?? 1; version < SAVE_VERSION; version++) snapshot = MIGRATIONS[version](snapshot);
    return snapshot;
  } catch (err) {
    console.warn('Could not load saved state:', err);
    return null;
  }
}

// v1 (the single-file prototype) stored id counters at the top level, per-player round flags,
// a timer handle in the round, render flags on feed events and an older podium shape.
function migrateV1(saved) {
  const { timerInterval, ...round } = saved.round || {};
  return {
    ...emptySnapshot(),
    currentPlayerId: saved.currentPlayerId,
    counters: {
      card: saved.cardIdCounter || 200,
      bet: saved.betIdCounter || 10,
      nom: saved.nomIdCounter || 10,
      event: saved.eventIdCounter || 100,
    },
    players: saved.players.map(({ id, name, avatarKey, active }) => ({ id, name, avatarKey, active })),
    cards: saved.cards.map((c) => (c.category === 'IRL Lore' ? { ...c, category: 'IRL' } : c)),
    round: { ...createRound(), ...round },
    nominations: saved.nominations || [],
    feedEvents: (saved.feedEvents || []).map(({ isNew, ...evt }) =>
      typeof evt.text === 'string' ? { ...evt, text: evt.text.replaceAll('font-pixel', 'font-display') } : evt),
    bountyDraft: saved.bountyDraft || null,
    pastBets: saved.pastBets || [],
    roundResolutions: Object.fromEntries(
      Object.entries(saved.roundResolutions || {}).map(([num, res]) => [num, migrateResolution(res)]),
    ),
    nextRoundDraftName: saved.nextRoundDraftName || '',
  };
}

export const emptyPodiumSlots = () =>
  Object.fromEntries(PODIUM_POSITIONS.map((pos) => [pos.key, { votes: {}, settled: false, winnerId: null, mintedCardId: null }]));

function migrateResolution(res) {
  if (res.podium?.slots) return res;
  const legacy = res.podium || {};
  const slots = emptyPodiumSlots();
  if (legacy.recorded) {
    const winners = [legacy.firstId, legacy.secondId, legacy.thirdId];
    const minted = legacy.mintedCardIds || [];
    PODIUM_POSITIONS.forEach((pos, i) => {
      slots[pos.key] = { votes: {}, settled: true, winnerId: winners[i] || 'VOID', mintedCardId: minted[i] || null };
    });
  }
  return { ...res, podium: { slots } };
}

// v2 called weekend awards "legendaries" (legendaryKey); v3 renamed three of them.
const RENAMED_AWARDS = { sunrise_gremlin: 'vampire', pilsner_paladin: 'pils_king', overall_mvp: 'all_round_mvp' };

function migrateV2(saved) {
  const renameAwardKey = ({ legendaryKey, ...record }) =>
    (legendaryKey ? { ...record, awardKey: RENAMED_AWARDS[legendaryKey] ?? legendaryKey } : record);
  return { ...saved, cards: saved.cards.map(renameAwardKey), nominations: (saved.nominations || []).map(renameAwardKey) };
}

// Each entry upgrades a save from that version to the next one.
const MIGRATIONS = { 1: migrateV1, 2: migrateV2 };

/* ---------- Mutations shared by game modules ---------- */

const ID_PREFIX = { card: 'c', bet: 'bet', nom: 'nom', event: 'e' };

export function nextId(kind) {
  return `${ID_PREFIX[kind]}-${state.counters[kind]++}`;
}

/** Mints a new card into the game. `fields` come from a model.js card builder; history is text or a list of texts. */
export function addCard(fields, { owner, origin = owner, history = [], timesWagered = 0 }) {
  const card = {
    id: nextId('card'),
    ...fields,
    originallyUnlockedBy: origin,
    currentOwnerId: owner,
    timesWagered,
    history: [].concat(history).map((text) => ({ text })),
  };
  state.cards.push(card);
  return card;
}

export function getCard(id) {
  return state.cards.find((c) => c.id === id);
}

/** Moves cards to a new holder (player id or OWNER.BOUNTY), optionally logging custody. */
export function moveCards(cardIds, ownerId, historyText) {
  return cardIds.map(getCard).filter(Boolean).map((card) => {
    card.currentOwnerId = ownerId;
    delete card.stakedOwnerId;
    if (historyText) card.history.push({ text: typeof historyText === 'function' ? historyText(card) : historyText });
    return card;
  });
}

/** Puts cards on the table as a stake for playerId. */
export function stakeCards(cardIds, playerId) {
  cardIds.map(getCard).filter(Boolean).forEach((card) => {
    card.currentOwnerId = OWNER.STAKED;
    card.stakedOwnerId = playerId;
    card.timesWagered = (card.timesWagered || 0) + 1;
  });
}

export function nowTimestamp() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/** Ids of feed events added since the last render; the feed animates them in once. */
export const freshEventIds = new Set();

export function pushFeedEvent(evt) {
  const entry = { id: nextId('event'), time: nowTimestamp(), ...evt };
  state.feedEvents.push(entry);
  freshEventIds.add(entry.id);
  return entry;
}

/** Adds a LOG line to the feed. `text` is trusted HTML (build it with html``). */
export function logEvent(tone, text, extra = {}) {
  return pushFeedEvent({ kind: 'LOG', tone, text: String(text), ...extra });
}
