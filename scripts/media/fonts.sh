#!/bin/sh
# Installs the fonts used by the screenshots and points fontconfig at them.
# Usage: sh scripts/media/fonts.sh
set -eu

FONT_DIR="${HOME}/.local/share/fonts"
CONF_DIR="${HOME}/.config/fontconfig"
mkdir -p "$FONT_DIR" "$CONF_DIR"

fetch() {
  url="$1"
  dest="$FONT_DIR/$2"
  if [ -s "$dest" ]; then
    return 0
  fi
  echo "fonts: downloading $2"
  curl -fsSL --retry 3 --max-time 120 "$url" -o "$dest" || {
    rm -f "$dest"
    echo "fonts: could not download $2 (continuing with fallback fonts)" >&2
    return 0
  }
}

fetch "https://raw.githubusercontent.com/google/fonts/main/ofl/inter/Inter%5Bopsz%2Cwght%5D.ttf" "Inter.ttf"
fetch "https://raw.githubusercontent.com/google/fonts/main/ofl/jetbrainsmono/JetBrainsMono%5Bwght%5D.ttf" "JetBrainsMono.ttf"
fetch "https://raw.githubusercontent.com/google/fonts/main/ofl/spacegrotesk/SpaceGrotesk%5Bwght%5D.ttf" "SpaceGrotesk.ttf"

cat > "$CONF_DIR/fonts.conf" <<'EOF'
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <alias><family>sans-serif</family><prefer><family>Inter</family><family>DejaVu Sans</family></prefer></alias>
  <alias><family>monospace</family><prefer><family>JetBrains Mono</family><family>DejaVu Sans Mono</family></prefer></alias>
</fontconfig>
EOF

if command -v fc-cache >/dev/null 2>&1; then
  fc-cache -f "$FONT_DIR" >/dev/null 2>&1 || true
  echo "fonts: installed in $FONT_DIR"
else
  echo "fonts: fc-cache not found; skipped cache refresh" >&2
fi
