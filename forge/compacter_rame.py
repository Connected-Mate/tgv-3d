"""Recompresser une rame Blender 5.2 dans le répertoire temporaire d'export."""
import os
from pathlib import Path
import shutil
import struct
import subprocess
import tempfile


def _index(f):
    """Lire la table Zstandard seekable de Blender, sans somme de contrôle."""
    fin = f.seek(0, os.SEEK_END)
    if fin < 25:
        raise ValueError('Fichier Blender tronqué.')
    f.seek(-9, os.SEEK_END)
    n, options, signature = struct.unpack('<IBI', f.read(9))
    debut = fin - 17 - 8*n
    if signature != 0x8F92EAB1 or options or not 0 < n < 100000 or debut <= 0:
        raise ValueError('Table Zstandard Blender absente ou incompatible.')
    f.seek(debut)
    index = bytearray(f.read())
    if struct.unpack_from('<II', index) != (0x184D2A5E, 9 + 8*n):
        raise ValueError('En-tête de table incorrect.')
    tailles = list(struct.iter_unpack('<II', index[8:-9]))
    if (sum(c for c, _ in tailles) != debut or
            not all(0 < c <= 65*1024**2 and 0 < d <= 64*1024**2 for c, d in tailles)):
        raise ValueError('Tailles de trames incorrectes.')
    f.seek(0)
    return index, tailles


def compacter(fichier, portable, niveau=19):
    """Garder la sauvegarde native sans zstd. Valider chaque trame avant remplacement."""
    zstd = shutil.which('zstd')
    if not zstd:
        return 0

    def traiter(bloc, *options):
        return subprocess.check_output([zstd, '--single-thread', '-qc', *options], input=bloc)

    def lire(f, c, d):
        bloc = f.read(c)
        if len(bloc) != c or not bloc.startswith(b'\x28\xb5\x2f\xfd'):
            raise ValueError('Trame Zstandard absente ou tronquée.')
        brut = traiter(bloc, '-d')
        if len(brut) != d:
            raise ValueError('Taille décompressée incorrecte.')
        return bloc, brut

    with tempfile.TemporaryDirectory(dir=fichier.parent) as dossier:
        copie = Path(dossier) / fichier.name
        with fichier.open('rb') as origine, copie.open('xb') as sortie:
            index, tailles = _index(origine)
            for i, (c, d) in enumerate(tailles):
                bloc, brut = lire(origine, c, d)
                if i == 0 and not brut.startswith(b'BLENDER17-01v0502'):
                    raise ValueError('Rame Blender 5.2 attendue.')
                nouveau = traiter(brut, f'-{niveau}', '--no-check', f'--stream-size={d}')
                if len(nouveau) < c:
                    bloc = nouveau
                struct.pack_into('<I', index, 8 + 8*i, len(bloc))
                sortie.write(bloc)
            sortie.write(index)
        gain = fichier.stat().st_size - copie.stat().st_size
        if gain <= 0:
            return 0
        with fichier.open('rb') as origine, copie.open('rb') as sortie:
            _, relues = _index(sortie)
            if len(tailles) != len(relues):
                raise ValueError('Nombre de trames modifié.')
            for i, ((c, d), (c2, d2)) in enumerate(zip(tailles, relues)):
                if d != d2 or lire(origine, c, d)[1] != lire(sortie, c2, d2)[1]:
                    raise ValueError(f'Écart après recompression dans la trame {i}.')
        portable(copie)
        copie.replace(fichier)
        return gain
