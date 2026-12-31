"""Cuisson de COLOR_0 linéaire en atlas sRGB, sans réindexer les triangles."""
import numpy as np


def _octets(c):
    p = np.clip(c, 0., 1.)
    rgb = p[..., :3]
    rgb[:] = np.where(rgb <= .0031308, 12.92 * rgb, 1.055 * rgb ** (1 / 2.4) - .055)
    return np.rint(p * 255).astype(np.uint8)


def _ilots(n, tri):
    """Chaque sommet partagé oblige ses triangles à employer la même tuile."""
    parent = np.arange(n, dtype=np.int32)
    while True:
        a, b, d = parent[tri.T]
        if (a == b).all() and (a == d).all():
            break
        racine = np.minimum(a, np.minimum(b, d))
        for p in (a, b, d):
            np.minimum.at(parent, p, racine)
        while not np.array_equal(parent, parent[parent]):
            parent = parent[parent]
    return np.unique(parent, return_inverse=True)[1]


def _triangles(c):
    # Le sommet médian occupe l'angle supérieur gauche. Le quatrième
    # échantillon annule le terme croisé du filtre bilinéaire.
    t = c.reshape(-1, 3, 4)
    ordre = np.argsort(t.sum(axis=2), axis=1, kind='stable')
    i = np.arange(len(t))[:, None]
    bas, milieu, haut = np.moveaxis(t[i, ordre], 1, 0)
    z = np.stack((milieu, bas, haut, bas + haut - milieu), axis=1)
    uv = np.empty((len(t), 3, 2), dtype=np.float64)
    uv[i, ordre] = [[1, 0], [0, 0], [0, 1]]
    # Un aplat doit rester ponctuel, sans dérivée qui activerait les mipmaps.
    uv[(t == t[:, :1]).all(axis=(1, 2))] = .5
    taille = 2
    if np.any((z[:, 3] < -.001) | (z[:, 3] > 1.001)):
        # Quand le quatrième angle sortirait du gamut, éloigner cet angle
        # des points utiles. Les sommets, milieux et centres tombent sur
        # des échantillons exacts de la rampe dans le triangle.
        taille = 7
        u = np.linspace(0, 1, taille)
        z = (milieu[:, None, None, :] + (bas-milieu)[:, None, None, :] * u[None, None, :, None]
             + (haut-milieu)[:, None, None, :] * u[None, :, None, None])
    return _octets(z.reshape(-1, taille, taille, 4)), uv.reshape(-1, 2), np.arange(len(c)) // 3


def _rubans(c, tri):
    # Anneaux des optiques. L'ordre vient des arêtes du maillage, pas de
    # la luminance qui peut revenir en arrière en passant d'un anneau à l'autre.
    t = c[tri]
    if not ((t[:, 0] == t[:, 1]).all(1) | (t[:, 0] == t[:, 2]).all(1)
            | (t[:, 1] == t[:, 2]).all(1)).all():
        return None
    couleurs, k = np.unique(c, axis=0, return_inverse=True)
    k = k.ravel()
    if len(couleurs) > 256:
        return None
    arbre = [set() for _ in couleurs]
    it = k[tri]
    bords = it.min(1) * len(couleurs) + it.max(1)
    for code in np.unique(bords):
        a, b = divmod(int(code), len(couleurs))
        if a != b:
            arbre[a].add(b)
            arbre[b].add(a)
    if any(len(v) > 2 for v in arbre):
        return None
    chemins, vus = [], set()
    for i, voisins in enumerate(arbre):
        if i in vus or len(voisins) > 1:
            continue
        chemin = []
        while i is not None:
            chemin.append(i)
            vus.add(i)
            i = next(iter(arbre[i] - vus), None)
        chemins.append(chemin)
    if len(vus) != len(arbre):
        return None
    largeur = max(map(len, chemins)) + 16
    rangs = np.empty((len(chemins), largeur, 4), dtype=np.uint8)
    uv = np.empty((len(couleurs), 2), dtype=np.float32)
    pixels = _octets(couleurs)
    for j, chemin in enumerate(chemins):
        x = (largeur - len(chemin)) // 2
        rangs[j] = pixels[chemin][np.clip(np.arange(largeur) - x, 0, len(chemin) - 1)]
        uv[chemin, 0] = (x + .5 + np.arange(len(chemin))) / largeur
        uv[chemin, 1] = (j + .5) / len(chemins)
    return np.repeat(rangs, 16, axis=0), uv[k]


def _affiner(pixels, uv, c, g, tri, correction):
    """Réduire le résidu lorsque deux axes ne suffisent pas à la variation."""
    ok = correction[g]
    faces = tri[ok[tri[:, 0]]]
    ix = np.flatnonzero(correction)
    ng = np.cumsum(correction) - 1
    n = pixels.shape[1]
    positions = np.vstack((uv[ok], uv[faces].mean(1))) * (n - 1)
    reference = np.vstack((c[ok], c[faces].mean(1)))
    tile = ng[np.concatenate((g[ok], g[faces[:, 0]]))]
    base = np.clip(positions.astype(int), 0, n - 2)
    a, b = (positions - base).T
    poids = np.column_stack(((1-a)*(1-b), a*(1-b), b*(1-a), a*b))
    coins = (tile*n*n + base[:, 1]*n + base[:, 0])[:, None] + [0, 1, n, n+1]
    tex = pixels[ix].reshape(-1, 4)
    s = np.bincount(coins.ravel(), poids.ravel(), minlength=len(tex))[:, None] + .05
    for _ in range(5):
        delta = reference - np.einsum('ij,ijk->ik', poids, tex[coins])
        mod = np.zeros_like(tex)
        np.add.at(mod, coins, poids[:, :, None] * delta[:, None, :])
        tex += mod / s
    pixels[ix] = tex.reshape(len(ix), n, n, 4)


