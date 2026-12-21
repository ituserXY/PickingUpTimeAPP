#!/usr/bin/env bash
# ============================================================
#  Shiguang v1.2.0 one-click deploy script (Linux + Nginx)
#  - Works with Baota panel Nginx (/www/server/nginx) and system Nginx
#  - Idempotent: safe to re-run for upgrades (keeps server data/)
#  Files: (A) this kit zip unzipped + shiguang-web-part01..part11.zip next to it, OR
#         (B) run from a git checkout: deploy/deploy-from-git.sh builds packages/ then calls this script.
#         When packages/shiguang-website.zip is absent, deploy.sh reassembles the split parts automatically.
#  Usage:
#    sudo bash deploy.sh --domain shiguang.example.com --email you@example.com
#    sudo bash deploy.sh --domain shiguang.example.com --ssl none
#    sudo bash deploy.sh --domain 1.2.3.4 --ssl none      # server public IP / HTTP only
#    sudo bash deploy.sh --domain example.com --cert /path/fullchain.pem --key /path/privkey.pem
# ============================================================
set -euo pipefail

VERSION="${SHIGUANG_VERSION:-1.2.0}"
BUNDLE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

DOMAIN=""
EMAIL=""
SSL_MODE="auto"          # auto | none
CERT_FILE=""
KEY_FILE=""
SITE_DIR="/www/wwwroot/shiguang"
SERVER_DIR="/www/shiguang-server"
PORT="3100"
RUN_USER="www"
RUN_GROUP="www"
SERVICE_NAME="shiguang-api"
PKG=""
NGINX_BIN=""
VHOST_DIR=""
LOG_DIR=""

log()  { printf '[shiguang] %s\n' "$*"; }
warn() { printf '[shiguang][warn] %s\n' "$*" >&2; }
die()  { printf '[shiguang][error] %s\n' "$*" >&2; exit 1; }
step() { printf '\n[shiguang] ==== %s ====\n' "$*"; }

usage() {
  cat <<'USAGE'
Shiguang v1.2.0 one-click deploy (Linux + Nginx)

  sudo bash deploy.sh --domain <fqdn> [options]

Required:
  --domain <fqdn>       Your domain, e.g. shiguang.example.com
                        For IP-only access pass the server public IP as --domain
                        together with --ssl none (e.g. --domain 1.2.3.4 --ssl none).
Options:
  --email <mail>        Email for Let's Encrypt (used only when certbot is available)
  --ssl auto|none       auto (default): reuse existing cert, else try certbot,
                        else stay on HTTP and print instructions.
                        none: force HTTP only.
  --cert <file>         Use an existing fullchain certificate (implies HTTPS)
  --key <file>          Private key matching --cert
  --site-dir <dir>      Website root        (default /www/wwwroot/shiguang)
  --server-dir <dir>    Account service dir (default /www/shiguang-server)
  --port <port>         Account service port (default 3100, localhost only)
  -h, --help            Show this help

Examples:
  sudo bash deploy.sh --domain shiguang.example.com --email me@example.com
  sudo bash deploy.sh --domain shiguang.example.com --ssl none
  sudo bash deploy.sh --domain 1.2.3.4 --ssl none
  sudo bash deploy.sh --domain shiguang.example.com --cert /etc/letsencrypt/live/shiguang.example.com/fullchain.pem --key /etc/letsencrypt/live/shiguang.example.com/privkey.pem
USAGE
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --domain)     DOMAIN="${2:-}"; shift 2 ;;
    --email)      EMAIL="${2:-}"; shift 2 ;;
    --ssl)        SSL_MODE="${2:-}"; shift 2 ;;
    --cert)       CERT_FILE="${2:-}"; shift 2 ;;
    --key)        KEY_FILE="${2:-}"; shift 2 ;;
    --site-dir)   SITE_DIR="${2:-}"; shift 2 ;;
    --server-dir) SERVER_DIR="${2:-}"; shift 2 ;;
    --port)       PORT="${2:-}"; shift 2 ;;
    -h|--help)    usage; exit 0 ;;
    *)            echo "Unknown option: $1" >&2; usage; exit 1 ;;
  esac
done

