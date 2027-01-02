#!/usr/bin/env python3
"""Archive la collection après validation de HEAD et du manifeste."""

import argparse
from collections import Counter
from contextlib import nullcontext
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import zipfile

import epoque
import inventaire


PREFIXE = "tgv-3d/"
FLOTTE = "usdz/flotte.usdz"
MANIFESTE = "vitrine/fichiers.json"
CATALOGUE = "vitrine/collection.json"
RAMES = {"m", "oceane", "duplex", "reseau", "atlantique"}
VUES_PAR_RAME = 74
FILMS = {"films/flotte.mp4", "films/flotte-mobile.mp4"}
CINEMA = FILMS | {f.removesuffix(".mp4") + ".jpg" for f in FILMS}
RACINE = {"README.md", "servir.mjs", "index.html", "LICENSE", "LICENCES.md"}
PUBLICATION = {"FEUILLE-DE-ROUTE.md", "CONTRIBUTING.md", "PUBLICATION.md", "sitemap.xml"}
PAGES_BAR = {f"histoire/{rame['chemin']}/bar/index.html": code for code, rame in epoque.SERIES.items()}
HISTOIRE = {"histoire/index.html", "histoire/collection.css"} | set(PAGES_BAR) | {
    f"histoire/{rame['chemin']}/index.html" for rame in epoque.SERIES.values()
}
PAGES = HISTOIRE | {"rames/index.html", "rames/catalogue.css", "rames/textes.json"} | {
    f"rames/tgv-{rame}/index.html" for rame in RAMES
}
# La boucle de consultation reste locale, y compris sans la visite de 48 secondes.
BOUCLES = {f"vitrine/studio/boucles/{sens}.mp4" for sens in ("paysage", "vertical")}
# Les aperçus et le feuillu ne font pas partie des modèles téléchargeables.
STUDIO = (
    {f"vitrine/studio/modeles/{rame}.glb" for rame in RAMES | set(inventaire.ANCIENNES)}
    | BOUCLES
    | {"vitrine/studio/terrain/feuillu.glb"}
    | {f"vitrine/studio/terrain/{carte}.webp" for carte in ("chemin", "chemin-n", "pre", "pre-n", "herbier")}
    | {f"vitrine/studio/panoramas/{decor}.{ext}" for decor in ("foret", "alpes") for ext in ("hdr", "webp")}
    | {f"vitrine/studio/affiches/{nom}.webp" for nom in ("studio", "foret", "alpes", "trio", "trio-mobile")}
    | {f"vitrine/studio/{nom}.mjs" for nom in ("index", "scene", "chronologie", "plateau", "exterieur", "travelling", "lointain", "clip", "prise", "terrain/accotements", "terrain/lisiere")}
    | {"vitrine/studio/studio.css"}
)
VISITE_BAR = {"vitrine/visite-bar.css", "vitrine/visite-bar.mjs", "vitrine/lumiere-bar.mjs",
              "vitrine/parcours-bar.mjs", "vitrine/verre-bar.mjs", "vitrine/miroir-bar.mjs",
              "vitrine/reglette-bar.mjs"}
REQUIS = (RACINE | CINEMA | STUDIO | inventaire.HISTORIQUE
          | inventaire.PHOTOS | inventaire.MINIATURES
          | VISITE_BAR | inventaire.PHOTOS_BAR | inventaire.MINIATURES_BAR | inventaire.LUMIERE_BAR
          | {"forge/bar/studio.py", "forge/visites.py"}
          | {"vitrine/album-historique.mjs", "vitrine/album-historique.css"}
          | {inventaire.INDEX_HISTORIQUE, "forge/HISTOIRE.md", "forge/epoque.py", "forge/ouvrants-historiques.json",
             "vitrine/patrimoine.mjs", "vitrine/patrimoine.css"}
          | {MANIFESTE, CATALOGUE, "forge/inventaire.py", "forge/PHOTOGRAPHIES.md", "forge/BARS-ET-CABINES.md", "vitrine/collection.mjs",
             "vitrine/photos.mjs", "vitrine/fichiers.mjs"})
