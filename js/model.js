// Pure constructors and predicates for game records. No state access, no DOM.

import { CARD_CATALOG } from './data/catalog.js';
import { BET_TYPES, DEFAULT_H2H_VERB, HOLO_POINTS, MIN_EXACT_PLACE, OWNER, PHASE } from './config.js';

/* ---------- Cards ---------- */

export const isCurseCard = (card) => Boolean(card && (card.isCursed || card.points < 0));

export const sumPoints = (cards) => cards.reduce((sum, card) => sum + (card?.points || 0), 0);

export const historyOf = (...texts) => texts.map((text) => ({ text }));

export const curseTrigger = (points) =>
  `Cursed Hot-Potato Card (${points} PT). Attach to a 1v1 counter-bet and win to force it onto your opponent!`;

export const holoTrigger = (cosigns, quorum) =>
  `Unanimously co-signed spontaneous IRL moment (${cosigns}/${quorum} co-signs) — Silver Star Holo.`;

export const praiseTrigger = (cosigns) => `Peer-cosigned spontaneous IRL moment (${cosigns} co-signs).`;

export function cardFromTemplate(key) {
  const template = CARD_CATALOG[key];
  if (!template) throw new Error(`Unknown card template: ${key}`);
  const trigger = template.trigger ?? (template.isCursed ? curseTrigger(template.points) : undefined);
  return { ...template, templateKey: key, trigger };
}

export const podiumCard = (pos, roundNum, gameName) => ({
  title: `R${roundNum} ${pos.label}`,
  points: pos.pts,
  category: 'Podium',
  artKey: pos.artKey,
  trigger: `Finished ${pos.label} in Round ${roundNum}: ${gameName}.`,
  lore: `"${pos.label} glory in ${gameName} — earned ${pos.pts} PT at the table."`,
});

/** Which predefined card this is, for sets: 'award:<key>', 'card:<catalog key>', or null for one-offs. */
export const cardIdentity = (card) =>
  (card.awardKey ? `award:${card.awardKey}` : card.templateKey ? `card:${card.templateKey}` : null);

/** Set multiplier: at least half the set (rounded up) doubles, the full set quadruples. */
export const setMultiplier = (held, total) => (held >= total ? 4 : held >= Math.ceil(total / 2) ? 2 : 1);

/** Card trigger text for a one-off weekend award. */
export const awardTrigger = (award) => `One-Off Weekend ${award.curse ? 'Curse' : 'Award'} — ${award.achievement}.`;

/** Fields a nomination copies from the award it is for. */
export const awardFields = (award) => ({
  awardKey: award.key,
  title: award.title,
  lore: award.lore,
  artKey: award.artKey,
  badge: award.badge,
  trigger: awardTrigger(award),
  ...(award.curse ? { isCursed: true } : { isLegendary: true, points: award.points }),
});

/** Purple/gold holo for a one-off award, built from an award's (or its nomination's) fields. */
export const legendaryCard = ({ title, lore, artKey, awardKey, trigger, points = HOLO_POINTS }) => ({
  title, lore, artKey, awardKey, trigger, points, isHolo: true, isLegendary: true, category: '1-Off Legend',
});

/** Cursed hot potato at the given (vote-scaled) points. Curse awards keep their achievement in the trigger. */
export const curseCard = ({ title, lore, artKey, awardKey, trigger }, points) => ({
  title,
  lore,
  points,
  isCursed: true,
  artKey: artKey || 'curse_skull',
  category: awardKey ? '1-Off Curse' : 'Curse',
  trigger: [trigger, curseTrigger(points)].filter(Boolean).join(' '),
  ...(awardKey && { awardKey }),
});

/** The card an award mints. Curse awards start at -1 PT and deepen with more co-signs. */
export const awardCard = (award) => (award.curse ? curseCard(awardFields(award), -1) : legendaryCard(awardFields(award)));

export const exactPlaceBonusCard = (betLabel, points, roundNum) => ({
  title: 'Spot On',
  points,
  category: 'Bank Mint',
  artKey: 'bank_mint',
  trigger: `Called the exact place: "${betLabel}"`,
  lore: `"Exactly as predicted in Round ${roundNum}."`,
});

