"""Lancer python3 -B tests/test_png_profil.py depuis la racine."""

from pathlib import Path
import struct
import sys
import unittest
import zlib

RACINE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RACINE / "forge"))
from png_profil import nettoyer


def bloc(nom, contenu):
    corps = nom + contenu
    return struct.pack(">I", len(contenu)) + corps + struct.pack(">I", zlib.crc32(corps))


def blocs(png):
    i = 8
    while i < len(png):
        j = i + int.from_bytes(png[i:i + 4], "big") + 12
        yield png[i + 4:i + 8], png[i:j]
        i = j


class ProfilsPNG(unittest.TestCase):
    def test_cinq_raccords_sans_reencodage(self):
        for rame in ("m", "oceane", "duplex", "reseau", "atlantique"):
            with self.subTest(rame=rame):
                source = (RACINE / "planches" / f"{rame}-raccord.png").read_bytes()
                sortie = nettoyer(source)
                garder = [(nom, brut) for nom, brut in blocs(source)
                          if nom not in (b"tEXt", b"iTXt", b"zTXt", b"eXIf", b"tIME")]
                self.assertEqual(list(blocs(sortie)), garder)
                self.assertEqual(nettoyer(sortie), sortie)
                pixels = b"".join(brut[8:-4] for nom, brut in garder if nom == b"IDAT")
                largeur, hauteur = struct.unpack_from(">II", sortie, 16)
                self.assertEqual(sortie[24:26], b"\x08\x02")
                self.assertEqual(len(zlib.decompress(pixels)), (1 + largeur * 3) * hauteur)

    def test_metadonnees_avant_et_apres_image(self):
        png = nettoyer((RACINE / "planches/m-raccord.png").read_bytes())
        avant = (bloc(b"tEXt", b"File\0studio.blend") +
                 bloc(b"eXIf", b"II*\0\x08\0\0\0\0\0\0\0\0\0") +
                 bloc(b"tIME", struct.pack(">H5B", 2026, 12, 31, 12, 30, 0)))
        apres = (bloc(b"zTXt", b"Note\0\0" + zlib.compress(b"atelier")) +
                 bloc(b"iTXt", b"Note\0\0\0fr\0\0rendu"))
        ajoute = png[:33] + avant + png[33:-12] + apres + png[-12:]
        self.assertEqual(nettoyer(ajoute), png)

    def test_refus_crc_invalide_et_troncature(self):
        png = (RACINE / "planches/m-raccord.png").read_bytes()
        texte = bytearray(bloc(b"tEXt", b"File\0studio.blend"))
        texte[-1] ^= 1
        image = bytearray(png)
        debut = 8
        for nom, brut in blocs(png):
            if nom == b"IDAT":
                image[debut + 8] ^= 1
                break
            debut += len(brut)
        for invalide in (png[:33] + texte + png[33:], bytes(image)):
            with self.assertRaisesRegex(ValueError, "CRC"):
                nettoyer(invalide)
        for invalide in (b"", png[1:], png[:-1], png[:-12], png + b"extra", png[:33] + png[-12:]):
            with self.assertRaises(ValueError):
                nettoyer(invalide)


if __name__ == "__main__":
    unittest.main()
