# Owl's Pass Poker

A browser-based trading card game for a friend group's LAN weekends. There is no build step. Played solo, the game saves in the browser; at the LAN, a small Node.js server keeps one shared table for every device.

## Run it

There are two ways to run the game.

- **Solo (one device):** serve the folder with any static web server, for example `python3 -m http.server 8000`, and open http://localhost:8000. This is also how the GitHub Pages version runs. The table is saved in the browser.
- **LAN table (everyone together):** run the table server described below. Every phone and computer on the network plays at the same table.

The scripts are ES modules, which browsers won't load from `file://`, so opening `index.html` directly doesn't work.

## Play on the LAN

`server.js` serves the game to every device on the network and stores one shared table. It needs Node.js 18 or newer and nothing else.

```sh
node server.js          # port 8080; use `node server.js 9000` for another port
```

The window shows the addresses to open, for example `http://192.168.1.20:8080`. Each device signs in with a name and a 4-digit PIN, and remembers it until you sign out. The table is saved in `data/state.json` after every move, so restarting the server loses nothing. The very first start sets up the demo table: choose "Clear the table…" in the player menu to start for real.

On a shared table, the testing tools (DEMO, the +50 previews and the instant-consensus buttons) are hidden, so no single player can override the group.

No internet is needed: Tailwind CSS and the fonts are bundled in `vendor/`.

### Personal photos and the memorial

Personal files go in the `memories/` folder. Git ignores it, so they never end up on GitHub, and only the LAN server shows them. Copy the folder to the Pi yourself.

- `memories/memorial.json` sets the "Gone, not forgotten" corner: `{ "name": "Xaverius", "line": "", "photo": "portrait.jpg" }`. The line is optional, for example years or a few words.
- Put the photo (JPG, PNG or WebP) next to it, under the name given in `photo`. The game shows it as pixel art.

### On Windows

1. Install the LTS version of Node.js from https://nodejs.org.
2. Open a terminal in this folder and run `node server.js`.
3. When Windows Defender Firewall asks, allow Node.js on **private networks**.
4. If phones can't connect, check that Windows treats the LAN as a private network: Settings → Network & internet → your connection → Network profile type → Private.

### On a Raspberry Pi

1. Install Raspberry Pi OS Lite (64-bit) and connect the Pi to the LAN, preferably with a network cable. A Pi 3 or newer is fast enough.
2. Install Node.js: `sudo apt update && sudo apt install -y nodejs`
3. Copy this folder to the Pi and run `node server.js` in it.

To start the server automatically when the Pi boots, create `/etc/systemd/system/owls-pass-poker.service` (replace `YOUR_USER` and the folder path):

```ini
[Unit]
Description=Owl's Pass Poker table server
After=network-online.target
Wants=network-online.target

[Service]
User=YOUR_USER
WorkingDirectory=/home/YOUR_USER/owls-pass-poker
ExecStart=/usr/bin/node server.js
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

Then run `sudo systemctl enable --now owls-pass-poker`. Use a proper power supply: SD cards don't cope well with power cuts.

## Project structure

```
index.html              Markup only; elements declare behavior with data-action attributes
server.js               LAN table server (Node.js, no dependencies)
css/
  fonts.css             Bundled fonts (@font-face)
  base.css              Design tokens (CSS custom properties), page base, pixel boxes and buttons
  cards.css             Card scene, sizes, rarities, curse/holo/legendary finishes
  table.css             Hand deck, drag and drop, drop zones, hand view modes
  animations.css        Feedback animations (the app is silent by design)
  mobile.css            Phone view: full-screen sheets and pickable card rows
  ghost.css             The Ghost of Xaverius's bets in the feed
  live.css              The "round in progress" panel
js/
  main.js               Entry point: shared table (LAN server) or solo play
  sync.js               Sends moves to the LAN server and applies other devices' moves
  actions.js            Routes clicks (data-action) and input/change/Enter events to handlers
  config.js             Rules, timings and enumerations (phases, bet types, podium)
  state.js              Game table, per-device session and UI state, save/load and migration
  selectors.js          Read-only queries over state
  model.js              Pure constructors for cards, bets, players and rounds
  tailwind.config.js    Tailwind color and shadow tokens (mirrors css/base.css)
  core/html.js          Escape-by-default html`` template tag
  core/clock.js         Shared clock for deadlines (follows the server's time)
  data/
    catalog.js          Every predefined card and the weekend awards, defined once
    demo.js             The demo table (also the first-visit state)
    art.js              Pixel-art avatars and card illustrations
  game/                 Game rules: wagers, resolution, round lifecycle, nominations, roster, table actions
  ui/                   Rendering: cards, feed, panels, hand, modals, drag and drop, effects, memorial
  ui/mobile.js          Phone view (below 768 px): bets, bet slip, counter-bets and the ballot
tests/                  Browser checks (npm test)
memories/               Personal photos and the memorial (git-ignored, LAN only)
vendor/                 Bundled Tailwind CSS and fonts, with their licenses
```

## Tests

The checks drive the game in headless Chrome. Run `npm install` once (it installs `playwright-core`; Google Chrome must be installed, or set `CHROME_PATH`), then:

```sh
npm test                  # every check, about 8 minutes
npm test -- ghost sign-in # only the checks named
```

The runner starts its own servers: one for solo play, and a fresh table server with an empty table for every shared-table check, so tests never touch `data/`. Screenshots go to `tests/output/`.

## Conventions

- **Cards:** add or edit predefined cards in `js/data/catalog.js`. Card instances (demo, starter hands, previews) are built from catalog entries, and generated cards (podium, bank, nominations) come from the builders in `js/model.js`.
- **State changes:** game modules mutate `state` and then call `commit()`, which saves and re-renders. Anything that changes the table must run through `runAction()` (see `js/actions.js`), so that on a LAN table the move reaches the server and is redone if another device moved first. View-only changes (staging, filters) change `ui` and call a render function directly.
- **Who's playing:** the signed-in player is per device (`session.playerId`), not part of the shared table.
- **Timers:** store deadlines (timestamps from `now()` in `js/core/clock.js`), never countdowns, so every device agrees.
- **Markup:** build HTML with the `html` tag from `js/core/html.js`, which escapes interpolated values. Use `raw()` only for markup you control.
- **Events:** don't add inline `onclick` handlers. Add `data-action="name"` to the element and a handler in `js/actions.js`.
- **Saves:** the save format is versioned (`SAVE_VERSION` in `js/config.js`). Saves from the original single-file prototype are migrated on load.
