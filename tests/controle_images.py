"""Contrôle des 10 ouvertures à 25 i/s de tests/cycle.mjs --deux-cotes.

python3 -B controle_images.py ../controle-portes
python3 -B controle_images.py --essai
python3 -B controle_images.py --leger http://127.0.0.1:8000/

Dépendances numpy et opencv-python. Images 1280 × 665 numérotées à partir de
zéro. Coordonnées et zones propres au cadrage de ce test. Les bilans optionnels
de controle_details.py utilisent la numérotation à partir de 1.

Après vérification des paires et du palier, analyse temporelle des seules vues
0–60. Hors du rectangle de mouvement, écart maximal brut par canal. À l'intérieur,
deux hypothèses par pixel (fond fixe ou mouvement du vantail). Pour les poignées,
boutons et écrans, seul le mouvement de la cible suivie est accepté. Le retour
est un écart de luminance de même signe par rapport aux deux voisines, ±1 pixel,
moins 6 niveaux, moyenne 7 × 7. Le seuil indicatif 9 est celui du scintillement
de controle_details.py. Les sauts unilatéraux aux bords d'occultation sont normaux.
Un test indépendant cherche des filets verticaux immobiles sur la peinture rouge.
Il ne peut exclure tout défaut sous-pixel, de teinte ou de transparence.

Code 0 sans alerte, 1 si revue conseillée, 2 si lecture ou format incorrect.
"""
import argparse
import json
import os
from pathlib import Path
import sys
import subprocess
import tempfile

for k in ('OPENBLAS_NUM_THREADS', 'OMP_NUM_THREADS', 'VECLIB_MAXIMUM_THREADS'):
    os.environ[k] = '1'
import cv2 as cv
import numpy as np

cv.setNumThreads(1)
cv.ocl.setUseOpenCL(False)
X0, Y0, X1, Y1 = 438, 92, 1040, 505
ZONE = np.s_[Y0:Y1, X0:X1]


def cibles(nom):
    rame, cote = nom.split('-')
    gauche = cote == 'gauche'
    if rame == 'm':
        return dict(poignee=(760, 319, 19, 29), bouton=(616 if gauche else 610, 302, 18, 24),
                    ecran=(652 if gauche else 644, 182, 79, 38))
    if rame in ('duplex', 'oceane'):
        return dict(poignee=(737, 314, 26, 52))
    return dict(poignee=(639 if gauche else 633, 270, 27, 38),
                bouton=(568 if gauche else 565, 275, 19, 11))


def suivi(images, rectangle):
    x, y, w, h = rectangle
    motif = images[0][y:y+h, x:x+w]
    pos = []
    for a in images:
        sx, sy = x-5, y-3
        recherche = a[sy:y+h+4, sx:x+w+16]
        _, score, _, (u, v) = cv.minMaxLoc(cv.matchTemplate(recherche, motif, cv.TM_CCOEFF_NORMED))
        x, y = sx+u, sy+v
        pos.append((x, y, score))
    return pos


def intervalles(centre, voisine, dx, dy):
    dec = cv.warpAffine(voisine, np.float32([[1, 0, -dx], [0, 1, -dy]]),
                        centre.shape[::-1], borderMode=cv.BORDER_REPLICATE)
    return (cv.min(cv.subtract(centre, cv.dilate(voisine, None)), cv.subtract(centre, cv.dilate(dec, None))),
            cv.min(cv.subtract(cv.erode(voisine, None), centre), cv.subtract(cv.erode(dec, None), centre)))


def retour(a, b, c, positions):
    x, y, _ = positions[1]
    ap, am = intervalles(b, a, positions[0][0]-x, positions[0][1]-y)
    cp, cm = intervalles(b, c, positions[2][0]-x, positions[2][1]-y)
    return cv.blur(cv.subtract(cv.max(cv.min(ap, cp), cv.min(am, cm)), 6), (7, 7))


