"""Bar du TGV Sud-Est en service commercial. Cotes intérieures estimées, R4 mixte."""

from math import atan2, cos, hypot, pi, sin, tan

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
    parois,
    plaque,
    rayon,
    rect,
    ruban,
    structure,
    tour,
)
from equipement import baie, ouvrant
from service import chauffe, gobelet, pliages, produits, tasses

_CENTRES_BAIES = (1.6655, 2.8145, 3.8195, 4.9685, 5.9735)
_SOUS_FACE = 2.045
_EPAISSEUR_PANNEAU = 0.026
_INCLINAISON = 0.711


def main_courante(x, dx, p):
    """Un tube poli, cintré dans les deux plans, s'ancre à chaque bout de la tablette."""
    r = 0.009
    c = 0.043
    h = 1.135
    y = -1.145
    v = -0.948
    n = 16
    sections = []

    def section(X, Y, Z, a, b, d, e, f, g):
        sections.append(
            [
                (
                    X + r * (a * cos(t) + e * sin(t)),
                    Y + r * (b * cos(t) + f * sin(t)),
                    Z + r * (d * cos(t) + g * sin(t)),
                )
                for t in (2 * pi * k / n for k in range(n))
            ]
        )

    for sens in (-1, 1):
        u = x + sens * (dx / 2 - 0.117)
        morceaux = []
        for j in range(10):
            t = j * pi / 18
            morceaux.append(
                (u - sens * c * (1 - sin(t)), y + c * (1 - cos(t)), h, -sens * sin(t), cos(t), 0, 0, 0, 1)
            )
        for j in range(10):
            t = j * pi / 18
            morceaux.append((u, v - c * (1 - sin(t)), h - c * (1 - cos(t)), -sens, 0, 0, 0, sin(t), cos(t)))
        morceaux.append((u, v, 1.065, -sens, 0, 0, 0, 1, 0))
        for params in morceaux if sens == 1 else reversed(morceaux):
            section(*params)
        cyl("Rosace de fixation", (u, v, 1.068), 0.015, 0.009, p["poli"], chant=0.0015)
    m = len(sections)
    faces = [tuple(range(n - 1, -1, -1)), tuple(range(n * (m - 1), n * m))]
    for i in range(m - 1):
        faces += parois(n, n * i, n * (i + 1))
    structure(
        "Main courante · tube cintré",
        [q for anneau in sections for q in anneau],
        faces,
        p["poli"],
        lisse=True,
    )


def gueridon(p, verni):
    """Guéridon debout indépendant, à l'extrémité du comptoir côté salle."""
    x, y, h = 6.088, 0.131, 1.029
    t = (x, y, h)
    cyl("Guéridon · tablette", (x, y, h - 0.024), 0.237, 0.048, verni, chant=0.006, n=96)
    tour(
        "Guéridon · pourtour poli",
        t,
        [
            (0.234, -0.032),
            (0.241, -0.031),
            (0.245, -0.027),
            (0.246, -0.022),
            (0.246, 0.002),
            (0.245, 0.005),
            (0.242, 0.007),
            (0.239, 0.0074),
            (0.234, 0.0074),
            (0.232, 0.006),
            (0.231, 0.004),
            (0.231, -0.001),
            (0.234, -0.002),
        ],
        p["poli"],
        96,
        True,
    )
    tour(
        "Guéridon · pied",
        (x, y, 0),
        [
            (0.001, 0),
            (0.143, 0),
            (0.146, 0.004),
            (0.146, 0.013),
            (0.144, 0.015),
            (0.129, 0.018),
            (0.073, 0.035),
            (0.064, 0.039),
            (0.061, 0.049),
            (0.061, h - 0.085),
            (0.066, h - 0.076),
            (0.155, h - 0.058),
            (0.158, h - 0.055),
            (0.158, h - 0.047),
            (0.001, h - 0.047),
        ],
        p["alu"],
        48,
        True,
    )


def _rive_inclinee(z, saillie=0.0):
    """Ordonnée du parement qui relie le haut des hublots au plafond."""
    return ((z - 1.975) * sin(_INCLINAISON) + 0.0265 + saillie) / cos(_INCLINAISON) - 1.103


def _jonction_verticale(x, p):
    a, b = 1.8415, _SOUS_FACE
    section = [
        (_rive_inclinee(a), a),
        (_rive_inclinee(a, 0.0016), a),
        (_rive_inclinee(b, 0.0016), b),
        (_rive_inclinee(b), b),
    ]
    joint = plaque("Jonction verticale", section, x - 0.0015, x + 0.0015, p["chant"], 0.0004, seg=2)
    joint.rotation_euler = (pi / 2, 0, pi / 2)


