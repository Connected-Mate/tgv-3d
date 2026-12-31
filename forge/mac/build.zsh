#!/bin/zsh
# Depuis le dépôt : zsh forge/mac/build.zsh [dossier-de-destination]
set -euo pipefail
umask 077
if (( $# > 1 )); then
  print -u2 'Usage : zsh forge/mac/build.zsh [dossier-de-destination]'
  exit 64
fi
src=${0:A:h}
repo=${src:h:h}
out=${1:-$repo}
out=${out:a}
name='Collection TGV.app'
mkdir -p "$out"
if [[ -e "$out/$name" || -L "$out/$name" ]]; then
  print -u2 "Le lanceur existe déjà dans $out. Choisissez un dossier vide pour le reconstruire."
  exit 73
fi
tmp=$(mktemp -d "$out/.assemblage.XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
cd "$src"
export TMPDIR="$tmp/" CLANG_MODULE_CACHE_PATH="$tmp/modules"
app="$tmp/$name"
mkdir -p "$app/Contents/"{MacOS,Resources} "$tmp/Train.iconset"
cp Info.plist "$app/Contents/"
cp veille.mjs "$repo/servir.mjs" "$app/Contents/Resources/"
plutil -lint "$app/Contents/Info.plist"
target="$(uname -m)-apple-macosx13.0"
swiftc -target "$target" -parse-as-library -O -o "$app/Contents/MacOS/Collection" Lanceur.swift
swiftc -target "$target" -o "$tmp/dessiner" Icone.swift
"$tmp/dessiner" "$tmp/Train.iconset"
iconutil -c icns "$tmp/Train.iconset" -o "$app/Contents/Resources/Train.icns"
codesign --force --sign - --timestamp=none "$app"
codesign --verify --strict --verbose=2 "$app"
mv -n "$app" "$out/"
[[ ! -d "$app" ]] || exit 73
print -r -- "$out/$name"
