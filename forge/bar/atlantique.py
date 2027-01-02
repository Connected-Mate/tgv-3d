"""TGV Atlantique, deux îlots dans le bar de la voiture 4 (1989)."""

from math import atan2, cos, hypot, pi, sin

from atelier import (
    ambiance,
    bloc,
    cadre,
    communs,
    cyl,
    jonction,
    lum,
    mat,
    ovale,
    plaque,
    rayon,
    structure,
    tige,
)
from equipement import baie, ouvrant
from tabourets import grille_basse, tabouret
from mosaique import carreaux, sol
from service import cafetiere, gobelet, pailles, pliages, produits, tasses


PAS_PLAFONNIERS = 2.167
AXES_PLAFONNIERS = tuple(3.315 + j * PAS_PLAFONNIERS for j in range(6))


def lisse_centrale(x, s, creme):
    """Deux groupes de trois fentes sur les pans de la traverse entre les baies."""
    z = 1.4215
    verre = mat("Lisse · opaline", "dff594", 0.37, e=2.26)
    bas = mat("Lisse · opaline basse", "dfefc6", 0.37, e=2.16)
    # La hauteur totale reste dans les 98 mm libres entre les deux vitrages.
    profil = [(1.137, 0.013), (1.178, 0.044), (1.219, 0.044), (1.242, 0.021)]
    section = [(s * y, z + h) for y, h in profil] + [(s * y, z - h) for y, h in reversed(profil)]
    corps = plaque("Lisse · caisson", section, x - 1.081, x + 1.081, creme, 0.001)
    corps.rotation_euler = (pi / 2, 0, pi / 2)
    # Chaque gorge débouche sur son diffuseur, légèrement en retrait de la face.
    for pan in (-1, 0, 1):
        angle = pan * atan2(0.036, 0.027)
        rot = (-s * (pi / 2 + angle), 0, 0)
        y = 1.143 if pan else 1.125
        h = z + pan * 0.0325
        largeur, fente = (0.045, 0.024) if pan else (0.038, 0.026)
        for u in (x - 0.5405, x + 0.5405):
            cadre(
                "Lisse · gorge",
                (u, s * y, h),
                [
                    (1.081, largeur, 0.0005, 0.013),
                    (1.081, largeur, 0.0005, 0),
                    (0.564, fente + 0.003, 0.011, 0),
                    (0.561, fente, 0.0095, 0.0015),
                    (0.561, fente, 0.0095, 0.013),
                ],
                creme,
                rot=rot,
                chant=0,
                nb=4,
            )
            ovale(
                "Lisse · verre",
                (u, s * (y + 0.0085 * cos(angle)), h - 0.0085 * sin(angle)),
                (0.565, fente + 0.004, 0.004),
                bas if pan < 0 else verre,
                0.011,
                0,
                nb=4,
                rot=rot,
            )