def circulation(p):
    cacao = mat("Stratifié · cacao", "602f18", 0.132, 0.135, 190, vernis=0.7)
    verni = mat("Stratifié · verni miroir", "572810", 0.043, 0.156, vernis=0.92)
    chamois = mat("Trumeau · rouge brique", "ae3e24", 0.345, 0.035, 277)
    ivoire = p["blanc"]
    with rayon("Cheminement et hublots"):
        bloc(
            "Plancher · moquette de laine",
            (3.92, 0, -0.038),
            (6.38, 2.724, 0.076),
            mat("Moquette · brun nuit", "291b15", 0.875, 0.0, 572, diffus=0.41),
            0.003,
        )
        for k in (-1, 1):
            bloc("Sous-baie", (3.92, k * 1.292, 0.664), (6.36, 0.096, 1.336), cacao, 0.004)
            if k > 0:
                for x, dx in ((1.127, 0.412), (6.292, 1.173)):
                    bloc("Plinthe", (x, 1.224, 0.085), (dx, 0.043, 0.169), p["noir"], 0.002)
            else:
                bloc("Plinthe", (3.92, -1.224, 0.085), (6.36, 0.043, 0.169), p["noir"], 0.002)
        bloc("Flanc sans baies", (3.92, 1.287, 1.654), (6.36, 0.095, 0.786), ivoire, 0.007)
        ouvrant(0.884, 1, ivoire, -0.013, sud_est=True)
        ouvrant(6.947, -1, ivoire, -0.031, sud_est=True)
        # Cinq petites baies au-dessus de la tablette. L'habillage des
        # embrasures suit le retrait des montants de la bande orange.
        centres = _CENTRES_BAIES
        for x in centres:
            baie(x, -1.194, 1.58, 0.837, 0.492, (0.632, 0.331), ivoire, 0.088, 1.66)
        for a, b in zip([0.79] + [q + 0.4185 for q in centres], [q - 0.4185 for q in centres] + [7.07]):
            bloc("Trumeau", (a * 0.5 + b * 0.5, -1.231, 1.58), (b - a + 0.002, 0.075, 0.506), chamois, 0.004)
        bloc("Dessous des hublots", (3.879, -1.231, 1.194), (6.219, 0.075, 0.28), cacao, 0.001)
        bloc("Bandeau filant", (3.92, -1.17, 1.304), (6.24, 0.088, 0.055), p["alu"], 0.004)
        for j in range(3):
            bloc(
                "Gorge de raccord",
                (3.922, -1.125, 1.284 + 0.013 * j),
                (6.16, 0.007, 0.004),
                p["gris"],
                0.0015,
            )
        bloc(
            "Pavillon",
            (3.92, -1.103, 1.975),
            (6.36, 0.053, 0.404),
            ivoire,
            0.008,
            rot=(-_INCLINAISON, 0, 0),
        )
        bloc("Jonc de pavillon", (3.912, -1.191, 1.831), (6.183, 0.025, 0.021), p["chant"], 0.003)
        for x in (2.24, 4.393, 6.45):
            _jonction_verticale(x, p)
        for x, dx in ((2.487, 2.774), (5.577, 2.391)):
            ovale("Fût de tablette", (x, -1.132, 0.481), (dx - 0.065, 0.14, 0.962), cacao, 0.063, 0.008)
            bloc("Adossement de tablette", (x, -1.222, 0.561), (dx - 0.299, 0.043, 0.779), cacao, 0.004)
            ovale("Sous-main courante", (x, -1.077, 1.003), (dx, 0.334, 0.084), cacao, 0.094, 0.012)
            for k in (-1, 1):
                u = x + k * (dx / 2 - 0.117)
                console = plaque(
                    "Console de fixation",
                    [(-1.07, 0.749), (-0.939, 0.933), (-0.939, 0.961), (-1.07, 0.961)],
                    -0.012,
                    0.012,
                    cacao,
                    0.005,
                )
                console.location.x = u
                console.rotation_euler = (pi / 2, 0, pi / 2)
            ovale(
                "Tablette · stratifié brillant",
                (x, -1.055, 1.053),
                (dx - 0.022, 0.287, 0.025),
                verni,
                0.085,
                0.003,
            )
            jonction(
                "Tablette · jonc argenté",
                (x, -1.054, 1.059),
                (dx - 0.002, 0.306, 0.024),
                0.092,
                0.014,
                p["poli"],
                r=0.004,
                nb=11,
            )
            main_courante(x, dx, p)
        gueridon(p, verni)


