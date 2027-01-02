"""Soucoupe sur le comptoir de l’Atlantique, devant le récipient à pailles.

Cotes et imprimés interprétés d’après la vue de 1989. Le dessin reprend le
soleil bleu de la serviette. Les sachets sont des créations originales.
"""

from math import cos, pi, radians, sin, sqrt

from atelier import forme_legere, mat, parois, structure

# Profil de la porcelaine en millimètres depuis le plan de travail.
_PROFIL = (
    (43.0, 3.8),
    (46.0, 3.3),
    (48.0, 0.38),
    (49.0, 0.0),
    (51.0, 0.0),
    (52.0, 0.8),
    (53.0, 2.8),
    (57.0, 4.1),
    (63.0, 5.2),
    (72.0, 8.0),
    (81.0, 11.6),
    (87.0, 14.3),
    (88.6, 15.6),
    (88.8, 16.8),
    (88.3, 17.7),
    (87.3, 18.1),
    (86.0, 18.0),
    (84.0, 17.45),
    (83.0, 17.08),
    (82.3, 16.81),
    (78.0, 15.25),
    (67.0, 11.5),
    (61.0, 9.91),
    (55.0, 8.86),
    (47.0, 8.3),
)


def _soucoupe(n):
    sommet = [(r * cos(i * 2 * pi / n), r * sin(i * 2 * pi / n), h) for r, h in _PROFIL for i in range(n)]
    face = [tuple(reversed(range(n)))]
    for i in range(len(_PROFIL) - 1):
        face.extend(parois(n, i * n, (i + 1) * n))
    face.append(tuple(range(len(sommet) - n, len(sommet))))
    return sommet, face


def _papier():
    from enseigne import _image, _Imprime

    fond, bleu, azur = (248, 246, 241), (71, 99, 153), (128, 154, 191)
    b = _Imprime(192, 168, 4)
    b.rgb[:] = fond
    for v in (0, 84):
        for x in (11, 179):
            b.bande(x, 2 + v, 1.8, 80, azur)
            b.bande(x + (-3 if x > 100 else 4), 2 + v, 0.7, 80, bleu)
        for i in range(10):
            for x in (19, 165):
                b.forme(
                    azur,
                    [(x, 7 + 7 * i + v), (x + 8, 4 + 7 * i + v), (x + 8, 7 + 7 * i + v), (x, 10 + 7 * i + v)],
                )
    b.bande(44, 24, 34, 32, bleu)
    b.rond(62, 34, 5.8, 5.8, fond)
    for i in range(3):
        v = 40 + 5 * i
        b.forme(fond, [(44, v + 4), (61, v - 1), (78, v - 1), (78, v + 1), (61, v + 1), (44, v + 5)])
    b.texte("SUCRE", 117, 35, 13.8, bleu, poids=1.6)
    b.bande(85, 46, 65, 1.1, azur)
    b.bande(85, 49, 65, 0.58, bleu)
    b.texte("SUCRE BLANC", 96, 109, 6.3, bleu, poids=1.5)
    b.bande(33, 124, 126, 1.2, azur)
    b.bande(33, 128, 126, 0.81, azur)
    b.texte("À CONSERVER AU SEC", 96, 140, 4.4, bleu, poids=1.25)
    return _image("atlantique-sucres", b.epreuve())