def plafonnier(x, s, creme, p, rang):
    """Ébrasement moulé dans le rampant. Le verre se trouve au fond de la cuvette."""
    a = 0.69
    rot = (-s * a, 0, 0)

    def position(dx=0, v=0, d=0):
        return x + dx, s * (1.105 + v * cos(a) + d * sin(a)), 2.033 - v * sin(a) + d * cos(a)

    cadre(
        "Ébrasement · cuvette",
        position(),
        [
            (1.866, 0.46, 0.004, 0.0445),
            (1.866, 0.46, 0.004, -0.0445),
            (1.8, 0.341, 0.087, -0.0445),
            (1.791, 0.332, 0.0825, -0.043),
            (1.784, 0.325, 0.079, -0.038),
            (1.769, 0.306, 0.07, -0.004),
            (1.759, 0.296, 0.065, 0.005),
            (1.742, 0.275, 0.056, 0.015),
            (1.742, 0.275, 0.056, 0.0445),
        ],
        creme,
        rot=rot,
        chant=0,
        nb=8,
    )
    ovale(
        "Tube · diffuseur",
        position(d=0.021),
        (1.755, 0.286, 0.01),
        mat("Néon · opale", "fff5d8", 0.359, e=3.54),
        0.061,
        0,
        nb=8,
        rot=rot,
    )
    # La casquette réduit la zone éclairée en lumière rasante côté couloir.
    if s < 0 or x < 10.9:
        lum(
            "Plafonnier · reflet du pavillon",
            (x, 0.937 * s, 2.046),
            (x, 0.706 * s, 2.1335),
            (1.31, 0.066),
            2.1 if x > 10.9 else 3.02,
            "fffbba",
            0.63,
        )
    # Un panneau étroit, à joints creux, sépare deux cuvettes voisines.
    dernier = len(AXES_PLAFONNIERS) - 1
    if rang in (0, dernier):
        bord = -1 if rang == 0 else 1
        bloc("Rampant · retour", position(bord * 1.008), (0.146, 0.46, 0.089), creme, 0.001, rot=rot, seg=1)
    if rang == dernier:
        return
    axe = PAS_PLAFONNIERS / 2
    bloc("Rampant · panneau", position(axe), (0.297, 0.46, 0.089), creme, 0.001, rot=rot, seg=1)
    # La retombée au-dessus du kiosque occupe la place de la plaque.
    if s > 0 and x + PAS_PLAFONNIERS > 10.9:
        return
    cadre(
        "Passage technique · contour",
        position(axe, -0.035, -0.0445),
        [
            (0.092, 0.116, 0.014, 0.001),
            (0.092, 0.116, 0.014, -0.0021),
            (0.084, 0.108, 0.011, -0.0021),
            (0.084, 0.108, 0.011, 0.001),
        ],
        p["gris"],
        rot=rot,
        chant=0,
        nb=4,
    )
    ovale(
        "Passage technique · fond",
        position(axe, -0.035, -0.0445),
        (0.086, 0.11, 0.002),
        mat("Plaque · gris brun", "716955", 0.484, 0.15),
        0.011,
        0,
        nb=4,
        rot=rot,
    )
    cyl(
        "Rampant · fixation",
        position(axe + 0.114, -0.196, -0.045),
        0.004,
        0.002,
        p["alu"],
        rot,
        n=8,
        chant=0,
    )
    for dx in (-0.195, 0, 0.195):
        bloc("Rampant · attache", position(axe + dx, 0.181, -0.045), (0.023, 0.011, 0.003), p["alu"], rot=rot)


def pavillon():
    """Un joint transversal, dans l'axe du panneau entre les deux diffuseurs."""
    jaune = mat("Pavillon · jaune soleil", "d6b800", 0.669, 0.028, 194, diffus=0.391)
    ame = mat("Pavillon · joint", "9f7920", 0.768)
    bloc("Pavillon · support", (8.939, 0, 2.1685), (13.54, 1.939, 0.064), ame, 0.005)
    limites = [2.169, *(x + PAS_PLAFONNIERS / 2 for x in AXES_PLAFONNIERS), 15.709]
    for x0, x1 in zip(limites, limites[1:]):
        bloc(
            "Pavillon jaune",
            ((x0 + x1) / 2, 0, 2.1375),
            (x1 - x0 - 0.0022, 1.822, 0.008),
            jaune,
            0.0007,
            seg=2,
        )
    lum(
        "Casquette · reflet du pavillon",
        (10.598, 0.154, 2.041),
        (11.094, 0.154, 2.121),
        (1.312, 0.117),
        1.19,
        "ffefba",
        0.63,
    )


