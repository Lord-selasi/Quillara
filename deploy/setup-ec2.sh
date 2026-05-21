#!/usr/bin/env bash
# EC2 initialization script — Ubuntu 22.04 / 24.04 LTS
#
# Run once after launching the instance:
#   chmod +x setup-ec2.sh
#   sudo bash setup-ec2.sh api.yourdomain.com your@email.com
#
# What this does:
#   1. Updates the system
#   2. Adds 2 GB swap (prevents OOM when Docker builds the ML image)
#   3. Installs Docker + Docker Compose plugin
#   4. Installs Nginx + Certbot (Let's Encrypt SSL)
#   5. Configures UFW firewall
#   6. Writes Nginx config and obtains SSL certificate
#   7. Registers a systemd service for auto-start on reboot

set -euo pipefail

API_DOMAIN="${1:?Usage: $0 <api-domain> <admin-email>}"
ADMIN_EMAIL="${2:?Usage: $0 <api-domain> <admin-email>}"
APP_DIR="/opt/quillara"

echo "======================================================"
echo " Quillara EC2 Setup"
echo " Domain : $API_DOMAIN"
echo " Email  : $ADMIN_EMAIL"
echo "======================================================"

# ── 1. System update ──────────────────────────────────────────────────────────
echo "[1/7] Updating system..."
apt-get update -y
apt-get upgrade -y
apt-get install -y curl git unzip

# ── 2. Swap space (2 GB) ──────────────────────────────────────────────────────
echo "[2/7] Configuring swap..."
if [ ! -f /swapfile ]; then
    fallocate -l 2G /swapfile
    chmod 600 /swapfile
    mkswap /swapfile
    swapon /swapfile
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
    sysctl vm.swappiness=10
    echo 'vm.swappiness=10' >> /etc/sysctl.conf
    echo "  2 GB swap created."
else
    echo "  Swap already exists, skipping."
fi

# ── 3. Docker ─────────────────────────────────────────────────────────────────
echo "[3/7] Installing Docker..."
if ! command -v docker &>/dev/null; then
    curl -fsSL https://get.docker.com | sh
    usermod -aG docker ubuntu
    systemctl enable --now docker
    echo "  Docker installed."
else
    echo "  Docker already installed, skipping."
fi

if ! docker compose version &>/dev/null; then
    apt-get install -y docker-compose-plugin
    echo "  Docker Compose plugin installed."
fi

# ── 4. Nginx ──────────────────────────────────────────────────────────────────
echo "[4/7] Installing Nginx..."
apt-get install -y nginx
systemctl enable --now nginx

# ── 5. Certbot (snap) ─────────────────────────────────────────────────────────
echo "[5/7] Installing Certbot..."
apt-get install -y snapd
snap wait system seed.loaded
snap install --classic certbot
ln -sf /snap/bin/certbot /usr/bin/certbot

# ── 6. Firewall ───────────────────────────────────────────────────────────────
echo "[6/7] Configuring firewall..."
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable
echo "  UFW enabled: SSH + HTTP + HTTPS allowed."

# ── 7. Nginx config + SSL certificate ────────────────────────────────────────
echo "[7/7] Configuring Nginx and obtaining SSL certificate..."

# Write config with HTTP only first so certbot can do the ACME challenge
cat > /etc/nginx/sites-available/quillara-api <<NGINXEOF
server {
    listen 80;
    server_name ${API_DOMAIN};

    location / {
        proxy_pass         http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header   Host              \$host;
        proxy_set_header   X-Real-IP         \$remote_addr;
        proxy_set_header   X-Forwarded-For   \$proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto \$scheme;
        proxy_set_header   Connection        "";
        proxy_buffering    off;
        proxy_cache        off;
        proxy_read_timeout 300s;
        client_max_body_size 30M;
    }
}
NGINXEOF

ln -sf /etc/nginx/sites-available/quillara-api /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

# Obtain SSL certificate and let certbot rewrite the Nginx config with HTTPS
certbot --nginx \
    -d "${API_DOMAIN}" \
    --non-interactive \
    --agree-tos \
    --email "${ADMIN_EMAIL}" \
    --redirect

# Inject security headers into the HTTPS server block certbot created
# certbot appends the HTTPS block — we patch it in place
NGINX_CONF="/etc/nginx/sites-available/quillara-api"
if grep -q "listen 443" "${NGINX_CONF}"; then
    sed -i '/listen 443 ssl/a\
\
    add_header X-Frame-Options "DENY" always;\
    add_header X-Content-Type-Options "nosniff" always;\
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;\
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;\
    add_header Permissions-Policy "geolocation=(), microphone=(), camera=()" always;' "${NGINX_CONF}"
    nginx -t && systemctl reload nginx
    echo "  Security headers injected."
fi

# Auto-renew cron (twice daily as recommended by Let's Encrypt)
(crontab -l 2>/dev/null | grep -v certbot; echo "0 0,12 * * * certbot renew --quiet") | crontab -

# ── App directory + systemd service ──────────────────────────────────────────
mkdir -p "${APP_DIR}"
chown ubuntu:ubuntu "${APP_DIR}"

cat > /etc/systemd/system/quillara.service <<SYSTEMDEOF
[Unit]
Description=Quillara Application (Docker Compose)
Requires=docker.service
After=docker.service network-online.target

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=${APP_DIR}
ExecStart=/usr/bin/docker compose -f docker-compose.aws.yml up -d --remove-orphans
ExecStop=/usr/bin/docker compose -f docker-compose.aws.yml down
TimeoutStartSec=300
User=ubuntu
Group=ubuntu

[Install]
WantedBy=multi-user.target
SYSTEMDEOF

systemctl daemon-reload
systemctl enable quillara

# ── Done ──────────────────────────────────────────────────────────────────────
echo ""
echo "======================================================"
echo " EC2 setup complete!"
echo "======================================================"
echo ""
echo "Next steps:"
echo "  1. Clone your repo into ${APP_DIR}:"
echo "       cd ${APP_DIR}"
echo "       git clone https://github.com/YOUR_USERNAME/Quillara ."
echo ""
echo "  2. Create the production env file:"
echo "       cp deploy/.env.aws.example .env.production"
echo "       nano .env.production"
echo ""
echo "  3. Build and start the app (first build ~20 min due to ML deps):"
echo "       docker compose -f docker-compose.aws.yml build"
echo "       docker compose -f docker-compose.aws.yml up -d"
echo ""
echo "  4. Check logs:"
echo "       docker compose -f docker-compose.aws.yml logs -f api"
echo ""
