#!/usr/bin/env python3
"""Restore a Studio Portal backup made by backup.py.

  export BACKUP_PASSPHRASE='…'
  python3 restore.py verify  <backups-folder> [data/<file>.json.enc]
      Decrypts the newest (or given) backup, prints record counts and checks every photo against its checksum.
  python3 restore.py sql     <backups-folder> [data/<file>.json.enc] > restore.sql
      Writes SQL that loads every record into a NEW, EMPTY project that already has schema.sql run.
      Paste it into Supabase's SQL editor (or run with psql). It refuses to run on a project that has data.
  SUPABASE_URL=… SUPABASE_SERVICE_KEY=… python3 restore.py photos <backups-folder>
      Uploads every photo back to the project's private `studio` storage bucket, under its original name.
  python3 restore.py export <backups-folder> <out-folder>
      Writes the decrypted data as readable JSON and the photos as normal image files, to look at by hand.

See README.md for the full restore steps.
"""
import hashlib
import json
import os
import secrets
import subprocess
import sys
import urllib.parse
import urllib.request

# load order respects foreign keys; members are skipped (logins differ on a new project — the first login claims it)
TABLES = ['product_types', 'categories', 'clients', 'projects', 'project_stages', 'products', 'orders', 'order_items',
          'invoices', 'transactions', 'notes', 'media', 'firings', 'todos', 'invoice_number_floor', 'saved_tips', 'saved_pieces', 'project_order_items', 'product_client_prices']
CODE_SEQS = {'clients': 'client_code_seq', 'projects': 'project_code_seq', 'orders': 'order_code_seq',
             'products': 'product_code_seq', 'transactions': 'transaction_code_seq'}


def decrypt(data: bytes) -> bytes:
    if not os.environ.get('BACKUP_PASSPHRASE'):
        sys.exit('Set BACKUP_PASSPHRASE first.')
    r = subprocess.run(['openssl', 'enc', '-d', '-aes-256-cbc', '-pbkdf2', '-iter', '200000', '-pass', 'env:BACKUP_PASSPHRASE'],
                       input=data, capture_output=True)
    if r.returncode:
        sys.exit('Could not decrypt: wrong BACKUP_PASSPHRASE, or the file is damaged.')
    return r.stdout


def load(folder, which=None):
    files = sorted(f for f in os.listdir(f'{folder}/data') if f.endswith('.json.enc'))
    if not files:
        sys.exit('No backups found in data/.')
    path = os.path.join(folder, which) if which else f'{folder}/data/{files[-1]}'
    return path, json.loads(decrypt(open(path, 'rb').read()))


def verify(folder, which=None):
    path, d = load(folder, which)
    print(f'Backup {os.path.basename(path)} · exported {d.get("exported_at")} · schema version {d.get("schema_version")}')
    for t in ['members'] + TABLES:
        print(f'  {t:22} {len(d.get(t, [])):6}')
    money_in = sum(float(t['amount']) for t in d.get('transactions', []) if t['direction'] == 'in' and not t.get('deleted_at'))
    money_out = sum(float(t['amount']) for t in d.get('transactions', []) if t['direction'] == 'out' and not t.get('deleted_at'))
    print(f'  money in ₹{money_in:,.2f} · money out ₹{money_out:,.2f}')
    bad = 0
    for name, m in d.get('photos', {}).items():
        f = f'{folder}/photos/{m["file"]}'
        if not os.path.exists(f) or hashlib.sha256(decrypt(open(f, 'rb').read())).hexdigest() != m['sha256']:
            print('  PHOTO PROBLEM:', name)
            bad += 1
    print(f'  photos {len(d.get("photos", {}))}, {bad} problems')
    if bad:
        sys.exit(1)
    return d