def caisse(p):
    creme = mat("Paroi · ivoire", "e4ddc9", 0.344, 0.015, 351, vernis=0.28, diffus=0.041)
    fond = mat("Revêtement · linoléum", "7d7369", 0.391, 0.016, 195, diffus=0.41)
    perle = mat("Accoudoir · souris", "777574", 0.511, 0.05, 490, diffus=0.153)
    with rayon("Plancher et cloisons"):
        support = bloc("Plancher de la voiture", (9.04, 0, -0.045), (13.65, 2.737, 0.09), fond, 0.002)
        sol(support, fond)
        ouvrant(2.309, 1, creme, -0.133)
        ouvrant(15.496, -1, creme, -0.365)
        for k in (-1, 1):
            bloc("Sous les baies", (8.974, k * 1.313, 0.412), (13.51, 0.115, 0.833), p["gris"], 0.006)
            bloc("Retombée de plafond", (8.988, k * 1.285, 1.928), (13.541, 0.123, 0.325), creme, 0.014)
            for x1, x2 in [(2.268, 2.449), (4.284, 4.533), (6.362, 6.5655), (15.2335, 15.804)]:
                bloc(
                    "Trumeau de bout",
                    ((x1 + x2) / 2, 1.275 * k, 1.348),
                    (x2 - x1, 0.126, 1.193),
                    creme,
                    0.012,
                )
            for x in (3.367, 5.448):
                baie(x, 1.222 * k, 1.328, 1.84, 1.162, (1.601, 0.726), creme, 0.126, 3.8)
                ovale("Tablette basse", (x, 1.101 * k, 0.733), (1.835, 0.318, 0.053), p["gris"], 0.051, 0.004)
                ovale(
                    "Tablette basse · formica",
                    (x, 1.094 * k, 0.765),
                    (1.823, 0.312, 0.018),
                    creme,
                    0.054,
                    0.003,
                )
            for x in (7.649, 9.816, 11.983, 14.150):
                if k > 0 and x > 10.9:
                    bloc("Paroi de cuisine", (x, k * 1.273, 1.363), (2.167, 0.133, 1.248), creme, 0.007)
                    continue
                for z in (1.199, 1.644):
                    baie(x, 1.23 * k, z, 2.166, 0.444, (1.733, 0.347), creme, 0.092, 2.0)
                lisse_centrale(x, k, creme)
                bloc("Soubassement", (x, k * 1.236, 0.586), (2.156, 0.128, 0.817), creme, 0.009)
                bloc("Plinthe", (x, k * 1.209, 0.109), (2.162, 0.066, 0.213), p["noir"], 0.007)
                grille_basse(x, k, p)
                ovale("Bar · retour", (x, k * 1.112, 0.948), (2.164, 0.331, 0.079), p["gris"], 0.037, 0.007)
                ovale("Bar · surface", (x, k * 1.11, 0.998), (2.151, 0.321, 0.019), creme, 0.036, 0.004)
                bloc("Bar · profil mat", (x, k * 0.945, 0.976), (2.134, 0.028, 0.065), p["chant"], 0.006)
                if x > 10.9:
                    continue
            for x in (3.367, 5.448, 7.649, 9.816):
                h = 0.732 if x > 6 else 0.531
                for d in (-1, 1):
                    u = x + d * 0.461
                    y = k * (0.864 if x < 6 else 0.892)
                    tabouret(u, y, h, p, perle)
    with rayon("Lanterneau et plafonnier"):
        pavillon()
        for s in (-1, 1):
            for j, x in enumerate(AXES_PLAFONNIERS):
                plafonnier(x, s, creme, p, j)
                lum(
                    "Éclairage des baies",
                    (x, 0.99 * s, 1.904),
                    (x, 0.73 * s, 0.7),
                    (1.604, 0.15),
                    2.02,
                    "fff4de",
                )


