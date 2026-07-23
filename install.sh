#!/usr/bin/env bash
# Install AI UI Comparator from GitHub into XDG data dirs and put
# `ai-ui-comparator` on PATH.
#
#   OPENROUTER_API_KEY=sk-or-... \
#     curl -fsSL https://raw.githubusercontent.com/Ashutoshbind15/ai-ui-comparator/main/install.sh | bash
#
# Or download and run in a TTY to be prompted for the key:
#   curl -fsSL .../install.sh -o install.sh && bash install.sh
#
set -euo pipefail

APP_NAME="ai-ui-comparator"
REPO_OWNER="Ashutoshbind15"
REPO_NAME="ai-ui-comparator"
REPO_BRANCH="main"
GITHUB_REPO="${REPO_OWNER}/${REPO_NAME}"
MIN_NODE_MAJOR=20
PNPM_VERSION="10.23.0"

MODIFY_PATH=1
ASSUME_YES=0
PREFIX_OVERRIDE=""

die() {
  echo "error: $*" >&2
  exit 1
}

info() {
  echo "→ $*"
}

warn() {
  echo "warning: $*" >&2
}

usage() {
  cat <<EOF
Usage: install.sh [options]

Options:
  --yes                 Non-interactive; require OPENROUTER_API_KEY in the env
  --no-modify-path      Do not append ~/.local/bin to shell rc files
  --prefix DIR          Override data home (app installs to DIR/app)
  -h, --help            Show this help

Environment:
  OPENROUTER_API_KEY    Required for curl|bash (no TTY prompt); skips prompt when set
  AI_UI_COMPARATOR_HOME Override data root (same as --prefix)
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --yes | -y) ASSUME_YES=1; shift ;;
    --no-modify-path) MODIFY_PATH=0; shift ;;
    --prefix)
      [[ $# -ge 2 ]] || die "--prefix requires a directory"
      PREFIX_OVERRIDE="$2"
      shift 2
      ;;
    -h | --help) usage; exit 0 ;;
    *) die "unknown option: $1 (try --help)" ;;
  esac
done

# --- OS -----------------------------------------------------------------------

OS="$(uname -s | tr '[:upper:]' '[:lower:]')"
case "$OS" in
  linux) ;;
  *)
    die "Unsupported OS: $(uname -s). AI UI Comparator v1 supports Linux only."
    ;;
esac

# --- paths --------------------------------------------------------------------

xdg_data_home() { echo "${XDG_DATA_HOME:-$HOME/.local/share}"; }
xdg_config_home() { echo "${XDG_CONFIG_HOME:-$HOME/.config}"; }
xdg_cache_home() { echo "${XDG_CACHE_HOME:-$HOME/.cache}"; }
xdg_bin_home() { echo "${XDG_BIN_DIR:-$HOME/.local/bin}"; }

CONFIG_DIR="$(xdg_config_home)/$APP_NAME"
CACHE_DIR="$(xdg_cache_home)/$APP_NAME"
BIN_DIR="$(xdg_bin_home)"
CONFIG_FILE="$CONFIG_DIR/config.env"
SESSIONS_DIR="$CACHE_DIR/sessions"

API_PORT=3000
WEB_PORT=5173
POSTGRES_HOST_PORT=5432

# Prefer APP_DIR from an existing config so re-installs update the same tree.
if [[ -f "$CONFIG_FILE" ]]; then
  # shellcheck disable=SC1090
  set -a
  source "$CONFIG_FILE"
  set +a
fi

DATA_ROOT="${PREFIX_OVERRIDE:-${AI_UI_COMPARATOR_HOME:-$(xdg_data_home)/$APP_NAME}}"
APP_DIR="${APP_DIR:-$DATA_ROOT/app}"

mkdir -p "$(dirname "$APP_DIR")" "$APP_DIR" "$CONFIG_DIR" "$CACHE_DIR" "$SESSIONS_DIR" "$BIN_DIR"

# --- prerequisites ------------------------------------------------------------

need_cmd() {
  command -v "$1" >/dev/null 2>&1 || die "Missing required command: $1"
}