[[ -n "$DOMAIN" ]] || { usage; die "--domain is required (use the public IP together with --ssl none for IP-only access)"; }
[[ "$DOMAIN" =~ ^[A-Za-z0-9._-]+$ ]] || die "invalid --domain value: $DOMAIN"
[[ "$PORT" =~ ^[0-9]+$ ]] || die "invalid --port value: $PORT"
[[ "$SSL_MODE" == "auto" || "$SSL_MODE" == "none" ]] || die "--ssl must be auto or none"

# ------------------------------------------------------------------ step 0: preconditions
step "0/9 Checking preconditions"
[[ "${EUID:-$(id -u)}" -eq 0 ]] || die "please run as root: sudo bash deploy.sh --domain $DOMAIN"

WEBSITE_SHA256="${SHIGUANG_WEBSITE_SHA256:-521caa80ba96f525884050aa0dc1a66c04efa6e2191bf84e237c57084aab7dd9}"
SERVER_SHA256="${SHIGUANG_SERVER_SHA256:-aa0a317972b0239aac052b9773bbb88ea67e895e4b693d9a342af542e9e25283}"
sha256_of() {
  local out
  if command -v sha256sum >/dev/null 2>&1; then out="$(sha256sum "$1")"
  else out="$(shasum -a 256 "$1")"; fi
  # GNU coreutils prefixes the line with a backslash when the file name needs escaping (e.g. drive-letter paths)
  printf '%s\n' "${out%% *}" | sed 's/^\\//'
}

# Reassemble the split website package (shiguang-web-part01.zip ... part11.zip) when needed.
# Accepted part names: shiguang-web-partNN.zip | shiguang-website.zip.partNN | shiguang-website-partNN.zip
# Parts may be placed next to this folder, inside it, inside packages/, or in the current directory.
if [[ ! -f "$BUNDLE_DIR/packages/shiguang-website.zip" ]]; then
  SEEN=" "; CAND=""
  for d in "$BUNDLE_DIR/packages" "$BUNDLE_DIR" "$BUNDLE_DIR/.." "$PWD" "$PWD/.."; do
    for p in "$d"/shiguang-web-part*.zip "$d"/shiguang-web*part*.zip "$d"/shiguang-website.zip.part* "$d"/shiguang-website-part*; do
      [[ -f "$p" ]] || continue
      rp="$(readlink -f "$p" 2>/dev/null || echo "$p")"
      case "$SEEN" in *" $rp "*) continue ;; esac
      SEEN="${SEEN}${rp} "
      CAND="${CAND}$(basename "$p")"$'\t'"${p}"$'\n'
    done
  done
  if [[ -n "$CAND" ]]; then
    mkdir -p "$BUNDLE_DIR/packages"
    log "reassembling packages/shiguang-website.zip from split parts:"
    while IFS=$'\t' read -r bn p; do
      [[ -n "$p" ]] || continue
      log "  + $bn ($(du -h "$p" | awk '{print $1}'))"
      cat "$p" >> "$BUNDLE_DIR/packages/shiguang-website.zip"
    done < <(printf '%s' "$CAND" | sort -t$'\t' -k1,1)
  fi
fi

for f in "$BUNDLE_DIR/packages/shiguang-website.zip" "$BUNDLE_DIR/packages/shiguang-server.zip"; do
  [[ -f "$f" ]] || die "missing bundle file: $f -- upload ALL files of this release (the kit zip + shiguang-web-part01..part11.zip) into one directory, unzip the kit, then re-run."
done
got="$(sha256_of "$BUNDLE_DIR/packages/shiguang-website.zip")"
[[ "$got" == "$WEBSITE_SHA256" ]] || die "packages/shiguang-website.zip checksum mismatch (expected $WEBSITE_SHA256, got $got). A split part is missing or corrupted; re-upload shiguang-web-part01..part11.zip and delete packages/shiguang-website.zip, then re-run."
got="$(sha256_of "$BUNDLE_DIR/packages/shiguang-server.zip")"
[[ "$got" == "$SERVER_SHA256" ]] || die "packages/shiguang-server.zip checksum mismatch (expected $SERVER_SHA256, got $got)"

if command -v apt-get >/dev/null 2>&1; then PKG="apt"
elif command -v dnf >/dev/null 2>&1; then PKG="dnf"
elif command -v yum >/dev/null 2>&1; then PKG="yum"
else PKG="none"; fi
log "package manager: $PKG"

