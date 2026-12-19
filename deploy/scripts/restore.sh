#!/usr/bin/env bash
# Khôi phục database từ file .dump. XOÁ dữ liệu hiện tại của database.
#   ./scripts/restore.sh backups/lingoarena-20270101-020000-daily.dump
set -euo pipefail
cd "$(dirname "$0")/.."

FILE="${1:?Cần đường dẫn file .dump}"
[[ -f "$FILE" ]] || { echo "Không thấy $FILE"; exit 1; }
# shellcheck disable=SC1091
set -a; source .env; set +a
DB_NAME="${DB_NAME:-lingoarena}"
DB_USER="${DB_USER:-lingoarena}"

read -r -p "Khôi phục $FILE vào database '$DB_NAME'? Dữ liệu hiện tại sẽ bị thay thế. Gõ 'yes' để tiếp tục: " ans
[[ "$ans" == "yes" ]] || { echo "Đã huỷ"; exit 1; }

docker compose stop api
docker compose exec -T postgres pg_restore -U "$DB_USER" -d "$DB_NAME" --clean --if-exists --no-owner < "$FILE"
docker compose start api
echo "[restore] xong, kiểm tra: docker compose logs -f api"
