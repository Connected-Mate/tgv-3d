#!/usr/bin/env python3
"""Construire l’édition GitHub Pages à partir des fichiers suivis dans la révision courante.

Ne modifie aucune branche et ne publie rien. Exécuter depuis un clone complet du dépôt.
"""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

import fiches
import archive
import inventaire

LIMITE = 975_000_000
ORIGINE = "https://raw.githubusercontent.com/Connected-Mate/tgv-3d/"
FICHIERS = {"index.html", "README.md", "sitemap.xml", "LICENSE", "LICENCES.md",
            "forge/PHOTOGRAPHIES.md", "forge/BARS-ET-CABINES.md", archive.CATALOGUE, archive.MANIFESTE,
            inventaire.INDEX_HISTORIQUE, "forge/HISTOIRE.md", "forge/BARS-HISTORIQUES.md"}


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
        locaux.add(f"planches/{i}-raccord.png")
        distants.add(f"planches/{i}-longueur.webp")
    if locaux & distants or len(locaux | distants) != 1120:
        raise ValueError("Planches dupliquées")
    return locaux, distants


def adapter_html(nom, html, revision):
    if not re.fullmatch(r"[a-f0-9]{40}", revision):
        raise ValueError("Révision Git invalide")
    if nom == "index.html" or nom in archive.PAGES_BAR:
        if html.count('<html lang="fr">') != 1 or 'data-revision=' in html:
            raise ValueError("Entrée de la vitrine inattendue")
        html = html.replace('<html lang="fr">', f'<html lang="fr" data-revision="{revision}">')
    if nom in archive.PAGES_BAR:
        # Le GLB de la visite, les téléchargements et le balisage structuré
        # doivent pointer vers la même révision, même après une mise à jour.
        rame = archive.PAGES_BAR[nom]
        base = ORIGINE + revision + "/"
        attendus = {n for n in inventaire.HISTORIQUE if n.startswith(f"historique/{rame}-bar.")}
        attendus.update(n for n in inventaire.PHOTOS_BAR if n.startswith(f"historique/photos/{rame}/"))
        motif = re.compile(r'href="\.\./\.\./\.\./(historique/[^"]+)" download(?=\s|>)')
        liens = motif.findall(html)
        if (len(liens) != len(attendus) or set(liens) != attendus
                or html.count('href="../../../historique/') != len(attendus)):
            raise ValueError("Téléchargements de la voiture-bar absents, en double ou inattendus dans " + nom)
        html = motif.sub(lambda m: f'href="{base}{m[1]}" target="_blank" rel="noopener"', html)
        return html.replace(fiches.GIT + "/raw/refs/heads/main/", base)
    if nom in archive.HISTOIRE and nom.endswith("/index.html") and nom.count("/") == 2:
        base = ORIGINE + revision + "/"
        # Les tirages et les maquettes sont de la même révision que la fiche.
        html, n = re.subn(r'href="\.\./\.\./(historique/[a-z0-9/.-]+\.(?:usdz|blend|glb|webp))"(?: download)?',
                          lambda m: f'href="{base}{m[1]}" target="_blank" rel="noopener"', html)
        if n != 11:
            raise ValueError("Liens de téléchargement ou tirages incomplets dans " + nom)
        return html.replace(fiches.GIT + "/raw/refs/heads/main/", base)
    if nom.startswith("rames/tgv-"):
        base = ORIGINE + revision + "/"
        html, n = re.subn(r'href="\.\./\.\./((?:usdz|blender)/[a-z]+\.(?:usdz|blend))" download',
                          lambda m: f'href="{base}{m[1]}" target="_blank" rel="noopener"', html)
        if n != 2:
            raise ValueError("Liens de téléchargement incomplets dans " + nom)
        # Sans JavaScript chaque image ouvre sa planche en pleine définition.
        # Hors ligne, le chemin relatif du catalogue reste utilisable tel quel.
        html = re.sub(r'href="\.\./\.\./(planches/[a-z0-9-]+\.webp)" data-visite=',
                      lambda m: f'href="{base}{m[1]}" data-visite=', html)
        return html.replace(fiches.GIT + "/raw/refs/heads/main/", base)
    return html


def choisir(noms, collection):
    locaux, distants = gerer_vues(collection)
    absents = (locaux | distants | FICHIERS | archive.PAGES | archive.STUDIO | inventaire.HISTORIQUE
               | inventaire.PHOTOS | inventaire.MINIATURES | archive.VISITE_BAR
               | inventaire.PHOTOS_BAR | inventaire.MINIATURES_BAR | inventaire.LUMIERE_BAR) - noms
    if absents:
        raise ValueError("Fichiers de consultation absents de Git • " + ", ".join(sorted(absents)))
    inclus = {f for f in noms if f.startswith(("vitrine/", "glb/")) or f in FICHIERS
              or f in locaux or (f in archive.PAGES and f != "rames/textes.json")}
    # Les grands fichiers historiques restent sur le dépôt, mais les liens
    # vers eux sont aussi publiés. Contrôler leur liste avant le déploiement.
    for nom in inclus | {f for f in noms if f.startswith(("historique/", "histoire/"))}:
        archive.autoriser(nom)
    if sum(n.startswith("glb/") for n in inclus) != inventaire.ATTENDUS[".glb"]:
        raise ValueError("Les 43 GLB de la collection sont nécessaires")
    return inclus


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
    collection = json.loads((racine/archive.CATALOGUE).read_bytes())
    inclus = choisir(set(contenu), collection)
    manifeste = inventaire.lire(racine/archive.MANIFESTE)
    if not all(nom in contenu for nom, infos in manifeste.items() if not infos['publication']):
        raise ValueError("Un modèle de la collection est absent de la révision")
    if {n for n in inclus if n.startswith("glb/")} != {n for n in manifeste if n.startswith("glb/")}:
        raise ValueError("Les GLB de la collection diffèrent de l’inventaire")
    total = 0
    with tempfile.TemporaryDirectory(dir=sortie.parent) as tmp:
        depot = Path(tmp)/"site"
        depot.mkdir()
        (depot/".nojekyll").touch()
        for nom in sorted(inclus):
            source, cible = racine/nom, depot/nom
            if source.resolve() != source or not source.is_file() or not source.stat().st_size:
                raise ValueError("Support inattendu " + nom)
            cible.parent.mkdir(parents=True, exist_ok=True)
            with cible.open("xb") as flux:
                archive.transferer(source, nom, contenu[nom], manifeste.get(nom), flux)
            if nom.endswith(".html"):
                html = adapter_html(nom, cible.read_text(encoding="utf-8"), revision)
                cible.write_text(html, encoding="utf-8")
            total += cible.stat().st_size
            if total > LIMITE:
                raise ValueError("Volume trop important pour GitHub Pages")
        if os.path.lexists(sortie) or git(racine, "rev-parse", "HEAD").decode().strip() != revision:
            raise ValueError("Le dépôt a changé pendant la préparation")
        depot.rename(sortie)
    print(f"{revision} · {len(inclus)+1} fichiers · {total:,} octets")
    return revision


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("sortie", type=Path)
    preparer(fiches.RACINE, cli.parse_args().sortie)
