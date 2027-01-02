"""Éclairage de contact des sièges exposés hors voiture.

python3 -B forge/appui_siege.py [--sortie vitrine/sondes]
NumPy, SciPy, Pillow avec WebP. Les deux champs sont calculés dans le
repère du modèle. La maquette et les fichiers d'échange restent sans sol.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd
from modele import Modele

RACINE = Path(__file__).resolve().parents[1]
PAS = .0075
ZERO = np.array([-.795, -.045, -.420])


def grille(fichier):
    """Échantillonner le maillage, y compris les grands triangles des voiles."""
    doc = Modele(fichier)
    solide = np.zeros((160, 176, 112), bool)
    for _, _, prim, _, pts, faces in doc.primitives():
        m = doc.doc['materials'][prim['material']]
        if m.get('alphaMode') == 'BLEND':
            continue
        abc = ((pts - ZERO) / PAS)[faces]
        while len(abc):
            centre = abc.mean(axis=1).astype(int)
            if np.any(centre < 0) or np.any(centre >= solide.shape):
                raise ValueError(f'Gabarit du siège dépassé dans {fichier.name}')
            solide[tuple(centre.T)] = True
            cotes = np.sum((abc - abc[:, [1, 2, 0]])**2, axis=2)
            coupe = cotes.max(axis=1) > .84
            if not coupe.any():
                break
            # Bissection du plus grand côté. Même densité sur le rail fin
            # du piètement et sur la large tôle derrière le dossier.
            i = cotes[coupe].argmax(axis=1)
            a, b, c = abc[coupe][np.arange(len(i)), [(i + n) % 3 for n in range(3)]]
            p = (a + b) * .5
            abc = np.concatenate((np.stack((a,p,c),1), np.stack((p,b,c),1)))
    return nd.binary_fill_holes(nd.binary_closing(solide, iterations=1))


def assombrir(solide):
    # Nappe de visibilité locale sur deux échelles de distance. Moyenne de
    # chaque cube de 2 × 2 × 2 avant de lisser les densités. Une seule
    # luminance, indépendante des tissus et de la couleur du fond.
    masse = solide.reshape(80, 2, 88, 2, 56, 2).mean(axis=(1,3,5), dtype=np.float32)
    masse = .62*nd.gaussian_filter(masse, 1.86, mode='constant') + .38*nd.gaussian_filter(masse, 6.7, mode='constant')
    return masse.transpose(2, 1, 0).reshape(7, 8, 88, 80).transpose(0, 2, 1, 3).reshape(616, 640)


def projection(solide):
    """Projection des volumes vers le sol sous deux diffuseurs de studio."""
    # Chaque rayon touche au plus une fois le sol. Les pièces superposées
    # n'y projettent pas plusieurs ombres de même direction.
    x, y, z = np.asarray(np.where(solide & ~nd.binary_erosion(solide)), dtype=np.float32)
    x += 74.5
    y = np.maximum(0, y - 5.5)
    z += 104.5
    champ = np.zeros((320, 320), np.float32)
    tampon = np.zeros_like(champ)
    for n, rayon, dx, dz, intensite in ((151,1.77,0,0,.49),(99,.73,.365,-.277,.38)):
        for i in range(n):
            angle = 2.39996323 * i
            r = rayon * np.sqrt((i+.5)/n)
            u = np.floor(x + y*np.float32(dx+r*np.cos(angle))).astype(np.int32)
            v = np.floor(z + y*np.float32(dz+r*np.sin(angle))).astype(np.int32)
            ok = (u>=0)&(u<320)&(v>=0)&(v<320)
            tampon.fill(0)
            tampon[v[ok],u[ok]] = intensite/n
            champ += tampon
    # Le dernier décimètre se fond dans le cyclorama.
    q = np.clip(np.minimum(np.arange(320), np.arange(319,-1,-1))/27, 0, 1)
    q = q*q*(3-2*q)
    return nd.gaussian_filter(champ, 1.22) * q[None,:] * q[:,None]


def calculer(fichier, dossier):
    solide = grille(fichier)
    resultat = np.zeros((936, 640), np.uint8)
    resultat[:616] = np.rint(assombrir(solide)*126).astype(np.uint8)*2
    resultat[616:, :320] = np.rint(255*projection(solide)).astype(np.uint8)
    cible = dossier / (fichier.stem+'-appui.webp')
    dossier.mkdir(exist_ok=True, parents=True)
    Image.fromarray(resultat).save(cible, lossless=True, method=5)
    with Image.open(cible) as src:
        if not np.array_equal(np.asarray(src.convert('L')), resultat):
            raise ValueError('Carte de lumière altérée')
    print(cible.name, cible.stat().st_size, flush=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--sortie', type=Path, default=RACINE/'vitrine/sondes')
    a = p.parse_args()
    for f in sorted((RACINE/'glb').glob('*-fauteuil-?.glb')):
        calculer(f, a.sortie)
