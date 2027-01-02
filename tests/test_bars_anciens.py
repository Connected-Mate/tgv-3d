"""Trajets, appuis et éclairage des deux bars. python3 -B tests/test_bars_anciens.py"""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import struct
import sys
import unittest

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "forge"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from modele import Modele
from test_allees import touche

RACINE = Path(__file__).resolve().parents[1]


# Enveloppes libres pour le déport optique, en coordonnées Blender (z vertical).
# Les boîtes sont volontairement plus hautes que la course des yeux.
OPTIQUE = {
    "patrick": [(1.48, 6.795, -1.05, .10)],
    "argent": [(2.92, 10.72, -1.01, .16), (10.72, 14.98, -1.01, -.48)],
}


def maquette(code):
    return Modele(RACINE / f"historique/{code}-bar.glb")


def surfaces(code):
    """Les matrices de tous les nœuds sont appliquées avant le changement d'axes."""
    g = maquette(code)
    for i, _, p, _, pts, faces in g.primitives():
        nom = g.doc["materials"][p["material"]]["name"]
        xyz = pts[:, (0, 2, 1)] * [1, -1, 1]
        yield g.node[i]["name"], nom, xyz[faces]


def couloir(allee):
    """Volume continu balayé par un corps large de 44 cm et profond de 36 cm."""
    debut, fin = sorted((allee["debut"], allee["fin"]))
    a, b = allee["virage"]
    y0, y1 = allee["y"]
    if not debut <= a < b <= fin:
        raise ValueError("Le virage doit être compris dans le trajet")
    # Le raccord cubique est monotone. Les deux valeurs extrêmes sur chaque
    # intervalle contiennent le trajet entier, même entre deux échantillons.
    x = np.unique(np.r_[debut, np.linspace(a, b, 81 if y0 != y1 else 2), fin])
    u = np.clip((x - a) / (b - a), 0., 1.)
    y = y0 + (y1 - y0) * u**2 * (3 - 2 * u)
    bas = np.column_stack((x[:-1] - .18, np.minimum(y[:-1], y[1:]) - .22, np.full(len(x) - 1, .001)))
    haut = np.column_stack((x[1:] + .18, np.maximum(y[:-1], y[1:]) + .22, np.full(len(x) - 1, 1.85)))
    return bas, haut


