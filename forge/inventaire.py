#!/usr/bin/env python3
"""Écrit ou contrôle vitrine/fichiers.json depuis les maquettes et les films."""

import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import sys
import tempfile


RACINE = Path(__file__).resolve().parents[1]
SEUIL = 99 * 1024 * 1024
ATTENDUS = {".glb": 43, ".usdz": 44, ".blend": 13, ".mp4": 2}
DOSSIERS = ("glb", "usdz", "blender", "blender/studio", "films")
ACTIF = re.compile(
    r"glb/[^./\\][^/\\]*\.glb|usdz/[^./\\][^/\\]*\.usdz|"
    r"blender/(?:studio/)?[^./\\][^/\\]*\.blend|films/flotte(?:-mobile)?\.mp4"
)


def recenser(racine):
    chemins = {}
    for nom in DOSSIERS:
        dossier = racine / nom
        if dossier.is_symlink():
            raise ValueError(f"Lien symbolique interdit pour {nom}")
        if dossier.exists():
            for fichier in dossier.iterdir():
                cle = f"{nom}/{fichier.name}"
                if ACTIF.fullmatch(cle):
                    if fichier.is_symlink() or not fichier.is_file():
                        raise ValueError(f"Fichier ordinaire requis pour {cle}")
                    chemins[cle] = fichier
    return chemins


def verifier_nombre(cles, partiel):
    nombres = Counter(Path(cle).suffix for cle in cles)
    ecarts = [
        f"{ext} ({nombres[ext]} sur {n})" for ext, n in ATTENDUS.items()
        if nombres[ext] > n or (not partiel and nombres[ext] < n)
    ]
    if ecarts:
        raise ValueError("Nombre de fichiers incorrect pour " + ", ".join(ecarts))


def empreinte(fichier):
    h = hashlib.sha256()
    taille = 0
    with fichier.open("rb") as flux:
        for bloc in iter(lambda: flux.read(1024 * 1024), b""):
            taille += len(bloc)
            h.update(bloc)
    if not taille:
        raise ValueError(f"Fichier vide {fichier.name}")
    return {"octets": taille, "sha256": h.hexdigest(), "publication": taille > SEUIL}


def encoder(donnees):
    texte = json.dumps(donnees, sort_keys=True, ensure_ascii=False, indent=2)
    return (texte + "\n").encode("utf-8")


def lire(manifeste):
    brut = manifeste.read_bytes()
    donnees = json.loads(brut)
    if not isinstance(donnees, dict):
        raise ValueError("Objet JSON attendu dans fichiers.json")
    for cle, ligne in donnees.items():
        if not (ACTIF.fullmatch(cle) and isinstance(ligne, dict)
                and set(ligne) == {"octets", "sha256", "publication"}
                and type(ligne["octets"]) is int and ligne["octets"] > 0
                and ligne["publication"] is (ligne["octets"] > SEUIL)
                and isinstance(ligne["sha256"], str)
                and re.fullmatch("[0-9a-f]{64}", ligne["sha256"])):
            raise ValueError(f"Entrée invalide pour {cle!r}")
    if brut != encoder(donnees):
        raise ValueError("Format de fichiers.json non conforme ou clés en double")
    return donnees


def ecrire(manifeste, donnees):
    manifeste.parent.mkdir(exist_ok=True)
    flux = tempfile.NamedTemporaryFile(dir=manifeste.parent, delete=False)
    temporaire = Path(flux.name)
    try:
        with flux:
            flux.write(encoder(donnees))
        temporaire.replace(manifeste)
    finally:
        if temporaire.exists():
            temporaire.unlink()


def executer(racine, verifier=False, partiel=False, sans_publication=False):
    manifeste = racine / "vitrine/fichiers.json"
    if manifeste.parent.is_symlink() or manifeste.is_symlink():
        raise ValueError("Lien symbolique interdit pour le manifeste")
    chemins = recenser(racine)
    if verifier:
        reference = lire(manifeste)
        verifier_nombre(reference, partiel)
        absents = reference.keys() - chemins.keys()
        toleres = {k for k in absents if sans_publication and reference[k]["publication"]}
        erreurs = [f"Absent du disque • {k}" for k in sorted(absents - toleres)]
        erreurs += [f"Absent du manifeste • {k}" for k in sorted(chemins.keys() - reference.keys())]
        for k in sorted(chemins.keys() & reference.keys()):
            if empreinte(chemins[k]) != reference[k]:
                erreurs.append(f"Fichier modifié • {k}")
        if erreurs:
            raise ValueError("\n".join(erreurs))
        print(f"{len(chemins)} fichiers vérifiés.")
        if toleres:
            print(f"{len(toleres)} fichiers de la publication absents, donc non vérifiés.")
    else:
        verifier_nombre(chemins, partiel)
        donnees = {k: empreinte(f) for k, f in chemins.items()}
        ecrire(manifeste, donnees)
        nombre = sum(f["publication"] for f in donnees.values())
        print(f"{len(donnees)} fichiers inventoriés, dont {nombre} en publication séparée.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verifier", action="store_true", help="contrôler le manifeste sans écrire")
    parser.add_argument("--partiel", action="store_true", help="accepter une collection en préparation")
    parser.add_argument("--sans-publication", action="store_true",
                        help="avec --verifier, tolérer l’absence des fichiers de plus de 99 Mio")
    options = parser.parse_args()
    if options.sans_publication and not options.verifier:
        parser.error("--sans-publication exige --verifier")
    try:
        executer(RACINE, **vars(options))
    except (OSError, ValueError) as erreur:
        print(erreur, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
