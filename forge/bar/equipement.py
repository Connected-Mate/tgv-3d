"""Portes techniques et embrasures des deux générations de voitures-bars."""

from math import pi

from atelier import bloc, cadre, communs, jonction, lum, mat, ovale, tige


def baie(x, y, z, largeur, hauteur, vitrage, lit, rayon=0.089, prise=0.0):
    """La première section habille la paroi. La suivante rejoint le dormant extérieur."""
    p = communs()
    w, h = vitrage
    s = 1 if y > 0 else -1
    assert min(largeur - w, hauteur - h) > 0.022, (largeur, hauteur, w, h)
    tr = (-s * pi / 2, 0, 0)
    # Repère du profil, X longitudinal, Y vertical inversé côté positif, Z vers l'extérieur.
    r = min(rayon, h / 2 - 0.022)
    cadre(
        "Coque moulée · embrasure",
        (x, y, z),
        [
            (largeur, hauteur, 0.004, 0.03),
            (largeur, hauteur, 0.004, 0.002),
            (w + 0.069, h + 0.069, r + 0.033, 0.002),
            (w + 0.032, h + 0.032, r + 0.016, 0.008),
            (w + 0.016, h + 0.016, r + 0.008, 0.018),
            (w, h, r, 0.050),
            (w + 0.017, h + 0.017, r + 0.008, 0.097),
            (w + 0.072, h + 0.072, r + 0.034, 0.11),
            (largeur - 0.021, hauteur - 0.012, 0.004, 0.105),
        ],
        lit,
        tr,
        chant=0.0007,
    )
    jonction(
        "Enjoliveur · baie",
        (x, y + s * 0.067, z),
        (w + 0.014, h + 0.014, 0.013),
        r + 0.007,
        0.0065,
        p["alu"],
        tr,
        r=0.001,
    )
    cadre(
        "Joint EPDM",
        (x, y + s * 0.004, z),
        [
            (w + 0.032, h + 0.032, r + 0.016, 0.062),
            (w + 0.002, h + 0.002, r + 0.001, 0.065),
            (w - 0.016, h - 0.016, r - 0.008, 0.073),
            (w - 0.022, h - 0.022, r - 0.011, 0.085),
            (w - 0.014, h - 0.014, r - 0.007, 0.089),
            (w + 0.035, h + 0.035, r + 0.017, 0.104),
        ],
        p["noir"],
        tr,
        chant=0.0005,
    )
    ovale("Baie · vitrage", (x, y + s * 0.103, z), (w + 0.001, h + 0.001, 0.004), p["verre"], r, 0.0, rot=tr)
    if prise:
        lum(
            "Éclairement de la baie",
            (x, y + s * 0.027, z),
            (x, y - s * 0.86, z - 0.11),
            (w * 0.92, h * 0.91),
            prise,
            "ecf4ff",
            0.85,
        )


def grille(nom, x, y, z, longueur, hauteur, n=7):
    p = communs()
    bloc(nom + " · fond", (x, y, z), (longueur, 0.018, hauteur), p["fente"], 0.001)
    s = -1 if y > 0 else 1
    for i in range(n + 1):
        bloc(
            nom + " · persienne",
            (x, y + s * 0.017, z + hauteur * (i / n - 0.5)),
            (longueur, 0.025, 0.009),
            p["chant"],
            0.0015,
            rot=(-s * 0.15, 0, 0),
            seg=2,
        )
    for dx in [-0.5, 0, 0.5]:
        bloc(
            nom + " · entretoise",
            (x + dx * longueur, y + s * 0.024, z),
            (0.009, 0.013, hauteur + 0.009),
            p["sable"],
            0.001,
            seg=2,
        )


