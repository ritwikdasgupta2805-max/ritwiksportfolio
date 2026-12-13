#!/usr/bin/env bash
# LOCAL TESTING ONLY: recreate the local test database with the real schema and one login
# (owner@studio.test / studio123). Needs a local Postgres on /tmp:54322 (see README).
set -euo pipefail
cd "$(dirname "$0")"
P="psql -h ${PGHOST:-/tmp} -p ${PGPORT:-54322} -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "drop database if exists studio_test with (force)" >/dev/null
$P -c "create database studio_test" >/dev/null
$P -d studio_test -f supabase-stub.sql >/dev/null
$P -d studio_test -f ../supabase/schema.sql >/dev/null
$P -d studio_test -f legacy-stages.sql >/dev/null
$P -d studio_test -c "insert into auth.users (email, encrypted_password) values
  ('owner@studio.test', crypt('studio123', gen_salt('bf'))),
  ('stranger@studio.test', crypt('studio123', gen_salt('bf')))" >/dev/null
rm -rf .storage
echo "Local studio_test database ready (owner@studio.test / studio123)"
