#!/usr/bin/env bash
# Saves the short links to backups/ and deletes the backups that are older than 14 days.
# Let cron run it every night, the README shows how.
set -euo pipefail
cd "$(dirname "$0")/.."

DAYS=14

# The letters are in there, so only the owner may read the files.
umask 077
mkdir -p backups
file="backups/bouquets-$(date +%F).sql.gz"
trap 'rm -f "$file.part"' EXIT

docker compose exec -T postgres pg_dump --username=bouquets --clean --if-exists bouquets | gzip > "$file.part"
mv "$file.part" "$file"

# Old files only go once a new one is there.
find backups -name 'bouquets-*.sql.gz' -mtime "+$((DAYS - 1))" -delete
echo "Saved $file"
