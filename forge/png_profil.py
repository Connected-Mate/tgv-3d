"""Retirer les métadonnées de fabrication sans réencoder le PNG."""

from binascii import crc32
import struct


SIGNATURE = b"\x89PNG\r\n\x1a\n"
METADONNEES = {b"tEXt", b"iTXt", b"zTXt", b"eXIf", b"tIME"}


def nettoyer(donnees: bytes) -> bytes:
    """Vérifier les CRC et conserver à l'identique tous les autres blocs."""
    if not donnees.startswith(SIGNATURE):
        raise ValueError("Signature PNG invalide")
    vue = memoryview(donnees)
    resultat = bytearray(SIGNATURE)
    debut = len(SIGNATURE)
    image = False
    while debut + 12 <= len(vue):
        taille, nom = struct.unpack_from(">I4s", vue, debut)
        fin = debut + 12 + taille
        if fin > len(vue) or taille > 0x7fffffff:
            raise ValueError("Longueur de bloc PNG invalide")
        crc = struct.unpack_from(">I", vue, fin - 4)[0]
        if crc32(vue[debut + 4:fin - 4]) != crc:
            raise ValueError(f"CRC PNG invalide pour {nom!r}")
        if debut == len(SIGNATURE):
            if nom != b"IHDR" or taille != 13:
                raise ValueError("En-tête PNG invalide")
        elif nom == b"IHDR":
            raise ValueError("En-tête PNG dupliqué")
        if nom not in METADONNEES:
            resultat.extend(vue[debut:fin])
        if nom == b"IDAT" and taille:
            image = True
        if nom == b"IEND":
            if taille or fin != len(vue) or not image:
                raise ValueError("Fin de PNG invalide ou image absente")
            return bytes(resultat)
        debut = fin
    raise ValueError("PNG incomplet")
