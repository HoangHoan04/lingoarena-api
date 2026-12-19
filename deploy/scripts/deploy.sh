#!/usr/bin/env bash
# Triển khai bản mới trên VPS.
#   ./scripts/deploy.sh                      # kéo tag hiện tại trong .env (mặc định main) cho mọi service
#   ./scripts/deploy.sh api sha-abc1234      # chỉ cập nhật API lên tag chỉ định
#   ./scripts/deploy.sh customer sha-abc1234
#   ./scripts/deploy.sh admin sha-abc1234
# Thứ tự: backup DB -> kéo image -> chạy migration (API) -> khởi động lại -> kiểm tra health -> tự quay lui nếu lỗi.
set -euo pipefail

cd "$(dirname "$0")/.."
SERVICE="${1:-all}"
TAG="${2:-}"

log() { printf '[deploy %s] %s\n' "$(date +%H:%M:%S)" "$*"; }

set_tag() {
  local var="$1" value="$2"
  if grep -q "^${var}=" .env; then
    sed -i "s|^${var}=.*|${var}=${value}|" .env
  else
    echo "${var}=${value}" >> .env
  fi
}

get_tag() { grep -E "^$1=" .env | cut -d= -f2- || true; }

notify() {
  # Gửi Telegram nếu api.env có cấu hình
  local token chat
  token=$(grep -E '^TELEGRAM_BOT_TOKEN=' api.env | cut -d= -f2- || true)
  chat=$(grep -E '^TELEGRAM_CHAT_ID=' api.env | cut -d= -f2- || true)
  if [[ -n "$token" && -n "$chat" ]]; then
    curl -fsS -m 10 "https://api.telegram.org/bot${token}/sendMessage" \
      --data-urlencode "chat_id=${chat}" --data-urlencode "text=$1" >/dev/null || true
  fi
}

wait_healthy() {
  local url="$1" tries="${2:-30}"
  for _ in $(seq 1 "$tries"); do
    if docker compose exec -T caddy wget -qO- "$url" >/dev/null 2>&1; then return 0; fi
    sleep 3
  done
  return 1
}

case "$SERVICE" in
  all|api|customer|admin) ;;
  *) echo "Service không hợp lệ: $SERVICE (all|api|customer|admin)"; exit 1 ;;
esac

PREV_API=$(get_tag API_TAG); PREV_CUSTOMER=$(get_tag CUSTOMER_TAG); PREV_ADMIN=$(get_tag ADMIN_TAG)
if [[ -n "$TAG" && "$SERVICE" != "all" ]]; then
  set_tag "$(echo "$SERVICE" | tr '[:lower:]' '[:upper:]')_TAG" "$TAG"
fi

log "Backup database trước khi deploy"
./scripts/backup.sh pre-deploy

if [[ "$SERVICE" == "all" ]]; then
  docker compose pull
else
  docker compose pull "$SERVICE"
fi

if [[ "$SERVICE" == "all" || "$SERVICE" == "api" ]]; then
  log "Chạy migration"
  docker compose up -d postgres redis
  if ! docker compose run --rm --no-deps api node ./node_modules/typeorm/cli.js -d dist/typeorm/typeorm.config.js migration:run; then
    log "Migration lỗi: giữ nguyên bản đang chạy"
    set_tag API_TAG "$PREV_API"
    notify "❌ LingoArena: migration lỗi, đã huỷ deploy ${SERVICE}:${TAG:-current}"
    exit 1
  fi
fi

log "Khởi động lại"
if [[ "$SERVICE" == "all" ]]; then
  docker compose up -d --remove-orphans
else
  docker compose up -d --no-deps "$SERVICE"
fi

ok=true
if [[ "$SERVICE" == "all" || "$SERVICE" == "api" ]]; then
  wait_healthy "http://api:4300/health" || ok=false
fi
if [[ "$SERVICE" == "all" || "$SERVICE" == "customer" ]]; then
  wait_healthy "http://customer:3000/robots.txt" || ok=false
fi
if [[ "$SERVICE" == "all" || "$SERVICE" == "admin" ]]; then
  wait_healthy "http://admin/healthz" || ok=false
fi

if [[ "$ok" != true ]]; then
  log "Health check lỗi: quay lại bản trước"
  set_tag API_TAG "$PREV_API"; set_tag CUSTOMER_TAG "$PREV_CUSTOMER"; set_tag ADMIN_TAG "$PREV_ADMIN"
  docker compose up -d --no-deps api customer admin
  notify "⚠️ LingoArena: ${SERVICE}:${TAG:-current} không healthy, đã quay lại bản trước"
  exit 1
fi

docker image prune -f >/dev/null 2>&1 || true
log "Xong: ${SERVICE} ${TAG:-}"
notify "✅ LingoArena: đã deploy ${SERVICE} ${TAG:-}"