def _plans(c, g, tri):
    # Une base de deux directions affines par îlot. Le poids local du sRGB
    # protège les composantes sombres, sans courber les dégradés linéaires.
    nb = np.bincount(g)
    moyenne = np.stack([np.bincount(g, v) for v in c.T], axis=1) / nb[:, None]
    poids = np.ones_like(moyenne)
    poids[:, :3] = .43958333 * np.maximum(.0031308, moyenne[:, :3]) ** (-7 / 12)
    d = (c - moyenne[g]) * poids[g]
    cov = np.empty((len(nb), 4, 4))
    for i in range(4):
        for j in range(i + 1):
            cov[:, i, j] = np.bincount(g, d[:, i] * d[:, j])
    axes = np.linalg.eigh(cov, UPLO='L')[1][:, :, -1:-3:-1]
    xy = np.einsum('ij,ijk->ik', d, axes[g])
    lo = np.full((len(nb), 2), np.inf)
    hi = np.full((len(nb), 2), -np.inf)
    np.minimum.at(lo, g, xy)
    np.maximum.at(hi, g, xy)
    taille = hi - lo
    uv = np.divide(xy - lo[g], taille[g], out=np.full_like(xy, .5), where=taille[g] > 1e-8)
    base = axes / poids[:, :, None]
    depart = moyenne + np.einsum('ijk,ik->ij', base, lo)
    pente = base * taille[:, None, :]
    n = 12 if len(nb) <= 32 else 6 if len(nb) <= 512 else 4
    residu = abs(d - np.einsum('ijk,ik->ij', axes[g], xy)).max(1)
    if residu.max() > 5/255 and n == 12:
        n = 30
    u = np.linspace(0, 1, n)
    pixels = (depart[:, None, None, :] + pente[:, None, None, :, 0] * u[None, None, :, None]
              + pente[:, None, None, :, 1] * u[None, :, None, None])
    correction = np.bincount(g, residu > .95/255) > 0
    if correction.any():
        _affiner(pixels, uv, c, g, tri, correction)
    return _octets(pixels), uv, g


def _atlas(tuiles, uv, g):
    n = tuiles.shape[1]
    cle = np.ascontiguousarray(tuiles).reshape(len(tuiles), -1).view(np.dtype(('V', n * n * 4))).ravel()
    _, index, affectation = np.unique(cle, return_index=True, return_inverse=True)
    tuiles = tuiles[index]
    # Les bords répétés protègent l'échantillonnage et les premiers mipmaps.
    cote = 8 if n == 2 else 16 if n <= 7 else 32 if n <= 12 else 64
    marge = (cote - n) // 2
    col = int(np.ceil(np.sqrt(len(tuiles))))
    lig = (len(tuiles) + col - 1) // col
    r = np.clip(np.arange(cote) - marge, 0, n - 1)
    choix = np.minimum(np.arange(col * lig).reshape(lig, col), len(tuiles) - 1)
    pixels = tuiles[choix[:, None, :, None], r[None, :, None, None], r]
    t = affectation[g]
    decalage = np.column_stack((t % col, t // col))
    coords = (decalage * cote + marge + .5 + uv * (n - 1)) / [col * cote, lig * cote]
    return pixels.reshape(lig * cote, col * cote, 4), coords.astype(np.float32)


def palette(c, tri):
    """Transforme RGBA linéaire (N,4) et triangles (F,3) en atlas et UV.

    Les pixels sont RGBA8 sRGB à alpha linéaire. Les UV float32 ont
    leur origine en haut à gauche, avec un couple par sommet original.
    Les îlots dont la couleur dépend de plus de deux axes sont approchés.
    """
    c = np.ascontiguousarray(c, dtype=np.float64)
    tri = np.asarray(tri)
    if c.ndim != 2 or c.shape[1] != 4 or not len(c) or not np.isfinite(c).all():
        raise ValueError('Couleurs RGBA invalides')
    if tri.ndim != 2 or tri.shape[1] != 3 or tri.dtype.kind not in 'iu':
        raise ValueError('Triangles invalides')
    if tri.size and (tri.min() < 0 or tri.max() >= len(c)):
        raise ValueError('Indice hors maillage')
    if tri.size == len(c) and np.array_equal(tri.ravel(), np.arange(len(c))):
        return _atlas(*_triangles(c))
    rubans = _rubans(c, tri)
    if rubans is not None:
        return rubans
    return _atlas(*_plans(c, _ilots(len(c), tri), tri))
