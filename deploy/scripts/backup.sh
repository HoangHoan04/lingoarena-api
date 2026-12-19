#!/usr/bin/env bash
# Backup PostgreSQL. Cron gợi ý (02:00 mỗi ngày):
#   0 2 * * * cd /opt/lingoarena && ./scripts/backup.sh daily >> backups/backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."

LABEL="${1:-manual}"
# shellcheck disable=SC1091
set -a; source .env; set +a
DB_NAME="${DB_NAME:-lingoarena}"
DB_USER="${DB_USER:-lingoarena}"
KEEP="${BACKUP_KEEP_DAYS:-14}"

mkdir -p backups
FILE="backups/${DB_NAME}-$(date +%Y%m%d-%H%M%S)-${LABEL}.dump"

docker compose exec -T postgres pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc > "$FILE"
# Kiểm tra file đọc được
docker compose exec -T postgres pg_restore --list < "$FILE" > /dev/null
echo "[backup] $(date -Iseconds) đã tạo $FILE ($(du -h "$FILE" | cut -f1))"

if [[ -n "${BACKUP_REMOTE:-}" ]] && command -v rclone >/dev/null; then
  rclone copy "$FILE" "$BACKUP_REMOTE" && echo "[backup] đã chép lên $BACKUP_REMOTE"
fi

find backups -name "*.dump" -mtime +"$KEEP" -delete
