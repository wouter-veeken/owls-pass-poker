// Nominations: one-off Legendary awards and custom Praise/Curse cards, minted by peer co-signs.
//   Praise:    2 co-signs = 1 PT card; unanimous = 5 PT Silver Star Holo.
//   Legendary: 2 co-signs = 5 PT purple/gold holo.
//   Curse:     2 co-signs = -1 PT, majority = -2 PT, unanimous = -3 PT.

import { HOLO_POINTS, MIN_COSIGNS_TO_MINT, PRAISE_POINTS } from '../config.js';
import { html } from '../core/html.js';
import { getLegendaryAward } from '../data/catalog.js';
import { curseTrigger, holoTrigger, legendaryCard, praiseTrigger, safeImageUrl } from '../model.js';
import {
  cursePointsFor, getActivePlayers, getCard, getNomination, getNominationQuorum, getPlayer, isLegendaryAwardTaken, playerName,
} from '../selectors.js';
import { addCard, logEvent, nextId, pushFeedEvent, state, ui } from '../state.js';
import { closeModal, scrollFeedToBottom, toast } from '../ui/dom.js';
import { commit } from '../ui/render.js';

function addNomination(fields) {
  const me = state.currentPlayerId;
  const nom = { id: nextId('nom'), nominatorId: me, cosigners: [me], minted: false, mintedCardId: null, ...fields };
  state.nominations.push(nom);
  pushFeedEvent({ kind: 'NOMINATION', nomId: nom.id });
  closeModal('nominate-modal');
  return nom;
}

export function nominateLegendary(awardKey, targetId) {
  const award = getLegendaryAward(awardKey);
  if (!award || isLegendaryAwardTaken(awardKey)) return;
  if (!targetId || targetId === state.currentPlayerId) return toast('Pick a friend to nominate for this Legendary award!', 'warn');

  addNomination({
    targetId,
    title: award.title,
    lore: award.lore,
    isLegendary: true,
    legendaryKey: award.key,
    artKey: award.artKey,
    badge: award.badge,
    trigger: award.trigger,
  });
  ui.selectedLegendaryKey = null;
  toast(`Nominated ${playerName(targetId)} for Legendary "${award.title}"!`, 'info');
  commit();
  scrollFeedToBottom();
}

/** form: { targetId, title, lore, imageUrl, isCurse } from the nominate modal. */
export function submitCustomNomination({ targetId, title, lore, imageUrl, isCurse }) {
  if (!title) return toast('Enter a card title first!', 'warn');
  if (targetId === state.currentPlayerId) return toast('Nice try — you cannot nominate yourself!', 'warn');
  if (imageUrl && !safeImageUrl(imageUrl)) return toast('Image URL must start with http:// or https://', 'warn');

  const loreText = lore || (isCurse ? 'Cursed by the table. Pass this hot potato in a 1v1 counter-bet!' : 'Witnessed live at the table.');
  addNomination({
    targetId,
    title,
    lore: loreText.startsWith('"') ? loreText : `"${loreText}"`,
    imageUrl: imageUrl || null,
    isCursed: isCurse,
  });
  const targetName = playerName(targetId);
  toast(isCurse ? `Posted Curse vote "${title}" against ${targetName}!` : `Nominated ${targetName} for "${title}"!`, isCurse ? 'curse' : 'warn');
  commit();
  scrollFeedToBottom();
}

export function cosignNomination(nomId) {
  const nom = getNomination(nomId);
  const me = state.currentPlayerId;
  if (!nom) return;
  if (me === nom.targetId) return toast('Recipients cannot co-sign their own card!', 'warn');
  if (nom.cosigners.includes(me)) return;
  nom.cosigners.push(me);
  advanceNomination(nom);
  commit();
}

/** Instant consensus: every active player except the recipient co-signs. */
export function cosignAll(nomId) {
  const nom = getNomination(nomId);
  if (!nom || (nom.minted && nom.cosigners.length >= getNominationQuorum(nom))) return;
  getActivePlayers().forEach((p) => {
    if (p.id !== nom.targetId && !nom.cosigners.includes(p.id)) nom.cosigners.push(p.id);
  });
  advanceNomination(nom, { forceUnanimous: true });
  commit();
  scrollFeedToBottom();
}

/** Mints or upgrades the nomination's card to match its current co-sign count. */
function advanceNomination(nom, { forceUnanimous = false } = {}) {
  const quorum = getNominationQuorum(nom);
  const count = nom.cosigners.length;
  const unanimous = forceUnanimous || count >= quorum;
  const context = {
    nom,
    quorum,
    count,
    unanimous,
    canMint: unanimous || count >= MIN_COSIGNS_TO_MINT,
    targetName: getPlayer(nom.targetId)?.name ?? 'Player',
    round: state.round.number,
    card: nom.minted ? getCard(nom.mintedCardId) : null,
  };
  if (nom.isCursed) advanceCurse(context);
  else advancePraise(context);
}

