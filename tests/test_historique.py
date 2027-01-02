"""Vérifier la collection historique à partir des fichiers réellement distribués."""
from pathlib import Path
import json
import struct
import sys
import unittest

import numpy as np

RACINE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RACINE / "forge"))
from modele import ATELIER_HISTORIQUE, Modele
import inventaire


class RamesHistoriques(unittest.TestCase):
    def test_composition_et_plafonniers(self):
        for code, numero, voitures, moteurs, plafond, sigle, plaque in [
                ("patrick", "01", 8, 6, 3.4535, 1980, "Marquage text BAR #f5f2e9"),
                ("argent", "361", 10, 4, 3.6815, 1990, "Marquage · Ancien bar")]:
            with self.subTest(rame=code):
                g = Modele(RACINE / "historique" / (code + ".glb"))
                self.assertEqual(g.doc["asset"]["generator"], ATELIER_HISTORIQUE)
                noms = [v.get("name", "") for v in g.doc["nodes"]]
                self.assertEqual(noms.count("Bogie moteur"), moteurs)
                self.assertEqual(noms.count("Bogie porteur"), voitures + 5 - moteurs)
                self.assertEqual([n for n in noms if n.startswith("Voiture ")],
                                 [f"Voiture {i} • {numero}" for i in range(1, voitures + 1)])
                materiaux = [m.get("name", "") for m in g.doc["materials"]]
                self.assertIn(f"Marquage TGV {sigle}", materiaux)
                self.assertIn(plaque, materiaux)
                self.assertNotRegex("\n".join(materiaux + noms).lower(), r"inou[iï]|carmillon")
                self.assertEqual(len(g.doc["animations"][0]["channels"]), 4 * voitures)
                # Un décalage vertical entre les deux séries de motrices
                # faisait autrefois dépasser les diffuseurs du toit du Sud-Est.
                lampes = []
                for _, _, p, _, sommets, _ in g.primitives():
                    if materiaux[p["material"]] == "Conduite · diffuseur chaud de plafond":
                        lampes.append(sommets)
                self.assertEqual(len(lampes), 2)
                self.assertEqual({bool(x[:, 0].mean() < 30) for x in lampes}, {False, True})
                for x in lampes:
                    jeu = plafond - x[:, 1].max()
                    self.assertGreater(jeu, .004)
                    self.assertLess(jeu, .021)

    def test_joncs_et_ventelles_de_patrick(self):
        g = Modele(RACINE / "historique/patrick.glb")
        cadres, traverses = [], []
        attaches = {"Finition · 464D57": (.879441, .049), "Métal · 69717D": (.881441, .033)}
        presents = {m: [] for m in attaches}
        for _, _, p, _, v, t in g.primitives():
            nom = g.doc["materials"][p["material"]].get("name")
            if nom == "Inox · encadrement 1N d’origine":
                cadres.append(v)
            elif nom == "Acier bleui · entourage de glace":
                traverses.append(v[t].mean(axis=1))
            elif nom in attaches:
                y, _ = attaches[nom]
                # Arête inférieure des supports ou de leurs têtes en acier.
                presents[nom].append(v[np.isclose(v[:, 1], y, atol=.000002) & (np.abs(v[:, 2]) > 1.3)])
        self.assertEqual(len(cadres), 2)
        self.assertEqual(len(traverses), 2)
        for s in (-1, 1):
            for v in cadres:
                hauteur = v[s*v[:, 2] > 0, 1].max()
                self.assertTrue(3.425 < hauteur < 3.432)
            for centres in traverses:
                # La tôle bleutée reste continue entre le jonc et le pavillon.
                distance = s * centres[:, 2]
                bord = distance[(centres[:, 1] > 3.39) & (distance > .13) & (distance < .97)]
                self.assertGreater(len(bord), 12)
                self.assertLess(float(np.max(np.diff(np.sort(bord)))), .10)
            x = 22.15
            for n, axe in enumerate([11.994, 8.844, 8.844, 9.856, 9.856, 9.856, 9.856, 9.851], 1):
                fin = x + (21.845 if n in (1, 8) else 18.7)
                fixation = []
                for mat, (_, largeur) in attaches.items():
                    v = np.concatenate(presents[mat])
                    u = np.unique(v[(s*v[:, 2] > 0) & (v[:, 0] > x) & (v[:, 0] < fin), 0])
                    self.assertEqual(len(u), 24, (n, s, mat))
                    self.assertTrue(np.allclose(u[1::2]-u[::2], largeur, atol=.00001))
                    position = (u[::2]+u[1::2])*.5
                    for centre in (x+axe-.444, x+axe+.444):
                        self.assertGreater(np.min(abs(position-centre)), .407+largeur/2)
                    fixation.append(position)
                self.assertTrue(np.allclose(*fixation, atol=.00001, rtol=0))
                x = fin

    def test_bar_en_quatrieme_voiture(self):
        acces = json.loads((RACINE / "forge/ouvrants-historiques.json").read_text())
        self.assertEqual(len(acces), 36)
        for code, n in (("patrick", 8), ("argent", 10)):
            portes = [p for p in acces if p["rame"] == code]
            self.assertEqual(len(portes), 2 * n)
            self.assertEqual({(p["voiture"], p["cote"]) for p in portes},
                             {(i, c) for i in range(1, n + 1) for c in (-1, 1)})
            for porte in portes:
                self.assertGreater(porte["jeuMinZ"], .005)
                if porte["voiture"] == 4:
                    self.assertAlmostEqual(porte["x"], 97.165)
                    self.assertAlmostEqual(porte["courseX"], -1.197)

    def test_paliers(self):
        for code, globes, sieges in [
                ("patrick", 7, [35, 38, 38, 35, 60, 60, 60, 60]),
                ("argent", 3, [44, 36, 36, 0, 60, 60, 60, 56, 56, 77])]:
            g = Modele(RACINE / "historique" / (code + ".glb"))
            materiaux = {m["name"]: m for m in g.doc["materials"]}
            self.assertNotIn("Palier · voyant ouverture", materiaux)
            for nom in ("Porte · bouton", "Palier · touche de commande"):
                self.assertFalse(any(materiaux[nom].get("emissiveFactor", [])))
            paliers = {n["name"]: n for n in g.node if n.get("name", "").startswith("Sas_R")}
            self.assertEqual(len(paliers), len(sieges))
            for i, nombre in enumerate(sieges, 1):
                with self.subTest(rame=code, voiture=i):
                    m = g.doc["meshes"][paliers[f"Sas_R{i:02d}"]["mesh"]]
                    pieces = {g.doc["materials"][p["material"]]["name"]: p for p in m["primitives"]}
                    def sommets(nom):
                        return g.tableau(pieces["Palier · "+nom]["attributes"]["POSITION"])
                    lampes = sommets("plafonnier")
                    self.assertLess(float(np.ptp(lampes[:, 1])), .0001)
                    self.assertEqual(1+np.count_nonzero(np.diff(np.sort(lampes[:, 2])) > .15), globes)
                    # Chaque siège du schéma de repérage fait 18 mm de large.
                    # Compter les deux triangles par place, indépendamment du sens.
                    vitre = sommets("verre fumé")
                    faces = vitre[g.faces(pieces["Palier · verre fumé"])]
                    largeurs = np.ptp(faces[:, :, 2], axis=1)
                    self.assertEqual(np.count_nonzero(np.isclose(largeurs, .018, atol=1e-5)), 2*nombre)

    def test_tirages(self):
        for fichiers, taille in ((inventaire.PHOTOS, (3840, 2160)), (inventaire.MINIATURES, (1024, 576))):
            self.assertEqual(len(fichiers), 16)
            for chemin in sorted(fichiers):
                with self.subTest(tirage=chemin):
                    f = RACINE / chemin
                    with f.open("rb") as flux:
                        entete = flux.read(30)
                    self.assertEqual(entete[:4], b"RIFF")
                    self.assertEqual(struct.unpack_from("<I", entete, 4)[0] + 8, f.stat().st_size)
                    self.assertEqual(entete[8:12], b"WEBP")
                    self.assertEqual(entete[12:16], b"VP8 ")
                    self.assertEqual(entete[23:26], b"\x9d\x01\x2a")
                    self.assertEqual(struct.unpack_from("<HH", entete, 26), taille)


if __name__ == "__main__":
    unittest.main()
