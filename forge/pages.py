#!/usr/bin/env python3
"""Construire l’édition GitHub Pages à partir des fichiers suivis dans la révision courante.

Ne modifie aucune branche et ne publie rien. Exécuter depuis un clone complet du dépôt.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

import fiches
import archive

LIMITE = 975_000_000
ORIGINE = "https://raw.githubusercontent.com/Connected-Mate/tgv-3d/"
FICHIERS = {"index.html", "README.md", "sitemap.xml", "LICENSE", "LICENCES.md"}


def git(racine, *args):
    return subprocess.check_output(["git", *args], cwd=racine)


def gerer_vues(collection):
    """Laisser auprès du modèle les vignettes HD et ses images de secours."""
    if set(collection) != set(fiches.ORDRE):
        raise ValueError("Nombre de rames incorrect")
    locaux, distants = set(), set()
    for i, rame in collection.items():
        vues = rame["images"]
        if len(vues) != 74 or rame["id"] != i:
            raise ValueError("Photothèque incomplète pour " + i)
        for v in vues:
            nom = v["file"]
            if not re.fullmatch(i + r"-studio-[a-z0-9-]+", nom):
                raise ValueError("Nom d’image incorrect")
            locaux.add("planches/" + nom + "-mini.webp")
            groupe = locaux if v["cle"] == "motrice" else distants
            for suffixe in ("", "-tel"):
                groupe.add(f"planches/{nom}{suffixe}.webp")
        locaux.update((f"planches/{i}-raccord.png", f"planches/{i}-longueur.webp"))
    if locaux & distants or len(locaux | distants) != 1120:
        raise ValueError("Planches dupliquées")
    return locaux, distants


def adapter_html(nom, html, revision):
    if not re.fullmatch(r"[a-f0-9]{40}", revision):
        raise ValueError("Révision Git invalide")
    if nom == "index.html":
        if html.count('<html lang="fr">') != 1 or 'data-revision=' in html:
            raise ValueError("Entrée de la vitrine inattendue")
        return html.replace('<html lang="fr">', f'<html lang="fr" data-revision="{revision}">')
    if nom.startswith("rames/tgv-"):
        base = ORIGINE + revision + "/"
        html, n = re.subn(r'href="\.\./\.\./((?:usdz|blender)/[a-z]+\.(?:usdz|blend))" download',
                          lambda m: f'href="{base}{m[1]}" target="_blank" rel="noopener"', html)
        if n != 2:
            raise ValueError("Liens de téléchargement incomplets dans " + nom)
        return html.replace(fiches.GIT + "/raw/refs/heads/main/", base)
    return html


def choisir(noms, collection):
    locaux, distants = gerer_vues(collection)
    if not (locaux | distants | FICHIERS | archive.PAGES) <= noms:
        raise ValueError("Les fichiers de consultation doivent être présents dans Git")
    return {f for f in noms if f.startswith(("vitrine/", "glb/")) or f in FICHIERS
            or f in locaux or (f in archive.PAGES and f != "rames/textes.json")}


def preparer(racine, sortie):
    racine = racine.resolve(strict=True)
    sortie = sortie.absolute()
    if os.path.lexists(sortie) or sortie.resolve().is_relative_to(racine):
        raise ValueError("Choisir un nouveau répertoire à l’extérieur du dépôt")
    if Path(git(racine, "rev-parse", "--show-toplevel").decode().strip()).resolve() != racine:
        raise ValueError("Lancer la commande depuis la collection")
    revision = git(racine, "rev-parse", "HEAD").decode().strip()
    if git(racine, "status", "--porcelain", "--untracked-files=normal"):
        raise ValueError("Publier une révision enregistrée et propre")
    contenu = {}
    for ligne in git(racine, "ls-tree", "-r", "-z", revision).decode().split("\0"):
        if not ligne:
            continue
        meta, nom = ligne.split("\t", 1)
        mode, genre, empreinte = meta.split()
        if mode not in ("100644", "100755") or genre != "blob":
            raise ValueError("Lien ou sous-module refusé")
        contenu[nom] = empreinte
    for nom, texte in fiches.produire():
        if (racine/nom).read_text(encoding="utf-8") != texte:
            raise ValueError("Relancer forge/fiches.py et enregistrer les changements")
    for nom in fiches.ORDRE:
        if f"glb/{nom}.glb" not in contenu:
            raise ValueError("Maquette absente")
    collection = json.loads((racine/"vitrine/collection.json").read_bytes())
    inclus = choisir(set(contenu), collection)
    inventaire = json.loads((racine/"vitrine/fichiers.json").read_bytes())
    if not all(nom in contenu for nom, infos in inventaire.items() if not infos['publication']):
        raise ValueError("Un modèle de la collection est absent de la révision")
    if len([n for n in inclus if n.startswith("glb/")]) != 43:
        raise ValueError("Les 43 GLB sont nécessaires")
    total = 0
    with tempfile.TemporaryDirectory(dir=sortie.parent) as tmp:
        depot = Path(tmp)/"site"
        depot.mkdir()
        (depot/".nojekyll").touch()
        for nom in sorted(inclus):
            archive.autoriser(nom)
            source, cible = racine/nom, depot/nom
            if source.resolve() != source or not source.is_file():
                raise ValueError("Support inattendu " + nom)
            cible.parent.mkdir(parents=True, exist_ok=True)
            data = source.read_bytes()
            identifiant = hashlib.sha1(f"blob {len(data)}\0".encode())
            identifiant.update(data)
            if identifiant.hexdigest() != contenu[nom]:
                raise ValueError("Le contenu diffère du commit " + nom)
            if nom in inventaire and hashlib.sha256(data).hexdigest() != inventaire[nom]['sha256']:
                raise ValueError("Le fichier ne correspond pas à l’inventaire " + nom)
            if nom.endswith(".html"):
                data = adapter_html(nom, data.decode(), revision).encode()
            total += len(data)
            if total > LIMITE:
                raise ValueError("Volume trop important pour GitHub Pages")
            cible.write_bytes(data)
        if os.path.lexists(sortie) or git(racine, "rev-parse", "HEAD").decode().strip() != revision:
            raise ValueError("Le dépôt a changé pendant la préparation")
        depot.rename(sortie)
    print(f"{revision} · {len(inclus)+1} fichiers · {total:,} octets")
    return revision


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("sortie", type=Path)
    preparer(fiches.RACINE, cli.parse_args().sortie)
