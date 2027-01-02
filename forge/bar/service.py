"""Petits équipements du service à bord. Volumes et détails restitués d'après les photos."""

from math import cos, pi, sin
from random import Random

from atelier import (
    ambiance,
    bloc,
    communs,
    cyl,
    mat,
    ovale,
    tige,
    tour,
)
from gouters import produits as produits


def cristal():
    a = mat("Gobelet · transparent", "eaf2f4", 0.054)
    p = a.node_tree.nodes.get("Principled BSDF")
    if ambiance() == "rendu":
        p.inputs["Transmission Weight"].default_value = 1.0
        p.inputs["IOR"].default_value = 1.469
    else:
        p.inputs["Alpha"].default_value = 0.235
        a.diffuse_color = (*a.diffuse_color[:3], 0.235)
        a.surface_render_method = "DITHERED"
    return a


def gobelet(x, y, z, plein=False):
    a = cristal()
    tour(
        "Gobelet · bord roulé",
        (x, y, z),
        [
            (0.0002, 0),
            (0.026, 0),
            (0.0267, 0.003),
            (0.031, 0.029),
            (0.034, 0.083),
            (0.0354, 0.0836),
            (0.0355, 0.0851),
            (0.0344, 0.0856),
            (0.033, 0.085),
            (0.0325, 0.081),
            (0.0298, 0.029),
            (0.0254, 0.004),
            (0.0002, 0.004),
        ],
        a,
        18,
        True,
    )
    if plein:
        boisson = mat("Boisson · rubis", "7c1923", 0.049, 0.0, vernis=0.08)
        if ambiance() == "rendu":
            liquide = boisson.node_tree.nodes.get("Principled BSDF")
            liquide.inputs["IOR"].default_value = 1.341
            liquide.inputs["Transmission Weight"].default_value = 0.86
            liquide.inputs["Base Color"].default_value = (0.442, 0.047, 0.061, 1.0)
        tour(
            "Boisson · contenu",
            (x, y, z),
            [
                (0.0001, 0.0042),
                (0.0251, 0.0042),
                (0.0294, 0.029),
                (0.03025, 0.049),
                (0.0292, 0.0482),
                (0.0001, 0.0481),
            ],
            boisson,
            24,
            True,
        )


def pailles(x, y, z):
    p = communs()
    a = mat("Pailles · papier", "eeeadd", 0.51)
    tour(
        "Récipient à pailles",
        (x, y, z),
        [
            (0.0001, 0),
            (0.035, 0),
            (0.041, 0.007),
            (0.042, 0.112),
            (0.041, 0.115),
            (0.039, 0.115),
            (0.038, 0.008),
            (0.0001, 0.008),
        ],
        p["alu"],
        20,
        True,
    )
    rnd = Random(81)
    for k in range(24):
        t = k * pi / 12
        h = rnd.uniform(0.153, 0.216)
        delta = (0.046 if k % 2 else 0.022) * rnd.uniform(0.91, 1.3)
        tige(
            "Paille",
            (x + 0.017 * cos(t), y + 0.017 * sin(t), z + 0.033),
            (x + delta * cos(t), y + delta * sin(t), z + h),
            0.0025,
            a,
            8,
        )
    for k in range(4):
        t = (k - 0.7) * pi / 5
        u = x + 0.031 * cos(t)
        v = y + 0.033 * sin(t)
        tige(
            "Paille pliée",
            (x + 0.013 * cos(t), y + 0.017 * sin(t), z + 0.033),
            (u, v, z + 0.198),
            0.0024,
            a,
            8,
        )
        tige(
            "Paille · bec",
            (u, v, z + 0.198),
            (u + 0.016 * cos(t), v + 0.017 * sin(t), z + 0.211),
            0.0024,
            a,
            8,
        )


def tasses(x, y, z, n=5):
    bol = mat("Porcelaine · blanc cassé", "e9e3da", 0.165, 0.01, vernis=0.32)
    liseret = mat("Porcelaine · bleu roi", "2e4963", 0.174, 0.047)
    for i in range(n):
        pos = (x, y, z + 0.016 * i)
        tour(
            "Tasse à café",
            pos,
            [
                (0.0002, 0),
                (0.023, 0),
                (0.024, 0.003),
                (0.029, 0.006),
                (0.031, 0.02),
                (0.036, 0.052),
                (0.035, 0.056),
                (0.031, 0.056),
                (0.029, 0.047),
                (0.026, 0.017),
                (0.021, 0.009),
                (0.0002, 0.009),
            ],
            bol,
            20,
            True,
        )
        tour("Tasse à café · liseret", pos, [(0.0355, 0.047), (0.036, 0.05)], liseret, 20)
        t = -1.98 + 0.649 * i
        pts = []
        for j in range(9):
            b = -pi / 2 + pi * j / 8
            r = 0.03 + 0.023 * cos(b)
            pts.append((x + r * cos(t), y + r * sin(t), pos[2] + 0.031 + 0.016 * sin(b)))
        for j in range(8):
            tige("Anse de tasse", pts[j], pts[j + 1], 0.0037, bol, 6)


