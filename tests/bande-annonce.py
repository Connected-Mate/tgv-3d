"""Contrôle du montage TGV 3D avec Python 3, ffprobe et ffmpeg."""

import argparse
import json
import subprocess
from pathlib import Path
from statistics import median

# Indices à partir de zéro, première image du nouveau plan.
RACCORDS = {42, 88, 136, 185, 203, 248, 305, 337, 375, 407}
IMAGES = 450


def verifier_faststart(fichier):
    """Parcourir les boîtes MP4 sans chercher les signatures dans la vidéo."""
    taille = fichier.stat().st_size
    with fichier.open('rb') as flux:
        while flux.tell() + 8 <= taille:
            debut = flux.tell()
            longueur = int.from_bytes(flux.read(4), 'big')
            nom = flux.read(4)
            if longueur == 1:
                longueur = int.from_bytes(flux.read(8), 'big')
            elif longueur == 0:
                longueur = taille - debut
            if longueur < flux.tell() - debut or debut + longueur > taille:
                raise ValueError(f'Boîte MP4 invalide à l’octet {debut}')
            if nom == b'moov':
                return
            if nom == b'mdat':
                break
            flux.seek(debut + longueur)
    raise ValueError('Faststart absent (moov attendu avant mdat)')


def verifier_format(fichier, largeur, hauteur):
    verifier_faststart(fichier)
    infos = json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', '-threads', '2', '-of', 'json',
        '-show_entries', 'stream:format=duration:packet=pts_time', str(fichier)
    ]))
    if len(infos['streams']) != 1:
        raise ValueError('Une seule piste vidéo sans audio est attendue')
    piste = infos['streams'][0]
    attendu = dict(codec_type='video', codec_name='h264', pix_fmt='yuv420p',
                   color_space='bt709', color_transfer='bt709', color_primaries='bt709',
                   width=largeur, height=hauteur, nb_frames='450',
                   r_frame_rate='30/1', avg_frame_rate='30/1')
    for cle, valeur in attendu.items():
        if piste.get(cle) != valeur:
            raise ValueError(f'{cle} attendu {valeur}, obtenu {piste.get(cle)}')
    for source in (piste, infos['format']):
        if abs(float(source.get('duration', 0)) - 15) > 0.0005:
            raise ValueError('Durée attendue de 15 secondes')
    temps = sorted(float(p.get('pts_time', -1)) for p in infos['packets'])
    if len(temps) != IMAGES or any(abs(t - i / 30) > 0.0005 for i, t in enumerate(temps)):
        raise ValueError('Horodatage irrégulier ou décalé à 30 images/s')


def verifier_montage(fichier):
    # Même grille pour les deux formats. Écarts moyens de luminance sur 255.
    taille = 144 * 81
    brut = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-xerror', '-threads', '2', '-i', str(fichier),
        '-filter_threads', '2', '-vf', 'scale=144:81:flags=area', '-pix_fmt', 'gray',
        '-fps_mode', 'passthrough', '-threads', '2', '-f', 'rawvideo', '-'
    ])
    if len(brut) != IMAGES * taille:
        raise ValueError(f'{len(brut) // taille} images décodées sur {IMAGES}')
    images = [brut[i:i + taille] for i in range(0, len(brut), taille)]
    ecarts = []
    for i, image in enumerate(images):
        if sum(image) <= 11 * taille or max(image) <= 60:
            raise ValueError(f'Image noire ou trop sombre à {i}')
        # À zéro, comparer la dernière image à la première.
        ecart = sum(abs(a - b) for a, b in zip(images[i - 1], image)) / taille
        if ecart < 0.25:
            raise ValueError(f'Image figée à {i} (écart {ecart:.2f})')
        ecarts.append(ecart)
    voisinage = median(ecarts[-3:] + ecarts[1:4])
    if not 0.5 * voisinage <= ecarts[0] <= 1.8 * voisinage:
        raise ValueError(f'Boucle discontinue (écart {ecarts[0]:.2f}, voisinage {voisinage:.2f})')
    # Sur les pilotes, le pic en mouvement vaut 10 et la plus petite coupe 12,5.
    coupes = {i for i, ecart in enumerate(ecarts) if ecart >= 11}
    if coupes != RACCORDS:
        raise ValueError(f'Raccords manquants {sorted(RACCORDS - coupes)}, '
                         f'inattendus {sorted(coupes - RACCORDS)}')
    return ecarts[0]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('format', choices=['vertical', 'paysage'])
    parser.add_argument('fichier', type=Path)
    parser.add_argument('--apercu', action='store_true', help='dimensions divisées par deux')
    args = parser.parse_args()
    largeur, hauteur = (540, 960) if args.apercu else (1080, 1920)
    if args.format == 'paysage':
        largeur, hauteur = hauteur, largeur
    try:
        fichier = args.fichier.resolve(strict=True)
        verifier_format(fichier, largeur, hauteur)
        boucle = verifier_montage(fichier)
    except (OSError, ValueError, subprocess.CalledProcessError) as erreur:
        parser.exit(1, f'Échec du contrôle de {args.fichier.name} — {erreur}\n')
    print(f'OK · {fichier.name} · {largeur}×{hauteur} · 450 images · 15 s · '
          f'30 i/s · 10 raccords · écart de boucle {boucle:.2f}/255')


if __name__ == '__main__':
    main()