def _caisson(nom, contour, ouvertures, brun, z):
    """Un panneau plein, percé aux cotes extérieures de chaque optique."""
    import bmesh
    from mathutils import Vector
    from mathutils.geometry import tessellate_polygon

    anneaux = [contour] + [trou[::-1] for trou in ouvertures]
    sommets = [(x, y, h) for h in (z, z + _EPAISSEUR_PANNEAU) for ligne in anneaux for x, y in ligne]
    n = len(sommets) // 2
    triangles = tessellate_polygon([[Vector((x, y, 0.0)) for x, y in ligne] for ligne in anneaux])
    faces = [t[::-1] for t in triangles] + [tuple(k + n for k in t) for t in triangles]
    i = 0
    for ligne in anneaux:
        faces.extend(parois(len(ligne), i, n + i))
        i += len(ligne)

    # Équilibrer les diagonales du plat sans toucher aux bords des perçages.
    panneau = structure(nom, sommets, faces, brun)
    maille = bmesh.new()
    maille.from_mesh(panneau.data)
    plats = [f for f in maille.faces if len(f.verts) == 3]
    interieurs = [e for e in maille.edges if all(len(f.verts) == 3 for f in e.link_faces)]
    bmesh.ops.beautify_fill(maille, faces=plats, edges=interieurs, method="AREA")
    maille.to_mesh(panneau.data)
    maille.free()
    panneau.data.update()


def _rampe(p, contour, pose, z, brun, sens=1, pont=False):
    """Trois opalines affleurantes. Le métal couvre le bord du perçage sur 1,5 mm."""
    x, y, angle = pose
    ca, sa = cos(angle), sin(angle)
    rot = (0, 0, angle)
    trous = []

    def point(u, v, h=z):
        return x + u * ca - v * sa, y + u * sa + v * ca, h

    def percer(u, forme):
        trous.append([point(u + a, b)[:2] for a, b in forme])

    opale = mat("Opale · ton ivoire", "fff5ce", 0.423, e=5.1)
    entraxe = 0.192 if pont else 0.210
    for u in (-entraxe, 0.0, entraxe):
        percer(u, rect(0.144, 0.219, 0.0275, 6))
        cadre(
            "Lunette · transverse" if pont else "Lunette · emboutie",
            point(u, 0),
            [
                (0.144, 0.219, 0.0275, 0.003),
                (0.144, 0.219, 0.0275, 0),
                (0.147, 0.222, 0.029, 0),
                (0.147, 0.222, 0.029, -0.0004),
                (0.145, 0.220, 0.028, -0.0007),
                (0.136, 0.211, 0.0235, -0.0001),
                (0.134, 0.209, 0.0225, 0.0014),
                (0.141, 0.216, 0.026, 0.0014),
                (0.141, 0.216, 0.026, 0.003),
            ],
            p["alu"],
            rot,
            chant=0.0,
            nb=6,
        )
        ovale(
            "Diffuseur · transverse" if pont else "Diffuseur opalin",
            point(u, 0, z + 0.0044),
            (0.141, 0.216, 0.006),
            opale,
            0.026,
            0.0009,
            angle=angle,
            nb=6,
        )
    t = 0.422 * sens
    percer(t, [(0.025 * cos(i * pi / 10), 0.025 * sin(i * pi / 10)) for i in range(20)])
    bague = tour(
        "Témoin · collerette",
        point(t, 0),
        [
            (0.025, 0.003),
            (0.025, 0),
            (0.027, 0),
            (0.026, -0.0007),
            (0.024, -0.0007),
            (0.023, 0.0004),
            (0.023, 0.001),
            (0.0245, 0.001),
            (0.0245, 0.003),
        ],
        p["dore"],
        20,
        True,
    )
    bague.rotation_euler.z = angle
    halo = mat("Voyant · ambré", "ffaa32", 0.33, 0.0, e=8.35)
    cyl("Témoin · globe", point(t, 0, z + 0.004), 0.0245, 0.006, halo, rot=rot, chant=0.0007, n=20)
    if not pont:
        # L’aérateur à fentes et le petit pavé côté office sont différents
        # sur le cliché. La fonction du second reste incertaine.
        a = -0.531 if sens > 0 else 0.464
        cote = 0.126 if sens > 0 else 0.114
        percer(a, rect(cote, cote, 0.008, 4))
        ovale("Ouïes · fond", point(a, 0, z + 0.018), (cote, cote, 0.004), p["fente"], 0.008, 0.0, nb=4)
        jonction(
            "Ouïes · chant",
            point(a, 0, z + 0.001),
            (cote, cote, 0.004),
            0.008,
            0.004,
            p["chant"],
            r=0.0007,
            nb=4,
        )
        if sens > 0:
            for k in range(-4, 5):
                bloc(
                    "Ouïes · lamelle",
                    point(a, k * 0.013, z + 0.006),
                    (cote, 0.005, 0.006),
                    p["alu"],
                    0.001,
                    seg=2,
                )
        else:
            pave = mat("Pavé · gris perle", "979790", 0.42, 0.108, 359)
            ovale(
                "Pavé carré · office",
                point(a, 0, z + 0.006),
                (cote, cote, 0.006),
                pave,
                0.008,
                0.0009,
                nb=4,
            )
    _caisson("Pont au droit du comptoir" if pont else "Profil brun", contour, trous, brun, z)
    for k in (-1, 1):
        a = k * 0.483 + 0.064 if pont else k * 0.475 - 0.057
        b = 0.157 if pont else 0.170 * sens
        cyl("Vis · tête fraisée", point(a, b, z - 0.0015), 0.0097, 0.003, p["poli"], chant=0.0012, n=16)
        bloc(
            "Vis · empreinte",
            point(a, b, z - 0.00309),
            (0.009, 0.0014, 0.00018),
            p["fente"],
            rot=(0, 0, angle + k * 0.4),
        )
    source = lum(
        "Éclairage du retour" if pont else "Éclairage de salle",
        point(0, 0, z - 0.003),
        point(0, 0, 0.45),
        (2 * entraxe + 0.128, 0.205),
        2.75,
        "fff4e2",
        ext=0.78,
    )
    if source:
        source.rotation_euler.z = angle


