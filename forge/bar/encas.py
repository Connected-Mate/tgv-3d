"""Deuxième mange-debout du bar Atlantique, d'après le cliché de 1989.

On distingue une barquette claire, un petit bouchon orange et un papier
replié. La garniture dorée et les détails des plis sont une interprétation.
Les pièces se dessinent en millimètres depuis le dessus du carrelage.
"""

from math import cos, exp, pi, radians, sin
from random import Random

from collation import _coins, _fermer
from dejeuner import _decaler, _melange, _Piece, _teinte


def _centrer(p):
    return _decaler(p, (18, 12, 0), 0.091)


def _barquette():
    """Carton écru, fond embouti, lèvre roulée et quatre pattes de collage."""
    carton = _Piece("Barquette · carton ivoire", (225, 203, 169), 0.625, peint=True)
    sections = []
    # Demi-profondeur, demi-largeur, rayon du pli, hauteur et nuance du papier.
    for a, b, r, h, k in [
        (31, 59, 2, 0.00, 0.92),
        (33.4, 61.2, 2.6, 0, 0.94),
        (34, 62, 3.2, 0.47, 0.96),
        (47.5, 85.5, 4.5, 27.5, 1),
        (49, 87.6, 4.9, 28.1, 1.04),
        (49.3, 88, 5, 28.44, 1.06),
        (49.1, 87.7, 5, 28.86, 1.07),
        (47.5, 85.2, 4.9, 28.73, 1.045),
        (46.9, 85.1, 4.7, 28, 1.04),
        (33.4, 61.4, 3.2, 1.19, 1),
        (32.7, 60.5, 3.1, 0.77, 0.97),
        (30.4, 58.2, 2.7, 0.77, 0.95),
    ]:
        sections.append(
            [carton.point(_centrer((x, y, h)), _teinte(carton.couleur, k)) for x, y in _coins(a, b, r, 4)]
        )
    _fermer(carton, sections, eventail=True)
    for sx in (-1, 1):
        for sy in (-1, 1):
            # La patte suit exactement la pente du grand côté.
            anneaux = []
            for t in (0.055, 0.078, 0.913, 0.947):
                a, b = 34 + 13.5 * t, 62 + 23.5 * t
                ligne = []
                for dep, u in [(0, -1), (0.36, -1), (0.52, -0.88), (0.52, 1), (0, 1)]:
                    v = sy * (b - 5.3 - (5.5 + 13 * t) * (1 - u) / 2)
                    dx = 0.11 + 0.55 * max(0, -u) ** 3
                    q = _centrer((sx * (a + dx + dep), v, 0.47 + 27.03 * t))
                    ligne.append(carton.point(q, _teinte(carton.couleur, 0.91 + 0.07 * t + 0.02 * u)))
                anneaux.append(ligne[:: sx * sy])
            _fermer(carton, anneaux)
    return carton


def _gratin():
    """Croûte cannelée et gratin irrégulier, colorés jusque dans la version portable."""
    p = _Piece("Barquette · portion gratinée", (220, 152, 64), 0.38, peint=True, surface="croûte")
    rng = Random(19890917)
    bulles = [
        (rng.uniform(-28, 28), rng.uniform(-60, 60), rng.uniform(1.7, 5.2), rng.uniform(-0.74, 1.45))
        for _ in range(89)
    ]
    n, m = 29, 57
    sommet = []
    for i in range(n + 1):
        ligne = []
        for j in range(m + 1):
            u, v = 2 * i / n - 1, 2 * j / m - 1
            x, y = 35 * u * (1 - 0.183 * v**6), 69 * v * (1 - 0.094 * u**4)
            distance = min((1 - abs(u)) * 35, (1 - abs(v)) * 69)
            bord = exp(-(((distance - 3.2) / 2.76) ** 2))
            pli = 0.72 * sin(x * 0.85 + y * 0.73) + 0.39 * cos(x * 0.49 - y * 0.39)
            grain = rng.uniform(-1, 1)
            tache = sum(
                a * exp(-(((x - dx) / r) ** 2 + ((y - dy) / (r * 1.2)) ** 2)) for dx, dy, r, a in bulles
            )
            ondes = sin(0.19 * x + 0.29 * y) + 0.63 * cos(0.32 * x - 0.16 * y)
            h = 31.52 + 0.53 * grain + 0.75 * ondes + 1.66 * tache + (2.65 + 1.35 * pli) * bord
            h = max(29.3, h - 1.25 * exp(-(distance**2) / 4))
            c = _melange((253, 213, 127), (189, 98, 21), 0.25 + 0.175 * ondes + 0.27 * grain)
            c = _melange(c, (110, 45, 14), tache * 1.30 + 0.29 * grain)
            c = _melange(c, (147, 68, 23), bord * (0.68 + 0.51 * pli))
            ligne.append(p.point(_centrer((x, y, h)), _teinte(c, 1 + 0.049 * grain)))
        sommet.append(ligne)
    for i in range(n):
        for j in range(m):
            a, b = sommet[i : i + 2]
            p.faces.append((a[j], b[j], b[j + 1], a[j + 1]))

    contour = [a[0] for a in sommet] + sommet[-1][1:] + [a[-1] for a in sommet[-2::-1]] + sommet[0][-2:0:-1]
    bas = None
    for s, z, k in [
        (0.822, 0.77, 0.64),
        (0.873, 1.96, 0.75),
        (0.963, 22, 0.91),
        (1.002, 26.84, 0.92),
        (0.989, 27.72, 0.66),
        (1.011, 28.71, 1.03),
    ]:
        ligne = []
        for idx in contour:
            x, y, _ = p.sommets[idx]
            t = rng.uniform(-1, 1)
            r = s + 0.005 * t
            q = (18 + (x - 18) * r, 12 + (y - 12) * r, z)
            ligne.append(p.point(q, _teinte((198, 129, 59), k + 0.16 * t)))
        if bas:
            p.bande(bas, ligne)
        else:
            milieu = p.point(_centrer((0, 0, z)))
            for j, idx in enumerate(ligne):
                p.faces.append((ligne[j - 1], milieu, idx))
        bas = ligne
    p.bande(bas, contour)
    return p


