"""Lancer python3 -B tests/test_archive.py depuis la racine."""

import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "forge"))
import archive
import inventaire


class Archive(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.racine = Path(tmp.name).resolve() / "source"
        self.zip = self.racine.parent / "test.zip"
        seuil = patch.object(inventaire, "SEUIL", 100)
        seuil.start()
        self.addCleanup(seuil.stop)
        for nom in archive.REQUIS | archive.PUBLICATION | archive.PAGES | {"forge/pages.py", "forge/fiches.py"}:
            self.ajouter(nom)
        self.catalogue = {}
        for rame in ("m", "oceane", "duplex", "reseau", "atlantique"):
            images = []
            for i in range(74):
                cle = f"vue-{i}" if i else "motrice"
                nom = f"{rame}-studio-fond-{cle}"
                images.append({"file": nom, "amb": "fond", "cle": cle})
                for variante in ("", "-tel", "-mini"):
                    self.ajouter(f"planches/{nom}{variante}.webp")
            self.catalogue[rame] = {"id": rame, "images": images}
            self.ajouter(f"planches/{rame}-longueur.webp")
            self.ajouter(f"planches/{rame}-raccord.png")
        self.ajouter(archive.CATALOGUE, json.dumps(self.catalogue).encode())
        for dossier, ext in (("glb", ".glb"), ("usdz", ".usdz"), ("blender", ".blend")):
            for i in range(inventaire.ATTENDUS[ext] - int(ext == ".usdz")):
                self.ajouter(f"{dossier}/{i}{ext}")
        self.ajouter(archive.FLOTTE, b"x" * 101)
        self.arbre = {}
        self.actualiser_manifeste()
        for p in self.racine.rglob("*"):
            nom = p.relative_to(self.racine).as_posix()
            if p.is_file() and nom != archive.FLOTTE:
                self.indexer(nom)

        def reponse(_, *args):
            if args[0] == "ls-tree":
                return b"".join(self.arbre.values())
            return {"--show-toplevel": bytes(self.racine), "HEAD": b"a" * 40}[args[-1]]

        faux_git = patch.object(archive, "git", side_effect=reponse)
        faux_git.start()
        self.addCleanup(faux_git.stop)

    def ajouter(self, nom, data=b"abc"):
        p = self.racine / nom
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)

    def indexer(self, nom):
        data = (self.racine / nom).read_bytes()
        oid = hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest()
        self.arbre[nom] = f"100644 blob {oid}\t{nom}\0".encode()

    def actualiser_manifeste(self):
        donnees = {k: inventaire.empreinte(v) for k, v in inventaire.recenser(self.racine).items()}
        self.ajouter(archive.MANIFESTE, inventaire.encoder(donnees))
        self.indexer(archive.MANIFESTE)
        anciens = {k: inventaire.empreinte(self.racine / k) for k in inventaire.HISTORIQUE}
        self.ajouter(inventaire.INDEX_HISTORIQUE, inventaire.encoder(anciens))
        self.indexer(inventaire.INDEX_HISTORIQUE)

    def retirer(self, noms):
        for nom in noms:
            del self.arbre[nom]
            (self.racine / nom).unlink()

    def test_albums(self):
        self.assertEqual(set(inventaire.reperer_anciennes(self.racine)), inventaire.HISTORIQUE)
        self.assertEqual(len(inventaire.PHOTOS), 16)
        self.assertEqual(len(inventaire.MINIATURES), 16)
        a = "historique/photos/patrick/source.jpg"
        self.ajouter(a)
        with self.assertRaisesRegex(ValueError, "Tirage historique inattendu"):
            inventaire.reperer_anciennes(self.racine)
        (self.racine / a).unlink()
        q = "historique/photos/patrick/raccord.webp"
        self.retirer([q])
        with self.assertRaises(ValueError):
            archive.plan(self.racine)
        (self.racine / q).symlink_to("face.webp")
        with self.assertRaisesRegex(ValueError, "Tirage historique inattendu"):
            inventaire.reperer_anciennes(self.racine)
        with self.assertRaises(ValueError):
            archive.autoriser("vitrine/memoire/patrick/brouillon.webp")

    def test_bars(self):
        vues = ("ensemble", "kiosque", "office", "repas", "detail")
        fichiers = {f"{code}/bar-{vue}.webp" for code in ("patrick", "argent") for vue in vues}
        self.assertEqual(inventaire.PHOTOS_BAR, {"historique/photos/" + n for n in fichiers})
        self.assertEqual(inventaire.MINIATURES_BAR, {"vitrine/memoire/" + n for n in fichiers})
        self.assertEqual(inventaire.LUMIERE_BAR, {
            "historique/lumiere/prairie.webp", "historique/lumiere/argent-carte.webp",
            "historique/lumiere/patrick-carte.webp", "historique/lumiere/argent-reflet.hdr",
            "historique/lumiere/patrick-reflet.hdr",
        })
        for nom in ("historique/lumiere/argent-reflet.webp", "historique/photos/argent/bar-menu.webp",
                    "historique/lumiere/cache/plan.hdr", "historique/patrick-bar.blend1"):
            with self.subTest(nom=nom):
                fichier = self.racine / nom
                self.ajouter(nom)
                with self.assertRaises(ValueError):
                    inventaire.reperer_anciennes(self.racine)
                with self.assertRaises(ValueError):
                    archive.autoriser(nom)
                fichier.unlink()
                if fichier.parent.name == "cache":
                    fichier.parent.rmdir()
        for nom in ("historique/lumiere/argent-reflet.hdr", "historique/lumiere",
                    "historique/photos/patrick/bar-detail.webp", "historique/argent-bar.glb"):
            with self.subTest(lien=nom):
                chemin = self.racine / nom
                hors_depot = self.racine.parent / chemin.name
                chemin.rename(hors_depot)
                chemin.symlink_to(hors_depot)
                with self.assertRaises(ValueError):
                    inventaire.reperer_anciennes(self.racine)
                chemin.unlink()
                hors_depot.rename(chemin)

    def test_zip(self):
        self.ajouter(".env")
        self.ajouter("planches/.DS_Store")
        archive.construire(self.racine, self.zip)
        with zipfile.ZipFile(self.zip) as z:
            self.assertIsNone(z.testzip())
            self.assertTrue(all(k.startswith(archive.PREFIXE) and "/." not in k for k in z.namelist()))
            self.assertEqual(z.read(archive.PREFIXE + archive.FLOTTE), b"x" * 101)
            self.assertEqual(z.getinfo(archive.PREFIXE + "glb/0.glb").compress_type, zipfile.ZIP_DEFLATED)
            self.assertEqual(sum("/planches/" in nom for nom in z.namelist()), 1120)
            for dossier in ("historique/photos", "vitrine/memoire"):
                self.assertEqual(sum("/" + dossier + "/" in nom for nom in z.namelist()), 26)
            self.assertEqual({nom.removeprefix(archive.PREFIXE) for nom in z.namelist() if nom.endswith(".mp4")},
                             archive.BOUCLES | archive.FILMS)
        with self.assertRaises(FileExistsError):
            archive.construire(self.racine, self.zip)

    def test_sans_film(self):
        self.retirer(archive.CINEMA)
        self.actualiser_manifeste()
        with self.assertRaisesRegex(ValueError, "films/flotte.mp4"):
            archive.plan(self.racine)
        archive.construire(self.racine, self.zip, sans_film=True)
        with zipfile.ZipFile(self.zip) as z:
            noms = {k.removeprefix(archive.PREFIXE) for k in z.namelist()}
            self.assertEqual(sum(bool(inventaire.ACTIF.fullmatch(k)) for k in noms), 100)
            self.assertEqual(sum(k.startswith("glb/") for k in noms), 43)
            self.assertEqual(sum(k.endswith(".glb") for k in noms), 55)
            self.assertTrue(inventaire.HISTORIQUE <= noms)
            self.assertTrue(inventaire.LUMIERE_BAR | inventaire.PHOTOS_BAR | inventaire.MINIATURES_BAR <= noms)
            self.assertTrue(archive.STUDIO <= noms)
            self.assertEqual({nom for nom in noms if nom.endswith(".mp4")}, archive.BOUCLES)
            self.assertFalse(any(k.startswith("films/") for k in noms))
            self.assertEqual(sum(k.startswith("planches/") for k in noms), 1120)
            self.assertTrue(archive.PUBLICATION | archive.PAGES | archive.RACINE <= noms)
            self.assertEqual(sum(k.startswith("rames/") and k.endswith(".html") for k in noms), 6)
        self.ajouter("glb/0.glb", b"xyz")
        self.indexer("glb/0.glb")
        with self.assertRaisesRegex(ValueError, "Manifeste périmé"):
            archive.construire(self.racine, sans_film=True)

    def test_sans_film_reste_strict(self):
        with self.assertRaisesRegex(ValueError, "affiche"):
            archive.plan(self.racine, sans_film=True)
        self.retirer(archive.FILMS)
        with self.assertRaisesRegex(ValueError, "affiche"):
            archive.plan(self.racine, sans_film=True)
        self.retirer(archive.CINEMA - archive.FILMS)
        with self.assertRaisesRegex(ValueError, "aucun film"):
            archive.plan(self.racine, sans_film=True)
        self.actualiser_manifeste()
        self.ajouter("films/flotte.mp4")
        with self.assertRaisesRegex(ValueError, "diffèrent"):
            archive.plan(self.racine, sans_film=True)
        (self.racine / "films/flotte.mp4").unlink()
        self.retirer({"glb/0.glb"})
        self.actualiser_manifeste()
        with self.assertRaisesRegex(ValueError, "100 modèles"):
            archive.plan(self.racine, sans_film=True)

    def test_absent_de_head_meme_si_present_sur_disque(self):
        for nom in ("vitrine/collection.json", "planches/m-studio-fond-motrice.webp",
                    "planches/atlantique-studio-fond-vue-73-tel.webp",
                    "planches/reseau-studio-fond-vue-1-mini.webp",
                    "planches/oceane-raccord.png", "planches/duplex-longueur.webp",
                    "rames/tgv-m/index.html", "rames/catalogue.css",
                    "histoire/patrick/bar/index.html", "histoire/atlantique/bar/index.html",
                    "historique/argent-bar.glb", "historique/photos/patrick/bar-kiosque.webp",
                    "vitrine/memoire/argent/bar-office.webp", "historique/lumiere/prairie.webp",
                    "forge/bar/studio.py", "forge/visites.py", "vitrine/visite-bar.css",
                    "vitrine/visite-bar.mjs", "vitrine/lumiere-bar.mjs", "vitrine/parcours-bar.mjs",
                    "vitrine/miroir-bar.mjs", "vitrine/verre-bar.mjs", "vitrine/reglette-bar.mjs",
                    "vitrine/studio/modeles/m.glb", "vitrine/studio/terrain/feuillu.glb",
                    "vitrine/studio/terrain/chemin-n.webp", "vitrine/studio/terrain/lisiere.mjs",
                    "vitrine/studio/panoramas/alpes.hdr",
                    "vitrine/studio/affiches/foret.webp", "vitrine/studio/affiches/trio.webp",
                    "films/flotte.jpg", "films/flotte-mobile.jpg",
                    "films/flotte.mp4", "films/flotte-mobile.mp4"):
            with self.subTest(nom=nom):
                entree = self.arbre.pop(nom)
                try:
                    with self.assertRaisesRegex(ValueError, nom):
                        archive.plan(self.racine)
                finally:
                    self.arbre[nom] = entree

    def test_catalogue(self):
        images = self.catalogue["reseau"]["images"]
        for liste, motif in ((images[:42], "74 vues"), (images[:-1] + images[:1], "double"),
                             (images[:-1] + [self.catalogue["m"]["images"][1]], "Référence")):
            with self.subTest(motif=motif):
                self.catalogue["reseau"]["images"] = liste
                self.ajouter(archive.CATALOGUE, json.dumps(self.catalogue).encode())
                with self.assertRaisesRegex(ValueError, motif):
                    archive.plan(self.racine)
        self.retirer(archive.CINEMA)
        self.catalogue["reseau"]["images"] = images[:42]
        self.ajouter(archive.CATALOGUE, json.dumps(self.catalogue).encode())
        with self.assertRaisesRegex(ValueError, "74 vues"):
            archive.plan(self.racine, sans_film=True)

    def test_film_perime(self):
        nom = "films/flotte-mobile.mp4"
        self.ajouter(nom, b"xyz")
        self.indexer(nom)
        with self.assertRaisesRegex(ValueError, "Manifeste périmé pour " + nom):
            archive.construire(self.racine, self.zip)
        self.assertFalse(self.zip.exists())

    def test_refus(self):
        for nom in ("forge/notes.txt", "tests/.env", "forge/secret.json", "../f", "vitrine/../f.js",
                    "vitrine/perso.glb", "vitrine/studio/modeles/perso.glb", "vitrine/studio/terrain/m.glb",
                    "vitrine/studio/terrain/photo.webp", "vitrine/studio/affiches/brouillon.webp",
                    "rames/tgv-autre/index.html", "rames/.DS_Store", "rames/._index.html",
                    "__MACOSX/README.md", "notes.md"):
            with self.assertRaises(ValueError):
                archive.autoriser(nom)
        for nom, data, motif in (("README.md", b"/Users/" + b"test/doc", "local"),
                                 ("vitrine/studio/modeles/m.glb", b"/Users/" + b"test/doc", "local"),
                                 ("README.md", b"xyz", "HEAD"),
                                 (archive.FLOTTE, b"y" * 101, "Manifeste")):
            p = self.racine / nom
            avant = p.read_bytes()
            p.write_bytes(data)
            with self.assertRaisesRegex(ValueError, motif):
                archive.construire(self.racine, self.zip)
            self.assertFalse(self.zip.exists())
            p.write_bytes(avant)
        (self.racine / "README.md").unlink()
        (self.racine / "README.md").symlink_to("index.html")
        with self.assertRaisesRegex(ValueError, "lié"):
            archive.construire(self.racine, self.zip)


if __name__ == "__main__":
    unittest.main()