def _soufflage(p):
    """Trente travées de six fentes au-dessus du linéaire de service."""
    s = mat("Persienne · champagne mat", "bfaf95", 0.402, 0.327, -135)
    fond = mat("Persienne · intérieur", "493428", 0.61, 0.12)
    # Départ contre le jonc en inox de la joue de l’office.
    debut, fin = 0.944, 6.8965
    x = (debut + fin) / 2
    long = fin - debut
    montant = 0.0085
    pas = (long - montant) / 30
    x0 = debut + montant / 2
    bloc("Air pulsé · retombée basse", (x, 1.12425, 1.9195), (long, 0.2305, 0.033), p["blanc"], 0.001)
    bloc("Air pulsé · fond", (x, 1.053, 1.987), (long, 0.014, 0.102), fond)
    bloc("Air pulsé · lèvre supérieure", (x, 1.12425, 2.0415), (long, 0.2305, 0.007), s, 0.001)
    for k in range(6):
        u = x0 + (k + 0.5) * 5 * pas
        for i in range(1, 6):
            bloc(
                "Air pulsé · persienne",
                (u, 1.031, 1.936 + 0.017 * i),
                (5 * pas, 0.030, 0.0078),
                s,
                0.0018,
                rot=(0.14, 0, 0),
                seg=2,
            )
    for k in range(31):
        epaisseur = 0.036 if k in (0, 30) else 0.006
        bloc(
            "Air pulsé · entretoise",
            (x0 + k * pas, 1.010 + epaisseur / 2, 1.987),
            (montant, epaisseur, 0.102),
            s,
            0.001,
            seg=2,
        )


def _rive():
    """Trame longitudinale de la bande qui longe les hublots."""
    rive = mat("Pavillon · rive striée", "eee9d9", 0.48, 0.12, -417)
    if ambiance() != "rendu" or rive.get("stries"):
        return rive
    rive["stries"] = True
    arbre = rive.node_tree
    bs = arbre.nodes.get("Principled BSDF")

    def noeud(type_, x, y):
        n = arbre.nodes.new(type_)
        n.location = (x, y)
        return n

    relier = arbre.links.new
    pos = noeud("ShaderNodeNewGeometry", -1370, 960)
    axe = noeud("ShaderNodeSeparateXYZ", -1120, 950)
    relier(pos.outputs["Position"], axe.inputs[0])
    plissage = noeud("ShaderNodeMath", -870, 950)
    plissage.operation = "MULTIPLY"
    plissage.inputs[1].default_value = 2 * pi / 0.0071
    relier(axe.outputs["Y"], plissage.inputs[0])
    onde = noeud("ShaderNodeMath", -620, 950)
    onde.operation = "SINE"
    relier(plissage.outputs[0], onde.inputs[0])
    teinte = noeud("ShaderNodeValToRGB", -282, 1170)
    for i, t in enumerate((0.885, 1.0)):
        teinte.color_ramp.elements[i].color = (*[c * t for c in rive.diffuse_color[:3]], 1)
    relier(onde.outputs[0], teinte.inputs[0])
    relier(teinte.outputs["Color"], bs.inputs["Base Color"])
    relief = noeud("ShaderNodeBump", -290, 780)
    relief.inputs["Distance"].default_value = 0.000126
    relief.inputs["Strength"].default_value = 0.52
    relier(onde.outputs[0], relief.inputs["Height"])
    relier(relief.outputs["Normal"], bs.inputs["Normal"])
    return rive


