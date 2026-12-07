# Studio Portal backups

Every three days a GitHub Action (`.github/workflows/studio-backup.yml`) saves an **encrypted** copy of
everything to the `backups` branch of this repository:

- **All database records**, including deleted and archived ones, the list of logins, and the schema version.
- **Every photo**, as its own encrypted file. Photos already backed up aren't downloaded again, and photos
  deleted in the app are kept.
- Each photo's size and SHA-256 checksum, so a restore can prove the files are intact.

Each run also reaches the database. That stops a **free** Supabase project from pausing after a week without use.

**The repository is public, so every file is encrypted** with AES-256 (`openssl enc -aes-256-cbc -pbkdf2`,
200,000 iterations) using a passphrase that is stored only as a GitHub secret and wherever you keep your passwords.
**Without the passphrase the backups cannot be read by anyone, including you.** Write it down somewhere safe.

The workflow keeps the newest 30 backups plus the first backup of each of the last 12 months. Git history keeps
older encrypted files too. If a run fails, GitHub emails the repository owner.

## One-time setup

1. **Run the latest `studio/supabase/schema.sql`** in Supabase (SQL Editor → New query → paste → Run).
   It adds `backup_dump()`, which only the service key can call.
2. **Copy the service key.** In Supabase, go to Project Settings → API Keys and copy a **secret** key (`sb_secret_…`).
   The legacy `service_role` key also works. It can read everything, so it only ever goes into GitHub secrets: never into code or chat.
3. **Choose a passphrase**, at least 5 random words, and save it in your password manager.
4. **Add three repository secrets.** On GitHub, open the repository → Settings → Secrets and variables →
   Actions → New repository secret:

   | Name | Value |
   |---|---|
   | `STUDIO_SUPABASE_URL` | `https://tsubzipfqfvuglduymqn.supabase.co` |
   | `STUDIO_SUPABASE_SERVICE_KEY` | the service key from step 2 |
   | `STUDIO_BACKUP_PASSPHRASE` | the passphrase from step 3 |

5. **Run the first backup.** Go to Actions → Studio backup → Run workflow. After about a minute, a `backups`
   branch appears with `LATEST.txt` showing the time.

GitHub stops scheduled workflows in a public repository after 60 days without any repository activity, and
emails a warning first. If you get that email, open Actions → Studio backup and click **Enable workflow**.

## Checking a backup

Download the `backups` branch (Code → switch to `backups` → Download ZIP, or `git clone -b backups …`), then:

```sh
export BACKUP_PASSPHRASE='your passphrase'
python3 studio/backup/restore.py verify path/to/backups
```

This prints record counts and money totals, and checks every photo against its checksum.
`restore.py export path/to/backups out/` writes readable JSON plus the photos as normal image files.

## Restoring into a new Supabase project

Use this if the original project is lost or damaged. Don't restore over a project that still has data: the
restore refuses to run on one.

1. Create a new Supabase project. In its SQL Editor, run `studio/supabase/schema.sql`.
2. Write the restore SQL, then paste it into the new project's SQL Editor and Run. It ends by printing the
   number of clients, transactions and invoices:

   ```sh
   python3 studio/backup/restore.py sql path/to/backups > restore.sql
   ```

3. Upload the photos:

   ```sh
   SUPABASE_URL=https://NEW.supabase.co SUPABASE_SERVICE_KEY=… python3 studio/backup/restore.py photos path/to/backups
   ```

4. Point the app at the new project: put its URL and publishable key in `studio/config.js` and push.
5. Log in. The first login claims the studio. Then update the GitHub secrets to the new project.

## Tested

This was tested on 7 Dec 2026, locally, on a copy with real-shaped data: 4 clients, a project with 8 stages,
4 pieces with 12 photo files, 12 transactions including reversals, and a part-paid invoice.

- The backup ran twice. The second run found 0 new photos.
- Every table restored into an empty database matched the source exactly, including money totals and invoice status.
- All 12 photos came back byte-identical.
- The app opened on the restored copy and showed the same totals.
- A wrong passphrase and a wrong key both failed loudly.

The real GitHub Action and the real Supabase project can only be tested once the secrets are added (setup step 5).