def pied_ilot(p, x, y, patine):
    """Cotes des habillages estimées sur la vue de 1989."""
    satin = mat("Îlot · aluminium satiné", "878b8f", 0.282, 0.697, -312)
    rainure = mat("Îlot · stries", "8c754a", 0.312, 0.656, -201)
    panneau = mat("Îlot · stratifié clair", "d6d5cd", 0.363, 0.069, 417, vernis=0.11, diffus=0.033)
    ovale("Îlot · socle", (x, y, 0.002), (0.479, 0.431, 0.004), p["noir"], 0.051, 0.001, coupe=True)
    ovale("Îlot · piédestal", (x, y, 0.492), (0.450, 0.396, 0.978), satin, 0.045, 0.002, coupe=True)
    cadre(
        "Îlot · plinthe",
        (x, y, 0),
        [
            (0.483, 0.435, 0.051, 0.003),
            (0.483, 0.435, 0.051, 0.006),
            (0.452, 0.398, 0.046, 0.022),
            (0.436, 0.382, 0.043, 0.022),
            (0.436, 0.382, 0.043, 0.003),
        ],
        mat("Îlot · plinthe satinée", "898989", 0.369, 0.672, -181),
        coupe=True,
        chant=0.0007,
    )
    for k in (-1, 1):
        # Sur les petits côtés, la grille occupe les deux tiers inférieurs.
        face = x + 0.225 * k
        bloc("Ouïes · fond", (face, y, 0.508), (0.004, 0.299, 0.909), p["fente"], 0.001)
        for j in range(20):
            bloc(
                "Ouïes · bronze",
                (face + 0.003 * k, y + (j - 9.5) * 0.0147, 0.358),
                (0.005, 0.0032, 0.608),
                rainure,
                0.0007,
                seg=1,
            )
        cadre(
            "Bac · cadre",
            (face, y, 0.807),
            [
                (0.292, 0.291, 0.003, 0.001),
                (0.292, 0.291, 0.003, 0.007),
                (0.219, 0.232, 0.002, 0.007),
                (0.219, 0.232, 0.002, 0.001),
            ],
            patine,
            rot=(0, k * pi / 2, 0),
            chant=0.0008,
            nb=3,
        )
        bloc("Bac · bascule", (face + 0.0036 * k, y, 0.807), (0.004, 0.226, 0.213), patine, 0.001)
        # Les grands côtés ont deux panneaux clairs séparés par un montant vertical.
        bloc("Façade latérale · joint", (x, y + k * 0.198, 0.49), (0.35, 0.005, 0.929), p["noir"], 0.001)
        for dx in (-0.0875, 0.0875):
            bloc(
                "Façade latérale · panneau",
                (x + dx, y + k * 0.201, 0.49),
                (0.165, 0.004, 0.92),
                panneau,
                0.0015,
            )
        bloc("Façade latérale · meneau", (x, y + k * 0.202, 0.49), (0.009, 0.006, 0.929), p["chant"], 0.001)
        cyl(
            "Façade latérale · bouton",
            (x + 0.036, y + k * 0.204, 0.49),
            0.012,
            0.006,
            p["chant"],
            (pi / 2, 0, 0),
        )


def inox():
    """Façades d’îlot, grain du brossage et léger voile d’essuyage."""
    acier = mat("Inox · brossé 18/10", "84898e", 0.241, 0.837)
    if ambiance() != "rendu" or acier.get("brossage"):
        return acier
    acier["brossage"] = True
    arbre = acier.node_tree
    bs = arbre.nodes["Principled BSDF"]
    lien = arbre.links.new

    def noeud(nom, x, y):
        n = arbre.nodes.new("ShaderNode" + nom)
        n.location = (x, y)
        return n

    p = noeud("NewGeometry", -1340, 0)
    # Stries très fines dans le sens du laminage. Les marques plus
    # larges relèvent principalement la rugosité aux zones de contact.
    axe = noeud("VectorMath", -1090, -180)
    axe.operation = "MULTIPLY"
    axe.inputs[1].default_value = (0.31, 0.31, 8.13)
    lien(p.outputs["Position"], axe.inputs[0])
    grain = noeud("TexNoise", -839, -176)
    grain.inputs["Scale"].default_value = 236.0
    grain.inputs["Detail"].default_value = 1.5
    lien(axe.outputs["Vector"], grain.inputs[0])
    traces = noeud("TexNoise", -839, 245)
    traces.inputs["Scale"].default_value = 12.3
    traces.inputs["Roughness"].default_value = 0.625
    traces.inputs["Detail"].default_value = 5.1
    lien(p.outputs["Position"], traces.inputs[0])
    ligne = noeud("Math", -608, -155)
    ligne.operation = "MULTIPLY_ADD"
    ligne.inputs[1].default_value = 0.21
    ligne.inputs[2].default_value = -0.104
    lien(grain.outputs["Fac"], ligne.inputs[0])
    prelevement = noeud("Math", -350, -207)
    prelevement.operation = "MULTIPLY_ADD"
    prelevement.inputs[1].default_value = 0.49
    lien(traces.outputs["Fac"], prelevement.inputs[0])
    lien(ligne.outputs[0], prelevement.inputs[2])
    lien(prelevement.outputs[0], bs.inputs["Roughness"])
    teinte = noeud("ValToRGB", -412, 216)
    for i, t in enumerate((0.71, 1.29)):
        teinte.color_ramp.elements[i].color = (*[c * t for c in acier.diffuse_color[:3]], 1)
    lien(traces.outputs["Fac"], teinte.inputs[0])
    lien(teinte.outputs["Color"], bs.inputs["Base Color"])
    return acier


