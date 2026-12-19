#!/usr/bin/env bash
# Cài đặt lần đầu trên VPS Ubuntu 22.04/24.04 mới (chạy bằng root hoặc sudo).
#   curl -fsSL https://raw.githubusercontent.com/HoangHoan04/lingoarena-api/main/deploy/scripts/setup-server.sh | sudo bash
# Sau đó làm tiếp theo deploy/README.md (mục 3 trở đi).
set -euo pipefail

APP_DIR=/opt/lingoarena
DEPLOY_USER=deploy

echo "== Cập nhật hệ thống"
apt-get update -y && apt-get upgrade -y
apt-get install -y ca-certificates curl ufw fail2ban unattended-upgrades rclone

echo "== Tường lửa: chỉ mở SSH, HTTP, HTTPS"
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable

echo "== Docker"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi

echo "== User deploy"
if ! id "$DEPLOY_USER" >/dev/null 2>&1; then
  adduser --disabled-password --gecos "" "$DEPLOY_USER"
fi
usermod -aG docker "$DEPLOY_USER"
mkdir -p /home/$DEPLOY_USER/.ssh
touch /home/$DEPLOY_USER/.ssh/authorized_keys
chmod 700 /home/$DEPLOY_USER/.ssh && chmod 600 /home/$DEPLOY_USER/.ssh/authorized_keys
chown -R $DEPLOY_USER:$DEPLOY_USER /home/$DEPLOY_USER/.ssh

echo "== Thư mục ứng dụng"
mkdir -p $APP_DIR/scripts $APP_DIR/backups
chown -R $DEPLOY_USER:$DEPLOY_USER $APP_DIR

echo "== Swap 2GB (tránh hết RAM khi build/khởi động)"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== Tắt đăng nhập SSH bằng mật khẩu (chỉ dùng SSH key)"
sed -i 's/^#\?PasswordAuthentication .*/PasswordAuthentication no/' /etc/ssh/sshd_config
systemctl reload ssh || systemctl reload sshd || true

echo
echo "Xong. Việc tiếp theo:"
echo "  1. Thêm public key vào /home/$DEPLOY_USER/.ssh/authorized_keys"
echo "  2. Chép thư mục deploy/ vào $APP_DIR, tạo .env và api.env (xem deploy/README.md)"
