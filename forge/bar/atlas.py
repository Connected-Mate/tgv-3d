"""Seconde projection propre à la visite. La géométrie des modèles reste en mètres.

Les grandes faces reçoivent des cartes de lumière. Les petits reliefs sont éclairés
par sommet dans le premier huitième de la carte. Seul l'éclairement est calculé,
les couleurs, métaux, vitrages et reflets restent dynamiques à l'écran.
"""

from pathlib import Path

import numpy as np


def tableau(seq, nom, n, dt=np.float32):
    a = np.empty((len(seq), n), dtype=dt)
    seq.foreach_get(nom, a.ravel())
    return a


def ranger(dim, n, largeur, hauteur, bord):
    # Étagères horizontales par hauteur décroissante.
    tailles = np.maximum(3, np.ceil(dim * n).astype(int)) + bord * 2
    ordre = np.lexsort((-tailles[:, 0], -tailles[:, 1]))
    origines = np.zeros_like(tailles)
    lignes = []
    y = 0
    for i in ordre:
        w, h = map(int, tailles[i])
        if w > largeur:
            return
        meilleure = None
        for j, (libre, v) in enumerate(lignes):
            if libre >= w and (meilleure is None or libre < meilleure[0]):
                meilleure = (libre, v, j)
        if meilleure:
            libre, v, j = meilleure
            origines[i] = (largeur - libre, v)
            lignes[j] = (libre - w, v)
        else:
            if y + h > hauteur:
                return
            origines[i] = (0, y)
            lignes.append((largeur - w, y))
            y += h
    return origines + bord, tailles - 2 * bord


def densite(dim, w, h, bord):
    debut = 1
    fin = int(np.ceil(np.sqrt(w * h / (dim[:, 0] * dim[:, 1]).sum()))) + 1
    plan = None
    while debut < fin:
        n = (debut + fin) // 2
        test = ranger(dim, n, w, h, bord)
        if test is None:
            fin = n
        else:
            debut = n + 1
            plan = (n, *test)
    if plan is None:
        raise ValueError("Augmenter la résolution des cartes de lumière")
    return plan


def repartir(groupes, emplacement, largeur, secteurs):
    from plages import deplier

    bord = 4
    marge = largeur // 8
    grandes = []
    donnees = []
    details = []
    for ig, obj in enumerate(groupes):
        g = obj.data
        if not np.allclose(obj.matrix_world, np.eye(4)):
            raise RuntimeError("Coordonnées de la salle attendues")
        coord = tableau(g.vertices, "co", 3)[tableau(g.loops, "vertex_index", 1, np.int32).ravel()]
        normales = tableau(g.corner_normals, "vector", 3)
        eau = tableau(g.polygons, "area", 1).ravel()
        debut = tableau(g.polygons, "loop_start", 1, np.int32).ravel()
        direction = tableau(g.polygons, "normal", 3)
        nbre = tableau(g.polygons, "loop_total", 1, np.int32).ravel()
        petit = np.ones(len(coord), bool)
        for t, dim, uv, plans, xy, nombres in deplier(g, secteurs, coord, direction, debut, nbre):
            if not np.all(petit[t]):
                raise RuntimeError("Développement en double")
            petit[t] = False
            grandes.append((ig, t, dim, uv, plans, xy, nombres))
        for i in np.flatnonzero((eau >= 0.00039) & petit[debut]):
            t = slice(debut[i], debut[i] + nbre[i])
            points = coord[t]
            normale = direction[i]
            if np.ptp(points @ normale) > 0.0005:
                continue
            u0 = np.roll(points, -1, axis=0) - points
            u = u0[np.argmax((u0 * u0).sum(axis=1))]
            u = u / np.linalg.norm(u)
            v = np.cross(normale, u)
            xy = points @ np.stack([u, v], axis=1)
            xy -= xy.min(axis=0)
            dim = xy.max(axis=0)
            if np.min(dim) < 0.003:
                continue
            if dim[0] < dim[1]:
                xy = xy[:, ::-1]
                dim = dim[::-1]
            grandes.append((ig, t, dim, xy / dim, points + normale * 0.00022, xy / dim, [len(points)]))
            petit[t] = False
        donnees.append((g, petit, np.zeros((len(coord), 2), np.float32)))
        details.append(np.hstack((coord[petit], normales[petit])))
    # Regrouper les prélèvements au même endroit et dans le même hémisphère.
    vecteurs = np.concatenate(details)
    # À 50 μm, la nappe et la faïence sous elle ne partagent aucun sommet.
    cle = np.rint(vecteurs * np.array([20000, 20000, 20000, 120, 120, 120])).astype(np.int32)
    _, deb, index = np.unique(cle, axis=0, return_inverse=True, return_index=True)
    index = index.reshape(-1)
    petits = vecteurs[deb]
    assert len(petits) <= largeur * (marge - bord), (len(petits), largeur)
    echantillons = (np.stack((index % largeur, index // largeur), axis=1) + 0.5).astype(np.float32)
    k = 0
    for g, masque, uv in donnees:
        n = int(masque.sum())
        uv[masque] = echantillons[k : k + n]
        k += n
    dim = np.stack([g[2] for g in grandes])
    nb, coin, tailles = densite(dim, largeur, largeur - marge, bord)
    coin[:, 1] += marge
    polygones = []
    cibles = []
    for i, (ig, t, dim, xy, points, sonde, effectif) in enumerate(grandes):
        valeurs = coin[i] + 0.5 + (tailles[i] - 1) * xy
        donnees[ig][2][t] = valeurs
        cibles.append(np.hstack([points, coin[i] + 0.5 + (tailles[i] - 1) * sonde]))
        polygones.extend(effectif)
    for g, _, uv in donnees:
        if len(g.uv_layers) > 1:
            raise RuntimeError(g.name)
        assert np.min(uv) > 0 and np.max(uv) < largeur
        calque = g.uv_layers.new(name="Éclairement", do_init=False)
        calque.uv.foreach_set("vector", (uv / largeur).ravel())
        g.uv_layers.active_index = 0
        g.uv_layers[0].active_render = True
        g.update()
    empreinte = Path(emplacement) / "empreinte.npz"
    np.savez(
        empreinte,
        largeur=largeur,
        polygones=polygones,
        faces=np.concatenate(cibles).astype(np.float32),
        points=petits,
        coin=coin,
        tailles=tailles,
        bord=bord,
    )
    print(
        "Éclairement",
        len(grandes),
        "faces",
        nb,
        "pixels par mètre",
        len(petits),
        "lectures par sommet",
        flush=True,
    )