def _sachet(numero, nu, nv):
    # Le même pli est repris sur le recto et le verso, y compris au niveau
    # des lèvres serties où l’épaisseur nominale est de 0,26 mm avant moletage.
    p = numero * 2.39996

    def abscisse(i):
        # Resserrer le maillage sur les soudures.
        q = 2 * i / nu - 1
        return q if nu < 20 else sin(q * 1.14) / sin(1.14)

    def point(i, j):
        a, b = abscisse(i), 2 * j / nv - 1
        bord = abs(a)
        ailes = min(1.0, max(0.0, (bord - 0.68) * 4.0))
        x = 24.6 * a + 0.48 * b + 0.26 * sin(4 * b + p) + 0.35 * cos(9 * b + p) * ailes
        if bord >= 1.0:
            x += 0.28 * a * (-1) ** j
        y = b * (10.3 - 0.76 * cos(3 * a + p) + 1.4 * ailes) + 0.33 * sin(8 * a + p)
        gonfle = min(1.0, (1 - bord) * 4.9, (1 - abs(b)) * 2.2)
        epaisseur = 0.13 + 4.54 * sqrt(max(gonfle - 0.38 * ailes, 0.0)) * (1 - 0.12 * a * a - 0.22 * b * b)
        plis = 0.25 * sin(11 * a + 9 * b + p) + 0.2 * cos(7 * a - 14 * b + 2 * p)
        milieu = 1.19 * a * b + 0.84 * sin(p + 3 * a + 0.7 * b) + 0.52 * cos(2 * p - 2.7 * b)
        milieu += ailes * (2.27 * sin(p + 1.6 * a + 2.6 * b) + 0.85 * cos(12 * b + p))
        milieu += plis * (0.55 + 1.8 * b * b + 1.6 * ailes)
        # Moletage au sertissage, fine surépaisseur de papier replié au dos.
        epaisseur += 0.088 * (bord > 0.936) * (-1) ** i
        epaisseur += 0.21 * max(0.0, 1.0 - abs(b - 0.15) * 7.5) * (1.0 - ailes)
        return x, y, milieu, epaisseur

    points = [point(i, j) for i in range(nu + 1) for j in range(nv + 1)]
    sommet = [(x, y, z + s * e) for s in (1, -1) for x, y, z, e in points]
    # Certains sachets sont retournés. Le texte du dos doit pouvoir
    # être lu quand on retourne le sachet autour de son grand axe.
    sens = -1 if numero in (2, 4, 7, 9, 10, 12, 15, 16, 19) else 1
    uv = [
        (0.5 + 0.487 * abscisse(i), 0.5 + s * (0.25 * sens + 0.238 * (2 * j / nv - 1)))
        for s in (1, -1)
        for i in range(nu + 1)
        for j in range(nv + 1)
    ]
    m = nv + 1
    n = len(points)
    face = []
    # Même triangulation des deux peaux pour ne jamais les faire se croiser.
    for i in range(nu):
        for j in range(nv):
            a = i * m + j
            for tri in ((a, a + m, a + m + 1), (a, a + m + 1, a + 1)):
                face.append(tri)
                face.append(tuple(k + n for k in reversed(tri)))
    tour = (
        [m * i for i in range(nu)]
        + [nu * m + j for j in range(nv)]
        + [m * i + nv for i in range(nu, 0, -1)]
        + list(range(nv, 0, -1))
    )
    for k, i in enumerate(tour):
        j = tour[k - 1]
        face.append((j + n, i + n, i, j))
    return sommet, face, uv