def pavillon(p):
    """Le pont suit la diagonale du retour. Les deux rampes s’arrêtent à son départ."""
    lin = mat("Pavillon · toile crème", "f8f6e8", 0.51, 0.0, 304, diffus=0.277)
    brun = mat("Plafonnier · chocolat", "623a29", 0.46, 0.034, -130, vernis=0.115)
    with rayon("Grilles et rampes trios"):
        z = _SOUS_FACE

        def profil(nom, debut, fin, oppose, h, k, matiere):
            bande = plaque(
                nom,
                [(_rive_inclinee(h), h), (oppose, h), (oppose, k), (_rive_inclinee(k), k)],
                debut,
                fin,
                matiere,
            )
            bande.rotation_euler = (pi / 2, 0, pi / 2)

        profil("Pavillon · support", 0.9345, 6.8965, 1.2395, z + _EPAISSEUR_PANNEAU, 2.1625, lin)

        def morceau(nom, poly):
            plaque(nom, poly, z, z + _EPAISSEUR_PANNEAU, lin, 0.0007, seg=2)

        def section(nom, a, b, u, v):
            morceau(nom, [(a, u), (b, u), (b, v), (a, v)])

        bornes = (0.9355, 2.119, 3.537, 4.955)
        for a, b in zip(bornes, bornes[1:]):
            section("Pavillon · panneau central", a, b - 0.0015, -0.155, 0.539)
            for y, sens in ((-0.350, 1), (0.734, -1)):
                contour = [(a, y - 0.194), (b - 0.0015, y - 0.194), (b - 0.0015, y + 0.194), (a, y + 0.194)]
                _rampe(p, contour, (b - 0.581, y, 0), z, brun, sens=sens)
        # Sur la photo de 1981 le retour remonte en diagonale puis
        # redevient parallèle aux baies. La coupe d’onglet partage l’angle.
        depart, nez = bornes[-1], 5.058
        pente = 0.94
        angle = atan2(1, pente)
        largeur = (nez - depart + pente * 0.388) * sin(angle)
        y = 0.091
        x = nez + pente * (y + 0.544) - largeur / (2 * sin(angle))
        haut = 0.686
        bas = haut - largeur
        u = nez + pente * (bas + 0.544)
        v = depart + pente * (haut + 0.156)
        pont = [(depart, -0.544), (nez, -0.544), (u, bas), (v, haut), (depart, -0.156)]
        _rampe(p, pont, (x, y, angle), z, brun, pont=True)
        plaque(
            "Pont · prolongement",
            [(u + 0.002, bas), (6.895, bas), (6.895, haut), (v + 0.002, haut)],
            z,
            z + _EPAISSEUR_PANNEAU,
            brun,
            0.0007,
        )
        morceau(
            "Pavillon · côté salle",
            [(nez + 0.0015, -0.544), (6.895, -0.544), (6.895, bas - 0.001), (u + 0.00056, bas - 0.001)],
        )
        morceau(
            "Pavillon · côté office",
            [
                (4.958, -0.150),
                (v - 0.00056, haut + 0.001),
                (6.895, haut + 0.001),
                (6.895, 0.928),
                (4.958, 0.928),
            ],
        )
        bloc(
            "Raccord · panneau de l’office",
            (4.95575, 0.388, z + 0.00045),
            (0.0045, 1.08, 0.0025),
            p["chant"],
            0.0005,
        )
        rive = _rive()
        for a, b in zip(bornes, bornes[1:] + (6.8965,)):
            profil("Pavillon · au-dessus du couloir", a, b - 0.0015, -0.545, z, z + _EPAISSEUR_PANNEAU, rive)
            section("Pavillon · rive de l’office", a, b - 0.0015, 0.929, 1.2395)
        for deb, fin, droite, gauche in (
            (0.9235, 0.9345, -0.4865, 0.4605),
            (6.8965, 6.9075, -0.5045, 0.4425),
        ):
            profil("Raccord · baie d’extrémité", deb, fin, droite, z, 2.14, lin)
            bloc(
                "Raccord · cloison d’extrémité",
                ((deb + fin) * 0.5, (gauche + 1.2395) * 0.5, (z + 2.14) * 0.5),
                (fin - deb, 1.2395 - gauche, 2.14 - z),
                lin,
            )
        _soufflage(p)
        # Composante de ciel réfléchie par le sol et les talus, sous la ligne
        # d’horizon. Chaque rebond entre par le clair de sa propre baie.
        for x in _CENTRES_BAIES:
            lum(
                "Jour réfléchi · baie",
                (x, -1.31, 1.526),
                (x - 0.228, 0.02, 2.223),
                (0.532, 0.222),
                1.54,
                "eff3d8",
                ext=0.59,
            )


