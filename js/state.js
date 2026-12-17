// Application state.
//   state:   the game table. Shared through the LAN server when there is one, otherwise saved in localStorage.
//   session: who is playing on this device. Saved per device, never shared.
//   ui:      per-device view state (staging, filters, open selections); never saved.

import { OWNER, PODIUM_POSITIONS, SAVE_VERSION, STORAGE_KEY } from './config.js';
import { DEFAULT_AVATAR_KEY } from './data/art.js';
import { CARD_CATALOG, getAward } from './data/catalog.js';
import { buildDemoSnapshot } from './data/demo.js';
import { createRound } from './model.js';

export function emptySnapshot() {
  return {
    counters: { card: 1, bet: 1, nom: 1, event: 1 },
    players: [],
    cards: [],
    round: createRound(),
    nominations: [],
    feedEvents: [],
    bountyDraft: null,
    bountyDraftQueue: [], // house-bet winners waiting for their turn to draft
    pastBets: [],
    roundResolutions: {},
    nextRoundDraftName: '',
  };
}

export const state = emptySnapshot();

const SESSION_KEY = 'owls_pass_poker_player';
const AWAY_KEY = 'owls_pass_poker_away';

function readStored(key) {
  try {
    return localStorage.getItem(key) || null;
  } catch {
    return null;
  }
}

function writeStored(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private windows can block storage; the device then forgets this on reload.
  }
}

export const session = {
  playerId: readStored(SESSION_KEY),
  awayOnPurpose: readStored(AWAY_KEY) === '1', // set yourself away; stays that way until you come back
};

export function setSessionPlayer(playerId) {
  session.playerId = playerId ?? null;
  writeStored(SESSION_KEY, session.playerId ?? '');
}

export function setAwayOnPurpose(away) {
  session.awayOnPurpose = away;
  writeStored(AWAY_KEY, away ? '1' : '');
}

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
  authNewName: null, // sign-in step 2: a new player's name
  authPendingPin: null, // and the PIN they typed in step 1
  nextRoundName: null, // what this device typed for the next round's name
  mobileSheet: null, // phone view: which sheet is open ('slip', 'counter', 'hand', 'ranks', 'bounty', 'activity', 'more')
  mobileSheetAnimate: false,
  slip: null, // phone view: the bet being put together
  counterDraft: null, // phone view: the counter-bet being put together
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
  // Saves before v4 stored the signed-in player in the table; that's per device now (see session).
  const { version, currentPlayerId, ...next } = structuredClone(snapshot);
  Object.keys(state).forEach((key) => delete state[key]);
  Object.assign(state, emptySnapshot(), next);
  refreshCatalogText(state.cards);
  // Tables from before inactivity tracking: everyone counts as having acted in the current round.
  state.players.forEach((p) => { p.lastActionRound ??= state.round.number; });
}

/**
 * Cards copy their text from the catalog (or their award) when they're made. Tables saved earlier (in this
 * browser or on the server) get the current titles, texts and catalog prices, except for cards whose value
 * changes during play (De Keet).
 */
function refreshCatalogText(cards = []) {
  cards.forEach((card) => {
    const template = CARD_CATALOG[card.templateKey] ?? (card.awardKey ? getAward(card.awardKey) : undefined);
    if (!template) return;
    ['title', 'effect', 'lore'].forEach((field) => {
      if (template[field] !== undefined) card[field] = template[field];
    });
    if (CARD_CATALOG[card.templateKey] && typeof template.points === 'number' && !template.variablePoints) card.points = template.points;
  });
}

/** Single-device play: load this browser's save; a first visit starts at the demo table as Wouter. */
export function loadLocalState() {
  const saved = loadSavedSnapshot();
  if (!session.playerId) setSessionPlayer(saved?.currentPlayerId ?? 'wouter');
  replaceState(saved ?? buildDemoSnapshot());
  if (!state.players.some((p) => p.id === session.playerId)) setSessionPlayer(state.players[0]?.id);
  // This tab is in use, so the signed-in player is online.
  const current = state.players.find((p) => p.id === session.playerId);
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

// v3 counted the vote timer down in the table; v4 stores the moment voting ends, so every device agrees.
function migrateV3(saved) {
  const { voteTimer = 0, ...round } = saved.round || {};
  return { ...saved, round: { ...round, voteEndsAt: round.phase === 'VOTING' ? Date.now() + voteTimer * 1000 : null } };
}

// v5 removed the Top 2 bet type. Those bets are purged as if they never existed: stakes still on the
// table go back to their owners, and the bets disappear from the feed and from round results.
// It also adds the betting deadline.
function migrateV4(saved) {
  const isTop2 = (bet) => bet?.type === 'PODIUM';
  const top2 = [...(saved.round?.bets || []), ...(saved.pastBets || [])].filter(isTop2);
  const top2Ids = new Set(top2.map((b) => b.id));
  const cards = saved.cards.map((card) => {
    const bet = top2.find((b) => !b.settled && [...b.stakedCardIds, ...(b.counter?.stakedCardIds || []), b.counter?.curseCardId].includes(card.id));
    if (!bet || card.currentOwnerId !== 'STAKED') return card;
    const { stakedOwnerId, ...rest } = card;
    return { ...rest, currentOwnerId: stakedOwnerId, timesWagered: Math.max(0, (card.timesWagered || 1) - 1) };
  });
  return {
    ...saved,
    cards,
    round: { ...saved.round, betEndsAt: null, bets: (saved.round?.bets || []).filter((b) => !isTop2(b)) },
    pastBets: (saved.pastBets || []).filter((b) => !isTop2(b)),
    feedEvents: (saved.feedEvents || []).filter((e) => !(e.kind === 'BET' && top2Ids.has(e.betId))),
    roundResolutions: Object.fromEntries(Object.entries(saved.roundResolutions || {})
      .map(([num, res]) => [num, { ...res, betIds: (res.betIds || []).filter((id) => !top2Ids.has(id)) }])),
  };
}

// Each entry upgrades a save from that version to the next one.
const MIGRATIONS = { 1: migrateV1, 2: migrateV2, 3: migrateV3, 4: migrateV4 };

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
