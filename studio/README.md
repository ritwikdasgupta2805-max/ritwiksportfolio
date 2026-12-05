# Parul Sao Studio Manager

Private studio app at **ritwiksportfolio.com/studio/**: projects, finance, inventory, gallery and clients
in one connected database. It isn't linked from the website, is marked `noindex`, and every piece of data
sits behind a login.

- **Front end:** plain HTML/CSS/JS modules in this folder (no build step, like the rest of the site).
  Hash routes (`#/projects/…`) so it works on GitHub Pages and inside an Android wrapper.
- **Back end:** Supabase (Postgres + login + private file storage). The schema, security rules and all
  business logic are in `supabase/schema.sql`. The app talks to it with plain `fetch` (`js/api.js`).
- **Money** is stored as exact decimals (`numeric(12,2)`, INR) and added up as whole paise in the browser,
  never as floating point.

## One-time setup

1. Create a free project at supabase.com (region: Mumbai).
2. **Authentication → Sign In / Providers:** turn off *Allow new users to sign up*.
3. **Authentication → Users → Add user:** create Parul's login (email + password, tick *Auto confirm*).
4. **SQL Editor → New query:** paste the whole of `supabase/schema.sql` and press *Run*.
   It's safe to run again later; it never deletes data.
5. **Project Settings → API keys:** copy the Project URL and the publishable (anon) key into `config.js`.
   Both are public by design; the database only answers logged-in studio members.
6. Commit and push. Open ritwiksportfolio.com/studio/ and log in. **The first login becomes the studio
   owner**; after that no other account can see anything unless it's added (below).

### Adding another login

Create the user in Supabase (step 3), then run in the SQL Editor:

```sql
insert into public.members (user_id, role)
select id, 'staff' from auth.users where email = 'their@email.com';
```

## How the pieces connect

| Thing | Lives in | Shows up in |
|---|---|---|
| Transaction | `transactions` (one row, ever) | Finance ledger and charts, client profile, client service history (service categories), project, order payment history |
| Order | `orders` + `order_items` | Client profile, project "Order details", dashboard; outstanding = order value − payments linked to it |
| Inventory piece | `products` + `media` | Inventory, Gallery (same image rows, no copies), order lines that link to it |
| Project | `projects` + 8 `project_stages` | Projects, client profile, dashboard deadlines |

Linking is automatic where it can be: a payment against an order picks up the order's client and project;
a project payment picks up the project's client; completing a stage stamps the date and time.

Deleting is safe: transactions go to *Deleted* in the ledger (restorable); clients, projects, orders and
pieces are archived, so financial history is never lost.

## Backups

- **Settings → Download backup** saves every table as one JSON file. Do this monthly.
- Photos stay in the Supabase `studio` bucket; the backup lists every file path.
- Supabase's free plan has no automatic point-in-time restore; the paid plan adds daily backups.

## Android app (later)

The folder is ready to wrap with Capacitor: relative paths, hash routing, a web manifest, touch-sized
controls, and photo inputs that open the camera. Roughly:

```bash
npm i @capacitor/core @capacitor/cli @capacitor/android
npx cap init "Parul Sao Studio" com.parulsao.studio --web-dir studio
npx cap add android && npx cap open android   # build the APK in Android Studio
```

The APK uses the same Supabase project and logins; nothing else changes.
The app works without a connection only to open; reading and saving need the internet.

## Local testing

`dev/` holds a small stand-in for Supabase so the real `schema.sql` and the app can be tested on a laptop
(needs Postgres 16 on port 54322 and Node 20+). Nothing in `dev/` is used by the live site.

```bash
cd studio/dev && npm install
bash reset-db.sh                   # fresh database, login owner@studio.test / studio123
node devserver.mjs                 # http://localhost:8787/studio/
psql -h /tmp -p 54322 -U postgres -d studio_test -f schema-test.sql   # database checks
python3 tests/make_images.py && python3 tests/e2e.py && python3 tests/e2e2.py && python3 tests/e2e_m.py  # browser checks (Playwright)
```
