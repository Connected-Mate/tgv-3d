"""Depuis la collection, avec Node dans le PATH et Blender 5.2.

blender -b --factory-startup --disable-autoexec --offline-mode -t 1 --python-exit-code 1 --python tests/controle_prelevements.py
"""
from collections import Counter
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest

import bpy
import numpy as np
from mathutils import Vector

RACINE = Path.cwd()
sys.dont_write_bytecode = True
sys.path.insert(0, str(RACINE / "forge"))
from controle_collection import textures

CAS = ("atlantique-R01", "reseau-M2", "reseau-R02", "m-R03",
       "duplex-R04", "duplex-R03", "oceane-R08")
IMAGES = (0, 75, 150, 225, 300)
CATALOGUE = json.loads((RACINE / "vitrine/collection.json").read_text())
PORTES = json.loads((RACINE / "forge/ouvrants.json").read_text())


def prelever(rame, code, sortie):
    subprocess.run(["node", "forge/prelever.mjs", rame, code, sortie],
                   stdout=subprocess.DEVNULL, check=True)


def importer(fichier):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.fps = 25
    s.render.fps_base = 1
    resultat = bpy.ops.import_scene.gltf(filepath=str(fichier), import_pack_images=True,
                                         merge_vertices=False, import_shading='NORMALS', loglevel=40)
    assert resultat == {'FINISHED'}, fichier.name
    s.frame_set(0)
    return s


def verifier_roues(objets):
    # La table de roulement touche le sommet du rail. Le boudin descend plus bas.
    ecarts = []
    for o in objets:
        if not o.name.startswith("Essieu"):
            continue
        m = o.matrix_world
        inv = m.inverted()
        p = np.array([m @ v.co for v in o.data.vertices])
        # Sur les motrices, la frette porte le boudin, séparément de la jante.
        if p[:, 2].min() > -.01:
            continue
        x = .5 * (p[:, 0].min() + p[:, 0].max())
        for sens in (-1, 1):
            boudin = p[(p[:, 2] < -.0001) & (sens*p[:, 1] > 0)]
            assert abs(boudin[:, 2].min() + .026) < .0001 and abs(boudin[:, 1]).max() < .7175
            origine = inv @ Vector((x, sens*.7535, -.1))
            touche, point, _, _ = o.ray_cast(origine, inv.to_3x3() @ Vector((0, 0, 1)))
            assert touche, o.name
            ecarts.append(abs((m @ point).z))
    assert len(ecarts) == 8 and max(ecarts) < .0001, ecarts
    return max(ecarts)


def verifier_cycle(s, rame, code, origine):
    cibles = {}
    for d in PORTES:
        if d["rame"] != rame or code != f'R{d["voiture"]:02d}':
            continue
        cote, ouverture = ("G", 75) if d["cote"] == 1 else ("D", 225)
        porte = s.objects[f"Porte_{code}_{cote}"]
        marche = s.objects[f"Marche_{code}_{cote}"]
        revers = s.objects[f"Retour_{code}_{cote}"]
        repos = Vector((d["x"] - origine, -d["z"], d["bas"]))
        assert (porte.matrix_world.translation - repos).length < .00005
        assert revers.parent == porte
        cibles[porte] = cibles[revers] = ouverture, Vector((d["courseX"], -d["courseZ"], 0))
        cibles[marche] = ouverture, Vector((0, -.252*d["cote"], 0))
    assert len(cibles) == (0 if (rame, code) in {("duplex", "R04"), ("reseau", "M2")} else 6)
    repos = {o: o.matrix_world.copy() for o in s.objects}
    for image in IMAGES:
        s.frame_set(image)
        for o, initial in repos.items():
            attendu = initial.copy()
            if o in cibles and image == cibles[o][0]:
                attendu.translation += cibles[o][1]
            assert np.allclose(o.matrix_world, attendu, atol=.00005, rtol=0), (image, o.name)
    return len(cibles) // 3