install_pkg() {
  case "$PKG" in
    apt) DEBIAN_FRONTEND=noninteractive apt-get update -qq >/dev/null 2>&1 || true
         DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "$@" >/dev/null ;;
    dnf) dnf install -y -q "$@" >/dev/null ;;
    yum) yum install -y -q "$@" >/dev/null ;;
    *)   die "no supported package manager (apt/dnf/yum) to install: $*" ;;
  esac
}

ensure_cmd() {
  local c="$1"; shift
  if ! command -v "$c" >/dev/null 2>&1; then
    log "installing missing command: $c"
    install_pkg "$@"
  fi
  command -v "$c" >/dev/null 2>&1 || die "failed to install required command: $c"
}
ensure_cmd unzip unzip
ensure_cmd curl curl

# ------------------------------------------------------------------ step 1: nginx
step "1/9 Detecting Nginx"
if [[ -x /www/server/nginx/sbin/nginx && -d /www/server/panel/vhost/nginx ]]; then
  NGINX_BIN="/www/server/nginx/sbin/nginx"
  VHOST_DIR="/www/server/panel/vhost/nginx"
  LOG_DIR="/www/wwwlogs"
  log "detected Baota panel Nginx: $NGINX_BIN"
elif command -v nginx >/dev/null 2>&1; then
  NGINX_BIN="$(command -v nginx)"
  if [[ -d /etc/nginx/conf.d ]]; then VHOST_DIR="/etc/nginx/conf.d"
  elif [[ -d /etc/nginx/sites-enabled ]]; then VHOST_DIR="/etc/nginx/sites-enabled"
  else VHOST_DIR="/etc/nginx/conf.d"; mkdir -p "$VHOST_DIR"; fi
  LOG_DIR="/var/log/nginx"
  log "detected system Nginx: $NGINX_BIN (vhost dir: $VHOST_DIR)"
else
  log "Nginx not found, installing via $PKG ..."
  install_pkg nginx
  if [[ -x /www/server/nginx/sbin/nginx && -d /www/server/panel/vhost/nginx ]]; then
    NGINX_BIN="/www/server/nginx/sbin/nginx"; VHOST_DIR="/www/server/panel/vhost/nginx"; LOG_DIR="/www/wwwlogs"
  else
    NGINX_BIN="$(command -v nginx)"
    if [[ -d /etc/nginx/conf.d ]]; then VHOST_DIR="/etc/nginx/conf.d"; else VHOST_DIR="/etc/nginx/sites-enabled"; fi
    LOG_DIR="/var/log/nginx"
  fi
  log "installed Nginx: $NGINX_BIN (vhost dir: $VHOST_DIR)"
fi
mkdir -p "$LOG_DIR" || true

# ------------------------------------------------------------------ step 2: node
step "2/9 Detecting Node.js (>= 20)"
find_node() {
  local f major
  for f in "$(command -v node 2>/dev/null || true)" /usr/bin/node /usr/local/bin/node /www/server/nodejs/v*/bin/node /www/server/nvm/versions/node/v*/bin/node; do
    [[ -n "$f" && -x "$f" ]] || continue
    major="$("$f" -v 2>/dev/null | sed 's/^v//; s/\..*//')"
    [[ "$major" =~ ^[0-9]+$ ]] || continue
    if (( major >= 20 )); then echo "$f"; return 0; fi
  done
  return 1
}
NODE_BIN="$(find_node || true)"
if [[ -z "$NODE_BIN" ]]; then
  log "Node.js >= 20 not found, installing NodeSource 20.x ..."
  if [[ "$PKG" == "apt" ]]; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash - >/dev/null 2>&1 || true
    install_pkg nodejs || true
  elif [[ "$PKG" == "dnf" || "$PKG" == "yum" ]]; then
    curl -fsSL https://rpm.nodesource.com/setup_20.x | bash - >/dev/null 2>&1 || true
    install_pkg nodejs || true
  fi
  NODE_BIN="$(find_node || true)"
fi
[[ -n "$NODE_BIN" ]] || die "Node.js >= 20 is required. Install it (e.g. Baota Node.js manager or NodeSource) then re-run this script."
log "using node: $NODE_BIN ($("$NODE_BIN" -v))"