def detail(vues, positions, i, rectangle):
    _, _, w, h = rectangle

    def projeter(j):
        u, v, _ = positions[j]
        return vues[j][v-4:v+h+4, u-4:u+w+4]

    a, b, c = [projeter(j) for j in (i-1, i, i+1)]
    m = cv.max(cv.subtract(b, cv.dilate(cv.max(a, c), None)), cv.subtract(cv.erode(cv.min(a, c), None), b))
    return int(cv.blur(cv.subtract(m, 6), (7, 7))[4:-4, 4:-4].max())


def traits_peinture(image):
    b, g, r = cv.split(image)
    rouge = cv.bitwise_and(cv.compare(cv.subtract(r, g), 31, cv.CMP_GT),
                           cv.compare(cv.subtract(r, b), 7, cv.CMP_GT))
    gris = cv.cvtColor(image, cv.COLOR_BGR2GRAY)
    clair = cv.min(cv.subtract(gris[:, 1:-1], gris[:, :-2]), cv.subtract(gris[:, 1:-1], gris[:, 2:]))
    return cv.copyTo(clair, cv.bitwise_and(rouge[:, :-2], rouge[:, 2:]))


def persistance(traits, piste):
    # Une ligne de 5 pixels ou plus, à la même position écran sur au moins
    # 8 vues avec déplacement de la poignée de plus de 2 pixels par image.
    n = np.zeros_like(traits[0])
    for j in range(1, len(piste)):
        if piste[j][0]-piste[j-1][0] > 2:
            n += traits[j] >= 15
    n[traits[0] >= 15] = 0
    _, _, stats, _ = cv.connectedComponentsWithStats(np.uint8(n >= 8))
    return [(int(x+X0+1), int(y+Y0), int(w), int(h), int(n[y:y+h, x:x+w].max()))
            for x, y, w, h, _ in stats[1:] if h >= 5 and w <= 3]


def lire(d):
    def fichier(j):
        return d/f'{j:06}.png'

    vues, traits = [], []
    statique = 0
    for i in range(61):
        brut = fichier(i).read_bytes()
        if brut != fichier(150-i).read_bytes() or (i == 60 and any(brut != fichier(j).read_bytes() for j in range(61, 90))):
            raise ValueError(f'{d.name} asymétrie ou palier instable {i}')
        image = cv.imdecode(np.frombuffer(brut, np.uint8), cv.IMREAD_COLOR)
        if image is None or image.shape != (665, 1280, 3):
            raise ValueError(f'{d.name} taille incorrecte {i}')
        if i == 0:
            ref = image
        ecart = cv.absdiff(image, ref)
        ecart[ZONE] = 0
        statique = max(statique, int(ecart.max()))
        vues.append(cv.cvtColor(image, cv.COLOR_BGR2GRAY))
        traits.append(traits_peinture(image[ZONE]))
    return vues, traits, statique


def analyser(d, anciens=None):
    vues, traits, statique = lire(d)
    regions = cibles(d.name)
    pistes = {k: suivi(vues, r) for k, r in regions.items()}
    piste = pistes['poignee']
    pics = {k: (0, 0) for k in pistes}
    maxi = (0, 0, 0, 0)
    anomalies = []
    tests = []
    if anciens:
        tests = json.loads((anciens/d.name/'bilan.json').read_text())[0]['alertes']
    for i in range(1, 60):
        a, b, c = vues[i-1:i+2]
        carte = retour(a[ZONE], b[ZONE], c[ZONE], piste[i-1:i+2])
        _, v, _, (x, y) = cv.minMaxLoc(carte)
        maxi = max(maxi, (int(v), i, x+X0, y+Y0))
        for t in tests:
            if min(t['image']-1, 151-t['image']) != i:
                continue
            x, y = t['x']-X0, t['y']-Y0
            if 4 <= x < X1-X0-4 and 4 <= y < Y1-Y0-4:
                anomalies.append(int(carte[y-4:y+5, x-4:x+5].max()))
        for nom, positions in pistes.items():
            val = detail(vues, positions, i, regions[nom])
            pics[nom] = max(pics[nom], (val, i))
    defauts = persistance(traits, piste)
    trajets = [p[-1][0]-p[0][0] for p in pistes.values()]
    confiance = min(p[2] for v in pistes.values() for p in v)
    print(d.name, 'fixe', statique, 'trajets', trajets, 'corrélation min.', round(confiance, 3),
          'détails (niveau, image)', pics, 'retour (niveau, image, x, y)', maxi,
          'alertes revues', len(anomalies), '/', len(tests), 'retour max.', max(anomalies, default=0),
          'filets (x, y, l, h, occurrences max.)', defauts, flush=True)
    return (statique >= 9 or maxi[0] >= 9 or any(p[0] >= 9 for p in pics.values())
            or not 110 <= min(trajets) <= max(trajets) <= 230 or confiance < .4
            or len(anomalies) != len(tests) or bool(defauts))


