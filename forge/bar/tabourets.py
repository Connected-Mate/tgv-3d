"""Tabourets et ventilation sous les tablettes de la voiture-bar Atlantique.

La photo de 1989 montre le tube fin, le renfort oblique et la barre d’appui
sous la chaussure. Dimensions et profil du coussin estimés d’après leur
projection. Les tabourets de la partie basse sont une extrapolation.
"""

from math import cos, pi, sin

from atelier import bloc, cadre, cyl, mat, parois, rect, ruban, structure, tige, tour


def _assise(x, y, h, perle):
    # Du passepoil inférieur au dessus légèrement creusé. La garniture
    # revient sur le plateau sans laisser de jour sous la mousse.
    profils = [
        (0.305, 0.236, 0.042, -0.069),
        (0.323, 0.252, 0.052, -0.066),
        (0.328, 0.257, 0.056, -0.0627),
        (0.329, 0.258, 0.057, -0.0614),
        (0.328, 0.257, 0.056, -0.0601),
        (0.333, 0.262, 0.055, -0.053),
        (0.336, 0.265, 0.055, -0.029),
        (0.333, 0.262, 0.057, -0.018),
        (0.323, 0.252, 0.058, -0.009),
        (0.307, 0.233, 0.063, -0.0035),
        (0.273, 0.198, 0.064, 0.001),
        (0.216, 0.144, 0.059, 0.0018),
        (0.114, 0.064, 0.029, 0.0003),
    ]
    sections = []
    for w, d, r, z in profils:
        section = []
        for u, v in rect(w, d, r, 4):
            # Un très faible creux marque le milieu de l’assise.
            section.append((u, v, z + 0.0021 * (v / 0.133) ** 2))
        sections.append(section)

    n = len(sections[0])
    faces = [tuple(reversed(range(n)))]
    for i in range(len(profils) - 1):
        faces.extend(parois(n, i * n, (i + 1) * n))
    faces.append(tuple(range((len(profils) - 1) * n, len(profils) * n)))
    ob = structure("Assise · garniture", [p for sec in sections for p in sec], faces, perle, lisse=True)
    ob.location = (x, y, h)
    surpiqure = mat("Assise · passepoil", "534f4a", 0.52, 0.035)
    for s in (-1, 1):
        # Couture en petit arc sur l’about de la selle.
        points = []
        for i in range(13):
            a = pi * i / 12
            v = 0.038 * cos(a)
            z = -0.059 + 0.046 * sin(a)
            for p, q in zip(profils, profils[1:]):
                if p[-1] <= z <= q[-1]:
                    u = 0.5 * (p[0] + (q[0] - p[0]) * (z - p[-1]) / (q[-1] - p[-1]))
                    break
            points.append((s * u, v, z + 0.0021 * (v / 0.133) ** 2))

        courbe = []
        for i, (u, v, z) in enumerate(points):
            a = pi * i / 12
            courbe.append(
                [
                    (
                        u + 0.00073 * cos(b * pi / 3),
                        v + 0.00073 * sin(b * pi / 3) * cos(a),
                        z + 0.00073 * sin(b * pi / 3) * sin(a),
                    )
                    for b in range(6)
                ]
            )
        couture = ruban("Assise · couture latérale", courbe, surpiqure)
        couture.location = (x, y, h)


def tabouret(x, y, h, p, perle):
    s = 1 if y > 0 else -1
    acier = mat("Chromage · tube", "b3b0a7", 0.151, 0.917, -189)
    profil = [
        (0.0001, 0.0),
        (0.077, 0.0),
        (0.08, 0.002),
        (0.08, 0.006),
        (0.078, 0.008),
        (0.061, 0.012),
        (0.044, 0.017),
        (0.039, 0.023),
        (0.036, 0.032),
        (0.035, 0.047),
        (0.031, 0.067),
        (0.026, 0.082),
        (0.023, 0.087),
        (0.0001, 0.087),
    ]
    tour("Embase de tabouret", (x, y, 0), profil, p["alu"], 24, True)
    cyl("Assise · fût", (x, y, (h + 0.002) / 2), 0.019, h - 0.159, acier, n=20)
    cyl("Assise · chemise", (x, y, h - 0.082), 0.0218, 0.023, acier, n=20)
    cyl("Assise · flasque", (x, y, h - 0.0735), 0.084, 0.01, p["alu"], n=24, chant=0.002)
    _assise(x, y, h, perle)
    if h > 0.6:
        v = y + s * 0.134
        tige("Appui · diagonale", (x, y + s * 0.017, 0.060), (x, v, 0.291), 0.0127, acier, 16)
        tige("Appui · traverse", (x - 0.163, v, 0.298), (x + 0.163, v, 0.298), 0.0144, acier, 16, 0.0009)
        for k in (-1, 1):
            tige(
                "Appui · embout",
                (x + k * 0.162, v, 0.298),
                (x + k * 0.164, v, 0.298),
                0.0133,
                p["alu"],
                16,
                0.0007,
            )


def grille_basse(x, s, p):
    acier = mat("Plinthe · métal satiné", "afb2ae", 0.369, 0.47, -297)
    fond = mat("Plinthe · fond sombre", "141313", 0.81)
    lame = mat("Plinthe · aluminium teinté", "685442", 0.333, 0.63, -184)
    # Réservation sous la grille. Les treize lumières sont traversantes,
    # les entretoises partagent les mêmes bords entre deux ouvertures.
    # La tôle noire s’arrête sous le profil supérieur. Leurs faces
    # supérieures se confondraient à 502 mm et scintilleraient en mouvement.
    bloc("Plinthe · fond", (x, s * 1.1675, 0.245), (2.16, 0.011, 0.48), fond)
    for i in range(13):
        u = x + (i - 6) * 0.166
        cadre(
            "Plinthe · prise d’air",
            (u, s * 1.155, 0.07),
            [
                (0.166, 0.102, 0.00015, -0.004),
                (0.166, 0.102, 0.00015, 0.004),
                (0.148, 0.035, 0.005, 0.004),
                (0.146, 0.033, 0.004, 0.003),
                (0.146, 0.033, 0.004, -0.004),
            ],
            acier,
            rot=(s * pi / 2, 0, 0),
            chant=0,
            nb=3,
        )
    bloc("Plinthe · ourlet", (x, s * 1.157, 0.01), (2.16, 0.024, 0.02), acier, 0.006)
    bloc("Plinthe · profil supérieur", (x, s * 1.163, 0.483), (2.163, 0.022, 0.038), acier, 0.002)
    # Lames verticales, à peine visibles dans l’ombre de la tablette.
    v, f = [], []
    for i in range(143):
        u = x + (i - 71) * 0.015
        face = [
            (u + dx, s * dy)
            for dx, dy in ((-0.0011, 1.161), (0.0011, 1.161), (0.0011, 1.154), (-0.0011, 1.154))
        ]
        j = len(v)
        v.extend((a, b, z) for z in (0.121, 0.464) for a, b in face)
        f.extend(
            tuple(j + k for k in inds)
            for inds in [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        )
    structure("Ventilation · lames verticales", v, f, lame)
    for i in range(-2, 3):
        cyl(
            "Plinthe · fixation",
            (x + 0.498 * i, s * 1.151, 0.031),
            0.0032,
            0.0014,
            p["gris"],
            rot=(pi / 2, 0, 0),
            n=10,
            chant=0,
        )
