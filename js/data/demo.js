// The demo table: 5 players, curses, holos, a legendary and 2 played rounds.
// Used on first visit and by the DEMO button. Card content comes from the catalog.

import { OWNER, PHASE, PODIUM_POSITIONS } from '../config.js';
import {
  awardCard, cardFromTemplate, createBet, createPlayer, createRound, historyOf, makeCard, podiumCard,
} from '../model.js';
import { getAward } from './catalog.js';

const PLAYERS = [
  createPlayer('wouter', 'Wouter', 'wouter'),
  createPlayer('dave', 'Dave', 'dave'),
  createPlayer('johnny', 'Johnny', 'johnny'),
  createPlayer('bram', 'Bram', 'bram'),
  createPlayer('bas', 'Bas', 'owl'),
];

const nameOf = (id) => PLAYERS.find((p) => p.id === id)?.name ?? id;
const [FIRST_PLACE] = PODIUM_POSITIONS;

/** Catalog card; history defaults to "Unlocked by <origin>". */
function card(id, key, owner, { history, ...opts } = {}) {
  const origin = opts.origin ?? opts.stakedBy ?? owner;
  return makeCard(id, cardFromTemplate(key), {
    owner,
    ...opts,
    history: historyOf(...(history ?? [`Unlocked by ${nameOf(origin)}`])),
  });
}

function podium(id, roundNum, gameName, winnerId) {
  return makeCard(id, podiumCard(FIRST_PLACE, roundNum, gameName), {
    owner: winnerId,
    history: historyOf(`Awarded to ${nameOf(winnerId)} for ${FIRST_PLACE.label} (Round ${roundNum})`),
  });
}

const potLog = (actorId, text, pot) => ({ kind: 'LOG', tone: 'orange', actorId, text, potPts: pot });

