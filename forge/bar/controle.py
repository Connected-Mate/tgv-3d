"""Vérifier après réouverture les deux voitures-bars autonomes et leurs cadrages.

À lancer dans Blender en arrière-plan avec --factory-startup --disable-autoexec.
Après --, donner les chemins des fichiers .blend et éventuellement --apercus DOSSIER_NEUF.
"""

import argparse
import math
import os
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from bar.prises import PRISES, RATIOS  # noqa: E402
from controle_collection import portable  # noqa: E402


def verifier(fichier, sortie):
    ident = fichier.stem.removesuffix("-bar")
    assert ident in PRISES, fichier.name
    portable(fichier)
    etat = bpy.ops.wm.open_mainfile(filepath=str(fichier.resolve()), load_ui=True, use_scripts=False)
    assert etat == {"FINISHED"}
    scene = bpy.context.scene
    assert len(bpy.data.scenes) == 1 and scene.unit_settings.system == "METRIC"
    assert scene.render.engine == "CYCLES" and scene.world and scene.world.node_tree
    assert not bpy.data.libraries and all(p.startswith("//") for p in bpy.utils.blend_paths())
    sources = [im for im in bpy.data.images if im.users and im.source in ("FILE", "GENERATED")]
    assert len(sources) >= 3
    assert all(
        im.filepath.startswith("//")
        and min(im.size) > 0
        and im.packed_file
        and im.packed_file.size > 0
        and all(v.filepath == im.filepath for v in im.packed_files)
        for im in sources
    )
    assert len([im for im in sources if im.file_format == "HDR" and tuple(im.size) == (4096, 2048)]) == 1
    assert len(bpy.data.cameras) == len(PRISES[ident]) and scene.camera.name == "ensemble"
    assert not [
        a
        for e in bpy.data.screens
        for a in e.areas
        if a.type == "VIEW_3D"
        and (a.spaces.active.region_3d.view_perspective != "CAMERA" or a.spaces.active.overlay.show_overlays)
    ]
    objets = [q for q in scene.objects if q.type == "MESH"]
    assert len(objets) >= (700 if ident == "patrick" else 1100)
    assert all(o.data.materials and all(o.data.materials) for o in objets)
    assert sum(o.type == "LIGHT" for o in scene.objects) >= 10
    for cle, (origine, cible, focale, net, f) in PRISES[ident].items():
        camera = scene.objects[cle]
        assert camera.type == "CAMERA" and (camera.location - Vector(origine)).length < 0.00001
        orientation = camera.rotation_euler.to_matrix() @ Vector((0, 0, -1))
        assert orientation.dot((Vector(cible) - Vector(origine)).normalized()) > 0.999999
        assert math.isclose(camera.data.lens, focale, abs_tol=0.00001)
        assert camera.data.dof.use_dof
        assert math.isclose(camera.data.dof.focus_distance, net, abs_tol=0.00001)
        assert math.isclose(camera.data.dof.aperture_fstop, f, abs_tol=0.00001)
    print(
        f"{fichier.name} · {len(objets)} maillages · {len(sources)} images incorporées · cinq cadrages validés",
        flush=True,
    )
    if sortie:
        scene.render.threads_mode = "FIXED"
        scene.render.threads = 2
        scene.render.resolution_x = 720
        scene.render.resolution_y = round(720 / RATIOS[ident]["ensemble"])
        scene.cycles.device = "CPU"
        scene.cycles.samples = 6
        scene.cycles.adaptive_min_samples = 0
        scene.render.filepath = str(sortie / (ident + "-ensemble.png"))
        assert bpy.ops.render.render(write_still=True) == {"FINISHED"}


def main():
    if not bpy.app.background or bpy.data.filepath:
        raise RuntimeError("Utiliser une session Blender vierge en mode arrière-plan")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scenes", nargs="+", type=Path)
    parser.add_argument("--apercus", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    if args.apercus:
        args.apercus = args.apercus.absolute()
        args.apercus.mkdir(mode=0o700, exist_ok=False)
    for f in args.scenes:
        verifier(f, args.apercus)


if __name__ == "__main__":
    os.umask(0o077)
    main()
