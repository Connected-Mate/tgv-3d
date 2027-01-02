"""Bouteilles consignées du bar. Verrerie et imprimés évocateurs, sans marque.

Gabarits en millimètres, dérivés des vues de 1981 et 1989. Les reliefs du
fond, le ménisque et les sertissages sont en volume. Un seul atlas de papier
imprimé sert aux trois contenants, même si on les dispose en plusieurs lieux.
"""

from math import cos, sin, tau

# Rayon nominal, hauteur, fin du fût, galbe de l'épaule, hauteur de l'étiquette.
# Les volumes choisis sont de 33 cl pour l'eau et la limonade, 37,5 cl pour le vin.
_PROFILS = {
    "source": (
        30.5,
        213,
        112.9,
        [(30.5, 119.9), (29.2, 129.9), (25, 140.9), (19, 150.9), (15.6, 161.9), (13, 175.2)],
        (28, 89),
    ),
    "vin": (
        31,
        235,
        136.8,
        [(31, 140.8), (29.9, 147.8), (26.2, 153.8), (19.8, 159.8), (14.6, 166.8), (12.8, 193.5)],
        (35, 112),
    ),
    "limonade": (
        29.5,
        220,
        115.4,
        [(29.5, 122.4), (28.2, 136.4), (24, 150.4), (18.9, 164.4), (14.8, 178.4), (12.7, 189.1)],
        (35, 94),
    ),
}
_N = 28
_NOMS = {"source": "Eau de source", "vin": "Vin rouge", "limonade": "Limonade"}


