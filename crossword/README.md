# Let's Play Crossword

*Daily Puzzles. Play Offline.*

Store title: **Let's Play Crossword**. Subtitle: **Daily Puzzles. Play Offline.** (Code, folders and storage keys still say
`crossword`, so the address and saved progress are unchanged.)

A mobile-first crossword game served at **ritwiksportfolio.com/crossword/**. It's GRID POP's word-game sibling
and uses GRID POP's look: painted scenery, cream panels, glossy candy buttons and letter tiles, and a wooden board
(`components/scenery.js` is a copy of GRID POP's, so the two games stay independent). It has two modes:

- **Daily Crossword**: one puzzle per calendar day, the same on every device, with a streak.
- **Journey**: 150 levels that grow from 5×5 beginner grids to 11×11 expert grids.

It is fully separate from the rest of the site: plain ES modules, no build step, no dependencies, styles scoped
under `.cw-`, storage under the key prefix `crossword_`, and a service worker whose scope is `/crossword/` and
whose caches are all named `crossword-…`. Nothing in `patchwork/`, `kage/`, `orbit/` or `surveyor/` is touched.

> **Offline:** the first visit needs an internet connection so the browser can download and cache the game.
> After that, the game opens and both modes play with no connection, including the correct Daily puzzle for
> any date.

## How to play

Tap a square to select its word; tap it again to switch between Across and Down. Type with the on-screen
keyboard (touch screens) or a physical keyboard. Letters advance automatically; Backspace deletes and steps back.
Tap the clue bar to switch direction, use its arrows to move between clues, or hide the keyboard to see every clue
and tap one to jump to it.

A word turns lime green when it's right (and locks so it can't be overwritten by accident). A full word that's
wrong gives a short coral shake. Each puzzle opens with a few starter letters filled in (about 30% of squares on
beginner puzzles down to 12% on expert; never more than a third of a word; the same for everyone). Each puzzle has
**3 free hints**: *Check word* (clears wrong letters) and *Reveal letter*, 1 each. Once they're used up, both stay
available behind a short rewarded ad (placements `check_word`, `reveal_letter`), and *Reveal word* is always behind an
ad (`reveal_word`). Ads only appear once an ad provider is plugged in (`components/rewards.js`); on the website today
there are no ads, so used-up hints are disabled and Reveal word isn't shown. There are no lives or energy, so a player is never blocked.

Desktop keys: letters, Backspace/Delete, arrow keys, Tab / Shift+Tab (next/previous clue), Enter (next clue),
Space (switch direction), Esc (close a dialog).

## Structure

| Path | What lives there |
| --- | --- |
| `index.html` | Loader. Reads `version.json` (uncached) and loads that version's files; registers `sw.js` |
| `main.js` | App shell: navigation (with browser back), Daily and Journey flows, result, settings, how-to |
| `engine/` | Pure logic, no DOM. `puzzle.js` (data → model, numbering), `state.js` (typing, navigation, hints, solved), `dates.js` (date → puzzle, streaks), `validate.js` (puzzle checks) |
| `data/` | Puzzle content only. `daily.js` (371 puzzles), `journey.js` (150 levels), `index.js` (lookup + lazy loading) |
| `storage/storage.js` | Save/load (`crossword_save_v1` in localStorage) |
| `components/` | Reusable UI: `scenery.js` (painted backgrounds), `grid.js`, `clues.js` (clue bar + lists), `keyboard.js`, `celebrate.js`, `feedback.js` (sound), `modal.js`, `rewards.js` (hook), and `screens/` (home, journey, game, stats) |
| `styles/`, `assets/` | CSS, bundled fonts (Fredoka, Nunito; SIL OFL), icons |
| `tools/` | `words/` (the hand-written clue list), `generate.mjs`, `validate.mjs`, `bump-version.mjs` |
| `tests/` | `engine.test.mjs` (Node), `browser.test.mjs` (Playwright, real Chrome) |

The engine renders any puzzle that passes validation, so new content never needs code changes.

## Puzzle format

```js
{
  id: 'd001',                 // unique across all packs
  difficulty: 'medium',       // beginner | easy | medium | medium-hard | hard | expert
  theme: 'Food',              // optional
  width: 7, height: 7,
  grid: ['DUCK###', ...],     // one string per row: A–Z = answer letter, # = black square
  entries: [                  // one per word, numbered the standard way
    { n: 1, d: 'A', r: 0, c: 0, a: 'DUCK', clue: 'Bend down quickly' },
    ...
  ],
}
```

## Adding puzzles

The bundled packs are generated from **`tools/words/*.txt`**, a hand-written list of about 1,700 answers. Each
line is `WORD|tier|easier clue|harder clue` (tier 1 = very common, 3 = less common but well known); the file
name is the category (nature, food, science, geography, culture, language, everyday). Answers that appear in more
than one file collect all their clues.

```sh
node crossword/tools/generate.mjs        # rebuilds data/daily.js and data/journey.js (deterministic)
node crossword/tools/validate.mjs        # checks every puzzle; exits 1 on any problem
node crossword/tools/bump-version.mjs    # stamp a new version before deploying
```

`generate.mjs` builds each grid by interlocking words from the list (new letters may never touch a neighbour
sideways, so every run of two or more letters is a real, clued word), scores many attempts per puzzle and keeps
the densest, best-connected one. Difficulty comes from grid size, word count, word length, vocabulary tier and
how often the harder (indirect) clue is used, not from obscure words. Words used recently are penalised so the
year stays varied. To change the progression, edit `journeySpec()` and `DAILY_BY_WEEKDAY` in that file.

You can also hand-write puzzles: add objects in the format above to a pack (or a new pack file registered in
`data/index.js`) and run `validate.mjs`.

## How dates map to Daily puzzles

`engine/dates.js`:

```
dayIndex = days between DAILY_EPOCH (2026-01-01) and the player's local calendar date
puzzle   = DAILY[dayIndex mod DAILY.length]
```

Only the local calendar date is used (no time zones, no network), so everyone gets the same puzzle on the same
date and the puzzle never changes during the day. The pack has **371 = 53 × 7** puzzles: no repeats for 371 days,
and because it's a multiple of 7 each date keeps its weekday style forever (Monday gentlest 6×6, midweek 7×7,
Saturday 8×8, Sunday 9×9). When extending the pack, keep its length a multiple of 7.

A started Daily is saved immediately and on every change (`progress["daily:<date>"]`), and a solved date is written
permanently to `daily[<date>]`, so refreshing or reopening can never reset it. Solving is only celebrated once;
reopening shows the solved grid with the time, streak and a countdown to the next puzzle. The streak counts
consecutive solved dates, stays alive until the end of today, and a missed day resets it to zero without erasing
history (best streak and the 14-day strip keep it).

## Validation

`engine/validate.js` checks every puzzle for: valid dimensions and characters; every answer fits its squares;
crossing letters agree; entries are **exactly** the grid's runs with standard numbering (no unclued words, no
missing or extra entries); no isolated letters; the grid is connected; no duplicate answers or clues; no clue that
contains its own answer. Library-wide it checks unique ids and that no two puzzles share a grid. The generator
refuses to write an invalid puzzle, `validate.mjs` checks the whole library, and the Node tests also play every
bundled puzzle to completion through the game engine.

## Offline and updates

After the first successful online visit, `sw.js` (scope `/crossword/`) has precached every file listed in
`version.json`: code, CSS, fonts, icons and both puzzle packs. The page and `version.json` are network-first, so
updates arrive when online; everything else is cache-first. The loader remembers the last version
(`crossword_version`) to start offline. When a new version installs, the worker deletes only older `crossword-…`
caches. Progress lives in localStorage, which the worker never touches, so updates can't lose progress. A small
"Offline" pill appears when the device is disconnected.

The game asks the browser for persistent storage to protect streaks. If storage is blocked (some private modes),
the game still runs and says progress won't be kept.

## Testing

```sh
node --test crossword/tests/engine.test.mjs     # engine, dates/streaks, storage, full library validity
node crossword/tests/browser.test.mjs           # real Chrome: input, hints, Daily, Journey, offline, other games
```

The browser test serves the whole site locally and needs the `playwright` package (Chrome at
`/usr/bin/google-chrome`, or set `CHROME`). It covers selection and direction switching, typing and deleting,
right and wrong words, all three hints and their limits, solving and the one-time celebration, Daily date mapping,
streaks across consecutive and missed days, Journey unlocking and replay, persistence across refreshes, settings,
desktop keyboard play, offline loading after a first visit, and that GRID POP, KAGE, ORBIT and the portfolio still
load without errors.

## Limitations of the first content pack

- 371 Daily puzzles: each puzzle comes back 371 days after it was last shown (for example, 30 November 2026's
  puzzle returns on 6 December 2027). Add more puzzles, in multiples of 7, for a longer run.
- Grids are freeform, like most casual mobile crosswords: every white square is part of at least one word and all
  words interlock, but not every square is crossed by two words, as in newspaper-style dense grids.
- About 1,700 distinct answers are shared across 521 puzzles, so common short words (e.g. ASH, EMU) recur
  occasionally across the year, never within one puzzle.
- Clues are written in British English and avoid words with US/UK spelling variants.
- Reveal word is behind a rewarded ad, but no ad provider is connected yet, so on the website the option is hidden
  until one is plugged into `components/rewards.js`.
