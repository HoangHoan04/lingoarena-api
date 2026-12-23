# Triển khai LingoArena lên production

Toàn bộ hệ thống chạy trên **một VPS** bằng Docker Compose:

| Service | Image | Địa chỉ |
| --- | --- | --- |
| caddy | `caddy:2-alpine` | Nhận HTTPS, tự cấp chứng chỉ Let's Encrypt |
| api | `ghcr.io/hoanghoan04/lingoarena-api` | `https://api.<DOMAIN>` |
| customer | `ghcr.io/hoanghoan04/lingoarena-customer` | `https://<DOMAIN>` (`www.` và `app.` chuyển về đây) |
| admin | `ghcr.io/hoanghoan04/lingoarena-admin` | `https://admin.<DOMAIN>` |
| postgres | `postgres:16-alpine` | nội bộ |
| redis | `redis:7-alpine` | nội bộ |

Image được GitHub Actions build mỗi khi push lên `main` của từng repo. Nếu đã cấu hình secret `DEPLOY_*`, Actions tự SSH vào VPS và chạy `scripts/deploy.sh`.

---

## 1. Chuẩn bị (làm tay, một lần)

1. **VPS** Ubuntu 22.04/24.04, tối thiểu 2 vCPU / 4 GB RAM, khu vực Singapore. Bật backup của nhà cung cấp.
2. **Tên miền**, trỏ DNS (bản ghi A) về IP của VPS: `@`, `www`, `app`, `api`, `admin`.
   Nếu dùng Cloudflare: để **DNS only** (mây xám) cho lần cấp chứng chỉ đầu tiên; sau đó có thể bật proxy với SSL mode **Full (strict)** và đặt `TRUST_PROXY_HOPS=2` trong `api.env`.
3. **Tài khoản dịch vụ**:
   - Cloudinary (bắt buộc, API không khởi động nếu thiếu)
   - SMTP gửi email (Gmail App Password, Google Workspace, Brevo hoặc Amazon SES)
   - Google OAuth client: Authorized redirect URI = `https://api.<DOMAIN>/api/auth/google/callback`
   - OpenAI API key, đặt giới hạn chi tiêu tháng trong trang billing của OpenAI
   - (Tuỳ chọn) Bot Telegram nhận cảnh báo deploy, Cloudflare R2/Backblaze B2 lưu backup

## 2. Cài đặt VPS

```bash
ssh root@<IP>
curl -fsSL https://raw.githubusercontent.com/HoangHoan04/lingoarena-api/main/deploy/scripts/setup-server.sh | bash
```

Script cài Docker, tường lửa (22/80/443), fail2ban, swap 2 GB, tạo user `deploy` và thư mục `/opt/lingoarena`. Sau đó thêm SSH public key của bạn vào `/home/deploy/.ssh/authorized_keys`.

## 3. Đặt file cấu hình lên VPS

```bash
ssh deploy@<IP>
cd /opt/lingoarena
# Lấy compose, Caddyfile, scripts từ repo API
curl -fsSLO https://raw.githubusercontent.com/HoangHoan04/lingoarena-api/main/deploy/docker-compose.yml
curl -fsSLO https://raw.githubusercontent.com/HoangHoan04/lingoarena-api/main/deploy/Caddyfile
for f in deploy.sh backup.sh restore.sh; do
  curl -fsSL -o scripts/$f https://raw.githubusercontent.com/HoangHoan04/lingoarena-api/main/deploy/scripts/$f
done
chmod +x scripts/*.sh
curl -fsSL -o .env https://raw.githubusercontent.com/HoangHoan04/lingoarena-api/main/deploy/.env.example
curl -fsSL -o api.env https://raw.githubusercontent.com/HoangHoan04/lingoarena-api/main/deploy/api.env.example
chmod 600 .env api.env
```

Sửa `.env` và `api.env`. Sinh chuỗi ngẫu nhiên bằng `openssl rand -hex 48`. Các biến **bắt buộc**:

