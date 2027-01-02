"""Vérifier la marche dans les seize salles. python3 -B tests/test_allees.py"""
import json
from pathlib import Path
import sys
import unittest

import numpy as np

RACINE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RACINE / "forge"))
from modele import Modele


def touche(triangles, bas, haut):
    """Intersection continue triangle/boîte par les treize axes de séparation."""
    # Les trois normales des faces du couloir éliminent la plupart des triangles.
    q = triangles[((triangles.max(1) >= bas) & (triangles.min(1) <= haut)).all(1)]
    if not len(q):
        return False
    q = q - (bas + haut) / 2
    demi = (haut - bas) / 2
    aretes = np.roll(q, -1, axis=1) - q
    # Normale du triangle puis produits vectoriels des trois arêtes du triangle
    # avec les trois directions du couloir. Un axe nul ne sépare rien.
    axes = [np.cross(aretes[:, 0], aretes[:, 1])]
    axes.extend(np.cross(a, b) for a in aretes.transpose(1, 0, 2) for b in np.eye(3))
    possible = np.ones(len(q), dtype=bool)
    for axe in axes:
        rayon = np.abs(axe) @ demi
        proj = np.einsum("ijk,ik->ij", q, axe)
        possible &= (proj.max(1) >= -rayon) & (proj.min(1) <= rayon)
    return possible.any()


class Allees(unittest.TestCase):
    def test_faces(self):
        bas, haut = -np.ones(3), np.ones(3)
        # Face traversante sans sommet intérieur, contact tangent et faux
        # positif d'une simple comparaison des boîtes englobantes.
        self.assertTrue(touche(np.array([[[-4, -4, 0], [4, -4, 0], [0, 4, 0]]]), bas, haut))
        self.assertTrue(touche(np.array([[[1, 1, 1], [2, 1, 1], [2, 2, 1]]]), bas, haut))
        self.assertFalse(touche(np.array([[[3, 0, 0], [0, 3, 0], [3, 3, 1]]]), bas, haut))

    def test_trajets(self):
        vues = json.loads((RACINE / "vitrine/objectifs.json").read_text(encoding="utf-8"))
        fichiers = {p.stem for p in (RACINE / "glb").glob("*-salon-*.glb")}
        self.assertEqual(len(fichiers), 16)
        self.assertEqual(fichiers, {k for k in vues if "-salon-" in k})
        for cle in sorted(fichiers):
            with self.subTest(salle=cle):
                depart = vues[cle][0]
                self.assertEqual(depart["nom"], "Dans l’allée")
                x, y, z = depart["eye"]
                self.assertAlmostEqual(y, 1.52)
                course = 7.40 if cle.startswith("m-") else 10.40
                # 22 cm de réserve devant et derrière, 21 cm de chaque côté.
                # Le volume commence à 3 cm du plancher et dépasse les yeux de 20 cm.
                bas = np.array([x - .22, .03, z - .21])
                haut = np.array([x + course + .22, y + .20, z + .21])
                modele = Modele(RACINE / "glb" / (cle + ".glb"))
                total = 0
                for i, _, _, _, pts, faces in modele.primitives():
                    total += len(faces)
                    self.assertTrue(np.isfinite(pts).all(), i)
                    if (pts.max(0) < bas).any() or (pts.min(0) > haut).any():
                        continue
                    self.assertFalse(touche(pts[faces], bas, haut), (i, modele.node[i].get("name")))
                self.assertGreater(total, 0)


if __name__ == "__main__":
    unittest.main()
