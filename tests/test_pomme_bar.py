"""Contrôles numériques de la cuisson USDZ des bars, sans OpenUSD ni Blender."""

import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "forge"))
from bar import pomme  # noqa: E402


class Ambiance(unittest.TestCase):
    def test_encre_sans_retroeclairage(self):
        for facteur in (None, [0.0, 0.0, 0.0]):
            with self.subTest(facteur=facteur):
                impression = {"baseColorTexture": {"index": 2}}
                mat = {"emissiveTexture": {"index": 1}, "pbrMetallicRoughness": impression.copy()}
                if facteur is not None:
                    mat["emissiveFactor"] = facteur
                pomme.retroeclairage(None, mat, None)
                self.assertEqual(mat, {"pbrMetallicRoughness": impression})

    def test_photometrie(self):
        flux = pomme.eclairement(np.array([0, 64, 95, 120, 128, 255]), 1.0)
        self.assertAlmostEqual(float(flux[0]), 0.07)
        self.assertAlmostEqual(float(flux[-1]), 1.13)
        self.assertTrue((np.diff(flux) >= 0).all())
        self.assertLess(float(flux[2]), 0.77)
        self.assertGreater(float(flux[3]), 0.77)
        np.testing.assert_array_equal(pomme.srgb(np.array([-1, 0, 0.18, 1, 2])), [0, 0, 118, 255, 255])
        self.assertGreater(pomme.eclairer(1.0, 1.0, flux[0]), pomme.eclairer(1.0, 0.0, flux[0]))

    def test_sol(self):
        # Centres des texels de l'image d'origine puis répétitions de part et d'autre.
        image = np.arange(4).reshape(2, 2, 1)
        u = np.array([-0.25, 0.25, 0.5, 0.75, 1.25])
        v = np.array([0.25, 0.75])
        attendu = [[1, 0, 0.5, 1, 0], [3, 2, 2.5, 3, 2]]
        np.testing.assert_allclose(pomme.echantillonner(image, u, v)[:, :, 0], attendu)

    def test_ilots_et_sondes(self):
        n = 1024
        carte = np.zeros((n, n, 3), np.uint8)
        masque = np.zeros((n * 7 // 8, n), np.uint8)
        image = np.zeros_like(carte)
        # Les sondes isolées, voisines dans le WebP, portent trois lumières distinctes.
        carte[-1, :3] = [[24, 24, 24], [116, 100, 84], [84, 100, 116]]
        points = np.array([[4, 4], [16, 4], [4, 16], [0, n - 1], [1, n - 1], [2, n - 1]])
        uv = (points + 0.5) / n
        faces = np.arange(6).reshape(2, 3)
        pomme.ombrer_uv(uv, faces, carte, 1.0, masque, image, 128, np.ones(3), 0.0)
        np.testing.assert_array_equal(uv[:3], (points[:3] + 0.5) / n)
        self.assertTrue((masque[:21, :21] == 128).all())
        self.assertEqual(np.count_nonzero(masque), 21**2)
        # Même après passage à demi-résolution, les trois sondes restent
        # dans la dernière plage, avec leur dominante chaude ou froide.
        self.assertTrue(((uv[3:] > 31 / 32) & (uv[3:] < 1)).all())
        i, j = (uv[3:] * (n // 2)).astype(int).T
        a, b, c = pomme.reduire(image)[j, i]
        self.assertLess(a.mean(), b.mean())
        self.assertGreater(b[0], b[2])
        self.assertLess(c[0], c[2])
        with self.assertRaisesRegex(ValueError, "même face"):
            pomme.ombrer_uv(uv, np.array([[0, 1, 3]]), carte, 1.0, masque, image, 1, np.ones(3), 0.0)

    def test_transparence_selective(self):
        def facteur(nom):
            base = [0.2, 0.4, 0.3, 0.52]
            pomme.verrerie(dict(name=nom, pbrMetallicRoughness=dict(baseColorFactor=base)))
            return base

        self.assertEqual(facteur("Baie · verre feuilleté"), [0.2, 0.4, 0.3, 0.52])
        vert = facteur("Buvette · source verre · léger")
        self.assertGreater(vert[1], max(vert[0], vert[2]))
        self.assertTrue(0 < vert[3] < 0.52)


if __name__ == "__main__":
    unittest.main()