def _salon(pos, p, tr, long):
    """Les deux premières rangées de la R4 mixte, vues par leur dossier."""
    marine = mat("Seconde · marine", "293950", 0.786, 0.0, 585, diffus=0.19)
    ardoise = mat("Seconde · ardoise", "536e87", 0.786, 0.0, 585, diffus=0.19)
    clair = p["blanc"]
    # Le dossier est incliné, la tablette repliée suit la pente de la coque.
    pente = (pi / 2 + 0.145, 0.0, tr[2])

    def siege(d, u, drap, baie):
        bloc("Seconde · piètement", pos(-d - 0.218, u, 0.202), (0.328, 0.295, 0.407), p["noir"])
        ovale("Seconde · assise", pos(-d - 0.202, u, 0.454), (0.441, 0.406, 0.095), drap, 0.036, 0.0, nb=3)
        ovale(
            "Seconde · coque",
            pos(-d + 0.061, u, 0.761),
            (0.400, 0.724, 0.045),
            clair,
            0.064,
            0.0,
            nb=3,
            rot=pente,
        )
        ovale(
            "Seconde · dossier",
            pos(-d + 0.006, u, 0.793),
            (0.412, 0.737, 0.084),
            drap,
            0.067,
            0.0,
            nb=3,
            rot=pente,
        )
        ovale(
            "Seconde · appui-tête",
            pos(-d + 0.055, u, 1.095),
            (0.38, 0.174, 0.129),
            drap,
            0.077,
            0.0,
            nb=4,
            rot=pente,
        )
        ovale(
            "Seconde · tablette",
            pos(-d + 0.103, u, 0.836),
            (0.333, 0.296, 0.024),
            p["sable"],
            0.022,
            0.0,
            nb=3,
            rot=pente,
        )
        bloc(
            "Seconde · loquet",
            pos(-d + 0.132, u, 0.982),
            (0.014, 0.062, 0.032),
            p["alu"],
            rot=(0, 0.145, 0),
        )
        for ecart in (-0.234, 0.234) if baie else (-0.234,):
            y = u + ecart * (1 if u > 0 else -1)
            bloc("Seconde · support", pos(-d - 0.124, y, 0.476), (0.197, 0.038, 0.183), clair)
            bloc("Seconde · accoudoir", pos(-d - 0.184, y, 0.572), (0.41, 0.042, 0.032), clair)
            ovale(
                "Seconde · manchette",
                pos(-d - 0.185, y, 0.595),
                (0.403, 0.048, 0.025),
                drap,
                0.018,
                0.0,
                nb=2,
            )

    # Origine du salon sur la cloison à 6,947 m. Le dossier est à 7,542 m
    # puis le pas est de 850 mm. Le premier siège gauche côté allée est absent.
    for i, d in enumerate((0.595, 1.445)):
        for k in (-1, 1):
            drap = ardoise if k == 2 * i - 1 else marine
            siege(d, 0.978 * k, drap, True)
            if i or k > 0:
                siege(d, 0.51 * k, drap, False)
            bloc("Salon · porte-bagages", pos(-d, 0.956 * k, 1.75), (0.85, 0.598, 0.049), clair, 0.007, seg=2)
            bloc("Salon · liseuse", pos(-d - 0.166, 1.148 * k, 1.714), (0.183, 0.082, 0.026), p["lumiere"])
    # Fond du décor à l'arrière des deux rangs. Les parois sont fermées même de biais.
    bloc("Salon · fond", pos(-long, 0, 1.01), (0.038, 2.60, 2.035), p["gris"])
    ovale(
        "Salon · fond teinté",
        pos(-long + 0.024, 0, 1.092),
        (0.761, 1.574, 0.018),
        mat("Salon · fond fumé", "39403d", 0.29, 0.34),
        0.065,
        0.0,
        rot=tr,
    )
    for k in (-1, 1):
        bloc("Salon · feuillure", pos(-long + 0.031, 0.392 * k, 1.026), (0.029, 0.032, 1.987), p["alu"])


