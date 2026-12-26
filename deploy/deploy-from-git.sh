#!/usr/bin/env bash
# ============================================================
#  Shiguang · one-click deploy straight from GitHub (Linux + Nginx + Node >= 20.19)
#
#  What it does (idempotent, safe to re-run for upgrades):
#    0) preconditions: root, git / curl / unzip / zip, Node >= 20.19 + npm (installs NodeSource 22.x when missing)
#    1) git clone / fetch https://github.com/ituserXY/PickingUpTimeAPP.git (main)  -> /opt/shiguang-src
#    2) npm ci (electron binary download skipped) + npm run build          -> dist/ (web app / PWA)
#    3) download the 3 installers from GitHub Releases (v<version>)        -> release/
#       + copy the small update-feed files committed under deploy/feed/
#    4) node scripts/pack-site.mjs   -> website/{app,download,updates} + deploy/shiguang-{website,server}.zip
#    5) hand the freshly built packages to deploy/deploy.sh
#       (Nginx / systemd / TLS / 10 automatic checks)
#
#  Usage:
#    sudo bash deploy/deploy-from-git.sh --domain shiguang.example.com --email you@example.com
#    sudo bash deploy/deploy-from-git.sh --domain 1.2.3.4 --ssl none
#
#  Own options:
#    --repo <url>          git repo (default https://github.com/ituserXY/PickingUpTimeAPP.git)
#    --ref <branch|tag>    git ref (default main)
#    --version <x.y.z>     release version (default: package.json of the checkout)
#    --src-dir <dir>       checkout dir (default /opt/shiguang-src)
#    --assets-base <url>   where installers come from; URL prefix or local directory
#                          (default https://github.com/ituserXY/PickingUpTimeAPP/releases/download/v<version>)
#    --npm-registry <url>  npm registry (e.g. https://registry.npmmirror.com in mainland China)
#    --skip-install        reuse existing node_modules (skip npm ci)
#    --skip-build          reuse existing dist/ (skip npm ci + npm run build)
#    --build-only          stop after step 4 (build packages only, do not touch Nginx/systemd)
#    --keep-tmp            keep the temporary bundle directory
#    -h, --help            show this help
#  Every other option is passed through to deploy/deploy.sh:
#    --domain --email --ssl --cert --key --site-dir --server-dir --port
# ============================================================
set -euo pipefail

REPO_URL="https://github.com/ituserXY/PickingUpTimeAPP.git"
REF="main"
VERSION_OPT=""
SRC_DIR="/opt/shiguang-src"
ASSETS_BASE=""
NPM_REGISTRY="${NPM_REGISTRY:-}"
SKIP_INSTALL=0
SKIP_BUILD=0
BUILD_ONLY=0
KEEP_TMP=0
PASS_ARGS=()

log()  { printf '[shiguang-git] %s\n' "$*"; }
warn() { printf '[shiguang-git][warn] %s\n' "$*" >&2; }
die()  { printf '[shiguang-git][error] %s\n' "$*" >&2; exit 1; }
step() { printf '\n[shiguang-git] ==== %s ====\n' "$*"; }

