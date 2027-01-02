"""Préparer les photos, les vignettes et la lumière de la visite hors de Blender.

Dépendances Python 3, NumPy, Pillow et OpenCV. Les tirages utilisent cwebp.
Pour les cartes de lumière on peut employer la bibliothèque Open Image Denoise 2.
"""

import argparse
import os
import subprocess
import tempfile
from pathlib import Path

import cv2 as cv
import numpy as np
from lissage import lisser
from PIL import Image

from prises import PRISES, RATIOS


def ecrire(dest, contenu):
    if dest.suffix.lower() != ".webp":
        raise ValueError("Extension .webp attendue")
    with dest.open("xb") as f:
        f.write(contenu)
    print(dest.name, len(contenu), "octets", flush=True)


def mesure(a, b):
    """SSIM en luminance sur des blocs de huit pixels et erreur absolue RGB."""
    assert a.shape == b.shape

    def luma(x):
        return cv.cvtColor(x, cv.COLOR_RGB2YCrCb)[:, :, 0].astype(np.float32)

    def moyenne(x):
        return cv.resize(x, (x.shape[1] // 8, x.shape[0] // 8), interpolation=cv.INTER_AREA)

    u, v = luma(a), luma(b)
    f, g = moyenne(u), moyenne(v)
    cov = moyenne(u * v) - f * g
    total = moyenne(u * u + v * v) - f * f - g * g
    ssim = ((2 * f * g + 6.5025) * (2 * cov + 58.5225)) / ((f * f + g * g + 6.5025) * (total + 58.5225))
    return float(np.mean(ssim)), float(np.mean(cv.absdiff(a, b)))


def comprimer(photo, dest, mini):
    avant = np.asarray(photo)
    if avant.std() < 10:
        raise ValueError("Tirage vide")
    with tempfile.TemporaryDirectory(prefix="tgv-epreuve-") as tmp:
        source = Path(tmp) / "tirage.png"
        photo.save(source, compress_level=1)
        for q in [91, 93, 95, 98, 100] if mini else [95, 97, 99, 100]:
            commande = [
                "cwebp",
                "-quiet",
                "-q",
                str(q),
                "-m",
                "6",
                "-sharp_yuv",
                "-metadata",
                "none",
                str(source),
                "-o",
                "-",
            ]
            flux = subprocess.check_output(commande)
            apres = cv.imdecode(np.frombuffer(flux, np.uint8), cv.IMREAD_COLOR)
            score, erreur = mesure(avant, cv.cvtColor(apres, cv.COLOR_BGR2RGB))
            if score >= (0.979 if mini else 0.986) and erreur < 2.64:
                print(f"Q{q} SSIM {score:.6f} écart {erreur:.3f}", end=" ")
                ecrire(dest, flux)
                return
    raise ValueError(f"Qualité insuffisante pour {dest.name}")


def tirages(rame, source, dossier):
    dossier.mkdir(mode=0o700, exist_ok=False)
    grands = dossier / "photos"
    petits = dossier / "miniatures"
    for racine in (grands, petits):
        racine.mkdir(mode=0o700)
    for nom in PRISES[rame]:
        png = source / (rame + "-" + nom + ".png")
        sortie = "bar-" + nom + ".webp"
        with Image.open(png) as source_image:
            if source_image.size != (3840, round(3840 / RATIOS[rame][nom])):
                raise ValueError("Dimensions du tirage " + png.name)
            image = source_image.convert("RGB")
            comprimer(image, grands / sortie, False)
            taille = (1024, round(1024 * image.height / image.width))
            comprimer(image.resize(taille, Image.Resampling.LANCZOS), petits / sortie, True)


def carte(source, dest, bibliotheque, exact):
    a = np.load(source, mmap_mode="r", allow_pickle=False)
    n = len(a)
    k = n // 8
    if n % 8 or a.dtype != np.float32 or a.shape != (n, n, 4) or not np.isfinite(a).all():
        raise ValueError("Format d'éclairement inattendu")
    # Les coordonnées glTF lisent la première ligne en haut. Blender commence en bas.
    # Les petits volumes ont une sonde par sommet. Leurs voisins dans l'image ne
    # correspondent pas aux voisins physiques. Isoler ces lignes avant filtrage.
    b = np.clip(a[:, :, :3], 0, 8)
    if bibliotheque is not None:
        b[k:] = lisser(b[k:], bibliotheque)
    np.clip(b, 0, 8, out=b)
    b *= 0.125
    np.power(b, 0.4, out=b)
    b *= 255
    rgb = np.rint(b).astype(np.uint8)
    from io import BytesIO

    flux = BytesIO()
    with Image.fromarray(np.ascontiguousarray(rgb[::-1])) as image:
        image.save(flux, format="WEBP", quality=98 if not exact else 72, method=4, lossless=exact)
    donnees = flux.getvalue()
    lu = cv.imdecode(np.frombuffer(donnees, np.uint8), cv.IMREAD_COLOR)
    ecart = cv.absdiff(cv.cvtColor(lu, cv.COLOR_BGR2RGB), rgb[::-1])
    if exact and ecart.any():
        raise RuntimeError("Carte altérée")
    print(f"Écart moyen de codage {ecart.mean():.3f}/255", end=" ")
    ecrire(dest, donnees)


def panorama(source, dest):
    panorama = cv.imread(str(source), cv.IMREAD_UNCHANGED)
    if panorama is None or panorama.dtype != np.float32 or panorama.shape != (2048, 4096, 3):
        raise ValueError("Panorama HDR 4096 × 2048 attendu")
    if not np.isfinite(panorama).all():
        raise ValueError("Valeur HDR manquante")
    lineaire = np.clip(panorama / 2.5, 0, 1)
    srgb = np.where(lineaire > 0.0031308, 1.055 * np.power(lineaire, 1 / 2.4) - 0.055, 12.92 * lineaire)
    ok, flux = cv.imencode(".webp", np.rint(srgb * 255).astype(np.uint8), [cv.IMWRITE_WEBP_QUALITY, 92])
    if not ok:
        raise RuntimeError("Encodage du ciel impossible")
    ecrire(dest, flux.tobytes())


def main():
    os.umask(0o077)
    cv.setNumThreads(1)
    cv.ocl.setUseOpenCL(False)
    parser = argparse.ArgumentParser(description=__doc__)
    outils = parser.add_subparsers(dest="operation", required=True)
    t = outils.add_parser("tirages", help="Convertir cinq tirages 4K et leurs miniatures")
    t.add_argument("rame", choices=PRISES)
    c = outils.add_parser("carte", help="Développer les éclairements de la pièce")
    c.add_argument("--oidn", type=Path, help="Chemin de la bibliothèque dynamique Open Image Denoise 2")
    c.add_argument("--sans-perte", action="store_true", help="Conserver chaque valeur quantifiée")
    p = outils.add_parser("prairie", help="Préparer le panorama des fenêtres")
    for commande in (t, c, p):
        commande.add_argument("source", type=Path)
        commande.add_argument("destination", type=Path)
    a = parser.parse_args()
    if a.destination.is_symlink() or a.destination.exists():
        parser.error("Choisir une destination libre")
    if a.operation == "tirages":
        tirages(a.rame, a.source, a.destination)
    if a.operation == "carte":
        carte(a.source, a.destination, a.oidn, a.sans_perte)
    if a.operation == "prairie":
        panorama(a.source, a.destination)


if __name__ == "__main__":
    main()