class BarsAnciens(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = spec_from_file_location("prises_bar", RACINE / "forge/bar/prises.py")
        cls.vues = module_from_spec(spec)
        spec.loader.exec_module(cls.vues)

    def test_marche(self):
        for code, course in (("patrick", -5.), ("argent", 11.9)):
            with self.subTest(rame=code):
                allee = self.vues.ALLEES[code]
                self.assertAlmostEqual(allee["fin"] - allee["debut"], course)
                self.assertTrue(1.38 <= allee["z"] <= 1.70)
                bas, haut = couloir(allee)
                for groupe, nom, triangles in surfaces(code):
                    a, b = triangles.min(1), triangles.max(1)
                    candidats = ((a <= haut.max(0)) & (b >= bas.min(0))).all(1)
                    if not candidats.any():
                        continue
                    q, a, b = triangles[candidats], a[candidats], b[candidats]
                    for plancher, plafond in zip(bas, haut):
                        ids = ((a <= plafond) & (b >= plancher)).all(1)
                        if ids.any():
                            self.assertFalse(touche(q[ids], plancher, plafond), (groupe, nom, plancher, plafond))

    def test_largeurs(self):
        # Coupes aux deux joncs, au droit de l’îlot, puis au guichet.
        # Contrôler le vide ET les deux bords détecte aussi un meuble manquant.
        sections = {"patrick": [(2.8, -.901, -.136)],
                    "argent": [(7.649, -.931, -.275), (12.41, -.931, -.438)]}
        for code, coupes in sections.items():
            triangles = np.concatenate([q for _, _, q in surfaces(code)])
            for x, gauche, droite in coupes:
                with self.subTest(rame=code, coupe=x):
                    q = triangles[(triangles[:, :, 0].min(1) <= x) & (triangles[:, :, 0].max(1) >= x)]

                    def contact(y0, y1):
                        return touche(q, np.array([x, y0, .001]), np.array([x, y1, 1.85]))

                    self.assertFalse(contact(gauche + .0002, droite - .0002))
                    for bord in (gauche, droite):
                        self.assertTrue(contact(bord - .0002, bord + .0002), bord)

    def test_deports_optiques(self):
        for code, zones in OPTIQUE.items():
            prises = self.vues.PRISES[code]
            self.assertEqual(set(prises), {"ensemble", "kiosque", "office", "repas", "detail"})
            for pose, (oeil, cible, focale, distance, ouverture) in prises.items():
                with self.subTest(rame=code, vue=pose):
                    x, y, z = oeil
                    self.assertTrue(any(a <= x <= b and c <= y <= d for a, b, c, d in zones))
                    self.assertTrue(1.38 <= z <= 1.70)
                    self.assertGreater(np.linalg.norm(np.subtract(oeil, cible)), .25)
                    self.assertGreater(min(focale, distance, ouverture), 0)
            for groupe, nom, q in surfaces(code):
                for a, b, c, d in zones:
                    self.assertFalse(touche(q, np.array([a, c, 1.33]), np.array([b, d, 1.75])),
                                     (code, groupe, nom))

    def test_appuis_au_sol(self):
        for code in OPTIQUE:
            pieces = list(surfaces(code))
            meubles = []
            if code == "patrick":
                sol = "Moquette · brun nuit"
                meubles.append(("Cheminement", "Acier brossé", 6.088, .131))
                meubles.append(("Guichet", "Joint · élastomère", 3.1, 0.))
            else:
                sol = "Revêtement · linoléum"
                for x in (3.367, 5.448, 7.649, 9.816):
                    retrait = .864 if x < 6 else .892
                    for y in (-retrait, retrait):
                        for signe in (-1, 1):
                            meubles.append(("Plancher", "Acier brossé", x + signe * .461, y))
                for x in (7.649, 9.816):
                    meubles.append(("Deux îlots", "Joint · élastomère", x, .017))
            plancher = np.concatenate([q for _, n, q in pieces if n == sol])
            for nom, matiere, x, y in meubles:
                with self.subTest(rame=code, meuble=nom, x=x, y=y):
                    # On évite l'axe du pied tubulaire. Tolérance verticale de 0,1 mm.
                    bas = np.array([x + .019, y - .001, -.0001])
                    haut = np.array([x + .021, y + .001, .0001])
                    self.assertTrue(touche(plancher, bas, haut))
                    appuis = [q for g, n, q in pieces if nom in g and n.startswith(matiere)]
                    self.assertTrue(any(touche(q, bas, haut) for q in appuis))

    def test_service(self):
        # De l'autre côté du bar de Patrick, les bouteilles de la desserte
        # partagent le même verre que la bouteille sur le comptoir.
        for code, niveau, support, noms in [
            ("patrick", 1.177, "Guichet · nez orange",
             ("Sud-Est · Plateau", "Gobelet · transparent", "Buvette · source verre")),
            ("argent", 1.1105, "Deux îlots",
             ("Atlantique · Assiette", "Atlantique · Gobelet", "Atlantique · Petite bouteille",
              "Atlantique · Fourchette", "Atlantique · Serviette", "Gobelet · transparent",
              "Buvette · vin verre", "Buvette · source verre",
              "Atlantique · Barquette · carton ivoire", "Atlantique · Barquette · papier replié",
              "Atlantique · Barquette · bouchon mandarine")),
        ]:
            pieces = list(surfaces(code))
            plan = np.concatenate([q for g, _, q in pieces if support in g])
            plan = plan[(np.abs(plan[:, :, 2] - niveau) < .0001).all(1)]
            for nom in noms:
                with self.subTest(rame=code, accessoire=nom):
                    pts = np.concatenate([q.reshape(-1, 3) for g, n, q in pieces
                                          if "Service" in g and n.startswith(nom)])
                    if code == "patrick":
                        pts = pts[pts[:, 1] < .85]
                    self.assertAlmostEqual(float(pts[:, 2].min()), niveau, delta=.0001)
                    base = pts[pts[:, 2] < niveau + .0001]
                    # Vérifier les extrémités de l'appui. Le jeu horizontal
                    # de 2 mm tolère les joints entre les carreaux de faïence.
                    marge = np.array([.002, .002, .0001])
                    for extremum in [np.argmin, np.argmax]:
                        for i in extremum(base[:, :2], axis=0):
                            p = base[i]
                            self.assertTrue(touche(plan, p - marge, p + marge), p)

    def test_tabourets_et_ouies(self):
        # Sur le cliché de 1989, la traverse repose sur un renfort oblique.
        # Un anneau autour du fût ne doit pas satisfaire le contrôle.
        pieces = list(surfaces("argent"))
        appuis = np.concatenate([q for _, n, q in pieces if n == "Chromage · tube"])
        grilles = np.concatenate([q for _, n, q in pieces if n == "Plinthe · aluminium teinté"])

        def present(q, x, y, z, rayon=.016):
            p = np.array([x, y, z])
            return touche(q, p - rayon, p + rayon)

        for x in (7.649, 9.816):
            for s in (-1, 1):
                y = s * .892
                for d in (-1, 1):
                    u = x + d * .461
                    with self.subTest(x=u, y=y):
                        self.assertTrue(present(appuis, u, y + s * .077, .182))
                        for bord in (-.143, .143):
                            self.assertTrue(present(appuis, u + bord, y + s * .134, .298))
                        self.assertFalse(present(appuis, u, y - s * .145, .3, .04))
                for z in (.14, .29, .45):
                    self.assertTrue(present(grilles, x, s * 1.156, z, .006))
                    self.assertFalse(present(grilles, x + .0075, s * 1.156, z, .004))

    def test_emboitement_plinthe(self):
        # Deux faces à la même cote produisent une ligne noire intermittente
        # à chaque rotation de la caméra. Le fond s'arrête dans la baguette.
        pieces = list(surfaces("argent"))

        def sommets(matiere):
            return np.concatenate([q.reshape(-1, 3) for _, n, q in pieces if n == "Plinthe · " + matiere])

        fond = sommets("fond sombre")
        profil = sommets("métal satiné")
        for s, n in [(-1, 4), (1, 2)]:
            for i in range(n):
                x = 7.649 + i * 2.167
                with self.subTest(x=x, cote=s):
                    def baie(a):
                        return a[(s * a[:, 1] > 1.14) & (np.abs(a[:, 0] - x) < 1.083), 2]

                    haut = baie(fond).max()
                    baguette = baie(profil)
                    self.assertLess(haut + .0005, baguette.max())
                    self.assertGreater(haut - .0005, baguette[baguette > .4].min())

    def test_comptoir_et_ilots(self):
        pieces = list(surfaces("argent"))
        bandeau = np.concatenate([q for _, n, q in pieces if n == "Atlantique · bandeau opalin"])
        # L’enseigne s’enroule sur le quart de cercle de la casquette.
        for theta in np.linspace(0, np.pi / 2, 13):
            p = np.array([11.206 - .299 * np.cos(theta), -.137 - .299 * np.sin(theta), 1.926])
            self.assertTrue(touche(bandeau, p - .003, p + .003), theta)
        # Vérifier les quatre appuis du pied de la soucoupe sur le guichet.
        def office(m):
            return np.concatenate([q for g, n, q in pieces if "Office" in g and n.startswith(m)])

        support = office("Guichet · éclairage")
        assiette = office("Porcelaine · blanc cassé")
        for u, v in [(-.05, 0), (0, -.05), (.05, 0), (0, .05)]:
            p = np.array([11.024 + u, .665 + v, 1.086])
            marge = np.array([.001, .001, .0001])
            self.assertTrue(touche(assiette, p - marge, p + marge))
            self.assertTrue(touche(support, p - marge, p + marge))
        papier = office("Sucres · papier imprimé")
        self.assertGreater(papier[:, :, 2].min(), 1.094)
        self.assertLess(papier[:, :, 2].max(), 1.14)
        # Chaque îlot, arête comprise, reste près du carré. L’ancien
        # plateau oblong empiétait sur l’intervalle entre les deux.
        pts = np.concatenate([q.reshape(-1, 3) for _, n, q in pieces if n == "Îlot · ceinture"])
        for x in (7.649, 9.816):
            groupe = pts[np.abs(pts[:, 0] - x) < .75]
            np.testing.assert_allclose(np.ptp(groupe[:, :2], axis=0), [.646, .584], atol=.0002)
            np.testing.assert_allclose((groupe.min(0) + groupe.max(0))[:2] * .5, [x, .017], atol=.0002)

    def test_eclairage_sucres(self):
        # Les sommets du dessus ne peuvent pas être plongés dans le noir.
        # Ce défaut apparaissait quand on éclairait le modèle allégé avec
        # les calages d'appui des sachets destinés aux photos.
        try:
            from PIL import Image, features
        except ImportError:
            self.skipTest("Installer Pillow pour vérifier l’éclairage WebP")
        if not features.check("webp"):
            self.skipTest("Pillow sans décodeur WebP")
        g = maquette("argent")
        with Image.open(RACINE / "historique/lumiere/argent-carte.webp") as image:
            carte = np.asarray(image.convert("RGB"))
        valeurs = []
        for _, _, p, _, pts, _ in g.primitives():
            if g.doc["materials"][p["material"]]["name"] != "Sucres · papier imprimé":
                continue
            attr = p["attributes"]
            uv = g.tableau(attr["TEXCOORD_1"])
            self.assertTrue((uv[:, 1] > .875).all())
            normale = g.tableau(attr["NORMAL"])
            haut = (pts[:, 1] > 1.124) & (normale[:, 1] > .51)
            x, y = np.floor(uv[haut] * carte.shape[:2][::-1]).astype(int).T
            valeurs.extend(carte[y, x].mean(axis=-1))
        self.assertGreater(len(valeurs), 50)
        self.assertGreater(np.median(valeurs), 64)

    def test_contenu_du_verre(self):
        # Le contenu de la bouteille déjà entamée doit différer de celui
        # des bouteilles fermées de la réserve qui partagent le matériau.
        def volume(triangles):
            a, b, c = (triangles - triangles[0, 0]).transpose(1, 0, 2)
            return abs(np.einsum("ni,ni", a, np.cross(b, c))) * 1e6 / 6

        service = {n: q for g, n, q in surfaces("argent") if "Service" in g}
        pichet = next(q for n, q in service.items() if n.startswith("Buvette · vin boisson"))
        verre = service["Boisson · rubis"]
        self.assertAlmostEqual(volume(verre), 110.3, delta=.25)
        self.assertAlmostEqual(volume(pichet) + volume(verre), 375., delta=.25)

    def test_geometrie_et_textures(self):
        for code in OPTIQUE:
            with self.subTest(rame=code):
                g = maquette(code)
                images = g.doc["images"]
                attendues = {"etiquettes-buvette", "gouters"}
                if code == "patrick":
                    attendues.add("Kiosque 81 · couvertures")
                else:
                    attendues.update({"Kiosque 89 · couvertures", "atlantique-1989-bandeau",
                                      "atlantique-1989-carte", "sol-1989", "atlantique-sucres"})
                self.assertTrue(attendues <= {im["name"] for im in images})
                for matiere in g.doc["materials"]:
                    if "emissiveTexture" in matiere:
                        self.assertTrue(any(matiere.get("emissiveFactor", ())), matiere["name"])
                for im in images:
                    self.assertNotIn("uri", im)
                    bloc = g.bloc(im["bufferView"])
                    self.assertEqual(bloc[:8], b"\x89PNG\r\n\x1a\n")
                    self.assertGreater(min(struct.unpack_from(">II", bloc, 16)), 256)
                utilisees = set()
                for _, _, p, _, v, faces in g.primitives():
                    self.assertTrue(np.isfinite(v).all())
                    self.assertTrue(faces.min() >= 0 and faces.max() < len(v))
                    a, b, c = v[faces].transpose(1, 0, 2)
                    self.assertTrue((np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-12).all())
                    attr = p["attributes"]
                    mat = g.doc["materials"][p["material"]]["pbrMetallicRoughness"]
                    if "baseColorTexture" in mat:
                        i = mat["baseColorTexture"]["index"]
                        utilisees.add(g.doc["textures"][i]["source"])
                        self.assertIn("TEXCOORD_1", attr)
                    # Le dernier canal UV porte l'éclairement. Le huitième
                    # réservé aux sondes ponctuelles ne doit couper aucune face.
                    uv = g.tableau(attr.get("TEXCOORD_1", attr["TEXCOORD_0"]))
                    self.assertEqual(uv.shape, (len(v), 2))
                    self.assertTrue(((uv > 0) & (uv < 1)).all())
                    sommet = (uv[:, 1] > .875)[faces]
                    self.assertTrue((sommet.all(1) == sommet.any(1)).all())
                self.assertEqual(utilisees, set(range(len(images))))


if __name__ == "__main__":
    unittest.main()