# ------------------------------------------------------------------ step 3: user
step "3/9 Preparing run user ($RUN_USER)"
if ! id "$RUN_USER" >/dev/null 2>&1; then
  if command -v useradd >/dev/null 2>&1; then
    useradd -r -U -s /sbin/nologin "$RUN_USER" >/dev/null 2>&1 || useradd -r -s /sbin/nologin "$RUN_USER" >/dev/null 2>&1 || true
    log "created system user: $RUN_USER"
  fi
fi
if id "$RUN_USER" >/dev/null 2>&1; then
  RUN_GROUP="$(id -gn "$RUN_USER")"
else
  warn "user $RUN_USER not available, fallback to root"
  RUN_USER="root"; RUN_GROUP="root"
fi
log "run user: ${RUN_USER}:${RUN_GROUP}"

# ------------------------------------------------------------------ step 4: website
step "4/9 Extracting website package -> $SITE_DIR"
mkdir -p "$SITE_DIR"
TMPX="$(mktemp -d)"
trap 'rm -rf "$TMPX"' EXIT
unzip -q "$BUNDLE_DIR/packages/shiguang-website.zip" -d "$TMPX/site"
if [[ -f "$TMPX/site/index.html" ]]; then
  SRC="$TMPX/site"
elif [[ -f "$TMPX/site/website/index.html" ]]; then
  SRC="$TMPX/site/website"
else
  die "unexpected website package layout: index.html not found after unzip"
fi
cp -a "$SRC"/. "$SITE_DIR"/
chmod -R a+rX "$SITE_DIR"
for f in index.html styles.css main.js app/index.html download/SHA256SUMS.txt updates/desktop/latest.yml updates/android/version.json; do
  [[ -e "$SITE_DIR/$f" ]] || die "website package incomplete, missing: $f"
done
log "website files ready: $(du -sh "$SITE_DIR" | awk '{print $1}')"

# ------------------------------------------------------------------ step 5: server
step "5/9 Extracting account service -> $SERVER_DIR"
mkdir -p "$SERVER_DIR"
unzip -q -o "$BUNDLE_DIR/packages/shiguang-server.zip" -d "$SERVER_DIR"
if [[ ! -f "$SERVER_DIR/index.mjs" && -f "$SERVER_DIR/shiguang-server/index.mjs" ]]; then
  cp -a "$SERVER_DIR/shiguang-server"/. "$SERVER_DIR"/
  rm -rf "$SERVER_DIR/shiguang-server"
fi
for f in index.mjs app.mjs store.mjs package.json; do
  [[ -f "$SERVER_DIR/$f" ]] || die "server package incomplete, missing: $f"
done
mkdir -p "$SERVER_DIR/data/data"
chown -R "${RUN_USER}:${RUN_GROUP}" "$SERVER_DIR"
chmod 700 "$SERVER_DIR/data"
log "server code ready (data dir preserved: $(ls "$SERVER_DIR/data/data" 2>/dev/null | wc -l) user files)"

# ------------------------------------------------------------------ step 6: systemd service
step "6/9 Configuring service ($SERVICE_NAME)"
if command -v systemctl >/dev/null 2>&1; then
  cat > "/etc/systemd/system/${SERVICE_NAME}.service" <<EOF
[Unit]
Description=Shiguang account & sync API
After=network.target

[Service]
Type=simple
User=${RUN_USER}
Group=${RUN_GROUP}
WorkingDirectory=${SERVER_DIR}
Environment=NODE_ENV=production
Environment=HOST=127.0.0.1
Environment=PORT=${PORT}
Environment=DATA_DIR=${SERVER_DIR}/data
Environment=TOKEN_TTL_DAYS=30
Environment=MAX_AUTH_PER_10MIN=60
ExecStart=${NODE_BIN} ${SERVER_DIR}/index.mjs
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
  systemctl daemon-reload
  systemctl enable "$SERVICE_NAME" >/dev/null 2>&1 || true
  systemctl restart "$SERVICE_NAME"
  sleep 1
  systemctl is-active --quiet "$SERVICE_NAME" || { journalctl -u "$SERVICE_NAME" -n 30 --no-pager >&2 || true; die "$SERVICE_NAME failed to start"; }
  log "service $SERVICE_NAME is running (systemd)"
