"""Vérifie les dimensions des textures d'intérieur sans installer de lecteur 3D."""
import struct
import unittest
from pathlib import Path
from zipfile import ZipFile

DOSSIER = Path(__file__).resolve().parents[1] / "usdz"


def dimensions(f):
    if f.read(2) == b"\x89P":
        if f.read(14) != b"NG\r\n\x1a\n\x00\x00\x00\rIHDR":
            raise ValueError("En-tête PNG invalide")
        return struct.unpack(">II", f.read(8))
    f.seek(0)
    if f.read(2) != b"\xff\xd8":
        raise ValueError("Signature JPEG absente")
    # Les atlas issus de la forge sont des JPEG séquentiels ou progressifs.
    while f.read(1) == b"\xff":
        code = f.read(1)
        while code == b"\xff":
            code = f.read(1)
        if code in (b"\xda", b"\xd9"):
            break
        taille, = struct.unpack(">H", f.read(2))
        if taille < 2:
            break
        if code in (b"\xc0", b"\xc1", b"\xc2"):
            hauteur, largeur = struct.unpack(">xHH", f.read(5))
            return largeur, hauteur
        f.read(taille - 2)
    raise ValueError("Dimensions JPEG absentes")


class Atlas(unittest.TestCase):
    def test_textiles_et_materiaux_des_interieurs(self):
        for rame in ("m", "duplex", "oceane", "atlantique", "reseau"):
            espaces = ["salon-1", "salon-2", "fauteuil-1", "fauteuil-2", "bar", "poste"]
            if rame in ("m", "duplex", "oceane"):
                espaces.extend(["salon-bas-1", "salon-bas-2"])
            for espace in espaces:
                nom = f"{rame}-{espace}.usdz"
                with self.subTest(fichier=nom), ZipFile(DOSSIER / nom) as paquet:
                    images = [p for p in paquet.namelist() if p.endswith((".jpg", ".jpeg", ".png"))]
                    self.assertTrue(images)
                    for p in images:
                        with paquet.open(p) as image:
                            taille = dimensions(image)
                            self.assertGreater(min(taille), 0, p)
                            self.assertLessEqual(max(taille), 4096, (p, taille))
