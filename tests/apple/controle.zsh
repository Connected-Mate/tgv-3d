#!/bin/zsh -f
set -euo pipefail
umask 077

usage() {
    print -r -- 'zsh -f tests/apple/controle.zsh [usdz] [dossier-neuf] [tout|salon|nez|portes|comparaison|historique]'
}
fail() {
    print -ru2 -- "$1"
    exit 2
}

if [[ ${1:-} == --help || ${1:-} == -h ]]; then
    usage
    exit 0
fi
if (( $# > 3 )); then
    usage >&2
    exit 2
fi
scripts=${0:A:h}
src=${1:-usdz}
out=${2:-controle-apple}
lot=${3:-tout}
src=${src:A}
out=${out:a}

typeset -a models
case "$lot" in
    tout) models=(atlantique m atlantique-fauteuil-1 atlantique-salon-1) ;;
    salon) models=(atlantique-fauteuil-1 atlantique-salon-1) ;;
    portes|nez) models=(atlantique m) ;;
    historique) models=(patrick argent) ;;
    comparaison) models=(atlantique) ;;
    *) usage >&2; fail "Lot inconnu — $lot" ;;
esac
for model in "${models[@]}"; do
    file="$src/$model.usdz"
    [[ -f "$file" && -r "$file" && -s "$file" ]] || fail "Modèle absent, vide ou illisible — $file"
done
if [[ "$lot" == tout || "$lot" == salon || "$lot" == comparaison ]]; then
    storm=/usr/bin/usdrecord
    if [[ ! -x "$storm" ]]; then
        storm="$(/usr/bin/xcrun --find usdrecord)" || fail "usdrecord requis pour le lot $lot"
    fi
fi

# Créer le dossier en une seule opération pour ne jamais écraser une sortie.
mkdir "$out" || fail "Choisir un nouveau dossier dans un répertoire existant"
tmp="$(mktemp -d "$out/.travail.XXXXXXXX")"
trap '[[ "$tmp" == "$out"/.travail.???????? ]] && /bin/rm -rf "$tmp"' EXIT
export TMPDIR="$tmp/"
for bin in Rendu Planche Validation; do
    if [[ "$bin" == Validation && "$lot" != tout && "$lot" != portes && "$lot" != historique ]]; then
        continue
    fi
    /usr/bin/swiftc -j 1 -module-cache-path "$tmp/cache" "$scripts/$bin.swift" -o "$tmp/$bin"
done

if [[ "$lot" == tout || "$lot" == salon ]]; then
    "$tmp/Rendu" "$src/atlantique-fauteuil-1.usdz" "$tmp/assise.png" 640 640 0 1.6 1.05 1.13 -.12 .58 0 41
    "$storm" --sessionLayer "$scripts/fauteuil.usda" --camera /Vue -w 640 "$src/atlantique-fauteuil-1.usdz" "$tmp/assise-storm.png"
    "$tmp/Planche" "$out/assise.png" 2 'Atlantique    /    Storm' "$tmp/assise-storm.png" 'Atlantique    /    SceneKit' "$tmp/assise.png"
    "$tmp/Rendu" "$src/atlantique-salon-1.usdz" "$out/salon.png" 960 600 0 -4.7 1.4 0 0 1.05 0 69
fi
if [[ "$lot" == tout || "$lot" == nez || "$lot" == historique ]]; then
    typeset -a nez
    if [[ "$lot" == historique ]]; then
        nez=(patrick argent)
    else
        nez=(atlantique m)
    fi
    for serie in "${nez[@]}"; do
        "$tmp/Rendu" "$src/$serie.usdz" "$tmp/$serie.png" 1056 576 0 -5.8 3.8 9 5.2 1.85 0 27
    done
    if [[ "$lot" == historique ]]; then
        "$tmp/Planche" "$out/nez.png" 1 'Sud-Est 01    /    SceneKit' "$tmp/patrick.png" 'Atlantique 361    /    SceneKit' "$tmp/argent.png"
    else
        "$tmp/Planche" "$out/nez.png" 1 'Atlantique 361    /    SceneKit' "$tmp/atlantique.png" 'M 1005    /    SceneKit' "$tmp/m.png"
    fi