def _imprimes():
    """Décors sans texte. L'atelier conserve l'original en couleurs sRGB."""
    import numpy as np  # Livré avec Blender.

    # Quatre bandeaux de 384 par 192 pixels. Le dessin est anticrénelé à 2x.
    planche = np.empty((4, 384, 768, 3), dtype=np.uint8)
    x, y = np.meshgrid(
        (np.arange(768, dtype=np.float32) - 383.5) / 384,
        (np.arange(384, dtype=np.float32) - 191.5) / 192,
    )

    def teinte(c):
        return c >> 16, (c >> 8) & 255, c & 255

    def encre(masque, c):
        feuille[masque] = teinte(c)

    def ovale(u, v, r, h, c):
        encre(((x - u) / r) ** 2 + ((y - v) / h) ** 2 <= 1, c)

    def trait(u, v, a, b, rayon, c):
        # Distance orthogonale au segment dans l'espace du papier.
        p, q = (a - u) * 1.6, b - v
        s, t = (x - u) * 1.6, y - v
        k = np.clip((p * s + q * t) / (p * p + q * q), 0, 1)
        encre((s - k * p) ** 2 + (t - k * q) ** 2 < rayon**2, c)

    ivoire, vert, dorure, rouge = 0xF6EED8, 0x174735, 0xBD8D42, 0xA4272C
    # Eau. Fronton, gravure des reliefs et deux filets d'eau.
    feuille = planche[0]
    feuille[:] = teinte(ivoire)
    encre(abs(x) > 0.89, dorure)
    encre(abs(x) > 0.91, vert)
    encre((abs(x) > 0.93) & (abs(x) < 0.96), ivoire)
    encre(abs(y) > 0.92, dorure)
    encre((y > 0.65) & (y < 0.83), rouge)
    encre((y > 0.62) & (y < 0.65), vert)
    encre((y < -0.87) & (y > -0.90), vert)
    ovale(0, -0.55, 0.18, 0.28, dorure)
    ovale(0, -0.55, 0.154, 0.24, vert)
    ovale(0, -0.55, 0.127, 0.21, ivoire)
    ovale(-0.032, -0.64, 0.031, 0.053, dorure)
    encre((abs(x) < 0.13) & (y > -0.68 + 1.5 * abs(x - 0.046)) & (y < -0.47), vert)
    for k in (-1, 1):
        for j in range(3):
            trait(
                k * (0.21 + j * 0.038),
                -0.57 + j * 0.088,
                k * 0.66,
                -0.57 + j * 0.066,
                0.017,
                dorure,
            )
    for c, u, h in ((0x90A789, -0.13, -0.30), (0x537755, 0.19, -0.20), (vert, -0.23, -0.09)):
        encre((abs(x) < 0.76) & (y > h + 0.78 * abs(u - x) + 0.03 * np.sin(23 * x)) & (y < 0.36), c)
    for i, c in enumerate((vert, 0x346B60, dorure)):
        t = 0.16 + 0.14 * i + 0.074 * np.sin(6 * x + i * 0.8) - 0.055 * x
        encre((abs(x) < 0.77) & (abs(y - t) < 0.093), ivoire)
        encre((abs(x) < 0.70) & (abs(y - t) < 0.043), c)

    # Vin. Petit tirage bicolore avec vignes en perspective et toit de tuile.
    feuille = planche[1]
    feuille[:] = teinte(0xEAD9BA)
    bord = np.maximum(abs(x), abs(y))
    encre((bord > 0.885) & (bord < 0.951), 0x6E252A)
    encre((bord > 0.84) & (bord < 0.858), dorure)
    encre((abs(x) < 0.72) & (abs(y) < 0.59), 0xECD3A0)
    ovale(-0.33, -0.345, 0.155, 0.184, 0xDA8044)
    for i, c in enumerate((0xAF8657, 0x81764C, 0x535237)):
        encre(
            (abs(x) < 0.72) & (y < 0.58) & (y > -0.17 + i * 0.15 + 0.12 * np.sin(4 * x - 1.6 * i)),
            c,
        )
    for i in range(-5, 6):
        trait(-0.27 + 0.024 * i, 0.097, -0.108 + 0.16 * i, 0.568, 0.021, 0xB79852)
    feuille[(x > 0.02) & (x < 0.49) & (y > -0.26) & (y < 0.099)] = teinte(0xF6DEAB)
    encre(
        (x > -0.04) & (x < 0.53) & (y < -0.228) & (y > np.maximum(-0.385, abs(x - 0.245) * 1.28 - 0.61)),
        0x992E22,
    )
    for u in (0.09, 0.18, 0.27, 0.39):
        encre((abs(x - u) < 0.021) & (y > -0.152) & (y < -0.035), 0x502822)
    for i, u in enumerate((-0.138, -0.065, 0.608)):
        ovale(u, -0.151, 0.045, 0.30 + 0.044 * i, 0x393E22)
    encre((abs(x) < 0.74) & (abs(y - 0.72) < 0.028), 0x7D3236)
    for k in (-1, 1):
        encre((x * k > 0.15) & (x * k < 0.69) & (abs(y + 0.721) < 0.018), dorure)
    for j in range(3):
        for i in range(3 - j):
            ovale((i - 1 + 0.5 * j) * 0.068, -0.781 + 0.073 * j, 0.034, 0.039, 0x7D3236)

    # Limonade. Deux citrons et la tranche en coupe sur fond jaune canari.
    feuille = planche[2]
    feuille[:] = teinte(0xF9CF3D)
    encre(abs(y) > 0.83, vert)
    encre((abs(y) < 0.80) & (abs(y) > 0.75), ivoire)
    encre(abs(x) > 0.88, ivoire)
    encre(abs(x) > 0.92, 0xB6821F)
    for i, k in enumerate((-1, 1)):
        a, b = (x - 0.028) * 1.57, y + 0.22 + i * 0.18
        encre((a + k * 0.43) ** 2 * 0.6 + (b - k * 0.36 * a) ** 2 * 6 < 0.218, 0x436835)
    ovale(-0.075, 0.07, 0.456, 0.60, 0x945C18)
    ovale(-0.078, 0.048, 0.431, 0.575, 0xFFFBE4)
    ovale(-0.078, 0.048, 0.391, 0.53, 0xECB529)
    for i in range(8):
        t = tau * (i + 0.22) / 8
        trait(-0.078, 0.048, -0.078 + 0.391 * cos(t), 0.048 + 0.528 * sin(t), 0.024, 0xFFFBE4)
    ovale(-0.078, 0.048, 0.073, 0.097, 0xFFFBE4)
    for u, v, r in (
        (0.42, 0.12, 0.064),
        (0.54, -0.055, 0.042),
        (0.57, 0.32, 0.073),
        (-0.59, -0.068, 0.057),
    ):
        ovale(u, v, r, r * 1.41, ivoire)
        ovale(u, v, r * 0.72, r * 0.99, 0xF9CF3D)

    # Collerette blanche enroulée, liserés obliques raccordés dans le dos.
    feuille = planche[3]
    feuille[:] = teinte(ivoire)
    vagues = y - 0.29 + 0.25 * np.sin(tau * x + 0.26)
    encre(y < -0.82, vert)
    encre((y < -0.74) & (y > -0.775), dorure)
    encre((vagues > 0.08) & (vagues < 0.23), rouge)
    encre((vagues > 0.26) & (vagues < 0.32), dorure)
    encre(vagues > 0.35, vert)
    for r, c in ((0.198, dorure), (0.163, vert), (0.097, ivoire), (0.052, dorure)):
        ovale(0, -0.315, r, 2 * r, c)

    couleurs = planche.reshape(768, 2, 384, 2, 3).mean((1, 3), dtype=np.float32)
    pixels = np.ones((768, 384, 4), dtype=np.float32)
    pixels[:, :, :3] = couleurs[::-1] / 255
    return pixels


