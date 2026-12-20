#!/bin/sh
# Daily PostgreSQL backup. Keeps 7 days of daily files and 30 days of Sunday copies.
# Cron (2:00 AM):  0 2 * * * /opt/pnc/scripts/backup.sh >> /var/log/pnc-backup.log 2>&1
set -e
DIR=${BACKUP_DIR:-/var/backups/pnc}; mkdir -p "$DIR/daily" "$DIR/weekly"
F="$DIR/daily/pnc_$(date +%F).sql.gz"
pg_dump "$DATABASE_URL" | gzip > "$F"
[ "$(date +%u)" = "7" ] && cp "$F" "$DIR/weekly/"
find "$DIR/daily" -name '*.sql.gz' -mtime +7 -delete
find "$DIR/weekly" -name '*.sql.gz' -mtime +30 -delete
echo "Backup OK: $F"
