"""Déjeuner sur la première table du bar Atlantique, vers 1989.

Les proportions et les matières sont estimées sur la vue de Michel Henri.
Les détails non lisibles sur la prise de vue sont des interprétations.
Le maillage se dessine en millimètres depuis le centre de la table.
L'appel public dejeuner(x, y, z) utilise les mètres de la scène Blender.
"""

from math import copysign, cos, exp, pi, radians, sin, sqrt, tau
from random import Random


def _melange(a, b, t):
    t = min(1.0, max(0.0, t))
    return tuple(i + (j - i) * t for i, j in zip(a, b))


def _teinte(c, k):
    return tuple(min(255, max(0, v * k)) for v in c)


def _lineaire(c):
    def canal(k):
        x = k / 255
        return x / 12.92 if x < 0.04045 else ((x + 0.055) / 1.055) ** 2.4

    return tuple(map(canal, c)) + (1.0,)


def _puissance(x, n):
    return copysign(abs(x) ** n, x)


def _decaler(p, origine, angle):
    u, v, h = p
    return (
        origine[0] + u * cos(angle) - v * sin(angle),
        origine[1] + u * sin(angle) + v * cos(angle),
        origine[2] + h,
    )


class _Piece:
    """Réunir les petites formes de même matière, sans opérateur de scène."""

    def __init__(self, nom, couleur, rugosite, *, peint=False, indice=1.5, transmission=0.0, surface=None):
        self.nom = nom
        self.couleur = couleur
        self.rugosite = rugosite
        self.indice = indice
        self.transmission = transmission
        self.surface = surface
        self.sommets = []
        self.faces = []
        self.pigments = [] if peint else None

    def point(self, p, teinte=None):
        self.sommets.append(p)
        if self.pigments is not None:
            self.pigments.append(teinte if teinte is not None else self.couleur)
        return len(self.sommets) - 1

    def bande(self, bas, haut):
        for i in range(len(bas)):
            self.faces.append((bas[i - 1], bas[i], haut[i], haut[i - 1]))

    def profil(self, sections, n, section):
        """Les contours sont vus dans le sens direct depuis le haut."""
        precedent = None
        for valeur in sections:
            rang = [self.point(section(valeur, tau * i / n)) for i in range(n)]
            if precedent is None:
                self.faces.append(rang[::-1])
            else:
                self.bande(precedent, rang)
            precedent = rang
        self.faces.append(precedent)

    def peau(self, nu, nv, epaisseur, echantillon):
        """Surface fermée, à épaisseur verticale pour les feuilles et le papier."""
        self.grille = (nu, nv)
        haut = []
        bas = []
        for i in range(nu + 1):
            h = []
            b = []
            for j in range(nv + 1):
                (x, y, z), c = echantillon(i / nu, 2 * j / nv - 1)
                h.append(self.point((x, y, z), c))
                b.append(self.point((x, y, z - epaisseur), _teinte(c, 0.93)))
            haut.append(h)
            bas.append(b)
        # Même diagonale sur les deux faces. Un limbe chiffonné est plus
        # mince que la flèche de ses quadrilatères, qui ne sont pas plans.
        for i in range(nu):
            for j in range(nv):
                for couche, sens in ((haut, 1), (bas, -1)):
                    a, b = couche[i : i + 2]
                    self.faces.append((a[j], b[j], b[j + 1])[::sens])
                    self.faces.append((a[j], b[j + 1], a[j + 1])[::sens])

        def tour(m):
            return [a[0] for a in m] + m[-1][1:] + [a[-1] for a in m[-2::-1]] + m[0][-2:0:-1]

        self.bande(tour(bas), tour(haut))

    def installer(self, bpy, centre, rendu):
        # Chaque pièce garde un pivot local pour rester déplaçable.
        xy = [(max(v) + min(v)) / 2 for v in zip(*self.sommets)]
        pivot = (*xy[:2], min(p[2] for p in self.sommets))
        nom = "Atlantique · " + self.nom
        mesh = bpy.data.meshes.new(nom)
        mesh.from_pydata(
            [tuple((u - v) * 0.001 for u, v in zip(p, pivot)) for p in self.sommets], [], self.faces
        )
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        # Sur les chants minces, éviter qu'une normale lissée depuis le
        # dessous n'assombrisse la face éclairée jusque dans le modèle glTF.
        if self.surface in ("feuille", "chair"):
            mesh.set_sharp_from_angle(angle=radians(84 if self.surface == "feuille" else 75))
        mat = bpy.data.materials.new(nom)
        if bpy.app.version < (5, 0, 0):
            mat.use_nodes = True
        mat.diffuse_color = _lineaire(self.couleur)
        mat.roughness = self.rugosite
        arbre = mat.node_tree
        bsdf = next(n for n in arbre.nodes if n.type == "BSDF_PRINCIPLED")
        bsdf.inputs["Roughness"].default_value = self.rugosite
        bsdf.inputs["IOR"].default_value = self.indice
        bsdf.inputs["Base Color"].default_value = mat.diffuse_color
        if self.pigments is not None:
            a = mesh.color_attributes.new(name="Nuances", type="BYTE_COLOR", domain="POINT")
            a.data.foreach_set("color", [k for c in self.pigments for k in _lineaire(c)])
            couleur = arbre.nodes.new("ShaderNodeVertexColor")
            couleur.layer_name = a.name
            couleur.location = (bsdf.location.x - 250, bsdf.location.y)
            arbre.links.new(couleur.outputs["Color"], bsdf.inputs["Base Color"])
        if self.surface == "papier":
            from enseigne import serviette

            image = serviette()
            couche = mesh.uv_layers.new(name="Impression")
            nx, ny = self.grille
            for boucle in mesh.loops:
                x, y = divmod(boucle.vertex_index // 2, ny + 1)
                couche.uv[boucle.index].vector = (1 - y / ny, x / nx)
            couleur = arbre.nodes.new("ShaderNodeTexImage")
            couleur.location = (bsdf.location.x - 340, bsdf.location.y)
            couleur.image = image
            couleur.extension = "EXTEND"
            arbre.links.new(couleur.outputs["Color"], bsdf.inputs["Base Color"])
        if self.transmission:
            if rendu:
                bsdf.inputs["Transmission Weight"].default_value = self.transmission
            else:
                alpha = 0.14 if self.indice < 1.38 else 0.245
                bsdf.inputs["Alpha"].default_value = alpha
                mat.diffuse_color = (*mat.diffuse_color[:3], alpha)
                if hasattr(mat, "surface_render_method"):
                    mat.surface_render_method = "BLENDED"
                else:
                    mat.blend_method = "BLEND"
        elif rendu and (self.pigments is not None or self.surface == "papier"):
            self._relief(arbre, bsdf, couleur)
        mesh.materials.append(mat)
        mesh.update()
        objet = bpy.data.objects.new(nom, mesh)
        objet.location = tuple(a + b * 0.001 for a, b in zip(centre, pivot))
        bpy.context.collection.objects.link(objet)
        return objet

    def _relief(self, arbre, bsdf, pigments):
        # Le maillage et ses teintes suffisent au modèle portable. En gros plan,
        # la rugosité locale rompt les reflets lisses d'une matière moulée.
        pain = self.surface == "croûte"
        echelle, force, profondeur = {
            "croûte": (66, 0.52, 0.00045),
            "papier": (204, 0.19, 0.00008),
            "pulpe": (52, 0.14, 0.000052),
            "chair": (72, 0.21, 0.000094),
            "terrine": (44, 0.34, 0.00028),
            "feuille": (81, 0.21, 0.000082),
        }.get(self.surface, (83, 0.18, 0.000065))
        entree = arbre.nodes.new("ShaderNodeTexNoise")
        x, y = bsdf.location
        entree.location = (x - 820, y - 310)
        entree.inputs["Scale"].default_value = echelle
        entree.inputs["Detail"].default_value = 3.3 if pain else 2.0
        entree.inputs["Roughness"].default_value = 0.62
        relier = arbre.links.new
        hauteur = entree.outputs["Fac"]
        if self.surface == "pulpe":
            bsdf.inputs["Coat Weight"].default_value = 0.24
            bsdf.inputs["Coat Roughness"].default_value = 0.12
        if self.surface == "feuille":
            # Une partie de la lumière incidente traverse le limbe, d'où les
            # bords clairs lorsque la portion est vue face aux baies.
            diffuse = arbre.nodes.new("ShaderNodeBsdfTranslucent")
            diffuse.location = (x + 270, y + 160)
            melange = arbre.nodes.new("ShaderNodeMixShader")
            melange.location = (x + 490, y + 58)
            sortie = next(n for n in arbre.nodes if n.type == "OUTPUT_MATERIAL")
            sortie.location = (x + 710, y + 58)
            melange.inputs[0].default_value = 0.14
            relier(pigments.outputs["Color"], diffuse.inputs["Color"])
            relier(bsdf.outputs[0], melange.inputs[1])
            relier(diffuse.outputs[0], melange.inputs[2])
            relier(melange.outputs[0], sortie.inputs["Surface"])
        if self.surface in ("croûte", "terrine", "chair"):
            # Les aspérités de la croûte, le persillé de la terrine ou les
            # fibres du thon accrochent la lumière à des échelles distinctes.
            rampe = arbre.nodes.new("ShaderNodeValToRGB")
            rampe.location = (x - 605, y - 400)
            rampe.color_ramp.interpolation = "EASE"
            for etape, teinte in zip(rampe.color_ramp.elements, (0.39, 0.62)):
                etape.position = teinte
            subdivision = rampe.color_ramp.elements.new(0.451)
            subdivision.color = (0.38, 0.38, 0.38, 1)
            relier(hauteur, rampe.inputs["Fac"])
            hauteur = rampe.outputs["Color"]
            flammage = arbre.nodes.new("ShaderNodeMixRGB")
            pigments.location = (x - 705, y)
            flammage.location = (x - 310, y)
            flammage.blend_type = "OVERLAY"
            flammage.inputs[0].default_value = {"croûte": 0.32, "terrine": 0.56, "chair": 0.22}[self.surface]
            relier(pigments.outputs["Color"], flammage.inputs[1])
            relier(hauteur, flammage.inputs[2])
            relier(flammage.outputs[0], bsdf.inputs["Base Color"])
        relief = arbre.nodes.new("ShaderNodeBump")
        relief.location = (x - 285, y - 270)
        relief.inputs["Strength"].default_value = force
        relief.inputs["Distance"].default_value = profondeur
        relier(hauteur, relief.inputs["Height"])
        relier(relief.outputs["Normal"], bsdf.inputs["Normal"])


def _vaisselle():
    assiette = _Piece("Assiette en faïence", (247, 244, 227), 0.215)
    # Talon, aile très basse et ourlet adouci.
    assiette.profil(
        [
            (0.46, 1.8),
            (0.50, 1.5),
            (0.53, 0.19),
            (0.54, 0),
            (0.57, 0),
            (0.58, 0.24),
            (0.596, 1.65),
            (0.695, 3.8),
            (0.76, 7.3),
            (0.848, 13.4),
            (0.906, 16.3),
            (0.966, 17.1),
            (0.992, 17.95),
            (1, 19.3),
            (0.998, 20.2),
            (0.986, 21.2),
            (0.91, 21),
            (0.861, 19.45),
            (0.805, 16.8),
            (0.709, 9.95),
            (0.653, 7.6),
            (0.605, 6.6),
            (0.57, 6.4),
        ],
        64,
        lambda s, t: _decaler(
            (94 * s[0] * _puissance(cos(t), 0.738), 132 * s[0] * _puissance(sin(t), 0.738), s[1]),
            (-193, -4, 0),
            -0.037,
        ),
    )
    yield assiette

    # Les cannelures du gobelet sont taillées sous un bord circulaire, puis
    # disparaissent à l'intérieur. Le liquide a son propre ménisque relevé.
    verre = _Piece("Gobelet à pans coupés", (239, 248, 249), 0.064, indice=1.49, transmission=1.0)
    eau = _Piece("Eau plate", (246, 252, 255), 0.024, indice=1.333, transmission=1.0)

    def base(t, r):
        return (-354 + r * cos(t), 143 + r * sin(t))

    def coupe(s, t):
        rayon, z, facette = s
        angle = pi / 12
        r = rayon * (1 - facette * (1 - cos(angle) / cos((t % (2 * angle)) - angle)))
        return (*base(t, r), z)

    verre.profil(
        [
            (18.6, 1.42, 0.89),
            (21.9, 1.21, 0.94),
            (22.68, 0.72, 0.98),
            (23.31, 0.18, 1),
            (23.75, 0, 1),
            (26, 0, 1),
            (26.42, 0.8, 1),
            (26.66, 2.13, 1),
            (26.63, 2.53, 1),
            (26.77, 2.85, 1),
            (26.85, 3.42, 1),
            (31.7, 62.6, 1),
            (31.82, 63.15, 1),
            (32.4, 64, 0.55),
            (32.6, 65.6, 0.02),
            (35, 94, 0),
            (35.65, 95, 0),
            (36.08, 96, 0),
            (35.6, 96.9, 0),
            (34.72, 97, 0),
            (34.17, 96.4, 0),
            (34.12, 95.2, 0),
            (31.38, 65, 0),
            (30.75, 62.5, 0.9),
            (26.14, 6, 0.9),
            (25.27, 4.35, 0.9),
            (24, 3.8, 0.85),
        ],
        48,
        coupe,
    )
    eau.profil(
        [
            (23.9, 3.9, 0.85),
            (25.13, 4.46, 0.9),
            (26, 6, 0.9),
            (29.98, 55, 0.9),
            (30.06, 56.15, 0.9),
            (29.8, 56.28, 0.9),
            (29.43, 55.55, 0.9),
            (27, 55.3, 0),
        ],
        48,
        coupe,
    )
    yield verre
    yield eau

    # Petite bouteille pleine. Un seul dioptre pour le corps nervuré, l'eau et
    # la paroi mince, afin de ne pas créer de doubles reflets en temps réel.
    bouteille = _Piece("Petite bouteille nervurée", (212, 219, 251), 0.126, indice=1.39, transmission=1.0)
    profil = [
        (12, 5.4),
        (21, 3.8),
        (24, 0.09),
        (26.2, 0),
        (28, 0.57),
        (29.2, 1.96),
        (29.8, 4.35),
        (30, 8),
        (29.85, 10),
        (28.8, 11.3),
        (28.8, 12.4),
        (29.9, 14),
    ]
    for i in range(7):
        z = 22 + 14.5 * i
        profil.extend(
            [
                (30, z - 1.6),
                (29.7, z - 0.85),
                (28.51, z + 0.15),
                (28.51, z + 1.17),
                (29.72, z + 2),
                (30, z + 2.9),
            ]
        )
    profil.extend(
        [
            (30, 118),
            (29.7, 120.4),
            (28.65, 121.5),
            (28.68, 123),
            (29.7, 124),
            (29.9, 127),
            (29.7, 133),
            (28.4, 137),
            (25, 141),
            (17.9, 146.5),
            (16.15, 148.5),
            (15, 151),
            (15, 152.6),
            (18.84, 153.3),
            (19.1, 154.2),
            (18.6, 155.2),
            (15, 155.6),
            (15, 158.4),
            (14, 160),
        ]
    )
    # La bouteille d’eau est entre l’assiette et le bord opposé, à
    # droite du vin dans le champ de l’objectif de 1989.
    bx, by = -53, -41
    bouteille.profil(profil, 40, lambda s, t: (bx + s[0] * cos(t), by + s[0] * sin(t), s[1]))
    yield bouteille
    bouchon = _Piece("Bouchon et bague", (203, 214, 234), 0.43)
    bouchon.profil(
        [
            (15.25, 156, 0),
            (16.72, 156, 0),
            (16.93, 156.4, 0),
            (16.85, 158.9, 0),
            (15.83, 159.55, 0),
            (16.67, 160.11, 0),
            (16.92, 161, 0),
            (17.08, 161.9, 1),
            (17.08, 174.8, 1),
            (16.87, 175.79, 0),
            (16.48, 176.27, 0),
            (15.75, 176.55, 0),
            (14, 176.57, 0),
            (13, 176, 0),
        ],
        108,
        lambda s, t: (
            bx + (s[0] + s[2] * 0.31 * cos(54 * t)) * cos(t),
            by + (s[0] + s[2] * 0.31 * cos(54 * t)) * sin(t),
            s[1],
        ),
    )
    yield bouchon

    fourchette = _Piece("Fourchette en polystyrène ivoire", (235, 233, 211), 0.30)

    def manche(t, u):
        largeur = 6.4 - 3.1 * sin(t * pi) + max(t - 0.85, 0) * 26
        return _decaler(
            (t * 119, u * largeur, 2.50 + 3.4 * t * t + 0.48 * u * u), (-315, 213, 0), -0.263
        ), fourchette.couleur

    fourchette.peau(14, 4, 2.5, manche)
    for i in range(4):

        def dent(t, u):
            return _decaler(
                (
                    118.63 + 30 * t,
                    (i - 1.5) * 5.02 + u * (2.14 - 1.7 * t**3),
                    5.86 + 4.12 * t - 1.68 * sin(t * pi),
                ),
                (-315, 213, 0),
                -0.263,
            ), fourchette.couleur

        fourchette.peau(6, 2, 1.2, dent)
    yield fourchette


def _pain(rng):
    # La serviette se soulève au coin libre. L’impression suit les plis.
    papier = _Piece("Serviette pliée", (237, 236, 231), 0.84, surface="papier")
    centre = (-209, -189, 0.56)
    angle = -0.393

    def plis(t, u):
        v = t - 0.5
        a = 0.31 * cos(3 * u + t * 4) + 0.48 * cos(4 * u) - 0.55 * exp(-88 * u * u)
        b = 1.6 * max(-u, 0) ** 3 * max(-v * 2, 0) ** 2 + 0.75 * v + 0.19 * cos(11 * u + 4 * v)
        x, y, _ = _decaler((185 * v, 63 * u, 0), (-251, -174, 0), -0.051)
        # Le poids du petit pain tasse le papier sur l'empreinte du talon.
        dx, dy, _ = _decaler((x - centre[0], y - centre[1], 0), (0, 0, 0), -angle)
        s = (dx / 34) ** 2 + (dy / 19) ** 2
        libre = min(1.0, max(0.0, 0.96 * (s - 1)))
        pli = 0.79 * sin(13 * t + u) + 0.26 * cos(15 * u + 2.1 * v)
        h = 0.72 + libre * max(0.0, a + b + pli * abs(u) ** 3)
        return (x, y, h), papier.couleur

    papier.peau(24, 32, 0.72, plis)
    yield papier

    # La grigne s'ouvre de biais sur l'épaule. Resserrement des échantillons
    # à cet endroit pour modéliser la lèvre, le sillon et la mie mise à nu.
    pain = _Piece("Petit pain fendu", (178, 125, 68), 0.75, peint=True, surface="croûte")
    n = 64
    precedent = None
    for i in range(51):
        u = (i - 25) / 25.35
        r = (1 - abs(u) ** 2.32) ** 0.46
        fente = max(0.0, 1 - (u / 0.855) ** 2) ** 0.75
        milieu = 2.06 + 0.29 * u + 0.039 * sin(11 * u) + 0.025 * sin(25 * u)
        bouche = fente * (0.25 + 0.031 * cos(14 * u) + 0.019 * sin(24 * u))
        rang = []
        for j in range(n):
            pas = tau * j / n - pi
            ecart = pas - 0.68 * sin(pas)
            t = milieu + ecart
            s = ecart / (0.036 + bouche)
            creux = fente * exp(-((s / 0.72) ** 4))
            arrete = fente * exp(-(((s + 1.03) / 0.22) ** 2))
            bord = fente * exp(-(((s - 0.98) / 0.24) ** 2))
            grain = rng.uniform(-1, 1)
            farine = rng.uniform(-1, 1)
            relief = 1.06 * cos(7 * u + 2.4 * cos(t)) + 0.74 * sin(5 * t + 6 * u)
            relief += grain * (0.55 + 0.8 * creux + 0.48 * arrete)
            relief += 3.82 * arrete + 1.61 * bord - 6.3 * creux
            v = (32 + relief) * r * cos(t) + 1.13 * sin(u * 4)
            z = max(0.16, 26.4 + (28.8 + relief) * r * sin(t))
            p = (50 * u + 0.28 * r * farine, v, z)
            cuisson = 0.22 + 0.47 * min(1, z / 45) + 0.115 * sin(t * 3 + 9 * u)
            cuisson += 0.13 * cos(12 * u + 5 * t) + 0.12 * grain
            c = _melange((227, 183, 114), (143, 78, 35), cuisson)
            c = _melange(c, (87, 47, 21), 0.93 * arrete + 0.77 * bord)
            c = _melange(c, (237, 199, 139), creux * (1.17 + 0.59 * grain))
            c = _melange(c, (116, 77, 40), 0.51 * exp(-((z / 4.7) ** 2)))
            c = _teinte(c, 1 + 0.104 * grain + 0.128 * farine)
            rang.append(pain.point(_decaler(p, centre, angle), c))
        if i:
            pain.bande(precedent, rang)
        else:
            pain.faces.append(rang[::-1])
        precedent = rang
    pain.faces.append(precedent)
    yield pain


def _sur_assiette(p):
    return _decaler(p, (-193, -4, 0), -0.037)


def _nervures(t, u, phase):
    """Relief et teinte du pétiole et des ramifications sur une feuille."""
    centrale = exp(-((u / (0.092 + 0.19 * (1 - t))) ** 2)) * (1 - t)
    rameau = (3.5 + 0.23 * sin(phase)) * t - 0.45 * abs(u) - 0.07 * sin(phase + 5 * u)
    laterales = max(0, cos(tau * rameau)) ** 4 * (1 - u**4) * sin(t * pi)
    return 0.88 * centrale + 0.32 * laterales, 0.85 * centrale + 0.34 * laterales


def _appui(centre, rayons, angle, inclinaison=0.0, *, marge=0.0):
    """Enveloppe sous une garniture ovoïde qui comprime la laitue."""
    ox, oy, z = centre
    rx, ry, rz = rayons
    ca, sa = cos(angle), sin(angle)
    c, s = cos(inclinaison), sin(inclinaison)
    # Rayon de l'ellipse projetée et pente du plan des tangentes verticales.
    largeur = sqrt((rx * c) ** 2 + (rz * s) ** 2)
    pente = (rz**2 - rx**2) * s * c / largeur**2
    profondeur = rx * rz / largeur

    def appuyer(x, y, h):
        u = (x - ox) * ca + (y - oy) * sa
        v = (y - oy) * ca - (x - ox) * sa
        d = (u / largeur) ** 2 + (v / ry) ** 2
        if d > 6.25:
            return h
        # La feuille épouse le dessous du fruit et se relève un peu au-delà
        # de son bord pour ne pas couper la face tranchée.
        remontee = 0.21 * d + 1.35 * max(0, sqrt(d) - 0.93) ** 2
        return min(h, z + pente * u + profondeur * (remontee - 1) - marge)

    return appuyer


# Les garnitures et leurs empreintes dans la laitue partagent les mêmes repères.
# x et y sont dans le plan de l'assiette, en millimètres.
_OEUF = ((17, 38, 43), (26, 18, 18), 2.72, 0.87)
_TOMATES = (
    (-2, 88, 29, 2.1, 14.2, 1.27),
    (-14, -79, 30, 3.8, 13.2, 0.43),
    (50, -41, 29, 0.3, 14, 1.35),
    (-38, 11, 30, 2.3, 12, 0.83),
)
_OLIVES = (
    (36, 75, 29, 0.22),
    (-39, 46, 24, 3.9),
    (-5.7, -99.1, 27, 2.8),
    (-33, -42, 27, -1.7),
    (43, -17, 28, 0.64),
)


def _feuilles(rng):
    appuis = [_appui(*_OEUF, marge=-0.26)]
    appuis.extend(_appui((x, y, z), (r, r, r), a, marge=0.68) for x, y, z, a, r, _ in _TOMATES)
    appuis.extend(_appui((x, y, z), (10.4, 7.72, 7.8), a) for x, y, z, a in _OLIVES)
    laitue = _Piece("Laitue et frisée", (134, 174, 76), 0.439, peint=True, surface="feuille")
    nervures = _Piece("Côtes des feuilles", (201, 216, 141), 0.44, peint=True)
    tons = [
        (72, 115, 51),
        (98, 147, 66),
        (144, 191, 92),
        (177, 210, 119),
        (203, 229, 156),
        (222, 239, 189),
    ]

    def feuille(a, depart, fin, largeur, base, levee, ton, dessus):
        phase = rng.random() * tau
        roulis = rng.uniform(-7, 7)
        pente = rng.uniform(0.31, 1.3)
        face = tons[ton]
        cote = _melange(face, (235, 239, 191), 0.72)
        n, m = (20, 12) if dessus else (10, 6)

        def surface(t, u):
            t = (1 - cos(pi * t)) * 0.5
            ampleur = 0.025 + 0.072 * (1 - t) + 0.91 * sin(pi * t**1.19) ** 0.54
            k = phase + 4.4 * t
            lobe = sin(20 * t + 4.3 * u + k)
            bord = sin(16 * u + k) + 0.7 * cos(28 * t + u * 5.16)
            d = depart + (fin - depart) * t
            d += 0.44 * sin(9 * t + phase)
            # La largeur reste croissante suivant u, même sur les fronces
            # terminales. Cela évite de recouper le dessous d'un même limbe.
            aile = 1 + 0.11 * sin(16 * t + phase) + 0.086 * cos(k * 5)
            aile += 0.126 * u * sin(33 * t + phase) + 0.07 * u**2 * cos(24 * t + phase)
            v = largeur * ampleur * u * aile
            v += 4.6 * t * sin(k)
            h = base + levee * (t * (0.24 + 0.76 * t) + 0.18 * pente * sin(4 * t))
            crete, sillon = _nervures(t, u, phase)
            h += ampleur * (crete + u * roulis * sin(k) + 2.57 * cos(k * 2 - 4.1 * u))
            h += ampleur * (u * u * (5.84 + 2.23 * lobe) + 1.58 * bord * (abs(u) ** 3 + t**7))
            h += levee * 0.19 * t**4 * sin(phase + 3 * u * ampleur)
            x = d * cos(a) - v * sin(a)
            y = d * sin(a) + v * cos(a)
            for appuyer in appuis:
                h = appuyer(x, y, h)
            # L'aile de l'assiette se relève. Laisser passer les bords
            # chiffonnés au-dessus du rebord de faïence.
            s = ((abs(x) / 94) ** 2.71 + (abs(y) / 132) ** 2.71) ** (1 / 2.71)
            h = max(h, 6.66 + min(15.5, max(0, s - 0.58) * 51))
            veine = sillon + 0.51 * (1 - t) ** 2 + 0.19 * abs(u) ** 5
            c = _melange(face, cote, veine)
            c = _teinte(
                c,
                0.937
                + 0.076 * sin(17 * t + 2 * u)
                + 0.08 * cos(8 * u - 17 * t)
                + 0.046 * sin(15 * u + 14 * t)
                + 0.04 * t,
            )
            return _sur_assiette((x, y, h)), c

        laitue.peau(n, m, 0.37, surface)
        if not dessus:
            return
        # Le pétiole longe la nervure médiane, en s'effilant.
        precedent = None
        for i in range(n):
            x, y, z = surface(i / n, 0)[0]
            r = 1.46 * (1 - i / n) ** 1.39 + 0.136
            rang = []
            for j in range(6):
                a0 = tau * j / 6
                v = r * cos(a0)
                rang.append(nervures.point((x - v * sin(a), y + v * cos(a), z + r * 0.67 * sin(a0)), cote))
            if i:
                nervures.bande(precedent, rang)
            else:
                nervures.faces.append(rang[::-1])
            precedent = rang
        nervures.faces.append(precedent)

    for i in range(16):
        a = tau * i / 16 + rng.uniform(-0.116, 0.116)
        distance = 1 / sqrt((cos(a) / 94) ** 2 + (sin(a) / 132) ** 2)
        feuille(
            a,
            8 + rng.random() * 5,
            distance * rng.uniform(0.72, 0.86),
            rng.uniform(20, 29),
            6.68 + i % 3,
            rng.uniform(14, 24),
            i % 4,
            False,
        )
    for i in range(11):
        a = tau * (i + 0.33) / 11
        distance = 1 / sqrt((cos(a) / 94) ** 2 + (sin(a) / 132) ** 2)
        # Laisser l'œuf et le thon visibles entre les feuilles.
        feuille(
            a,
            22,
            distance * rng.uniform(0.71, 0.91),
            rng.uniform(18, 27),
            13.4,
            rng.uniform(17, 30),
            [2, 3, 1, 3, 0, 3, 5, 4, 5, 1, 4][i],
            True,
        )
    for a, d, longueur, largeur, h, c in [
        (2.86, 32, 63, 18, 28, 2),
        (4.13, 32, 58, 18, 29, 5),
        (-0.93, 24, 61, 17, 17, 4),
        (1.24, 33, 66, 21, 29, 2),
    ]:
        feuille(a, d, longueur, largeur, 21, h, c, True)
    yield laitue
    yield nervures


def _tomate(piece, position, loges, phase):
    """Un fruit coupé. Les loges baissent entre les cloisons et retiennent le jus."""
    petite = loges == 2
    n = 36 if petite else 60
    alea = Random(int(2500 * phase) + loges)
    peau = piece.couleur
    pulpe = (225, 85, 53)
    cote = (238, 116, 72)
    jaune = (249, 183, 107)

    def coupe(t, r):
        a = loges * t + phase + 0.163 * sin(5 * t + 3 * r)
        nervure = (0.5 - 0.5 * cos(a)) ** 6
        loge = 1 - nervure
        liseret = (0.5 + 0.5 * cos(2 * a)) ** 3
        coeur = exp(-((r / 0.236) ** 2))
        chair = _melange(pulpe, cote, 0.72 * nervure + 0.12 * liseret)
        chair = _melange(chair, jaune, 0.87 * coeur)
        chair = _melange(chair, (248, 177, 108), 0.59 * nervure**2 * (1 - r))
        largeur = 0.192 + 0.022 * cos(4 * t + phase)
        s = abs((r - 0.555) / largeur)
        poche = loge * exp(-(s**6))
        suc = _melange((103, 13, 6), (176, 57, 14), exp(-((s / 0.71) ** 4)))
        rouge = _melange(chair, suc, poche)
        z = 0.013 * coeur - 0.052 * poche + 0.006 * sin(8 * t + 3 * r) * r
        return z, rouge

    def point(t, r, h):
        angle = t + 0.028 * sin(4 * t + phase)
        v = r * (1 + 0.024 * cos(loges * t + phase) + 0.013 * sin(5 * t))
        # Les deux coupes n'ont pas tout à fait la même inclinaison.
        z = h + r * (h + 1) * (0.048 * sin(t + phase) - 0.04 * cos(t))
        return position(v * cos(angle), v * sin(angle), z)

    couronnes = [
        (0.195, -1.0, peau),
        (0.423, -0.965, peau),
        (0.653, -0.846, peau),
        (0.852, -0.627, peau),
        (0.969, -0.342, peau),
        (1.0, -0.088, peau),
        (0.99, -0.024, peau),
        (0.971, -0.007, (217, 51, 24)),
    ]
    couronnes += [
        (r, 0, None)
        for r in (
            0.929,
            0.855,
            0.784,
            0.739,
            0.701,
            0.644,
            0.552,
            0.442,
            0.378,
            0.344,
            0.275,
            0.163,
            0.063,
        )
    ]
    precedente = None
    for r, h, ton in couronnes:
        rang = []
        for i in range(n):
            t = i * tau / n
            z, c = coupe(t, r) if ton is None else (h, ton)
            nuance = 0.957 + 0.064 * cos(4 * t + phase - z) + alea.uniform(-0.049, 0.046)
            rang.append(piece.point(point(t, r, z), _teinte(c, nuance)))
        if precedente is None:
            piece.faces.append(rang[::-1])
        else:
            piece.bande(precedente, rang)
        precedente = rang
    piece.faces.append(precedente)

    # Pépins en relief, enchâssés par leur base sous la surface du gel.
    for k in range(loges):
        nb = alea.randint(4, 5) if petite else alea.randint(6, 8)
        for i in range(nb):
            ang = (i + alea.uniform(0.25, 0.71)) / nb - 0.5
            t = (tau * (k + 0.71 * ang) - phase) / loges
            r = alea.uniform(0.453, 0.518) + (i % 2) * 0.099
            h = coupe(t, r)[0] + 0.004
            lon = alea.uniform(0.053, 0.078)
            biais = alea.uniform(-0.52, 0.52)
            teinte = _melange((209, 137, 51), (247, 211, 131), alea.random())
            precedente = None
            for z, taille in ((-0.032, 0.61), (0.007, 1.0), (0.023, 0.54)):
                rang = []
                for j in range(6):
                    a = j * tau / 6
                    u = lon * cos(a) * taille
                    v = 0.038 * (1 + 0.2 * cos(a)) * sin(a) * taille
                    theta = t + (u * sin(biais) + v * cos(biais)) / r
                    radial = r + u * cos(biais) - v * sin(biais)
                    p = point(theta, radial, h + z)
                    rang.append(piece.point(p, _teinte(teinte, 0.95 + 3 * z)))
                if precedente is None:
                    piece.faces.append(rang[::-1])
                else:
                    piece.bande(precedente, rang)
                precedente = rang
            piece.faces.append(precedente)


def _orientation(centre, rayons, rotation, inclinaison):
    """Transformation locale d'une garniture vers le repère de l'assiette."""

    def position(x, y, z):
        x, y, z = x * rayons[0], y * rayons[1], z * rayons[2]
        return _sur_assiette(
            _decaler(
                (
                    x * cos(inclinaison) + z * sin(inclinaison),
                    y,
                    z * cos(inclinaison) - x * sin(inclinaison),
                ),
                centre,
                rotation,
            )
        )

    return position


def _oeuf():
    position = _orientation(*_OEUF)
    piece = _Piece("Œuf dur", (248, 237, 207), 0.40, peint=True)
    peau, chair, coeur = (244, 238, 213), (255, 250, 231), (234, 164, 45)
    couches = [
        (0.076, -0.992, peau),
        (0.27, -0.955, peau),
        (0.5, -0.854, peau),
        (0.75, -0.643, peau),
        (0.87, -0.47, peau),
        (0.977, -0.233, peau),
        (0.998, -0.062, peau),
        (0.994, -0.01, chair),
        (0.968, 0, chair),
        (0.75, 0.003, chair),
        (0.634, 0.004, chair),
        (0.613, 0.006, coeur),
        (0.584, 0.044, coeur),
        (0.44, 0.078, coeur),
        (0.22, 0.100, coeur),
    ]
    precedent = None
    for i, (r, h, c) in enumerate(couches):
        rang = []
        for j in range(28):
            t = tau * j / 28
            v = 1 + 0.184 * r * cos(t)
            p = position(r * cos(t), r * sin(t) * v, h)
            rang.append(piece.point(p, _teinte(c, 0.984 + 0.057 * cos(t * 5 + h))))
        if i:
            piece.bande(precedent, rang)
        else:
            piece.faces.append(rang[::-1])
        precedent = rang
    piece.faces.append(precedent)
    return piece


def _olive(piece, centre, a):
    position = _orientation(centre, (7.4, 7.72, 10.36), a, 1.23 + 0.11 * sin(a))
    # La peau se replie dans l'attache du pédoncule.
    profil = [
        (-0.999, 0.053),
        (-0.93, 0.36),
        (-0.81, 0.58),
        (-0.62, 0.77),
        (-0.41, 0.92),
        (-0.19, 0.98),
        (0.03, 1.0),
        (0.31, 0.955),
        (0.53, 0.84),
        (0.74, 0.67),
        (0.89, 0.44),
        (0.939, 0.27),
        (0.93, 0.17),
        (0.88, 0.137),
        (0.776, 0.154),
        (0.69, 0.108),
    ]
    precedent = None
    for i, (z, r) in enumerate(profil):
        rang = []
        for j in range(20):
            t = j * tau / 20
            r0 = r * (1 + 0.018 * sin(7 * t + a) + 0.025 * cos(4 * t - z))
            c = _melange(piece.couleur, (103, 65, 36), 0.37 + 0.21 * sin(a + 5 * t) + 0.25 * z)
            p = position(r0 * cos(t), r0 * sin(t), z)
            rang.append(piece.point(p, c if i < 13 else (39, 20, 12)))
        if i:
            piece.bande(precedent, rang)
        else:
            piece.faces.append(rang[::-1])
        precedent = rang
    piece.faces.append(precedent)


def _garniture(rng):
    yield _oeuf()

    tomate = _Piece("Tomates cerises", (165, 34, 17), 0.24, peint=True, surface="pulpe")
    for x, y, z, a, r, p in _TOMATES:
        position = _orientation((x, y, z), (r, r * 0.94, r), a, p)
        _tomate(tomate, position, 2, a + p)
    yield tomate

    olives = _Piece("Olives brunes", (43, 26, 15), 0.216, peint=True)
    for x, y, z, a in _OLIVES:
        _olive(olives, (x, y, z), a)
    yield olives

    carotte = _Piece("Carottes râpées", (223, 124, 27), 0.37, peint=True)
    for i in range(23):
        angle = rng.uniform(-0.8, 1.3)
        long = rng.uniform(8.5, 17.4)
        teinte = _teinte(carotte.couleur, rng.uniform(0.81, 1.14))
        origine = (
            rng.uniform(13.3, 14.7) + 6.5 * sin(i * 0.19),
            rng.uniform(-5.4, -4.6) + 4.7 * cos(i * 0.21),
            13 + 1.14 * i,
        )

        def ruban(t, u):
            p = (
                (2 * t - 1) * long,
                1.28 * u + 1.21 * sin(pi * t),
                2.16 * sin(5 * t - 2.5) * cos(2 * angle) + u * 0.43,
            )
            return _sur_assiette(_decaler(p, origine, angle)), teinte

        carotte.peau(6, 1, 1.45, ruban)
    yield carotte


def _thon(rng):
    # Le thon se détache en feuillets parallèles sur une tranche de muscle.
    # Quelques lamelles se redressent sans quitter le morceau qui les porte.
    thon = _Piece("Thon émietté", (201, 159, 135), 0.53, peint=True, surface="chair")
    for ox, oy, oz, a, longueur, w, h in [
        (-9, -32, 11, 0.81, 19, 15, 19),
        (11, -32, 12, 0.32, 19, 18, 26),
        (16, -61, 16, 1.35, 22, 12, 22),
        (-1, -55, 19, -0.58, 18, 15, 19),
        (12, -47, 28, 0.32, 18, 16, 18),
    ]:
        couleur = _teinte(thon.couleur, rng.uniform(0.92, 1.06))

        def placer(u, v, z):
            point = (u, v, z - 0.23 * u - 0.14 * v)
            return _sur_assiette(_decaler(point, (ox, oy, oz), a))

        precedent = None
        for t, r in [
            (0, 0.65),
            (0.18, 0.88),
            (0.37, 1),
            (0.51, 0.9),
            (0.59, 0.98),
            (0.76, 0.92),
            (0.87, 0.68),
        ]:
            rang = []
            for j in range(16):
                phi = tau * j / 16
                q = r * rng.uniform(0.927, 1.078)
                u = longueur * (_puissance(cos(phi), 0.67) * q + 0.21 * t)
                v = w * _puissance(sin(phi), 0.77) * q
                bruit = rng.uniform(-0.02, 0.02)
                z = h * (t + bruit * sin(pi * t / 0.87))
                c = _teinte(couleur, (0.74 + 0.26 * t) * rng.uniform(0.87, 1.094))
                rang.append(thon.point(placer(u, v, z), c))
            if precedent is None:
                thon.faces.append(rang[::-1])
            else:
                thon.bande(precedent, rang)
            precedent = rang
        thon.faces.append(precedent)

        for i in range(10):
            axe = (i / 9 - 0.5) * 1.64 * w
            demi = longueur * rng.uniform(0.61, 0.891)
            decalage = longueur * rng.uniform(-0.13, 0.29)
            epaisseur = rng.uniform(1.37, 2.96)
            largeur = rng.uniform(1.22, 1.9) * epaisseur
            phase = rng.random() * tau
            ton = _teinte(couleur, rng.uniform(0.87, 1.16))
            pente = rng.uniform(-0.18, 0.13)
            soulevement = rng.uniform(0.64, 3.46)

            def feuillet(t, s):
                u = (2 * t - 1) * demi + decalage
                bord = 0.15 + 0.81 * sin(pi * t) ** 0.58 + 0.124 * sin(18 * t + phase)
                v = axe + largeur * s * bord + pente * u + 0.74 * cos(7 * t + phase)
                z = h * (0.886 - 0.178 * (v / w) ** 4 - 0.123 * (u / longueur) ** 4)
                z += epaisseur * (0.58 + 0.22 * cos(9 * t + phase)) + 0.82 * s
                z += soulevement * (1 - t) ** 3 + 0.45 * sin(6 * s + 11 * t + phase)
                c = _teinte(ton, 0.98 + 0.092 * s + 0.075 * cos(13 * t + 5.2 * s + phase))
                return placer(u, v, z), c

            thon.peau(7, 3, epaisseur, feuillet)
    yield thon


def _pieces():
    rng = Random(19890924)
    yield from _vaisselle()
    yield from _pain(rng)
    yield from _feuilles(rng)
    yield from _garniture(rng)
    yield from _thon(rng)


def dejeuner(x, y, z, *, rendu=True):
    """Installer les pièces dans la collection active, sans modifier la sélection.

    Le mode rendu utilise les indices de réfraction. Pour les visionneuses
    sans transmission optique, rendu=False active une transparence simple.
    """
    import bpy

    return [piece.installer(bpy, (x, y, z), rendu) for piece in _pieces()]
