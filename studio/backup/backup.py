#!/usr/bin/env python3
"""Encrypted backup of the Studio Portal: all database records (including deleted ones) and every photo.

Run by .github/workflows/studio-backup.yml every three days; also safe to run by hand.
Reaching the database this way also keeps a free Supabase project from pausing.

Env:
  SUPABASE_URL          e.g. https://abcd.supabase.co
  SUPABASE_SERVICE_KEY  the project's service_role key (Settings → API). Secret: never commit it.
  BACKUP_PASSPHRASE     long password used to encrypt everything. Without it the backup can't be read.
  OUT_DIR               folder to write into (the checked-out `backups` branch)

Writes (every file encrypted with AES-256, openssl, PBKDF2):
  data/<UTC timestamp>.json.enc   everything from backup_dump(), plus the photo index
  photos/<id>.enc                 one file per photo; existing ones are not downloaded again
  photos/index.json.enc           photo name → file, size, sha256
  LATEST.txt                      when the last backup ran (no private data)
Keeps the newest 30 data backups plus the first backup of each of the last 12 months.
Exits non-zero on any failure, so GitHub emails the repo owner.
"""
import datetime as dt
import hashlib
import json
import os
import subprocess
import sys
import urllib.parse
import urllib.request

KEEP_RECENT = 30
KEEP_MONTHS = 12


def env(name):
    v = os.environ.get(name, '').strip()
    if not v:
        sys.exit(f'Missing {name}. See studio/backup/README.md.')
    return v


def encrypt(data: bytes) -> bytes:
    return subprocess.run(['openssl', 'enc', '-aes-256-cbc', '-pbkdf2', '-iter', '200000', '-salt', '-pass', 'env:BACKUP_PASSPHRASE'],
                          input=data, capture_output=True, check=True).stdout


def decrypt(data: bytes) -> bytes:
    return subprocess.run(['openssl', 'enc', '-d', '-aes-256-cbc', '-pbkdf2', '-iter', '200000', '-pass', 'env:BACKUP_PASSPHRASE'],
                          input=data, capture_output=True, check=True).stdout


def request(url, key, method='GET', body=None):
    req = urllib.request.Request(url, method=method, data=body, headers=auth_headers(key, {'Content-Type': 'application/json'}))
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def auth_headers(key, extra=None):
    # New-style secret keys (sb_secret_…) go in `apikey` only; legacy service_role keys are JWTs and also go in Authorization.
    h = {'apikey': key, **(extra or {})}
    if key.count('.') == 2:
        h['Authorization'] = f'Bearer {key}'
    return h


def photo_file(name):
    return hashlib.sha256(name.encode()).hexdigest()[:40] + '.enc'


def main():
    url, key = env('SUPABASE_URL').rstrip('/'), env('SUPABASE_SERVICE_KEY')
    env('BACKUP_PASSPHRASE')
    out = env('OUT_DIR')
    os.makedirs(f'{out}/data', exist_ok=True)
    os.makedirs(f'{out}/photos', exist_ok=True)

    dump = json.loads(request(f'{url}/rest/v1/rpc/backup_dump', key, 'POST', b'{}'))
    if not isinstance(dump, dict) or 'transactions' not in dump:
        sys.exit('backup_dump returned something unexpected; has the latest schema.sql been run?')

    # photos: download only the ones not already backed up
    index_path = f'{out}/photos/index.json.enc'
    index = json.loads(decrypt(open(index_path, 'rb').read())) if os.path.exists(index_path) else {}
    new = 0
    for obj in dump.get('storage', []):
        name = obj['name']
        fname = photo_file(name)
        if name in index and os.path.exists(f'{out}/photos/{fname}'):
            continue
        raw = request(f'{url}/storage/v1/object/studio/' + urllib.parse.quote(name), key)
        open(f'{out}/photos/{fname}', 'wb').write(encrypt(raw))
        index[name] = {'file': fname, 'size': len(raw), 'sha256': hashlib.sha256(raw).hexdigest(),
                       'mimetype': (obj.get('metadata') or {}).get('mimetype')}
        new += 1
    live = {o['name'] for o in dump.get('storage', [])}
    for name, meta in index.items():
        meta['deleted_from_app'] = name not in live   # keep the file: a deleted photo may still be wanted
    open(index_path, 'wb').write(encrypt(json.dumps(index, sort_keys=True).encode()))

    dump['photos'] = index
    stamp = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H%MZ')
    open(f'{out}/data/{stamp}.json.enc', 'wb').write(encrypt(json.dumps(dump, ensure_ascii=False).encode()))

    # retention: newest 30, plus the first backup of each of the last 12 months
    files = sorted(f for f in os.listdir(f'{out}/data') if f.endswith('.json.enc'))
    keep = set(files[-KEEP_RECENT:])
    months = {}
    for f in files:
        months.setdefault(f[:7], f)
    keep |= set(sorted(months.values())[-KEEP_MONTHS:])
    for f in files:
        if f not in keep:
            os.remove(f'{out}/data/{f}')

    counts = {k: len(v) for k, v in dump.items() if isinstance(v, list)}
    open(f'{out}/LATEST.txt', 'w').write(
        f'Last backup: {stamp}\nSchema version: {dump.get("schema_version")}\nData file: data/{stamp}.json.enc\n'
        f'Photos backed up: {len(index)} ({new} new this run)\n')
    print(f'Backup {stamp}: {sum(counts.values())} records in {len(counts)} tables, {len(index)} photos ({new} new).')


if __name__ == '__main__':
    main()