class _Maillage:
    def __init__(self, nom):
        self.nom = nom
        self.sommets, self.faces, self.attributs = [], [], []

    def point(self, x, y, z):
        self.sommets.append((x * 0.001, y * 0.001, z * 0.001))
        return len(self.sommets) - 1

    def face(self, liste, matiere, coords=None, lisse=True):
        self.faces.append(tuple(liste))
        self.attributs.append((matiere, coords, lisse))

    def installer(self, bpy, nom, genre, rendu):
        g = bpy.data.meshes.new(nom)
        g.from_pydata(self.sommets, [], self.faces)
        g.update()
        noms = list(dict.fromkeys(m for m, uv, _ in self.attributs))
        for m in noms:
            g.materials.append(_matiere(bpy, genre, m, rendu))
        couche = g.uv_layers.new(name="Impression", do_init=False) if "papier" in noms else None
        for polygone, (m, uv, lisse) in zip(g.polygons, self.attributs):
            polygone.material_index = noms.index(m)
            polygone.use_smooth = lisse
            if uv:
                for i, coord in zip(polygone.loop_indices, uv):
                    couche.uv[i].vector = coord
        g.update()
        return g


def _uv(bande, u, v):
    # Deux pixels de réserve de chaque côté de la vignette imprimée.
    return ((2 + 380 * u) / 384, (2 + 188 * v + 192 * (3 - bande)) / 768)


def _tour(nom, profil, fond, sommet, matiere, n=_N, col=None, sertir=False, bague=False):
    """Profil continu du centre du culot au centre de la surface intérieure."""
    piece = _Maillage(nom)
    bas = piece.point(0, 0, fond)
    haut = piece.point(0, 0, sommet)
    precedent = []
    for k, (rayon, z) in enumerate(profil):
        anneau = []
        for j in range(n):
            t = tau * (j / n - 0.5)
            if sertir and k in (1, 2):
                crantage = 1 if j % 2 else -1
                r, h = rayon + 0.51 * crantage, z - 0.31 * crantage
            else:
                r, h = rayon, z
            anneau.append(piece.point(r * sin(t), -r * cos(t), h))
        for j in range(n):
            s = (j + 1) % n
            if not precedent:
                piece.face((bas, anneau[s], anneau[j]), matiere)
                continue
            m = matiere
            coords = None
            if col == "source" and 11 <= k <= 15:
                m = "papier"

                def uv(i, rang):
                    h = (profil[rang][1] - profil[10][1]) / (profil[15][1] - profil[10][1])
                    return _uv(3, i / n, h)

                coords = [uv(j, k - 1), uv(j + 1, k - 1), uv(j + 1, k), uv(j, k)]
            if col == "vin" and 13 <= k <= 15:
                m = "laque"
            if bague and k == 3:
                m = "filet"
            piece.face(
                (precedent[j], precedent[s], anneau[s], anneau[j]),
                m,
                coords,
                not (sertir and k == 3),
            )
        precedent = anneau
    for j in range(n):
        piece.face((haut, precedent[j], precedent[(j + 1) % n]), matiere)
    return piece


def _verre(genre, ouverte=False):
    r, h, b, epaule, _ = _PROFILS[genre]
    corps = [
        (r - 10, 1.8),
        (r - 5.8, 0),
        (r - 3.6, 0),
        (r - 0.89, 1.62),
        (r, 5),
        (r - 0.22, 10.4),
        (r - 0.22, b),
        *epaule,
        (12.27, h - 26),
        (12.27, h - 16),
        (13.55, h - 8.5),
        (13.55, h - 4.7),
    ]
    # La paroi s'épaissit à l'épaule et au niveau de la piqûre du culot.
    interieur = [(r - 10, 6.6), (r - 5, 6.6), (r - 2.8, 10.6)]
    for (a, z), e in zip(epaule, (2.6, 2.8, 3.2, 3.0, 2.8, 2.55)):
        interieur.append((a - e, z))
    interieur.extend(((9.5, h - 26), (9.5, h - 4.7)))
    col = None if genre == "vin" and ouverte else genre
    yield _tour("Verre", corps + interieur[::-1], 6, 10.2, "verre", col=col)
    # Un fin intervalle de calcul évite les surfaces diélectriques confondues.
    liquide = [(r - 10.12, 6.88), (r - 5.25, 6.88), (r - 3.04, 10.8)]
    if genre == "vin" and ouverte:
        # Après avoir servi le gobelet à moitié. Le liquide sous ce
        # ménisque contient 264,7 ml. Les 110,3 ml restants sont au verre.
        liquide.append((27.96, 116.85))
    else:
        liquide.extend((a - 0.26, z) for a, z in interieur[3:9])
    arase = liquide[-1][1]
    liquide.append((liquide[-1][0] - 0.9, arase - 0.29))
    yield _tour("Contenu", liquide, 10.51, arase - 0.36, "boisson")


