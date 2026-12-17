// Game rules, timings and enumerations shared across modules.

export const STORAGE_KEY = 'owls_pass_poker_v1';
export const SAVE_VERSION = 5;

export const AWAY_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes out of focus -> away (out of the ready check)
// The Ghost of Xaverius: joins in round 4 and bets every third round from then on (js/game/ghost.js).
export const GHOST_ID = 'ghost-xaverius';
export const GHOST_NAME = 'Ghost of Xaverius';
export const GHOST_FIRST_ROUND = 4;
export const GHOST_EVERY_ROUNDS = 3;
export const GHOST_VERBS = [
  'spanks', 'saves', 'embarrasses', 'closely trails', 'haunts', 'outlasts', 'humbles', 'carries', 'betrays', 'ambushes',
  'steamrolls', 'teabags', 'revives', 'outsmarts', 'snipes', 'trash-talks', 'spawn-camps', 'sneaks past', 'rage-quits before',
  'photo-finishes with',
];
export const INACTIVE_AFTER_ROUNDS = 2; // shared table: this many rounds in a row without any action -> inactive
export const PRESENCE_POLL_MS = 15_000; // fallback check when background timers are throttled
export const VOTE_DURATION_S = 60;
export const DRAFT_DURATION_S = 60; // a house-bet winner's time to draft before the bank pays the rest
export const BET_DURATION_S = 120; // betting closes this long after the round's first bet or ready-up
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

// Head-to-head verbs to pick from; players can also type their own.
export const H2H_VERBS = ['owns', 'beats', 'melee-kills', 'dominates'];
export const DEFAULT_H2H_VERB = H2H_VERBS[0];

/** 1st, 2nd, 3rd, 4th, … 11th, 12th, 13th, … 21st. */
export const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

// Two kinds of bet: Finish (WINNER = 1st, LAST, PLACE = an exact place from 2nd) and Head-to-head (H2H).
// label: shown on the bet; question: asked during resolution if the podium vote doesn't settle it.
export const BET_TYPES = {
  WINNER: {
    label: (a) => `${a} finishes 1st`,
    question: (a) => `Did ${a} finish 1st?`,
  },
  LAST: {
    label: (a) => `${a} finishes last`,
    question: (a) => `Did ${a} finish last?`,
  },
  PLACE: {
    label: (a, b, verb, place) => `${a} finishes ${ordinal(place)}`,
    question: (a, b, verb, place) => `Did ${a} finish ${ordinal(place)}?`,
  },
  H2H: {
    label: (a, b, verb) => `${a} ${verb} ${b}`,
    question: (a, b, verb) => `${a} ${verb} ${b}: true?`,
  },
};

export const MIN_EXACT_PLACE = 2; // 1st has its own option
export const EXACT_PLACE_BONUS = 2; // PT for calling the exact place right
export const PRESCIENT_AFTER = 3; // correct exact-place calls that earn the Prescient card

export const PODIUM_POSITIONS = [
  { key: 'first',  pts: 3, label: '1st Place', shortLabel: '1ST', medal: '🥇', artKey: 'podium_1st', bg: 'bg-gold-light', badgeBg: 'bg-gold', text: 'text-[#8a5a36]' },
  { key: 'second', pts: 2, label: '2nd Place', shortLabel: '2ND', medal: '🥈', artKey: 'podium_2nd', bg: 'bg-clay-pale', badgeBg: 'bg-clay', text: 'text-rust-deep' },
  { key: 'third',  pts: 1, label: '3rd Place', shortLabel: '3RD', medal: '🥉', artKey: 'podium_3rd', bg: 'bg-sage-pale', badgeBg: 'bg-sage', text: 'text-forest' },
];

// Praise nominations: 2 co-signs mint a 1 PT card, unanimous upgrades to a 5 PT Silver Star Holo.
export const PRAISE_POINTS = 1;
export const HOLO_POINTS = 5;
export const MIN_COSIGNS_TO_MINT = 2;
