"""Repères photographiques des deux voitures-bars. Coordonnées Blender en mètres."""

# Position de l’œil et point visé en mètres. Focale sur un capteur large de 36 mm.
PRISES = {
    "patrick": {
        "ensemble": ((6.749, -0.585, 1.682), (3.53, 0.511, 1.11), 23.4, 2.139, 6.3),
        "kiosque": ((6.184, -0.689, 1.488), (4.565, 0.762, 1.257), 26.0, 1.93, 4.0),
        "office": ((2.295, -0.528, 1.669), (5.053, -0.216, 1.337), 20.0, 2.55, 5.6),
        "repas": ((5.957, -0.062, 1.541), (5.206, 0.473, 1.261), 40.0, 0.918, 6.7),
        "detail": ((4.705, 0.042, 1.542), (4.878, 1.073, 1.208), 42.7, 1.041, 8.0),
    },
    "argent": {
        "ensemble": ((6.013, -0.876, 1.696), (9.515, 1.056, 1.183), 33.6, 2.25, 8.0),
        "kiosque": ((8.641, -0.694, 1.476), (11.46, 0.475, 1.353), 35.0, 2.71, 8.3),
        "office": ((11.531, -0.735, 1.586), (8.123, 0.268, 1.249), 21.0, 2.34, 5.6),
        "repas": ((7.174, -0.682, 1.499), (7.766, 0.047, 1.173), 36.0, 0.915, 7.1),
        "detail": ((9.69, 0.122, 1.495), (10.904, 0.756, 1.439), 52.3, 1.44, 7.1),
    },
}

# Marche au milieu du passage, y varie le long du raccord de l’office.
ALLEES = {
    "patrick": dict(debut=6.6, fin=1.6, y=(-0.5185, -0.5185), virage=(1.6, 6.6), z=1.6),
    "argent": dict(debut=3.0, fin=14.9, y=(-0.502, -0.684), virage=(10.40, 11.13), z=1.61),
}
RATIOS = {
    "patrick": dict(ensemble=1.477, kiosque=1.5, office=16 / 9, repas=1.5, detail=1.5),
    "argent": dict(ensemble=1.173, kiosque=1.46, office=16 / 9, repas=1.5, detail=4 / 3),
}
