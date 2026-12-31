"""Depuis la racine, lancer python3 -B tests/test_laque.py (NumPy)."""
from copy import deepcopy
from pathlib import Path
import struct
import sys
import unittest
import zlib

import numpy as np

RACINE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RACINE / "forge"))
from modele import LONGUEURS, Modele
from laque import coords, peindre, rouleaux

VERNIS = "KHR_materials_clearcoat"
FAMILLES = {"m": "m", "oceane": "2n", "duplex": "2n", "reseau": "1n", "atlantique": "1n"}


def pixels(data):
    """Décoder le PNG RVB à prédicteur vertical de la forge sans dépendre de Pillow."""
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("Signature PNG")
    w, h, profondeur, couleur, compression, filtre, entrelace = struct.unpack_from(">IIBBBBB", data, 16)
    if (profondeur, couleur, compression, filtre, entrelace) != (8, 2, 0, 0, 0):
        raise ValueError("Format PNG")
    debut = 8
    blocs = []
    while debut < len(data):
        taille, genre = struct.unpack_from(">I4s", data, debut)
        fin = debut + 8 + taille
        if zlib.crc32(data[debut+4:fin]) != struct.unpack_from(">I", data, fin)[0]:
            raise ValueError("CRC PNG")
        if genre == b"IDAT":
            blocs.append(data[debut+8:fin])
        debut = fin + 4
    lignes = np.frombuffer(zlib.decompress(b"".join(blocs)), np.uint8).reshape(h, 1 + 3*w)
    if not np.all(lignes[:, 0] == 2):
        raise ValueError("Prédicteur PNG")
    return lignes[:, 1:].reshape(h, w, 3).cumsum(axis=0, dtype=np.uint8)


def peinture(nom, rugosite):
    return dict(name=nom, extras={"origine": "atelier"},
                pbrMetallicRoughness=dict(roughnessFactor=rugosite, metallicFactor=.25),
                extensions={VERNIS: dict(clearcoatRoughnessFactor=rugosite, clearcoatFactor=.7)})


