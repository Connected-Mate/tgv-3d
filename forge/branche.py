#!/usr/bin/env python3
"""Créer un commit local pour GitHub Pages sans changer de branche ni pousser."""

from __future__ import annotations

import argparse
from hashlib import sha1
import os
from pathlib import Path
import re
import subprocess
import tempfile

import pages


def identifiant(fichier):
    empreinte = sha1()
    empreinte.update(f"blob {fichier.stat().st_size}\0".encode())
    with fichier.open('rb') as flux:
        for paquet in iter(lambda: flux.read(1024 * 1024), b''):
            empreinte.update(paquet)
    return empreinte.hexdigest()


def correspondance(dossier):
    attendus = {}
    for p in dossier.rglob('*'):
        if p.is_symlink() or p.resolve() != p:
            raise ValueError(f'Lien inattendu · {p.name}')
        if p.is_file():
            nom = p.relative_to(dossier).as_posix()
            if nom != '.nojekyll':
                pages.archive.autoriser(nom)
            attendus[nom] = identifiant(p)
    if '.nojekyll' not in attendus or 'index.html' not in attendus:
        raise ValueError('Entrée de la vitrine absente')
    return attendus


def creer(racine, parent):
    racine = racine.resolve()
    def git(*args):
        return pages.git(racine, *args).decode().strip()

    if git('branch', '--show-current') != 'main':
        raise ValueError('Préparer la vitrine depuis la branche main')
    if parent and (not re.fullmatch('[0-9a-f]{40}', parent)
                   or git('cat-file', '-t', parent) != 'commit'
                   or '.nojekyll' not in git('ls-tree', '--name-only', parent).splitlines()):
        raise ValueError('Parent de publication invalide')
    base = git('rev-parse', 'HEAD')
    if git('rev-parse', 'refs/remotes/origin/main') != base:
        raise ValueError('Synchroniser main avec le dépôt public avant de préparer la vitrine')
    if parent and git('rev-parse', 'refs/remotes/origin/gh-pages') != parent:
        raise ValueError('Vérifier la révision de la dernière publication')
    if not parent and git('branch', '-r', '--list', 'origin/gh-pages'):
        raise ValueError('La branche existe déjà. Préciser son dernier commit avec --parent')
    with tempfile.TemporaryDirectory() as temporaire:
        dossier = Path(temporaire).resolve() / 'site'
        revision = pages.preparer(racine, dossier)
        if revision != base:
            raise ValueError('La révision a changé pendant la préparation')
        attendus = correspondance(dossier)
        index = dossier.parent / 'index'
        env = dict(os.environ, GIT_INDEX_FILE=str(index))
        def temporaire_git(*args):
            commande = ['git', '--git-dir='+git('rev-parse', '--absolute-git-dir'),
                        '--work-tree='+str(dossier), *args]
            return subprocess.check_output(commande, cwd=dossier, env=env).decode().strip()

        temporaire_git('read-tree', '--empty')
        temporaire_git('add', '-f', '-A', '--', '.')
        arbre = temporaire_git('write-tree')
        obtenus = {}
        for ligne in pages.git(racine, 'ls-tree', '-r', '-z', arbre).decode().split('\0'):
            if not ligne:
                continue
            meta, nom = ligne.split('\t', 1)
            mode, genre, empreinte = meta.split()
            if mode != '100644' or genre != 'blob':
                raise ValueError(f'Mode Git inattendu · {nom}')
            obtenus[nom] = empreinte
        if obtenus != attendus:
            raise ValueError('Les objets Git ne correspondent pas aux fichiers vérifiés')
        if git('rev-parse', 'HEAD') != base or git('status', '--porcelain'):
            raise ValueError('Le dépôt a changé avant la création du commit')
        if parent and git('rev-parse', parent + '^{tree}') == arbre:
            return parent
        options = ['-p', parent] if parent else []
        return git('commit-tree', arbre, *options, '-m', 'Publier TGV 3D · ' + base[:12])


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--parent', help='Dernier commit de la branche gh-pages avant cette publication')
    options = cli.parse_args()
    print(creer(pages.fiches.RACINE, options.parent))
