# AGENTS.md

Guidance for AI coding agents (Claude Code and others) working in this repository. Read `README.md` first: it covers running the game, the LAN server, the folder layout and the basic conventions. This file adds what you otherwise only learn by reading many files.

## Commands

- **Solo play:** serve the folder with any static server, for example `python3 -m http.server 8000`. GitHub Pages runs the game the same way.
- **LAN table:** `npm start` (port 8080; `node server.js 9000` for another port). `OWLS_DATA_DIR` and `OWLS_MEMORIES_DIR` point the server at other folders for the table file and the memories.
- **No build step, linter or bundler.** `node --check <file>` catches syntax errors.
- **Tests:** run `npm install` once, then `npm test` for every browser check (about 8 minutes), or `npm test -- ghost sign-in` for some. To run one check by hand, start the server it needs and run `node tests/<name>.mjs <url>`; `tests/run-all.mjs` lists which server each check gets. The checks need Google Chrome (or `CHROME_PATH`) and write screenshots to `tests/output/`.

## Rules that protect real data

- `data/` contains the real shared table of a running LAN server, `memories/` personal photos, and `docs/` and `mockups/` private notes. Git ignores all four. Never commit them, and never copy their contents into public files.
- Never point a test server at the real table. Use `OWLS_DATA_DIR` and `OWLS_MEMORIES_DIR` with temporary folders (`tests/lib/servers.mjs` does this) and a port other than 8080, which the owner's own server usually uses. Stop only servers you started.
- Ask the owner before changing how the project is run or opened, for example adding a build step or a runtime dependency.

## Architecture

- **One page, many ES modules, no framework.** `index.html` is markup only. Clicks on elements with `data-action` go to handlers in `js/actions.js`. Rendering uses string templates with the escaping `html` tag, and `renderAll()` redraws everything after each change (`commit()`).
- **Three kinds of state** (`js/state.js`): `state` is the shared table (players, cards, round, feed, nominations), `session` is this device (who's signed in, stepped away on purpose; kept in localStorage), and `ui` is view state that's never saved. `replaceState()` loads a table, from a local save or the server, and normalizes it: `refreshCatalogText()` copies the catalog's current titles, texts and prices onto existing cards (except De Keet's value), and missing player fields get defaults. Format migrations (`MIGRATIONS`) only run for local saves; the server's table has no format version, so new fields must be optional or normalized in `replaceState()`.
- **Shared tables** (`js/sync.js`): every move runs inside `runAction()`, which sends the whole table to the server together with the version it started from. On a conflict (409) the move runs again on the newer table, so a move must be a re-runnable function of the state: read form input before calling `runAction()`. Toasts and card flights are held until the save succeeds. Player moves go through `play()` and `move()` in `js/actions.js`, which refuse moves from inactive players and mark the player as active this round; table tools use `tableMove()`.
- **Round flow** (`PHASE` in `js/config.js`): CLOSED → OPEN (betting: one bet and one counter-bet per player; the clock starts at the first bet or ready-up) → LOCKED (the match is played; the "round in progress" panel shows) → VOTING (podium votes and the YES/NO ballot, 60-second timer) → CLOSED. Timers are deadlines (`betEndsAt`, `voteEndsAt`, `bountyDraft.endsAt`) that `tickRoundClock()` in `js/main.js` checks every second on every device. Expiry runs through `runAction()` and is safe to run twice.
- **Settlement** (`js/game/resolution.js`): podium places settle "finishes 1st" and exact-place bets; YES/NO votes settle the rest. A house win returns the stake and opens a bounty draft (winners wait in line, each gets 60 seconds, then the bank pays the rest; the ghost drafts at once). A house loss sends the stake to the Bounty Pile. In a 1v1 the winner takes the loser's stake, and a curse rider ends with the loser. Memory card effects hook in at three points in `js/game/memory-effects.js`: `protectLosingStake()`, `applyWinEffects()` and `ageDeKeet()` at round close.
- **Cards:** predefined cards are templates in `js/data/catalog.js`: starters, round cards (Occupational Hazards, one per active player at each round start), memory cards (Random Access Memories, the only cards with effects, which enter play through the ghost) and achievements. Awards (`AWARDS`) come from nominations and votes; podium, bank and bonus cards are built in `js/model.js`. Owning half a set doubles each of its cards, a full set quadruples them (not for sets with `noBonus`). `js/ui/card-view.js` renders every card; long flavor text gets a smaller font so it fits (`LORE_FIT`), and `tests/card-text-fit.mjs` checks every card for cut-off text.
- **The Ghost of Xaverius** (`js/game/ghost.js`): a computer player who joins in round 4 and bets in rounds 4, 7, 10 and so on, staking an unrevealed memory card. He's on the leaderboard but isn't a player in any other way: use `getHumanPlayers()` for anything about who plays, votes, readies up, gets round cards or can be bet on. Nobody can sign in as him.
- **Players:** a name plus a 4-digit PIN on shared tables (stored scrambled: a hurdle, not security). `isInactive()` covers players who stepped away by hand or, on a shared table, finished two rounds without any action; they get a grey overlay, can't move, and get no podium place or round card. Away (15 minutes out of focus) only takes a player out of the ready check.
- **Phone view** (below 768 px, `js/ui/mobile.js`): a separate rendering of the same state, with full-screen sheets for the bet slip and the panels. The page height follows `window.innerHeight` and is also polled, because some mobile browsers don't send resize events.

## Writing

- UI copy and card text are English, short and plain, in sentence case. Card text uses typographic apostrophes (’) and minus signs (−), and "PT" for points.
- Don't use nouns as verbs or verbs as nouns, and don't personify objects: "the file contains", not "the file holds".
- Feed lines start with a verb, because the game puts the player's name in front ("got saved by Frozen Pond…").
- Card text and art are public. Personal stories and photos belong in `memories/` or `docs/`, never in the code.

## Git

- Work on `main` and push with `git push origin HEAD:refs/heads/main`.
- Commit messages: a short subject in the imperative, then a body that explains why.