def raccord_doux(depart, arrivee, angle, a, n, retrait):
    """Monter la courbure progressivement sur les deux transitions du retour.

    On intègre la tangente par pas de longueur égale. La normalisation par la
    corde conserve les deux points d'accostage, même en changeant le pas.
    """
    f = 0.2

    def direction(t):
        if t < f:
            rotation = t * t / (2 * f)
        elif t > 1 - f:
            rotation = 1 - f - (1 - t) ** 2 / (2 * f)
        else:
            rotation = t - f / 2
        return angle + a * rotation / (1 - f)

    pas = [direction((j + 0.5) / n) for j in range(n)]
    x, y = depart
    longueur = hypot(arrivee[0] - x, arrivee[1] - y) / sum(cos(t - angle - a / 2) for t in pas)
    for j in range(n + 1):
        t = direction(j / n)
        yield (x - retrait * sin(t), y + retrait * cos(t))
        if j < n:
            x += longueur * cos(pas[j])
            y += longueur * sin(pas[j])


def coudes(retrait):
    """Les six raccords suivent des lignes parallèles à travers tous les profils.

    Chaque sommet désigne l'intersection théorique des droites. Le profil de
    chaque chant se décale suivant la normale, et non le long des axes du wagon.
    Le raccord concave s'élargit quand le contour rentre vers le cœur du meuble.
    """
    t = [(1.862, -0.125), (5.158, -0.125), (5.565, 0.836), (5.18, 0.836), (4.92, 0.278), (1.862, 0.278)]

    def sens(a, b):
        x, y = b[0] - a[0], b[1] - a[1]
        norme = hypot(x, y)
        return x / norme, y / norme

    arcs = []
    for i, (r, n) in enumerate(((0.073, 8), (0.704, 84), (0.073, 12), (0.074, 8), (0.119, 10), (0.086, 9))):
        x, y = t[i]
        u, v = sens(t[i - 1], t[i])
        w, s = sens(t[i], t[(i + 1) % len(t)])
        a = atan2(u * s - v * w, u * w + v * s)
        signe = 1 if a > 0 else -1
        d = r * abs(tan(a / 2))
        if i == 1:
            arcs.append(
                list(raccord_doux((x - d * u, y - d * v), (x + d * w, y + d * s), atan2(v, u), a, n, retrait))
            )
            continue
        cx, cy = x - d * u - signe * r * v, y - d * v + signe * r * u
        debut = atan2(-signe * u, signe * v)
        rayon = r - signe * retrait
        assert rayon > 0
        arcs.append(
            [(cx + rayon * cos(debut + a * j / n), cy + rayon * sin(debut + a * j / n)) for j in range(n + 1)]
        )
    return arcs


def contour(retrait):
    return [point for arc in coudes(retrait) for point in arc]


def panneaux(retrait):
    """Éléments cintrés et plats du soubassement, avec une interruption réelle aux joints."""
    a, b, c, d, e, f = coudes(retrait)

    def milieu(u, v, t):
        return (u[0] * (1 - t) + v[0] * t, u[1] * (1 - t) + v[1] * t)

    yield f + a
    for j in range(5):
        yield [milieu(a[-1], b[0], k / 5) for k in (j, j + 1)]
    pas = (len(b) - 1) // 3
    for j in range(3):
        yield b[pas * j : pas * (j + 1) + 1]
    m = milieu(b[-1], c[0], 0.53)
    yield [b[-1], m]
    yield [m] + c + d
    yield [d[-1]] + e + [f[0]]


def nez_du_bar(p, bois, strat, beige, velours):
    plaque("Plinthe en retrait", contour(0.062), 0, 0.087, p["noir"], 0.005)
    plaque("Socle de protection", contour(0.031), 0.087, 0.107, bois, 0.004)
    plaque("Fût du comptoir", contour(0.044), 0.107, 0.878, velours, 0.004)

    def joint(a, b):
        part = 0.0014 / hypot(b[0] - a[0], b[1] - a[1])
        return (a[0] + part * (b[0] - a[0]), a[1] + part * (b[1] - a[1]))

    for face, dos in zip(panneaux(0.026), panneaux(0.0446)):
        for morceau in (face, dos):
            morceau[0] = joint(morceau[0], morceau[1])
            morceau[-1] = joint(morceau[-1], morceau[-2])
        plaque("Panneau · grain de skaï", face + dos[::-1], 0.107, 0.878, beige, 0.005, 4)
    plaque("Bandeau · acajou", contour(0.016), 0.878, 0.951, bois, 0.009, 5)
    plaque("Bandeau · orange", contour(0.011), 0.951, 1.139, strat, 0.009, 5)
    # La génératrice bombée garde un diamètre de 45 mm d'une extrémité à l'autre.
    profil = []
    for k in range(21):
        a = pi * (k / 20 - 0.5)
        profil.append([(x, y, 1.044 + 0.0225 * sin(a)) for x, y in contour(0.0115 - 0.0225 * cos(a))])
    ruban("Jonc inox · demi-rond continu", profil, p["poli"], boucle=True)
    plaque("Plateau · inox à chant arrondi", contour(0.003), 1.139, 1.177, p["poli"], 0.008, 6)