def _capsule(genre):
    h = _PROFILS[genre][1]
    if genre == "vin":
        p = [
            (13.85, -4.23),
            (14.03, -12.1),
            (14.47, -12.1),
            (14.49, -10.8),
            (14.34, -10.04),
            (14.18, -0.86),
            (13.2, 0),
        ]
        n = _N
    else:
        # Couronne à 21 dents. Deux anneaux gaufrés forment le bord rabattu.
        p = [(13.84, -4.22), (14.6, -7.47), (15.26, -7.81), (14.08, -0.9), (12.66, 0)]
        n = 42
    return _tour(
        "Capsule",
        [(r, h + z) for r, z in p],
        h - 4.22,
        h - 0.21,
        "laque",
        n=n,
        sertir=genre != "vin",
        bague=genre == "vin",
    )


def _etiquette(genre):
    """Papier gommé de 0,17 mm, collé en arc sur les facettes du fût."""
    r, _, _, _, (bas, haut) = _PROFILS[genre]
    piece = _Maillage("Étiquette")
    motif = ("source", "vin", "limonade").index(genre)
    niveaux = [0, 0.16, 0.79, 1]
    a, b = _N // 2, len(niveaux) - 1
    points = {}
    for i in range(a + 1):
        u = i / a
        t = (u - 0.5) * tau / 2
        bord = (2 * u - 1) ** 2
        arrondi = bord**7 * 3.1
        if genre == "source":
            relief = 7.5 * cos(3 * t) * (1 - bord) ** 2
        elif genre == "vin":
            relief = 2.2 * (1 - bord)
        else:
            relief = -8 * bord
            arrondi += 6 * bord
        for j, v in enumerate(niveaux):
            h = (1 - v) * (bas + arrondi) + v * (haut + relief - arrondi)
            for k, rayon in enumerate((r - 0.005, r - 0.175)):
                points[i, j, k] = piece.point(rayon * sin(t), -rayon * cos(t), h)
    for i in range(a):
        for j in range(b):
            coins = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            piece.face(
                [points[x, y, 0] for x, y in coins],
                "papier",
                [_uv(motif, x / a, niveaux[y]) for x, y in coins],
            )
            piece.face([points[x, y, 1] for x, y in coins[::-1]], "dos")
    bord = (
        [(i, 0) for i in range(a)]
        + [(a, j) for j in range(b)]
        + [(i, b) for i in range(a, 0, -1)]
        + [(0, j) for j in range(b, 0, -1)]
    )
    for k, (i, j) in enumerate(bord):
        u, v = bord[k - 1]
        piece.face([points[u, v, 0], points[u, v, 1], points[i, j, 1], points[i, j, 0]], "dos", lisse=False)
    return piece


def _pieces(genre, ouverte=False):
    yield from _verre(genre, ouverte)
    yield _etiquette(genre)
    yield _capsule(genre)


def _partager(registre, nom, construire):
    """Réutiliser les données de la scène, sans modifier un éventuel homonyme."""
    identifiant = "Buvette · " + nom
    entree = registre.get(identifiant)
    if entree:
        if entree.get("buvette_modele") == identifiant:
            return entree
        for valeur in registre:
            if valeur.get("buvette_modele") == identifiant:
                return valeur
    entree = construire(identifiant)
    entree["buvette_modele"] = identifiant
    return entree


def _image(bpy):
    def imprimer(nom):
        pixels = _imprimes()
        h, w = pixels.shape[:2]
        image = bpy.data.images.new(nom, width=w, height=h, alpha=False)
        image.colorspace_settings.name = "sRGB"
        image.pixels.foreach_set(pixels.ravel())
        image.update()
        image.file_format = "PNG"
        image.filepath_raw = "//etiquettes-buvette.png"
        image.pack()
        return image

    return _partager(bpy.data.images, "Trois étiquettes", imprimer)