ensure_node() {
  need_cmd node
  local major
  major="$(node -p "process.versions.node.split('.')[0]")"
  if [[ "$major" -lt "$MIN_NODE_MAJOR" ]]; then
    die "Node.js >= $MIN_NODE_MAJOR is required (found $(node -v))"
  fi
  info "Node $(node -v)"
}

ensure_pnpm() {
  if command -v pnpm >/dev/null 2>&1; then
    info "pnpm $(pnpm -v)"
    return
  fi
  if command -v corepack >/dev/null 2>&1; then
    info "Enabling pnpm via corepack..."
    corepack enable
    corepack prepare "pnpm@${PNPM_VERSION}" --activate
    command -v pnpm >/dev/null 2>&1 || die "corepack enabled but pnpm is still not on PATH"
    info "pnpm $(pnpm -v)"
    return
  fi
  die "pnpm is required. Install pnpm or Node.js with corepack, then re-run."
}

ensure_docker() {
  need_cmd docker
  if docker compose version >/dev/null 2>&1; then
    info "docker compose available"
    return
  fi
  if command -v docker-compose >/dev/null 2>&1; then
    info "docker-compose available"
    return
  fi
  die "docker compose is required (Docker Compose v2 plugin or docker-compose)"
}

compose_cmd() {
  if docker compose version >/dev/null 2>&1; then
    echo "docker compose"
  else
    echo "docker-compose"
  fi
}

ensure_fetch() {
  if command -v git >/dev/null 2>&1; then
    return
  fi
  if command -v curl >/dev/null 2>&1; then
    return
  fi
  die "Need git or curl to download the app"
}

info "Checking prerequisites..."
ensure_node
ensure_pnpm
ensure_docker
ensure_fetch

# --- install / update sources -------------------------------------------------