# Calage de la pile. Chaque rangée donne le centre en mm, le cap en degrés,
# puis (pente X, pente Y, cote) en rendu et en lecture. Les épaisseurs de
# papier diffèrent un peu après réduction du nombre de facettes. Les appuis
# ont été résolus séparément sur les deux tessellations, de bas en haut.
_PILE = (
    (57.14, 9.94, 96.5, (0.20257, 0.01744, 15.305), (0.23424, -0.02043, 14.687)),
    (26.45, 55.19, 327.0, (0.20288, 0.3017, 15.915), (0.21023, 0.31992, 15.494)),
    (-22.38, 55.54, 211.5, (-0.05759, 0.22423, 15.959), (-0.04538, 0.2007, 15.782)),
    (-58.37, 14.98, 72.2, (-0.28807, 0.04851, 15.986), (-0.21248, 0.02594, 15.353)),
    (-46.59, -39.15, 137.6, (-0.26729, -0.15937, 15.627), (-0.25757, -0.16144, 15.448)),
    (-1.78, -59.73, 349.2, (-0.14119, -0.37659, 16.414), (-0.12496, -0.27879, 15.715)),
    (47.03, -38.03, 62.5, (-0.02856, 0.01589, 17.922), (0.26492, -0.0076, 18.168)),
    (20.07, 20.65, 317.9, (0.05532, -0.01851, 14.229), (-0.04122, -0.05696, 14.067)),
    (-24.37, 6.42, 79.7, (0.03139, -0.03964, 13.246), (0.0324, -0.06317, 12.77)),
    (7.56, -27.68, 196.6, (-0.02284, -0.07358, 13.167), (-0.01356, -0.09059, 12.869)),
    (1.0, 0.0, 127.0, (-0.27435, -0.36981, 18.591), (-0.26088, -0.33719, 17.118)),
    (36.6, 36.22, 282.8, (0.0273, 0.10134, 25.387), (-0.02487, 0.11942, 23.732)),
    (-12.51, 50.11, 334.7, (0.04378, 0.13896, 23.534), (0.08245, 0.13425, 23.499)),
    (-51.39, 16.07, 38.2, (-0.2701, 0.18908, 25.998), (-0.21502, 0.03484, 24.437)),
    (-41.64, -34.25, 83.1, (-0.15296, -0.16807, 23.769), (-0.05856, -0.20981, 23.366)),
    (11.78, -53.16, 174.2, (0.03081, -0.21737, 23.689), (-0.04081, -0.38035, 22.458)),
    (51.16, -18.71, 207.8, (-0.0357, 0.03458, 25.849), (0.20606, -0.28348, 26.204)),
    (17.42, -6.6, 116.6, (0.03575, -0.27628, 27.86), (0.05899, -0.21079, 26.226)),
    (-15.1, 7.04, 87.4, (0.18237, 0.22858, 29.701), (0.06031, 0.1826, 27.674)),
    (29.04, 14.54, 252.1, (0.00975, -0.06766, 36.347), (0.04197, -0.08896, 34.399)),
    (-29.37, 19.63, 196.2, (0.14343, 0.31927, 40.146), (0.12219, 0.2416, 37.757)),
    (-1.53, -32.84, 157.9, (0.44497, 0.3157, 29.437), (0.24579, 0.21493, 26.877)),
)


def sucres(x, y, z):
    """Pose le pied de la soucoupe au point donné, en mètres."""
    # La pile est calée séparément selon la résolution. Un décalage d’un
    # millimètre suffit à déplacer la sonde d’une face dans le sachet voisin.
    rendu = not forme_legere()
    n, nu, nv = (80, 32, 14) if rendu else (40, 14, 5)
    porcelaine = mat("Porcelaine · blanc cassé", "e9e3da", 0.165, 0.01, vernis=0.32)
    liseret = mat("Porcelaine · bleu roi", "2e4963", 0.174, 0.047)
    v, f = _soucoupe(n)
    ob = structure(
        "Service · soucoupe à sucres",
        [(u * 0.001, w * 0.001, h * 0.001) for u, w, h in v],
        f,
        porcelaine,
        lisse=True,
        normal=False,
    )
    ob.location = (x, y, z)
    ob.data.materials.append(liseret)
    for face in ob.data.polygons:
        if (face.index - 1) // n == 18:
            face.material_index = 1

    papier = mat("Sucres · papier imprimé", "ffffff", 0.566, grain=1374)
    if not papier.get("impression"):
        papier["impression"] = True
        arbre = papier.node_tree
        image = arbre.nodes.new("ShaderNodeTexImage")
        image.location = (-515, 445)
        image.image = _papier()
        arbre.links.new(image.outputs["Color"], arbre.nodes["Principled BSDF"].inputs["Base Color"])
    for numero, (cx, cy, cap, fin, reduit) in enumerate(_PILE):
        a, b, h = fin if rendu else reduit
        co, si = cos(radians(cap)), sin(radians(cap))
        v, f, uv = _sachet(numero, nu, nv)
        points = []
        for u, w, t in v:
            dx, dy = u * co - w * si, u * si + w * co
            points.append((dx * 0.001, dy * 0.001, (t + a * dx + b * dy) * 0.001))
        sachet = structure("Service · sucre emballé", points, f, papier, normal=False, lisse=True)
        sachet.location = (x + cx * 0.001, y + cy * 0.001, z + h * 0.001)
        couche = sachet.data.uv_layers.new(name="Impression", do_init=False)
        for face in sachet.data.polygons:
            for i in face.loop_indices:
                # Chant blanc entre les deux faces du sachet.
                couche.uv[i].vector = (
                    (0.003, 0.25) if len(face.vertices) == 4 else uv[sachet.data.loops[i].vertex_index]
                )