usage() {
  cat <<'USAGE'
Shiguang · deploy straight from GitHub

  sudo bash deploy/deploy-from-git.sh --domain <fqdn> [options] [deploy.sh options]

Own options:
  --repo <url>          git repo (default https://github.com/ituserXY/PickingUpTimeAPP.git)
  --ref <branch|tag>    git ref (default main)
  --version <x.y.z>     release version (default: package.json of the checkout)
  --src-dir <dir>       checkout dir (default /opt/shiguang-src)
  --assets-base <url>   installer source: URL prefix or local dir
                        (default https://github.com/ituserXY/PickingUpTimeAPP/releases/download/v<version>)
  --npm-registry <url>  npm registry (use https://registry.npmmirror.com in mainland China)
  --skip-install        skip npm ci (reuse node_modules)
  --skip-build          skip npm ci + npm run build (reuse dist/)
  --build-only          build packages only, do not touch Nginx / systemd / certificates
  --keep-tmp            keep the temporary bundle directory
  -h, --help            show this help

Passed through to deploy/deploy.sh:
  --domain <fqdn>       required (or the public IP together with --ssl none)
  --email <mail>        email for Let's Encrypt
  --ssl auto|none       auto (default) or none
  --cert <file> --key <file>
  --site-dir <dir>      default /www/wwwroot/shiguang
  --server-dir <dir>    default /www/shiguang-server
  --port <port>         default 3100 (localhost only)

Examples:
  sudo bash deploy/deploy-from-git.sh --domain shiguang.example.com --email me@example.com
  sudo bash deploy/deploy-from-git.sh --domain 1.2.3.4 --ssl none
  sudo bash deploy/deploy-from-git.sh --build-only --npm-registry https://registry.npmmirror.com
  sudo bash deploy/deploy-from-git.sh --domain shiguang.example.com --assets-base /root/shiguang-assets
USAGE
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --repo)          REPO_URL="${2:-}"; shift 2 ;;
    --ref)           REF="${2:-}"; shift 2 ;;
    --version)       VERSION_OPT="${2:-}"; shift 2 ;;
    --src-dir)       SRC_DIR="${2:-}"; shift 2 ;;
    --assets-base)   ASSETS_BASE="${2:-}"; shift 2 ;;
    --npm-registry)  NPM_REGISTRY="${2:-}"; shift 2 ;;
    --skip-install)  SKIP_INSTALL=1; shift ;;
    --skip-build)    SKIP_BUILD=1; shift ;;
    --build-only)    BUILD_ONLY=1; shift ;;
    --keep-tmp)      KEEP_TMP=1; shift ;;
    -h|--help)       usage; exit 0 ;;
    -*)              PASS_ARGS+=("$1")
                     if [[ $# -gt 1 && "$2" != -* ]]; then PASS_ARGS+=("$2"); shift 2; else shift; fi ;;
    *)               die "unexpected argument: $1 (see --help)" ;;
  esac
done

if [[ "$BUILD_ONLY" == "0" ]]; then
  has_domain=0
  for a in ${PASS_ARGS[@]+"${PASS_ARGS[@]}"}; do [[ "$a" == "--domain" ]] && has_domain=1; done
  [[ "$has_domain" == "1" ]] || { usage; die "--domain is required (use the public IP together with --ssl none for IP-only access)"; }
fi

# ------------------------------------------------------------------ step 0: preconditions
step "0/5 Checking preconditions"
[[ "${EUID:-$(id -u)}" -eq 0 ]] || die "please run as root: sudo bash deploy-from-git.sh --domain <fqdn>"

PKG="none"
if command -v apt-get >/dev/null 2>&1; then PKG="apt"
elif command -v dnf >/dev/null 2>&1; then PKG="dnf"
elif command -v yum >/dev/null 2>&1; then PKG="yum"
elif command -v apk >/dev/null 2>&1; then PKG="apk"
fi
log "package manager: $PKG"

install_pkg() {
  local name="$1"
  case "$PKG" in
    apt) DEBIAN_FRONTEND=noninteractive apt-get update -y >/dev/null 2>&1 || true
         DEBIAN_FRONTEND=noninteractive apt-get install -y "$name" >/dev/null 2>&1 ;;
    dnf) dnf install -y "$name" >/dev/null 2>&1 ;;
    yum) yum install -y "$name" >/dev/null 2>&1 ;;
    apk) apk add --no-cache "$name" >/dev/null 2>&1 ;;
    *)   return 1 ;;
  esac
}
ensure_cmd() {
  local cmd="$1" pkg="${2:-$1}"
  if ! command -v "$cmd" >/dev/null 2>&1; then
    [[ "$PKG" != "none" ]] || die "$cmd is required but no supported package manager was found"
    log "installing $pkg ..."
    install_pkg "$pkg" || die "failed to install $pkg (install it manually and re-run)"
    command -v "$cmd" >/dev/null 2>&1 || die "$cmd is still missing after installing $pkg"
  fi
}

ensure_cmd git
ensure_cmd curl
ensure_cmd unzip
ensure_cmd zip

node_ok() {
  "$1" -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit((a>22||(a===22&&b>=12)||(a===20&&b>=19))?0:1)' >/dev/null 2>&1
}
find_node() {
  local f
  for f in "$(command -v node 2>/dev/null || true)" /usr/bin/node /usr/local/bin/node \
           /www/server/nodejs/v*/bin/node /www/server/nvm/versions/node/v*/bin/node /opt/node*/bin/node; do
    [[ -n "$f" && -x "$f" ]] || continue
    if node_ok "$f"; then echo "$f"; return 0; fi
  done
  return 1
}
NODE_BIN="$(find_node || true)"
if [[ -z "$NODE_BIN" ]]; then
  log "Node.js >= 20.19 (or >= 22.12) not found, installing NodeSource 22.x ..."
  if [[ "$PKG" == "apt" ]]; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null 2>&1 || true
    install_pkg nodejs || true
  elif [[ "$PKG" == "dnf" || "$PKG" == "yum" ]]; then
    curl -fsSL https://rpm.nodesource.com/setup_22.x | bash - >/dev/null 2>&1 || true
    install_pkg nodejs || true
  fi
  NODE_BIN="$(find_node || true)"