def meubles_hauts(p):
    """Placards fermés et niche du lecteur, façade légèrement satinée."""
    ivoire = mat("Office · laque ivoire", "e4e3cd", 0.129, 0.102, -560, vernis=0.56, diffus=0.023)
    acier = mat("Office · satiné fin", "c0c6c1", 0.245, 0.773, -340)
    gris = mat("Office · glacier", "e8f1ff", 0.33, 0.054, -164)
    for j in range(4):
        x = 1.654 + j * 0.618
        bloc("Rangement suspendu", (x, 1.084, 1.616), (0.616, 0.302, 0.574), p["blanc"], 0.004)
        bloc("Façade haute", (x, 0.916, 1.616), (0.612, 0.042, 0.545), ivoire, 0.0075)
        bloc("Joint d’ombre", (x, 0.917, 1.894), (0.616, 0.035, 0.01), p["fente"], 0.001)
        bloc("Profil en U", (x, 0.904, 1.346), (0.611, 0.063, 0.021), p["poli"], 0.002)
        bloc("Prise de placard", (x + 0.277, 0.891, 1.613), (0.014, 0.014, 0.491), p["alu"], 0.003)
        for z in (1.383, 1.855):
            cyl("Prise · bouton", (x + 0.276, 0.883, z), 0.0045, 0.004, p["poli"], (pi / 2, 0, 0), n=10)
        bloc("Garniture en tête", (x, 0.900, 1.875), (0.605, 0.018, 0.019), acier, 0.002)
    # Panneau clair au-dessus de l’étuve, encadré par deux petites joues.
    bloc("Office · fond", (4.064, 1.201, 1.599), (0.483, 0.057, 0.607), gris, 0.004)
    bloc("Office · retour mat", (3.912, 1.049, 1.441), (0.21, 0.247, 0.25), acier, 0.007)
    bloc("Office · habillage", (3.912, 0.921, 1.441), (0.185, 0.031, 0.236), ivoire, 0.004)
    cyl("Office · verrou", (3.954, 0.902, 1.342), 0.015, 0.009, p["noir"], (pi / 2, 0, 0))
    cyl("Office · bouton", (3.954, 0.895, 1.342), 0.009, 0.008, p["poli"], (pi / 2, 0, 0))
    bloc("Office · linteau", (4.084, 1.07, 1.886), (0.542, 0.33, 0.032), acier, 0.005)
    bloc("Office · réglette", (4.095, 1.026, 1.863), (0.412, 0.038, 0.015), p["froid"], 0.004)
    lum(
        "Office · éclairage",
        (4.092, 1.026, 1.849),
        (4.213, 1.205, 1.561),
        (0.40, 0.044),
        1.85,
        "dceaff",
        0.86,
    )

    # Le chant externe du présentoir rejoint le pan incliné de la paroi.
    def joue(x, largeur, nom):
        profil = [
            (0.902, 0.9635),
            (0.902, 1.901),
            (0.972, 1.901),
            (1.21, 1.759),
            (1.237, 1.759),
            (1.237, 0.9635),
        ]
        o = plaque(nom, profil, x, x + largeur, ivoire, 0.0038)
        o.rotation_euler = (pi / 2, 0, pi / 2)

    joue(4.305, 0.047, "Joue · côté étuve")
    joue(5.4765, 0.031, "Joue · présentoir")
    bloc("Fronton · support", (4.914, 1.0505, 1.808), (1.122, 0.269, 0.165), p["blanc"], 0.006)
    bloc("Fronton · façade", (4.914, 0.914, 1.804), (1.117, 0.03, 0.184), ivoire, 0.003)
    for bord in (4.355, 5.473):
        bloc("Fronton · chant d’inox", (bord, 0.898, 1.805), (0.004, 0.006, 0.180), acier, 0.001)
    bloc(
        "Tube sous le fronton",
        (4.904, 1.084, 1.699),
        (1.071, 0.061, 0.021),
        mat("Tube · blanc industrie", "edffd2", 0.33, e=3.72),
        0.003,
    )