function mintNominationCard(nom, fields, history) {
  const card = addCard({ ...fields, title: nom.title, lore: nom.lore, imageUrl: nom.imageUrl || null }, { owner: nom.targetId, history });
  nom.minted = true;
  nom.mintedCardId = card.id;
  return card;
}

function advanceCurse({ nom, quorum, count, unanimous, canMint, targetName, round, card }) {
  const points = unanimous ? -3 : cursePointsFor(count, quorum);
  const curseFields = { points, trigger: curseTrigger(points) };

  if (!nom.minted && canMint) {
    mintNominationCard(nom, { ...curseFields, isCursed: true, category: 'Curse', artKey: 'curse_skull' }, unanimous
      ? `Unanimously cursed onto ${targetName} (${points} PT) in Round ${round}`
      : `Cursed onto ${targetName} (${points} PT, ${count}/${quorum} votes) in Round ${round}`);
    logEvent('rust', html`was ${unanimous ? 'unanimously ' : ''}cursed with <strong>☠ ${nom.title} (${points} PT)</strong>!`, { actorId: nom.targetId });
    toast(unanimous
      ? `☠ Unanimous curse! "${nom.title}" (${points} PT) landed on ${targetName}!`
      : `☠ Cursed ${targetName} with "${nom.title}" (${points} PT)!`, 'warn');
  } else if (card && points < card.points) {
    Object.assign(card, curseFields);
    card.history.push({ text: `Curse deepened to ${points} PT (${count}/${quorum} votes)` });
    logEvent('rust', html`<strong>☠ ${nom.title}</strong> deepened to <strong>${points} PT</strong>!`, { actorId: nom.targetId });
    toast(`☠ "${nom.title}" deepened to ${points} PT!`, 'warn');
  }
}

function advancePraise({ nom, quorum, count, unanimous, canMint, targetName, round, card }) {
  if (!nom.minted && canMint) {
    if (nom.isLegendary) {
      const award = { key: nom.legendaryKey, title: nom.title, artKey: nom.artKey, trigger: nom.trigger, lore: nom.lore };
      mintNominationCard(nom, legendaryCard(award), `Crowned One-Off Legendary (5 PT Purple/Gold Holo) for ${targetName} (Round ${round})`);
      logEvent('gold', html`was crowned <strong>👑 ${nom.title} (5 PT LEGENDARY HOLO)</strong>!`, { actorId: nom.targetId });
      toast(`👑 Crowned ${targetName} with Legendary "${nom.title}" (5 PT)!`, 'legendary');
    } else if (unanimous) {
      mintNominationCard(nom, holoFields(count, quorum, nom.artKey), `Minted as Silver Star Holo (5 PT) for ${targetName} via unanimous co-sign (Round ${round})`);
      logEvent('gold', html`unlocked <strong>✦ ${nom.title} (5 PT SILVER HOLO)</strong> via unanimous co-sign!`, { actorId: nom.targetId });
      toast(`Unanimous! Minted ✦ SILVER HOLO "${nom.title}" (5 PT) into ${targetName}'s hand!`, 'holo');
    } else {
      mintNominationCard(nom, {
        points: PRAISE_POINTS,
        isHolo: false,
        category: 'IRL',
        artKey: nom.artKey || 'snack_alchemist',
        trigger: praiseTrigger(count),
      }, `Minted for ${targetName} via peer co-sign (Round ${round})`);
      logEvent('gold', html`unlocked <strong>${nom.title} (1 PT)</strong> via peer co-signs!`, { actorId: nom.targetId });
      toast(`Minted "${nom.title}" (1 PT) into ${targetName}'s hand!`, 'success');
    }
  } else if (card && unanimous && !nom.isLegendary && !(card.isHolo && card.points >= HOLO_POINTS)) {
    Object.assign(card, holoFields(count, quorum, card.artKey));
    card.history.push({ text: `Upgraded to Silver Star Holo (5 PT) via unanimous co-sign (Round ${round})` });
    logEvent('gold', html`<strong>✦ ${nom.title}</strong> hit unanimous co-sign — gained <strong>Silver Star Holo</strong> &amp; upgraded to <strong>5 PT</strong>!`, { actorId: nom.targetId });
    toast(`Unanimous! "${nom.title}" gained ✦ Silver Star Holo & became 5 PT!`, 'holo');
  }
}

const holoFields = (count, quorum, artKey) => ({
  points: HOLO_POINTS,
  isHolo: true,
  category: 'IRL',
  artKey: artKey || 'snack_alchemist',
  trigger: holoTrigger(count, quorum),
});