def table(p, x, y):
    patine = inox()
    pied_ilot(p, x, y, patine)
    ovale(
        "Îlot · garde noire",
        (x, y, 0.982),
        (0.646, 0.584, 0.042),
        mat("Îlot · ceinture", "0e0e0f", 0.23, 0.052, -255, vernis=0.2),
        0.079,
        0.005,
        coupe=True,
    )
    # La lèvre et le chant sont la même feuille pliée. Le joint
    # de finition suit les huit pans, sans surface superposée.
    tôle = cadre(
        "Îlot · habillage replié",
        (x, y, 0),
        [
            (0.626, 0.564, 0.070, 1.002),
            (0.632, 0.570, 0.072, 1.008),
            (0.632, 0.570, 0.072, 1.098),
            (0.628, 0.566, 0.070, 1.108),
            (0.596, 0.541, 0.066, 1.128),
            (0.571, 0.515, 0.064, 1.123),
            (0.561, 0.507, 0.063, 1.105),
            (0.561, 0.507, 0.063, 1.076),
            (0.592, 0.529, 0.069, 1.002),
        ],
        patine,
        coupe=True,
        chant=0.0025,
    )
    tôle.data.materials.append(mat("Îlot · lèvre brillante", "afa292", 0.165, 0.886, -263))
    for face in tôle.data.polygons:
        if 3 <= face.index // 8 <= 5:
            face.material_index = 1
    haut = 1.109
    ovale("Îlot · mortier", (x, y, 1.101), (0.575, 0.521, 0.013), p["gris"], 0.064, 0.001, coupe=True)
    carreaux(x, y, haut + 0.0015, 1 if x < 8 else 2)
    return haut + 0.0015


