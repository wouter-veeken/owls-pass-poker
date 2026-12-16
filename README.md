# Owl's Pass Poker

A browser-based trading card game for a friend group's LAN weekends. There is no build step and no backend yet; game state is saved in the browser's localStorage.

## Run it

The scripts are ES modules, which browsers won't load from `file://`. Serve the folder over HTTP:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Project structure

```
index.html              Markup only; elements declare behavior with data-action attributes
css/
  base.css              Design tokens (CSS custom properties), page base, pixel boxes and buttons
  cards.css             Card scene, sizes, rarities, curse/holo/legendary finishes
  table.css             Hand deck, drag and drop, drop zones, hand view modes
  animations.css        Feedback animations (the app is silent by design)
js/
  main.js               Entry point
  actions.js            Routes clicks (data-action) and input/change/Enter events to handlers
  config.js             Rules, timings and enumerations (phases, bet types, podium)
  state.js              Persisted game state, session-only UI state, save/load and migration
  selectors.js          Read-only queries over state
  model.js              Pure constructors for cards, bets, players and rounds
  tailwind.config.js    Tailwind color and shadow tokens (mirrors css/base.css)
  core/html.js          Escape-by-default html`` template tag
  data/
    catalog.js          Every predefined card and the Legendary awards, defined once
    demo.js             The demo table (also the first-visit state)
    art.js              Pixel-art avatars and card illustrations
  game/                 Game rules: wagers, resolution, round lifecycle, nominations, roster, table actions
  ui/                   Rendering: cards, feed, panels, hand, modals, drag and drop, effects
```

## Conventions

- **Cards:** add or edit predefined cards in `js/data/catalog.js`. Card instances (demo, starter hands, previews) are built from catalog entries, and generated cards (podium, bank, nominations) come from the builders in `js/model.js`.
- **State changes:** game modules mutate `state` and then call `commit()`, which saves and re-renders. View-only changes (staging, filters) change `ui` and call a render function directly.
- **Markup:** build HTML with the `html` tag from `js/core/html.js`, which escapes interpolated values. Use `raw()` only for markup you control.
- **Events:** don't add inline `onclick` handlers. Add `data-action="name"` to the element and a handler in `js/actions.js`.
- **Saves:** the save format is versioned (`SAVE_VERSION` in `js/config.js`). Saves from the original single-file prototype are migrated on load.