/** Saturday Run's extra point for a won bet. */
export const runnersHighCard = (roundNum) => ({
  title: 'Runner’s High',
  points: 1,
  category: 'Bank Mint',
  artKey: 'bank_mint',
  trigger: `Won a bet with Saturday Run in the stake (Round ${roundNum}).`,
  lore: '"Still faster than the rest of you."',
});

export const bankMintCard = (betLabel, points, roundNum) => ({
  title: `Called It: ${betLabel.split(' ')[0]}`,
  points,
  category: 'Bank Mint',
  artKey: 'bank_mint',
  trigger: `Won a ${points} PT House Bet: "${betLabel}"`,
  lore: `"Prophecy fulfilled in Round ${roundNum}. Paid by the Central Bank."`,
});

/**
 * Turns card fields into a card instance with ownership and provenance.
 * owner: a player id or OWNER.BOUNTY. stakedBy: player whose bet currently holds the card.
 */
export function makeCard(id, fields, { owner, stakedBy, origin = stakedBy ?? owner, timesWagered = 0, history = [] } = {}) {
  return {
    id,
    ...fields,
    originallyUnlockedBy: origin,
    currentOwnerId: stakedBy ? OWNER.STAKED : owner,
    ...(stakedBy && { stakedOwnerId: stakedBy }),
    timesWagered,
    history,
  };
}

export function safeImageUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  return /^https?:\/\/\S+$/i.test(trimmed) ? trimmed : '';
}

/* ---------- Players & rounds ---------- */

export const createPlayer = (id, name, avatarKey) => ({ id, name, avatarKey, active: true });

export const createRound = (number = 0, gameName = '', phase = PHASE.CLOSED) => ({
  number,
  gameName,
  phase,
  readyPlayerIds: [],
  bets: [],
  betEndsAt: null, // set at the round's first bet or ready-up
  voteEndsAt: null, // set when voting starts
});

export function suggestNextRoundName(lastGameName, nextNum) {
  const base = (lastGameName || '').trim();
  if (!base) return `Owl's Pass Poker — Round ${nextNum}`;
  const bump = (num) => parseInt(num, 10) + 1;
  if (/(round\s*)(\d+)/i.test(base)) return base.replace(/(round\s*)(\d+)/i, (_, prefix, num) => `${prefix}${bump(num)}`);
  if (/(#\s*)(\d+)/.test(base)) return base.replace(/(#\s*)(\d+)/, (_, prefix, num) => `${prefix}${bump(num)}`);
  if (/(\s+)(\d+)(\s*)$/.test(base)) return base.replace(/(\s+)(\d+)(\s*)$/, (_, sp, num, tail) => `${sp}${bump(num)}${tail}`);
  return `${base} — Round ${nextNum}`;
}

/* ---------- Bets ---------- */

export const normalizeVerb = (verb) => (verb || '').trim() || DEFAULT_H2H_VERB;

/** nameOf(playerId) -> display name; used to build the human-readable label. */
export function createBet({ id, bettorId, type, targetA, targetB, verb, place, stakedCardIds, points }, nameOf) {
  const isH2H = type === 'H2H';
  const finalVerb = normalizeVerb(verb);
  const finalPlace = type === 'PLACE' ? Math.max(MIN_EXACT_PLACE, Math.round(Number(place)) || MIN_EXACT_PLACE) : null;
  return {
    id,
    bettorId,
    type,
    targetA,
    targetB: isH2H ? targetB : null,
    verb: isH2H ? finalVerb : null,
    place: finalPlace,
    label: BET_TYPES[type].label(nameOf(targetA), nameOf(targetB), finalVerb, finalPlace),
    stakedCardIds,
    points,
    counter: null,
    votes: {},
    settled: false,
    outcome: null,
  };
}

/** Identifies "the same bet" so a round can't hold duplicates. */
export function betSignature({ type, targetA, targetB, verb, place }) {
  const isH2H = type === 'H2H';
  return [
    type,
    (targetA || '').trim(),
    isH2H ? normalizeVerb(verb).toLowerCase() : '',
    isH2H ? (targetB || '').trim() : '',
    type === 'PLACE' ? Number(place) : '',
  ].join('|');
}

export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
