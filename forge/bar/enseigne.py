"""Bandeau et carte du bar Atlantique, présentation de 1989.

Le dessin suit la photographie de Michel Henri, sans en incorporer d’extrait.
Les emballages, le texte du menu et les prix en francs sont des évocations.
Deux plaquettes en mètres, vues depuis −X. Les surfaces imprimées sont
calculées en millimètres depuis le coin supérieur gauche (+Y, +Z).
"""

import math
from functools import lru_cache

import numpy as np  # Fourni avec Blender.


class _Imprime:
    """Tracé dans les tons sRGB à double définition, sans fichier de travail."""

    def __init__(self, largeur, hauteur, densite):
        self.p = densite * 2
        self.rgb = np.zeros((hauteur * self.p, largeur * self.p, 3), dtype=np.uint8)

    def epreuve(self):
        a = self.rgb
        h, w = a.shape[:2]
        return a.reshape(h // 2, 2, w // 2, 2, 3).mean((1, 3), dtype=np.float32).round().astype(np.uint8)

    def degrade(self, x, largeur, debut, fin, haut=0.17, bas=0.86):
        h = len(self.rgb)
        t = np.clip((np.linspace(0, 1, h) - haut) / (bas - haut), 0, 1)
        t = (t * t * (3 - 2 * t))[:, None, None]
        self.rgb[:, round(x * self.p) : round((x + largeur) * self.p)] = (1 - t) * debut + t * fin

    def zone(self, x0, y0, x1, y1):
        p = self.p
        h, w = self.rgb.shape[:2]
        i, j = max(0, int(x0 * p)), max(0, int(y0 * p))
        k, fin = min(w, math.ceil(x1 * p)), min(h, math.ceil(y1 * p))
        return (
            self.rgb[j:fin, i:k],
            (np.arange(i, k) + 0.5)[None, :] / p,
            (np.arange(j, fin) + 0.5)[:, None] / p,
        )

    def forme(self, couleur, points):
        """Remplissage pair/impair des contours, y compris les lettres ajourées."""
        xs, ys = zip(*points)
        pix, x, y = self.zone(min(xs), min(ys), max(xs), max(ys))
        dedans = np.zeros(pix.shape[:2], dtype=bool)
        u, v = points[-1]
        for a, b in points:
            if b != v:
                dedans ^= ((y > v) != (y > b)) & (x < u + (a - u) * (y - v) / (b - v))
            u, v = a, b
        pix[dedans] = couleur

    def bande(self, x, y, w, h, couleur):
        p = self.p
        self.rgb[round(y * p) : round((y + h) * p), round(x * p) : round((x + w) * p)] = couleur

    def rond(self, x, y, rx, ry, couleur):
        pix, u, v = self.zone(x - rx, y - ry, x + rx, y + ry)
        pix[((u - x) / rx) ** 2 + ((v - y) / ry) ** 2 <= 1] = couleur

    def texte(self, texte, x, y, taille, couleur, alignement=0.5, poids=1.1, approche=2.3):
        """Petites capitales dessinées pour la carte, sans dépendance de police."""
        g = taille * self.p / 10
        inter = round(g * approche)
        lettres = [_lettre(c, taille, self.p, poids) for c in texte]
        largeur = sum(largeur for _, largeur in lettres) + inter * (len(lettres) - 1)
        j = round(y * self.p - 4 * g)
        i = round(x * self.p - largeur * alignement)
        for masque, avance in lettres:
            a = i - round(g)
            h, w = masque.shape
            pix = self.rgb[j : j + h, a : a + w]
            if pix.shape[:2] != masque.shape:
                raise ValueError(f"Inscription hors du panneau {texte!r}")
            pix[masque] = couleur
            i += inter + avance
        return largeur / self.p


def _arc(cx, cy, rx, ry, a, b, n=10):
    return [(cx + rx * math.cos(t), cy + ry * math.sin(t)) for t in np.linspace(a, b, n + 1)]


def _lettres():
    pi = math.pi
    rond = _arc(4, 5, 4, 5, 0, 2 * pi, 18)
    demi_p = [(0, 10), (0, 0)] + _arc(4, 2.7, 2.7, 2.7, -pi / 2, pi / 2) + [(0, 5.4)]
    biais = [(0, 0), (7, 10)]
    bas = [(0, 0), (0, 6.6)] + _arc(3.5, 6.6, 3.5, 3.4, pi, 0) + [(7, 0)]
    s = _arc(3.4, 2.46, 3.1, 2.46, -0.3, -4.47) + _arc(3.3, 7.44, 3.4, 2.56, -1.36, 2.94)
    e = [[(6, 0), (0, 0), (0, 10), (6, 10)], [(0, 4.7), (5.5, 4.7)]]
    a = [[(0, 10), (3.8, 0), (7.6, 10)], [(1.2, 6.9), (6.4, 6.9)]]
    return {
        "A": a,
        "À": a + [[(2, -3), (4, -1.6)]],
        "B": [
            [(0, 0), (0, 10)],
            [(0, 0)] + _arc(4, 2.4, 2.4, 2.4, -pi / 2, pi / 2) + [(0, 4.8)],
            [(0, 4.8)] + _arc(4.3, 7.4, 2.6, 2.6, -pi / 2, pi / 2) + [(0, 10)],
        ],
        "C": [_arc(4, 5, 4, 5, -0.59, -2 * pi + 0.59, 16)],
        "Ç": [
            _arc(4, 5, 4, 5, -0.59, -2 * pi + 0.59, 16),
            [(4.4, 10), (3.8, 10.8), (4.8, 11.6), (3.4, 12.5)],
        ],
        "D": [[(0, 0), (0, 10)], [(0, 0)] + _arc(3, 5, 4.5, 5, -pi / 2, pi / 2) + [(0, 10)]],
        "E": e,
        "É": e + [[(3, -1.6), (5, -3)]],
        "È": e + [[(1, -3), (3, -1.6)]],
        "F": [[(6, 0), (0, 0), (0, 10)], e[1]],
        "G": [_arc(4, 5, 4, 5, -0.59, -2 * pi, 17) + [(8, 5), (4.5, 5)], [(8, 5), (8, 10)]],
        "H": [[(0, 0), (0, 10)], [(7, 0), (7, 10)], [(0, 4.7), (7, 4.7)]],
        "I": [[(0, 0), (0, 10)]],
        "Î": [[(0, 0), (0, 10)], [(-1.6, -1.6), (0, -3), (1.6, -1.6)]],
        "J": [[(5.6, 0)] + _arc(2.8, 7.1, 2.8, 2.9, 0, pi)],
        "K": [[(0, 0), (0, 10)], [(6.8, 0), (0, 6.3)], [(3, 3.45), (7.25, 10)]],
        "L": [[(0, 0), (0, 10), (6, 10)]],
        "M": [[(0, 10), (0, 0), (4.5, 10), (9, 0), (9, 10)]],
        "N": [[(0, 10), (0, 0), (7, 10), (7, 0)]],
        "O": [rond],
        "P": [demi_p],
        "Q": [rond, [(5.2, 7.6), (8.2, 10.5)]],
        "R": [demi_p, [(3.7, 5.4), (7, 10)]],
        "S": [s],
        "T": [[(0, 0), (7, 0)], [(3.5, 0), (3.5, 10)]],
        "U": [bas],
        "Û": [bas, [(1.4, -1.45), (3.5, -3.1), (5.6, -1.45)]],
        "V": [[(0, 0), (3.8, 10), (7.6, 0)]],
        "W": [[(0, 0), (2.65, 10), (5, 1.8), (7.35, 10), (10, 0)]],
        "X": [biais, [(0, 10), (7, 0)]],
        "Y": [[(0, 0), (3.65, 5.3), (7.3, 0)], [(3.65, 5.3), (3.65, 10)]],
        "Z": [[(0, 0), (6.9, 0), (0, 10), (6.9, 10)]],
        "0": [_arc(3.2, 5, 3.2, 5, 0, 2 * pi, 18)],
        "1": [[(0.4, 2), (3.5, 0), (3.5, 10)]],
        "2": [_arc(3.2, 2.7, 3.2, 2.7, pi, 2 * pi + 0.8) + [(0.2, 9.3), (0.2, 10), (6.6, 10)]],
        "3": [[(0.5, 0), (6, 0), (2.6, 4)] + _arc(3.2, 7, 3.2, 3, -pi / 2, pi - 0.18)],
        "4": [[(5.2, 10), (5.2, 0), (0, 6.8), (7.2, 6.8)]],
        "5": [[(6, 0), (1.1, 0), (0.45, 4.85)] + _arc(3.2, 6.7, 3.25, 3.3, -2.53, pi - 0.25, 15)],
        "6": [_arc(3.35, 5, 3.3, 5, -0.83, -4.7) + _arc(3.35, 6.85, 3.3, 3.15, pi / 2, -pi, 14)],
        "7": [[(0, 0), (6.6, 0), (2.2, 10)]],
        "8": [
            _arc(3.3, 2.35, 2.84, 2.35, 0, 2 * pi, 14),
            _arc(3.3, 7.35, 3.3, 2.65, 0, 2 * pi, 14),
        ],
        "9": [_arc(3.35, 5, 3.3, 5, 2.3, -1.6) + _arc(3.35, 3.15, 3.3, 3.15, -pi / 2, -2 * pi, 14)],
        "-": [[(0, 5), (4, 5)]],
        "'": [[(1, 0), (0.4, 2.1)]],
        " ": [[(0, 0)], [(3, 0)]],
    }


_TRACES = _lettres()


@lru_cache(maxsize=384)
def _lettre(c, taille, p, poids):
    courbes = _TRACES[c]
    g = taille * p / 10
    x0 = min(x for arc in courbes for x, _ in arc)
    x1 = max(x for arc in courbes for x, _ in arc)
    avance = round((x1 - x0) * g)
    w = avance + 2 * round(g) + 1
    h = math.ceil(18 * g)
    x = (np.arange(w)[None, :] + 0.5 - round(g)) / g + x0
    y = (np.arange(h)[:, None] + 0.5 - 4 * g) / g
    masque = np.zeros((h, w), dtype=bool)
    for arc in courbes:
        for (u, v), (s, t) in zip(arc, arc[1:]):
            a, b = s - u, t - v
            if a * a + b * b < 1e-10:
                continue
            d = np.clip(((x - u) * a + (y - v) * b) / (a * a + b * b), 0, 1)
            masque |= (x - u - d * a) ** 2 + (y - v - d * b) ** 2 <= (0.5 * poids) ** 2
    return masque, avance


# TGV 1990 · tracé de la SNCF vectorisé par Oscar Barral (CC0),
# https://commons.wikimedia.org/wiki/File:Logo_du_TGV_en_1990.svg
# Coordonnées des courbes identiques à celles du module heritage-sigles.mjs.
# Les marques restent la propriété de leurs titulaires.
def _sigle(b):
    def courbe(a, b, c, d):
        return [
            tuple(
                (1 - t) ** 3 * p + 3 * t * (1 - t) ** 2 * q + 3 * (1 - t) * t * t * r + t**3 * s
                for p, q, r, s in zip(a, b, c, d)
            )
            for t in np.linspace(0, 1, 18)
        ]

    craie = (255, 253, 239)
    pieces = [
        [(122.91, 92), (523.91, 92), (500.56, 186), (100.12, 186)],
        [(231.59, 262), (171.33, 509), (292.06, 509), (352.2, 262)],
        [(961.35, 92), (937.83, 186)] + courbe((536.78, 186), (536.78, 186), (597.45, 92), (719.88, 92)),
        courbe((504.09, 262), (481.33, 319.33), (475.5, 509), (662, 509))
        + [(859, 509), (920.09, 262), (738.96, 262), (717, 351), (792.34, 351), (775.45, 421)]
        + courbe((693.45, 421), (594, 421), (595, 331), (614.27, 262)),
        [(1006, 92), (1006, 186), (1130, 186), (1130, 92)],
        [
            (1006, 262),
            (1130, 262),
            (1130, 356.65),
            (1206.5, 262),
            (1357.62, 262),
            (1153.4, 509),
            (1006, 509),
        ],
        [(1267.82, 186), (1420.25, 186), (1500.17, 92), (1345.4, 92)],
    ]
    for points in pieces:
        b.forme(craie, [(1028 + (u - 100) * 0.085, (v - 92) * 0.096 + 59) for u, v in points])

    # Le mot BAR reprend la coupure horizontale et l'inclinaison du sigle.
    def lettre(x, pts):
        b.forme(craie, [(x + u + 0.14 * (40 - v), 59 + v) for u, v in pts])

    lettre(908, [(0, 0), (23, 0), (27, 0.6), (30, 2.7), (32, 6), (32, 9), (0, 9)])
    lettre(
        908,
        [
            (0, 16.3),
            (29, 16.3),
            (27, 20),
            (31, 22),
            (33, 26),
            (33, 32),
            (30, 37),
            (24, 40),
            (0, 40),
            (0, 29),
            (11, 29),
            (11, 32),
            (20, 32),
            (22, 31),
            (22, 27),
            (20, 25),
            (11, 25),
            (11, 29),
            (0, 29),
        ],
    )
    lettre(942, [(11, 9), (16, 0), (26, 0), (29, 9)])
    lettre(
        942,
        [
            (7.2, 16.3),
            (30, 16.3),
            (37.4, 40),
            (26.3, 40),
            (22.5, 25),
            (16.8, 25),
            (10.2, 40),
            (-4.2, 40),
        ],
    )
    lettre(982, [(0, 0), (24, 0), (28, 1), (31, 3), (33, 6.6), (33, 9), (0, 9)])
    lettre(
        982,
        [
            (0, 16.3),
            (32.5, 16.3),
            (30, 21),
            (24, 24.5),
            (32.8, 40),
            (20, 40),
            (12.8, 25),
            (11, 25),
            (11, 40),
            (0, 40),
        ],
    )


def _conditionnement(b, x, y, angle, couleur, genre):
    """Petit dessin en perspective d’un produit et de sa bague de papier."""
    co, si = math.cos(angle), math.sin(angle)

    def forme(c, points):
        b.forme(c, [(x + u * co - v * si, y + u * si + v * co) for u, v in points])

    def bande(u, v, w, h, c):
        forme(c, [(u, v), (u + w, v), (u + w, v + h), (u, v + h)])

    def rond(u, v, rx, ry, c):
        forme(c, _arc(u, v, rx, ry, 0, 2 * math.pi, 28)[:-1])

    vieux_papier = (244, 229, 187)
    ivoire = (254, 248, 225)
    ombre = (77, 57, 38)
    encre = (83, 65, 41)
    alu = (174, 163, 138)
    if genre in ("eau", "jus"):
        # Verres hauts et cannelés. Les transparences font partie de l’affiche imprimée.
        forme(ombre, [(-17, -41), (21, -40), (22, 49), (-12, 48)])
        forme(alu, [(-21, -47), (20, -47), (16, 47), (-17, 47)])
        forme(couleur, [(-18, -31), (17, -31), (14, 43), (-15, 43)])
        rond(-0.5, -47, 20.5, 6.2, ivoire)
        rond(-0.5, -47, 18, 4.7, (95, 91, 67))
        rond(-0.5, -32, 17.7, 4.1, tuple(min(255, v + 35) for v in couleur))
        for u in (-15, -10, 5, 12):
            forme(vieux_papier, [(u, -44), (u + 1.6, -44), (u * 0.82 + 1.3, 43), (u * 0.82, 43)])
        rond(-0.5, 45, 16, 2.5, vieux_papier)
        bande(-7, -57, 2.5, 49, ivoire)
        return
    if genre == "long":
        # Baguettes sous film, vues par l’extrémité de l’étui.
        forme((52, 48, 35), [(-21, -50), (17, -54), (26, -48), (27, 51), (19, 55), (-19, 54)])
        bande(-23, -53, 43, 105, (180, 142, 88))
        forme((124, 83, 42), [(20, -52), (25, -47), (25, 49), (20, 52)])
        for k in (-10, 7):
            rond(k, 0, 8.5, 49, (148, 91, 33))
            rond(k, -3, 8.2, 46, (229, 168, 75))
            rond(k - 2, -4, 5.1, 43, (247, 206, 125))
            for v in (-34, -21, 23, 36):
                forme((188, 124, 57), [(k - 6, v - 3), (k + 5, v + 2), (k + 3, v + 4), (k - 6, v)])
        bande(-3, -34, 3, 69, couleur)
        bande(-21, -52, 1, 103, ivoire)
        bande(17, -48, 0.9, 96, vieux_papier)
        bande(-19, -50, 37, 1, ivoire)
        bande(-22, 13, 44, 4, (122, 92, 61))
        bande(-22, -18, 44, 32, vieux_papier)
        rond(0, -18, 21.8, 16, vieux_papier)
        rond(0, -19, 18.5, 11, couleur)
        bande(-11, -20, 22, 1.8, ivoire)
        for v, h in ((-4, 2), (1, 1.6), (6, 0.9)):
            bande(-14, v, 28, h, encre)
    else:
        # Deux demi-sandwiches triangulaires en quinconce, vue en plongée.
        forme((66, 55, 43), [(-47, -17), (0, -30), (47, -17), (50, 20), (33, 34), (-40, 33)])
        forme((160, 99, 36), [(-48, -24), (45, -24), (45, 14), (33, 30), (-48, 30)])
        forme((113, 79, 44), [(45, -24), (50, -17), (50, 22), (33, 30), (45, 14)])
        bande(-47, -24, 92, 37, (227, 174, 90))
        forme((244, 205, 127), [(-46, -23), (43, -23), (43, 12), (-46, 12)])
        for v, c in (
            (12, (242, 197, 109)),
            (15, (99, 123, 53)),
            (18, (239, 222, 151)),
            (20, couleur),
            (24, (227, 177, 89)),
        ):
            bord = [(-47 + k * 3, v + 1.45 * math.sin(2.35 * k + v)) for k in range(28)]
            forme(c, bord + [(34, v + 4), (-47, v + 4)])
        for u in (-39, 32):
            for v in (-17, -10, -3):
                forme((196, 146, 69), [(u - 5, v - 1), (u + 5, v), (u + 3, v + 1.9), (u - 5, v + 0.5)])
        bande(-20, -24, 40, 38, vieux_papier)
        bande(-22, 13, 44, 17, (198, 177, 129))
        rond(0, -5, 18, 15.2, ivoire)
        rond(0, -5, 15, 12, couleur)
        bande(-9, -7, 18, 1.5, ivoire)
        bande(-8, -3, 16, 0.9, ivoire)
        for v in (18, 21, 24):
            bande(-14, v, 28, 0.8, encre)
        bande(-46, -23, 91, 1.2, ivoire)
        bande(-46, 11, 91, 0.9, ivoire)


def _vignettes():
    b = _Imprime(1160, 147, 2)
    b.degrade(0, 1160, (46, 39, 35), (65, 53, 43), 0, 1)
    limites = [0, 214, 419, 654, 895]
    for i, (g, d) in enumerate(zip(limites, limites[1:])):
        b.degrade(g, d - g, (29 + 2 * i, 35, 35), (190 + 3 * i, 201, 170), 0.08, 0.88)
        b.bande(g, 0, 2.4, 147, (46, 40, 34))
        b.bande(g + 2.4, 0, 0.7, 147, (125, 121, 96))
    b.bande(894, 0, 1, 147, (48, 39, 30))
    rouge = (151, 58, 32)
    vert = (65, 98, 57)
    brun = (111, 76, 45)
    for x, y, c in ((43, 66, vert), (106, 69, rouge), (169, 71, brun), (274, 68, brun)):
        _conditionnement(b, x, y, -0.19, c, "long")
    _conditionnement(b, 356, 73, -0.17, (231, 148, 34), "jus")
    for x, y, c in [(493, 54, rouge), (576, 87, vert), (726, 54, brun), (811, 87, rouge)]:
        _conditionnement(b, x, y, -0.45, c, "triangle")
    for nom, x, y in [
        ("ORANGE", 315, 128),
        ("POULET", 466, 110),
        ("THON", 607, 22),
        ("FROMAGE", 703, 110),
        ("JAMBON", 840, 22),
    ]:
        b.texte(nom, x, y, 5.5, (54, 47, 38) if y > 70 else (233, 223, 195), poids=1.35)
    _sigle(b)
    return b.epreuve()


def _tarif():
    b = _Imprime(213, 553, 4)
    # Papier crème éclairé par le diffuseur vertical de la niche.
    b.degrade(0, 213, (216, 210, 168), (248, 245, 210), 0, 0.19)
    encre = (40, 35, 29)
    terre = (99, 73, 47)
    olive = (86, 89, 61)
    ivoire = (247, 240, 201)
    # Soleil et traits de vitesse inspirés du petit cartouche au-dessus de la liste.
    b.bande(69, 16, 75, 47, olive)
    b.rond(111, 31, 11.8, 11.8, ivoire)
    for i in range(3):
        v = 41 + 7 * i
        b.forme(
            ivoire,
            [(69, v + 3), (110, v - 5), (144, v - 5), (144, v - 1), (111, v - 1), (69, v + 5)],
        )
    b.texte("VOITURE-BAR", 106.5, 72, 8.5, terre, poids=1.54, approche=3.03)
    b.texte("ATLANTIQUE", 106.5, 87, 5.3, terre, approche=3.7)
    rubriques = [
        (
            "RESTAURATION",
            [
                ("SALADE NIÇOISE", 29),
                ("ASSIETTE DE CRUDITÉS", 23),
                ("ASSIETTE DE CHARCUTERIE", 32),
                ("QUICHE LORRAINE", 23),
                ("POULET FROID", 35),
                ("FROMAGE ET PAIN", 14),
            ],
        ),
        (
            "SANDWICHS",
            [
                ("JAMBON BEURRE", 16),
                ("POULET MAYONNAISE", 19),
                ("THON ET CRUDITÉS", 18),
                ("EMMENTAL", 16),
            ],
        ),
        (
            "VIENNOISERIES ET DESSERTS",
            [
                ("CROISSANT", 5),
                ("PAIN AU CHOCOLAT", 6),
                ("TARTE AUX POMMES", 14),
                ("SALADE DE FRUITS", 12),
                ("YAOURT NATURE", 6),
            ],
        ),
        (
            "BOISSONS FRAÎCHES",
            [
                ("EAU MINÉRALE 50 CL", 9),
                ("EAU GAZEUSE 33 CL", 10),
                ("JUS D'ORANGE 20 CL", 11),
                ("LIMONADE 33 CL", 12),
                ("COLA 33 CL", 12),
                ("BIÈRE BLONDE 25 CL", 14),
                ("VIN ROUGE 25 CL", 17),
                ("VIN BLANC 25 CL", 17),
            ],
        ),
        (
            "BOISSONS CHAUDES",
            [("CAFÉ EXPRESS", 7), ("CAFÉ CRÈME", 9), ("THÉ NATURE", 8), ("CHOCOLAT CHAUD", 10)],
        ),
    ]
    y = 110
    for titre, lignes in rubriques:
        b.texte(titre, 106.5, y, 6.7, terre, poids=1.82, approche=3.45)
        y += 15
        for article, f in lignes:
            gauche = b.texte(article, 18, y, 5.95, encre, alignement=0, poids=1.62, approche=3.49)
            prix = b.texte(f"{f} F", 195, y, 5.85, encre, alignement=1, poids=1.68, approche=3.45)
            for u in range(160, math.ceil(22 + gauche), -4):
                if u < 190 - prix:
                    b.rond(u, y + 5.1, 0.36, 0.36, (143, 134, 91))
            y += 11.1
        y += 7.5
    b.bande(62, 514, 89, 0.63, terre)
    b.texte("PRIX NETS EN FRANCS", 106.5, 522, 4.65, terre, poids=1.25)
    b.texte("SERVICE COMPRIS", 106.5, 533, 4.15, terre)
    return b.epreuve()


def _image(identifiant, rgb):
    import bpy

    hauteur, largeur = rgb.shape[:2]
    image = bpy.data.images.new(identifiant, width=largeur, height=hauteur, alpha=False)
    image.colorspace_settings.name = "sRGB"
    rgba = np.ones((hauteur, largeur, 4), dtype=np.float32)
    # Le tampon de Blender part du bas à gauche, contrairement à nos tracés.
    rgba[:, :, :3] = rgb[::-1].astype(np.float32) / 255
    image.pixels.foreach_set(rgba.ravel())
    image.update()
    image.file_format = "PNG"
    image.filepath_raw = "//" + identifiant + ".png"
    image.pack()
    return image


def serviette():
    """Impression bleue inspirée de la photo, avec le même soleil que la carte."""
    b = _Imprime(126, 185, 4)
    papier = (234, 233, 229)
    b.rgb[:] = papier
    # Le cartouche est un dessin original. Le lettrage de 1989 est illisible.
    b.bande(44, 125, 43, 29, (49, 86, 127))
    b.rond(68, 134, 6.6, 6.6, papier)
    for i in range(3):
        v = 140 + 4 * i
        b.forme(papier, [(44, v + 3), (67, v - 2), (87, v - 2), (87, v), (67, v), (44, v + 4)])
    b.bande(44, 156, 43, 1.3, (61, 96, 134))
    b.bande(44, 158.7, 43, 0.74, (71, 103, 143))
    # Microgaufrage en bordure des feuilles de papier.
    for j in range(2):
        for x in range(4, 123, 3):
            for y in (4 + 3 * j, 181 - 3 * j):
                b.rond(x, y, 0.44, 0.44, (216, 212, 206))
        for y in range(10, 177, 3):
            for x in (4 + 3 * j, 122 - 3 * j):
                b.rond(x, y, 0.44, 0.44, (216, 212, 206))
    return _image("atlantique-serviette", b.epreuve())


def _illustration(nom, identifiant, rgb, emission):
    import bpy

    image = _image(identifiant, rgb)
    materiau = bpy.data.materials.new(nom)
    if bpy.app.version < (5, 0, 0):
        materiau.use_nodes = True
    materiau.roughness = 0.32
    materiau.diffuse_color = tuple(float(v) for v in (rgb.mean((0, 1)) / 255) ** 2.2) + (1.0,)
    arbre = materiau.node_tree
    bs = next(n for n in arbre.nodes if n.type == "BSDF_PRINCIPLED")
    bs.inputs["Roughness"].default_value = 0.32
    bs.inputs["Specular IOR Level"].default_value = 0.28
    bs.inputs["Emission Strength"].default_value = emission
    texture = arbre.nodes.new("ShaderNodeTexImage")
    texture.image = image
    texture.extension = "EXTEND"
    texture.location = (bs.location.x - 365, bs.location.y)
    arbre.links.new(texture.outputs["Color"], bs.inputs["Base Color"])
    if emission > 0:
        arbre.links.new(texture.outputs["Color"], bs.inputs["Emission Color"])
    return materiau


def _plaque(nom, centre, largeur, hauteur, materiau):
    """Lame de 2 mm. Le cadre et ses deux filets sont dans le module de l’office."""
    import bpy

    coins = [(1, -1), (-1, -1), (-1, 1), (1, 1)]
    sommets = [(x, u * largeur / 2, v * hauteur / 2) for x in (-0.002, 0.0) for u, v in coins]
    faces = [(0, 1, 2, 3), (7, 6, 5, 4)]
    for i in range(4):
        j = (i + 1) % 4
        faces.append((j, i, i + 4, j + 4))
    maille = bpy.data.meshes.new(nom)
    maille.from_pydata(sommets, [], faces)
    maille.update()
    uv = maille.uv_layers.new(name="UVMap")
    for boucle in maille.loops:
        u, v = coins[boucle.vertex_index % 4]
        uv.data[boucle.index].uv = ((1 - u) / 2, (1 + v) / 2)
    maille.materials.append(materiau)
    objet = bpy.data.objects.new(nom, maille)
    objet.location = centre
    bpy.context.collection.objects.link(objet)
    return objet


# Arc du fronton, repère absolu de la voiture en mètres. L’opaline
# et les deux joncs de sa casquette partagent le même centre.
_COIN = (11.206, -0.137)
_RAYON = 0.297
_N = 22


def _arcade(i, retrait=0.0):
    a = i * math.pi / (2 * _N)
    return (_COIN[0] - (_RAYON - retrait) * math.cos(a), _COIN[1] - (_RAYON - retrait) * math.sin(a))


def arrondi(contour, retrait=0.0):
    """Profil du fronton côté salle, de la façade jusqu’au retour."""
    return [_arcade(i, retrait) for i in range(_N + 1)] + contour[2:]


def enseigne(z):
    """L’enseigne suit la courbe du comptoir au-dessus du potelet."""
    from atelier import structure

    mat = _illustration("Atlantique · bandeau opalin", "atlantique-1989-bandeau", _vignettes(), 0.48)
    # Les quatre vignettes sont à plat. Le sigle blanc commence à
    # quelques centimètres du coude et finit sur la partie cintrée.
    depart = 0.792
    plat = depart - _COIN[1]
    distance = plat + (_RAYON + 0.002) * math.pi / 2
    chemin = []
    for retrait in (-0.0035, -0.0009):
        section = [(10.909 + retrait, depart, 0.0)]
        for i in range(_N + 1):
            x, y = _arcade(i, retrait)
            section.append((x, y, plat + (distance - plat) * i / _N))
        section.append((14.376, -0.434 + retrait, distance + 3.17))
        chemin.append(section)
    # Paire de sommets par coupe, du bas vers le haut, UV au développé.
    n = len(chemin[0])
    sommets, faces, coords = [], [], []
    for section in chemin:
        for x, y, s in section:
            for j in (0, 1):
                sommets.append((x, y, z + (j - 0.5) * 0.147))
                coords.append((min(s / 1.16, 0.997), j))
    for j in range(n - 1):
        a, b = 2 * j, 2 * j + 2 * n
        faces.extend(
            [
                (a, a + 2, a + 3, a + 1),
                (b, b + 1, b + 3, b + 2),
                (a, b, b + 2, a + 2),
                (a + 1, a + 3, b + 3, b + 1),
            ]
        )
    faces.extend([(0, 1, 2 * n + 1, 2 * n), (2 * n - 2, 4 * n - 2, 4 * n - 1, 2 * n - 1)])
    objet = structure("R4 · enseigne cintrée", sommets, faces, mat, lisse=True)
    uv = objet.data.uv_layers.new(name="Impression", do_init=False)
    for boucle in objet.data.loops:
        uv.data[boucle.index].uv = coords[boucle.vertex_index]
    return objet


def carte(x, y, z):
    """Carte rétroéclairée avec des prix illustratifs exprimés en francs."""
    mat = _illustration("Atlantique · menu ivoire", "atlantique-1989-carte", _tarif(), 0.49)
    objet = _plaque("R4 · carte du bar", (x, y, z), 0.213, 0.553, mat)
    objet["Restitution"] = "Les intitulés et les prix en francs sont illustratifs."
    return objet