EXTENSIONS = {
    "forge": ".md .py .swift .mjs .json .zsh .plist",
    "tests": ".md .py .swift .mjs .usda .zsh",
    "vitrine": ".mjs .js .css .json .webp .hdr .woff2 .svg .png .jpg",
    "planches": ".webp .png .jpg",
}
LICENCES = {"vitrine/three/LICENSE", "vitrine/manrope-OFL.txt", "vitrine/dm-OFL.txt"}
INTERDIT = re.compile(
    rb"/(?:Users|private/tmp|Volumes|var/folders|work/[\w.-]+)/[\w.-]"
    rb"|-----BEGIN [A-Z ]*PRIVATE KEY-----|github[_]pat_[\w]{12}|gh[pousr]_[\w]{20}"
    rb"|sk-(?:proj-)?[\w-]{25}|AKIA[A-Z0-9]{16}"
    rb"|(?:password|api_key|access_token|secret)\s*[:=]\s*['\"][^'\"\r\n]{8}",
)
BLOC = 1024 * 1024


def autoriser(nom):
    if (not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.-]*(?:/[a-zA-Z0-9][a-zA-Z0-9_.-]*)*", nom)
            or re.search(r"(?i)(^|[./_-])(secret[s]?|token|password|credentials|tmp|backup|brouillon)([./_-]|$)", nom)):
        raise ValueError(f"Chemin refusé {nom!r}")
    if nom in PUBLICATION | PAGES | LICENCES | REQUIS or inventaire.ACTIF.fullmatch(nom):
        return
    dossier, _, reste = nom.partition("/")
    if nom.startswith(("vitrine/studio/", "vitrine/memoire/")) or not reste or Path(nom).suffix not in EXTENSIONS.get(dossier, "").split():
        raise ValueError(f"Fichier hors collection {nom}")


def git(racine, *args):
    return subprocess.check_output(["git", *args], cwd=racine)


def verifier_planches(catalogue, fichiers):
    rames = json.loads(catalogue.read_bytes())
    if not isinstance(rames, dict) or rames.keys() != RAMES:
        raise ValueError("Le catalogue doit décrire les cinq rames.")
    attendues = set()
    for identifiant, rame in rames.items():
        if not isinstance(rame, dict) or rame.get("id") != identifiant:
            raise ValueError(f"Identifiant de rame incorrect pour {identifiant}")
        images = rame.get("images")
        if not isinstance(images, list) or len(images) != VUES_PAR_RAME:
            raise ValueError(f"{VUES_PAR_RAME} vues attendues pour {identifiant}")
        vues = set()
        for image in images:
            nom = image.get("file") if isinstance(image, dict) else None
            if (not isinstance(nom, str) or not re.fullmatch(
                    rf"{identifiant}-studio-(jour|soir|fond)-[a-z0-9-]+", nom)
                    or nom != f"{identifiant}-studio-{image.get('amb')}-{image.get('cle')}"):
                raise ValueError(f"Référence de vue incorrecte pour {identifiant}")
            if nom in vues:
                raise ValueError(f"Vue en double dans le catalogue • {nom}")
            vues.add(nom)
            for variante in ("", "-tel", "-mini"):
                planche = f"planches/{nom}{variante}.webp"
                if planche in attendues:
                    raise ValueError(f"Variante utilisée plusieurs fois • {planche}")
                attendues.add(planche)
        if f"{identifiant}-studio-fond-motrice" not in vues:
            raise ValueError(f"Vue de couverture absente pour {identifiant}")
        attendues.add(f"planches/{identifiant}-longueur.webp")
        attendues.add(f"planches/{identifiant}-raccord.png")
    absentes = attendues.difference(fichiers)
    if absentes:
        raise ValueError(f"{len(absentes)} planche(s) absente(s) de HEAD, dont {min(absentes)}")