fi
[[ -n "$NODE_BIN" ]] || die "Node.js >= 20.19 is required to build the web app. Install Node 22 LTS (Baota: Software Store -> Node.js Version Manager, or https://nodejs.org) and re-run."
log "using node: $NODE_BIN ($("$NODE_BIN" -v))"

NPM_BIN="$(command -v npm 2>/dev/null || true)"
[[ -n "$NPM_BIN" && -x "$NPM_BIN" ]] || NPM_BIN="$(dirname "$NODE_BIN")/npm"
[[ -x "$NPM_BIN" ]] || die "npm not found next to $NODE_BIN (install the full Node.js distribution, not just the binary)"
log "using npm: $NPM_BIN ($("$NPM_BIN" -v))"

sha256_of() {
  local out
  if command -v sha256sum >/dev/null 2>&1; then out="$(sha256sum "$1")"
  else out="$(shasum -a 256 "$1")"; fi
  # GNU coreutils prefixes the line with a backslash when the file name needs escaping (e.g. drive-letter paths)
  printf '%s\n' "${out%% *}" | sed 's/^\\//'
}

# ------------------------------------------------------------------ step 1: source
step "1/5 Fetching source ($REPO_URL @ $REF)"
if [[ -d "$SRC_DIR/.git" ]]; then
  git -C "$SRC_DIR" remote set-url origin "$REPO_URL" 2>/dev/null || true
  if git -C "$SRC_DIR" fetch -q origin "$REF" 2>/dev/null; then
    git -C "$SRC_DIR" reset -q --hard FETCH_HEAD
    log "checkout updated: $(git -C "$SRC_DIR" rev-parse --short HEAD) $(git -C "$SRC_DIR" log -1 --format=%s | cut -c1-60)"
  else
    warn "git fetch failed; reusing the existing checkout in $SRC_DIR"
  fi
else
  mkdir -p "$(dirname "$SRC_DIR")"
  git clone -q --depth 1 --branch "$REF" "$REPO_URL" "$SRC_DIR" || die "git clone failed: $REPO_URL ($REF)"
  log "cloned into $SRC_DIR: $(git -C "$SRC_DIR" rev-parse --short HEAD)"
fi
[[ -f "$SRC_DIR/package.json" && -f "$SRC_DIR/scripts/pack-site.mjs" ]] || die "not a Shiguang checkout: $SRC_DIR"

VERSION="${VERSION_OPT:-$("$NODE_BIN" -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).version)' "$SRC_DIR/package.json")}"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+([-.+][0-9A-Za-z.-]+)?$ ]] || die "invalid version: $VERSION"
log "version: $VERSION"

# ------------------------------------------------------------------ step 2: build web app
step "2/5 Building web app (dist/)"
cd "$SRC_DIR"
export PATH="$(dirname "$NODE_BIN"):$PATH"
if [[ "$SKIP_BUILD" == "1" ]]; then
  [[ -f "$SRC_DIR/dist/index.html" ]] || die "--skip-build given but $SRC_DIR/dist/index.html does not exist"
  log "skip build, reusing existing dist/"
else
  if [[ "$SKIP_INSTALL" == "0" ]]; then
    log "installing npm dependencies (electron binary download skipped) ..."
    NPM_ARGS=(ci --no-audit --no-fund)
    [[ -n "$NPM_REGISTRY" ]] && NPM_ARGS+=(--registry "$NPM_REGISTRY")
    ELECTRON_SKIP_BINARY_DOWNLOAD=1 "$NPM_BIN" "${NPM_ARGS[@]}" || die "npm ci failed (network issue? try --npm-registry https://registry.npmmirror.com)"
  else
    log "skip npm ci, reusing existing node_modules/"
  fi
  log "building (tsc --noEmit && vite build) ..."
  "$NPM_BIN" run build || die "npm run build failed"
fi
[[ -f "$SRC_DIR/dist/index.html" ]] || die "build did not produce dist/index.html"

# ------------------------------------------------------------------ step 3: installers + update feed
step "3/5 Fetching installers for v$VERSION"
RELEASE_DIR="$SRC_DIR/release"
mkdir -p "$RELEASE_DIR"
[[ -n "$ASSETS_BASE" ]] || ASSETS_BASE="https://github.com/ituserXY/PickingUpTimeAPP/releases/download/v${VERSION}"
log "assets base: $ASSETS_BASE"

