// Game rules, timings and enumerations shared across modules.

export const STORAGE_KEY = 'owls_pass_poker_v1';
export const SAVE_VERSION = 4;

export const AWAY_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes out of focus -> Away
export const PRESENCE_POLL_MS = 15_000; // fallback check when background timers are throttled
export const VOTE_DURATION_S = 60;
export const VOTE_URGENT_S = 15;
export const READY_RATIO = 0.75; // share of active players that must Ready up to auto-lock
export const PREVIEW_FILL_TARGET = 50;
export const DESKTOP_MEDIA_QUERY = '(min-width: 768px)';

export const PHASE = Object.freeze({
  OPEN: 'OPEN',
  LOCKED: 'LOCKED',
  VOTING: 'VOTING',
  CLOSED: 'CLOSED',
});

// Pseudo owner ids for cards that are not in a player's hand.
export const OWNER = Object.freeze({
  STAKED: 'STAKED',
  BOUNTY: 'BOUNTY',
});

export const OUTCOME = Object.freeze({
  YES: 'YES',
  NO: 'NO',
  VOID: 'VOID',
});

export const DEFAULT_H2H_VERB = 'owns';

// label: shown on the bet; question: asked during resolution.
// podiumDerived bets settle automatically from the podium vote.
export const BET_TYPES = {
  WINNER: {
    label: (a) => `${a} finishes 1st Place`,
    question: (a) => `${a} finishes 1st place—true?`,
    podiumDerived: true,
  },
  PODIUM: {
    label: (a) => `${a} finishes Top 2`,
    question: (a) => `${a} finishes in the Top 2—true?`,
    podiumDerived: true,
  },
  H2H: {
    label: (a, b, verb) => `${a} ${verb} ${b}`,
    question: (a, b, verb) => `${a} ${verb} ${b}—true?`,
  },
  LAST: {
    label: (a) => `${a} finishes Dead Last`,
    question: (a) => `Did ${a} finish dead last?`,
  },
};

export const PODIUM_POSITIONS = [
  { key: 'first',  pts: 3, label: '1st Place', shortLabel: '1ST', medal: '🥇', artKey: 'podium_1st', bg: 'bg-gold-light', badgeBg: 'bg-gold', text: 'text-[#8a5a36]' },
  { key: 'second', pts: 2, label: '2nd Place', shortLabel: '2ND', medal: '🥈', artKey: 'podium_2nd', bg: 'bg-clay-pale', badgeBg: 'bg-clay', text: 'text-rust-deep' },
  { key: 'third',  pts: 1, label: '3rd Place', shortLabel: '3RD', medal: '🥉', artKey: 'podium_3rd', bg: 'bg-sage-pale', badgeBg: 'bg-sage', text: 'text-forest' },
];

// Praise nominations: 2 co-signs mint a 1 PT card, unanimous upgrades to a 5 PT Silver Star Holo.
export const PRAISE_POINTS = 1;
export const HOLO_POINTS = 5;
export const MIN_COSIGNS_TO_MINT = 2;