else
  warn "systemctl not found, starting with nohup (no auto-restart)"
  pkill -f "${SERVER_DIR}/index.mjs" >/dev/null 2>&1 || true
  ( cd "$SERVER_DIR" && HOST=127.0.0.1 PORT="$PORT" DATA_DIR="${SERVER_DIR}/data" NODE_ENV=production nohup "$NODE_BIN" "${SERVER_DIR}/index.mjs" >"${SERVER_DIR}/server.log" 2>&1 & )
  sleep 1
fi

health_ok=0
for i in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then health_ok=1; break; fi
  sleep 0.5
done
[[ "$health_ok" == "1" ]] || { warn "health check failed; last logs:"; (journalctl -u "$SERVICE_NAME" -n 30 --no-pager 2>/dev/null || tail -n 30 "${SERVER_DIR}/server.log" 2>/dev/null || true) >&2; die "account service is not healthy on 127.0.0.1:${PORT}"; }
log "local health: $(curl -fsS "http://127.0.0.1:${PORT}/api/health")"

# ------------------------------------------------------------------ step 7: TLS certificate
step "7/9 Resolving TLS certificate"
CERT=""
KEY=""
resolve_cert() {
  if [[ -n "$CERT_FILE" && -n "$KEY_FILE" ]]; then
    [[ -f "$CERT_FILE" && -f "$KEY_FILE" ]] || die "--cert/--key file not found"
    CERT="$CERT_FILE"; KEY="$KEY_FILE"; return 0
  fi
  local d
  for d in "/www/server/panel/vhost/cert/${DOMAIN}" "/etc/letsencrypt/live/${DOMAIN}"; do
    if [[ -f "$d/fullchain.pem" && -f "$d/privkey.pem" ]]; then
      CERT="$d/fullchain.pem"; KEY="$d/privkey.pem"; return 0
    fi
  done
  return 1
}

if [[ -n "$CERT_FILE" && -n "$KEY_FILE" ]]; then
  resolve_cert || true
  log "using provided certificate: $CERT"
elif [[ "$SSL_MODE" == "none" || "$DOMAIN" == "_" ]]; then
  log "SSL disabled (mode=$SSL_MODE, domain=$DOMAIN): HTTP only"
elif resolve_cert; then
  log "using existing certificate: $CERT"
else
  certbot_ready=0
  if command -v certbot >/dev/null 2>&1; then certbot_ready=1
  elif [[ "$PKG" != "none" ]]; then install_pkg certbot >/dev/null 2>&1 && certbot_ready=1 || true
  fi
  if [[ "$certbot_ready" == "1" && -n "$EMAIL" ]]; then
    log "requesting Let's Encrypt certificate via certbot (webroot) ..."
    certbot certonly --webroot -w "$SITE_DIR" -d "$DOMAIN" \
      --non-interactive --agree-tos -m "$EMAIL" --keep-until-expiring >/dev/null 2>&1 \
      || warn "certbot failed (DNS not ready / port 80 blocked / ICP issue?)"
    resolve_cert || true
  elif [[ "$certbot_ready" == "1" ]]; then
    warn "certbot is available but --email was not provided; staying on HTTP"
  else
    warn "certbot not installed and no existing certificate found; staying on HTTP"
  fi
fi

if [[ -n "$CERT" && -n "$KEY" ]]; then
  SCHEME="https"; BASE_URL="https://127.0.0.1"; CURL_TLS="-k"
  log "HTTPS enabled with certificate: $CERT"
else
  SCHEME="http"; BASE_URL="http://127.0.0.1"; CURL_TLS=""
  log "running in HTTP mode. To enable HTTPS later: apply a certificate in Baota panel (SSL -> Let's Encrypt) or with certbot, then re-run this script."
fi

