#!/bin/sh
# WebLinux Phase 16.1 — Shared KDE Branding & Wallpaper Migration Helper (POSIX sh)
# Supports KDE Plasma 5.27 (Ubuntu 24.04.5) and KDE Plasma 6.x
# (Debian 13, Arch, openSUSE Tumbleweed, Fedora 45, Alpine 3.24.4).
#
# Idempotent:
#   - Retains ~/.local/state/weblinux/branding-v1-applied
#   - Implements ~/.local/state/weblinux/branding-v2-logo-wallpaper-applied
#   - Replaces empty or known Phase 16 / default wallpapers with the new
#     distribution-logo wallpaper while preserving custom user wallpapers.
#   - Backs up existing ~/.config files before modifying and supports --restore.

set -eu

PROFILE_ARG=""
TARGET_HOME="${HOME:-/root}"
PLASMA_MAJOR_OVERRIDE=""
FORCE=0
RESTORE=0
DRY_RUN=0
STATUS_ONLY=0

usage() {
  cat <<'EOF'
Usage: apply-kde-branding.sh [OPTIONS]

Options:
  --profile <id>          Distribution branding ID or alias:
                            debian-kde (alias: debian-firefox)
                            ubuntu-kde (alias: ubuntu-kde-epiphany)
                            arch-kde
                            opensuse-tumbleweed-kde
                            fedora-kde
                            alpine-kde
  --home <dir>            Target home directory (default: $HOME)
  --plasma-major <5|6>    Override Plasma major version (5 or 6)
  --force                 Re-apply even if v1/v2 markers exist
  --restore               Restore latest backed-up KDE config and clear marker(s)
  --status                Show current branding migration status
  --dry-run               Print actions without modifying files
  -h, --help              Show this help message
EOF
}

log_info() {
  printf '[weblinux-branding] %s\n' "$1"
}

log_err() {
  printf '[weblinux-branding] ERROR: %s\n' "$1" >&2
}

while [ $# -gt 0 ]; do
  case "$1" in
    --profile)
      [ $# -ge 2 ] || { log_err "--profile requires an argument"; exit 1; }
      PROFILE_ARG="$2"
      shift 2
      ;;
    --home)
      [ $# -ge 2 ] || { log_err "--home requires an argument"; exit 1; }
      TARGET_HOME="$2"
      shift 2
      ;;
    --plasma-major)
      [ $# -ge 2 ] || { log_err "--plasma-major requires 5 or 6"; exit 1; }
      PLASMA_MAJOR_OVERRIDE="$2"
      shift 2
      ;;
    --force)
      FORCE=1
      shift
      ;;
    --restore)
      RESTORE=1
      shift
      ;;
    --status)
      STATUS_ONLY=1
      shift
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      log_err "Unknown option: $1"
      usage >&2
      exit 1
      ;;
  esac
done

STATE_DIR="$TARGET_HOME/.local/state/weblinux"
MARKER_V1="$STATE_DIR/branding-v1-applied"
MARKER_V2="$STATE_DIR/branding-v2-logo-wallpaper-applied"
MARKER_THEME_V1="$STATE_DIR/kde-theme-v1-applied"
BACKUP_BASE="$STATE_DIR/backups"
LATEST_PTR_V1="$BACKUP_BASE/latest-branding-v1"
LATEST_PTR_V2="$BACKUP_BASE/latest-branding-v2"
CONFIG_DIR="$TARGET_HOME/.config"
KONSOLE_DIR="$TARGET_HOME/.local/share/konsole"
COLOR_SCHEMES_DIR="$TARGET_HOME/.local/share/color-schemes"
APPLETS_RC="$CONFIG_DIR/plasma-org.kde.plasma.desktop-appletsrc"

KNOWN_DEFAULT_COLOR_SCHEMES="Breeze BreezeDark BreezeLight UbuntuNoble BreezeUbuntu ArchBreeze ArchBreezeDark openSUSE openSUSEdefault openSUSEdark Fedora FedoraBreeze DebianTheme WebLinuxDebianCrimson WebLinuxUbuntuAubergine WebLinuxArchMidnight WebLinuxOpenSUSEGeeko WebLinuxFedoraBlue WebLinuxAlpineOcean"

# Known Phase 16 / default WebLinux & KDE Plasma wallpaper paths (normalized without file://)
KNOWN_PREVIOUS_WALLPAPERS="
/usr/share/wallpapers/WebLinux-Debian/contents/images/1920x1080.png
/usr/share/wallpapers/WebLinux-Ubuntu/contents/images/1920x1080.png
/usr/share/wallpapers/WebLinux-Arch/contents/images/1920x1080.png
/usr/share/wallpapers/WebLinux-openSUSE/contents/images/1920x1080.png
/usr/share/wallpapers/WebLinux-Fedora/contents/images/1920x1080.png
/usr/share/wallpapers/WebLinux-Alpine/contents/images/1920x1080.png
/usr/share/wallpapers/DebianTheme
/usr/share/wallpapers/DebianTheme/contents/images/1920x1080.svg
/usr/share/wallpapers/DebianTheme/contents/images/1920x1080.png
/usr/share/wallpapers/Ceratopsian
/usr/share/wallpapers/UbuntuNoble
/usr/share/wallpapers/UbuntuNoble/contents/images/3840x2160.png
/usr/share/wallpapers/UbuntuNoble/contents/images/1920x1080.png
/usr/share/wallpapers/ArchLinux
/usr/share/wallpapers/ArchLinux/contents/images/5120x2880.png
/usr/share/wallpapers/ArchLinux/contents/images/1920x1080.png
/usr/share/wallpapers/openSUSEdefault
/usr/share/wallpapers/openSUSEdefault/contents/images/default.png
/usr/share/wallpapers/openSUSEdefault/contents/images/default-dark.png
/usr/share/wallpapers/F45
/usr/share/wallpapers/F45/contents/images/default.png
/usr/share/wallpapers/F45/contents/images/default.jxl
/usr/share/wallpapers/Next
/usr/share/wallpapers/Next/contents/images/1920x1080.png
/usr/share/wallpapers/Next/contents/images/5120x2880.png
/usr/share/wallpapers/Breeze
/usr/share/wallpapers/Breeze/contents/images/1920x1080.png
DebianTheme
Ceratopsian
UbuntuNoble
ArchLinux
openSUSEdefault
F45
Next
Breeze
"