def reserve(p):
    """Le présentoir de presse est au-dessus des produits, les bouteilles à côté."""
    # Les deux niveaux ont 24,5 et 35,3 cm de hauteur libre. Le rail
    # inférieur passe devant les étuis, le kiosque porte ses propres fils.
    bloc("Crédence", (12.245, 1.151, 1.383), (1.734, 0.11, 0.858), p["blanc"], 0.007)
    bas, haut = 1.164, 1.435
    for z, fin in ((bas, 12.982), (haut, 12.342)):
        debut = 11.462
        bloc(
            "Étagère · dessus",
            ((debut + fin) * 0.5, 1.007, z - 0.013),
            (fin - debut, 0.178, 0.026),
            p["alu"],
            0.004,
        )
        bloc(
            "Étagère · chant",
            ((debut + fin) * 0.5, 0.917, z - 0.011),
            (fin - debut, 0.009, 0.023),
            p["chant"],
            0.002,
        )
    for x in (11.47, 12.327, 12.966):
        bloc("Support des étagères", (x, 1.069, 1.389), (0.02, 0.054, 0.81), p["chant"], 0.003)
        tige("Étagère · ancrage", (x, 0.921, bas - 0.014), (x, 0.921, bas + 0.109), 0.007, p["poli"])
    tige("Étagère · tringle", (11.47, 0.921, bas + 0.102), (12.966, 0.921, bas + 0.102), 0.006, p["poli"])
    from presse import presse

    presse(11.983, 1.012, haut, petit=True)
    produits(11.589, 1.017, bas, 7)
    # Rangement latéral vu depuis le couloir, en retrait de l'angle.
    for x in (11.253, 11.569):
        for y in (-0.335, -0.201):
            bloc("Rayon du retour · profil", (x, y, 1.449), (0.036, 0.026, 0.726), p["chant"], 0.005)
    bloc("Rayon du retour · fond", (11.411, -0.178, 1.449), (0.352, 0.02, 0.726), p["gris"], 0.003)
    for z in (1.161, 1.46):
        bloc("Rayon du retour · tablette", (11.411, -0.268, z - 0.012), (0.28, 0.16, 0.024), p["alu"], 0.003)
        tige(
            "Rayon du retour · réglette",
            (11.253, -0.342, z + 0.107),
            (11.569, -0.342, z + 0.107),
            0.006,
            p["poli"],
        )
        for x in (11.253, 11.569):
            tige("Rayon du retour · garde", (x, -0.335, z + 0.107), (x, -0.201, z + 0.107), 0.006, p["poli"])
    from boissons import bouteille

    rendu = ambiance() == "rendu"
    types = ("source", "limonade", "vin")
    for j in range(6):
        bouteille(
            12.408 + j * 0.095,
            1.016,
            bas,
            ("vin", "limonade", "source")[j // 2],
            angle=-0.41 + 0.09 * j,
            rendu=rendu,
        )
        rang, position = divmod(j, 3)
        bouteille(
            11.325 + position * 0.086,
            -0.27,
            1.161 + rang * 0.299,
            types[(position + rang) % 3],
            angle=-1.05 if not position else 0.15 - 0.063 * j,
            rendu=rendu,
        )


def appareils(p):
    """Appareils du service, disposés le long du petit côté et du retour."""
    from mathutils import Matrix

    # La face des deux portes donne sur le personnel du bar, vers +Y.
    fume = mat("Étuve · verre fumé", "31291f", 0.119, 0.256, vernis=0.6)
    bakelite = mat("Étuve · bakélite", "332e28", 0.352, 0.04, 255)
    neon = mat("Étuve · voyant", "eb6723", 0.27, e=0.86)
    x = 12.934
    bloc("Étuve · embase", (x, -0.168, 1.103), (0.602, 0.305, 0.034), bakelite, 0.008)
    bloc("Étuve · carrosserie", (x, -0.171, 1.432), (0.682, 0.37, 0.624), p["gris"], 0.014)
    bloc("Étuve · flanc", (x - 0.342, -0.171, 1.431), (0.008, 0.322, 0.568), bakelite, 0.004)
    bloc("Étuve · commandes", (x + 0.279, 0.02, 1.461), (0.089, 0.018, 0.521), p["alu"], 0.007)
    for j in range(9):
        bloc(
            "Étuve · ouïe latérale",
            (x - 0.346, -0.163, 1.181 + j * 0.013),
            (0.004, 0.228, 0.007),
            p["noir"],
            0.002,
            seg=1,
        )
    for j in range(2):
        z = 1.328 + j * 0.265
        ovale(
            "Étuve · contreporte",
            (x - 0.047, 0.021, z),
            (0.528, 0.255, 0.016),
            bakelite,
            0.023,
            0.004,
            rot=(pi / 2, 0, 0),
        )
        ovale(
            "Étuve · hublot",
            (x - 0.047, 0.031, z - 0.012),
            (0.483, 0.181, 0.009),
            fume,
            0.019,
            0.004,
            rot=(pi / 2, 0, 0),
        )
        for u in (-0.208, 0.208):
            tige(
                "Étuve · entretoise",
                (x - 0.047 + u, 0.026, z + 0.09),
                (x - 0.047 + u, 0.064, z + 0.09),
                0.008,
                p["poli"],
            )
        tige(
            "Étuve · poignée",
            (x - 0.265, 0.064, z + 0.09),
            (x + 0.171, 0.064, z + 0.09),
            0.012,
            p["poli"],
            16,
            0.003,
        )
        cyl("Étuve · molette", (x + 0.279, 0.039, z - 0.027), 0.031, 0.035, bakelite, (pi / 2, 0, 0), 0.003)
        bloc("Étuve · index", (x + 0.279, 0.056, z - 0.008), (0.004, 0.002, 0.013), p["blanc"])
        cyl("Étuve · voyant", (x + 0.279, 0.029, z + 0.059), 0.007, 0.014, neon, (pi / 2, 0, 0))
    for j in range(17):
        bloc(
            "Étuve · grille basse",
            (x - 0.288 + j * 0.036, 0.015, 1.155),
            (0.021, 0.005, 0.022),
            p["noir"],
            0.002,
            seg=1,
        )

    # Retour du plan en inox, machine à deux groupes tournée vers le passage.
    bloc("Fond de cuisine", (14.256, 0.465, 1.449), (0.886, 1.431, 0.726), p["gris"], 0.014)
    for j in range(3):
        y = -0.006 + j * 0.469
        bloc("Battant du fond", (13.801, y, 1.449), (0.026, 0.462, 0.715), p["blanc"], 0.005)
        bloc("Prise de battant", (13.779, y, 1.23), (0.022, 0.18, 0.021), p["alu"], 0.003)
    with rayon("Café · retour") as groupe:
        cafetiere(0, 0, 0)
        tournee = Matrix.Rotation(-pi / 2, 3, "Z")
        for objet in groupe.objects:
            x, y, z = objet.location
            objet.location = (13.486 + y, 0.407 - x, 1.086 + z)
            objet.rotation_euler = (tournee @ objet.rotation_euler.to_matrix()).to_euler()
        ovale("Cafetière · semelle", (13.445, 0.407, 1.091), (0.352, 0.437, 0.01), bakelite, 0.017, 0.002)


def cannelures(contour, finition):
    """Relief fin du parement à l'avant du guichet et sur le pan coupé."""
    for (a, b), (x, y) in ((contour[-1], contour[0]), (contour[0], contour[1])):
        long = hypot(x - a, y - b)
        nombre = round((long - 0.034) / 0.009)
        pas = (long - 0.034) / nombre
        u = (x - a) / long
        v = (y - b) / long
        sommets = []
        faces = []
        # Sections quadrangulaires pour préserver le chant au format glTF.
        for j in range(nombre):
            s = 0.017 + pas * j
            for d, e in (
                (0.0, 0.00035),
                (0.0013, 0.00035),
                (0.002, 0.00074),
                (0.003, 0.0008),
                (0.008, 0.0008),
            ):
                i = len(sommets)
                for r, z in ((e, 0.1), (e, 0.945), (-0.001, 0.945), (-0.001, 0.1)):
                    sommets.append((a + (s + d) * u + v * r, b + (s + d) * v - u * r, z))
                if i:
                    for k in range(4):
                        h = (k + 1) % 4
                        faces.append((i - 4 + k, i + k, i + h, i - 4 + h))
        faces.extend([(0, 1, 2, 3), (i + 3, i + 2, i + 1, i)])
        structure("Guichet · fines cannelures", sommets, faces, finition, lisse=True)


def office(p):
    caisse = mat("Guichet · crème cannelée", "ccc3ad", 0.34, 0.1, 264)
    fond = mat("Guichet · bandeau brun", "443924", 0.231, 0.39, -125)
    creme = mat("Guichet · éclairage", "f4eddd", 0.247, 0.018, 243)
    contour = [
        (10.926, -0.161),
        (11.208, -0.417),
        (14.394, -0.417),
        (14.807, -0.206),
        (14.807, 1.251),
        (10.926, 1.251),
    ]

    def largeur(d):
        return [(x + (-1 if x < 12 else 1) * d, y + (-1 if y < 0 else 0) * d) for x, y in contour]

    from enseigne import arrondi, carte, enseigne
    from sucres import sucres

    with rayon("Office · porte de service"):
        # Îlot de travail ouvert entre le comptoir en L et les équipements.
        def retour(d):
            forme = largeur(d)
            return forme[:5] + [
                (13.126 - d, 1.251),
                (13.126 - d, 0.017 + d),
                (11.362 + d, 0.017 + d),
                (11.362 + d, 1.251),
                forme[5],
            ]

        plaque("Embase", retour(-0.023), 0, 0.093, p["noir"], 0.011)
        plaque("Joues de cuisine", retour(0), 0.093, 0.956, caisse, 0.008)
        cannelures(contour, caisse)
        for x in (11.613, 12.388, 13.418):
            bloc("Joue · joint de panneau", (x, -0.417, 0.522), (0.005, 0.004, 0.849), p["gris"], 0.001)
        bloc("Joue · prise encastrée", (12.325, -0.419, 0.864), (0.078, 0.013, 0.028), p["chant"], 0.004)
        bloc("Joue · feuillure", (12.325, -0.426, 0.86), (0.061, 0.003, 0.012), p["noir"], 0.001)
        plaque("Bandeau chocolat", retour(0.01), 0.953, 1.011, fond, 0.009)
        plaque("Plateau inox", retour(0.021), 1.011, 1.073, p["alu"], 0.019)
        plaque("Plan stratifié", retour(0.014), 1.073, 1.086, creme, 0.005)
        for z, h, m in [(1.812, 0.022, p["poli"]), (1.834, 0.184, p["gris"]), (2.018, 0.046, creme)]:
            plaque("Casquette · enseigne", arrondi(largeur(0.017)), z, z + h, m, 0.004)
        # La baie de vente reste ouverte entre la carte et le pan coupé.
        for x in (12.436, 14.379):
            bloc("Raidisseur", (x, -0.35, 1.449), (0.045, 0.048, 0.726), p["chant"], 0.006)
        ovale("Console d’angle", (10.973, -0.123, 1.449), (0.055, 0.04, 0.726), p["alu"], 0.009, 0.004)
        bloc("Caisson de la carte", (10.97, 0.921, 1.449), (0.13, 0.243, 0.726), p["alu"], 0.005)
        jonction(
            "Encadrement de la carte",
            (10.91, 0.921, 1.468),
            (0.245, 0.584, 0.022),
            0.017,
            0.014,
            p["poli"],
            rot=(pi / 2, 0, -pi / 2),
            r=0.002,
        )
        enseigne(1.926)
        carte(10.905, 0.921, 1.468)
        reserve(p)
        appareils(p)
        bloc("Bloc de préparation · plinthe", (12.238, 1.072, 0.026), (1.664, 0.356, 0.052), p["noir"], 0.004)
        bloc("Bloc de préparation", (12.238, 1.073, 0.458), (1.691, 0.39, 0.897), creme, 0.012)
        bloc("Bloc de préparation · plan", (12.238, 1.038, 0.929), (1.71, 0.433, 0.051), p["alu"], 0.008)
        for j in range(4):
            x = 11.611 + j * 0.417
            bloc("Placard bas", (x, 0.868, 0.476), (0.405, 0.027, 0.808), caisse, 0.008)
            bloc("Poignée", (x, 0.839, 0.781), (0.304, 0.027, 0.032), p["alu"], 0.005)
        sucres(11.024, 0.665, 1.086)
        pailles(11.162, 0.708, 1.086)
        pliages(11.129, 0.026, 1.086, 0.078)
        tasses(11.249, 0.599, 1.086, 4)
        for j in range(2):
            x = 11.81 + j * 0.381
            ovale(
                "Plateau inox de service", (x, -0.183, 1.0975), (0.36, 0.245, 0.023), p["alu"], 0.048, 0.005
            )
            jonction(
                "Plateau de service · bord",
                (x, -0.183, 1.114),
                (0.356, 0.241, 0.015),
                0.045,
                0.009,
                p["poli"],
                r=0.003,
            )
        for j in range(2):
            ovale(
                "Tube du comptoir",
                (11.492 + 1.336 * j, 0.416, 1.809),
                (0.86, 0.194, 0.024),
                p["lumiere"],
                0.061,
                0.008,
            )
            lum(
                "Tube de cuisine",
                (11.492 + 1.336 * j, 0.416, 1.76),
                (11.27 + 1.336 * j, 0.58, 1.059),
                (0.793, 0.157),
                1.2,
                "fff2d6",
            )
    with rayon("Fonds et raccords de plafond"):
        plaque("Retour de casquette", arrondi(largeur(0.006), 0.011), 2.059, 2.139, creme, 0.008)
        bloc("Retour · panneau supérieur", (12.91, 0.735, 2.077), (3.961, 1.013, 0.126), creme, 0.023)
        for x in (2.415, 15.46):
            lum(
                "Éclairage d’intercirculation",
                (x, -0.441, 1.908),
                (x, -0.441, 0.122),
                (0.073, 0.485),
                0.56,
                "fff1c7",
            )


def voiture():
    p = communs()
    caisse(p)
    office(p)
    # Les deux plateaux vus de trois quarts sont presque carrés. Proportions
    # estimées sur les biseaux avant et arrière, les joints et les assiettes.
    with rayon("Deux îlots indépendants"):
        h = table(p, 7.649, 0.017)
        table(p, 9.816, 0.017)
    with rayon("Service à table"):
        from boissons import bouteille
        from dejeuner import dejeuner
        from encas import encas

        rendu = ambiance() == "rendu"
        dejeuner(7.807, 0.024, h, rendu=rendu)
        gobelet(7.725, 0.13, h, True)
        bouteille(7.754, 0.21, h, "vin", angle=-1.074, rendu=rendu, ouverte=True)
        bouteille(9.697, -0.149, h, "source", angle=-0.579, rendu=rendu, ouverte=True)
        gobelet(9.693, -0.021, h)
        encas(9.925, 0.016, h, rendu=rendu)