export function buildDemoSnapshot() {
  const cards = [
    card('d-c1', 'babi_pangang_spek', 'wouter', { timesWagered: 1, history: ['Starter card dealt to Wouter'] }),
    card('d-c2', 'comeback_king', 'wouter', { timesWagered: 2, history: ['Unlocked by Wouter (Round 1 Clutch)'] }),
    card('d-c3', 'haters_gonna_hate', 'wouter'),
    card('d-c4', 'airfryer_alchemist', 'wouter', { history: ['Minted as Silver Star Holo (5 PT) for Wouter via unanimous co-sign (Round 2)'] }),
    card('d-c5', 'screen_peeking_gremlin', 'wouter', { history: ['Cursed onto Wouter (3/4 votes) in Round 2'] }),
    card('d-c6', 'certified_hater', null, { stakedBy: 'dave', timesWagered: 2 }),
    card('d-c7', 'babi_gangbang', 'dave', { timesWagered: 1 }),
    card('d-c8', 'warm_beer_sommelier', 'dave', { history: ['Cursed onto Dave (-1 PT) in Round 1'] }),
    card('d-c9', 'router_whisperer', 'johnny', {
      origin: 'wouter', timesWagered: 3, history: ['Unlocked by Wouter', 'Stolen by Johnny from Wouter (Round 1)'],
    }),
    card('d-c10', 'wooden_spoon', null, { stakedBy: 'johnny', timesWagered: 2 }),
    podium('d-c11', 1, 'Trackmania: Cup of the Night', 'johnny'),
    makeCard('d-c12', awardCard(getAward('mister_mom')), {
      owner: 'bram',
      history: historyOf('Crowned One-Off Legendary (5 PT Purple/Gold Holo) for Bram (Round 2)'),
    }),
    card('d-c13', 'comeback_king_ii', 'bram', { timesWagered: 1 }),
    card('d-c14', 'usb_cable_tripper', 'bram', { history: ['Unanimously cursed onto Bram (-3 PT) in Round 2'] }),
    podium('d-c15', 2, 'Mario Kart 8: LAN Cup', 'bas'),
    card('d-c16', 'lan_whisperer', 'bas'),
    card('d-c17', 'master_troll', OWNER.BOUNTY, {
      origin: 'bram', timesWagered: 2, history: ['Unlocked by Bram', 'Forfeited to Bounty Pile (Round 1 House Bet)'],
    }),
    card('d-c18', 'blue_shell_magnet', OWNER.BOUNTY, {
      origin: 'bas', timesWagered: 1, history: ['Unlocked by Bas', 'Forfeited to Bounty Pile (Round 2 House Bet)'],
    }),
    // Night Shift: Wouter holds 2 of 4, so both count double.
    makeCard('d-c19', awardCard(getAward('vampire')), {
      owner: 'wouter', history: historyOf('Crowned One-Off Legendary (5 PT Purple/Gold Holo) for Wouter (Round 1)'),
    }),
    makeCard('d-c20', awardCard(getAward('pils_king')), {
      owner: 'wouter', history: historyOf('Crowned One-Off Legendary (5 PT Purple/Gold Holo) for Wouter (Round 2)'),
    }),
    // Memory cards from the Ghost of Xaverius's deck (Saturday Run and The Keet Years are still undiscovered).
    card('d-c21', 'frozen_pond', 'bas', { history: ['Revealed in the demo'] }),
    card('d-c22', 'those_damn_dogs', 'dave', { history: ['Revealed in the demo'] }),
    card('d-c23', 'facing_worlds', OWNER.BOUNTY, { origin: 'johnny', history: ['Revealed in the demo', 'Forfeited to Bounty Pile (Round 2 House Bet)'] }),
  ];

  const round = {
    ...createRound(3, 'Rocket League: 2v2 Chaos — Round 3', PHASE.OPEN),
    readyPlayerIds: ['dave'],
    bets: [
      createBet({ id: 'd-bet-301', bettorId: 'dave', type: 'H2H', targetA: 'dave', targetB: 'wouter', verb: 'owns', stakedCardIds: ['d-c6'], points: 2 }, nameOf),
      createBet({ id: 'd-bet-302', bettorId: 'johnny', type: 'LAST', targetA: 'bram', stakedCardIds: ['d-c10'], points: 1 }, nameOf),
    ],
  };

  const nominations = [
    {
      id: 'd-nom-1',
      targetId: 'bas',
      nominatorId: 'dave',
      title: 'Clutch Pizza Run',
      lore: '"Delivered piping hot shoarma pizza right before overtime."',
      cosigners: ['dave', 'johnny'],
      minted: false,
      mintedCardId: null,
    },
  ];

  const feed = [
    ['19:15', { kind: 'ROUND_START', roundNum: 1, gameName: 'Trackmania: Cup of the Night — Round 1' }],
    ['19:17', { kind: 'LOG', tone: 'brown', actorId: 'wouter', text: 'placed a <strong>2 PT</strong> bet: <em>"Wouter finishes 1st"</em> (staked Router Whisperer)' }],
    ['19:18', potLog('johnny', 'countered <strong>Wouter</strong> for <strong>2 PT</strong>!', 4)],
    ['19:19', { kind: 'LOG', tone: 'brown', actorId: 'bram', text: 'placed a <strong>2 PT</strong> house bet: <em>"Bram finishes 2nd"</em> (staked Master Troll)' }],
    ['19:20', { kind: 'LOG', tone: 'gold', icon: '🔒', text: '<strong>Round 1 Locked</strong> (4/5 Ready — Match Live!)' }],
    ['19:28', { kind: 'LOG', tone: 'gold', actorId: 'johnny', text: 'claimed 🥇 <strong>1st Place</strong>! Minted <strong>R1 1st Place (+3 PT)</strong>' }],
    ['19:28', { kind: 'LOG', tone: 'green', actorId: 'johnny', text: 'won 1v1 vs. <strong>Wouter</strong> and stole <strong>Router Whisperer</strong>! <strong>Johnny earns +2 PT</strong>' }],
    ['19:29', { kind: 'LOG', tone: 'rust', actorId: 'bram', text: 'lost vs. House — <strong>Master Troll (2 PT)</strong> dropped into the <strong>Bounty Pile</strong>' }],
    ['19:30', { kind: 'ROUND_END', roundNum: 1 }],
    ['19:42', { kind: 'ROUND_START', roundNum: 2, gameName: 'Mario Kart 8: LAN Cup — Round 2' }],
    ['19:44', { kind: 'LOG', tone: 'gold', actorId: 'bram', text: 'was crowned <strong>👑 Mister Mom (5 PT LEGENDARY HOLO)</strong>!' }],
    ['19:46', { kind: 'LOG', tone: 'gold', actorId: 'wouter', text: 'unlocked <strong>✦ Airfryer Alchemist (5 PT SILVER HOLO)</strong> via unanimous co-sign!' }],
    ['19:48', { kind: 'LOG', tone: 'rust', actorId: 'wouter', text: 'was cursed with <strong>☠ Screen-Peeking Gremlin (-2 PT)</strong>!' }],
    ['19:50', { kind: 'LOG', tone: 'gold', icon: '🔒', text: '<strong>Round 2 Locked</strong> (4/5 Ready — Match Live!)' }],
    ['19:58', { kind: 'LOG', tone: 'gold', actorId: 'bas', text: 'claimed 🥇 <strong>1st Place</strong>! Minted <strong>R2 1st Place (+3 PT)</strong>' }],
    ['19:59', { kind: 'LOG', tone: 'rust', actorId: 'bas', text: 'lost vs. House — <strong>Blue Shell Magnet (1 PT)</strong> dropped into the <strong>Bounty Pile</strong>' }],
    ['20:00', { kind: 'ROUND_END', roundNum: 2 }],
    ['20:05', { kind: 'ROUND_START', roundNum: 3, gameName: 'Rocket League: 2v2 Chaos — Round 3' }],
    ['20:06', { kind: 'BET', betId: 'd-bet-301' }],
    ['20:07', { kind: 'BET', betId: 'd-bet-302' }],
    ['20:08', { kind: 'NOMINATION', nomId: 'd-nom-1' }],
  ];

  return {
    counters: { card: 400, bet: 40, nom: 20, event: 200 },
    players: PLAYERS.map((p) => ({ ...p })),
    cards,
    round,
    nominations,
    feedEvents: feed.map(([time, evt], i) => ({ id: `de-${i + 1}`, time, ...evt })),
    bountyDraft: null,
    pastBets: [],
    roundResolutions: {},
    nextRoundDraftName: '',
  };
}