ASSETS=(
  "Shiguang-Setup-${VERSION}-x64.exe"
  "Shiguang-Portable-${VERSION}-x64.exe"
  "shiguang-android-${VERSION}.apk"
)
for f in "${ASSETS[@]}"; do
  if [[ -s "$RELEASE_DIR/$f" ]]; then
    log "  have $f ($(du -h "$RELEASE_DIR/$f" | awk '{print $1}'))"
    continue
  fi
  if [[ -d "$ASSETS_BASE" ]]; then
    [[ -f "$ASSETS_BASE/$f" ]] || die "missing $f in $ASSETS_BASE"
    cp -f "$ASSETS_BASE/$f" "$RELEASE_DIR/$f"
    log "  copied $f ($(du -h "$RELEASE_DIR/$f" | awk '{print $1}'))"
  else
    url="${ASSETS_BASE%/}/$f"
    log "  downloading $f ..."
    if ! curl -fL --retry 3 --retry-delay 5 --connect-timeout 20 -o "$RELEASE_DIR/$f.part" "$url"; then
      rm -f "$RELEASE_DIR/$f.part"
      die "failed to download $url -- if github.com is slow/blocked on this server, download the 3 files from https://github.com/ituserXY/PickingUpTimeAPP/releases/tag/v${VERSION} and put them into $RELEASE_DIR/ (or pass --assets-base <mirror-url-or-local-dir>), then re-run."
    fi
    mv -f "$RELEASE_DIR/$f.part" "$RELEASE_DIR/$f"
    log "  saved $f ($(du -h "$RELEASE_DIR/$f" | awk '{print $1}'))"
  fi
done

# small update-feed files tracked in the repo (latest.yml / *.blockmap / RELEASE_NOTES.txt)
if [[ -d "$SRC_DIR/deploy/feed/desktop" ]]; then
  for f in "$SRC_DIR"/deploy/feed/desktop/*; do
    if [[ -f "$f" ]]; then cp -f "$f" "$RELEASE_DIR/"; fi
  done
fi
if [[ -f "$SRC_DIR/deploy/feed/RELEASE_NOTES.txt" ]]; then
  cp -f "$SRC_DIR/deploy/feed/RELEASE_NOTES.txt" "$RELEASE_DIR/RELEASE_NOTES.txt"
fi
[[ -f "$RELEASE_DIR/latest.yml" ]] || die "missing release/latest.yml -- commit deploy/feed/desktop/latest.yml for v$VERSION"
[[ -f "$RELEASE_DIR/Shiguang-Setup-${VERSION}-x64.exe.blockmap" ]] || die "missing release/Shiguang-Setup-${VERSION}-x64.exe.blockmap -- commit it under deploy/feed/desktop/"

# ------------------------------------------------------------------ step 4: pack
step "4/5 Packing website + server bundles"
"$NODE_BIN" "$SRC_DIR/scripts/pack-site.mjs" || die "scripts/pack-site.mjs failed"
[[ -f "$SRC_DIR/deploy/shiguang-website.zip" && -f "$SRC_DIR/deploy/shiguang-server.zip" ]] || die "pack-site did not produce deploy/*.zip"
log "built: deploy/shiguang-website.zip ($(du -h "$SRC_DIR/deploy/shiguang-website.zip" | awk '{print $1}')) + deploy/shiguang-server.zip"

if [[ "$BUILD_ONLY" == "1" ]]; then
  log "build-only: packages are ready in $SRC_DIR/deploy/ (website/app, download, updates assembled)"
  exit 0
fi

# ------------------------------------------------------------------ step 5: deploy
step "5/5 Deploying with deploy.sh"
TMPB="$(mktemp -d)"
cleanup() { if [[ "$KEEP_TMP" != "1" ]]; then rm -rf "$TMPB"; fi; }
trap cleanup EXIT
mkdir -p "$TMPB/packages"
cp -f "$SRC_DIR/deploy/deploy.sh" "$TMPB/deploy.sh"
printf '%s\n' "$VERSION" > "$TMPB/VERSION"
cp -f "$SRC_DIR/deploy/shiguang-website.zip" "$TMPB/packages/shiguang-website.zip"
cp -f "$SRC_DIR/deploy/shiguang-server.zip" "$TMPB/packages/shiguang-server.zip"

export SHIGUANG_VERSION="$VERSION"
export SHIGUANG_WEBSITE_SHA256="$(sha256_of "$TMPB/packages/shiguang-website.zip")"
export SHIGUANG_SERVER_SHA256="$(sha256_of "$TMPB/packages/shiguang-server.zip")"
log "website package sha256: ${SHIGUANG_WEBSITE_SHA256}"
log "server  package sha256: ${SHIGUANG_SERVER_SHA256}"

DEPLOY_SH="${SHIGUANG_DEPLOY_SH:-$TMPB/deploy.sh}"
set +e
bash "$DEPLOY_SH" ${PASS_ARGS[@]+"${PASS_ARGS[@]}"}
rc=$?
set -e
exit "$rc"