def _papier():
    """Un seul feuillet. Le revers se rabat sur la première épaisseur, avec son propre chant."""
    p = _Piece("Barquette · papier replié", (240, 238, 230), 0.146, peint=True, indice=1.555)
    epaisseur = 0.39

    def section(u):
        plis_papier = []
        libre = max(0, abs(u) - 0.51) ** 2 * 4
        bord = 27.3 + 0.41 * cos(13 * u)
        rayon = 1.62 + 0.28 * sin(8 * u) + 1.03 * libre

        # La feuille reste comprimée sous le pli central. Les deux chants
        # et le coin libre gardent le relief du papier manipulé.
        def sol(t):
            return 0.15 * max(0, sin(7 * u + t) + cos(4 * t)) + libre * (0.59 + 0.42 * sin(3 * t + 13 * u))

        def point(x, h, k):
            y = 81.5 * u + 0.43 * sin(0.45 * x + 5.1 * u)
            q = _decaler((x, y, h), (-63, -80, 0), 0.147)
            return p.point(q, _teinte(p.couleur, k))

        for interieur in (False, True):
            ligne = []
            e = epaisseur if interieur else 0
            k = 0.945 if interieur else 1.0
            for i in range(10):
                t = i / 9
                x = bord * t - (1 - t) * (30 + 0.64 * sin(17 * u))
                ligne.append(point(x, sol(t) + e, 0.97 * k))

            # Demi-tour sous le bord arrière.
            for i in range(1, 5):
                a = pi * i / 5
                ligne.append(point(bord + (rayon - e) * sin(a), sol(1) + rayon - (rayon - e) * cos(a), k))

            for i in range(13):
                t = i / 12
                x = bord - (49.1 + 2.67 * sin(7 * u) + 1.08 * cos(18 * u)) * t
                crete = exp(-(((u + 0.39 * t - 0.74) / 0.101) ** 2))
                crete += 0.72 * exp(-(((u - 0.48 * t + 0.59) / 0.093) ** 2))
                plis = 0.85 * sin(23 * t + 7 * u) + 0.74 * cos(19 * u + 13 * t) + 0.68 * cos(12 * t - 21 * u)
                fronce = exp(-(((u + 0.35 - 0.8 * t) / 0.067) ** 2))
                releve = 1.9 + 7.84 * crete + 3.33 * fronce + 1.83 * max(0, plis)
                releve += libre * (1.23 + 13.82 * t * max(0, u))
                h = (sol(1) + 2 * rayon) * (1 - t**0.59) + releve * t**0.59
                ligne.append(point(x, h - e, k * (0.975 + 0.037 * plis + 0.061 * crete)))
            plis_papier.append(ligne)
        return plis_papier

    dehors, dedans = zip(*(section(j / 13 - 1) for j in range(27)))
    # Partager la même diagonale de part et d'autre du voile de 390 µm.
    # Dans les plis vifs, des diagonales contraires traverseraient la feuille.
    for grille, sens in ((dehors, 1), (dedans, -1)):
        for a, b in zip(grille, grille[1:]):
            for i in range(len(a) - 1):
                p.faces.append((a[i], b[i], b[i + 1])[::sens])
                p.faces.append((a[i], b[i + 1], a[i + 1])[::sens])

    def tour(g):
        return [r[0] for r in g] + g[-1][1:] + [r[-1] for r in g[-2::-1]] + g[0][-2:0:-1]

    p.bande(tour(dedans), tour(dehors))
    return p


def _capsule():
    """Bouchon indépendant, creux sous sa jupe cannelée."""
    p = _Piece("Barquette · bouchon mandarine", (211, 76, 19), 0.271)
    p.profil(
        [
            (16.6, 17.4, 0),
            (17.25, 16.97, 0),
            (17.25, 0.32, 0),
            (17.58, 0, 0),
            (18.64, 0, 0),
            (18.95, 0.46, 0),
            (18.96, 1.81, 0),
            (18.97, 2.58, 1),
            (18.97, 16.85, 1),
            (18.93, 17.65, 0),
            (18.74, 18.19, 0),
            (18.19, 18.69, 0),
            (16.91, 18.7, 0),
            (16.22, 18.42, 0),
            (15.96, 18.33, 0),
            (1.51, 18.33, 0),
            (0.91, 18.46, 0),
        ],
        96,
        lambda s, t: (
            -47 + (s[0] + s[2] * 0.67 * cos(32 * t)) * cos(t),
            134 + (s[0] + s[2] * 0.67 * cos(32 * t)) * sin(t),
            s[1],
        ),
    )
    return p


def encas(x, y, z, *, rendu=True):
    """Installer les pièces sur le plateau à la cote z, en mètres."""
    import bpy

    centre = (x, y, z)
    carton = _barquette().installer(bpy, centre, rendu)
    portion = _gratin().installer(bpy, centre, rendu)
    papier = _papier().installer(bpy, centre, rendu)
    papier.data.set_sharp_from_angle(angle=radians(42))
    capsule = _capsule().installer(bpy, centre, rendu)
    return [carton, portion, papier, capsule]