install_sources() {
  local tarball_url="https://github.com/${GITHUB_REPO}/archive/refs/heads/${REPO_BRANCH}.tar.gz"
  local clone_url="https://github.com/${GITHUB_REPO}.git"

  if [[ -d "$APP_DIR/.git" ]] && command -v git >/dev/null 2>&1; then
    # Treat APP_DIR as a disposable install tree: match remote exactly so
    # force-pushes and rewritten history still update cleanly. Local edits
    # under APP_DIR are discarded (config/sessions live outside this tree).
    info "Updating existing git checkout in $APP_DIR..."
    git -C "$APP_DIR" fetch --depth 1 origin "$REPO_BRANCH"
    # -f discards dirty tracked files so checkout isn't blocked; clean drops untracked.
    git -C "$APP_DIR" checkout -f -B "$REPO_BRANCH" "origin/$REPO_BRANCH"
    git -C "$APP_DIR" reset --hard "origin/$REPO_BRANCH"
    git -C "$APP_DIR" clean -fd
    return
  fi

  if [[ -d "$APP_DIR" ]] && [[ -n "$(ls -A "$APP_DIR" 2>/dev/null || true)" ]]; then
    info "Replacing existing install at $APP_DIR..."
    # Keep sibling data; only replace the app tree.
    find "$APP_DIR" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
  fi

  if command -v git >/dev/null 2>&1; then
    info "Cloning ${GITHUB_REPO}@${REPO_BRANCH} into $APP_DIR..."
    git clone --depth 1 --branch "$REPO_BRANCH" "$clone_url" "$APP_DIR"
    return
  fi

  need_cmd curl
  need_cmd tar
  info "Downloading tarball ${GITHUB_REPO}@${REPO_BRANCH}..."
  local tmp
  tmp="$(mktemp -d)"
  curl -fsSL "$tarball_url" -o "$tmp/app.tar.gz"
  tar -xzf "$tmp/app.tar.gz" -C "$tmp"
  # GitHub archive extracts to REPO-BRANCH/
  local extracted
  extracted="$(find "$tmp" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
  [[ -n "$extracted" ]] || die "Failed to extract tarball"
  # APP_DIR may exist empty; move contents in
  shopt -s dotglob
  mv "$extracted"/* "$APP_DIR"/
  shopt -u dotglob
  rm -rf "$tmp"
}

install_sources

[[ -f "$APP_DIR/package.json" ]] || die "Install failed: package.json missing in $APP_DIR"
[[ -f "$APP_DIR/scripts/ai-ui-comparator" ]] || die "Install failed: launcher missing at $APP_DIR/scripts/ai-ui-comparator"

info "Installing dependencies (pnpm install)..."
(cd "$APP_DIR" && pnpm install)

# --- config -------------------------------------------------------------------

port_in_use() {
  local port="$1"
  if command -v ss >/dev/null 2>&1; then
    ss -ltn "( sport = :$port )" 2>/dev/null | grep -q ":$port"
    return $?
  fi
  if command -v lsof >/dev/null 2>&1; then
    lsof -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1
    return $?
  fi
  (echo >/dev/tcp/127.0.0.1/"$port") >/dev/null 2>&1
}

prompt_api_key() {
  if [[ -n "${OPENROUTER_API_KEY:-}" ]]; then
    info "Using OPENROUTER_API_KEY from environment"
    return
  fi
  if [[ "$ASSUME_YES" -eq 1 ]]; then
    die "OPENROUTER_API_KEY must be set in the environment when using --yes"
  fi
  if [[ ! -t 0 ]]; then
    die "OPENROUTER_API_KEY is required. Re-run with it set, or use an interactive terminal."
  fi
  local key=""
  while [[ -z "$key" ]]; do
    read -r -p "OpenRouter API key: " key
    key="$(echo "$key" | tr -d '[:space:]')"
    if [[ -z "$key" ]]; then
      echo "API key is required."
    fi
  done
  OPENROUTER_API_KEY="$key"
}

write_config_if_missing() {
  if [[ -f "$CONFIG_FILE" ]]; then
    info "Keeping existing config at $CONFIG_FILE"
    if [[ -z "${OPENROUTER_API_KEY:-}" ]]; then
      prompt_api_key
      # Persist the key without clobbering other settings.
      if grep -q '^OPENROUTER_API_KEY=' "$CONFIG_FILE"; then
        # portable-ish in-place update
        local tmp
        tmp="$(mktemp)"
        sed "s|^OPENROUTER_API_KEY=.*|OPENROUTER_API_KEY=${OPENROUTER_API_KEY}|" "$CONFIG_FILE" >"$tmp"
        mv "$tmp" "$CONFIG_FILE"
        chmod 600 "$CONFIG_FILE"
      else
        echo "OPENROUTER_API_KEY=${OPENROUTER_API_KEY}" >>"$CONFIG_FILE"
      fi
    fi
    return
  fi

  prompt_api_key

  DATABASE_URL="postgresql://user:password@localhost:${POSTGRES_HOST_PORT}/ai-ui-comparator-opencode"

  cat >"$CONFIG_FILE" <<EOF
# AI UI Comparator — generated by install.sh
OPENROUTER_API_KEY=${OPENROUTER_API_KEY}
DATABASE_URL=${DATABASE_URL}
SESSION_WORK_ROOT=${SESSIONS_DIR}
API_PORT=${API_PORT}
WEB_PORT=${WEB_PORT}
POSTGRES_HOST_PORT=${POSTGRES_HOST_PORT}
APP_DIR=${APP_DIR}
EOF
  chmod 600 "$CONFIG_FILE"
  info "Wrote $CONFIG_FILE"
}

write_config_if_missing

# Reload config for subsequent steps
set -a
# shellcheck disable=SC1090
source "$CONFIG_FILE"
set +a
export OPENROUTER_API_KEY DATABASE_URL SESSION_WORK_ROOT API_PORT WEB_PORT POSTGRES_HOST_PORT APP_DIR

# --- postgres -----------------------------------------------------------------

check_postgres_port() {
  if ! port_in_use "$POSTGRES_HOST_PORT"; then
    return 0
  fi

  # Something is listening — allow if our container already owns it.
  if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx 'ai-ui-comparator-opencode-postgres'; then
    info "Postgres container already running on port $POSTGRES_HOST_PORT"
    return 0
  fi

  warn "Host port $POSTGRES_HOST_PORT is already in use."
  warn "If that process is the Postgres you want (matching DATABASE_URL), continue."
  warn "Otherwise set POSTGRES_HOST_PORT in $CONFIG_FILE and update DATABASE_URL, then re-run."

  if [[ "$ASSUME_YES" -eq 1 ]]; then
    die "Refusing to bind Postgres while port $POSTGRES_HOST_PORT is busy (non-interactive). Edit $CONFIG_FILE and retry."
  fi

  if [[ -t 0 ]]; then
    local ans
    read -r -p "Continue and try docker compose anyway? [y/N] " ans
    case "$ans" in
      y | Y | yes | YES) ;;
      *) die "Aborted. Free port $POSTGRES_HOST_PORT or change POSTGRES_HOST_PORT in config." ;;
    esac
  else
    die "Port $POSTGRES_HOST_PORT busy. Edit POSTGRES_HOST_PORT / DATABASE_URL in $CONFIG_FILE."
  fi
}

start_postgres() {
  check_postgres_port
  local compose
  compose="$(compose_cmd)"
  info "Starting Postgres (docker compose)..."
  (
    cd "$APP_DIR"
    # shellcheck disable=SC2086
    POSTGRES_HOST_PORT="${POSTGRES_HOST_PORT}" $compose up -d
  )

  info "Waiting for Postgres to be healthy..."
  local i
  for ((i = 1; i <= 60; i++)); do
    if (
      cd "$APP_DIR"
      # shellcheck disable=SC2086
      POSTGRES_HOST_PORT="${POSTGRES_HOST_PORT}" $compose exec -T postgres \
        pg_isready -U user -d ai-ui-comparator-opencode >/dev/null 2>&1
    ); then
      info "Postgres is ready"
      return 0
    fi
    sleep 1
  done
  die "Postgres did not become ready. Check: (cd $APP_DIR && $(compose_cmd) ps)"
}

start_postgres

info "Pushing DB schema..."
# --force: non-interactive installs have no TTY for data-loss prompts
(cd "$APP_DIR" && pnpm --filter server exec drizzle-kit push --force)

# --- launcher on PATH ---------------------------------------------------------

install_launcher() {
  local src="$APP_DIR/scripts/ai-ui-comparator"
  local dest="$BIN_DIR/ai-ui-comparator"
  chmod +x "$src"
  ln -sfn "$src" "$dest"
  info "Installed launcher → $dest"
}

install_launcher

path_has_bin() {
  case ":$PATH:" in
    *":$BIN_DIR:"*) return 0 ;;
    *) return 1 ;;
  esac
}

append_path_rc() {
  local rc="$1"
  local line="export PATH=\"${BIN_DIR}:\$PATH\""
  local marker="# ai-ui-comparator"
  [[ -f "$rc" ]] || touch "$rc"
  if grep -Fq "$marker" "$rc" 2>/dev/null; then
    return
  fi
  {
    echo ""
    echo "$marker"
    echo "$line"
  } >>"$rc"
  info "Added $BIN_DIR to PATH in $rc"
}

if [[ "$MODIFY_PATH" -eq 1 ]]; then
  if path_has_bin; then
    info "$BIN_DIR already on PATH"
  else
    warn "$BIN_DIR is not on PATH"
    if [[ -n "${SHELL:-}" ]]; then
      case "$(basename "$SHELL")" in
        zsh) append_path_rc "$HOME/.zshrc" ;;
        bash) append_path_rc "$HOME/.bashrc" ;;
        *)
          [[ -f "$HOME/.zshrc" ]] && append_path_rc "$HOME/.zshrc"
          [[ -f "$HOME/.bashrc" ]] && append_path_rc "$HOME/.bashrc"
          ;;
      esac
    else
      [[ -f "$HOME/.zshrc" ]] && append_path_rc "$HOME/.zshrc"
      [[ -f "$HOME/.bashrc" ]] && append_path_rc "$HOME/.bashrc"
    fi
  fi
else
  info "Skipped PATH modification (--no-modify-path)"
fi

cat <<EOF

✓ AI UI Comparator installed.

  App:     $APP_DIR
  Config:  $CONFIG_FILE
  Sessions:$SESSIONS_DIR
  Launcher:$BIN_DIR/ai-ui-comparator

Next steps:
  1. Ensure $BIN_DIR is on your PATH (open a new shell if needed)
  2. Run:  ai-ui-comparator

Commands:
  ai-ui-comparator          Start API + UI (opens browser)
  ai-ui-comparator stop     Stop API + UI and tear down Docker Postgres
  ai-ui-comparator status   Show status

EOF
