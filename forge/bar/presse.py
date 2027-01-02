"""Presse au comptoir des deux voitures-bars.

Titres, dessins, prix et numéros fictifs, inspirés de la présentation des
périodiques d'époque. L'atlas est dessiné en mémoire puis empaqueté dans le
fichier Blender. Aucune police à installer.
"""

from math import ceil, cos, hypot, pi, radians, sin, sqrt
from random import Random

import numpy as np

from enseigne import _TRACES


_TITRES = (
    "Rive ocre",
    "Défi",
    "Vivace",
    "Cap 37",
    "La Ligne du Soir",
    "Sillon 7",
    "Paris dimanche",
    "Écran",
    "Escales",
)
_PAPIER, _NOIR, _OR, _BLEU = 0xF5E9CE, 0x141721, 0xF8B32A, 0x113853
_BRIQUE, _ENCRE = 0xA42816, 0x262528
_LETTRES = {
    **_TRACES,
    "9": [
        [(3.3 + 3.3 * cos(k * pi / 9), 3.12 + 3.12 * sin(k * pi / 9)) for k in range(19)],
        [
            (6.6, 3.12),
            (6.56, 5.3),
            (6.15, 7.8),
            (5.4, 9.12),
            (4.2, 9.78),
            (2.81, 10),
            (1.6, 9.79),
            (0.62, 9.09),
        ],
    ],
    "É": _TRACES["E"] + [[(2.4, -3.55), (5.2, -5.03)]],
    "Ê": _TRACES["E"] + [[(0.9, -1.45), (3, -3.1), (5.1, -1.45)]],
    "Â": _TRACES["A"] + [[(1.7, -1.45), (3.8, -3.1), (5.9, -1.45)]],
    "Ô": _TRACES["O"] + [[(1.7, -1.45), (3.8, -3.1), (5.9, -1.45)]],
    "°": [[(1.3 + 1.3 * cos(k * pi / 6), 1.3 + 1.3 * sin(k * pi / 6)) for k in range(13)]],
    "/": [[(0, 10), (6, 0)]],
    ".": [[(0, 9.7), (0, 10)]],
}


def _tracer(arc, poids, serif, lisse, lettre):
    """Découpe d'une lettre à la plume. Extrémités droites et raccords en onglet."""
    if len(arc) < 2:
        return []
    if lettre == "N":
        r = poids / 2
        y = 0.27 * r if serif else r
        traces = [
            [(-r, -y), (r, -y), (7 + r, 10 + y), (7 - r, 10 + y)],
            *[[(x - r, -y), (x + r, -y), (x + r, 10 + y), (x - r, 10 + y)] for x in (0, 7)],
        ]
        if serif:
            for x, v in ((0, 10), (7, 0)):
                traces.append([(x + a * r, v + b * y) for a, b in ((-2, -1), (2, -1), (2, 1), (-2, 1))])
        return traces
    ferme = hypot(arc[-1][0] - arc[0][0], arc[-1][1] - arc[0][1]) < 0.001
    if ferme:
        arc = arc[:-1]

    def direction(a, b):
        u, v = b[0] - a[0], b[1] - a[1]
        longueur = max(hypot(u, v), 1e-8)
        return u / longueur, v / longueur

    def noeud(i):
        if ferme:
            return arc[i % len(arc)]
        return arc[min(max(i, 0), len(arc) - 1)]

    def tangente(i):
        p, q, r = noeud(i - 1), noeud(i), noeud(i + 1)
        a, b = direction(p, q)
        d, e = direction(q, r)
        if a * d + b * e < 0.50:
            return None
        return direction(p, r)

    if lisse:
        pts = []
        for i, p in enumerate(arc):
            pts.append(p)
            t, u = tangente(i), tangente(i + 1)
            if (t is None and u is None) or (not ferme and i == len(arc) - 1):
                continue
            q = noeud(i + 1)
            d = direction(p, q)
            longueur = hypot(q[0] - p[0], q[1] - p[1])
            for s in (1 / 3, 2 / 3):
                a = s * s * (3 - 2 * s)
                pts.append(
                    tuple(
                        (1 - a) * p[k]
                        + a * q[k]
                        + longueur * ((1 - s) ** 2 * s * (t or d)[k] - s * s * (1 - s) * (u or d)[k])
                        for k in (0, 1)
                    )
                )
        arc = pts

    # Aligner jambages et empattements sur les lignes de base et de capitale.
    facteur = 0.27 if serif else 1
    r = poids / 2
    droit, gauche, pieds = [], [], []
    for i, (u, v) in enumerate(arc):
        p, q, t = ((x, y / facteur) for x, y in (noeud(i - 1), noeud(i), noeud(i + 1)))
        a, b = direction(p, q)
        d, e = direction(q, t)
        k = r / max(1 + a * d + b * e, 0.01)
        dx, dy = (b + e) * k, -(a + d) * k
        m = max(1, hypot(dx, dy) / (r * 1.72))
        dx, dy = dx / m, dy * facteur / m
        if not ferme and i in (0, len(arc) - 1):
            ux, uy = (-d, -e) if i == 0 else (a, b)
            if lettre in "AVWMXYRZ" and abs(uy) > 0.50 and v in (0, 10):
                u, v = u + (ux / abs(uy)) * r * facteur, v + (-1 if v == 0 else 1) * r * facteur
                dx, dy = dx / max(uy * uy, 0.25), 0
            elif lettre == "R" and i == 0 and 1 < v < 8:
                pass
            elif lettre == "A":
                u -= ux * r * 0.24
            else:
                u, v = u + ux * r, v + uy * r * facteur
            if serif and not (lettre in "RPE" and arc[i][0] < 4 and 1 < arc[i][1] < 8):
                a, b = (poids * 0.93, poids * 0.16) if abs(uy) > 0.7 else (poids * 0.11, poids * 0.47)
                pieds.append([(u - a, v - b), (u + a, v - b), (u + a, v + b), (u - a, v + b)])
        elif lettre in "MW" and abs(v - 5) > 4.95:
            dx = (1 if dx > 0 else -1) * r
            dy = 0
        droit.append((u + dx, v + dy))
        gauche.append((u - dx, v - dy))
    if ferme:
        droit.append(droit[0])
        gauche.append(gauche[0])
    return [[droit[j - 1], droit[j], gauche[j], gauche[j - 1]] for j in range(1, len(droit))] + pieds


