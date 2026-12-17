// Every predefined card is defined here exactly once.
// Instances in the demo seed, starter hands and +50 previews are all built from these templates
// (see model.js: cardFromTemplate). Curse templates get their trigger text from curseTrigger().

const STARTER_TRIGGER = 'Starter deck: dealt to every player who joins the table.';
const MEMORY_TRIGGER = 'Memory card from the Ghost of Xaverius’s secret deck.';
const ROUND_CARD_TRIGGER = 'Dealt to every active player at the start of a round.';

// Sets: hold at least half of a set's cards (rounded up) and each of them counts double; hold the
// whole set and each counts four times. Cards join a set through their `set` field (awards too).
export const SETS = {
  legendary_plays: { name: 'Legendary Plays', short: 'Legendary Plays', icon: '🏆' },
  night_shift: { name: 'Night Shift', short: 'Night Shift', icon: '🌙' },
  are_we_cooked: { name: 'Chopped ’n cooked', short: 'Chopped ’n cooked', icon: '🔥' },
  geeks_r_us: { name: 'Geeks ’r Us', short: 'Geeks ’r Us', icon: '💾' },
  random_access_memories: { name: 'Random Access Memories', short: 'RAM', icon: '📼' },
  // Round cards come from an endless deck, so everyone would complete this set: no set bonus.
  occupational_hazards: { name: 'Occupational Hazards', short: 'Hazards', icon: '⚠️', noBonus: true },
};

