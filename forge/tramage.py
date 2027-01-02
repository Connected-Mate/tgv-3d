"""Cuisson des textiles et des emballages glTF pour la texture diffuse USD."""
import numpy as np


def _ilots(uv, c, tri):
    # Le mobilier des salons est exporté en triangles indépendants.
    # Retrouver les panneaux d'un seul tenant, sans souder deux exemplaires
    # de la même étiquette pour les maillages déjà indexés.
    if tri.size == len(uv) and np.unique(tri).size == len(uv):
        sig = np.column_stack((uv, c))
        _, cle = np.unique(sig, axis=0, return_inverse=True)
        faces = cle.ravel()[tri]
    else:
        faces = tri

    racine = np.arange(len(uv))
    while True:
        avant = racine.copy()
        np.minimum.at(racine, faces, racine[faces].min(1, keepdims=True))
        racine = racine[racine]
        if np.array_equal(avant, racine):
            break
    if faces is not tri:
        # Deux accoudoirs symétriques peuvent partager quelques teintes.
        # Chaque panneau est émis d'une traite dans la liste des faces.
        groupes = racine[faces[:, 0]]
        racine[tri] = np.r_[0, np.cumsum(np.diff(groupes) != 0)][:, None]
    return np.unique(racine, return_inverse=True)[1].ravel()


def _plan(uv, ilots, pixels):
    n = ilots.max() + 1
    debut = np.full((n, 2), np.inf)
    fin = np.full((n, 2), -np.inf)
    np.minimum.at(debut, ilots, uv)
    np.maximum.at(fin, ilots, uv)
    hauteur, largeur = pixels.shape[:2]
    # Les rayures des dossiers ont davantage de détail vertical.
    rayures = np.std(pixels[:, :, 0].mean(1)) > 10 and largeur <= 512
    densite = np.array([largeur, hauteur], float)
    if rayures:
        budget = 3_600_000 if hauteur == largeur else 2_500_000
    elif largeur > 1024:
        budget = 4_000_000
    else:
        # Le cuir lisse profite moins d'une haute résolution que le velours.
        budget = 850_000 if np.std(pixels[:, :, 0]) < 10 else 2_350_000
    surface = np.prod((fin - debut) * densite, axis=1).sum()
    if surface > budget:
        rapport = budget / surface
        biais = (.8 if hauteur == largeur else .55) if rayures else 1.
        vertical = min(1., np.sqrt(rapport / biais))
        densite *= (rapport / vertical, vertical)
    limite = (2900 if rayures else 2500) / np.maximum((fin - debut).max(0), .01)
    densite = np.maximum(1, np.rint(np.minimum(densite, limite))).astype(int)
    # Chaque origine est un nombre entier de texels pour maintenir la
    # phase de la trame d'un panneau au suivant, même si les UV sont négatifs.
    origine = np.floor(debut * densite).astype(int) - 8
    taille = np.ceil(fin * densite).astype(int) - origine + 8
    ordre = np.argsort(-taille[:, 1], kind='stable')
    cote = np.sqrt(taille.prod(1).sum())
    meilleur = (True, np.inf)
    for largeur in np.linspace(.7 * cote, 1.7 * cote, 15):
        largeur = max(taille[:, 0].max(), int(largeur))
        proposition = np.empty_like(taille)
        x = y = ligne = 0
        for i in ordre:
            w, h = taille[i]
            if x + w > largeur:
                x = 0
                y += ligne
                ligne = 0
            proposition[i] = (x, y)
            x += w
            ligne = max(ligne, h)
        w, h = (proposition + taille).max(0)
        # Priorité aux agencements lisibles sans réduction sur les appareils
        # limités à 4096 px. À densité égale, conserver tout le tissu.
        grand = max(w, h)
        cout = (grand > 4096, w * h + .05 * grand**2 + 10 * max(0, grand - 4096)**2)
        if cout < meilleur:
            meilleur, place = cout, proposition
    return densite, origine, taille, place


def _reduire(a, largeur):
    """Intégrer chaque intervalle du motif en lumière linéaire."""
    if len(a) == largeur:
        return a
    bords = np.linspace(0, len(a), largeur + 1)
    i = np.minimum(bords.astype(int), len(a) - 1)
    somme = np.empty((len(a) + 1, *a.shape[1:]), dtype=np.float64)
    somme[0] = 0
    np.cumsum(a, axis=0, out=somme[1:], dtype=np.float64)
    integrale = somme[i] + (bords - i)[:, None, None] * a[i]
    return (np.diff(integrale, axis=0) * (largeur / len(a))).astype('f')


def _motif(pixels, densite):
    lut = np.arange(256, dtype='f') / 255
    lut = np.where(lut < .04045, lut / 12.92, ((lut + .055) / 1.055)**2.4)
    a = lut[pixels]
    a[:, :, 3] = pixels[:, :, 3] / 255.
    a = _reduire(a, densite[1])
    return _reduire(a.swapaxes(0, 1), densite[0]).swapaxes(0, 1)


def _plages(longueurs):
    index = np.repeat(np.arange(len(longueurs)), longueurs)
    return index, np.arange(len(index)) - (np.cumsum(longueurs) - longueurs)[index]