def plan(racine, *, sans_film=False):
    if Path(git(racine, "rev-parse", "--show-toplevel").decode().rstrip()).resolve() != racine:
        raise ValueError("Le dossier source doit être la racine du dépôt.")
    commit = git(racine, "rev-parse", "--verify", "HEAD").strip().decode()
    fichiers = {}
    for ligne in git(racine, "ls-tree", "-r", "-z", commit).decode().split("\0"):
        if not ligne:
            continue
        meta, nom = ligne.split("\t", 1)
        mode, genre, oid = meta.split()
        if mode not in {"100644", "100755"} or genre != "blob":
            raise ValueError(f"Lien ou sous-module interdit {nom!r}")
        if nom in {".gitignore", ".gitattributes"}:
            continue
        autoriser(nom)
        fichiers[nom] = (mode, oid)
    if FLOTTE in fichiers:
        raise ValueError("La flotte USDZ doit rester hors Git.")
    fichiers[FLOTTE] = ("100644", None)
    if sans_film and CINEMA.intersection(fichiers):
        raise ValueError("Aucun montage de 48 s ni aucune affiche associée dans HEAD avec --sans-film.")
    requis = REQUIS - CINEMA if sans_film else REQUIS
    if PAGES.intersection(fichiers):
        requis = requis | PAGES
    absents = requis - fichiers.keys()
    if absents:
        raise ValueError(f"Collection incomplète, fichiers absents de HEAD • {sorted(absents)}")
    if len({k.casefold() for k in fichiers}) != len(fichiers):
        raise ValueError("Collision de noms sur disque insensible à la casse.")
    for nom in fichiers:
        p = racine / nom
        if p.resolve() != p or not p.is_file() or not p.stat().st_size:
            raise ValueError(f"Fichier absent, vide ou lié {nom}")
    verifier_planches(racine / CATALOGUE, fichiers)
    manifeste = inventaire.lire(racine / MANIFESTE)
    if sans_film:
        modeles = {ext: n for ext, n in inventaire.ATTENDUS.items() if ext != ".mp4"}
        if Counter(Path(nom).suffix for nom in manifeste) != modeles:
            raise ValueError("Avec --sans-film, le manifeste doit contenir les 100 modèles et aucun film.")
    else:
        inventaire.verifier_nombre(manifeste, False)
    actifs = {k for k in fichiers if inventaire.ACTIF.fullmatch(k)}
    if actifs != manifeste.keys() or actifs != inventaire.recenser(racine).keys():
        raise ValueError("Les modèles et films du disque, du manifeste et de la sélection diffèrent.")
    if {k for k, v in manifeste.items() if v["publication"]} != {FLOTTE}:
        raise ValueError("Seule la flotte USDZ est attendue en publication séparée.")
    anciens = inventaire.lire(racine / inventaire.INDEX_HISTORIQUE, historique=True)
    if inventaire.reperer_anciennes(racine).keys() != anciens.keys():
        raise ValueError("Inventaire historique incomplet")
    return commit, fichiers, manifeste | anciens


def transferer(source, nom, oid, attendu, sortie):
    taille = source.stat().st_size
    blob = hashlib.new("sha1" if len(oid) == 40 else "sha256", f"blob {taille}\0".encode()) if oid else None
    h = hashlib.sha256()
    fin = b""
    with source.open("rb") as entree:
        for bloc in iter(lambda: entree.read(BLOC), b""):
            zone = fin + bloc
            binaire = source.suffix in {".glb", ".blend", ".usdz", ".jpg", ".mp4", ".hdr", ".woff2", ".webp", ".png"}
            if (not binaire and INTERDIT.search(zone)) or (binaire and any(
                signe in zone for signe in (b"/Users/", b"/private/" + b"tmp/", b"/var/folders/", b"/work/" + b"atelier/", b"/Volumes/")
            )):
                raise ValueError(f"Chemin local ou secret possible dans {nom}")
            fin = zone[-256:]
            if blob:
                blob.update(bloc)
            h.update(bloc)
            if sortie:
                sortie.write(bloc)
    if blob and blob.hexdigest() != oid:
        raise ValueError(f"Contenu différent de HEAD pour {nom}")
    if attendu and (taille != attendu["octets"] or h.hexdigest() != attendu["sha256"]):
        raise ValueError(f"Manifeste périmé pour {nom}")
    return h.digest()