fi
rendre_porte() {
    local serie=$1 cote=$2 t=$3 signe=''
    local image="$tmp/$serie-$cote-$t.png"
    if [[ "$cote" == D ]]; then signe=-; fi
    if [[ "$serie" == patrick ]]; then
        "$tmp/Rendu" "$src/patrick.usdz" "$image" 800 608 "$t" 27.13 2.24 "${signe}5.98" 28.10 1.83 "${signe}1.49" 42
    elif [[ "$serie" == argent ]]; then
        "$tmp/Rendu" "$src/argent.usdz" "$image" 800 608 "$t" 27.21 2.24 "${signe}5.98" 28.18 1.83 "${signe}1.49" 42
    elif [[ "$serie" == bar || "$serie" == *-bar ]]; then
        local rame=atlantique
        if [[ "$serie" != bar ]]; then rame=${serie%-bar}; fi
        "$tmp/Rendu" "$src/$rame.usdz" "$image" 800 608 "$t" 96.195 2.24 "${signe}5.98" 97.165 1.83 "${signe}1.49" 42
    elif [[ "$serie" == atlantique ]]; then
        "$tmp/Rendu" "$src/$serie.usdz" "$image" 800 608 "$t" 27.65 2.24 "${signe}5.98" 28.62 1.83 "${signe}1.49" 42
    else
        "$tmp/Rendu" "$src/$serie.usdz" "$image" 800 608 "$t" 34.37 2.11 "${signe}6.05" 35.40 1.65 "${signe}1.49" 43
    fi
}

if [[ "$lot" == tout || "$lot" == portes || "$lot" == historique ]]; then
    typeset -A nom flanc
    typeset -a series
    if [[ "$lot" == historique ]]; then
        series=(patrick argent patrick-bar argent-bar)
        nom=(patrick 'Sud-Est 01' argent 'Atlantique 361' patrick-bar 'Sud-Est 01 · Bar' argent-bar 'Atlantique 361 · Bar')
    else
        series=(atlantique m bar)
        nom=(atlantique 'Atlantique 361' m 'M 1005' bar 'Atlantique 361 · Bar')
    fi
    flanc=(G 'Gauche (+Z)' D 'Droite (−Z)')
    typeset -a vues instants
    instants=(0 3 6 9 12)
    for t in "${instants[@]}"; do
        for serie in "${series[@]}"; do
            for cote in G D; do
                rendre_porte "$serie" "$cote" "$t"
                vues+=("$t s    /    ${nom[$serie]}    /    ${flanc[$cote]}" "$tmp/$serie-$cote-$t.png")
            done
        done
    done
    "$tmp/Planche" "$out/portes.png" "$((2*${#series[@]}))" "${vues[@]}"
    erreurs=0
    for serie in "${series[@]}"; do
        for cote in G D; do
            "$tmp/Validation" "${nom[$serie]}" "$cote" "$tmp/$serie-$cote-"{0,3,6,9,12}.png || erreurs=1
        done
    done
    if (( erreurs )); then
        print -ru2 -- "Échec de l’alternance des portes — voir $out/portes.png"
        exit 1
    fi
fi
if [[ "$lot" == tout || "$lot" == comparaison ]]; then
    if [[ "$lot" == comparaison ]]; then rendre_porte atlantique G 0; fi
    "$storm" --sessionLayer "$scripts/porte.usda" --camera /Vue -w 800 "$src/atlantique.usdz" "$tmp/porte-storm.png"
    "$tmp/Planche" "$out/comparaison.png" 2 'Atlantique    /    Storm' "$tmp/porte-storm.png" 'Atlantique    /    SceneKit' "$tmp/atlantique-G-0.png"
fi
print -r -- "Images à examiner dans $out"