| File | Biến |
| --- | --- |
| `.env` | `DOMAIN`, `ACME_EMAIL`, `DB_PASSWORD`, `REDIS_PASSWORD` |
| `api.env` | `CUSTOMER_URL`, `WEB_FE_URL`, `JWT_SECRET`, `JWT_REFRESH_TOKEN_SECRET`, `ADMIN_BOOTSTRAP_PASSWORD`, `CLOUDINARY_*`, `EMAIL_VALIDATE_ACCOUNT`, `EMAIL_VALIDATE_PASSWORD` |
| `api.env` (nên có) | `GOOGLE_*`, `OPENAI_API_KEY`, `AI_DAILY_MESSAGE_LIMIT`, `AI_MONTHLY_TOKEN_LIMIT`, `TRANSLATE_PROVIDER` + key, `TELEGRAM_*` |

## 4. Đăng nhập GitHub Container Registry trên VPS

Image trên GHCR mặc định là private. Tạo **Personal Access Token (classic)** chỉ với quyền `read:packages`, rồi:

```bash
echo <TOKEN> | docker login ghcr.io -u HoangHoan04 --password-stdin
```

(Hoặc vào GitHub > Packages > từng package > Package settings > đổi sang Public.)

## 5. Cấu hình GitHub (từng repo)

**Settings > Secrets and variables > Actions**

| Repo | Loại | Tên | Giá trị |
| --- | --- | --- | --- |
| cả 3 | Secret | `DEPLOY_HOST` | IP hoặc tên máy VPS |
| cả 3 | Secret | `DEPLOY_USER` | `deploy` |
| cả 3 | Secret | `DEPLOY_SSH_KEY` | private key (nội dung file) có public key trong `authorized_keys` |
| cả 3 | Secret (tuỳ chọn) | `DEPLOY_PORT` | cổng SSH nếu khác 22 |
| customer | Variable | `NEXT_PUBLIC_API_URL` | `https://api.<DOMAIN>/api` |
| customer | Variable | `NEXT_PUBLIC_SITE_URL` | `https://<DOMAIN>` |
| customer | Variable | `NEXT_PUBLIC_SUPPORT_EMAIL` | email hỗ trợ hiện trên trang |
| customer | Variable | `NEXT_PUBLIC_OPERATOR_NAME` | tên đơn vị vận hành (trang pháp lý) |
| admin | Variable | `VITE_API_URL` | `https://api.<DOMAIN>/api` |

Customer và Admin chỉ build image khi đã đặt Variable tương ứng (địa chỉ API được đóng vào bản build).
Tạo thêm **Environment** tên `production` (Settings > Environments) nếu muốn bắt buộc duyệt tay trước khi deploy.

## 6. Lần chạy đầu tiên

Chạy lại workflow `CI/CD` của cả 3 repo (tab Actions > CI/CD > Run workflow) để có image. Sau đó trên VPS:

```bash
cd /opt/lingoarena
./scripts/deploy.sh          # backup -> pull -> migration -> up -> health check
docker compose ps
docker compose logs -f api   # Ctrl+C để thoát
```

Đăng nhập `https://admin.<DOMAIN>` bằng `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD`, rồi **đổi mật khẩu ngay** trong trang tài khoản.

## 7. Backup

```bash
crontab -e
# thêm dòng:
0 2 * * * cd /opt/lingoarena && ./scripts/backup.sh daily >> backups/backup.log 2>&1
```

Để chép backup ra ngoài VPS: `rclone config` (tạo remote, ví dụ `r2`), rồi đặt `BACKUP_REMOTE=r2:lingoarena-backups` trong `.env`.

Khôi phục: `./scripts/restore.sh backups/<file>.dump`. Nên thử khôi phục mỗi tháng một lần.

## 8. Vận hành thường ngày

| Việc | Lệnh |
| --- | --- |
| Xem trạng thái | `docker compose ps` |
| Xem log | `docker compose logs -f --tail=200 api` |
| Deploy tay một service | `./scripts/deploy.sh api sha-abc1234` |
| Quay về bản trước | `./scripts/deploy.sh api sha-<tag cũ>` (tag xem ở GitHub > Packages) |
| Vào database | `docker compose exec postgres psql -U lingoarena lingoarena` |
| Xem migration | `docker compose run --rm api node ./node_modules/typeorm/cli.js -d dist/typeorm/typeorm.config.js migration:show` |

Giám sát uptime: thêm 3 địa chỉ `https://<DOMAIN>`, `https://api.<DOMAIN>/health`, `https://admin.<DOMAIN>` vào UptimeRobot (miễn phí, 5 phút/lần).