def verifier_piece(dossier, ref):
    rame, code = ref.split("-")
    fichier = dossier / (ref + ".glb")
    prelever(rame, code, fichier)
    s = importer(fichier)
    spec = CATALOGUE[rame]
    caisse = spec["caisses"][int(code[1:])-1] if code.startswith("R") else None
    origine = caisse["x"] if caisse else spec["length"] - spec["power"]
    longueur = caisse["length"] if caisse else spec["power"]
    racine, = [o for o in s.objects if not o.parent]
    assert racine.name == code and abs(racine.location.x + origine) < .00005
    objets = [o for o in s.objects if o.type == "MESH"]
    coins = np.array([o.matrix_world @ Vector(v) for o in objets for v in o.bound_box])
    x, y, z = np.ptp(coins, axis=0)
    assert -2 <= coins[:, 0].min() <= .2 and -.2 <= coins[:, 0].max() - longueur <= 2
    assert 2.7 < y < 3.6 and 3.5 < z < 5.8, (x, y, z)
    ecart = verifier_roues(objets)
    portes = verifier_cycle(s, rame, code, origine)
    brut = fichier.read_bytes()
    taille, = struct.unpack_from("<I", brut, 12)
    doc = json.loads(brut[20:20+taille])
    assert len(s.objects) == len(doc["nodes"])
    assert all(o.material_slots for o in objets)
    mats = {slot.material for o in objets for slot in o.material_slots}
    assert len(mats) >= len(doc["materials"]) > 0 and all(m and m.node_tree for m in mats)
    textures(doc, brut[28+taille:])
    images = [im for im in bpy.data.images if im.source == "FILE"]
    assert images and all(im.packed_file and min(im.size) > 0 for im in images)
    print(f"{ref} · {x:.3f} × {y:.3f} × {z:.3f} m · écart maximal {ecart*1000:.5f} mm"
          f" · {portes} portes · {len(mats)} matériaux · {len(images)} images", flush=True)


def signature(fichier, translation=None):
    s = importer(fichier)
    if translation is not None:
        pivot, = [o for o in s.objects if not o.parent]
        x, y, z = translation
        pivot.location += Vector((x, -z, y))
    # Les noms et les indices locaux changent. Identifier chaque géométrie
    # par ses sommets et ses faces, et compter toutes ses instances en place.
    empreintes = {}
    for m in bpy.data.meshes:
        points = np.empty(3 * len(m.vertices), dtype=np.float32)
        indices = np.empty(len(m.loops), dtype=np.int32)
        m.vertices.foreach_get("co", points)
        m.loops.foreach_get("vertex_index", indices)
        h = hashlib.sha256(points)
        h.update(indices)
        empreintes[m] = h.digest()
    resultat = Counter()
    for image in IMAGES:
        s.frame_set(image)
        for o in s.objects:
            if o.type == "MESH":
                resultat[image, empreintes[o.data], tuple(v for ligne in o.matrix_world for v in ligne)] += 1
    return resultat


def verifier_serie(dossier):
    sortie = dossier / "serie"
    prelever("m", "serie", sortie)
    plan = json.loads((sortie / "assemblage.json").read_text())
    assert plan["rame"] == "m" and plan["unite"] == "m" and plan["verticale"] == "+Y"
    assert len(plan["elements"]) == 11
    reference = signature(RACINE / "glb/m.glb")
    observe = Counter()
    for e in plan["elements"]:
        observe.update(signature(sortie / e["fichier"], e["translation"]))
    assert reference and observe == reference, (sum((reference-observe).values()), sum((observe-reference).values()))
    print(f'TGV M · 11 pièces · {sum(reference.values())//len(IMAGES)} instances identiques aux 5 images')


class Prelevements(unittest.TestCase):
    def test_isoles(self):
        with tempfile.TemporaryDirectory(prefix="prelevements-") as dossier:
            for ref in CAS:
                with self.subTest(piece=ref):
                    verifier_piece(Path(dossier), ref)

    def test_serie(self):
        with tempfile.TemporaryDirectory(prefix="serie-") as dossier:
            verifier_serie(Path(dossier))


if __name__ == "__main__":
    if not bpy.app.background:
        raise RuntimeError("Ce test réinitialise la scène. Lancer Blender en arrière-plan.")
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(Prelevements)
    if not unittest.TextTestRunner().run(suite).wasSuccessful():
        raise AssertionError("Échec du contrôle des prélèvements")