def sql(folder, which=None):
    _, d = load(folder, which)
    out = ['-- Studio Portal restore. Run on a NEW project after schema.sql.', 'begin;',
           "do $$ begin if exists (select 1 from public.clients) or exists (select 1 from public.transactions) then "
           "raise exception 'This project already has data. Restore only into an empty project.'; end if; end $$;"]
    # two links point "forward" (invoice → its latest payment, piece → its cover photo): load without them, then fill them in
    later = {'invoices': 'transaction_id', 'products': 'primary_media_id', 'projects': 'follows_project_id', 'project_stages': 'follows_stage_id'}   # links filled in once every row exists
    fixups = []
    for t in TABLES:
        rows = d.get(t, [])
        if not rows:
            continue
        if t in later:
            col = later[t]
            fixups.append((t, col, [{'id': r['id'], col: r.get(col)} for r in rows if r.get(col)]))
            rows = [{**r, col: None} for r in rows]
        if t == 'transactions':   # originals before their reversals
            rows = sorted(rows, key=lambda r: r.get('reverses_id') is not None)
        tag = 'r' + secrets.token_hex(6)
        out.append(f'alter table public.{t} disable trigger user;')
        out.append(f'insert into public.{t} select * from jsonb_populate_recordset(null::public.{t}, ${tag}${json.dumps(rows, ensure_ascii=False)}${tag}$::jsonb) on conflict do nothing;')
        out.append(f'alter table public.{t} enable trigger user;')
    for t, col, pairs in fixups:
        if pairs:
            tag = 'r' + secrets.token_hex(6)
            out.append(f'alter table public.{t} disable trigger user;')
            out.append(f'update public.{t} x set {col} = y.{col} from jsonb_to_recordset(${tag}${json.dumps(pairs)}${tag}$::jsonb) as y(id uuid, {col} uuid) where x.id = y.id;')
            out.append(f'alter table public.{t} enable trigger user;')
    for t, seq in CODE_SEQS.items():
        out.append(f"select setval('public.{seq}', greatest(1, coalesce((select max(nullif(regexp_replace(code, '\\D', '', 'g'), '')::bigint) from public.{t}), 1)));")
    for t in ('product_types', 'categories'):
        out.append(f"select setval(pg_get_serial_sequence('public.{t}', 'id'), greatest(1, coalesce((select max(id) from public.{t}), 1))) "
                   f"where pg_get_serial_sequence('public.{t}', 'id') is not null;")
    out.append('commit;')
    out.append("select 'Restored: ' || (select count(*) from public.clients) || ' clients, ' || (select count(*) from public.transactions) || ' transactions, ' || (select count(*) from public.invoices) || ' invoices' as result;")
    print('\n'.join(out))


def photos(folder):
    url, key = os.environ.get('SUPABASE_URL', '').rstrip('/'), os.environ.get('SUPABASE_SERVICE_KEY', '')
    if not url or not key:
        sys.exit('Set SUPABASE_URL and SUPABASE_SERVICE_KEY for the project you are restoring into.')
    _, d = load(folder)
    done = 0
    for name, m in d.get('photos', {}).items():
        if m.get('deleted_from_app'):
            continue
        raw = decrypt(open(f'{folder}/photos/{m["file"]}', 'rb').read())
        req = urllib.request.Request(f'{url}/storage/v1/object/studio/' + urllib.parse.quote(name), data=raw, method='POST', headers={
            'apikey': key, **({'Authorization': f'Bearer {key}'} if key.count('.') == 2 else {}),
            'Content-Type': m.get('mimetype') or 'application/octet-stream', 'x-upsert': 'true'})
        urllib.request.urlopen(req, timeout=120).read()
        done += 1
    print(f'Uploaded {done} photos.')


def export(folder, dest):
    _, d = load(folder)
    os.makedirs(f'{dest}/photos', exist_ok=True)
    json.dump(d, open(f'{dest}/data.json', 'w'), ensure_ascii=False, indent=1)
    for name, m in d.get('photos', {}).items():
        target = os.path.join(dest, 'photos', name.replace('/', '__'))
        open(target, 'wb').write(decrypt(open(f'{folder}/photos/{m["file"]}', 'rb').read()))
    print(f'Wrote {dest}/data.json and {len(d.get("photos", {}))} photos.')


if __name__ == '__main__':
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    cmd, folder, *rest = sys.argv[1:]
    {'verify': lambda: verify(folder, *rest), 'sql': lambda: sql(folder, *rest), 'photos': lambda: photos(folder),
     'export': lambda: export(folder, *rest)}.get(cmd, lambda: sys.exit(__doc__))()