def chauffe(x, y, z):
    """Petit appareil à étages, accessoires de cuisine observés derrière le comptoir."""
    p = communs()
    brun = mat("Tôlerie · bronze brun", "735039", 0.34, 0.514, 225)
    grille = mat("Appareil · bakélite", "332d29", 0.33, 0.031, 211)
    rouge = mat("Lampe de chauffe", "dd500c", 0.23, 0.13, e=0.67)
    bloc("Étuve · socle", (x, y, z + 0.026), (0.53, 0.288, 0.052), grille, 0.013)
    bloc("Étuve · façade", (x, y, z + 0.165), (0.566, 0.329, 0.265), brun, 0.016)
    ovale(
        "Face avant · bord",
        (x, y - 0.169, z + 0.161),
        (0.538, 0.236, 0.018),
        p["poli"],
        0.029,
        0.005,
        rot=(pi / 2, 0, 0),
    )
    ovale(
        "Face avant · fond",
        (x, y - 0.179, z + 0.161),
        (0.521, 0.221, 0.01),
        grille,
        0.022,
        0.003,
        rot=(pi / 2, 0, 0),
    )
    for j in range(2):
        u = z + 0.118 + j * 0.085
        bloc("Étuve · joint", (x - 0.048, y - 0.189, u), (0.375, 0.014, 0.078), p["alu"], 0.006)
        bloc("Étuve · ouverture", (x - 0.048, y - 0.199, u + 0.003), (0.352, 0.018, 0.052), p["noir"], 0.007)
        bloc("Étuve · lèvre", (x - 0.048, y - 0.223, u - 0.017), (0.358, 0.04, 0.007), p["poli"], 0.002)
        cyl("Molette", (x + 0.195, y - 0.202, u), 0.023, 0.043, brun, (pi / 2, 0, 0), 0.003, 16)
        bloc("Témoin · repère", (x + 0.195, y - 0.224, u + 0.013), (0.004, 0.002, 0.013), p["blanc"])
        cyl(
            "Voyant de marche",
            (x + 0.236, y - 0.188, u + 0.016),
            0.005,
            0.007,
            rouge,
            (pi / 2, 0, 0),
            0.001,
            12,
        )
    for j in range(8):
        bloc(
            "Aération",
            (x + 0.282, y + 0.047, z + 0.098 + j * 0.018),
            (0.004, 0.147, 0.009),
            grille,
            0.001,
            seg=1,
        )


def pliages(x, y, z, h=0.09):
    papier = mat("Serviettes · papier blanc", "e8e4df", 0.59, 0, 394)
    p = communs()
    ovale("Serviettes · socle", (x, y, z + 0.008), (0.174, 0.132, 0.016), p["alu"], 0.013, 0.003)
    ovale("Serviettes · pile", (x, y, z + 0.016 + h / 2), (0.155, 0.111, h), papier, 0.003, 0.001)
    for j in range(6):
        ovale(
            "Serviettes · feuille",
            (x, y, z + h + 0.017 + j * 0.0017),
            (0.156, 0.112, 0.0018),
            papier,
            0.003,
            0.0003,
            angle=0.014 * cos(j),
            nb=2,
        )


def cafetiere(x, y, z):
    p = communs()
    cadre = mat("Cafetière · hêtre foncé", "553a27", 0.262, 0.147)
    bloc("Cafetière · corps", (x, y, z + 0.22), (0.461, 0.278, 0.431), p["alu"], 0.032)
    bloc("Cafetière · dos", (x, y - 0.137, z + 0.19), (0.404, 0.024, 0.274), p["noir"], 0.013)
    ovale("Cafetière · bac", (x, y - 0.075, z + 0.052), (0.439, 0.352, 0.059), p["alu"], 0.044, 0.009)
    for j in range(13):
        bloc(
            "Cafetière · grille",
            (x - 0.181 + j * 0.03, y - 0.183, z + 0.082),
            (0.017, 0.113, 0.002),
            p["noir"],
        )
    ovale("Cafetière · frontal", (x, y - 0.041, z + 0.361), (0.461, 0.376, 0.141), p["alu"], 0.044, 0.016)
    for k in (-1, 1):
        u = x + k * 0.113
        cyl("Cafetière · groupe", (u, y - 0.174, z + 0.272), 0.051, 0.045, p["poli"])
        cyl("Cafetière · bec", (u, y - 0.174, z + 0.241), 0.012, 0.025, p["noir"])
        tige("Porte-filtre", (u, y - 0.195, z + 0.264), (u + 0.097, y - 0.307, z + 0.274), 0.013, cadre, 16)
        for j in range(3):
            bloc(
                "Sélecteur",
                (u + (j - 1) * 0.032, y - 0.231, z + 0.362),
                (0.022, 0.019, 0.042),
                p["noir"],
                0.003,
            )
    for k in range(2):
        tige(
            "Rampe",
            (x - 0.202, y + 0.082 - 0.216 * k, z + 0.492),
            (x + 0.202, y + 0.082 - 0.216 * k, z + 0.492),
            0.005,
            p["poli"],
        )
        for d in (-1, 1):
            tige(
                "Entretoise",
                (x + d * 0.202, y + 0.082 - 0.216 * k, z + 0.492),
                (x + d * 0.202, y + 0.082 - 0.216 * k, z + 0.431),
                0.005,
                p["poli"],
            )
    tasses(x - 0.058, y, z + 0.436, 3)
    tasses(x + 0.057, y - 0.05, z + 0.436, 2)