def _palier(pos, tr, p, sud_est, s):
    """Prolongement visible à travers la glace. Profondeur estimée, décor limité à R4."""
    salon = sud_est and s < 0
    long = 2.024 if salon else (0.834 if sud_est else 1.413)
    largeur = 2.606 if salon else 1.088
    bord = largeur / 2
    mur = p["gris"] if sud_est else p["sable"]
    bois = mat("Sas · stratifié acajou", "683524", 0.254, 0.13, -166, vernis=0.28)
    lin = p["blanc"] if salon else p["sable"]
    bloc("Palier · plancher", pos(-long / 2, 0, -0.013), (long, largeur + 0.047, 0.024), p["noir"])
    bloc("Palier · voûte", pos(-long / 2, 0, 2.039), (long, largeur + 0.047, 0.076), lin)
    for k in (-1, 1):
        bloc("Palier · retour", pos(-long / 2, bord * k, 1.016), (long, 0.051, 2.094), mur)
        bloc("Palier · plinthe", pos(-long / 2, (bord - 0.034) * k, 0.074), (long, 0.018, 0.148), p["alu"])
        if not salon:
            bloc(
                "Palier · appui",
                pos(-long / 2, (bord - 0.041) * k, 0.964),
                (long, 0.032, 0.054),
                bois if sud_est else p["chant"],
                0.006,
                seg=2,
            )
        bloc(
            "Palier · chanfrein",
            pos(-long / 2, (bord - 0.074) * k, 1.958),
            (long, 0.158, 0.036),
            lin,
            rot=(s * k * 0.698, 0, 0),
        )
        for t in (0.26, 0.77):
            bloc(
                "Palier · joint vertical",
                pos(-long * t, (bord - 0.024) * k, 1.026),
                (0.018, 0.014, 1.959),
                p["chant"],
            )
    if salon:
        _salon(pos, p, tr, long)
    else:
        # Deux retours successifs et un fond fermé, y compris à incidence rasante.
        bloc("Palier · cloison du fond", pos(-long, 0, 1.021), (0.038, largeur, 2.054), mur)
        bloc(
            "Palier · seconde porte",
            pos(-long + 0.035, 0, 0.976),
            (0.029, 0.819, 1.948),
            bois if sud_est else p["alu"],
        )
        ovale(
            "Palier · vitrage teinté du fond",
            pos(-long + 0.051, 0, 1.064),
            (0.607, 1.525, 0.009),
            mat("Palier · fond fumé", "36413e", 0.205, 0.34),
            0.066,
            0.0,
            rot=tr,
        )
        jonction(
            "Palier · joint de fond",
            pos(-long + 0.056, 0, 1.064),
            (0.64, 1.557, 0.022),
            0.081,
            0.018,
            p["noir"],
            tr,
            r=0.0,
            nb=5,
        )
        for k in (-1, 1):
            bloc("Palier · profil", pos(-long + 0.049, k * 0.409, 0.978), (0.064, 0.025, 1.956), p["chant"])
            bloc(
                "Palier · traverse haute",
                pos(-long + 0.062, 0, 1.678 + k * 0.014),
                (0.006, 0.602, 0.006),
                p["gris"],
            )
        tige(
            "Palier · prise",
            pos(-long + 0.093, 0.334, 0.908),
            pos(-long + 0.093, 0.334, 1.187),
            0.012,
            p["poli"],
        )
        for z in (0.908, 1.187):
            tige(
                "Palier · douille",
                pos(-long + 0.049, 0.334, z),
                pos(-long + 0.093, 0.334, z),
                0.014,
                p["alu"],
            )
    # Le plafond et les diffuseurs se reflètent dans le vantail et la tablette.
    pourtour = bois if sud_est else p["chant"]
    bloc("Palier · platine", pos(-long / 2, 0, 1.993), (0.43, 0.42, 0.019), pourtour, 0.004, seg=2)
    for k in (-1, 0, 1):
        ovale(
            "Palier · diffuseur",
            pos(-long / 2 + k * 0.113, 0, 1.979),
            (0.091, 0.326, 0.012),
            p["lumiere"],
            0.019,
            0.0,
            nb=3,
        )
    lum(
        "Éclairage du palier",
        pos(-long / 2, 0, 1.963),
        pos(-long * 0.67, 0, 0.43),
        (0.324, 0.302),
        1.2,
        "ffedc8",
    )


def _classe(pos, tr, p, sud_est, s):
    """Repères sur l'imposte. Les chiffres sont des contours, sans police externe."""
    ivoire = mat("Plaque de classe · ivoire", "e7dec6", 0.3, e=0.16)
    fond = mat("Plaque de classe · opale verte", "486856", 0.34, e=0.12)
    classe = 2 if sud_est or s < 0 else 1
    x = 0.159
    ovale("Repère · classe", pos(0.054, x, 1.986), (0.087, 0.091, 0.006), ivoire, 0.007, 0, rot=tr, nb=3)
    from atelier import plaque

    if classe == 2:
        pts = [
            (-22, 13),
            (-21, 21),
            (-16, 29),
            (-10, 32),
            (-3, 34),
            (5, 34),
            (13, 32),
            (19, 27),
            (22, 21),
            (23, 13),
            (21, 6),
            (15, 0),
            (-8, -18),
            (-11, -22),
            (23, -22),
            (23, -32),
            (-23, -32),
            (-23, -26),
            (-21, -20),
            (-16, -13),
            (8, 6),
            (12, 11),
            (12, 17),
            (10, 22),
            (5, 24),
            (-4, 24),
            (-9, 21),
            (-12, 13),
        ]
    else:
        pts = [(-18, 10), (-18, 20), (-9, 23), (-3, 28), (0, 33), (8, 33), (8, -32), (-3, -32), (-3, 15)]
    chiffre = plaque("Chiffre " + str(classe), [(u / 1000, v / 1000) for u, v in pts], 0, 0.0007, p["noir"])
    chiffre.location = pos(0.057, x, 1.986)
    chiffre.rotation_euler = tr
    # Pictogramme des toilettes, silhouettes sur fond vert à côté de la classe.
    ovale("Repère · toilettes", pos(0.054, 0.045, 1.986), (0.095, 0.091, 0.006), fond, 0.007, 0, rot=tr, nb=3)
    for j in (0, 1):
        u = 0.023 + j * 0.043
        tige("Pictogramme · tête", pos(0.056, u, 2.009), pos(0.059, u, 2.009), 0.007, ivoire)
        bloc("Pictogramme · corps", pos(0.058, u, 1.987), (0.002, 0.015, 0.025), ivoire)
        for k in (-1, 1):
            bloc("Pictogramme · jambe", pos(0.058, u + 0.005 * k, 1.965), (0.002, 0.006, 0.02), ivoire)
            tige(
                "Pictogramme · bras",
                pos(0.058, u + 0.006 * k, 1.997),
                pos(0.058, u + 0.014 * k, 1.98),
                0.003,
                ivoire,
                6,
            )
        if j:
            bloc("Pictogramme · jupe", pos(0.058, u, 1.978), (0.002, 0.024, 0.009), ivoire)


