#!/usr/bin/env python3
"""Rendre les 36 modèles USDZ intérieurs depuis les points de vue du site."""
import argparse
import json
import math
from pathlib import Path
import re
import struct
import subprocess
import tempfile

ICI = Path(__file__).resolve().parent
RACINE = ICI.parents[1]


def valider_chemin(cle):
    if not re.fullmatch(r'(?:m|duplex|oceane|reseau|atlantique)-(?:salon-(?:bas-)?[12]|fauteuil-[12]|bar|poste)', cle):
        raise ValueError(f'Intérieur inconnu — {cle}')
    source = RACINE / 'usdz' / (cle + '.usdz')
    if source.is_symlink() or not source.is_file():
        raise ValueError(f'USDZ absent — {cle}')
    return source


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('sortie', type=Path, help='Nouveau dossier à créer hors du dépôt')
    p.add_argument('--toutes-les-vues', action='store_true', help='Essayer les 231 cadrages')
    args = p.parse_args()
    dossier = args.sortie.resolve()
    if dossier.is_relative_to(RACINE):
        p.error('Choisir un nouveau répertoire en dehors du dépôt.')
    vues = json.loads((RACINE / 'vitrine' / 'objectifs.json').read_text(encoding='utf-8'))
    if len(vues) != 36 or sum(map(len, vues.values())) != 231:
        p.error('Vérifier que les vues correspondent à cette édition.')
    selections = {}
    for cle, angles in sorted(vues.items()):
        source = valider_chemin(cle)
        choix = 0
        if '-salon-' in cle:
            choix = 6 if cle.startswith('oceane-') else 7 if cle.endswith('-1') else 1
        if cle.endswith('-bar'):
            choix = 2
        for i in range(len(angles)) if args.toutes_les_vues else [choix]:
            cadre = angles[i]
            valeurs = [*cadre['eye'], *cadre['target'], cadre['fov']]
            if len(valeurs) != 7 or not all(math.isfinite(x) for x in valeurs):
                raise ValueError('Vérifier la caméra de ' + cle)
            selections[dossier / f'{cle}-{i}.png'] = (source, *map(str, valeurs))
    dossier.mkdir(mode=0o700, parents=True, exist_ok=False)
    with tempfile.TemporaryDirectory(prefix='tgv-scenekit-') as tmp:
        programme = Path(tmp) / 'Rendu'
        subprocess.run(['/usr/bin/swiftc', '-j', '1', '-module-cache-path', Path(tmp) / 'modules',
                        ICI / 'Rendu.swift', '-o', programme], check=True)
        for dest, (src, *cadre) in selections.items():
            subprocess.run([programme, src, dest, '960', '600', '0', *cadre], check=True)
            with dest.open('rb') as f:
                entete = f.read(24)
            if (entete[:8] != b'\x89PNG\r\n\x1a\n' or
                    struct.unpack('>II', entete[16:]) != (960, 600)):
                raise ValueError('Épreuve incomplète — ' + dest.name)
    print(f'{len(selections)} vues et {len(vues)} maquettes chargées dans SceneKit')


if __name__ == '__main__':
    main()
