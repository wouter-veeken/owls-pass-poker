// Every predefined card is defined here exactly once.
// Instances in the demo seed, starter hands and +50 previews are all built from these templates
// (see model.js: cardFromTemplate). Curse templates get their trigger text from curseTrigger().

export const CARD_CATALOG = {
  // IRL lore
  babi_pangang_spek: {
    title: 'Babi Pangang Spek', points: 2, category: 'IRL', artKey: 'babi_spek',
    trigger: 'Order the legendary double-spek platter before 20:00.',
    lore: '"Extra saus, geen spijt. Fuel of champions."',
  },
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

  // Starter hand for newly registered players
  fresh_table_seat: {
    title: 'Fresh Table Seat', points: 1, category: 'IRL', artKey: 'lan_whisperer',
    trigger: 'Plug in, claim a seat, and join the roster.',
    lore: '"Pulled up a chair at Owl’s Pass. Ready to lose cards."',
  },
  snack_tax: {
    title: 'Snack Tax', points: 2, category: 'IRL', artKey: 'snack_alchemist',
    trigger: 'Arrive with tribute for the table.',
    lore: '"Nobody asks where the crisps came from, only where they went."',
  },
  beginners_luck: {
    title: 'Beginner’s Luck', points: 1, category: 'In-Game', artKey: 'haters_gonna_hate',
    trigger: 'Place your first wager before knowing the meta.',
    lore: '"Confidence inversely proportional to practice."',
  },
};

export const STARTER_HAND = ['fresh_table_seat', 'snack_tax', 'beginners_luck'];

// Cycled through when filling a hand or the Bounty Pile with +50 preview cards.
export const PREVIEW_POOL = [
  'babi_pangang_spek', 'babi_gangbang', 'certified_hater', 'haters_gonna_hate', 'comeback_king',
  'absolute_cinema', 'master_troll', 'snack_alchemist', 'lan_whisperer', 'wooden_spoon',
  'airfryer_legend', 'blue_shell_magnet', 'router_whisperer', 'called_it_legend', 'midnight_overlord',
  'babi_spek_foil',
];

// One-off weekend honors (purple/gold holo), awarded via nomination.
export const LEGENDARY_AWARDS = [
  {
    key: 'sunrise_gremlin', title: 'The Sunrise Gremlin', badge: 'LAST TO BED', artKey: 'leg_gremlin',
    trigger: 'One-Off Weekend Award — Last player standing when the sun comes up.',
    lore: '"Birds chirping, energy drink empty, still queueing just one more match."',
  },
  {
    key: 'grillmeister', title: 'Grillmeister', badge: 'BBQ CONNOISSEUR', artKey: 'leg_grill',
    trigger: 'One-Off Weekend Award — Mastered the slow-cooked Night 2 BBQ feast.',
    lore: '"Low & slow smoke wizardry. Guarded the coals like a sacred relic."',
  },
  {
    key: 'overall_mvp', title: 'Overall MVP', badge: 'WEEKEND HERO', artKey: 'leg_mvp',
    trigger: 'One-Off Weekend Award — Undisputed champion & hero of the weekend.',
    lore: '"Clutch plays, immaculate vibes, and peak sportsmanship from Friday to Sunday."',
  },
  {
    key: 'pilsner_paladin', title: 'Pilsner Paladin', badge: 'MOST BEERS', artKey: 'leg_beer',
    trigger: 'One-Off Weekend Award — Put away the highest count of cold ones.',
    lore: '"Built a fortress of empty cans and never missed a ready check."',
  },
  {
    key: 'mister_mom', title: 'Mister Mom', badge: 'CREW CARETAKER', artKey: 'leg_mom',
    trigger: 'One-Off Weekend Award — Pulled maximum weight on chores, cooking & cleanup.',
    lore: '"Kept the crew fed, hydrated, and trash-bagged so everyone else could game."',
  },
];

export const getLegendaryAward = (key) => LEGENDARY_AWARDS.find((a) => a.key === key);
