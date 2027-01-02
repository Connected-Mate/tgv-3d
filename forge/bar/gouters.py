"""Trois étuis de biscuits illustrés pour les étagères des bars.

Les marques et les références commerciales ne sont pas lisibles sur les archives.
Le pli du carton, les aplats d’encre, les compositions et les quantités sont des évocations.
"""

from math import cos, pi, sin

from atelier import bloc, mat
from enseigne import _illustration, _Imprime

Teintes = (
    ((34, 78, 58), (196, 139, 49), "SABLÉS", "PUR BEURRE"),
    ((185, 83, 27), (233, 175, 62), "PALETS", "À L'ORANGE"),
    ((120, 36, 32), (197, 118, 71), "BISCUITS", "AU CACAO"),
)
Papier = (242, 226, 183)
Brun = (72, 36, 23)


def decor():
    # Atlas de trois développés. À gauche, la face principale, à droite les côtés.
    champ = _Imprime(3 * 180, 144, 3)
    for i, (fond, ocre, nom, recette) in enumerate(Teintes):
        x = i * 180
        u = x + 47
        champ.bande(x, 0, 180, 144, fond)
        for v in [9, 133]:
            champ.bande(x, v, 180, 1.05, ocre)
            champ.bande(x, v + 2.25, 180, 0.55, ocre)
        champ.bande(x + 6, 21, 82, 29, Papier)
        champ.bande(x + 6, 47.5, 82, 0.7, ocre)
        champ.texte(nom, u, 26, 10.05 if i < 2 else 8.82, fond, poids=1.98, approche=3.0)
        champ.texte(recette, u, 40.5, 4.05, Brun, poids=1.4)
        champ.texte("LES GOÛTERS", u, 14.4, 3.54, Papier, poids=1.31, approche=4.2)
        champ.rond(u, 84.5, 29.3, 29.3, ocre)
        champ.rond(u, 84.5, 27.8, 27.8, Brun)
        champ.rond(u, 84.5, 26.8, 26.8, Papier)
        if i == 0:
            # Deux galettes festonnées, avec un motif de croisillons en réserve.
            for j in (0, 1):
                a = u + 4 - j * 10
                b = 80 + j * 9
                champ.rond(a, b, 17, 17, (110, 56, 26))
                ligne = []
                for rang in range(120):
                    t = rang * pi / 60
                    r = 15.6 + 0.67 * cos(16 * t)
                    ligne.append((a + r * cos(t), b + r * sin(t)))
                champ.forme((205, 123, 41), ligne)
                champ.rond(a, b, 13.55, 13.55, (245, 192, 85))
                for v in range(-2, 3):
                    for k in (-1, 1):
                        z = (128 - 25 * v**2) ** 0.5
                        champ.forme(
                            (181, 91, 36),
                            [
                                (a - z, b + v * 5 - z * k * 0.32),
                                (a + z, b + v * 5 + z * k * 0.32),
                                (a + z, b + 0.9 + v * 5 + z * k * 0.32),
                                (a - z, b + 0.85 + v * 5 - z * k * 0.32),
                            ],
                        )
        elif i == 1:
            champ.rond(u - 2, 84, 19.5, 19.5, fond)
            champ.rond(u - 1, 86, 17.1, 17.1, (240, 147, 35))
            champ.forme((58, 104, 51), [(u - 5, 69), (u + 3, 64), (u + 17, 66), (u + 8, 71)])
            champ.forme((243, 186, 73), [(u - 9, 88), (u + 21, 84), (u + 17, 99), (u + 8, 104), (u - 3, 101)])
            for j in range(7):
                t = j * pi / 8
                champ.forme(
                    Papier,
                    [
                        (u + 5, 87),
                        (u + 5 + 14 * cos(t), 87 + 14 * sin(t)),
                        (u + 5 + 14 * cos(t + 0.11), 87 + 14 * sin(t + 0.11)),
                    ],
                )
        else:
            for j in range(3):
                for rang in range(2):
                    a = u - 15 + rang * 15
                    b = 65 + j * 13
                    champ.bande(a, b, 15, 13, Brun)
                    champ.forme((150, 72, 44), [(a, b), (a + 15, b), (a + 11, b + 4), (a + 3, b + 4)])
                    champ.forme((105, 51, 31), [(a, b), (a + 3, b + 4), (a + 3, b + 9), (a, b + 13)])
                    champ.bande(a + 3, b + 4, 8.5, 5, (131, 64, 39))
        champ.texte("125 G", u, 121, 4.6, Papier, poids=1.66)
        centre = x + 137
        champ.texte(nom, centre, 22, 6.8, Papier, poids=1.87)
        champ.texte(recette, centre, 34, 4.05, Papier, poids=1.23)
        champ.bande(x + 112, 48, 50, 54, Papier)
        champ.rond(centre, 65, 10, 10, ocre)
        for k in range(3):
            v = 69 + k * 4.8
            champ.forme(
                fond,
                [
                    (x + 112, v + 5),
                    (centre, v),
                    (x + 162, v),
                    (x + 162, v + 3),
                    (centre, v + 3),
                    (x + 112, v + 7),
                ],
            )
        champ.texte("VOITURE-BAR", centre, 89, 3.5, fond, poids=1.53)
        champ.texte("125 G", centre, 119, 4.3, Papier, poids=1.57)
    return champ.epreuve()


def produits(x, y, z, n=5):
    papier = _illustration("Cartons · impression offset", "gouters", decor(), 0.0)
    teintes = [
        mat("Étui · " + nom, tuple((v / 255.0) ** 2.2 for v in fond), 0.465) for fond, _, nom, _ in Teintes
    ]
    pli = mat("Étui · kraft", "b79966", 0.57, 0.0, 452)
    for k in range(n):
        pos = x + k * 0.101
        type_etui = (0, 0, 1, 2, 2, 0, 1, 1)[k % 8]
        h = (0.123, 0.133, 0.122, 0.151, 0.152, 0.123, 0.123)[k % 7]
        carton = bloc(
            "Étui · " + Teintes[type_etui][2], (pos, y, z + h / 2), (0.086, 0.078, h), papier, 0.0013, seg=3
        )
        geo = carton.data
        uv = geo.uv_layers.new(name="Impression")
        for f in geo.polygons:
            a, b, c = f.normal
            for j in f.loop_indices:
                px, py, pz = geo.vertices[geo.loops[j].vertex_index].co
                u, v = 3, 40
                if abs(a) > 0.9:
                    u = 137 + py * 1000 * a
                elif abs(b) > 0.9:
                    u = 47 - px * 1000 * b
                if abs(c) < 0.9:
                    v = 72 - pz / h * 136
                uv.uv[j].vector = ((180 * type_etui + u) / 540, 1 - v / 144)
        geo.update()
        for sens in (-1, 1):
            bloc(
                "Étui · rabat",
                (pos, y + sens * 0.0195, z + h + 0.00046),
                (0.0855, 0.03832, 0.00092),
                teintes[type_etui],
                0.00025,
                seg=1,
            )
        bloc(
            "Étui · pli de fermeture",
            (pos, y, z + h + 0.00031),
            (0.085, 0.00142, 0.00064),
            pli,
            0.00017,
            seg=1,
        )