def comptoir(p):
    bois = mat("Guichet · acajou", "613221", 0.263, 0.08, 232, vernis=0.4)
    strat = mat("Guichet · corail", "f96210", 0.212, 0.063, -179, vernis=0.41)
    beige = mat("Soubassement · sable", "b09068", 0.484, 0.041, 223, diffus=0.599)
    velours = mat("Cache · cannelle", "795241", 0.466, 0, 213)
    with rayon("Office · café et presse"):
        bloc("Meuble bas", (3.517, 1.076, 0.4465), (4.36, 0.334, 0.893), bois, 0.008)
        for j in range(7):
            x = 1.654 + j * 0.618
            bloc("Portillon bas", (x, 0.895, 0.487), (0.608, 0.035, 0.775), bois, 0.011)
            bloc("Tiroir · prise", (x, 0.864, 0.796), (0.491, 0.032, 0.029), p["alu"], 0.004)
        meubles_hauts(p)
        lum(
            "Jour transversal",
            (1.107, 0.653, 1.795),
            (2.054, 0.887, 1.754),
            (0.089, 0.078),
            0.36,
            "fff9f0",
            0.64,
        )
        bloc("Plan de service", (3.538, 1.0605, 0.928), (4.382, 0.363, 0.071), p["chant"], 0.012)
        bloc("Retour de protection", (3.410, 1.218, 1.1035), (4.11, 0.032, 0.28), bois, 0.009)
        bloc("Vitrine · retour", (5.929, 1.211, 1.386), (0.843, 0.052, 0.742), p["blanc"], 0.014)
        ovale(
            "Retour · porte",
            (5.992, 1.173, 1.446),
            (0.526, 0.412, 0.033),
            p["noir"],
            0.035,
            0.004,
            rot=(pi / 2, 0, 0),
        )
        ovale(
            "Retour · rebord",
            (5.992, 1.154, 1.435),
            (0.498, 0.344, 0.008),
            p["sable"],
            0.024,
            0.003,
            rot=(pi / 2, 0, 0),
        )
        lum(
            "Réflecteur du kiosque",
            (4.933, 0.948, 1.671),
            (4.735, 1.109, 1.105),
            (0.742, 0.089),
            2.43,
            "c9ff80",
        )
        from presse import presse

        presse(4.902, 1.061, 0.9635)
        chauffe(3.801, 1.029, 0.9635)
        tasses(3.361, 1.074, 0.9635)
        pliages(2.079, 1.112, 0.9635, 0.064)
        produits(1.574, 0.977, 0.9635, 4)
        ovale(
            "Bac de service · bord embouti",
            (4.193, 1.036, 0.9705),
            (0.196, 0.232, 0.014),
            p["poli"],
            0.031,
            0.003,
        )
        ovale(
            "Bac de service · couvercle",
            (4.193, 1.036, 0.9805),
            (0.179, 0.213, 0.006),
            p["blanc"],
            0.021,
            0.002,
        )
        bloc("Bac de service · prise", (4.193, 1.036, 0.9905), (0.056, 0.022, 0.014), p["poli"], 0.003)
        bloc("Habillage du plan de travail", (3.628, 1.216, 1.285), (1.115, 0.029, 0.083), strat, 0.002)
        for j in range(8):
            bloc(
                "Façade · réglette",
                (4.9, 0.901 + 0.033 * j, 1.683),
                (1.061, 0.014, 0.006),
                p["chant"],
                0.002,
            )
        for x in (4.509, 5.302):
            bloc("Rail du présentoir", (x, 1.182, 1.33575), (0.015, 0.022, 0.7445), p["alu"], 0.002)
        bloc("Tablette · presse", (4.891, 0.946, 0.985), (0.79, 0.014, 0.043), p["chant"], 0.002)
    with rayon("Guichet · nez orange et retour"):
        nez_du_bar(p, bois, strat, beige, velours)


def voiture():
    p = communs()
    circulation(p)
    pavillon(p)
    comptoir(p)
    with rayon("Service sur le comptoir"):
        lum(
            "Lumière renvoyée par la caisse",
            (6.729, -0.256, 1.962),
            (4.026, 0.251, 0.973),
            (1.08, 0.424),
            3.7,
            "fff3dd",
        )
        from boissons import bouteille
        from collation import collation

        rendu = ambiance() == "rendu"
        collation(5.172, 0.388, 1.177, rendu=rendu)
        bouteille(5.27, 0.63, 1.177, angle=0.894, rendu=rendu)
        gobelet(5.325, 0.749, 1.177, True)
        for x, t in (
            (2.76, "limonade"),
            (2.869, "vin"),
            (2.954, "vin"),
            (3.071, "source"),
            (3.158, "source"),
        ):
            bouteille(x, 1.014, 0.9635, t, angle=0.214 * x, rendu=rendu)