def _colorier(teintes, xy, c, tri):
    # Balayage par segments horizontaux. Les triangles plats des extrémités
    # de coussin ne recouvrent aucun texel et sont traités par le débord.
    pts = xy[tri] - .5
    tri = np.take_along_axis(tri, np.argsort(pts[:, :, 1], axis=1), axis=1)
    a, b, d = (xy[tri] - .5).transpose(1, 0, 2)
    u, v = b - a, d - a
    det = u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]
    haut = np.ceil(a[:, 1]).astype(int)
    bas = np.ceil(d[:, 1]).astype(int)
    f, dy = _plages(np.where(np.abs(det) > 1e-8, bas - haut, 0))
    y = haut[f] + dy
    x1 = a[f, 0] + (y - a[f, 1]) * v[f, 0] / v[f, 1]
    sup = (y < b[f, 1])[:, None]
    p = np.where(sup, a[f], b[f])
    q = np.where(sup, b[f], d[f])
    x2 = p[:, 0] + (y - p[:, 1]) * (q[:, 0] - p[:, 0]) / (q[:, 1] - p[:, 1])
    gauche = np.ceil(np.minimum(x1, x2)).astype(int)
    droite = np.ceil(np.maximum(x1, x2)).astype(int)
    # Borner les tableaux intermédiaires même pour les grands dossiers.
    for j in range(0, len(f), 4096):
        sl = slice(j, j + 4096)
        k, dx = _plages(droite[sl] - gauche[sl])
        k += j
        x, yy, t = gauche[k] + dx, y[k], f[k]
        rx, ry = x - a[t, 0], yy - a[t, 1]
        s = ((rx * v[t, 1] - ry * v[t, 0]) / det[t]).astype('f')[:, None]
        r = ((ry * u[t, 0] - rx * u[t, 1]) / det[t]).astype('f')[:, None]
        i0, i1, i2 = tri[t].T
        teintes[yy, x] = (1 - s - r) * c[i0] + s * c[i1] + r * c[i2]


def _etendre(teintes, fond):
    # Prolonger la teinte au-delà des bords pour le filtrage bilinéaire.
    vide = teintes[:, :, 0] < 0
    bord = np.zeros_like(vide)
    bord[1:] |= vide[:-1]
    bord[:-1] |= vide[1:]
    bord[:, 1:] |= vide[:, :-1]
    bord[:, :-1] |= vide[:, 1:]
    y, x = np.nonzero(bord & ~vide)
    for _ in range(12):
        if not len(x):
            break
        yy = np.clip(np.concatenate((y-1, y+1, y, y)), 0, len(vide)-1)
        xx = np.clip(np.concatenate((x, x, x-1, x+1)), 0, vide.shape[1]-1)
        i = np.flatnonzero(vide[yy, xx])
        j = i % len(x)
        yy, xx = yy[i], xx[i]
        teintes[yy, xx] = teintes[y[j], x[j]]
        vide[yy, xx] = False
        y, x = np.unravel_index(np.unique(yy * vide.shape[1] + xx), vide.shape)
    teintes[vide] = fond


def cuire(pixels, uv, c, tri):
    """RGBA sRGB haut en premier, UV glTF transformés, couleurs RGBA linéaires."""
    uv = np.asarray(uv, dtype=float)
    c = np.asarray(c, dtype='f')
    tri = np.asarray(tri, dtype=np.intp)
    ilots = _ilots(uv, c, tri)
    densite, origine, taille, place = _plan(uv, ilots, pixels)
    xy = uv * densite + (place - origine)[ilots]
    largeur, hauteur = (place + taille).max(0)
    teintes = np.full((hauteur, largeur, 4), -1, dtype='f')
    _colorier(teintes, xy, c, tri)
    _etendre(teintes, c.mean(0))
    motif = _motif(pixels, densite)
    sortie = np.empty(teintes.shape, dtype=np.uint8)
    # Le fond inutilisé rejoint la teinte moyenne lors des derniers mipmaps.
    fond = motif.mean((0, 1)) * c.mean(0)
    fond[:3] = np.where(fond[:3] < .0031308, 12.92 * fond[:3],
                        1.055 * fond[:3]**(1/2.4) - .055)
    sortie[:] = np.rint(np.clip(fond, 0, 1) * 255).astype('u1')
    for (x, y), (ox, oy), (w, h) in zip(place, origine, taille):
        xx = (ox + np.arange(w)) % densite[0]
        for j in range(0, h, 128):
            yy = (oy + np.arange(j, min(h, j+128))) % densite[1]
            zone = np.s_[y+j:y+j+len(yy), x:x+w]
            t = teintes[zone] * motif[yy[:, None], xx]
            rgb = np.clip(t[:, :, :3], 0, 1)
            t[:, :, :3] = np.where(rgb < .0031308, 12.92 * rgb, 1.055 * rgb**(1/2.4) - .055)
            sortie[zone] = np.rint(np.clip(t, 0, 1) * 255).astype('u1')
    return sortie, (xy / (largeur, hauteur)).astype('f')
