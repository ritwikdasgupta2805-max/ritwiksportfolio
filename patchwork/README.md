# PATCHWORK

*A tiny puzzle. A growing masterpiece.*

A mobile-first block-placement puzzle with a mosaic artwork collection. It is served at
**ritwiksportfolio.com/patchwork/** and is completely separate from the rest of the site: plain ES modules,
no build step, styles scoped under `.pw-`, and one localStorage key (`patchwork_save_v1`).

## Structure

| Folder | What lives there |
| --- | --- |
| `index.html`, `main.js` | Page entry, app shell, routing, shared dialogs |
| `engine/` | Pure game logic with no DOM: board, pieces, scoring, generators, objectives, session, solver |
| `levels/` | `levels.js` (60 level definitions as data), `worlds.js`, `par.js` (generated star thresholds) |
| `data/artworks.js` | The 30 original 12×12 mosaic illustrations plus the bonus Endless Quilt |
| `storage/` | Save/load under the `patchwork_` prefix |
| `components/` | UI: screens (home, map, game, gallery), art renderer, sound and haptics, monetization hooks |
| `styles/` | `patchwork.css` |
| `assets/` | Icon |
| `tests/` | Engine tests and the level solver |

## Rules in brief

- 8×8 board, three pieces at a time, drag to place, tap to rotate (no flipping).
- Full rows and columns clear; cells where a row and column cross are hit once.
- Scoring: 1 point per cell placed; 10 / 30 / 60 / 100 / 150… for 1 / 2 / 3 / 4 / 5 lines at once; the streak
  multiplier grows ×0.5 per consecutive clearing move (up to ×5) and survives two non-clearing moves; +300 for a clean sweep.
- Stone patches: permanent, count as filled. Frozen patches: first clear melts the ice (the patch stays), second clear removes it.
- Colour targets: covered by a block of the same colour to collect; a wrong colour leaves the target underneath.
- Each artwork is stitched across two levels: the odd level reveals half, the even level completes it and adds it to the gallery.
  Lines in Endless and Daily stitch the bonus Endless Quilt (144 lines).
- Daily challenge: the board and the full 60-piece sequence come only from the calendar date, so everyone gets the same puzzle.

## Testing

```sh
node --test patchwork/tests/engine.test.mjs        # engine, persistence and daily determinism
node patchwork/tests/verify-levels.mjs             # proves all 60 levels are solvable
node patchwork/tests/verify-levels.mjs --write     # same, then regenerates levels/par.js
```

After editing `levels/levels.js`, run the solver with `--write` so star thresholds match the new levels.

## Monetization hooks

`components/monetization.js` has a provider interface (`showInterstitial`, `showRewarded`, `purchase`). The browser build
uses a clearly labelled placeholder. Placements: an interstitial between levels (every 3rd completion, 3+ minutes apart,
never during play), rewarded `undo`, `rescue_piece` and `hint`, and the `remove_ads` product. Swap in a real SDK provider
with `monetization.setProvider(...)`.

## Deploying changes

Before every push, run `node patchwork/tools/bump-version.mjs`. It stamps all module imports with a new `?v=` and
writes `version.json`. `index.html` never changes: on every visit it fetches `version.json` without the cache and loads
that version's files, so ritwiksportfolio.com/patchwork/ always opens the latest build.
