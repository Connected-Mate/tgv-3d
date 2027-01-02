"""Vérifier l’édition GitHub Pages sans la construire ni la publier."""

import json
from pathlib import Path
import sys
import unittest

RACINE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RACINE / "forge"))
import pages

REVISION = "ab12" * 10


class Pages(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.collection = json.loads((RACINE / "vitrine/collection.json").read_bytes())
        cls.noms = {p.name for p in RACINE.iterdir() if p.is_file()}
        for dossier in ("vitrine", "glb", "planches", "rames", "histoire", "historique", "usdz", "blender", "forge"):
            cls.noms.update(p.relative_to(RACINE).as_posix() for p in (RACINE / dossier).rglob("*")
                            if p.is_file() and not p.name.startswith("."))

    def test_structure(self):
        inclus = pages.choisir(self.noms, self.collection)
        locales, distantes = pages.gerer_vues(self.collection)
        planches = {n for n in self.noms if n.startswith("planches/")}
        self.assertEqual((len(locales), len(distantes)), (405, 715))
        self.assertEqual(locales | distantes, planches)
        suffixes = ("-mini.webp", "-motrice.webp", "-motrice-tel.webp", "-raccord.png")
        self.assertEqual(inclus & planches, {n for n in planches if n.endswith(suffixes)})
        modeles = {n for n in inclus if n.startswith("glb/") and n.endswith(".glb")}
        self.assertEqual(len(modeles), 43)
        apercus = {f"vitrine/studio/modeles/{rame}.glb" for rame in self.collection.keys() | {"patrick", "argent"}}
        self.assertEqual({n for n in inclus if n.endswith(".glb")} - modeles,
                         apercus | {"vitrine/studio/terrain/feuillu.glb"})
        self.assertEqual({n for n in inclus if n.startswith("forge/")}, {"forge/PHOTOGRAPHIES.md", "forge/BARS-ET-CABINES.md",
                                                                         "forge/HISTOIRE.md", "forge/BARS-HISTORIQUES.md"})
        self.assertEqual({n for n in inclus if n.startswith("historique/")}, {"historique/fichiers.json"})
        self.assertTrue(pages.archive.STUDIO <= inclus)
        self.assertEqual({n for n in inclus if n.startswith("vitrine/memoire/")},
                         pages.inventaire.MINIATURES | pages.inventaire.MINIATURES_BAR)
        self.assertFalse(inclus & (pages.inventaire.PHOTOS | pages.inventaire.PHOTOS_BAR | pages.inventaire.LUMIERE_BAR))
        self.assertTrue(pages.archive.VISITE_BAR <= inclus)
        self.assertEqual({n for n in inclus if n.endswith(".mp4")}, pages.archive.BOUCLES)
        self.assertLessEqual(sum((RACINE/n).stat().st_size for n in pages.archive.BOUCLES), 15_000_000)
        self.assertEqual(sum(n.endswith(".html") for n in inclus), 12)
        self.assertTrue(pages.archive.HISTOIRE <= inclus)
        self.assertTrue({"index.html", "sitemap.xml", "rames/catalogue.css",
                         "vitrine/collection.json", "vitrine/fichiers.json"} <= inclus)
        self.assertNotIn("rames/textes.json", inclus)
        self.assertFalse(any(n.startswith(("usdz/", "blender/")) for n in inclus))

    def test_fichier_absent(self):
        for nom in ("historique/argent.usdz", "historique/patrick.glb", "historique/fichiers.json",
                    "histoire/patrick/bar/index.html", "histoire/atlantique/bar/index.html",
                    "historique/patrick-bar.blend", "historique/argent-bar.usdz", "historique/lumiere/prairie.webp",
                    "historique/photos/patrick/bar-ensemble.webp", "vitrine/memoire/argent/bar-detail.webp",
                    "vitrine/visite-bar.css", "vitrine/visite-bar.mjs", "vitrine/lumiere-bar.mjs", "vitrine/parcours-bar.mjs",
                    "vitrine/miroir-bar.mjs", "vitrine/verre-bar.mjs", "vitrine/reglette-bar.mjs",
                    "vitrine/studio/modeles/argent.glb", "vitrine/studio/modeles/patrick.glb",
                    "planches/m-studio-fond-face-mini.webp", "planches/m-studio-fond-face-tel.webp",
                    "planches/m-studio-fond-motrice.webp", "rames/tgv-m/index.html", "sitemap.xml",
                    "glb/voie.glb", "forge/PHOTOGRAPHIES.md", "forge/BARS-ET-CABINES.md", "vitrine/studio/modeles/duplex.glb",
                    "vitrine/studio/terrain/feuillu.glb", "vitrine/studio/panoramas/foret.hdr",
                    "vitrine/studio/panoramas/alpes.webp", "vitrine/studio/affiches/trio-mobile.webp",
                    "vitrine/studio/boucles/paysage.mp4", "vitrine/studio/boucles/vertical.mp4"):
            with self.subTest(nom=nom):
                self.assertIn(nom, self.noms)
                with self.assertRaises(ValueError):
                    pages.choisir(self.noms - {nom}, self.collection)

    def test_fichier_prive(self):
        for nom in ("vitrine/studio/modeles/perso.glb", "vitrine/studio/affiches/perso.webp",
                    "historique/lumiere/source.hdr", "vitrine/memoire/patrick/bar-perso.webp",
                    "historique/photos/argent/bar-copie.webp", "histoire/atlantique/bar/copie.html",
                    "vitrine/studio/panoramas/source.hdr", "vitrine/studio/.DS_Store", "glb/perso.glb",
                    "vitrine/studio/boucles/brouillon.mp4", "vitrine/studio/boucles/perso.mp4"):
            with self.subTest(nom=nom), self.assertRaises(ValueError):
                pages.choisir(self.noms | {nom}, self.collection)

    def test_catalogue_incomplet_ou_en_double(self):
        rame = self.collection["m"]
        vues = rame["images"]
        for images in (vues[:-1], vues[:-1] + vues[:1]):
            with self.subTest(nombre=len(images)), self.assertRaises(ValueError):
                pages.gerer_vues({**self.collection, "m": {**rame, "images": images}})

    def test_accueil(self):
        source = (RACINE / "index.html").read_text(encoding="utf-8")
        html = pages.adapter_html("index.html", source, REVISION)
        self.assertEqual(html.count(f'data-revision="{REVISION}"'), 1)
        with self.assertRaises(ValueError):
            pages.adapter_html("index.html", html, REVISION)
        with self.assertRaises(ValueError):
            pages.adapter_html("index.html", source, "main")

    def test_tirages_et_modeles_historiques(self):
        for chemin, rame in (("patrick", "patrick"), ("atlantique", "argent")):
            nom = f"histoire/{chemin}/index.html"
            source = (RACINE / nom).read_text(encoding="utf-8")
            html = pages.adapter_html(nom, source, REVISION)
            with self.subTest(rame=rame):
                self.assertIn(f'<link rel="canonical" href="{pages.fiches.SITE}histoire/{chemin}/">', html)
                self.assertIn(pages.fiches.CREDIT, html)
                for ext in ("blend", "glb", "usdz"):
                    fichier = f"historique/{rame}.{ext}"
                    url = f"{pages.ORIGINE}{REVISION}/{fichier}"
                    self.assertIn(f'href="../../{fichier}" download', source)
                    self.assertIn(f'href="{url}" target="_blank" rel="noopener"', html)
                    self.assertIn(f'"contentUrl":"{url}"', html)
                for vue in pages.inventaire.PRISES:
                    self.assertIn(f'src="../../vitrine/memoire/{rame}/{vue}.webp"', html)
                    self.assertIn(f'href="{pages.ORIGINE}{REVISION}/historique/photos/{rame}/{vue}.webp"', html)
                self.assertNotIn('href="../../historique/', html)
                with self.assertRaises(ValueError):
                    pages.adapter_html(nom, source.replace("avant.webp", "avant.jpg"), REVISION)

    def test_liens_des_bars(self):
        for chemin, rame in (("patrick", "patrick"), ("atlantique", "argent")):
            nom = f"histoire/{chemin}/bar/index.html"
            modeles = [f"historique/{rame}-bar.{ext}" for ext in ("blend", "glb", "usdz")]
            photos = [f"historique/photos/{rame}/bar-{vue}.webp"
                      for vue in ("ensemble", "kiosque", "office", "repas", "detail")]
            liens = [f'<a href="../../../{f}" download>Voir</a>' for f in modeles + photos]
            source = '<html lang="fr">' + "".join(liens) + "</html>"
            html = pages.adapter_html(nom, source, REVISION)
            self.assertIn(f'<html lang="fr" data-revision="{REVISION}">', html)
            for fichier in modeles + photos:
                self.assertIn(f'href="{pages.ORIGINE}{REVISION}/{fichier}" target="_blank" rel="noopener"', html)
            self.assertNotIn('href="../../../historique/', html)
            erreurs = (html, source.replace(liens[0], ""), source.replace(liens[-1], liens[1]),
                       source.replace(rame + "-bar.blend", rame + ".blend"),
                       source.replace("bar-repas.webp", "bar-inconnu.webp"), source + liens[0],
                       source + liens[-1].replace(" download", ""),
                       source.replace(" download", ""))
            for numero, faux in enumerate(erreurs):
                with self.subTest(rame=rame, erreur=numero), self.assertRaises(ValueError):
                    pages.adapter_html(nom, faux, REVISION)

    def test_les_deux_collections_restent_distinctes(self):
        html = (RACINE / "rames/index.html").read_text(encoding="utf-8")
        self.assertIn("Collection INOUI", html)
        self.assertEqual(html.count('<a class="carte"'), 5)
        self.assertIn('href="../histoire/"', html)
        self.assertNotIn("rejoindra la collection", html)

    def test_liens_des_fiches(self):
        for rame in self.collection:
            with self.subTest(rame=rame):
                nom = f"rames/tgv-{rame}/index.html"
                source = (RACINE / nom).read_text(encoding="utf-8")
                html = pages.adapter_html(nom, source, REVISION)
                self.assertIn(f'href="../../glb/{rame}.glb" download', html)
                for fichier in (f"usdz/{rame}.usdz", f"blender/{rame}.blend"):
                    url = f"{pages.ORIGINE}{REVISION}/{fichier}"
                    self.assertIn(f'href="{url}" target="_blank" rel="noopener"', html)
                    self.assertIn(f'"contentUrl":"{url}"', html)
                sans_usdz = source.replace(f'href="../../usdz/{rame}.usdz" download', "")
                with self.assertRaises(ValueError):
                    pages.adapter_html(nom, sans_usdz, REVISION)


if __name__ == "__main__":
    unittest.main()