class Laque(unittest.TestCase):
    def test_projection(self):
        longueur = LONGUEURS["m"]
        uv = coords(np.array([[0, 0, 0], [longueur, 0, 0], [0, 0, 1],
                              [0, 4.73, 1], [20, 2, 0], [24.21, 2, 0]]), longueur)
        self.assertEqual(uv.dtype, np.dtype("<f4"))
        u0, v0 = -.83/4.21, (4.65-.60*1.4)/5.03
        np.testing.assert_allclose(uv[0], [u0, v0], atol=1e-6)
        np.testing.assert_allclose(uv[1], [longueur/4.21-u0, v0], atol=1e-5)
        np.testing.assert_allclose(uv[3] - uv[2], [0, -.85*4.73/5.03], atol=1e-6)
        # Les joues de part et d’autre du phare s'élargissent avec l'abscisse.
        # Aucun côté ne doit comprimer le dépôt en une rayure tangentielle.
        for cote in (-1., 1.):
            bord = np.array([[.4, 1.45, .84*cote], [.58, 1.45, 1.041*cote]])
            for x in (bord, (longueur, 0., 0.)-bord*(1.,-1.,-1.)):
                d = np.diff(coords(x, longueur), axis=0)[0] * [4.21, 5.03]
                self.assertGreater(abs(d[0]), .245)
                self.assertLess(np.linalg.norm(d), .39)
        np.testing.assert_allclose(uv[5]-uv[4], [1, 0], atol=1e-6)
        milieu = longueur * .5
        a, b = coords(np.array([[milieu - .001, 2., 0.], [milieu + .001, 2., 0.]]), longueur)
        self.assertAlmostEqual(float(b[0]-a[0])*4.21, .002, delta=.0001)

    def test_peintures_et_exclusions(self):
        g = Modele(None)
        mats = g.doc["materials"]
        mats.extend([peinture("Caisse", .25), peinture("Jupe", .8)])
        mats.extend(peinture(nom, .4) for nom in
                    ("Optique", "Bogie", "Vitre", "Encre", "Métal", "Relief", "Couleur", "Acier"))
        mats[4]["alphaMode"] = "BLEND"
        mats[5]["pbrMetallicRoughness"]["baseColorTexture"] = {"index": 0}
        mats[6]["pbrMetallicRoughness"]["metallicRoughnessTexture"] = {"index": 0}
        mats[7]["normalTexture"] = {"index": 0}
        del mats[9]["extensions"]
        g.ajouter("textures", {"source": 0})
        g.ajouter("images", {"uri": "existante.png"})
        xyz = np.array([[0., 0, 0], [1, 0, 0], [0, 1, 0]])
        pos = g.attribut(xyz)
        uv = g.attribut([[0., 1], [1, 1], [0, 0]])
        prims = [dict(material=i, attributes={"POSITION": pos}) for i in range(len(mats))]
        prims[0]["attributes"]["TEXCOORD_0"] = uv
        for p in prims[2:]:
            p["attributes"]["TEXCOORD_0"] = uv
        prims.append(deepcopy(prims[8]))
        prims[-1]["attributes"]["COLOR_0"] = g.attribut(np.ones((3, 3)))
        mesh = g.ajouter("meshes", {"primitives": prims})
        g.noeud("Caisse", mesh=mesh, translation=[17, 1, 0])
        g.noeud("Instance", mesh=mesh, translation=[35, 1, 0])
        avant = deepcopy(g.doc)
        brut = bytes(g.binaire)
        self.assertEqual(peindre(g, "duplex"), (2, 2, 2))
        self.assertEqual(mats[2:], avant["materials"][2:])
        self.assertEqual(prims[2:], avant["meshes"][0]["primitives"][2:])
        self.assertEqual(g.binaire[:len(brut)], brut)
        self.assertEqual(g.doc["textures"][0], avant["textures"][0])
        self.assertEqual(g.doc["images"][0], avant["images"][0])
        self.assertEqual(len(g.doc["images"]), 4)
        self.assertEqual(prims[0]["attributes"]["TEXCOORD_1"], uv)
        for i, attendu in enumerate((.4, 1.)):
            np.testing.assert_array_equal(g.tableau(prims[i]["attributes"]["TEXCOORD_0"]),
                                          coords(xyz + [17, 1, 0], LONGUEURS["duplex"]))
            pbr = mats[i]["pbrMetallicRoughness"]
            self.assertEqual(mats[i]["extras"], {"origine": "atelier", "finiTGV": "2n"})
            self.assertEqual(pbr["metallicFactor"], .25)
            self.assertAlmostEqual(pbr["roughnessFactor"], attendu)
            self.assertAlmostEqual(mats[i]["extensions"][VERNIS]["clearcoatRoughnessFactor"], attendu)
        doc, brut = deepcopy(g.doc), bytes(g.binaire)
        with self.assertRaisesRegex(ValueError, "déjà"):
            peindre(g, "duplex")
        self.assertEqual(g.doc, doc)
        self.assertEqual(g.binaire, brut)

    def verifier_cartes(self, cartes, n):
        teinte, metal, normale = cartes
        for carte in cartes:
            self.assertEqual(carte.shape, (n, n, 3))
        quart = n // 4
        self.assertLess(teinte[-quart:].mean(), teinte[:quart].mean() - .5)
        vert = metal[:, :, 1]
        self.assertGreater(vert.std(), 4)
        self.assertGreater(vert[-quart:].mean(), vert[:quart].mean() + 5)
        self.assertTrue(np.all(metal[:, :, 2] == 255))
        directions = normale.astype(np.float32)/127.5 - 1
        self.assertTrue(np.all(directions[:, :, 2] > .95))
        self.assertTrue(np.all(normale[:, :, :2].std(axis=(0, 1)) > .5))
        np.testing.assert_allclose(np.linalg.norm(directions, axis=2), 1., atol=.007)

    def test_reproductibilite(self):
        moyennes = []
        for famille in ("m", "2n", "1n"):
            with self.subTest(famille=famille):
                donnees = rouleaux(famille, 256)
                rouleaux.cache_clear()
                self.assertEqual(donnees, rouleaux(famille, 256))
                cartes = tuple(map(pixels, donnees))
                self.verifier_cartes(cartes, 256)
                moyennes.append(cartes[0].mean())
        self.assertGreater(moyennes[0], moyennes[1])
        self.assertGreater(moyennes[1], moyennes[2])

    def verifier_rame(self, chemin, rame, famille):
        g = Modele(chemin)
        self.assertTrue(g.doc["animations"])
        peintes = set()
        indices = set()
        for i, mat in enumerate(g.doc["materials"]):
            if mat.get("name", "").startswith("Identite ") and "baseColorTexture" in mat.get("pbrMetallicRoughness", {}):
                self.assertEqual(mat.get("alphaMode"), "BLEND", mat["name"])
            if "finiTGV" not in mat.get("extras", {}):
                continue
            peintes.add(i)
            self.assertEqual(mat["extras"]["finiTGV"], famille)
            pbr, vernis = mat["pbrMetallicRoughness"], mat["extensions"][VERNIS]
            self.assertEqual(vernis["clearcoatNormalTexture"], mat["normalTexture"])
            self.assertEqual(vernis["clearcoatRoughnessTexture"], pbr["metallicRoughnessTexture"])
            liens = pbr["baseColorTexture"], pbr["metallicRoughnessTexture"], mat["normalTexture"]
            self.assertTrue(all(lien.get("texCoord", 0) == 0 for lien in liens))
            indices.add(tuple(lien["index"] for lien in liens))
        self.assertEqual(len(indices), 1)
        cartes = []
        for index in indices.pop():
            texture = g.doc["textures"][index]
            image = g.doc["images"][texture["source"]]
            self.assertEqual(image["mimeType"], "image/png")
            self.assertEqual(g.doc["samplers"][texture["sampler"]]["wrapS"], 10497)
            cartes.append(pixels(g.bloc(image["bufferView"])))
        self.verifier_cartes(cartes, 768)
        vues = set()
        for ni, pi, p, _, monde, _ in g.primitives():
            cle = g.node[ni]["mesh"], pi
            if p.get("material") not in peintes or cle in vues:
                continue
            vues.add(cle)
            uv = g.tableau(p["attributes"]["TEXCOORD_0"])
            self.assertTrue(np.isfinite(uv).all())
            np.testing.assert_allclose(uv, coords(monde, LONGUEURS[rame]), atol=1e-5, rtol=0)
        self.assertTrue(vues)

    def test_rames(self):
        for rame, famille in FAMILLES.items():
            with self.subTest(rame=rame):
                chemin = RACINE / "glb" / (rame + ".glb")
                if not chemin.is_file():
                    self.skipTest(f"{rame}.glb absent")
                self.verifier_rame(chemin, rame, famille)


if __name__ == "__main__":
    unittest.main()
