"""Contrôler les deux faces des 118 vantaux et leurs séquences dans les GLB."""
import json
from pathlib import Path
import sys
import unittest

import numpy as np

RACINE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RACINE / "forge"))
from modele import FAMILLES, HISTORIQUES, Modele
from controle_portes import code_porte, pistes, projection


class Vantaux(unittest.TestCase):
    def test_voitures_bar_a_un_niveau(self):
        portes = json.loads((RACINE / "forge/ouvrants.json").read_text())
        rames = json.loads((RACINE / "vitrine/collection.json").read_text())
        for rame, axe, course in (("atlantique", 97.165, -1.197), ("reseau", 84.325, 1.197)):
            caisse = rames[rame]["caisses"][3]
            self.assertEqual(caisse["n"], 4)
            self.assertAlmostEqual(caisse["porte"], axe)
            groupe = [p for p in portes if p["rame"] == rame and p["voiture"] == 4]
            self.assertEqual(sorted(p["cote"] for p in groupe), [-1, 1])
            for p in groupe:
                self.assertAlmostEqual(p["x"], axe, places=4)
                self.assertAlmostEqual(p["courseX"], course)
                self.assertGreater(p["jeuMinZ"], .005)
                self.assertGreater(axe + course - p["largeur"] / 2, caisse["x"])
                self.assertLess(axe + course + p["largeur"] / 2, caisse["x"] + caisse["length"])

    def test_deux_quais(self):
        catalogue = json.loads((RACINE / "forge/ouvrants.json").read_text())
        self.assertEqual(len(catalogue), 82)
        catalogue.extend(json.loads((RACINE / "forge/ouvrants-historiques.json").read_text()))
        self.assertEqual(len(catalogue), 118)
        for rame in (*FAMILLES, *HISTORIQUES):
            portes = [p for p in catalogue if p["rame"] == rame]
            dossier = "historique" if rame in HISTORIQUES else "glb"
            modele = Modele(RACINE / dossier / (rame + ".glb"))
            mouvement = pistes(modele, portes)
            self.assertEqual(len(mouvement), 2 * len(portes))
            objets = {n["name"]: n for n in modele.node if n.get("name", "").startswith("Retour_R")}
            self.assertEqual(len(objets), len(portes))
            for d in portes:
                code = code_porte(d)
                with self.subTest(rame=rame, cote=code):
                    self.verifier_revers(modele, d, objets["Retour_" + code])
                    v = mouvement["Porte_" + code]
                    marche = mouvement["Marche_" + code]
                    self.assertLess(np.ptp(v[60:91], axis=0).max(), 1.e-6)
                    self.assertAlmostEqual(marche[19, 2], .252*d["cote"], places=5)
                    self.assertAlmostEqual(v[60, 0], d["courseX"], places=4)

    def verifier_revers(self, modele, d, objet):
        lots = {}
        for p in modele.doc["meshes"][objet["mesh"]]["primitives"]:
            pos = modele.tableau(p["attributes"]["POSITION"]).astype(float)
            norm = modele.tableau(p["attributes"]["NORMAL"]).astype(float)
            faces = modele.faces(p)
            a, b, c = np.moveaxis(pos[faces], 1, 0)
            normale = np.cross(b - a, c - a)
            aire = np.linalg.norm(normale, axis=1)
            self.assertGreater(aire.min(), 1.e-11)
            accord = np.sum(norm[faces].mean(1) * normale, axis=1) / aire
            self.assertGreater(accord.min(), .92)
            nom = modele.doc["materials"][p["material"]]["name"]
            lots[nom] = pos[faces]
        self.assertIn("Porte · bouton", lots)
        self.assertIn("Porte · chants inox", lots)
        # Quatre sondes passent par le milieu des joints, une cinquième
        # traverse le verre. Les cotes sont relatives au vantail mobile.
        a, b = np.array(d["vitre"]) - [d["x"], d["bas"], d["z"]]
        xs, ys = ([u-.005, (u+v)*.5, v+.005] for u,v in zip(a[:2],b[:2]))
        joint = lots["Porte · joint de frappe"]
        masque = np.isfinite(projection(joint, np.array(xs), np.array(ys)))
        self.assertFalse(masque[1, 1])
        self.assertTrue(masque[1, 0] and masque[1, 2] and masque[0, 1] and masque[2, 1])
        fond = np.isfinite(projection(np.concatenate(list(lots.values())), np.array(xs), np.array(ys)))
        self.assertFalse(fond[1, 1])


if __name__ == "__main__":
    unittest.main()
