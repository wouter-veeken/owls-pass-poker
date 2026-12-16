// Every predefined card is defined here exactly once.
// Instances in the demo seed, starter hands and +50 previews are all built from these templates
// (see model.js: cardFromTemplate). Curse templates get their trigger text from curseTrigger().

const STARTER_TRIGGER = 'Starter deck: dealt to every player who joins the table.';

export const CARD_CATALOG = {
  // Starter deck (see STARTER_HAND)
  babi_pangang_spek: {
    title: 'Babi Pangang Spek', points: 1, category: 'Starter', artKey: 'babi_spek',
    trigger: STARTER_TRIGGER,
    lore: '"Don’t forget."',
  },
  lukewarm_beer: {
    title: 'Lukewarm Beer', points: 1, category: 'Starter', artKey: 'lukewarm_beer',
    trigger: STARTER_TRIGGER,
    lore: '"Anyone going downstairs? No? Never mind."',
  },
  blue_screen_of_death: {
    title: 'Blue Screen of Death', points: 1, category: 'Starter', artKey: 'blue_screen',
    trigger: STARTER_TRIGGER,
    lore: '"It worked fine at home."',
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
  absolute_cinema: {
    title: 'Absolute Cinema', points: 2, category: 'In-Game', artKey: 'absolute_cinema',
    trigger: 'Deliver a photo-finish ending that makes everyone yell.',
    lore: '"Scorsese himself couldn’t script this choke."',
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

// Cycled through when filling a hand or the Bounty Pile with +50 preview cards.
export const PREVIEW_POOL = [
  'babi_pangang_spek', 'babi_gangbang', 'certified_hater', 'haters_gonna_hate', 'comeback_king',
  'absolute_cinema', 'master_troll', 'snack_alchemist', 'lan_whisperer', 'wooden_spoon',
  'airfryer_legend', 'blue_shell_magnet', 'router_whisperer', 'called_it_legend', 'midnight_overlord',
  'babi_spek_foil',
];

// One-off weekend awards, handed out through the Nominate menu. Each can be awarded once.
// An award mints a purple/gold holo worth `points`; a `curse` award mints a vote-scaled curse (-1 to -3 PT).
export const AWARDS = [
  {
    key: 'all_round_mvp', title: 'All-Round MVP', points: 10, badge: 'WEEKEND HERO', artKey: 'leg_mvp',
    achievement: 'Hero of the weekend, on and off the screen',
    lore: '"Carried the team, the vibe and the groceries."',
  },
  {
    key: 'living_legend', title: 'Living Legend', points: 10, badge: 'GREATEST PLAY', artKey: 'living_legend',
    achievement: 'Most legendary in-game moment',
    lore: '"Clip it. Frame it. Retire the jersey."',
  },
  {
    key: 'vampire', title: 'Vampire', points: 5, badge: 'LAST TO BED', artKey: 'vampire',
    achievement: 'Always last to bed',
    lore: '"I’ll sleep when the server goes down."',
  },
  {
    key: 'pils_king', title: 'Pils King', points: 5, badge: 'MOST BEERS', artKey: 'pils_king',
    achievement: 'Downed the most beer',
    lore: '"Cheers!"',
  },
  {
    key: 'foul_owl', title: 'Foul Owl', points: 5, badge: 'DIRTIEST JOKE', artKey: 'foul_owl',
    achievement: 'Told the dirtiest joke',
    lore: '"You kiss your mother with that mouth?"',
  },
  {
    key: 'mister_mom', title: 'Mister Mom', points: 5, badge: 'CREW CARETAKER', artKey: 'leg_mom',
    achievement: 'Biggest contribution to the household',
    lore: '"Did you eat? Did you drink water? Whose plate is this?"',
  },
  {
    key: 'kitchen_princess', title: 'Kitchen Princess', points: 5, badge: 'BEST MEAL', artKey: 'kitchen_princess',
    achievement: 'Cooked the best meal of the weekend',
    lore: '"Seconds are mandatory."',
  },
  {
    key: 'grillmeister', title: 'Grillmeister', points: 5, badge: 'PYROMANIAC', artKey: 'leg_grill',
    achievement: 'Ran the BBQ and only singed one eyebrow',
    lore: '"It’s not burnt. It’s caramelized."',
  },
  {
    key: 'man_of_the_match', title: 'Man of the Match', points: 3, badge: 'BEST MATCH', artKey: 'man_of_the_match',
    achievement: 'Best performance in a single match',
    lore: '"GG. You’re welcome."',
  },
  {
    key: 'stair_master', title: 'Stair Master', points: 3, badge: 'BEER RUNNER', artKey: 'stair_master',
    achievement: 'Fetched the most beer for others',
    lore: '"Since you’re going downstairs anyway…"',
  },
  {
    key: 'tech_support', title: 'Tech Support', points: 3, badge: 'HELPDESK', artKey: 'tech_support',
    achievement: 'Gave the most tech support to others',
    lore: '"This call may be recorded for quality and training purposes."',
  },
  {
    key: 'captain_seedbeard', title: 'Captain Seedbeard', points: 3, badge: 'SHARING IS CARING', artKey: 'captain_seedbeard',
    achievement: 'Supplied others with warez',
    lore: '"Yarrr."',
  },
  {
    key: 'backstabber', title: 'Backstabber', points: 3, badge: 'MEANEST TROLL', artKey: 'backstabber',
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