def essai():
    s = np.full((90, 150), 75, np.uint8)
    s[15:48, 34:50] = 150
    s[35:42, 37:44] = 30
    a, b, c = (np.roll(s, j, axis=1) for j in (0, 7, 14))
    positions = suivi([a, b, c], (31, 12, 21, 40))
    if [p[0] for p in positions] != [31, 38, 45] or retour(a, b, c, positions).max():
        raise ValueError('Déplacement régulier mal suivi')
    b[25:37, 42:54] = 255
    if retour(a, b, c, positions).max() < 9:
        raise ValueError('Flash non détecté')
    rouge = np.full((48, 90, 3), (30, 8, 118), np.uint8)
    t = traits_peinture(rouge)
    rouge[10:30, 32] = (85, 99, 135)
    f = traits_peinture(rouge)
    p = [(5*i, 0, 1) for i in range(9)]
    if persistance([t]*9, p) or not persistance([t]+[f]*8, p):
        raise ValueError('Contrôle des traits incorrect')
    print('Déplacement, flash et filet fixe vérifiés')


def leger(url):
    """Analyser les deux côtés d'une rame, puis libérer ces prises avant la suivante."""
    bilan = []
    for rame in ('atlantique', 'duplex', 'm', 'oceane', 'reseau'):
        with tempfile.TemporaryDirectory(prefix='tgv-images-') as tmp:
            sortie = Path(tmp) / 'prises'
            subprocess.run(['node', str(Path(__file__).with_name('cycle.mjs')),
                            url, str(sortie), rame, '--deux-cotes'],
                           env=dict(os.environ, TGV_CYCLE_LIENS='1'), check=True)
            mesures = [f.stat() for f in sortie.glob('*/*.png')]
            taille = {m.st_ino: m.st_size for m in mesures}
            print(rame, len(mesures), 'images,', len(taille), 'fichiers physiques,',
                  round(sum(taille.values()) / 1024**2, 1), 'Mio temporaires', flush=True)
            for cote in ('droit', 'gauche'):
                bilan.append(analyser(sortie / f'{rame}-{cote}'))
        if Path(tmp).exists():
            raise OSError('Les prises temporaires sont encore présentes')
    return int(any(bilan))


def main():
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    cli.add_argument('source', nargs='?', type=Path)
    cli.add_argument('bilans', nargs='?', type=Path)
    cli.add_argument('--essai', action='store_true')
    cli.add_argument('--leger', metavar='URL', help='Site local. Une rame à la fois, sans conserver les captures.')
    args = cli.parse_args()
    if args.leger and (args.source or args.bilans or args.essai):
        cli.error('Utiliser --leger seul avec l’adresse locale')
    try:
        if args.essai:
            essai()
            return 0
        if args.leger:
            return leger(args.leger)
        if not args.source:
            cli.error('Dossier attendu')
        revues = [analyser(args.source/f'{rame}-{cote}', args.bilans)
                  for rame in ('atlantique', 'duplex', 'm', 'oceane', 'reseau') for cote in ('droit', 'gauche')]
        return int(any(revues))
    except (OSError, ValueError, cv.error, subprocess.CalledProcessError) as exc:
        cli.error(str(exc))


if __name__ == '__main__':
    sys.exit(main())
