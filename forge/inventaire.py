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
# Limite par fichier dans Git. Les modèles qui la dépassent doivent
# être distribués avec les téléchargements de la version.
SEUIL = 100 * 1024 * 1024
ATTENDUS = {".glb": 43, ".usdz": 44, ".blend": 13, ".mp4": 2}
ANCIENNES = ("patrick", "argent")
HISTORIQUE = {f"historique/{rame}{suffixe}.{ext}" for rame in ANCIENNES
              for suffixe in ("", "-bar") for ext in ("glb", "blend", "usdz")}
INDEX_HISTORIQUE = "historique/fichiers.json"
PRISES = ("avant", "face", "cabine", "profil", "raccord", "porte", "bar", "nuit")
PHOTOS = {f"historique/photos/{rame}/{vue}.webp" for rame in ANCIENNES for vue in PRISES}
MINIATURES = {f"vitrine/memoire/{rame}/{vue}.webp" for rame in ANCIENNES for vue in PRISES}
# Le tirage « bar » de la rame entière reste distinct des cinq vues intérieures.
PRISES_BAR = ("ensemble", "kiosque", "office", "repas", "detail")
PHOTOS_BAR = {f"historique/photos/{rame}/bar-{vue}.webp" for rame in ANCIENNES for vue in PRISES_BAR}
MINIATURES_BAR = {f"vitrine/memoire/{rame}/bar-{vue}.webp" for rame in ANCIENNES for vue in PRISES_BAR}
LUMIERE_BAR = {"historique/lumiere/prairie.webp"} | {
    f"historique/lumiere/{rame}-{carte}" for rame in ANCIENNES for carte in ("carte.webp", "reflet.hdr")
}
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


def lire(manifeste, *, historique=False):
    brut = manifeste.read_bytes()
    donnees = json.loads(brut)
    if not isinstance(donnees, dict):
        raise ValueError("Objet JSON attendu dans fichiers.json")
    for cle, ligne in donnees.items():
        if not ((cle in HISTORIQUE if historique else ACTIF.fullmatch(cle)) and isinstance(ligne, dict)
                and set(ligne) == {"octets", "sha256", "publication"}
                and type(ligne["octets"]) is int and ligne["octets"] > 0
                and ligne["publication"] is (ligne["octets"] > SEUIL)
                and isinstance(ligne["sha256"], str)
                and re.fullmatch("[0-9a-f]{64}", ligne["sha256"])):
            raise ValueError(f"Entrée invalide pour {cle!r}")
    if historique and (donnees.keys() != HISTORIQUE or any(v["publication"] for v in donnees.values())):
        raise ValueError(f"Les {len(HISTORIQUE)} fichiers 3D historiques doivent tenir dans les limites de Git.")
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


def reperer_anciennes(racine):
    # Seules les maquettes entrent dans l’inventaire. La sélection du ZIP et
    # celle de Pages vérifient la présence de tous les tirages et éclairages.
    def ignorer(f):
        return f.name == ".DS_Store" and not f.is_symlink() and f.is_file()

    d = racine / "historique"
    if d.is_symlink() or not d.is_dir():
        raise ValueError("Dossier historique absent ou lié")
    trouve = set()
    tirages = PHOTOS | PHOTOS_BAR
    for f in d.iterdir():
        if ignorer(f):
            continue
        if f.name == "lumiere" and not f.is_symlink() and f.is_dir():
            for carte in f.iterdir():
                if ignorer(carte):
                    continue
                if (carte.is_symlink() or not carte.is_file()
                        or carte.relative_to(racine).as_posix() not in LUMIERE_BAR):
                    raise ValueError(f"Éclairage historique inattendu {carte.name}")
            continue
        if f.name == "photos" and not f.is_symlink() and f.is_dir():
            for album in f.iterdir():
                if ignorer(album):
                    continue
                if album.is_symlink() or not album.is_dir() or album.name not in ANCIENNES:
                    raise ValueError(f"Album historique inattendu {album.name}")
                for photo in album.iterdir():
                    if ignorer(photo):
                        continue
                    if (photo.is_symlink() or not photo.is_file()
                            or photo.relative_to(racine).as_posix() not in tirages):
                        raise ValueError(f"Tirage historique inattendu {photo.name}")
            continue
        if f.is_symlink() or not f.is_file():
            raise ValueError("Le dossier historique ne doit contenir que des fichiers ordinaires.")
        if f.name != "fichiers.json":
            trouve.add(f.relative_to(racine).as_posix())
    if trouve != HISTORIQUE:
        raise ValueError("Fichiers historiques manquants ou inattendus " + ", ".join(sorted(trouve ^ HISTORIQUE)))
    return {k: racine / k for k in HISTORIQUE}


def executer(racine, verifier=False, partiel=False, sans_publication=False, historique=False):
    if historique:
        if partiel or sans_publication:
            raise ValueError("Le mode historique exige les deux rames et leurs voitures-bars dans les trois formats.")
        index = racine / INDEX_HISTORIQUE
        valeurs = {k: empreinte(f) for k, f in reperer_anciennes(racine).items()}
        if any(v["publication"] for v in valeurs.values()):
            raise ValueError("Maquette historique au-delà de la taille autorisée dans Git")
        if verifier:
            if lire(index, historique=True) != valeurs:
                raise ValueError("Une maquette historique a changé.")
        else:
            ecrire(index, valeurs)
        action = "vérifiés" if verifier else "inventoriés"
        print(f"{len(valeurs)} fichiers 3D historiques {action}.")
        return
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
    parser.add_argument("--historique", action="store_true", help="traiter les deux rames historiques et leurs voitures-bars")
    parser.add_argument("--verifier", action="store_true", help="contrôler le manifeste sans écrire")
    parser.add_argument("--partiel", action="store_true", help="accepter une collection en préparation")
    parser.add_argument("--sans-publication", action="store_true",
                        help="avec --verifier, tolérer l’absence des fichiers de plus de 100 Mio")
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
