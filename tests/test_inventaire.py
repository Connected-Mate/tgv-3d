"""Depuis la racine, lancer python3 tests/test_inventaire.py."""

import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


SOURCE = Path(__file__).resolve().parents[1] / "forge/inventaire.py"


class Inventaire(unittest.TestCase):
    def setUp(self):
        dossier = tempfile.TemporaryDirectory()
        self.addCleanup(dossier.cleanup)
        self.racine = Path(dossier.name)
        self.script = self.racine / "forge/inventaire.py"
        self.script.parent.mkdir()
        shutil.copyfile(SOURCE, self.script)
        self.manifeste = self.racine / "vitrine/fichiers.json"

    def ajouter(self, nom, contenu=b"abc"):
        path = self.racine / nom
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(contenu)
        return path

    def lancer(self, *args, succes=True):
        resultat = subprocess.run(
            [sys.executable, "-B", str(self.script), *args],
            cwd=self.script.parent, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        )
        self.assertEqual(resultat.returncode == 0, succes, resultat.stderr)
        self.assertNotIn(b"Traceback", resultat.stderr)
        return resultat.stderr

    def lire(self):
        return json.loads(self.manifeste.read_bytes())

    def test_collection_complete(self):
        for dossier, suffixe, nombre in [
            ("glb", "glb", 43), ("usdz", "usdz", 44),
            ("blender", "blend", 8), ("blender/studio", "blend", 5),
        ]:
            for i in range(nombre):
                self.ajouter(f"{dossier}/{i}.{suffixe}")
        self.ajouter("films/flotte.mp4")
        self.ajouter("films/flotte-mobile.mp4")
        self.lancer()
        self.assertEqual(len(self.lire()), 102)
        self.lancer("--verifier")
        self.ajouter("glb/extra.glb")
        self.lancer(succes=False)
        self.assertEqual(len(self.lire()), 102)

    def test_selection_format_et_stabilite(self):
        for nom in ["blender/studio/m.blend1", "films/test.mp4", "glb/archive/x.glb",
                    "usdz/._copie.usdz", "planches/m.webp", "glb/autre.blend"]:
            self.ajouter(nom)
        self.ajouter("blender/studio/m.blend")
        self.lancer(succes=False)
        self.assertFalse(self.manifeste.exists())
        self.lancer("--partiel")
        self.assertEqual(self.lire(), {"blender/studio/m.blend": {
            "sha256": hashlib.sha256(b"abc").hexdigest(), "octets": 3, "publication": False,
        }})
        original = self.manifeste.read_bytes()
        self.lancer("--partiel")
        self.lancer("--verifier", succes=False)
        self.lancer("--partiel", "--verifier")
        self.assertEqual(original, self.manifeste.read_bytes())

    def test_maquettes_historiques_et_bars(self):
        modeles = {f"historique/{id}{suffixe}.{ext}" for id in ("patrick", "argent")
                   for suffixe in ("", "-bar") for ext in ("glb", "usdz", "blend")}
        for nom in modeles:
            self.ajouter(nom)
        self.ajouter("historique/photos/patrick/bar.webp")
        self.ajouter("historique/photos/patrick/bar-ensemble.webp")
        self.ajouter("historique/lumiere/patrick-reflet.hdr")
        self.lancer("--historique")
        index = self.racine / "historique/fichiers.json"
        original = index.read_bytes()
        self.assertEqual(set(json.loads(original)), modeles)
        self.lancer("--historique", "--verifier")
        self.ajouter("historique/argent-bar.usdz", b"xyz")
        self.lancer("--historique", "--verifier", succes=False)
        (self.racine / "historique/patrick-bar.blend").unlink()
        self.lancer("--historique", succes=False)
        self.assertEqual(index.read_bytes(), original)

    def test_differences(self):
        fichier = self.ajouter("glb/m.glb")
        self.lancer("--partiel")
        original = self.manifeste.read_bytes()
        for contenu in (b"xyz", b"abcd"):
            fichier.write_bytes(contenu)
            self.lancer("--partiel", "--verifier", succes=False)
        fichier.unlink()
        self.lancer("--partiel", "--verifier", "--sans-publication", succes=False)
        fichier.write_bytes(b"abc")
        self.ajouter("usdz/m.usdz")
        self.lancer("--partiel", "--verifier", succes=False)
        self.assertEqual(original, self.manifeste.read_bytes())

    def test_seuil_et_absence_facultative(self):
        limite = 100 * 1024 * 1024
        fichier = self.ajouter("usdz/flotte.usdz")
        for taille in (limite - 1, limite, limite + 1):
            with fichier.open("wb") as flux:
                flux.truncate(taille)
            self.lancer("--partiel")
            ligne = self.lire()["usdz/flotte.usdz"]
            self.assertEqual(ligne["octets"], taille)
            self.assertIs(ligne["publication"], taille > limite)
        fichier.write_bytes(b"xyz")
        self.lancer("--partiel", "--verifier", "--sans-publication", succes=False)
        fichier.unlink()
        self.lancer("--partiel", "--verifier", succes=False)
        self.lancer("--partiel", "--verifier", "--sans-publication")
        self.lancer("--partiel", "--sans-publication", succes=False)

    def test_atelier_duplex_dans_le_depot(self):
        # La v1.5 a un fichier Blender entre 99 et 100 Mio.
        nom = "blender/studio/duplex.blend"
        with self.ajouter(nom).open("wb") as flux:
            flux.truncate(103_929_555)
        self.lancer("--partiel")
        self.assertFalse(self.lire()[nom]["publication"])
        (self.racine / nom).unlink()
        self.lancer("--partiel", "--verifier", "--sans-publication", succes=False)

    def test_manifeste_invalide(self):
        fichier = self.ajouter("glb/m.glb")
        self.lancer("--partiel")
        ligne = self.lire()["glb/m.glb"]
        fichier.unlink()
        for modification in ({"publication": True}, {"sha256": "x"}, {"octets": True}):
            donnees = {"glb/m.glb": dict(ligne, **modification)}
            self.manifeste.write_bytes((json.dumps(donnees, sort_keys=True, indent=2) + "\n").encode())
            self.lancer("--partiel", "--verifier", "--sans-publication", succes=False)
        for brut in (b"{", b'{"a":1,"a":2}', b"[]"):
            self.manifeste.write_bytes(brut)
            self.lancer("--partiel", "--verifier", succes=False)

    def test_vide_et_lien_symbolique(self):
        source = self.ajouter("glb/m.glb", b"")
        self.lancer("--partiel", succes=False)
        source.write_bytes(b"abc")
        try:
            source.with_name("copie.glb").symlink_to(source)
        except (NotImplementedError, OSError):
            self.skipTest("Liens symboliques indisponibles")
        self.lancer("--partiel", succes=False)


if __name__ == "__main__":
    unittest.main()