def ouvrant(x, regard, teinte, part=0.0, vitre=0.718, *, sud_est=False):
    """Porte de circulation. Les profils et le joint enserrent une vraie glace."""
    p = communs()
    s = regard
    assert s in (-1, 1)

    # Vu depuis le bar, d positif rentre dans la salle et u croît vers la droite.
    def pos(d, u, z):
        return x + s * d, part + s * u, z

    tr = (pi / 2, 0, s * pi / 2)
    sign = mat("Bord · ébène", "2d2623", 0.221, 0.31, -150, vernis=0.14)
    brique = mat("Coulisse · brique", "a94222", 0.341, 0.14, -233, vernis=0.17)

    # La salle de seconde est axée sur la caisse, le palier sur la porte.
    def repere(d, u, z):
        return pos(d, u + part, z)

    _palier(repere if sud_est and s < 0 else pos, tr, p, sud_est, s)
    for k in (-1, 1):
        t = part + k * (0.466 + (1.307 - k * part - 0.466) / 2)
        bloc("Joue de cloison", (x, t, 1.071), (0.079, 1.307 - k * part - 0.466, 2.158), teinte, 0.009)
        bloc("Montant · inox", pos(0.011, 0.463 * k, 1.01), (0.091, 0.041, 2.02), p["alu"], 0.006)
        bloc("Coulisse · jonc", pos(0.054, 0.471 * k, 0.966), (0.016, 0.017, 1.929), p["poli"], 0.005)
        bloc(
            "Coulisse · teinte",
            pos(0.054, 0.436 * k, 0.966),
            (0.012, 0.049, 1.927),
            brique if sud_est else p["gris"],
            0.003,
        )
        bloc("Feuillure", pos(0.051, 0.409 * k, 0.966), (0.011, 0.009, 1.927), p["noir"])
    if sud_est and s > 0:
        # Joue brillante et arrondie du côté du linéaire de service.
        ovale(
            "Joue de l’office · parement",
            pos(0.043, 0.809, 1.405),
            (0.55, 1.248, 0.012),
            mat("Parement · inox poli", "e3ded2", 0.177, 0.916, -188),
            0.068,
            0.0,
            rot=tr,
        )
        jonction(
            "Joue de l’office · chant",
            pos(0.048, 0.809, 1.405),
            (0.567, 1.267, 0.024),
            0.078,
            0.013,
            p["chant"],
            tr,
            r=0.002,
            nb=6,
        )
    if not sud_est and s < 0:
        # Le petit panneau encastré à droite de la porte apparaît sur la vue de 1989.
        ovale(
            "Trappe · façade",
            pos(0.045, 0.677, 1.555),
            (0.281, 0.338, 0.013),
            p["sable"],
            0.019,
            0.0,
            rot=tr,
            nb=4,
        )
        jonction(
            "Trappe · profil",
            pos(0.05, 0.677, 1.555),
            (0.299, 0.356, 0.014),
            0.028,
            0.012,
            p["alu"],
            tr,
            r=0.001,
            nb=4,
        )
    bloc("Imposte de porte", pos(0.002, 0, 2.027), (0.097, 0.947, 0.221), sign, 0.008)
    bloc("Bandeau · chant", pos(0.052, 0, 1.926), (0.013, 0.939, 0.014), p["alu"], 0.003)
    _classe(pos, tr, p, sud_est, s)
    # La hauteur du panneau de garde laisse apparaître le palier dès le seuil.
    bas = 0.23 if sud_est else 0.161
    haut = 1.851 if sud_est else 1.837
    h = haut - bas
    z = (haut + bas) / 2
    coin = 0.087 if sud_est else 0.111
    # Les chants extérieur et intérieur n'ont pas le même axe vertical. Le profil
    # fermé remplit aussi les écoinçons arrondis, sans fente vers le palier.
    from atelier import rect, ruban

    panneau = sign if sud_est else p["sable"]
    bords = []
    for d, w, b, coin_ext, centre in (
        (-0.027, 0.894, 1.911, 0.004, 0.981),
        (0.034, 0.894, 1.911, 0.004, 0.981),
        (0.039, 0.884, 1.901, 0.004, 0.981),
        (0.039, vitre + 0.035, h + 0.035, coin + 0.0175, z),
        (-0.027, vitre + 0.035, h + 0.035, coin + 0.0175, z),
    ):
        bords.append([pos(d, u, centre + v) for u, v in rect(w, b, coin_ext, 5)])
    ruban("Vantail · casquette et plinthe", bords, panneau, True)
    cadre(
        "Vantail · châssis",
        pos(0.008, 0, z),
        [
            (0.816, h + 0.127, coin + 0.03, -0.028),
            (0.816, h + 0.127, coin + 0.03, 0.033),
            (0.802, h + 0.113, coin + 0.023, 0.04),
            (vitre + 0.019, h + 0.019, coin + 0.009, 0.04),
            (vitre + 0.008, h + 0.008, coin + 0.004, 0.026),
            (vitre + 0.008, h + 0.008, coin + 0.004, -0.028),
        ],
        panneau,
        tr,
        chant=0.0,
    )
    jonction(
        "Filet de lunette",
        pos(0.049, 0, z),
        (0.803, h + 0.114, 0.007),
        coin + 0.023,
        0.006,
        p["poli"],
        tr,
        r=0.0,
    )
    cadre(
        "Lunette · joint de vitrage",
        pos(0.013, 0, z),
        [
            (vitre + 0.022, h + 0.022, coin + 0.011, -0.029),
            (vitre + 0.022, h + 0.022, coin + 0.011, 0.031),
            (vitre + 0.008, h + 0.008, coin + 0.004, 0.037),
            (vitre - 0.008, h - 0.008, coin - 0.004, 0.023),
            (vitre - 0.008, h - 0.008, coin - 0.004, -0.023),
        ],
        p["noir"],
        tr,
        chant=0.0,
    )
    ovale(
        "Lunette · verre feuilleté",
        pos(0.018, 0, z),
        (vitre + 0.003, h + 0.003, 0.007),
        p["verre"],
        coin,
        0.0,
        rot=tr,
    )
    if not sud_est:
        for i in (-1, 0, 1):
            bloc(
                "Filet de la glace",
                pos(0.022, 0, 1.036 + i * 0.023),
                (0.0007, vitre - 0.01, 0.006),
                p["sable"],
            )
    # Prise verticale en bord de glace. La paume se loge dans le profil creux.
    ovale(
        "Prise · embase",
        pos(0.045, 0.387, 0.984),
        (0.035, 0.268, 0.012),
        p["alu"],
        0.014,
        0.002,
        rot=tr,
        nb=4,
    )
    ovale(
        "Prise · évidement",
        pos(0.052, 0.387, 0.984),
        (0.019, 0.193, 0.003),
        p["noir"],
        0.009,
        0.0,
        rot=tr,
        nb=4,
    )
    for zvis in (0.872, 1.096):
        tige("Prise · vis", pos(0.05, 0.387, zvis), pos(0.055, 0.387, zvis), 0.004, p["poli"])
    garde = bas - 0.113
    bloc("Bande de propreté", pos(0.042, 0, 0.035 + garde / 2), (0.008, 0.807, garde), p["chant"], 0.003)
    bloc("Seuil", (x, part, 0.013), (0.277, 0.931, 0.025), p["alu"], 0.004)
    for j in range(5):
        bloc("Lamelle du seuil", (x + (j - 2) * 0.044, part, 0.026), (0.019, 0.902, 0.003), p["noir"])
    return x
