# ritwiksportfolio

Source for [ritwiksportfolio.com](https://ritwiksportfolio.com), a static site in plain HTML, CSS and JS. It needs no build step.

## Editing

- `index.html` holds all the content. Search for `TODO` to find the placeholders.
- `styles.css` has the colors and layout. Change `--accent` in `:root` to re-theme.
- `assets/` holds images and files. Add `profile.jpg` and `resume.pdf` here.

To preview locally, run `python3 -m http.server` and open http://localhost:8000.

## Hosting

The site is served by GitHub Pages from the `main` branch. The `CNAME` file points it at `ritwiksportfolio.com`, and the DNS for that domain is managed at GoDaddy.

## Password-protected case studies

`value-perception.html`, `in-context-checkout.html` and `cart-offers.html` are encrypted. To edit one, unlock it,
make the change, then lock it again before committing (the password is not stored in this repository):

    node tools/protect.mjs unlock <password> value-perception.html
    node tools/protect.mjs lock   <password> value-perception.html

## Survey report portal

`surveyor/` (ritwiksportfolio.com/surveyor/) is a standalone tool for Chhatrapal Sao's valuation and pre-inspection
reports. The four templates are described as data in `surveyor/templates.js`; the on-screen form, the PDF export and
the Word export are all built from that file. Libraries live in `surveyor/vendor/`. It is not linked from the home page.

## Crossword game

`crossword/` (ritwiksportfolio.com/crossword/) is a standalone, offline-capable crossword game with a Daily puzzle
and a 150-level Journey. It shares nothing with the other games (own storage keys, own service worker scope). See
`crossword/README.md`. Before deploying a change to it, run `node crossword/tools/bump-version.mjs`.

## Studio Manager

`studio/` (ritwiksportfolio.com/studio/) is Parul Sao's private studio app: projects, finance, inventory, gallery and
clients, backed by Supabase. It is not linked from any page and needs a login. Setup and testing are in
`studio/README.md`; the database schema is `studio/supabase/schema.sql`.

## PickaPod

`pickapod/` (ritwiksportfolio.com/pickapod/) is a standalone page for AI-made podcasts. It shares nothing with the rest
of the site and is not linked from the home page. `library.js` lists the home page sections, `film/` holds the real footage (NASA and Pexels, credited in `library.js`), `world.js` draws it, `app.js` runs the home page and player,
and `episodes.js` is generated (captions, timings, loudness and sources). House rule for the artwork:
never show mountains, hills, houses or homes. When you change a file, raise its `?v=` number
in `pickapod/index.html`.