# ------------------------------------------------------------------ step 8: nginx config
step "8/9 Writing Nginx config -> ${VHOST_DIR}/shiguang-${DOMAIN}.conf"
BODY="$(mktemp)"
cat > "$BODY" <<'BODYEOF'
    root __SITE_DIR__;
    index index.html;

    # ---------- security headers ----------
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # ---------- account & sync API (Node on 127.0.0.1:__PORT__) ----------
    location ^~ /api/ {
        proxy_pass http://127.0.0.1:__PORT__;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection "";
        proxy_connect_timeout 10s;
        proxy_read_timeout 60s;
        proxy_send_timeout 60s;
        client_max_body_size 8m;
        add_header Cache-Control "no-store" always;
    }

    # ---------- apk MIME ----------
    location ~* \.apk$ {
        types { }
        default_type application/vnd.android.package-archive;
        add_header Content-Disposition "attachment";
        add_header Cache-Control "public, max-age=86400";
        add_header X-Content-Type-Options "nosniff" always;
    }

    # ---------- downloads ----------
    location ^~ /download/ {
        add_header Accept-Ranges bytes;
        add_header Cache-Control "public, max-age=86400";
        try_files $uri =404;
    }

    # ---------- in-app update feed (never cache) ----------
    location ^~ /updates/ {
        add_header Cache-Control "no-store" always;
        add_header X-Content-Type-Options "nosniff" always;
        try_files $uri =404;
    }

    # ---------- web app /app/ (PWA) ----------
    location ^~ /app/assets/ {
        expires 30d;
        add_header Cache-Control "public, max-age=2592000, immutable";
        try_files $uri =404;
    }
    location = /app/sw.js {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        add_header Service-Worker-Allowed "/app/";
        try_files $uri =404;
    }
    location = /app/manifest.webmanifest {
        default_type application/manifest+json;
        add_header Cache-Control "no-cache";
        try_files $uri =404;
    }
    location ^~ /app/ {
        add_header Cache-Control "no-cache";
        try_files $uri $uri/ /app/index.html;
    }

    # ---------- website static assets ----------
    location ~* ^/(styles\.css|main\.js)$ {
        add_header Cache-Control "public, max-age=300, must-revalidate";
        try_files $uri =404;
    }
    location ~* \.(png|jpe?g|webp|gif|svg|ico|woff2?)$ {
        expires 30d;
        add_header Cache-Control "public, max-age=2592000";
        access_log off;
        try_files $uri =404;
    }

    # ---------- hidden files ----------
    location ~ /\.(?!well-known) {
        deny all;
    }

    # ---------- home ----------
    location / {
        add_header Cache-Control "no-cache";
        try_files $uri $uri/ /index.html;
    }

    # ---------- gzip ----------
    gzip on;
    gzip_vary on;
    gzip_comp_level 5;
    gzip_min_length 1024;
    gzip_types text/plain text/css text/xml application/json application/javascript application/xml+rss application/manifest+json image/svg+xml font/woff2;

    # ---------- logs ----------
    access_log __LOG_DIR__/__DOMAIN__.log;
    error_log  __LOG_DIR__/__DOMAIN__.error.log;
BODYEOF
sed -i "s|__SITE_DIR__|${SITE_DIR}|g; s|__PORT__|${PORT}|g; s|__DOMAIN__|${DOMAIN}|g; s|__LOG_DIR__|${LOG_DIR}|g" "$BODY"

CONF_FILE="${VHOST_DIR}/shiguang-${DOMAIN}.conf"
if [[ "$SCHEME" == "https" ]]; then
  {
    echo "# Managed by Shiguang deploy.sh v${VERSION} (HTTPS)"
    echo "server {"
    echo "    listen 80;"
    echo "    server_name ${DOMAIN};"
    echo "    return 301 https://\$host\$request_uri;"
    echo "}"
    echo ""
    echo "server {"
    echo "    listen 443 ssl http2;"
    echo "    server_name ${DOMAIN};"
    echo "    ssl_certificate     ${CERT};"
    echo "    ssl_certificate_key ${KEY};"
    echo "    ssl_protocols TLSv1.2 TLSv1.3;"
    echo "    ssl_session_cache shared:ShiguangSSL:10m;"
    echo "    ssl_session_timeout 10m;"
    cat "$BODY"
    echo "}"
  } > "$CONF_FILE"
else
  {
    echo "# Managed by Shiguang deploy.sh v${VERSION} (HTTP only)"
    echo "server {"
    echo "    listen 80;"
    echo "    server_name ${DOMAIN};"
    cat "$BODY"
    echo "}"
  } > "$CONF_FILE"