export const CARD_CATALOG = {
  // Starter deck (see STARTER_HAND)
  babi_pangang_spek: {
    title: 'Babi Pangang Spek', points: 3, category: 'Starter', artKey: 'babi_spek',
    trigger: STARTER_TRIGGER,
    lore: '"Don’t forget."',
  },
  lukewarm_beer: {
    title: 'Lukewarm Beer', points: 1, category: 'Starter', artKey: 'lukewarm_beer',
    trigger: STARTER_TRIGGER,
    lore: '"Anyone going downstairs? No? Never mind."',
  },
  blue_screen_of_death: {
    title: 'Blue Screen of Death', points: 2, category: 'Starter', artKey: 'blue_screen',
    trigger: STARTER_TRIGGER,
    lore: '"It worked fine at home."',
  },

  // Memory cards: the Ghost of Xaverius's secret deck. Unique, and the only cards with effects
  // (see js/game/memory-effects.js). An effect applies to the bet its card is staked on; De Keet is the exception.
  facing_worlds: {
    title: 'Facing Worlds', points: 4, category: 'Memory', memory: true, set: 'random_access_memories', artKey: 'facing_worlds',
    trigger: MEMORY_TRIGGER,
    effect: 'Capture the Flag: once, when you win a bet with this card in the stake, also take the most valuable card from the Bounty Pile. Then this card returns to the Bounty Pile, like a flag returning to base.',
    lore: '"It’s not a LAN until someone says: Facing Worlds?"',
  },
  frozen_pond: {
    title: 'Frozen Pond', points: 1, category: 'Memory', memory: true, set: 'random_access_memories', artKey: 'frozen_pond',
    trigger: MEMORY_TRIGGER,
    effect: 'Once: add this card to a bet to keep any other staked cards, even if you lose the bet. Frozen Pond then melts into the Bounty Pile.',
    lore: '"He didn’t fall in. We’re still disappointed."',
  },
  saturday_run: {
    title: 'Saturday Run', points: 3, category: 'Memory', memory: true, set: 'random_access_memories', artKey: 'saturday_run',
    trigger: MEMORY_TRIGGER,
    effect: 'Runner’s high: every bet you win with this card in the stake pays 1 PT extra.',
    lore: '"5 km before breakfast. The rest of us watched from the window."',
  },
  those_damn_dogs: {
    title: 'Those Damn Dogs', points: 4, category: 'Memory', memory: true, set: 'random_access_memories', artKey: 'those_damn_dogs',
    trigger: MEMORY_TRIGGER,
    effect: 'Once: when you win a 1v1 with this card in your stake, also take a random card from your opponent’s hand. Then the dogs run off into the Bounty Pile.',
    lore: '"Dat doet-ie normaal nooit!"',
  },
  the_keet_years: {
    title: 'De Keet', points: 2, variablePoints: true, // its value changes during play (memory-effects.js) category: 'Memory', memory: true, set: 'random_access_memories', artKey: 'the_keet',
    trigger: MEMORY_TRIGGER,
    effect: 'Use it or lose it: +1 PT every time it’s staked, −1 PT every round it’s held in hand. Awarded at end of round.',
    lore: '"Before Ulenpas, there was the keet."',
  },

  // Round cards: every active player gets one at the start of each round, drawn from an endless deck (see dealRoundCards).
  eye_bleach: {
    title: 'Eye Bleach', points: 1, category: 'Round Card', set: 'occupational_hazards', artKey: 'eye_bleach',
    trigger: ROUND_CARD_TRIGGER,
    lore: '"What’s been seen on a 100-inch projector can’t be unseen."',
  },
  courtesy_flush: {
    title: 'Courtesy Flush', points: 1, category: 'Round Card', set: 'occupational_hazards', artKey: 'courtesy_flush',
    trigger: ROUND_CARD_TRIGGER,
    lore: '"Whoever was in here last: we know. We all know."',
  },
  chainsaw_lullaby: {
    title: 'Chainsaw Lullaby', points: 1, category: 'Round Card', set: 'occupational_hazards', artKey: 'chainsaw_lullaby',
    trigger: ROUND_CARD_TRIGGER,
    lore: '"Somewhere between a lawnmower and a dying walrus."',
  },
  dropshot: {
    title: 'Dropshot', points: 1, category: 'Round Card', set: 'occupational_hazards', artKey: 'dropshot',
    trigger: ROUND_CARD_TRIGGER,
    lore: '"Tastes like licorice and bad decisions."',
  },
  beer_farts: {
    title: 'Beer Farts', points: 1, category: 'Round Card', set: 'occupational_hazards', artKey: 'beer_farts',
    trigger: ROUND_CARD_TRIGGER,
    lore: '"It’s not the beer talking. It’s worse."',
  },
  patio_chair_hernia: {
    title: 'Patio Chair Hernia', points: 1, category: 'Round Card', set: 'occupational_hazards', artKey: 'patio_chair_hernia',
    trigger: ROUND_CARD_TRIGGER,
    lore: '"Borrowed from the garden. Your back will file a complaint."',
  },
  cable_spaghetti: {
    title: 'Cable Spaghetti', points: 1, category: 'Round Card', set: 'occupational_hazards', artKey: 'cable_spaghetti',
    trigger: ROUND_CARD_TRIGGER,
    lore: '"Only scissors can help us now."',
  },
  vr_uppercut: {
    title: 'VR Uppercut', points: 1, category: 'Round Card', set: 'occupational_hazards', artKey: 'vr_uppercut',
    trigger: ROUND_CARD_TRIGGER,
    lore: '"Keep your distance: furious windmilling can start at any moment."',
  },

  // Automatic cards: earned by what you do, not handed out. Secret ones aren't mentioned anywhere until earned.
  prescient: {
    title: 'Prescient', points: 3, category: 'Achievement', artKey: 'prescient', secret: true,
    trigger: 'Called it exactly. Three times.',
    lore: '"Saw that coming."',
  },

  // IRL lore
  babi_spek_foil: {
    title: 'Babi Spek (Foil)', points: 2, category: 'IRL', artKey: 'babi_spek',
    trigger: 'Eat a full portion mid-match without dropping a round.',
    lore: '"One hand on the mouse, one on the saté."',
  },
  babi_gangbang: {
    title: 'Babi Gangbang', points: 3, category: 'IRL', artKey: 'babi_gangbang',
    trigger: 'Unite the table around a catastrophic late-night feast.',
    lore: '"Four forks entered. One wok survived."',
  },
  snack_alchemist: {
    title: 'Snack Alchemist', points: 1, category: 'IRL', artKey: 'snack_alchemist',
    trigger: 'Bring the highest-rated snack of the night.',
    lore: '"Garlic dip so strong it grants +2 vision."',
  },
  lan_whisperer: {
    title: 'LAN Whisperer', points: 1, category: 'IRL', artKey: 'lan_whisperer',
    trigger: 'Fix someone’s broken switch / IP config in under 2 min.',
    lore: '"Try not plugging the router into itself."',
  },
  airfryer_alchemist: {
    title: 'Airfryer Alchemist', points: 5, isHolo: true, category: 'IRL', artKey: 'snack_alchemist',
    trigger: 'Unanimously co-signed spontaneous IRL moment (4/4 co-signs) — Silver Star Holo.',
    lore: '"Delivered two trays of bitterballen at 01:45 AM with zero casualties."',
  },
  airfryer_legend: {
    title: 'Airfryer Legend', points: 5, isHolo: true, category: 'IRL', artKey: 'babi_spek',
    lore: '"Crisped bitterballen at 02:14 AM without burning a single roof of mouth."',
  },
  router_whisperer: {
    title: 'Router Whisperer', points: 2, category: 'IRL', artKey: 'lan_whisperer',
    trigger: 'Bring the router back to life before anyone notices the lag.',
    lore: '"Unplugged it, plugged it back in, demanded eternal worship."',
  },
  midnight_overlord: {
    title: 'Midnight Overlord', points: 5, isHolo: true, category: 'IRL', artKey: 'comeback_king',
    lore: '"Unanimously crowned after a miracle 4-round sweep."',
  },

  // In-game feats
  comeback_king: {
    title: 'Comeback King', points: 3, category: 'In-Game', artKey: 'comeback_king',
    trigger: 'Win 1st place after sitting dead last on Lap 2.',
    lore: '"Never celebrate until the blue shell lands."',
  },
  comeback_king_ii: {
    title: 'Comeback King II', points: 3, category: 'In-Game', artKey: 'comeback_king',
    trigger: 'Reverse-sweep a lobby after talking smack.',
    lore: '"Call an ambulance—but not for me."',
  },
  haters_gonna_hate: {
    title: 'H8rs Gonna H8', points: 1, category: 'In-Game', artKey: 'haters_gonna_hate',
    trigger: 'Win a match right after getting trash-talked.',
    lore: '"The salt only makes victory sweeter."',
  },
  certified_hater: {
    title: 'Certified Hater', points: 2, category: 'In-Game', artKey: 'certified_hater',
    trigger: 'Counter-bet a friend and steal their best card.',
    lore: '"I don’t need to win. I just need you to lose."',
  },
  wooden_spoon: {
    title: '0-3 Wooden Spoon', points: 1, category: 'In-Game', artKey: 'wooden_spoon',
    trigger: 'Finish dead last three matches in a row.',
    lore: '"Consistency is still a form of greatness."',
  },
  master_troll: {
    title: 'Master Troll', points: 2, category: 'In-Game', artKey: 'master_troll',
    trigger: 'Sabotage 1st place purely for chaos, finishing 3rd.',
    lore: '"It’s not about points. It’s about the message."',
  },
  blue_shell_magnet: {
    title: 'Blue Shell Magnet', points: 1, category: 'In-Game', artKey: 'certified_hater',
    trigger: 'Hit 1st place for 0.4 seconds and paid the ultimate price.',
    lore: '"Spikes from orbit with 20 meters left to the finish line."',
  },

  // Bank
  called_it_legend: {
    title: 'Called It: Legend', points: 3, category: 'Bank Mint', artKey: 'bank_mint',
    lore: '"Prophecy fulfilled against absurd odds."',
  },

  // Cursed hot potatoes
  screen_peeking_gremlin: {
    title: 'Screen-Peeking Gremlin', points: -2, isCursed: true, category: 'Curse', artKey: 'curse_skull',
    lore: '"Caught glancing across the table during a 1v1 clutch."',
  },
  warm_beer_sommelier: {
    title: 'Warm Beer Sommelier', points: -1, isCursed: true, category: 'Curse', artKey: 'curse_skull',
    lore: '"Forgot to restock the fridge before Night 2 kicked off."',
  },
  usb_cable_tripper: {
    title: 'USB Cable Tripper', points: -3, isCursed: true, category: 'Curse', artKey: 'curse_skull',
    lore: '"Unplugged the switch mid-overtime and blamed gravity."',
  },

};

