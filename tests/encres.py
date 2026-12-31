"""Contrôle du rouge du TGV M. Usage : python3 tests/encres.py [dossier de la librairie]
Dépendances : Pillow, NumPy et la commande zstd pour les fichiers Blender compressés.
"""
from io import BytesIO
import json
from pathlib import Path
import re
import struct
import subprocess
import sys
from zipfile import ZipFile

import numpy as np
from PIL import Image, ImageFilter

ROUGE = np.array([0xA3, 0x05, 0x37])
VERS_BLANC = 255 - ROUGE  # vecteur du rouge vers le blanc
SNCF, TGV = "SNCF Voyageurs", "TGV INOUI"
MATERIAUX = {"Identite compagnie": SNCF, "Identite front": SNCF, "Identite marque": TGV}
PNG = b"\x89PNG\r\n\x1a\n"


def voisin(masque, exterieur=False):
    """Voisinage de deux pixels, y compris les pointes fines et le bord du PNG."""
    image = Image.fromarray(np.pad(masque, 2, constant_values=exterieur).astype('uint8'))
    return np.asarray(image.filter(ImageFilter.MaxFilter(5)))[2:-2, 2:-2] > 0


def verifier(rgba, logo):
    rgb, alpha = rgba[:, :, :3], rgba[:, :, 3]
    rouge = (alpha == 255) & (rgb == ROUGE).all(axis=2)
    blanc = (alpha == 255) & (rgb == 255).all(axis=2)
    if not rouge.any() or blanc.any() != (logo == SNCF):
        raise ValueError(f"{logo} : aplat #A30537 ou réserve blanche non conforme")

    # Seuls les bords peuvent contenir autre chose que le rouge exact et la réserve.
    bord = (alpha > 0) & ~rouge & ~blanc
    opaque = alpha[bord] == 255
    delta = rgb[bord] - ROUGE
    # À la jonction avec le blanc, projeter sur le segment sRGB. Sur le pourtour
    # transparent, mesurer l'écart au rouge prémultiplié (arrondi à 8 bits).
    t = np.clip((delta @ VERS_BLANC) / (VERS_BLANC @ VERS_BLANC), 0, 1)
    ecart = np.abs(delta - (t * opaque)[:, None] * VERS_BLANC).max(axis=1)
    erreur = ecart * alpha[bord] / 255
    limite = np.where(opaque, voisin(blanc)[bord], voisin(alpha == 0, True)[bord])
    mauvais = (erreur > 1) | ~limite | ~voisin(rouge)[bord]
    if mauvais.any():
        y, x = np.argwhere(bord)[mauvais.argmax()]
        raise ValueError(f"{logo} : couleur hors encre ou dégradé ({mauvais.sum()} anomalie(s)), "
                         f"première en ({x}, {y}) RGBA {rgba[y, x].tolist()}")


def logos_glb(chemin):
    with chemin.open("rb") as fichier:
        signature, version, taille, n, bloc = struct.unpack("<4sIII4s", fichier.read(20))
        if (signature, version, taille, bloc) != (b"glTF", 2, chemin.stat().st_size, b"JSON"):
            raise ValueError("en-tête GLB incorrect")
        doc = json.loads(fichier.read(n))
        if fichier.read(8)[4:] != b"BIN\0":
            raise ValueError("bloc binaire GLB absent")
        debut = fichier.tell()
        trouves = set()
        for mat in doc["materials"]:
            nom = mat.get("name")
            if nom not in MATERIAUX:
                continue
            trouves.add(nom)
            texture = mat["pbrMetallicRoughness"]["baseColorTexture"]["index"]
            image = doc["images"][doc["textures"][texture]["source"]]
            vue = doc["bufferViews"][image["bufferView"]]
            fichier.seek(debut + vue.get("byteOffset", 0))
            yield MATERIAUX[nom], fichier.read(vue["byteLength"])
        if trouves != MATERIAUX.keys():
            raise ValueError(f"matériaux absents : {MATERIAUX.keys() - trouves}")


def logos_usdz(chemin, formats):
    with ZipFile(chemin) as archive:
        for info in archive.infolist():
            if info.filename.lower().endswith(".png"):
                with archive.open(info) as flux:
                    entete = flux.read(24)
                    taille = struct.unpack_from(">II", entete, 16)
                    if taille in formats:
                        yield formats[taille], entete + flux.read()


def decompresser(blend):
    if blend.startswith(b"BLENDER"):
        return blend
    return subprocess.check_output(["zstd", "-dc"], input=blend)


def logos_blender(chemin, formats):
    # La flotte contient la bibliothèque M compressée avec ses propres PNG.
    donnees = decompresser(chemin.read_bytes())
    if chemin.stem == "flotte":
        for cle in ('m', 'duplex', 'oceane', 'atlantique', 'reseau', 'voie', 'catenaire'):
            projet = chemin.with_name(cle+'.blend')
            if projet.read_bytes() not in donnees:
                raise ValueError(f"copie intégrée de {projet.name} absente ou différente")
        print('Flotte Blender · 7 bibliothèques incorporées identiques aux projets individuels')
        donnees = decompresser(chemin.with_name("m.blend").read_bytes())
    for occurrence in re.finditer(re.escape(PNG), donnees):
        debut = occurrence.start()
        taille = struct.unpack_from(">II", donnees, debut + 16)
        if taille in formats:
            fin = donnees.index(b"\0\0\0\0IEND\xaeB\x60\x82", debut) + 12
            yield formats[taille], donnees[debut:fin]


def controle(racine):
    formats, references = {}, {}
    for nom in ("glb/m.glb", "usdz/m.usdz", "usdz/flotte.usdz", "blender/m.blend", "blender/flotte.blend"):
        chemin = racine / nom
        if nom == "usdz/flotte.usdz" and not chemin.exists():
            continue
        if chemin.suffix == ".glb":
            logos = logos_glb(chemin)
        elif chemin.suffix == ".usdz":
            logos = logos_usdz(chemin, formats)
        else:
            logos = logos_blender(chemin, formats)
        trouves = set()
        try:
            for logo, png in logos:
                with Image.open(BytesIO(png)) as image:
                    rgba = np.array(image.convert("RGBA"))
                    # Les PNG des autres formats sont anonymes. Leurs dimensions
                    # identifient les candidats, les pixels décodés font foi.
                    if formats.setdefault(image.size, logo) != logo:
                        raise ValueError("deux logos de mêmes dimensions, identification ambiguë")
                rgba[rgba[:, :, 3] == 0] = 0
                if logo not in references:
                    verifier(rgba, logo)
                    references[logo] = rgba
                elif not np.array_equal(references[logo], rgba):
                    verifier(rgba, logo)
                    raise ValueError(f"{logo} : pixels visibles différents de la référence GLB")
                trouves.add(logo)
            if trouves != {SNCF, TGV}:
                raise ValueError(f"logos absents : {', '.join({SNCF, TGV} - trouves)}")
        except (ValueError, KeyError, OSError, struct.error) as erreur:
            raise SystemExit(f"{nom} : {erreur}") from erreur
        print(f"{nom} — {SNCF} et {TGV} en #A30537 sans dégradé")


if __name__ == "__main__":
    controle(Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1])
