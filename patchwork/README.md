# GRID POP

(Served at `/patchwork/`; code, folder and storage keys keep the original `patchwork` name so links and saved progress carry over.)

*Every level is a different puzzle.*

A mobile-first block-placement puzzle where **the board changes shape every level**. It is served at
**ritwiksportfolio.com/patchwork/** and is fully separate from the rest of the site: plain ES modules, no build
step, styles scoped under `.pw-`, and storage under keys prefixed `patchwork_`.

## Structure

| Path | What lives there |
| --- | --- |
| `index.html` | Loader page. Never changes: reads `version.json` (uncached) and loads that version's files |
| `main.js` | App shell, routing, level intro, settings, how-to |
| `engine/` | Pure game logic, no DOM: `board.js` (geometry engine), pieces, scoring, generator, objectives, session, solver |
| `levels/` | `shapes.js` (27 board silhouettes, Endless stages, Daily shapes), `levels.js` (60 levels as data), `worlds.js`, `par.js` (generated star thresholds) |
| `storage/` | Save/load (`patchwork_save_v2`) |
| `components/` | UI: screens (home, map, game), board silhouette renderer, sound & haptics, monetization hooks |
| `styles/`, `assets/` | CSS and icon |
| `tests/` | Engine tests and the level solver |
| `tools/bump-version.mjs` | Cache-busting stamp, run before each deploy |

## Board geometry

A board is a `w×h` grid where every cell is playable or `VOID` (outside the board). Placement, collision and line
rules all read the geometry: a row or column clears when **every playable cell** in it is occupied (blocks, stones,
ice); void cells are ignored; a line with no playable cells, or only stones, never clears. Shapes are authored as
strings (`.` playable, `-` outside) in `levels/shapes.js`; levels add obstacles with `build(shape, marks)`.

## Rules in brief

- Three pieces at a time; drag to place; rotate with the ↻ button or a tap on the piece; no flipping.
- Scoring: 1 point per cell placed; 10 / 30 / 60 / 100 / 150… for 1–5 lines at once; streak multiplier ×0.5 per
  consecutive clearing move (max ×5, survives two non-clearing moves); +300 clean sweep.
- Stones: permanent, count as filled. Frozen cells: first clear melts the ice (the patch stays), second clear removes it.
  Colour targets: only a block of the same colour collects them.
- Endless: the board changes shape at score milestones (Square → Octagon → Plus → Ring → Hourglass → Corridors →
  Star → Diamond); blocks that fall outside the new shape are removed for bonus points.
- Daily: shape, stones, objective and the 30-piece sequence all come from the date, so everyone gets the same puzzle.

## Testing

```sh
node --test patchwork/tests/engine.test.mjs        # geometry, pieces, lines, obstacles, sessions, daily, persistence
node patchwork/tests/verify-levels.mjs             # proves all 60 levels are solvable
node patchwork/tests/verify-levels.mjs --write     # same, then regenerates levels/par.js
```

After editing `levels/levels.js` or `levels/shapes.js`, run the solver with `--write` so star thresholds match.

## Deploying changes

Before every push, run `node patchwork/tools/bump-version.mjs`. It stamps all module imports with a new `?v=` and
writes `version.json`, so ritwiksportfolio.com/patchwork/ always opens the latest build.

## Monetization hooks

`components/monetization.js` defines a provider interface (`showInterstitial`, `showRewarded`, `purchase`,
`hasRewarded`). No SDK is loaded and the default provider offers nothing, so the game shows **no ad buttons or
purchases**. Placements ready for later: an interstitial between levels (every 3rd completion, 3+ minutes apart,
never during play), rewarded `undo` / `hint` / `rescue_piece`, and a `remove_ads` product. Until then, undo uses free
daily tokens and each game includes one free hint.

## Offline

After the first visit the game works with no connection. `sw.js` (scope `/patchwork/`) precaches every file listed
in `version.json` (written by `tools/bump-version.mjs`, which also stamps the version into `sw.js` so phones install
the new copy). The page and `version.json` are network-first; everything else is cache-first. The loader remembers
the last version in `localStorage` (`patchwork_version`) to start offline. Fonts (Fredoka, Nunito; SIL OFL) are
bundled in `assets/fonts/`. `manifest.webmanifest` makes it installable and is the base for a Play Store wrapper (TWA).