class _Une:
    """Tracé par balayage sur un format 200 × 300, origine en haut à gauche."""

    def __init__(self, rendu):
        self.largeur = 864 if rendu else 336
        self.sur = 3 if rendu else 4
        self.w = self.largeur * self.sur
        self.h = self.w * 3 // 2
        self.k = self.w / 200
        self.pixels = bytearray(self.w * self.h * 3)

    def epreuve(self):
        # Réduire chaque fascicule à part pour éviter les bavures dans l'atlas
        # et ne jamais conserver plusieurs pages de travail à haute définition.
        rgb = np.frombuffer(self.pixels, np.uint8).reshape((self.h, self.w, 3))
        n = self.sur
        cible = np.zeros((self.h // n, self.w // n, 3), np.uint16)
        for i in range(n):
            for j in range(n):
                cible += rgb[i::n, j::n]
        cible += n * n // 2
        cible //= n * n
        return cible.astype(np.uint8)

    def rect(self, x, y, w, h, c):
        x0, x1 = max(0, round(x * self.k)), min(self.w, round((x + w) * self.k))
        if x1 <= x0:
            return
        ligne = c.to_bytes(3, "big") * (x1 - x0)
        for i in range(max(0, round(y * self.k)), min(self.h, round((y + h) * self.k))):
            a = 3 * (i * self.w + x0)
            self.pixels[a : a + len(ligne)] = ligne

    def fond(self, c):
        self.rect(0, 0, 200, 300, c)

    def rond(self, x, y, r, c, ry=None):
        a, b = self.k * r, self.k * (r if ry is None else ry)
        x, y = x * self.k, y * self.k
        teinte = c.to_bytes(3, "big")
        for i in range(max(0, round(y - b)), min(self.h, round(y + b))):
            bord = a * sqrt(max(0, 1 - ((i + 0.5 - y) / b) ** 2))
            u, v = max(0, round(x - bord)), min(self.w, round(x + bord))
            if v > u:
                debut = 3 * (i * self.w + u)
                self.pixels[debut : debut + 3 * (v - u)] = teinte * (v - u)

    def polygone(self, couleur, *points):
        p = [(x * self.k, y * self.k) for x, y in points]
        bords = list(zip(p, p[1:] + p[:1]))
        teinte = couleur.to_bytes(3, "big")
        ymin, ymax = min(y for x, y in p), max(y for x, y in p)
        for i in range(max(0, int(ymin)), min(self.h, ceil(ymax))):
            ligne = i + 0.5
            intersections = sorted(
                a + (c - a) * (ligne - b) / (d - b)
                for (a, b), (c, d) in bords
                if (b <= ligne < d) or (d <= ligne < b)
            )
            for u, v in zip(intersections[::2], intersections[1::2]):
                x0, x1 = max(0, round(u)), min(self.w, round(v))
                if x0 < x1:
                    debut = 3 * (self.w * i + x0)
                    self.pixels[debut : debut + 3 * (x1 - x0)] = teinte * (x1 - x0)

    def trait(self, couleur, largeur, *points):
        r = 0.5 * largeur
        for (x, y), (a, b) in zip(points, points[1:]):
            scale = r / max(hypot(a - x, b - y), 1e-8)
            u, v = (y - b) * scale, (a - x) * scale
            self.polygone(couleur, (x + u, y + v), (a + u, b + v), (a - u, b - v), (x - u, y - v))

    def titre(self, texte, x, y, w, h, c, poids=1.6, pente=0, serif=False, espace=1.3):
        """Les mêmes lettres que sur la carte, déclinées en romain et en italique.

        Les grandes capitales à empattements sont tracées à la plume. Les pleins,
        les déliés et l'approche varient en unités du cadratin de dix points.
        """
        lettres = []
        avance = 0
        for caractere in texte:
            arcs = _LETTRES[caractere]
            u = [a for arc in arcs for a, _ in arc]
            lettres.append((arcs, avance + poids / 2 - min(u)))
            avance += max(u) - min(u) + poids + espace
        largeur = avance - espace + abs(pente) * 10
        dx, dy = w / largeur, h / (10 + poids)
        for caractere, (arcs, origine) in zip(texte, lettres):
            for arc in arcs:
                for trace in _tracer(arc, poids, serif, h > 8, caractere):
                    self.polygone(
                        c,
                        *(
                            (x + dx * (origine + a + pente * (10 - b)), y + dy * (b + poids / 2))
                            for a, b in trace
                        ),
                    )

    def texte(self, x, y, w, lignes, c=_ENCRE, pas=3.0):
        """Composition des colonnes à petites capitales et alinéas de plomb."""
        hasard = Random(round(71 * x + 97 * y))
        for i in range(lignes):
            u = x + (3.3 if i % 9 == 0 else 0)
            fin = x + (w * hasard.uniform(0.37, 0.84) if i % 9 == 8 else w)
            while u < fin - 0.7:
                largeur = min(fin - u, hasard.uniform(2.4, 8.6))
                self.rect(u, y + pas * i, largeur, hasard.uniform(0.29, 0.41) * pas, c)
                u += largeur + hasard.uniform(0.67, 1.3)


def _portrait(f, x, y, peau, ombre, habit, feutre, chapeau):
    """Profil et col de tailleur en aplats, comme une sérigraphie."""

    def aplat(c, *sommets):
        f.polygone(c, *((x + u, y + v) for u, v in sommets))

    f.rond(x, y, 36, feutre)
    f.rond(x - 24, y + 18, 20, feutre)
    aplat(habit, (-26, 33), (15, 45), (66, 73), (75, 96), (83, 160), (-77, 160), (-58, 61))
    aplat(_NOIR, (-58, 61), (-18, 50), (20, 105), (34, 160), (-43, 160), (-41, 84))
    aplat(ombre, (-8, -8), (23, -22), (38, 8), (32, 12), (30, 28), (10, 28), (16, 69), (-14, 45))
    aplat(
        peau,
        (-2, 3),
        (25, -20),
        (29, -12),
        (28, -7),
        (39, 10),
        (32, 12),
        (30, 22),
        (24, 30),
        (10, 26),
        (-1, 15),
    )
    aplat(ombre, (2, 11), (18, 9), (28, 15), (16, 17))
    aplat(_NOIR, (8, -4), (18, -9), (28, -9), (30, -7), (20, -7))
    aplat(feutre, (13, -1), (27, 0), (31, -3), (27, 2), (22, 3))
    f.rond(x + 23, y + 2, 1.3, _NOIR)
    aplat(0xA12622, (21, 17), (29, 15), (33, 16), (34, 18), (30, 21), (27, 20))
    aplat(feutre, (-19, -8), (7, -23), (1, -4), (-6, 7), (-8, 22), (-26, 14))
    aplat(_PAPIER, (-30, 30), (13, 56), (45, 118), (3, 83))
    aplat(habit, (-18, 46), (-4, 63), (-25, 68), (12, 96), (43, 151), (-5, 104), (-43, 68))
    aplat(_PAPIER, (11, 36), (38, 62), (31, 72), (17, 56))
    f.rond(x - 5, y + 14, 4, _OR)
    f.rond(x - 6.3, y + 12.8, 1.6, _PAPIER)
    f.rond(x - 6.2, y + 26, 5, _PAPIER, 7)
    aplat(
        chapeau,
        (-52, 2),
        (-41, -37),
        (-30, -45),
        (8, -56),
        (18, -51),
        (32, -30),
        (65, -31),
        (34, -20),
        (-61, 8),
    )
    aplat(habit, (-48, -14), (26, -39), (31, -32), (-50, -6))
    aplat(_NOIR, (-61, 8), (60, -30), (42, -19), (-3, -8))
    aplat(_PAPIER, (-42, -37), (-28, -46), (11, -56), (-23, -41))


def _mode(f):
    ocre = 0x984E2D
    f.fond(0xAF7656)
    f.rond(147, 154, 121, 0xC18661)
    f.rond(162, 147, 97, 0xD6A36B)
    f.rect(0, 193, 200, 107, 0x504136)
    f.titre("RIVE OCRE", 10, 10, 180, 44, 0xFFF9E6, 1.52, serif=True, espace=2.2)
    f.rect(10, 55, 180, 0.55, _PAPIER)
    f.titre("LE MENSUEL DE LA MODE", 10, 58, 98, 4, _PAPIER, 1.3)
    f.titre("N° 68   8 F", 144, 58, 46, 4, _PAPIER)
    _portrait(f, 106, 125, 0xF5C082, 0xD38756, 0x344E59, 0x2E211C, 0xF2CF9D)
    f.titre("CÔTÉ", 11, 95, 37, 8, _PAPIER, 2.1, serif=True)
    f.titre("VILLE", 11, 105, 42, 10, _PAPIER, 2.2, serif=True)
    f.rect(11, 119, 38, 0.85, ocre)
    f.titre("VOILES", 11, 124, 39, 7, _PAPIER)
    f.titre("ET LIN", 11, 133, 33, 7, _PAPIER)
    f.rect(0, 257, 200, 43, ocre)
    f.titre("LA MODE EN VOYAGE", 10, 266, 180, 18, _PAPIER, 1.5, serif=True)


def _defi(f, petit):
    # Le millésime se lit entre les numéros du rang inférieur.
    jaune = 0xECAA16 if not petit else 0xDED9B7
    f.fond(0x0D151D)
    for k in range(13):
        f.polygone(0x183341, (k * 20, 300), (k * 20 + 5, 300), (210, 60))
    f.titre("SPÉCIAL MOTEURS", 9, 9, 78, 5.6, _PAPIER, 1.8, pente=0.17)
    f.titre("N° 130  13 F" if petit else "N° 34   9 F", 142, 9, 48, 5.4, _PAPIER)
    f.titre("DÉFI", 11, 34, 174, 37, jaune, 2.95, 0.22, espace=1.99)
    f.titre("89" if petit else "81", 84, 74, 101, 67, jaune, 2.8, 0.14, espace=1.8)
    f.rect(9, 75, 64, 3, 0xB9291A)
    f.titre("ESSAIS", 10, 84, 60, 11, _PAPIER, 2.1, pente=0.1)
    f.titre("ET RECORDS", 10, 98, 60, 10, _PAPIER, 2.1, pente=0.1)
    f.titre("SUR PISTE", 10, 112, 54, 10, _PAPIER, 2.1, pente=0.1)
    for k, c in enumerate([0xCE4C32, jaune, _PAPIER]):
        f.polygone(c, (0, 196 + k * 11), (200, 142 + k * 11), (200, 151 + k * 11), (0, 205 + k * 11))
    for ray in range(36, 24, -3):
        f.rond(131, 229, ray, 0x999A95 if ray % 2 else 0x1C2123)
    f.polygone(0xCE4C32, (0, 228), (62, 193), (94, 189), (103, 199), (94, 230), (0, 255))
    f.rond(131, 229, 18, _NOIR)
    for i in range(7):
        a = i * 2 * pi / 7
        f.rond(131 + 13 * cos(a), 229 + 13 * sin(a), 2.1, 0x86867E)
    f.rond(131, 229, 5, 0xD5D1C4)
    f.titre("FORMULE 1", 11, 268, 163, 20, jaune, 2.3, 0.27)


def _vivace(f):
    f.fond(0x272320)
    f.rect(7, 7, 186, 9, _NOIR)
    f.titre("LE MAGAZINE DU SPECTACLE", 10, 9, 113, 4.7, _PAPIER, 1.5)
    f.titre("N° 219    6 F", 139, 9, 51, 4.7, _PAPIER)
    f.titre("VIVACE", 8, 19, 183, 42, 0xEC3018, 2.56, espace=1.26)
    f.rect(9, 65, 182, 0.8, 0xCD9965)
    f.rond(83, 166, 92, 0x593E32)
    _portrait(f, 67, 132, 0xF2C091, 0xCD784E, 0x8B3122, 0x281E17, 0xA7472A)
    _portrait(f, 127, 162, 0xC78253, 0x8D4333, _BLEU, 0x151C23, 0x162E3E)
    f.rect(8, 221, 146, 69, _NOIR)
    f.rect(9, 215, 95, 8, 0xC72015)
    f.titre("NOUVELLE SCÈNE", 12, 217, 88, 5, _PAPIER, 1.8)
    f.titre("LES VOIX", 14, 229, 112, 19, _PAPIER, 2.8)
    f.titre("DE L'ÉTÉ", 14, 262, 131, 22, _PAPIER, 2.9)


def _cap(f, petit):
    mer = 0x094170
    f.fond(0x358AB8 if not petit else 0x5872AD)
    f.titre("VOILE     CROISIÈRE     RÉGATE", 11, 10, 118, 5.1, _NOIR, 1.8)
    f.titre("N° 112  14 F" if petit else "N° 72   9 F", 145, 10, 44, 5.1, _NOIR)
    f.titre("CAP 37", 10, 19, 180, 31, _NOIR, 2.37, espace=1.4)
    f.rect(11, 54, 178, 1.6, mer)
    f.titre("LES VENTS DE L'ATLANTIQUE", 11, 60, 163, 7, _NOIR, 2.2)
    f.rect(0, 109, 200, 110, 0x539DB7)
    f.rond(51, 138, 26, 0xF8BA51)
    f.polygone(0x295F80, (0, 144), (30, 146), (93, 171), (172, 152), (200, 138), (200, 195), (0, 195))
    f.rect(0, 170, 200, 130, mer)
    f.trait(_NOIR, 1.45, (94, 72), (95, 181))
    f.polygone(_PAPIER, (92, 76), (92, 170), (35, 166))
    f.polygone(0xC0C7BD, (92, 77), (88, 170), (74, 168))
    f.polygone(0xF77929, (98, 86), (101, 169), (171, 170))
    f.polygone(0xCC341B, (100, 130), (100, 140), (155, 150), (146, 140))
    f.titre("37", 65, 135, 17, 10, mer, 2.2, 0.15)
    f.polygone(_NOIR, (28, 174), (177, 174), (161, 188), (54, 188))
    f.polygone(_PAPIER, (28, 174), (177, 174), (174, 177), (33, 177))
    for j in range(41):
        f.rect((j * 91) % 195, 188 + 1.24 * j, 4 + j % 29, 0.94, 0x7FB6CC if j % 3 else _PAPIER)
    f.titre("ÎLES ET CAPS", 11, 246, 170, 20, _PAPIER, 1.8, serif=True, espace=2.2)
    f.titre("DE BELLE-ÎLE À LA ROCHELLE", 11, 275, 166, 7, _PAPIER, 1.4)


def _rubrique(f, x, y, w, titre, n=13):
    f.rect(x, y, w, 0.62, _ENCRE)
    f.titre(titre, x + 0.7, y + 3.46, w - 1.4, 5.7, _ENCRE, 1.97, serif=True, espace=2.2)
    f.texte(x, y + 11.5, w, n, pas=2.15)


def _falaises(f):
    # Illustration en deux encres d'un viaduc courbe sous la neige.
    bleu = 0x45535A
    f.rect(9, 88, 121, 75, 0x928B77)
    f.rond(30, 111, 12, 0xD5C9B5)
    f.polygone(0x5C5C56, (9, 133), (27, 123), (65, 97), (110, 130), (130, 122), (130, 163), (9, 163))
    f.polygone(0xC0BAA8, (34, 118), (65, 97), (96, 120), (76, 111), (66, 105), (57, 111), (59, 106))
    f.polygone(0x36393A, (9, 150), (29, 135), (47, 147), (96, 131), (130, 123), (130, 163), (9, 163))
    f.polygone(0xBDB198, (9, 143), (71, 131), (130, 129), (130, 135), (70, 140), (9, 157))
    for j in range(7):
        x = 24 + j * 16
        y = 157 - j * 3 if j < 4 else 143
        f.rond(x, y, 6, 0x36393A, 11 if j < 4 else 9)
        f.rect(x - 6, y, 12, 163 - y, 0x36393A)
    f.trait(bleu, 1, (9, 141), (71, 129), (130, 127))
    for j in range(9):
        x = 26 + j * 12
        y = 137 - j * 2.35 if j < 4 else 128 - (j - 4) * 0.43
        f.rect(x, y - 10, 0.6, 11, 0x252420)
        f.rect(x - 2, y - 9, 3, 0.6, 0x252420)
    f.polygone(_NOIR, (52, 128), (71, 125), (130, 123), (130, 126), (71, 128), (44, 133))
    f.trait(_PAPIER, 0.47, (59, 129), (76, 126), (130, 124))
    for j in range(4):
        for x in (11, 112):
            x = x + j * 3
            f.polygone(0x21211D, (x, 146 - j * 2), (x + 3, 163), (x - 2, 163))


def _ligne(f, petit=False):
    f.fond(0xF1EAD9)
    f.titre("LA LIGNE DU SOIR", 8, 10, 183, 18.5, _BRIQUE, 1.58, serif=True, espace=2.35)
    f.rect(8, 31, 184, 1, _BRIQUE)
    f.titre(
        "SAMEDI 23 ET DIMANCHE 24 SEPTEMBRE 1989" if petit else "SAMEDI 22 ET DIMANCHE 23 AOÛT 1981",
        9,
        36,
        112,
        4.35,
        _ENCRE,
        1.38,
    )
    f.titre("N° 9911   5 F" if petit else "N° 7428    3 F", 141, 36, 50, 4.35, _ENCRE)
    f.rect(8, 44, 184, 0.68, _ENCRE)
    f.titre("AU FIL DU RAIL", 9, 49, 181, 24, _ENCRE, 2.3, espace=2.19)
    f.titre(
        "LES LIGNES DE LA CÔTE ATLANTIQUE" if petit else "PARIS-LYON     LA LIGNE NOUVELLE SE PRÉPARE",
        9,
        78,
        180,
        4.7,
        _ENCRE,
        1.57,
    )
    _falaises(f)
    f.rect(9, 163, 122, 5.5, 0xF1EAD9)
    _rubrique(f, 135, 88, 56, "EN GARE", 15)
    f.texte(135, 134, 56, 14, pas=2.07)
    f.titre(
        "DE PARIS JUSQU'À L'OCÉAN" if petit else "LES GRANDS CHANTIERS DU SUD-EST",
        9,
        166,
        108,
        3.8,
        _ENCRE,
        1.4,
    )
    for i, nom in enumerate(["ÉCONOMIE", "REGARDS", "SPORTS"]):
        x = 9 + i * 62
        _rubrique(f, x, 174, 57, nom, 21)
        f.texte(x, 247, 57, 18, pas=2.16)
    f.rect(8, 232, 183, 11, _BRIQUE)
    f.titre("EN PAGES 8 ET 9   NOTRE CAHIER DU DIMANCHE", 11, 235, 174, 5, _PAPIER)


def _quai(f):
    # Gravure de presse en trois tons. Les piles et les reflets dans la Seine
    # sont disposés de part et d'autre du tablier.
    gris = 0x635F56
    sable = 0xBCB19D
    f.rect(9, 85, 181, 85, sable)
    f.rond(129, 109, 18, 0xCEC2AB)
    hasard = Random(81)
    for x in range(9, 184, 5):
        h = hasard.uniform(3, 14)
        f.rect(x, 131 - h, 5.75, h, gris)
        f.rect(x + 2, 129 - h, 1, 1.8, gris)
        for k in range(int(h / 3) - 1):
            f.rect(x + 0.6, 132.5 - h + 3 * k, 3.88, 0.8, sable)
    for x in (69, 120, 166):
        f.rond(x, 118, 4, 0x524C46)
        f.rect(x - 4, 118, 8, 16, 0x524C46)
        f.rect(x - 1, 110, 2, 7, _ENCRE)
    # Tour et grands arbres du quai.
    f.polygone(_ENCRE, (28, 136), (39, 116), (45, 91), (46, 88), (47, 91), (53, 116), (64, 136))
    f.polygone(sable, (44, 111), (46, 98), (48, 111))
    f.polygone(sable, (39, 120), (53, 120), (49, 113), (43, 113))
    f.rect(37, 111, 18, 1, _ENCRE)
    f.rect(33, 121, 26, 2, _ENCRE)
    f.rond(46, 136, 9, sable, 11)
    f.rect(9, 132, 181, 11, gris)
    f.rect(9, 143, 181, 27, 0x958D7F)
    for j in range(62):
        f.rect(13 + (j * 47) % 165, 145 + j * 0.38, 3 + j % 9, 0.45, gris)
    for j in range(10):
        f.rond(12 + j * 4, 136 - j % 3, 3.3, 0x363434, 6)
    f.rect(9, 141, 181, 2, _ENCRE)
    for x in (53, 87, 121, 155):
        f.rect(x, 142, 8, 15, _ENCRE)
    f.polygone(_ENCRE, (85, 153), (156, 153), (150, 157), (95, 157))
    f.rect(96, 148, 49, 5, _PAPIER)
    for x in range(98, 144, 6):
        f.rect(x, 149, 4, 3.6, _ENCRE)


def _paris(f):
    f.fond(0xE3DAC4)
    f.rect(9, 8, 183, 31, 0x83321D)
    f.titre("PARIS", 12, 11, 67, 24, _PAPIER, 2.5, serif=True, espace=2.4)
    f.titre("DIMANCHE", 86, 12, 101, 22, _PAPIER, 1.95, 0.15)
    f.titre("23 AOÛT 1981", 10, 43, 52, 4.6, _BRIQUE)
    f.titre("PARIS ET BANLIEUE", 72, 43, 69, 4.6, _ENCRE)
    f.titre("N° 433   4 F", 150, 43, 41, 4.6, _ENCRE)
    f.rect(9, 51, 183, 0.8, _ENCRE)
    f.titre("LA SEINE EN FÊTE", 10, 60, 180, 20, _ENCRE, 2.2, serif=True, espace=2.3)
    _quai(f)
    f.titre("TOUS LES RENDEZ-VOUS SUR LES QUAIS", 9, 173, 114, 3.9, _ENCRE)
    for i, nom in enumerate(["AU FIL DE L'EAU", "LES SPECTACLES"]):
        x = 9 + i * 93
        _rubrique(f, x, 182, 89, nom, 14)
        f.texte(x, 246, 89, 18, pas=2.2)
    f.rect(9, 224, 182, 14, 0x83321D)
    f.titre("EXPOSITIONS  -  THÉÂTRE  -  CINÉMA", 16, 228, 167, 6, _PAPIER)


def _ecran(f):
    f.fond(0xEDE6D2)
    f.rect(8, 8, 182, 1.3, _ENCRE)
    f.titre("ÉCRAN", 9, 19, 96, 23, _BRIQUE, 2.89, espace=1.45)
    f.titre("CINÉMA ET", 114, 17, 75, 10, _BRIQUE, 2.12)
    f.titre("TÉLÉVISION", 114, 32, 75, 10, _BRIQUE, 2.12)
    f.rect(8, 45, 182, 0.76, _ENCRE)
    f.titre("DU 22 AU 28 AOÛT 1981", 9, 48, 82, 4.64, _ENCRE, 1.58)
    f.titre("PROGRAMMES   N° 135   4 F", 102, 48, 87, 4.64, _ENCRE)
    f.rect(8, 56, 182, 0.62, _ENCRE)
    f.titre("LES FILMS DE LA RENTRÉE", 9, 66, 180, 14, _ENCRE, 2.36, serif=True, espace=2.35)
    _rubrique(f, 9, 86, 52, "ENTRETIEN", 32)
    f.rect(66, 86, 124, 80, 0x958A75)
    for k in range(3):
        x = 71 + k * 41
        f.rect(x, 87, 33, 78, 0x403D39)
        f.rect(x + 3, 87, 27, 78, 0x6E6860)
        f.rect(x + 10, 87, 7, 78, 0xB7AB95)
        f.rect(x, 139, 32, 26, _ENCRE)
    f.rect(66, 108, 124, 26, _ENCRE)
    f.rect(68, 111, 120, 20, 0xDBCFB6)
    f.titre("PALACE", 82, 114, 92, 14, _ENCRE, 1.75, espace=3)
    for j in range(13):
        f.rond(70 + 9.4 * j, 135, 1.12, _PAPIER)
    for j in range(7):
        f.rond(78 + 14 * j, 161 - j % 3, 3, _NOIR)
        f.rect(74 + 14 * j, 163 - j % 3, 8, 3 + j % 3, _NOIR)
    f.rect(9, 173, 181, 13, 0x882A18)
    f.titre("CETTE SEMAINE    LE CINÉMA ITALIEN", 14, 177, 170, 5.4, _PAPIER, 1.75)
    for i, nom in enumerate(["SAMEDI", "DIMANCHE", "LUNDI", "MARDI"]):
        _rubrique(f, 9 + i * 46, 191, 43, nom, 38)


def _sillon(f, petit):
    orange, flanc = (0xE94A17, 0xF5E9CE) if not petit else (0xA7B3B7, 0x284E87)
    f.fond(0xECAA31)
    f.titre("N° 48   AOÛT 1981" if not petit else "N° 144   SEPTEMBRE 1989", 10, 8, 83, 4.6, _NOIR, 1.56)
    f.titre("SILLON 7", 10, 16, 137, 34, 0xBC2913, 3.04, 0.12, espace=1.48)
    f.polygone(0xF8D874, (144, 3), (200, 3), (200, 59))
    f.trait(0x852D18, 1, (143, 2), (200, 60))
    f.trait(0x852D18, 0.46, (147, 2), (200, 56))
    f.titre("7 F" if not petit else "12 F", 165, 9, 25, 11, 0x8B2816, 2.4)
    f.rect(0, 55, 200, 12, 0x312320)
    f.titre("LA REVUE DES GRANDS VOYAGES", 11, 58, 176, 6.45, 0xFCCA50, 2.02, espace=2.2)
    f.rect(0, 68, 200, 173, 0x7394A5)
    f.rond(150, 101, 21, 0xF7D997)
    f.polygone(
        0x4D6B79,
        (0, 109),
        (35, 90),
        (51, 101),
        (84, 77),
        (128, 112),
        (162, 95),
        (200, 112),
        (200, 196),
        (0, 195),
    )
    f.polygone(0xD6DCD1, (31, 116), (84, 77), (128, 112), (91, 94), (77, 100), (80, 90), (54, 113), (53, 106))
    f.polygone(
        0x334E58,
        (0, 138),
        (47, 108),
        (61, 118),
        (85, 112),
        (106, 127),
        (176, 103),
        (200, 118),
        (200, 222),
        (0, 225),
    )
    f.polygone(0x455356, (0, 150), (200, 128), (200, 218), (0, 225))
    for j in range(19):
        x = 126 + j * 4.6
        f.polygone(_BLEU, (x, 186), (x + 3, 126 + 13 * sin(3 * j)), (x + 6, 194))
    f.rect(0, 189, 200, 55, 0xA49F91)
    f.trait(_PAPIER, 1, (0, 195), (200, 230))
    f.trait(_NOIR, 2, (0, 196), (200, 233))
    f.trait(_PAPIER, 2, (0, 231), (175, 244))
    f.trait(_NOIR, 2, (0, 234), (117, 244))
    for x in (29, 128):
        f.rect(x, 89, 1.75, 54, 0x26373C)
        f.trait(0x26373C, 0.78, (x, 92), (x + 18, 100), (x + 18, 104))
        f.trait(0x26373C, 1, (x, 108), (x + 18, 100))
    f.trait(0x26373C, 0.56, (0, 97), (47, 104), (146, 104), (200, 96))
    f.trait(_NOIR, 1.6, (46, 117), (34, 108), (51, 105), (57, 106))
    f.trait(_NOIR, 1, (41, 104), (60, 104))
    f.polygone(_NOIR, (0, 107), (118, 128), (163, 169), (190, 179), (188, 208), (156, 216), (0, 229))
    for x in (37, 74):
        f.rond(x, 209, 15, 0x101A1F)
        f.rond(x, 209, 10, 0x263738)
        f.rond(x, 209, 4, 0x101A1F)
    f.polygone(
        orange,
        (0, 104),
        (102, 120),
        (123, 125),
        (142, 145),
        (185, 170),
        (192, 181),
        (191, 198),
        (187, 202),
        (107, 208),
        (97, 191),
        (0, 195),
    )
    f.polygone(0x9D9690, (0, 103), (100, 119), (125, 125), (143, 146), (101, 139), (88, 124), (0, 113))
    f.polygone(_NOIR, (0, 106), (72, 117), (79, 126), (0, 116))
    for x in range(3, 72, 5):
        f.trait(0x93908A, 0.56, (x, 106 + x * 0.155), (x + 1, 116 + x * 0.129))
    f.polygone(flanc, (0, 129), (92, 138), (92, 181), (0, 183))
    f.polygone(_NOIR, (0, 131), (87, 139), (87, 168), (0, 167))
    f.polygone(flanc, (91, 172), (124, 175), (161, 183), (160, 192), (91, 185))
    f.polygone(0x142332, (97, 124), (107, 128), (110, 140), (100, 138))
    f.polygone(0x142332, (112, 125), (124, 128), (141, 145), (112, 140))
    f.polygone(0x517181, (117, 127), (121, 128), (132, 143), (127, 142))
    f.trait(0xB0401F if not petit else _BLEU, 0.73, (163, 203), (163, 180), (157, 175), (149, 173))
    f.polygone(_NOIR, (128, 163), (161, 163), (168, 169), (134, 170))
    f.polygone(_NOIR, (172, 164), (176, 165), (183, 169), (178, 169))
    f.rond(141, 166, 2.9, _PAPIER)
    f.rond(151, 166, 1.8, _BRIQUE)
    f.rond(177, 166.4, 1.96, _PAPIER)
    f.polygone(0x262F34, (165, 181), (192, 181), (191, 195), (165, 195))
    for y in range(184, 195, 3):
        f.rect(166, y, 24, 0.75, _NOIR)
    f.titre("01" if not petit else "301", 97, 152, 8.5, 6.2, _PAPIER, 2.4, 0.15)
    f.rect(0, 239, 200, 2, 0xA72C18)
    f.rect(0, 241, 200, 59, 0xECAA31)
    f.titre("LA FRANCE À GRANDE VITESSE", 10, 250, 176, 10, 0x54211A, 2.6)
    f.rect(10, 265, 176, 0.65, _BRIQUE)
    f.titre("PARIS - LYON" if not petit else "ATLANTIQUE", 10, 270, 82, 8, _NOIR, 1.96)
    f.titre("LES PREMIERS DÉPARTS", 10, 282, 111, 5.5, _NOIR, 1.8)
    f.titre("SPÉCIAL TGV", 129, 276, 58, 11, 0x8B2816, 2.22)


def _escales(f):
    f.fond(0x17394A)
    f.titre("ESCALES", 10, 10, 179, 34, 0xF3E2C3, 1.9, serif=True, espace=2.44)
    f.rect(10, 47, 181, 1.2, 0xC6774A)
    f.titre("AU BORD DU MONDE", 11, 53, 112, 7.2, _PAPIER)
    f.titre("N° 18   7 F", 137, 54, 51, 5.7, _PAPIER)
    f.rect(10, 71, 180, 176, 0xAE5242)
    f.rond(116, 142, 54, 0xD9874C)
    f.rond(116, 142, 39, 0xF3C080)
    f.polygone(
        _BLEU,
        (10, 188),
        (30, 176),
        (65, 187),
        (92, 169),
        (129, 184),
        (168, 163),
        (190, 175),
        (190, 248),
        (10, 248),
    )
    f.polygone(_PAPIER, (135, 122), (151, 122), (161, 174), (124, 181))
    f.rect(131, 115, 23, 9, _NOIR)
    f.rect(136, 103, 14, 12, _PAPIER)
    f.polygone(_NOIR, (132, 105), (142, 97), (153, 105))
    f.rect(138, 130, 4, 7, _NOIR)
    f.rect(138, 147, 4, 7, _NOIR)
    f.rect(11, 201, 178, 0.84, 0x6498A2)
    for j in range(22):
        f.rect(13 + (j * 73) % 148, 206 + 1.6 * j, 7 + j % 11, 0.89, 0x467687)
    f.titre("LE GRAND LARGE", 10, 254, 178, 24, _PAPIER, 1.73, serif=True, espace=2.2)


def _livre(f):
    """Tranche et couverture sombres du centre du présentoir de 1989."""
    f.fond(0x122623)
    f.rect(7, 0, 2, 300, 0x0B1817)
    f.rect(13, 10, 177, 1, 0xD7BD75)
    f.titre("ENTRE LIGNES", 15, 19, 174, 25, _PAPIER, 2.33, espace=2.1)
    f.rect(13, 51, 177, 1, 0xD7BD75)
    f.titre("ROMANS ET RÉCITS", 16, 63, 140, 11, _PAPIER, 1.96, serif=True, espace=2.16)
    f.titre("LES LIVRES DE LA RENTRÉE", 16, 81, 171, 10, _PAPIER, 1.75)
    f.rond(115, 167, 61, 0x1C3732)
    f.polygone(0xE2DFCF, (93, 186), (99, 112), (51, 186))
    f.polygone(0x989782, (99, 112), (106, 170), (93, 186))
    f.polygone(0xFEF9DC, (103, 115), (111, 183), (159, 164))
    f.polygone(0xD7BD75, (31, 180), (179, 180), (151, 196), (53, 196))
    for j in range(26):
        f.rect(35 + (j * 53) % 114, 199 + 1.6 * j, 7 + j % 15, 0.7, 0x789183)
    f.rect(13, 252, 177, 0.8, _PAPIER)
    f.titre("SEPTEMBRE 1989", 15, 262, 129, 9, _PAPIER)
    f.titre("12 F", 158, 262, 32, 9, 0xD7BD75)
    f.titre("N° 186", 15, 278, 41, 7, _PAPIER)


def _couvertures(petit, rendu):
    dessiner = {
        0: _livre if petit else _mode,
        1: lambda f: _defi(f, petit),
        3: lambda f: _cap(f, petit),
        4: lambda f: _ligne(f, petit),
        5: lambda f: _sillon(f, petit),
    }
    if not petit:
        dessiner.update({2: _vivace, 6: _paris, 7: _ecran, 8: _escales})
    page = _Une(rendu)
    w, h = page.largeur, page.largeur * 3 // 2
    atlas = np.full((h * (2 if petit else 3), w * 3, 4), 255, np.uint8)
    for motif, dessin in dessiner.items():
        dessin(page)
        x, y = motif % 3 * w, motif // 3 * h
        atlas[y : y + h, x : x + w, :3] = page.epreuve()
    return atlas[::-1]


class _Piece:
    def __init__(self, nom):
        self.nom, self.points, self.faces, self.attributs = nom, [], [], []

    def point(self, x, y, z):
        self.points.append((x, y, z))
        return len(self.points) - 1

    def face(self, ids, mat, uv=None, lisse=False):
        self.faces.append(tuple(ids))
        self.attributs.append((mat, uv, lisse))

    def bloc(self, x, y, z, w, d, h, mat):
        # Centre horizontal et cote du dessous.
        v = [
            self.point(x + i * w * 0.5, y + j * d * 0.5, z + k * h)
            for k in (0, 1)
            for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        ]
        self.face(v[3::-1], mat)
        self.face(v[4:], mat)
        for i in range(4):
            j = (i + 1) % 4
            self.face([v[i], v[j], v[j + 4], v[i + 4]], mat)

    def tige(self, a, b, rayon, mat, n=14):
        dx, dy, dz = (j - i for i, j in zip(a, b))
        longueur = hypot(dx, dy, dz)
        u, v, w = dx / longueur, dy / longueur, dz / longueur
        m = hypot(u, v)
        i, j = (-v / m, u / m) if m else (1, 0)
        anneaux = []
        for x, y, z in (a, b):
            anneau = []
            for k in range(n):
                c = rayon * cos(k * 2 * pi / n)
                s = rayon * sin(k * 2 * pi / n)
                anneau.append(
                    self.point(x + i * c - w * j * s, y + j * c + w * i * s, z + (u * j - v * i) * s)
                )
            anneaux.append(anneau)
        p, q = anneaux
        for k in range(n):
            self.face([p[k - 1], p[k], q[k], q[k - 1]], mat, lisse=True)
        self.face(p[::-1], mat)
        self.face(q, mat)

    def objet(self, bpy, origine, materiaux):
        geo = bpy.data.meshes.new(self.nom)
        geo.from_pydata(self.points, [], self.faces)
        geo.update()
        noms = list(dict.fromkeys(mat for mat, uv, lisse in self.attributs))
        for nom in noms:
            geo.materials.append(materiaux[nom])
        calque = geo.uv_layers.new(name="Impression", do_init=False) if "une" in noms else None
        for face, (nom, coords, lisse) in zip(geo.polygons, self.attributs):
            face.material_index = noms.index(nom)
            face.use_smooth = lisse
            if coords:
                for k, uv in zip(face.loop_indices, coords):
                    calque.uv[k].vector = uv
        geo.update()
        obj = bpy.data.objects.new(self.nom, geo)
        obj.location = origine
        bpy.context.collection.objects.link(obj)
        return obj


def _revue(x, y, z, largeur, hauteur, epaisseur, inclinaison, devers, motif, petit=False):
    """Les feuillets sont cintrés aux mors et le haut de page rebique un peu."""
    piece = _Piece("Entre lignes" if petit and motif == 0 else _TITRES[motif])
    a, b = radians(inclinaison), radians(devers)
    colonnes = [0, 0.006, 0.014, 0.026, 0.057, 0.14, 0.32, 0.5, 0.75, 0.91, 1]
    lignes = [0, 0.48, 0.86, 1]

    def placer(i, j, q):
        s, t = colonnes[i], lignes[j]
        u, v = (s - 0.5) * largeur, t * hauteur
        abscisse = x + u * cos(b) - (v - hauteur * 0.5) * sin(b)
        verticale = u * sin(b) + v * cos(b) + abs(sin(b)) * largeur * 0.5
        dos = (0.48, 0.16, 0.03, 0.13, 0.06, 0, 0, 0, 0, 0, 0)[i]
        courbe = 0.0013 * sin(pi * s) + 0.0016 * s * t**4
        profondeur = epaisseur * (dos + (1 - 2 * dos) * q) + courbe
        return piece.point(
            abscisse,
            y + sin(a) * verticale + cos(a) * profondeur,
            z + cos(a) * verticale + sin(a) * (epaisseur + 0.003 - profondeur),
        )

    def uv(i, j):
        # Quatre texels de garde même dans la version légère. L'empreinte
        # normalisée est identique dans le tirage et le lecteur interactif.
        return (
            (motif % 3 + 0.013 + 0.974 * colonnes[i]) / 3,
            1 - (motif // 3 + 0.009 + 0.982 * (1 - lignes[j])) / (2 if petit else 3),
        )

    nx, nz = len(colonnes) - 1, len(lignes) - 1
    points = {}
    for q in (0, 1):
        for i in range(nx + 1):
            for j in range(nz + 1):
                points[i, j, q] = placer(i, j, q)
        for i in range(nx):
            for j in range(nz):
                angles = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                face = [points[colonne, ligne, q] for colonne, ligne in angles]
                if q:
                    piece.face(face[::-1], "revers", lisse=True)
                else:
                    piece.face(face, "une", [uv(*p) for p in angles], True)

    # La tranche est rayée de gris doux par les groupes de feuillets.
    pourtour = (
        [(i, 0) for i in range(nx)]
        + [(nx, j) for j in range(nz)]
        + [(i, nz) for i in range(nx, 0, -1)]
        + [(0, j) for j in range(nz, 0, -1)]
    )
    precedent = [points[i, j, 0] for i, j in pourtour]
    for q, mat in (
        (0.05, "revers"),
        (0.32, "pages"),
        (0.43, "pli"),
        (0.69, "pages"),
        (0.72, "pli"),
        (0.94, "pages"),
        (1, "revers"),
    ):
        suivant = [points[i, j, 1] if q == 1 else placer(i, j, q) for i, j in pourtour]
        for k, (i, j) in enumerate(pourtour):
            tranche = "revers" if i == 0 and pourtour[k - 1][0] == 0 else mat
            piece.face([precedent[k - 1], suivant[k - 1], suivant[k], precedent[k]], tranche)
        precedent = suivant
    # La revue la plus oblique prend appui sur le coin bas de la reliure.
    dz = z - min(h for _, _, h in piece.points)
    piece.points = [(u, v, h + dz) for u, v, h in piece.points]
    return piece


# En millimètres. Par gradin, profondeur du premier fascicule, hauteur,
# pente du dossier, puis motif, x, retrait, largeur, hauteur, épaisseur, roulis.
_SUD_EST = [
    (
        -78,
        17,
        6.3,
        [
            (5, -252, 22, 166, 224, 6, 1),
            (5, -222, 11, 181, 250, 6, -2.8),
            (5, -119, 0, 182, 245, 6, 1.2),
            (4, 74, 0, 164, 241, 7, 3.8),
            (6, 249, 12, 177, 266, 8, 0.9),
        ],
    ),
    (
        -18,
        125,
        6.2,
        [
            (2, -237, 0, 198, 255, 7, 1.4),
            (8, -26, 0, 192, 251, 7, -2.1),
            (8, -9, 11, 196, 274, 6, 0.25),
            (7, 229, 0, 209, 272, 7, 1.3),
            (7, 201, 11, 204, 281, 6, -1),
        ],
    ),
    (
        42,
        231,
        5.9,
        [
            (0, -201, 0, 207, 258, 6, 1.45),
            (0, -236, 10, 209, 258, 6, -0.78),
            (1, 25, 0, 196, 264, 7, 2.5),
            (1, 38, 11, 196, 264, 6, 0.35),
            (3, 241, 0, 192, 253, 7, -2),
        ],
    ),
]
_ATLANTIQUE = [
    (
        -28,
        26,
        8.4,
        [
            (1, -164, 0, 157, 243, 7, -3.3),
            (4, -147, 12, 157, 259, 7, -2),
            (0, 7, 0, 145, 254, 6, 2.3),
            (3, 179, 0, 148, 253, 8, 0.6),
            (5, 162, 12, 147, 252, 7, -1),
        ],
    ),
]


def _pieces(petit):
    cadre = _Piece("Kiosque · présentoir de comptoir")
    rayons = _ATLANTIQUE if petit else _SUD_EST
    w, d = (0.547, 0.142) if petit else (0.721, 0.201)
    axe = w / 2 - 0.006
    # Quatre patins, socle et montants latéraux. Les plateaux reposent sur
    # deux traverses par niveau. L'arrière reste entièrement ouvert.
    cadre.bloc(0, 0, 0.004, w, d, 0.007, "socle")
    for s in (-1, 1):
        x = s * axe
        for j in (-1, 1):
            cadre.tige(
                (s * (axe - 0.025), j * (d / 2 - 0.018), 0),
                (s * (axe - 0.025), j * (d / 2 - 0.018), 0.005),
                0.011,
                "socle",
            )
        y = d / 2 - 0.006
        cadre.tige((x, y, 0.01), (x, y, 0.261 if petit else 0.458), 0.004, "metal")
        cadre.tige((x, y, 0.01), (x, y, 0.024), 0.0052, "pied")
    for profondeur, hauteur, pente, revues in rayons:
        y, z = profondeur / 1000, hauteur / 1000
        cadre.bloc(0, y + 0.016, z - 0.004, 2 * axe - 0.002, 0.048, 0.004, "pied")
        for h in (z - 0.006, z + 0.119):
            recul = 0.01 if h < z else -0.002
            v = y - recul
            cadre.tige((-axe, v, h), (axe, v, h), 0.0025, "metal")
            for s in (-1, 1):
                x = s * axe
                cadre.tige((x, v - 0.001, h), (x, d / 2 - 0.007, h), 0.0026, "metal")
                cadre.tige((x, v - 0.001, h - 0.0037), (x, v - 0.001, h + 0.0037), 0.0035, "pied")
        for s in (-1, 1):
            x = s * axe
            cadre.tige((x, y - 0.01, z - 0.005), (x, y + 0.002, z + 0.118), 0.0022, "metal")
        if petit:
            for x in (-0.082, 0.088):
                cadre.tige((x, y - 0.009, z - 0.004), (x, y + 0.002, z + 0.119), 0.0019, "metal")
        arriere = y + 0.014 + max((retrait + t) / 1000 for _, _, retrait, _, _, t, _ in revues)
        cadre.tige((-axe, arriere, z + 0.068), (axe, arriere, z + 0.068), 0.0025, "metal")
        for s in (-1, 1):
            cadre.tige((s * axe, arriere, z + 0.068), (s * axe, d / 2 - 0.006, z + 0.068), 0.0023, "metal")
        for motif, x, retrait, largeur, h, t, b in revues:
            yield _revue(
                x / 1000,
                y + retrait / 1000,
                z,
                largeur / 1000,
                h / 1000,
                t / 1000,
                pente,
                b,
                motif,
                petit,
            )
    yield cadre


def _matieres(bpy, petit):
    from atelier import ambiance

    teintes = {
        "metal": (0xC2BDB1 if petit else 0xD9B16D, 0.86, 0.23),
        "pied": (0x89857D if petit else 0x966B36, 0.72, 0.29),
        "socle": (0x3D3530, 0.05, 0.39),
        "pages": (0xE2D9BF, 0, 0.76),
        "pli": (0xA29B87, 0, 0.69),
        "revers": (0x847563, 0, 0.52),
        "une": (0xFFFFFF, 0, 0.37),
    }
    an = "89" if petit else "81"
    matieres = {}
    for nom, (couleur, metal, rugosite) in teintes.items():
        mat = bpy.data.materials.new(name=f"Kiosque {an} · {nom}")
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")

        def lineaire(decalage):
            c = ((couleur >> decalage) & 255) / 255
            return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

        rgb = tuple(lineaire(i) for i in [16, 8, 0]) + (1,)
        mat.diffuse_color = rgb
        mat.metallic = metal
        mat.roughness = rugosite
        bsdf.inputs["Base Color"].default_value = rgb
        bsdf.inputs["Metallic"].default_value = metal
        bsdf.inputs["Roughness"].default_value = rugosite
        if nom == "une":
            teinte = _couvertures(petit, ambiance() == "rendu")
            hauteur, largeur = teinte.shape[:2]
            image = bpy.data.images.new(
                f"Kiosque {an} · couvertures",
                width=largeur,
                height=hauteur,
                alpha=False,
                float_buffer=False,
            )
            image.colorspace_settings.name = "sRGB"
            rgba = np.ascontiguousarray(teinte, dtype=np.float32)
            rgba /= 255.0
            image.pixels.foreach_set(rgba.ravel())
            image.update()
            image.file_format = "PNG"
            image.pack()
            tex = nodes.new("ShaderNodeTexImage")
            tex.location = (bsdf.location.x - 330, bsdf.location.y)
            tex.image = image
            mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        matieres[nom] = mat
    return matieres


def presse(x, y, z, petit=False):
    """Installe le présentoir en mètres. Centre sous les patins, lecteurs côté −Y.

    Le choix de 1981 occupe 721 × 201 mm. La variante de 1989 occupe
    547 × 142 mm et ne comporte qu'un rang. Renvoie les objets liés.
    """
    import bpy

    materiaux = _matieres(bpy, petit)
    return [p.objet(bpy, (x, y, z), materiaux) for p in _pieces(petit)]
