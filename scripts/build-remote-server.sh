#!/usr/bin/env bash
# Bundles the WSL/SSH server's JavaScript from patched VS Code source, to be appended to the
# stock VSCodium server tarballs. Their Node and native modules stay as they are.
#
# usage: build-remote-server.sh <vscodium-src> <vscodium-tag> <work-dir>
#   result: <work-dir>/out, which replaces the files in the server's out/
set -euo pipefail

if [ $# -ne 3 ]; then
  echo "usage: $0 <vscodium-src> <vscodium-tag> <work-dir>" >&2
  exit 2
fi
repo=$(cd "$(dirname "$0")/.." && pwd)
vscodium=$(cd "$1" && pwd)
tag=$2
mkdir -p "$3"
work=$(cd "$3" && pwd)
src="$work/src"
stock="$work/stock"
mkdir -p "$stock"

ms_tag=$(cd "$vscodium" && node -p "require('./upstream/stable.json').tag")
git clone -q -c core.autocrlf=false -c core.longpaths=true --depth=1 --branch "$ms_tag" \
  https://github.com/microsoft/vscode "$src"

# The bundle builds product settings in (commit, server names, gallery), and the client's
# handshake needs the stock server's. Both architectures share them.
curl -fsSL -o "$stock/reh.tar.gz" \
  "https://github.com/VSCodium/vscodium/releases/download/$tag/vscodium-reh-linux-x64-$tag.tar.gz"
tar -xzf "$stock/reh.tar.gz" -C "$stock" ./product.json ./package.json ./out

cd "$src"
node "$repo/scripts/apply-vscodium-actions.mjs" "$vscodium/patches" "$src"

# The patch set of a Linux server: not patches/linux/client. The placeholders get VSCodium's
# values, because the server under this code is VSCodium's.
for p in "$vscodium"/patches/*.patch "$vscodium"/patches/linux/*.patch "$repo"/patches/*.patch; do
  echo "Applying: $(basename "$p")"
  sed -e 's/\r$//' \
      -e 's|!!APP_NAME!!|VSCodium|g' -e 's|!!APP_NAME_LC!!|vscodium|g' \
      -e 's|!!ASSETS_REPOSITORY!!|VSCodium/vscodium|g' -e 's|!!BINARY_NAME!!|codium|g' \
      -e 's|!!GH_REPO_PATH!!|VSCodium/vscodium|g' -e 's|!!GLOBAL_DIRNAME!!|vscodium|g' \
      -e 's|!!ORG_NAME!!|VSCodium|g' -e "s|!!RELEASE_VERSION!!|$tag|g" \
      -e 's|!!TUNNEL_APP_NAME!!|codium-tunnel|g' "$p" |
    git apply --ignore-whitespace - || { echo "::error::$(basename "$p") does not apply to the server source"; exit 1; }
done

cp "$stock/product.json" product.json
node -e "
const fs = require('fs');
const pkg = require('./package.json');
pkg.version = require(process.argv[1]).version;
fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2));
" "$stock/package.json"

# Bundling needs no native module, so no install script has to run.
npm ci --ignore-scripts --no-audit --fund=false
npm ci --ignore-scripts --no-audit --fund=false --prefix build

BUILD_SOURCEVERSION=$(node -p "require('./product.json').commit")
export BUILD_SOURCEVERSION
# The flags of the gulp task that bundles VSCodium's minified server
node build/next/index.ts bundle --target server --minify --mangle-privates --nls --out out-server

mkdir -p "$work/out"
cp -r out-server/. "$work/out/"
# The stock tarball ships no source maps and keeps its own build date
find "$work/out" -name '*.map' -delete
rm -f "$work/out/date"

# A stock file the bundle lacks would stay unpatched, and may no longer fit its neighbours
missing=$(cd "$stock/out" && find . -type f ! -name date | while read -r f; do
  [ -f "$work/out/$f" ] || echo "$f"
done)
if [ -n "$missing" ]; then
  echo "::error::The server bundle lacks files of the stock server:"
  echo "$missing"
  exit 1
fi
echo "Server JavaScript in $work/out"