export const STARTER_HAND = ['babi_pangang_spek', 'lukewarm_beer', 'blue_screen_of_death'];

/** The endless deck that round cards are drawn from. */
export const ROUND_CARD_DECK = [
  'eye_bleach', 'courtesy_flush', 'chainsaw_lullaby', 'dropshot', 'beer_farts', 'patio_chair_hernia', 'cable_spaghetti', 'vr_uppercut',
];

// Cycled through when filling a hand or the Bounty Pile with +50 preview cards.
export const PREVIEW_POOL = [
  'babi_pangang_spek', 'babi_gangbang', 'certified_hater', 'haters_gonna_hate', 'comeback_king',
  'master_troll', 'snack_alchemist', 'lan_whisperer', 'wooden_spoon',
  'airfryer_legend', 'blue_shell_magnet', 'router_whisperer', 'called_it_legend', 'midnight_overlord',
  'babi_spek_foil',
];

// One-off weekend awards, handed out through the Nominate menu. Each can be awarded once.
// Keys are stable ids stored in saves; titles can change freely (living_legend is now Absolute Cinema).
// An award mints a purple/gold holo worth `points`; a `curse` award mints a vote-scaled curse (-1 to -3 PT).
export const AWARDS = [
  {
    key: 'all_round_mvp', set: 'legendary_plays', title: 'All-Round MVP', points: 10, badge: 'WEEKEND HERO', artKey: 'leg_mvp',
    achievement: 'Hero of the weekend, on and off the screen',
    lore: '"Carried the team, the vibe and the groceries."',
  },
  {
    key: 'living_legend', set: 'legendary_plays', title: 'Absolute Cinema', points: 10, badge: 'GREATEST PLAY', artKey: 'absolute_cinema',
    achievement: 'Most legendary in-game moment',
    lore: '"Clip it. Frame it. Retire the jersey."',
  },
  {
    key: 'vampire', set: 'night_shift', title: 'Vampire', points: 5, badge: 'LAST TO BED', artKey: 'vampire',
    achievement: 'Always last to bed',
    lore: '"I’ll sleep when the server goes down."',
  },
  {
    key: 'pils_king', set: 'night_shift', title: 'Prince of Pils', points: 5, badge: 'MOST BEERS', artKey: 'pils_king',
    achievement: 'Downed the most beer',
    lore: '"Building his castle, one can at a time."',
  },
  {
    key: 'foul_owl', set: 'night_shift', title: 'Foul Owl', points: 5, badge: 'DIRTIEST JOKE', artKey: 'foul_owl',
    achievement: 'Told the dirtiest joke',
    lore: '"You kiss your mother with that mouth?"',
  },
  {
    key: 'mister_mom', set: 'are_we_cooked', title: 'Mister Mom', points: 5, badge: 'CREW CARETAKER', artKey: 'leg_mom',
    achievement: 'Biggest contribution to the household',
    lore: '"Did you eat? Did you drink water? Whose plate is this?"',
  },
  {
    key: 'kitchen_princess', set: 'are_we_cooked', title: 'Kitchen Princess', points: 5, badge: 'BEST MEAL', artKey: 'kitchen_princess',
    achievement: 'Cooked the best meal of the weekend',
    lore: '"Seconds are mandatory."',
  },
  {
    key: 'stair_master', set: 'night_shift', title: 'Stair Master', points: 3, badge: 'BEER RUNNER', artKey: 'stair_master',
    achievement: 'Fetched the most beer for others',
    lore: '"You getting up? I’ll have another one, thanks."',
  },
  {
    key: 'tech_support', set: 'geeks_r_us', title: 'Tech Support', points: 3, badge: 'HELPDESK', artKey: 'tech_support',
    achievement: 'Gave the most tech support to others',
    lore: '"This call may be recorded for quality and training purposes."',
  },
  {
    key: 'captain_seedbeard', set: 'geeks_r_us', title: 'Captain Seedbeard', points: 3, badge: 'SHARING IS CARING', artKey: 'captain_seedbeard',
    achievement: 'Supplied others with warez',
    lore: '"Yarrr."',
  },
  {
    key: 'backstabber', set: 'legendary_plays', title: 'Backstabber', points: 3, badge: 'MEANEST TROLL', artKey: 'backstabber',
    achievement: 'Pulled the meanest in-game troll or backstab',
    lore: '"It’s not about the winning. It’s about the making you lose."',
  },
  {
    key: 'sleepyhead', title: 'Sleepyhead', curse: true, badge: 'FIRST TO BED', artKey: 'sleepyhead',
    achievement: 'Always first to bed',
    lore: '"Golly, look at the time!"',
  },
];

export const getAward = (key) => AWARDS.find((a) => a.key === key);

/** Identities of all cards in a set ('award:<key>' or 'card:<catalog key>'). */
export function setMembers(setKey) {
  return [
    ...AWARDS.filter((a) => a.set === setKey).map((a) => `award:${a.key}`),
    ...Object.entries(CARD_CATALOG).filter(([, t]) => t.set === setKey).map(([key]) => `card:${key}`),
  ];
}
