#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run as root: sudo bash scripts/provision-vm.sh <deployment-user>" >&2
  exit 1
fi

DEPLOY_USER="${1:-${SUDO_USER:-}}"
APP_DIR="/var/www/farevice"
DATA_DIR="/var/lib/farevice"
APP_PORT="3107"
SERVICE_USER="farevice"
SERVICE_NAME="farevice"

if [[ -z "${DEPLOY_USER}" ]]; then
  echo "Deployment user is required." >&2
  echo "Usage: sudo bash scripts/provision-vm.sh <deployment-user>" >&2
  exit 1
fi

if ! id "${DEPLOY_USER}" >/dev/null 2>&1; then
  echo "Deployment user '${DEPLOY_USER}' does not exist." >&2
  exit 1
fi

if ! command -v nginx >/dev/null 2>&1; then
  echo "Nginx is not installed." >&2
  exit 1
fi

if ! command -v rsync >/dev/null 2>&1; then
  apt-get update
  apt-get install -y rsync
fi

if ! command -v node >/dev/null 2>&1 || [[ "$(node -p 'Number(process.versions.node.split(".")[0])')" -lt 20 ]]; then
  echo "Node.js 20 or newer is required." >&2
  exit 1
fi
NODE_BIN="$(readlink -f "$(command -v node)")"
if [[ "${NODE_BIN}" == /home/* ]]; then
  echo "Node.js must be installed system-wide so systemd can run it. Found: ${NODE_BIN}" >&2
  exit 1
fi

id "${SERVICE_USER}" >/dev/null 2>&1 || useradd \
  --system \
  --home-dir "${DATA_DIR}" \
  --shell /usr/sbin/nologin \
  "${SERVICE_USER}"

usermod -aG "${SERVICE_USER}" "${DEPLOY_USER}"

install -d -o "${DEPLOY_USER}" -g "${SERVICE_USER}" -m 2775 "${APP_DIR}"
install -d -o "${SERVICE_USER}" -g "${SERVICE_USER}" -m 0750 "${DATA_DIR}"
install -d -o "${DEPLOY_USER}" -g "${SERVICE_USER}" -m 2770 "${DATA_DIR}/backups"

cat > /etc/systemd/system/${SERVICE_NAME}.service <<EOF
[Unit]
Description=Farevice website and inquiry API
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${SERVICE_USER}
Group=${SERVICE_USER}
WorkingDirectory=${APP_DIR}
EnvironmentFile=${APP_DIR}/.env
Environment=NODE_ENV=production
Environment=PORT=${APP_PORT}
Environment=DATA_DIR=${DATA_DIR}
ExecStart=${NODE_BIN} server/index.js
Restart=on-failure
RestartSec=5
TimeoutStopSec=20
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ProtectHome=true
ReadWritePaths=${DATA_DIR}

[Install]
WantedBy=multi-user.target
EOF

install -m 0644 deploy/nginx/farevice.conf /etc/nginx/sites-available/farevice
ln -sfn /etc/nginx/sites-available/farevice /etc/nginx/sites-enabled/farevice

cat > "/etc/sudoers.d/${SERVICE_NAME}" <<EOF
${DEPLOY_USER} ALL=(root) NOPASSWD: /usr/bin/systemctl restart ${SERVICE_NAME}
${DEPLOY_USER} ALL=(root) NOPASSWD: /usr/bin/systemctl is-active ${SERVICE_NAME}
${DEPLOY_USER} ALL=(root) NOPASSWD: /usr/bin/systemctl --quiet is-active ${SERVICE_NAME}
${DEPLOY_USER} ALL=(root) NOPASSWD: /usr/sbin/nginx -t
${DEPLOY_USER} ALL=(root) NOPASSWD: /usr/bin/systemctl reload nginx
EOF
chmod 0440 "/etc/sudoers.d/${SERVICE_NAME}"
visudo -cf "/etc/sudoers.d/${SERVICE_NAME}"

if [[ ! -f "${APP_DIR}/.env" ]]; then
  cat > "${APP_DIR}/.env" <<EOF
APP_URL=https://farevice.com
SESSION_SECRET=
ADMIN_EMAIL=admin@farevice.com
ADMIN_PASSWORD_HASH=
BREVO_API_KEY=
BREVO_SENDER_NAME=Farevice
BREVO_SENDER_EMAIL=support@farevice.com
SUPPORT_EMAIL=support@farevice.com
INQUIRY_NOTIFICATION_EMAIL=support@farevice.com
BREVO_NEWSLETTER_LIST_ID=
EOF
  chown "${DEPLOY_USER}:${SERVICE_USER}" "${APP_DIR}/.env"
  chmod 0640 "${APP_DIR}/.env"
fi

nginx -t
systemctl daemon-reload
systemctl enable "${SERVICE_NAME}"

echo
echo "Farevice VM directories and services are ready."
echo "App directory: ${APP_DIR}"
echo "Persistent data: ${DATA_DIR}"
echo "Application port: ${APP_PORT}"
echo "Environment file: ${APP_DIR}/.env"
echo
echo "Add the real secrets to ${APP_DIR}/.env before starting the service."
echo "After deployment, run: sudo systemctl restart ${SERVICE_NAME} && sudo systemctl reload nginx"
echo "Then enable HTTPS with:"
echo "  sudo certbot --nginx -d farevice.com -d www.farevice.com"
echo "Certbot will add the Farevice HTTPS proxy and preserve the other Nginx sites."