# Teinte du matériau sous éclairage de studio, rugosité, métal, réfraction,
# transmission et opacité du verre dans les formats de consultation.
_MATIERES = {
    "source verre": (0x78BA64, 0.126, 0.0, 1.51, 0.94, 0.52),
    "source boisson": (0xE2ECCD, 0.063, 0.0, 1.332, 0.98, 0.14),
    "source laque": (0xDACCA5, 0.29, 0.62, 1.48, 0, 1),
    "vin verre": (0x89A447, 0.11, 0.0, 1.51, 0.92, 0.52),
    "vin boisson": (0x71142A, 0.094, 0.0, 1.341, 0.77, 0.94),
    "vin laque": (0xAE2428, 0.26, 0.37, 1.46, 0, 1),
    "limonade verre": (0xE8F4DE, 0.081, 0.0, 1.51, 0.98, 0.22),
    "limonade boisson": (0xF9E898, 0.13, 0.0, 1.348, 0.81, 0.41),
    "limonade laque": (0xF2B51A, 0.26, 0.38, 1.46, 0, 1),
    "filet": (0xD4A246, 0.223, 0.66, 1.47, 0, 1),
    "papier": (0xFFFFFF, 0.458, 0, 1.48, 0, 1),
    "dos": (0xDED5BC, 0.55, 0, 1.48, 0, 1),
}


def _matiere(bpy, genre, nom, rendu):
    cle = nom if nom in _MATIERES else genre + " " + nom
    couleur, rugosite, metal, indice, transmission, opacite = _MATIERES[cle]

    def creer(identifiant):
        mat = bpy.data.materials.new(identifiant)
        mat.use_nodes = True
        graphe = mat.node_tree
        bsdf = next(n for n in graphe.nodes if n.type == "BSDF_PRINCIPLED")

        def canal(i):
            c = ((couleur >> i) & 255) / 255
            return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

        rgb = tuple(canal(i) for i in (16, 8, 0))
        mat.diffuse_color = rgb + (1 if rendu else opacite,)
        mat.roughness = rugosite
        mat.metallic = metal
        bsdf.inputs["Base Color"].default_value = rgb + (1,)
        bsdf.inputs["Roughness"].default_value = rugosite
        bsdf.inputs["Metallic"].default_value = metal
        bsdf.inputs["IOR"].default_value = indice
        if nom == "papier":
            texture = graphe.nodes.new("ShaderNodeTexImage")
            texture.location = (bsdf.location.x - 315, bsdf.location.y)
            texture.image = _image(bpy)
            graphe.links.new(texture.outputs["Color"], bsdf.inputs["Base Color"])
        if transmission and rendu:
            bsdf.inputs["Transmission Weight"].default_value = transmission
        elif transmission:
            bsdf.inputs["Alpha"].default_value = opacite
            mat.use_backface_culling = True
            if hasattr(mat, "surface_render_method"):
                mat.surface_render_method = "BLENDED"
            else:
                mat.blend_method = "BLEND"
        return mat

    identifiant = cle + (" · léger" if transmission and not rendu else "")
    return _partager(bpy.data.materials, identifiant, creer)


def bouteille(x, y, z, genre="source", *, angle=0.0, rendu=True, ouverte=False):
    """Centre du culot en mètres. L'étiquette regarde vers −Y à zéro radian.

    Renvoie le verre, le contenu, l'étiquette et la capsule. Chaque bouteille
    supplémentaire du même type emploie les mêmes maillages et matériaux.
    """
    import bpy

    if genre not in _PROFILS:
        raise ValueError("Choisir source, vin ou limonade")
    objets = []
    for piece in _pieces(genre, ouverte):
        if ouverte and piece.nom == "Capsule":
            continue
        nom = _NOMS[genre] + " · " + piece.nom
        if ouverte and genre == "vin" and piece.nom in ("Verre", "Contenu"):
            nom += " · entamé"
        version = " · léger" if not rendu and piece.nom in ("Verre", "Contenu") else ""
        mesh = _partager(bpy.data.meshes, nom + version, lambda n: piece.installer(bpy, n, genre, rendu))
        objet = bpy.data.objects.new(nom, mesh)
        objet.location = (x, y, z)
        objet.rotation_euler.z = angle
        bpy.context.collection.objects.link(objet)
        objets.append(objet)
    return objets