def controler(archive, sommes):
    if archive.stat().st_size >= 2**31:
        raise ValueError("Le ZIP atteint ou dépasse 2 Gio.")
    with zipfile.ZipFile(archive) as z:
        if z.namelist() != list(sommes):
            raise ValueError("Liste des entrées ZIP incorrecte.")
        for nom, somme in sommes.items():
            h = hashlib.sha256()
            with z.open(nom) as entree:  # La lecture complète contrôle aussi le CRC.
                for bloc in iter(lambda: entree.read(BLOC), b""):
                    h.update(bloc)
            if h.digest() != somme:
                raise ValueError(f"Erreur de relecture {nom}")
    h = hashlib.sha256()
    with archive.open("rb") as entree:
        for bloc in iter(lambda: entree.read(BLOC), b""):
            h.update(bloc)
    return h.hexdigest()


def construire(racine, destination=None, *, sans_film=False):
    racine = racine.resolve()
    commit, fichiers, manifeste = plan(racine, sans_film=sans_film)
    if destination:
        if destination.suffix != ".zip" or racine in destination.resolve().parents:
            raise ValueError("Choisir un fichier .zip hors du dépôt.")
        if os.path.lexists(destination):
            raise FileExistsError("La destination existe déjà.")
    sommes = {}
    with (tempfile.TemporaryDirectory(dir=destination.parent) if destination else nullcontext()) as tmp:
        chemin = Path(tmp) / "collection.zip" if tmp else None
        with (zipfile.ZipFile(chemin, "x") if chemin else nullcontext()) as z:
            for nom, (mode, oid) in sorted(fichiers.items()):
                info = zipfile.ZipInfo(PREFIXE + nom)
                info.create_system = 3
                info.external_attr = int(mode, 8) << 16
                if Path(nom).suffix not in {".mp4", ".webp", ".png", ".jpg", ".woff2", ".blend"}:
                    info.compress_type = zipfile.ZIP_DEFLATED
                with (z.open(info, "w") if z else nullcontext()) as sortie:
                    sommes[info.filename] = transferer(racine / nom, nom, oid, manifeste.get(nom), sortie)
        if chemin:
            code = controler(chemin, sommes)
        if git(racine, "rev-parse", "HEAD").strip().decode() != commit:
            raise ValueError("HEAD a changé pendant le contrôle.")
        if chemin:
            os.link(chemin, destination)  # Publication atomique sans écrasement.
            print(f"{code}  {destination.name}")
        contenu = "modèles et boucle de 15 s" if sans_film else "modèles, boucle et visite de 48 s"
        print(f"{commit} • {len(sommes)} fichiers • {len(manifeste.keys() - FILMS)} {contenu}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--sans-film", action="store_true",
                        help="exiger les 100 modèles et la boucle, sans visite de 48 s ni affiche associée")
    parser.add_argument("--racine", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("destination", type=Path, nargs="?", help="ZIP hors dépôt. Sans argument, contrôle seul.")
    args = parser.parse_args()
    try:
        construire(args.racine, args.destination, sans_film=args.sans_film)
    except (OSError, ValueError, subprocess.CalledProcessError, zipfile.BadZipFile) as e:
        parser.exit(1, f"Archivage interrompu • {e}\n")
