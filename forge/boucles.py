#!/usr/bin/env python3
"""Fabriquer les deux copies de lecture locale de la bande-annonce TGV 3D."""
import argparse
from pathlib import Path
import subprocess
import sys
import tempfile


DEBITS = {"paysage": 3_740_000, "vertical": 3_450_000}
TEST = Path(__file__).resolve().parents[1] / "tests" / "bande-annonce.py"


def verifier(sens, fichier):
    subprocess.run([sys.executable, "-B", TEST, sens, fichier], check=True)


def encoder(sens, source, dossier):
    original = source / f"TGV-3D-{sens}.mp4"
    if not original.is_file() or original.is_symlink():
        raise ValueError(f"Original absent ou lien inattendu · {original.name}")
    verifier(sens, original)
    fichier = dossier / f"{sens}.mp4"
    # Les quatre chapitres et le retour au trio commencent sur une image clé.
    # Réserver plus de débit aux dernières images pour raccorder la boucle.
    options = [
        "ffmpeg", "-nostdin", "-v", "error", "-xerror", "-filter_threads", "1",
        "-threads", "2", "-n", "-i", original, "-map", "0:v:0", "-an", "-sn",
        "-dn", "-map_metadata", "-1", "-c:v", "libx264", "-b:v", str(DEBITS[sens]),
        "-threads:v", "4", "-preset", "veryslow", "-fps_mode:v:0", "passthrough",
        "-passlogfile:v:0", dossier / sens, "-g", "75", "-keyint_min", "1",
        "-profile:v", "high", "-level", "4.1", "-force_key_frames",
        "0,1.4,6.766667,10.166667,13.566667", "-x264-params",
        "ref=4:aq-mode=3:aq-strength=0.82:deblock=-1,-1:zones=438,449,b=1.65",
        "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709",
        "-color_trc", "bt709", "-color_range", "tv",
    ]
    subprocess.run(options + ["-pass", "1", "-f", "null", "-"], check=True)
    subprocess.run(options + ["-pass", "2", "-movflags", "+faststart", fichier], check=True)
    verifier(sens, fichier)
    return fichier


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("originaux", type=Path, help="dossier des deux MP4 originaux")
    parser.add_argument("destination", type=Path, help="nouveau dossier hors de la vitrine")
    args = parser.parse_args()
    cible = args.destination.absolute()
    if cible.is_symlink() or cible.exists():
        parser.error("Le dossier de destination existe déjà.")
    with tempfile.TemporaryDirectory(dir=cible.parent) as tmp:
        travail = Path(tmp)
        produits = [encoder(sens, args.originaux, travail) for sens in DEBITS]
        total = sum(f.stat().st_size for f in produits)
        if total > 15_000_000:
            raise ValueError("Plus de 15 Mo pour les deux copies. Revoir les débits.")
        sortie = travail / "boucles"
        sortie.mkdir()
        for fichier in produits:
            fichier.rename(sortie / fichier.name)
        if cible.exists() or cible.is_symlink():
            raise FileExistsError(cible)
        sortie.rename(cible)
    print(f"Deux vidéos de lecture · {total:,} octets")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError) as erreur:
        raise SystemExit(f"Encodage interrompu · {erreur}")
