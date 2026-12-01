#!/usr/bin/env bash
# Tests the whole backup → wipe → restore cycle on the LOCAL development database.
# Never run this against production: it deletes the local database.
#   bash scripts/test-backup-restore.sh
set -euo pipefail
cd "$(dirname "$0")/.."

eval "$(npx supabase status -o env | sed 's/^/export SB_/')"
[[ "$SB_API_URL" == http://127.0.0.1* ]] || { echo "Kun mod lokal database!"; exit 1; }

export DATABASE_URL="$SB_DB_URL"
export NEXT_PUBLIC_SUPABASE_URL="$SB_API_URL"
export SUPABASE_SECRET_KEY="$SB_SECRET_KEY"
# The local Supabase storage speaks S3 – a stand-in for Hetzner/Backblaze while testing.
export BACKUP_S3_ENDPOINT="$SB_STORAGE_S3_URL"
export BACKUP_S3_REGION="$SB_S3_PROTOCOL_REGION"
export BACKUP_S3_ACCESS_KEY_ID="$SB_S3_PROTOCOL_ACCESS_KEY_ID"
export BACKUP_S3_SECRET_ACCESS_KEY="$SB_S3_PROTOCOL_ACCESS_KEY_SECRET"
export BACKUP_S3_BUCKET="backups"
export BACKUP_ENCRYPTION_KEY="lokal-test-noegle-som-er-lang-nok-1234"
export PG_DUMP="${PG_DUMP:-docker run --rm --network host postgres:17 pg_dump}"
WORK="$(mktemp -d)"

counts() {
  psql "$DATABASE_URL" -At -c "select
    (select count(*) from public.organizations) || ' kunder, ' ||
    (select count(*) from public.contacts) || ' kontakter, ' ||
    (select count(*) from public.interactions) || ' interaktioner, ' ||
    (select count(*) from public.sales_cases) || ' salgssager, ' ||
    (select count(*) from public.documents) || ' dokumenter, ' ||
    (select count(*) from public.tasks) || ' påmindelser, ' ||
    (select count(*) from public.app_users) || ' brugere, ' ||
    (select count(*) from auth.users) || ' logins, ' ||
    (select count(*) from public.audit_log) || ' logposter, ' ||
    (select visit_interval_a_months from public.settings) || ' mdr. (A), ' ||
    (select count(*) from storage.objects where bucket_id = 'documents') || ' filer'"
}

echo "1/6 Forbereder: testfil og backup-bucket"
npx tsx scripts/test/backup-prepare.mts
psql "$DATABASE_URL" -q -c "update public.settings set visit_interval_a_months = 4"
BEFORE="$(counts)"; echo "    Før:   $BEFORE"

echo "2/6 Tager backup"
npm run -s backup
KEY="$(npm run -s restore -- --list | head -1 | awk '{print $1}')"

echo "3/6 Henter backupfilen ned ($KEY)"
npx tsx scripts/test/backup-download.mts "$KEY" "$WORK/backup.enc"

echo "4/6 Sletter hele den lokale database (simulerer et nyt, tomt projekt)"
npx supabase db reset >/dev/null 2>&1
echo "    Tom:   $(counts)"

echo "5/6 Gendanner"
npm run -s restore -- --file "$WORK/backup.enc"

AFTER="$(counts)"; echo "    Efter: $AFTER"
echo "6/6 Sammenligner"
psql "$DATABASE_URL" -q -c "update public.settings set visit_interval_a_months = 3" >/dev/null
rm -rf "$WORK"
if [[ "$BEFORE" == "$AFTER" ]]; then echo "OK: gendannelsen er identisk med det oprindelige."; else echo "FEJL: forskel mellem før og efter"; exit 1; fi
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="$SB_PUBLISHABLE_KEY" npx tsx scripts/test/login-check.mts
