"""Déplier les surfaces dont la lumière doit rester continue d'une facette à l'autre."""

import numpy as np


def marquer(objet, geo, groupes):
    nom = objet.name
    if nom.startswith("Coque moulée · embrasure"):
        # Le grand plan aux quatre coins rayonnants partage une seule image.
        direction = (0.0, -np.sign(objet.location.y), 0.0)
    elif nom.startswith("Guichet · fines cannelures"):
        # On prélève l'éclairage à la crête des reliefs de moins de 1 mm.
        # Chaque nervure conserve sa normale et sa réflexion côté lecteur.
        axe = geo.vertices[-4].co - geo.vertices[0].co
        direction = (axe.y / axe.length, -axe.x / axe.length, 0.0)
    elif nom.startswith(("Bandeau · orange", "Bandeau · acajou", "Panneau · grain de skaï")):
        direction = None
    else:
        return
    index = len(groupes) + 1
    groupes[index] = direction
    tag = geo.attributes.new("Secteur de lumière", "INT", "FACE")
    tag.data.foreach_set("value", np.full(len(geo.polygons), index, np.int32))


def plan(d, p, normal, debut, nbre, ids):
    n = np.asarray(d, dtype=np.float64)
    n /= np.linalg.norm(n)
    k = p[debut[ids]] @ n
    sommet = k.max()
    faces = ids[((normal[ids] @ n) > 0.73) & (k > sommet - 0.00061)]
    if not len(faces):
        raise ValueError("Surface introuvable")
    tours = np.concatenate([np.arange(debut[i], debut[i] + nbre[i]) for i in faces])
    base = np.array([[-n[1], n[0], 0.0], [0.0, 0.0, 1.0]])
    xy = p[tours] @ base.T
    orig = xy.min(axis=0)
    dim = np.ptp(xy, axis=0)
    if np.min(dim) < 0.04:
        raise ValueError("Taille de la surface incorrecte")
    carre = np.array([[0, 0], [1, 0], [1, 1], [0, 1]], np.float64)
    points = (carre * dim + orig) @ base + n * (sommet + 0.00025)
    uv = (xy - orig) / dim
    if dim[0] < dim[1]:
        dim = dim[::-1]
        uv = uv[:, ::-1]
        carre = carre[:, ::-1]
    return tours, dim * 1.24, uv, points, carre, [4]


def rouleau(p, normal, debut, nbre, ids):
    """Dérouler le développé vertical du retour avec son rayon variable."""
    ids = ids[(np.abs(normal[ids, 2]) < 0.0004) & (nbre[ids] == 4)]
    sommets = debut[ids, None] + np.arange(4)[None, :]
    points = p[sommets]
    haut = np.ptp(points[:, :, 2], axis=1)
    ids = ids[haut > 0.028]
    troncons = {}
    bouts = {}
    for i in ids:
        t = np.arange(debut[i], debut[i] + 4)
        xy = p[t, :2]
        n = normal[i]
        abscisse = xy @ np.array([-n[1], n[0]])
        a = xy[abscisse.argmin()]
        b = xy[abscisse.argmax()]
        distance = np.linalg.norm(b - a)
        if distance < 0.00001:
            continue

        def cle(v):
            return tuple(np.rint(v * 1000000).astype(np.int32))

        u, v = cle(a), cle(b)
        if u in troncons or v in bouts:
            raise ValueError("Contours ambigus")
        troncons[u] = (v, t, n, distance, np.clip((abscisse - abscisse.min()) / distance, 0, 1))
        bouts[v] = u
    while troncons:
        origine = next((x for x in troncons if x not in bouts), next(iter(troncons)))
        total = 0.0
        morceaux = []
        cle = origine
        while cle in troncons:
            b, t, n, longueur, f = troncons.pop(cle)
            morceaux.append((t, n, total + f * longueur))
            total += longueur
            cle = b
        t = np.concatenate([m[0] for m in morceaux])
        verticale = p[t, 2]
        z = np.min(verticale)
        h = np.ptp(verticale)
        f = np.concatenate([m[2] for m in morceaux])
        xy = np.column_stack([f / total, (verticale - z) / h])
        pts = np.concatenate([p[u] + n * 0.00026 for u, n, _ in morceaux])
        dim = np.array([total, h]) * 1.32
        if total < h:
            dim = dim[::-1]
            xy = xy[:, ::-1]
        yield t, dim, xy, pts, xy, [4] * len(morceaux)


def deplier(g, groupes, p, normal, debut, nbre):
    a = g.attributes.get("Secteur de lumière")
    if not a:
        return
    tags = np.empty(len(a.data), np.int32)
    a.data.foreach_get("value", tags)
    g.attributes.remove(a)
    for index in np.unique(tags):
        if not index:
            continue
        ids = np.flatnonzero(tags == index)
        if groupes[index] is None:
            yield from rouleau(p, normal, debut, nbre, ids)
        else:
            yield plan(groupes[index], p, normal, debut, nbre, ids)