normalize_wallpaper_path() {
  printf '%s' "$1" | sed 's/^[[:space:]]*//; s/[[:space:]]*$//; s|^file://||; s|/*$||'
}

is_known_or_empty_wallpaper() {
  _norm=$(normalize_wallpaper_path "$1")
  if [ -z "$_norm" ]; then
    return 0
  fi
  for _known in $KNOWN_PREVIOUS_WALLPAPERS; do
    _knorm=$(normalize_wallpaper_path "$_known")
    if [ "$_norm" = "$_knorm" ]; then
      return 0
    fi
    case "$_norm" in
      "$_knorm"/*)
        return 0
        ;;
    esac
  done
  return 1
}

# Portable INI reader (POSIX awk fallback, or kreadconfig5/6 if provided)
ini_get_awk() {
  _file="$1"
  _group="$2"
  _key="$3"
  [ -f "$_file" ] || return 0
  awk -v grp="$_group" -v key="$_key" '
    /^\[.*\]$/ {
      in_grp = ($0 == "[" grp "]")
      next
    }
    in_grp && index($0, key "=") == 1 {
      val = substr($0, length(key) + 2)
      print val
      exit
    }
  ' "$_file"
}

# List all desktop containment wallpaper groups & values in appletsrc (excluding panels).
# Outputs tab-separated lines: <containment_id>\t<wallpaper_group>\t<current_image>
list_desktop_wallpaper_targets() {
  if [ ! -f "$APPLETS_RC" ]; then
    printf '1\tContainments][1][Wallpaper][org.kde.image][General\t\n'
    return 0
  fi

  awk '
    /^\[Containments\]\[[0-9]+\]$/ {
      cid = substr($0, 16, length($0) - 16)
      if (!(cid in seen)) {
        seen[cid] = 1
        order[++n] = cid
      }
      mode = "root"
      cur_cid = cid
      next
    }
    /^\[Containments\]\[[0-9]+\]\[Wallpaper\]\[org\.kde\.image\]\[General\]$/ {
      s = substr($0, 16)
      p = index(s, "]")
      cid = substr(s, 1, p - 1)
      if (!(cid in seen)) {
        seen[cid] = 1
        order[++n] = cid
      }
      has_wp_grp[cid] = 1
      mode = "wp"
      cur_cid = cid
      next
    }
    /^\[.*\]$/ {
      mode = ""
      cur_cid = ""
      next
    }
    mode == "root" && cur_cid != "" {
      if ($0 ~ /^plugin=/) {
        val = substr($0, 8)
        if (val == "org.kde.panel" || val == "org.kde.plasma.panel") {
          is_panel[cur_cid] = 1
        }
        if (val == "org.kde.plasma.folder" || val == "org.kde.plasma.desktop") {
          is_desktop[cur_cid] = 1
        }
      } else if ($0 ~ /^formfactor=(2|3)$/) {
        is_panel[cur_cid] = 1
      } else if ($0 ~ /^wallpaperplugin=/) {
        wp_plugin[cur_cid] = substr($0, 17)
        if (wp_plugin[cur_cid] == "org.kde.image") {
          has_img_plugin[cur_cid] = 1
        }
      }
      next
    }
    mode == "wp" && cur_cid != "" {
      if ($0 ~ /^Image=/) {
        img[cur_cid] = substr($0, 7)
      }
      next
    }
    END {
      printed = 0
      for (i = 1; i <= n; i++) {
        cid = order[i]
        if (is_panel[cid]) {
          continue
        }
        if (has_wp_grp[cid] || has_img_plugin[cid] || (is_desktop[cid] && wp_plugin[cid] == "")) {
          printf "%s\tContainments][%s][Wallpaper][org.kde.image][General\t%s\n", cid, cid, (cid in img ? img[cid] : "")
          printed++
        }
      }
      if (printed == 0) {
        printf "1\tContainments][1][Wallpaper][org.kde.image][General\t\n"
      }
    }
  ' "$APPLETS_RC"
}

any_containment_needs_wallpaper_repair() {
  _targets=$(list_desktop_wallpaper_targets)
  _tab=$(printf '\t')
  _needs=1
  while IFS="$_tab" read -r _cid _grp _img; do
    [ -n "$_grp" ] || continue
    if is_known_or_empty_wallpaper "$_img"; then
      _needs=0
      break
    fi
  done <<EOF
$_targets
EOF
  return "$_needs"
}

if [ "$STATUS_ONLY" -eq 1 ]; then
  if [ -f "$MARKER_V1" ]; then
    log_info "v1 Applied: $MARKER_V1"
    cat "$MARKER_V1"
  else
    log_info "v1 Not applied (marker absent: $MARKER_V1)"
  fi
  if [ -f "$MARKER_V2" ]; then
    log_info "v2 Logo Wallpaper Applied: $MARKER_V2"
    cat "$MARKER_V2"
  else
    log_info "v2 Logo Wallpaper Not applied (marker absent: $MARKER_V2)"
  fi
  _status_targets=$(list_desktop_wallpaper_targets)
  _tab=$(printf '\t')
  while IFS="$_tab" read -r _cid _grp _img; do
    [ -n "$_grp" ] || continue
    log_info "Current appletsrc wallpaper ($_grp): ${_img:-<empty>}"
  done <<EOF
$_status_targets
EOF
  exit 0
fi

if [ "$RESTORE" -eq 1 ]; then
  RESTORE_PTR=""
  RESTORE_MODE=""
  if [ -f "$LATEST_PTR_V2" ]; then
    RESTORE_PTR="$LATEST_PTR_V2"
    RESTORE_MODE="v2"
  elif [ -f "$LATEST_PTR_V1" ]; then
    RESTORE_PTR="$LATEST_PTR_V1"
    RESTORE_MODE="v1"
  else
    log_err "No backup pointer found at $LATEST_PTR_V2 or $LATEST_PTR_V1"
    exit 1
  fi

  BACKUP_DIR=$(cat "$RESTORE_PTR")
  if [ ! -d "$BACKUP_DIR" ]; then
    log_err "Backup directory does not exist: $BACKUP_DIR"
    exit 1
  fi

  log_info "Restoring KDE configuration ($RESTORE_MODE) from $BACKUP_DIR -> $CONFIG_DIR"
  for f in kdeglobals kcminputrc kwinrc plasmarc ksplashrc kscreenlockerrc konsolerc plasma-org.kde.plasma.desktop-appletsrc; do
    if [ -f "$BACKUP_DIR/$f" ]; then
      if [ "$DRY_RUN" -eq 1 ]; then
        log_info "[dry-run] cp -p $BACKUP_DIR/$f $CONFIG_DIR/$f"
      else
        mkdir -p "$CONFIG_DIR"
        cp -p "$BACKUP_DIR/$f" "$CONFIG_DIR/$f"
      fi
    fi
  done

  if [ "$DRY_RUN" -eq 1 ]; then
    log_info "[dry-run] rm -f $MARKER_V2"
    if [ "$RESTORE_MODE" = "v1" ] || { [ -f "$LATEST_PTR_V1" ] && [ "$(cat "$LATEST_PTR_V1")" = "$BACKUP_DIR" ]; }; then
      log_info "[dry-run] rm -f $MARKER_V1"
    fi
  else
    rm -f "$MARKER_V2"
    if [ "$RESTORE_MODE" = "v1" ] || { [ -f "$LATEST_PTR_V1" ] && [ "$(cat "$LATEST_PTR_V1")" = "$BACKUP_DIR" ]; }; then
      rm -f "$MARKER_V1"
    fi
  fi
  log_info "Restore complete."
  exit 0
fi

if [ -z "$PROFILE_ARG" ]; then
  log_err "--profile is required unless --status or --restore is used."
  usage >&2
  exit 1
fi

# Resolve aliases without altering OPFS disk IDs
CANONICAL_PROFILE=""
case "$PROFILE_ARG" in
  debian-kde|debian-firefox)
    CANONICAL_PROFILE="debian-kde"
    ;;
  ubuntu-kde|ubuntu-kde-epiphany)
    CANONICAL_PROFILE="ubuntu-kde"
    ;;
  arch-kde)
    CANONICAL_PROFILE="arch-kde"
    ;;
  opensuse-tumbleweed-kde)
    CANONICAL_PROFILE="opensuse-tumbleweed-kde"
    ;;
  fedora-kde)
    CANONICAL_PROFILE="fedora-kde"
    ;;
  alpine-kde)
    CANONICAL_PROFILE="alpine-kde"
    ;;
  *)
    log_err "Unsupported profile or alias: $PROFILE_ARG"
    exit 1
    ;;
esac

# Profile metadata defaults (Phase 16.1 distribution-logo wallpapers)
PLASMA_MAJOR=6
WALLPAPER_PATH=""
FALLBACK_COLOR="#1d1f21"
LOOK_AND_FEEL="org.kde.breezedark.desktop"
COLOR_SCHEME="BreezeDark"
ACCENT_RGB="61,174,233"
KONSOLE_SCHEME="Breeze"
ICON_THEME="breeze-dark"
CURSOR_THEME="breeze_cursors"
CURSOR_SIZE="24"
PLASMA_THEME="breeze-dark"
FONT_GENERAL="Noto Sans,10,-1,5,400,0,0,0,0,0"
FONT_FIXED="Noto Sans Mono,10,-1,5,400,0,0,0,0,0"
TERMINAL_PROFILE="WebLinux"
LAUNCHER_ICON="start-here-kde"
LAUNCHER_TITLE="Applications"
LOCKSCREEN_SUPPORTED=1
SPLASH_SUPPORTED=1

case "$CANONICAL_PROFILE" in
  debian-kde)
    PLASMA_MAJOR=6
    WALLPAPER_PATH="/usr/share/wallpapers/WebLinux-Debian/contents/images/debian-trixie-logo-wallpaper.png"
    FALLBACK_COLOR="#a80030"
    COLOR_SCHEME="WebLinuxDebianCrimson"
    ACCENT_RGB="215,10,83"
    KONSOLE_SCHEME="WebLinuxDebianCrimson"
    TERMINAL_PROFILE="Debian-WebLinux"
    LAUNCHER_ICON="distributor-logo-debian"
    LAUNCHER_TITLE="Debian 13"
    ;;
  ubuntu-kde)
    PLASMA_MAJOR=5
    WALLPAPER_PATH="/usr/share/wallpapers/WebLinux-Ubuntu/contents/images/ubuntu-2404-logo-wallpaper.png"
    FALLBACK_COLOR="#77216f"
    COLOR_SCHEME="WebLinuxUbuntuAubergine"
    ACCENT_RGB="233,84,32"
    KONSOLE_SCHEME="WebLinuxUbuntuAubergine"
    FONT_GENERAL="Ubuntu,10,-1,5,50,0,0,0,0,0"
    FONT_FIXED="Ubuntu Mono,11,-1,5,50,0,0,0,0,0"
    TERMINAL_PROFILE="Ubuntu-WebLinux"
    LAUNCHER_ICON="distributor-logo-ubuntu"
    LAUNCHER_TITLE="Ubuntu 24.04"
    ;;
  arch-kde)
    PLASMA_MAJOR=6
    WALLPAPER_PATH="/usr/share/wallpapers/WebLinux-Arch/contents/images/arch-linux-logo-wallpaper.png"
    FALLBACK_COLOR="#1793d1"
    COLOR_SCHEME="WebLinuxArchMidnight"
    ACCENT_RGB="23,147,209"
    KONSOLE_SCHEME="WebLinuxArchMidnight"
    TERMINAL_PROFILE="Arch-WebLinux"
    LAUNCHER_ICON="distributor-logo-archlinux"
    LAUNCHER_TITLE="Arch Linux"
    ;;
  opensuse-tumbleweed-kde)
    PLASMA_MAJOR=6
    WALLPAPER_PATH="/usr/share/wallpapers/WebLinux-openSUSE/contents/images/opensuse-tumbleweed-logo-wallpaper.png"
    FALLBACK_COLOR="#173f4f"
    LOOK_AND_FEEL="org.openSUSE.desktop"
    COLOR_SCHEME="WebLinuxOpenSUSEGeeko"
    ACCENT_RGB="115,186,37"
    KONSOLE_SCHEME="WebLinuxOpenSUSEGeeko"
    TERMINAL_PROFILE="openSUSE-WebLinux"
    LAUNCHER_ICON="distributor-logo-opensuse"
    LAUNCHER_TITLE="Tumbleweed"
    ;;
  fedora-kde)
    PLASMA_MAJOR=6
    WALLPAPER_PATH="/usr/share/wallpapers/WebLinux-Fedora/contents/images/fedora-45-logo-wallpaper.png"
    FALLBACK_COLOR="#294172"
    LOOK_AND_FEEL="org.fedoraproject.fedora.desktop"
    COLOR_SCHEME="WebLinuxFedoraBlue"
    ACCENT_RGB="60,110,180"
    KONSOLE_SCHEME="WebLinuxFedoraBlue"
    TERMINAL_PROFILE="Fedora-WebLinux"
    LAUNCHER_ICON="distributor-logo-fedora"
    LAUNCHER_TITLE="Fedora 45"
    ;;
  alpine-kde)
    PLASMA_MAJOR=6
    WALLPAPER_PATH="/usr/share/wallpapers/WebLinux-Alpine/contents/images/alpine-324-logo-wallpaper.png"
    FALLBACK_COLOR="#0d597f"
    COLOR_SCHEME="WebLinuxAlpineOcean"
    ACCENT_RGB="0,150,214"
    KONSOLE_SCHEME="WebLinuxAlpineOcean"
    FONT_GENERAL="DejaVu Sans,10,-1,5,400,0,0,0,0,0"
    FONT_FIXED="DejaVu Sans Mono,10,-1,5,400,0,0,0,0,0"
    TERMINAL_PROFILE="Alpine-WebLinux"
    LAUNCHER_ICON="distributor-logo-alpine"
    LAUNCHER_TITLE="Alpine 3.24"
    LOCKSCREEN_SUPPORTED=0
    ;;
esac

if [ -n "$PLASMA_MAJOR_OVERRIDE" ]; then
  case "$PLASMA_MAJOR_OVERRIDE" in
    5|6) PLASMA_MAJOR="$PLASMA_MAJOR_OVERRIDE" ;;
    *) log_err "Invalid --plasma-major value: $PLASMA_MAJOR_OVERRIDE"; exit 1 ;;
  esac
fi

KWRITE_TOOL="kwriteconfig6"
KREAD_TOOL="kreadconfig6"
if [ "$PLASMA_MAJOR" -eq 5 ]; then
  KWRITE_TOOL="kwriteconfig5"
  KREAD_TOOL="kreadconfig5"
fi

if [ -f "$MARKER_V1" ] && [ -f "$MARKER_V2" ] && [ -f "$MARKER_THEME_V1" ] && [ "$FORCE" -eq 0 ]; then
  if any_containment_needs_wallpaper_repair; then
    log_info "Detected desktop containment(s) with default or empty wallpaper despite v2 marker; repairing wallpaper configuration."
  else
    log_info "Branding v1, v2 and kde-theme-v1 already applied. Use --force to re-apply."
    exit 0
  fi
fi

apply_live_wallpaper() {
  _wp_path="$1"
  [ -n "${WAYLAND_DISPLAY:-}${DISPLAY:-}" ] || return 0

  _js_path=$(printf '%s' "$_wp_path" | sed 's/\\/\\\\/g; s/"/\\"/g')
  _js_script="var allDesktops = desktops(); for (var i = 0; i < allDesktops.length; i++) { var d = allDesktops[i]; if (d.wallpaperPlugin !== \"org.kde.image\") { d.wallpaperPlugin = \"org.kde.image\"; } d.currentConfigGroup = [\"Wallpaper\", \"org.kde.image\", \"General\"]; d.writeConfig(\"Image\", \"file://${_js_path}\"); }"

  if [ "$PLASMA_MAJOR" -eq 5 ]; then
    if command -v dbus-send >/dev/null 2>&1; then
      if [ "$DRY_RUN" -eq 1 ]; then
        log_info "[dry-run] dbus-send --session --type=method_call --dest=org.kde.plasmashell /PlasmaShell org.kde.PlasmaShell.evaluateScript <plasma5-wallpaper-script>"
      else
        dbus-send --session --type=method_call --dest=org.kde.plasmashell /PlasmaShell org.kde.PlasmaShell.evaluateScript "string:${_js_script}" >/dev/null 2>&1 || true
      fi
    elif command -v qdbus >/dev/null 2>&1; then
      if [ "$DRY_RUN" -eq 1 ]; then
        log_info "[dry-run] qdbus org.kde.plasmashell /PlasmaShell org.kde.PlasmaShell.evaluateScript <plasma5-wallpaper-script>"
      else
        timeout 10 qdbus org.kde.plasmashell /PlasmaShell org.kde.PlasmaShell.evaluateScript "$_js_script" >/dev/null 2>&1 || true
      fi
    elif command -v qdbus-qt5 >/dev/null 2>&1; then
      if [ "$DRY_RUN" -eq 1 ]; then
        log_info "[dry-run] qdbus-qt5 org.kde.plasmashell /PlasmaShell org.kde.PlasmaShell.evaluateScript <plasma5-wallpaper-script>"
      else
        timeout 10 qdbus-qt5 org.kde.plasmashell /PlasmaShell org.kde.PlasmaShell.evaluateScript "$_js_script" >/dev/null 2>&1 || true
      fi
    fi
  else
    if command -v plasma-apply-wallpaperimage >/dev/null 2>&1; then
      if [ "$DRY_RUN" -eq 1 ]; then
        log_info "[dry-run] plasma-apply-wallpaperimage $_wp_path"
      else
        plasma-apply-wallpaperimage "$_wp_path" >/dev/null 2>&1 || true
      fi
    fi
    if command -v qdbus6 >/dev/null 2>&1; then
      if [ "$DRY_RUN" -eq 1 ]; then
        log_info "[dry-run] qdbus6 org.kde.plasmashell /PlasmaShell org.kde.PlasmaShell.evaluateScript <plasma6-wallpaper-script>"
      else
        qdbus6 org.kde.plasmashell /PlasmaShell org.kde.PlasmaShell.evaluateScript "$_js_script" >/dev/null 2>&1 || true
      fi
    elif command -v qdbus >/dev/null 2>&1; then
      if [ "$DRY_RUN" -eq 1 ]; then
        log_info "[dry-run] qdbus org.kde.plasmashell /PlasmaShell org.kde.PlasmaShell.evaluateScript <plasma6-wallpaper-script>"
      else
        qdbus org.kde.plasmashell /PlasmaShell org.kde.PlasmaShell.evaluateScript "$_js_script" >/dev/null 2>&1 || true
      fi
    elif command -v dbus-send >/dev/null 2>&1; then
      if [ "$DRY_RUN" -eq 1 ]; then
        log_info "[dry-run] dbus-send --session --type=method_call --dest=org.kde.plasmashell /PlasmaShell org.kde.PlasmaShell.evaluateScript <plasma6-wallpaper-script>"
      else
        dbus-send --session --type=method_call --dest=org.kde.plasmashell /PlasmaShell org.kde.PlasmaShell.evaluateScript "string:${_js_script}" >/dev/null 2>&1 || true
      fi
    fi
  fi
}

# Portable INI setter: uses kwriteconfig5/6 if present, otherwise POSIX awk
ini_set() {
  _file="$1"
  _group="$2"
  _key="$3"
  _val="$4"

  if [ "$DRY_RUN" -eq 1 ]; then
    log_info "[dry-run] ($KWRITE_TOOL) $_file [$_group] $_key=$_val"
    return 0
  fi

  mkdir -p "$(dirname "$_file")"

  if command -v "$KWRITE_TOOL" >/dev/null 2>&1; then
    case "$_group" in
      *\]\[*)
        # Nested KConfig group: use POSIX awk updater directly to avoid kwriteconfig ][ escaping
        ;;
      *)
        "$KWRITE_TOOL" --file "$_file" --group "$_group" --key "$_key" "$_val"
        return 0
        ;;
    esac
  fi

  # Fallback pure-POSIX awk INI updater
  [ -f "$_file" ] || : > "$_file"
  _tmp="${_file}.tmp.$$"
  awk -v grp="$_group" -v key="$_key" -v val="$_val" '
    BEGIN { in_grp = 0; found_grp = 0; found_key = 0 }
    /^\[.*\]$/ {
      if (in_grp && !found_key) {
        print key "=" val
        found_key = 1
      }
      if ($0 == "[" grp "]") {
        in_grp = 1
        found_grp = 1
      } else {
        in_grp = 0
      }
      print $0
      next
    }
    {
      if (in_grp && index($0, key "=") == 1) {
        if (!found_key) {
          print key "=" val
          found_key = 1
        }
        next
      }
      print $0
    }
    END {
      if (!found_grp) {
        print ""
        print "[" grp "]"
        print key "=" val
      } else if (in_grp && !found_key) {
        print key "=" val
      }
    }
  ' "$_file" > "$_tmp" && mv "$_tmp" "$_file"
}

APPLY_V1=0
if [ ! -f "$MARKER_V1" ] || [ "$FORCE" -eq 1 ]; then
  APPLY_V1=1
fi

TIMESTAMP=$(date -u +%Y%m%dT%H%M%SZ)
if [ "$APPLY_V1" -eq 1 ]; then
  BACKUP_DIR="$BACKUP_BASE/branding-v1-$TIMESTAMP"
else
  BACKUP_DIR="$BACKUP_BASE/branding-v2-$TIMESTAMP"
fi

# Step 1: Backup existing user config files before modifying
if [ "$DRY_RUN" -eq 1 ]; then
  log_info "[dry-run] Would back up existing configs in $CONFIG_DIR to $BACKUP_DIR"
else
  mkdir -p "$BACKUP_DIR" "$CONFIG_DIR" "$STATE_DIR" "$KONSOLE_DIR"
  for f in kdeglobals kcminputrc kwinrc plasmarc ksplashrc kscreenlockerrc konsolerc plasma-org.kde.plasma.desktop-appletsrc; do
    if [ -f "$CONFIG_DIR/$f" ]; then
      cp -p "$CONFIG_DIR/$f" "$BACKUP_DIR/$f"
    fi
  done
  if [ "$APPLY_V1" -eq 1 ]; then
    printf '%s\n' "$BACKUP_DIR" > "$LATEST_PTR_V1"
  fi
  printf '%s\n' "$BACKUP_DIR" > "$LATEST_PTR_V2"
fi

if [ "$APPLY_V1" -eq 1 ]; then
  log_info "Applying KDE Plasma $PLASMA_MAJOR branding (v1 + v2) for $CANONICAL_PROFILE (requested: $PROFILE_ARG)"

  # Step 2: Core KDE globals, icons, cursor, plasma theme
  ini_set "$CONFIG_DIR/kdeglobals" "KDE" "LookAndFeelPackage" "$LOOK_AND_FEEL"
  ini_set "$CONFIG_DIR/kdeglobals" "General" "ColorScheme" "$COLOR_SCHEME"
  ini_set "$CONFIG_DIR/kdeglobals" "General" "font" "$FONT_GENERAL"
  ini_set "$CONFIG_DIR/kdeglobals" "General" "fixed" "$FONT_FIXED"
  ini_set "$CONFIG_DIR/kdeglobals" "Icons" "Theme" "$ICON_THEME"

  ini_set "$CONFIG_DIR/kcminputrc" "Mouse" "cursorTheme" "$CURSOR_THEME"
  ini_set "$CONFIG_DIR/kcminputrc" "Mouse" "cursorSize" "$CURSOR_SIZE"

  ini_set "$CONFIG_DIR/plasmarc" "Theme" "name" "$PLASMA_THEME"

  # Step 3: KWin decoration (Plasma 5 vs Plasma 6 key compatibility)
  if [ "$PLASMA_MAJOR" -eq 5 ]; then
    ini_set "$CONFIG_DIR/kwinrc" "org.kde.kdecoration2" "library" "org.kde.breeze"
  else
    ini_set "$CONFIG_DIR/kwinrc" "org.kde.kdecoration2" "library" "org.kde.breeze"
    ini_set "$CONFIG_DIR/kwinrc" "org.kde.kdecoration2" "theme" "Breeze"
  fi

  # Step 4: Konsole terminal profile
  ini_set "$CONFIG_DIR/konsolerc" "Desktop Entry" "DefaultProfile" "${TERMINAL_PROFILE}.profile"
  KONSOLE_PROFILE_FILE="$KONSOLE_DIR/${TERMINAL_PROFILE}.profile"
  if [ "$DRY_RUN" -eq 1 ]; then
    log_info "[dry-run] Would write Konsole profile $KONSOLE_PROFILE_FILE"
  else
    if [ ! -f "$KONSOLE_PROFILE_FILE" ]; then
      cat > "$KONSOLE_PROFILE_FILE" <<EOF
[Appearance]
ColorScheme=Breeze
Font=${FONT_FIXED}

[General]
Name=${TERMINAL_PROFILE}
Parent=FALLBACK/
EOF
    fi
  fi

  # Step 5: Splash & Lockscreen (where supported)
  if [ "$SPLASH_SUPPORTED" -eq 1 ]; then
    ini_set "$CONFIG_DIR/ksplashrc" "KSplash" "Engine" "KSplashQML"
    ini_set "$CONFIG_DIR/ksplashrc" "KSplash" "Theme" "org.kde.breeze.desktop"
  fi

  if [ "$LOCKSCREEN_SUPPORTED" -eq 1 ]; then
    ini_set "$CONFIG_DIR/kscreenlockerrc" "Greeter" "WallpaperPlugin" "org.kde.image"
    ini_set "$CONFIG_DIR/kscreenlockerrc" "Greeter" "Theme" "org.kde.breeze.desktop"
  fi

  # Kickoff launcher metadata in appletsrc
  ini_set "$APPLETS_RC" "Containments][2][Applets][3][Configuration][General" "icon" "$LAUNCHER_ICON"
  ini_set "$APPLETS_RC" "Containments][2][Applets][3][Configuration][General" "menuLabel" "$LAUNCHER_TITLE"
else
  log_info "Retaining v1 branding ($MARKER_V1 exists); running v2 logo-wallpaper migration for $CANONICAL_PROFILE"
fi

# Step 6: v2 Distribution-Logo Wallpaper Migration (safe, multi-containment & custom-wallpaper-preserving)
WALLPAPER_ACTION="preserved_custom"
REPLACED_COUNT=0
PRESERVED_COUNT=0
ALREADY_SET_COUNT=0
PREV_WALLPAPER_SUMMARY=""
_norm_target=$(normalize_wallpaper_path "$WALLPAPER_PATH")
_wp_targets=$(list_desktop_wallpaper_targets)
_tab=$(printf '\t')

while IFS="$_tab" read -r _cid _grp _img; do
  [ -n "$_grp" ] || continue
  _norm_img=$(normalize_wallpaper_path "$_img")
  if [ "$_norm_img" = "$_norm_target" ]; then
    ALREADY_SET_COUNT=$((ALREADY_SET_COUNT + 1))
    log_info "Wallpaper already up to date ($_grp): '$_img'"
  elif is_known_or_empty_wallpaper "$_img"; then
    REPLACED_COUNT=$((REPLACED_COUNT + 1))
    if [ -z "$PREV_WALLPAPER_SUMMARY" ]; then
      PREV_WALLPAPER_SUMMARY="$_img"
    fi
    log_info "Updating wallpaper ($_grp): '${_img:-<empty>}' -> '$WALLPAPER_PATH'"
    ini_set "$APPLETS_RC" "$_grp" "Image" "$WALLPAPER_PATH"
    ini_set "$APPLETS_RC" "$_grp" "Color" "$FALLBACK_COLOR"
    ini_set "$APPLETS_RC" "$_grp" "FillMode" "2"
  else
    PRESERVED_COUNT=$((PRESERVED_COUNT + 1))
    if [ -z "$PREV_WALLPAPER_SUMMARY" ]; then
      PREV_WALLPAPER_SUMMARY="$_img"
    fi
    log_info "Preserving custom user wallpaper ($_grp): '$_img'"
  fi
done <<EOF
$_wp_targets
EOF

is_known_default_color_scheme() {
  _cs="$1"
  [ -n "$_cs" ] || return 0
  for _kcs in $KNOWN_DEFAULT_COLOR_SCHEMES; do
    if [ "$_cs" = "$_kcs" ]; then
      return 0
    fi
  done
  return 1
}

apply_color_scheme_sections_to_kdeglobals() {
  _scheme_file="$1"
  _kdeglobals="$2"
  [ -f "$_scheme_file" ] || return 0
  [ -f "$_kdeglobals" ] || : > "$_kdeglobals"
  awk '
    BEGIN { in_scheme = 1 }
    FNR == 1 && NR > 1 { in_scheme = 0 }
    in_scheme {
      if (/^\[/) {
        sec = substr($0, 2, length($0) - 2)
        keep_sec = (sec ~ /^ColorEffects:/ || sec ~ /^Colors:/ || sec == "WM")
        if (keep_sec) {
          seen_sec[sec] = 1
          sec_order[++n_sec] = sec
        }
        next
      }
      if (keep_sec && /=/) {
        sec_lines[sec] = sec_lines[sec] $0 "\n"
      }
      next
    }
    /^\[/ {
      cur = substr($0, 2, length($0) - 2)
      skip = (cur in seen_sec)
      if (!skip) print $0
      next
    }
    !skip { print $0 }
    END {
      for (i = 1; i <= n_sec; i++) {
        s = sec_order[i]
        print ""
        print "[" s "]"
        printf "%s", sec_lines[s]
      }
    }
  ' "$_scheme_file" "$_kdeglobals" > "${_kdeglobals}.tmp.$$" && mv "${_kdeglobals}.tmp.$$" "$_kdeglobals"
}

apply_distro_kde_theme() {
  THEME_ACTION="skipped"
  if [ -f "$MARKER_THEME_V1" ] && [ "$FORCE" -eq 0 ]; then
    THEME_ACTION="already_applied"
    return 0
  fi

  _sys_scheme="/usr/share/color-schemes/${COLOR_SCHEME}.colors"
  _user_scheme="$COLOR_SCHEMES_DIR/${COLOR_SCHEME}.colors"
  _sys_konsole="/usr/share/konsole/${KONSOLE_SCHEME}.colorscheme"
  _user_konsole="$KONSOLE_DIR/${KONSOLE_SCHEME}.colorscheme"

  if [ "$DRY_RUN" -eq 1 ]; then
    log_info "[dry-run] Would install color scheme ${COLOR_SCHEME}.colors and Konsole palette ${KONSOLE_SCHEME}.colorscheme"
  else
    mkdir -p "$COLOR_SCHEMES_DIR" "$KONSOLE_DIR"
    [ -f "$_sys_scheme" ] && cp -f "$_sys_scheme" "$_user_scheme"
    [ -f "$_sys_konsole" ] && cp -f "$_sys_konsole" "$_user_konsole"
  fi

  _cur_cs=$(ini_get_awk "$CONFIG_DIR/kdeglobals" "General" "ColorScheme")
  if ! is_known_default_color_scheme "$_cur_cs"; then
    THEME_ACTION="preserved_custom"
    log_info "Preserving custom user KDE ColorScheme: '$_cur_cs'"
  else
    THEME_ACTION="applied"
    ini_set "$CONFIG_DIR/kdeglobals" "General" "ColorScheme" "$COLOR_SCHEME"
    ini_set "$CONFIG_DIR/kdeglobals" "General" "AccentColor" "$ACCENT_RGB"
    if [ "$DRY_RUN" -eq 1 ]; then
      log_info "[dry-run] Would merge [Colors:*] and [WM] from ${COLOR_SCHEME}.colors into $CONFIG_DIR/kdeglobals"
    else
      _src_scheme="$_user_scheme"
      [ -f "$_src_scheme" ] || _src_scheme="$_sys_scheme"
      apply_color_scheme_sections_to_kdeglobals "$_src_scheme" "$CONFIG_DIR/kdeglobals"
    fi

    if [ -n "${WAYLAND_DISPLAY:-}${DISPLAY:-}" ] && command -v plasma-apply-colorscheme >/dev/null 2>&1; then
      if [ "$DRY_RUN" -eq 1 ]; then
        log_info "[dry-run] plasma-apply-colorscheme $COLOR_SCHEME"
      else
        plasma-apply-colorscheme "$COLOR_SCHEME" >/dev/null 2>&1 || true
      fi
    fi
  fi

  ini_set "$CONFIG_DIR/konsolerc" "Desktop Entry" "DefaultProfile" "${TERMINAL_PROFILE}.profile"
  _kp_file="$KONSOLE_DIR/${TERMINAL_PROFILE}.profile"
  if [ "$DRY_RUN" -eq 1 ]; then
    log_info "[dry-run] Would set Konsole profile $_kp_file ColorScheme=$KONSOLE_SCHEME"
  else
    if [ ! -f "$_kp_file" ]; then
      cat > "$_kp_file" <<EOF
[Appearance]
ColorScheme=${KONSOLE_SCHEME}
Font=${FONT_FIXED}

[General]
Name=${TERMINAL_PROFILE}
Parent=FALLBACK/
EOF
    else
      ini_set "$_kp_file" "Appearance" "ColorScheme" "$KONSOLE_SCHEME"
    fi
  fi

  if [ "$DRY_RUN" -eq 0 ]; then
    cat > "$MARKER_THEME_V1" <<EOF
profile=${CANONICAL_PROFILE}
plasma_major=${PLASMA_MAJOR}
color_scheme=${COLOR_SCHEME}
accent_rgb=${ACCENT_RGB}
konsole_scheme=${KONSOLE_SCHEME}
theme_action=${THEME_ACTION}
applied_at=${TIMESTAMP}
backup_dir=${BACKUP_DIR}
EOF
  else
    log_info "[dry-run] Would write marker $MARKER_THEME_V1 (theme_action=$THEME_ACTION)"
  fi
}

if [ "$REPLACED_COUNT" -gt 0 ]; then
  WALLPAPER_ACTION="replaced"
  if [ "$LOCKSCREEN_SUPPORTED" -eq 1 ]; then
    ini_set "$CONFIG_DIR/kscreenlockerrc" "Greeter][Wallpaper][org.kde.image][General" "Image" "$WALLPAPER_PATH"
  fi
  apply_live_wallpaper "$WALLPAPER_PATH"
elif [ "$ALREADY_SET_COUNT" -gt 0 ] && [ "$PRESERVED_COUNT" -eq 0 ]; then
  WALLPAPER_ACTION="already_applied"
  if [ "$PLASMA_MAJOR" -ne 5 ] && { [ "$FORCE" -eq 1 ] || [ ! -f "$MARKER_V2" ]; }; then
    apply_live_wallpaper "$WALLPAPER_PATH"
  fi
fi

apply_distro_kde_theme

# Step 7: Write idempotent state markers
if [ "$DRY_RUN" -eq 1 ]; then
  if [ "$APPLY_V1" -eq 1 ]; then
    log_info "[dry-run] Would write marker $MARKER_V1"
  fi
  log_info "[dry-run] Would write marker $MARKER_V2 (wallpaper_action=$WALLPAPER_ACTION)"
else
  if [ "$APPLY_V1" -eq 1 ]; then
    cat > "$MARKER_V1" <<EOF
profile=${CANONICAL_PROFILE}
alias_used=${PROFILE_ARG}
plasma_major=${PLASMA_MAJOR}
applied_at=${TIMESTAMP}
backup_dir=${BACKUP_DIR}
EOF
  fi
  cat > "$MARKER_V2" <<EOF
profile=${CANONICAL_PROFILE}
alias_used=${PROFILE_ARG}
plasma_major=${PLASMA_MAJOR}
wallpaper_action=${WALLPAPER_ACTION}
previous_wallpaper=${PREV_WALLPAPER_SUMMARY}
new_wallpaper=${WALLPAPER_PATH}
applied_at=${TIMESTAMP}
backup_dir=${BACKUP_DIR}
EOF
fi

log_info "Branding applied successfully (v2 wallpaper_action=$WALLPAPER_ACTION)."
