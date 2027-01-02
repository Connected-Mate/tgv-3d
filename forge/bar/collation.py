"""Collation du bar Sud-Est, d'après le comptoir photographié en 1981.

Le contenu de la barquette est une évocation. L'original distingue les
couleurs et la disposition, sans permettre d'identifier tous les aliments.
Les formes se dessinent en millimètres depuis le dessous du plateau.
"""

from math import atan2, cos, exp, pi, sin, tau
from random import Random

from dejeuner import _appui, _decaler, _melange, _nervures, _Piece, _teinte, _tomate


def _fermer(piece, sections, *, repli=False, eventail=False):
    """Relier des couronnes de même effectif, puis fermer leurs extrémités."""

    def bout(v):
        if repli:
            # La section repliée est concave. Suivre la pliure jusqu'au chant.
            for j in range(len(v) // 2 - 1):
                piece.faces.append((v[j], v[j + 1], v[-j - 2], v[-j - 1]))
        elif eventail:
            # Les lignes de coupe d'un quartier sont droites. Éviter les
            # triangles dégénérés entre trois sommets sur la même ligne.
            xyz = zip(*(piece.sommets[i] for i in v))
            milieu = piece.point(tuple(sum(axe) / len(v) for axe in xyz))
            for i, j in enumerate(v):
                piece.faces.append((v[i - 1], j, milieu))
        else:
            piece.faces.append(v)

    precedente = None
    for couronne in sections:
        if precedente is None:
            bout(couronne[::-1])
        else:
            piece.bande(precedente, couronne)
        precedente = couronne
    bout(precedente)


def _coins(a, b, r, n=6):
    for k, (i, j) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for q in range(n + 1):
            t = (k + q / n) * pi / 2
            yield i * (a - r) + r * cos(t), j * (b - r) + r * sin(t)


def _plateau():
    # Deux coques embouties. La lèvre blanche coiffe le retour rouge.
    def bac(nom, ton, profils):
        p = _Piece(nom, ton, 0.265)
        _fermer(p, ([p.point((x, y, z)) for x, y in _coins(a, b, r)] for a, b, r, z in profils))
        return p

    yield bac(
        "Plateau rouge coquelicot",
        (192, 44, 21),
        [
            (65, 109, 9, 1.05),
            (69, 113, 9, 0.86),
            (70, 114, 10, 0.21),
            (71, 115, 10, 0),
            (74, 118, 11, 0),
            (76, 120, 11, 0.59),
            (78, 122, 12, 1.67),
            (79, 123, 12, 3.8),
            (83.5, 128, 13, 12.2),
            (85, 130, 13, 13.2),
            (87.1, 132, 13.5, 13.5),
            (88.5, 133.7, 14, 14.4),
            (88.9, 134.25, 14.3, 15.4),
            (88.2, 133.65, 14.3, 16.3),
            (83, 128, 13, 16.5),
            (81.5, 126, 12, 14.3),
            (76.7, 121, 11, 5.3),
            (75, 119, 10, 3.6),
            (72, 116, 10, 2.73),
            (70, 114, 10, 2.52),
        ],
    )
    yield bac(
        "Barquette et jonc ivoire",
        (251, 247, 229),
        [
            (68, 112, 10, 2.5),
            (71.5, 115.5, 10, 2.8),
            (74.45, 118.5, 11, 3.89),
            (76.15, 120.4, 11, 5.5),
            (81.28, 125.45, 12, 15.2),
            (82.7, 127.6, 13, 16.43),
            (88.3, 133.8, 14, 16.46),
            (89.88, 135.42, 14.5, 16.96),
            (90.23, 135.8, 14.5, 17.92),
            (89.82, 135.4, 14.5, 18.86),
            (88.46, 133.85, 14.5, 19.1),
            (82.4, 127, 13, 18.9),
            (80.7, 125.05, 12.7, 18.18),
            (79.9, 124, 12.6, 16.83),
            (74.2, 119, 10, 6.94),
            (72.15, 117.2, 10, 5.35),
            (70, 115, 10, 4.72),
            (67, 112, 10, 4.5),
        ],
    )


def _jambon():
    p = _Piece("Jambon cuit en plis", (210, 135, 123), 0.383, peint=True, surface="chair")
    for k in range(2):
        origine = (-26 + k * 1.6, -92 + 39.7 * k, 4.474)
        phase = 2.1 * k

        def pli(i):
            u = i / 14 - 1
            r = 9.56 + 0.78 * sin(phase + u * 3.65) + 1.2 * u
            b = 0.852 + 0.069 * cos(5 * u + phase)
            # Face posée, demi-tour arrondi puis retour, dont chaque coin
            # retombe différemment suivant le pli que fait la tranche.
            chemin = [(-19.1 + j * 3.7, b) for j in range(8)]
            for j in range(1, 13):
                a = j * pi / 12
                chemin.append((6.8 + r * sin(a), b + r - r * cos(a)))
            retombee = 7.9 + 1.92 * sin(4.5 * u + phase) + 4.4 * u**4
            bout = 25.9 + 1.57 * cos(5.1 * u - phase) - 0.74 * sin(11 * u)
            for j in range(1, 13):
                d = j / 12
                v = 6.8 - bout * d + 2.07 * d**5
                drape = sin(8.43 * u + 2.4 * d + phase) + 0.52 * cos(15 * u + 0.94 * d)
                h = 2 * r + b - retombee * d**1.66 + (2.12 * drape - 0.84) * d
                # La rive libre retombe presque jusqu'au premier pan. Seuls
                # les replis plus serrés gardent un peu de hauteur.
                chute = max(0, (d - 0.27) / 0.73)
                chute = chute * chute * (3 - 2 * chute)
                ourlet = 3.34 + 1.83 * (1 + sin(9.3 * u + phase)) + 0.54 * cos(19 * u)
                h += (ourlet - h) * chute
                chemin.append((v, max(3.66, h)))
            exterieur = []
            interieur = []
            for j, (v, h) in enumerate(chemin):
                s = j / (len(chemin) - 1)
                avant = chemin[max(j - 1, 0)]
                apres = chemin[min(j + 1, len(chemin) - 1)]
                a = atan2(apres[1] - avant[1], apres[0] - avant[0])
                x = 39 * u - 0.0043 * u * v * v + 1.09 * sin(u * 8 + 4 * s)
                x += 0.43 * sin(29 * s + 5.3 * u) * u**4
                y = v * (1 - 0.118 * u**4) + 0.74 * sin(4 * u + phase)
                z = h + (1 - u**4) * max(0, sin(7 * s - 5.2 * u + phase)) * 1.8 * s
                bord = 1 - abs(u)
                lard = exp(-((bord / (0.055 + 0.022 * cos(8 * s + phase))) ** 2))
                lard += exp(-((min(s, 1 - s) / (0.036 + 0.01 * sin(7 * u))) ** 2))
                veine = u + 0.31 * cos(4.7 * s + phase) + 0.055 * sin(21 * s)
                marbre = exp(-224 * veine**2) + 0.58 * exp(-283 * (veine - 0.46) ** 2)
                teinte = _melange(p.couleur, (255, 219, 183), 0.71 * lard + 0.39 * marbre)
                couleur = _teinte(teinte, 0.967 + 0.047 * cos(i * 1.36 + j) + 0.061 * sin(7 * u + 12 * s))
                for face, delta in ((exterieur, b), (interieur, -b)):
                    q = (x, y + delta * sin(a), z - delta * cos(a))
                    face.append(p.point(_decaler(q, origine, 0.042 - 0.075 * k), couleur))
            return exterieur + interieur[::-1]

        _fermer(p, (pli(i) for i in range(29)), repli=True)
    return p


def _petit(piece, origine, angle, rayons, couleur):
    """Petits éclats de gras, pistaches ou pépins, insérés dans la chair."""

    def cercle(z, r):
        return [
            piece.point(
                _decaler(
                    (
                        rayons[0] * r * cos(tau * j / 7),
                        rayons[1] * r * sin(tau * j / 7),
                        z * rayons[2],
                    ),
                    origine,
                    angle,
                ),
                couleur,
            )
            for j in range(7)
        ]

    _fermer(piece, (cercle(z, r) for z, r in [(-1.0, 0.51), (-0.21, 1.0), (0.35, 0.91), (0.89, 0.45)]))


def _terrine(rng):
    p = _Piece("Terrine de campagne", (166, 112, 90), 0.51, peint=True, surface="terrine")
    centre = (-26, 77, 4.46)
    angle = 0.064

    def coin(a, b, r, z, c):
        rang = []
        for x, y in _coins(a, b, r):
            couleur = _teinte(c, rng.uniform(0.85, 1.095))
            rang.append(p.point(_decaler((x, y, z), centre, angle), couleur))
        return rang

    gelee = (178, 99, 47)
    gras = (237, 192, 155)
    _fermer(
        p,
        (
            coin(*v)
            for v in [
                (34, 27, 6, 0, gelee),
                (37, 30, 7, 0.54, gelee),
                (38, 31.25, 7.3, 1.62, gelee),
                (38.54, 31.5, 7.5, 4.1, p.couleur),
                (38.78, 31.86, 8, 17.3, p.couleur),
                (38.6, 31.5, 8, 18.7, gelee),
                (38, 31, 8, 19.3, gras),
                (36.62, 29.4, 7.8, 19.7, gras),
                (35, 27.8, 6, 19.89, p.couleur),
                (30, 24, 5.3, 20, p.couleur),
                (14, 10, 3.2, 20, p.couleur),
            ]
        ),
    )
    tons = [(137, 75, 56), gras, (202, 132, 115), (215, 152, 126), (145, 92, 70), (171, 107, 79)]
    for k in range(38):
        x = rng.uniform(-31, 30)
        y = rng.uniform(-23, 23)
        position = _decaler((x, y, 19.91), centre, angle)
        _petit(
            p,
            position,
            rng.random() * tau,
            (rng.uniform(1.05, 4.7), rng.uniform(0.65, 2.2), 0.73),
            (126, 130, 47) if k % 11 == 0 else rng.choice(tons),
        )
    return p


def _fromage():
    p = _Piece("Pointes de fromage", (248, 221, 147), 0.48, peint=True)
    for position, angle, h in [((-6.2, 0, 4.47), pi + 0.063, 14.4), ((-64, 4, 18.86), -0.11, 12.9)]:

        def pointe(z, k, ton):
            # La croûte ne longe que l'arc du talon.
            u = 61.5 - k
            a = 0.466 - 0.013 * k
            bord = [(u * cos(a * j / 6), u * sin(a * j / 6)) for j in range(-6, 7)]
            points = [(3 + k, -1.63 + 0.23 * k), *bord, (3 + k, 1.63 - 0.23 * k)]
            return [
                p.point(_decaler((x, y, z), position, angle), ton if x > 40 else p.couleur) for x, y in points
            ]

        croute = (179, 84, 38)
        _fermer(
            p,
            (
                pointe(z, k, c)
                for z, k, c in [
                    (0.0, 0.9, p.couleur),
                    (0.39, 0.19, croute),
                    (0.83, 0, croute),
                    (h - 0.73, 0, croute),
                    (h - 0.18, 0.44, croute),
                    (h, 0.84, croute),
                    (h, 1.64, p.couleur),
                ]
            ),
        )
    return p


def _tomates():
    p = _Piece("Demi-tomates", (183, 34, 20), 0.235, peint=True, surface="pulpe")
    for k in (-1, 1):
        centre = (42, 85 * k, 4.46)

        def position(x, y, z):
            return _decaler((23.1 * x, 26.4 * y, 23.45 * (z + 1)), centre, k * 0.37)

        _tomate(p, position, 3 if k < 0 else 4, k * 1.57 + 0.536)
    return p


_QUARTIERS = (((35, -40, 30.8), -0.169), ((31, 40, 30.8), 0.169))


def _oeufs():
    p = _Piece("Quartiers d’œuf", (245, 237, 210), 0.416, peint=True)
    jaune = (236, 173, 43)
    for origine, angle in _QUARTIERS:

        def couronne(u):
            r = 18.7 * (1 - u * u) ** 0.52 * (1 + 0.107 * u)

            def point(v, h):
                return _decaler((26 * u, v * r, h * r), origine, angle)

            def ton(t):
                return _melange(p.couleur, jaune, min(1, max(0, (0.72 - u * u - t * t) * 8)))

            profil = [(point(0, 0), ton(0))]
            profil.extend((point(-0.71 * t, -0.71 * t), ton(t)) for t in (0.53, 0.82, 0.95))
            profil.extend((point(sin(a * pi / 32), -cos(a * pi / 32)), p.couleur) for a in range(-8, 9))
            profil.extend((point(0.71 * t, -0.71 * t), ton(t)) for t in (0.95, 0.82, 0.53))
            return [p.point(a, c) for a, c in profil[12:] + profil[:12]]

        _fermer(p, (couronne(i / 8.13) for i in range(-8, 9)), eventail=True)
    return p


def _verdure(rng):
    appuis = [_appui(o, (26, 16, 18.7), a) for o, a in _QUARTIERS]
    salade = _Piece("Feuilles de laitue", (117, 165, 75), 0.43, peint=True, surface="feuille")
    persil = _Piece("Persil frisé", (41, 97, 32), 0.45, peint=True, surface="feuille")

    def feuille(p, origine, angle, longueur, largeur, levee, phase, c):
        large = p is salade
        epaisseur = 0.38 if large else 0.29

        def point(t, u):
            # L'arc de cercle resserre les points au bout du lobe. Le roulis
            # s'éteint avec sa largeur pour arrondir le bord libre.
            t = (1 - cos(pi * t)) * 0.5
            sinueux = sin(17 * t + phase + 1.6 * u)
            largeur_locale = 0.021 + 0.068 * (1 - t) + 0.88 * sin(pi * t**1.23) ** 0.52
            lobe = 0.14 * sin(18 * t + phase - u) if large else 0.29 * sin(13 * t + u)
            branche = (0.11 if large else 0.24) * sin(13 * t + phase)
            aile = 1 + 0.082 * sin(9 * t + phase) + branche + 0.143 * u * cos(16 * t + phase)
            v = largeur * largeur_locale * (u * aile + 0.13 * sin(t * 5 + phase))
            h = epaisseur - 0.044 + levee * t**1.27
            crete, sillon = _nervures(t, u, phase)
            h += largeur_locale * (0.76 + crete + u * u * largeur * (0.22 + 0.154 * sin(12 * t + phase)))
            h += largeur_locale * (
                sin(5 * u + phase) * t * 0.104 * largeur + levee * 0.095 * t * sin(7 * t + u)
            )
            h += largeur_locale * largeur * (0.25 * lobe * u**2 + 0.154 * u * sin(phase))
            h += 0.083 * levee * t**3 * sin(phase)
            d = t * longueur
            position = _decaler((d, v, max(epaisseur, h)), origine, angle)
            if large:
                for appuyer in appuis:
                    position = (*position[:2], appuyer(*position))
            nervure = (220, 226, 156) if large else (107, 151, 53)
            couleur = _melange(c, nervure, sillon + 0.12 * u**4)
            return position, _teinte(couleur, 0.85 + 0.18 * t + 0.096 * sinueux)

        p.peau(16 if large else 14, 8 if large else 6, epaisseur, point)

    for j in range(14):
        a = tau * j / 14 + (0.18 if j == 10 else 0)
        r = 1 / ((cos(a) / 36) ** 2 + (sin(a) / 59) ** 2) ** 0.5
        # Les feuilles se redressent contre les pointes de fromage.
        # Les autres se resserrent sous les quartiers d'œuf.
        if 6 <= j <= 8:
            r *= 0.69
        elif j in (4, 5, 9, 10):
            r *= 0.85
        largeur = 0.68 if j in (4, 10) else 1.0
        c = rng.choice(((82, 130, 58), (138, 171, 83), (168, 193, 122), (70, 111, 47)))
        feuille(
            salade,
            (27, 0, 4.46),
            a,
            r,
            largeur * rng.uniform(12, 18),
            rng.uniform(19, 31),
            rng.random() * tau,
            c,
        )
    yield salade
    for origine, taille, n in [
        ((26, 1, 13), 22, 8),
        ((32, -1, 22), 20, 7),
        ((-25, 76, 24.24), 14, 5),
        ((-31, -95, 19.5), 12, 4),
    ]:
        for i in range(n):
            angle = tau * i / n + rng.uniform(-0.31, 0.31)
            r = taille * rng.uniform(0.72, 1.21)
            c = rng.choice(((51, 101, 34), (46, 89, 34), (63, 124, 51), (39, 81, 33)))
            feuille(
                persil,
                origine,
                angle,
                r,
                rng.uniform(0.33, 0.56) * r,
                r * rng.uniform(0.55, 1.1),
                rng.random() * tau,
                c,
            )
    # Les deux touffes centrales sont fixées à leurs tiges dans la laitue.
    for dx, dy, z in [(0, 0, 13), (6, -2, 22)]:

        def tige(t, a):
            r = 1.72 - 0.88 * t
            return 26 + dx * t + r * cos(a), 1 + dy * t + r * sin(a), 4.46 + (z - 4.1) * t

        persil.profil([0, 0.42, 0.9, 1], 9, tige)
    yield persil


def _pieces():
    rng = Random(19810801)
    yield from _plateau()
    yield _jambon()
    yield _terrine(rng)
    yield _fromage()
    yield _tomates()
    yield _oeufs()
    yield from _verdure(rng)


def collation(x, y, z, *, rendu=True):
    """Poser la collation en mètres dans la collection active de Blender."""
    import bpy

    objets = []
    for piece in _pieces():
        objet = piece.installer(bpy, (x, y, z), rendu)
        nom = "Sud-Est · " + piece.nom
        objet.name = objet.data.name = objet.data.materials[0].name = nom
        objets.append(objet)
    return objets