fi
rm -f "$BODY"
chmod 644 "$CONF_FILE"

"$NGINX_BIN" -t || { warn "nginx config test failed, file kept at $CONF_FILE for inspection"; die "nginx -t failed"; }
if ! "$NGINX_BIN" -s reload >/dev/null 2>&1; then
  # nginx may not be running yet
  if command -v systemctl >/dev/null 2>&1; then systemctl start nginx || true; else "$NGINX_BIN" || true; fi
  sleep 1
  "$NGINX_BIN" -s reload >/dev/null 2>&1 || warn "nginx reload returned non-zero, check 'nginx -t' and process state"
fi
log "nginx reloaded"

# ------------------------------------------------------------------ step 9: verification
step "9/9 Verifying deployment"
FAIL=0
check() {
  local name="$1"; shift
  local out
  if out="$("$@" 2>&1)"; then
    log "PASS  ${name}"
  else
    warn "FAIL  ${name} -> ${out}"
    FAIL=1
  fi
}

HOSTHDR="Host: ${DOMAIN}"
check "account service local health" bash -c "curl -fsS 'http://127.0.0.1:${PORT}/api/health' | grep -q '\"ok\":true'"
check "api via nginx" bash -c "curl -fsS ${CURL_TLS} -H '${HOSTHDR}' '${BASE_URL}/api/health' | grep -q '\"version\":\"${VERSION}\"'"
check "website index" bash -c "curl -fsS ${CURL_TLS} -H '${HOSTHDR}' '${BASE_URL}/' | grep -q '<title>'"
check "web app /app/" bash -c "curl -fsS ${CURL_TLS} -H '${HOSTHDR}' '${BASE_URL}/app/' | grep -qi 'id=\"root\"'"
check "apk content-type" bash -c "curl -fsSI ${CURL_TLS} -H '${HOSTHDR}' '${BASE_URL}/download/shiguang-android-${VERSION}.apk' | grep -qi 'application/vnd.android.package-archive'"
check "sw.js no-cache" bash -c "curl -fsSI ${CURL_TLS} -H '${HOSTHDR}' '${BASE_URL}/app/sw.js' | grep -qi 'cache-control: *no-cache\\|cache-control: *no-store'"
check "update feed no-store" bash -c "curl -fsSI ${CURL_TLS} -H '${HOSTHDR}' '${BASE_URL}/updates/desktop/latest.yml' | grep -qi 'cache-control: *no-store'"
check "desktop latest.yml version" bash -c "curl -fsS ${CURL_TLS} -H '${HOSTHDR}' '${BASE_URL}/updates/desktop/latest.yml' | head -n 1 | grep -q 'version: ${VERSION}'"
check "android version.json" bash -c "curl -fsS ${CURL_TLS} -H '${HOSTHDR}' '${BASE_URL}/updates/android/version.json' | grep -q '\"versionName\": \"${VERSION}\"'"
check "download checksums" bash -c "cd '${SITE_DIR}/download' && sha256sum -c SHA256SUMS.txt >/dev/null"

echo ""
echo "------------------------------------------------------------"
echo " Shiguang v${VERSION} deployment finished"
echo "   scheme      : ${SCHEME}"
echo "   domain      : ${DOMAIN}"
echo "   website     : ${SITE_DIR}"
echo "   api service : ${SERVER_DIR}  (127.0.0.1:${PORT}, unit: ${SERVICE_NAME})"
echo "   nginx conf  : ${CONF_FILE}"
echo "   data dir    : ${SERVER_DIR}/data  (keep it when upgrading!)"
if [[ "$SCHEME" == "https" ]]; then
  echo "   website URL : https://${DOMAIN}/"
  echo "   web app     : https://${DOMAIN}/app/"
else
  echo "   website URL : http://${DOMAIN}/"
  echo "   web app     : http://${DOMAIN}/app/   (HTTPS required for PWA install & client login)"
fi
echo "   health      : ${BASE_URL}/api/health"
echo "------------------------------------------------------------"
if [[ "$FAIL" == "1" ]]; then
  warn "some verification checks failed, see FAIL lines above"
  exit 1
fi
log "ALL CHECKS PASSED"
