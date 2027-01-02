"""Mise en scène des deux voitures-bars depuis Blender en tâche de fond."""

import argparse
import json
import os
import sys
from math import radians
from pathlib import Path

import bpy
from mathutils import Vector

ICI = Path(__file__).absolute().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(ICI))
from atelier import lier, ouvrir, rayon  # noqa: E402

from prises import PRISES, RATIOS  # noqa: E402


def configuration():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("rame", choices=PRISES)
    cli.add_argument("destination", type=Path)
    cli.add_argument("--prise", default="ensemble", choices=(*PRISES["patrick"], "toutes"))
    cli.add_argument("--largeur", type=int, default=1200)
    cli.add_argument("--ratio", type=float)
    cli.add_argument("--samples", type=int, default=32)
    cli.add_argument("--exposition", type=float, default=0.05)
    cli.add_argument("--soleil", type=float)
    cli.add_argument("--hdr", type=Path, default=Path("steinbach_field_4k.hdr"))
    cli.add_argument("--version", choices=("rendu", "lecture"), default="rendu")
    cli.add_argument("--gpu", action="store_true")
    cli.add_argument("--camera", type=float, nargs=9)
    cli.add_argument("--sauver", action="store_true")
    cli.add_argument("--sans-rendu", action="store_true")
    cli.add_argument("--glb", action="store_true")
    cli.add_argument("--atlas", type=int, default=0)
    cli.add_argument("--empreinte", type=Path)
    cli.add_argument("--reflet", action="store_true")
    a = cli.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    if a.soleil is None:
        a.soleil = 147.0 if a.rame == "patrick" else 122.0
    a.destination = a.destination.expanduser().absolute()
    if a.destination.exists() or a.destination.is_symlink():
        cli.error("Choisir un nouveau répertoire")
    if a.camera and a.prise == "toutes":
        cli.error("Une seule caméra pour le réglage manuel")
    if not bpy.app.background or bpy.data.filepath:
        cli.error("Lancer Blender vierge en mode arrière-plan")
    if min(a.samples, a.largeur) <= 0 or (a.ratio is not None and a.ratio <= 0):
        cli.error("Mesure invalide")
    if a.glb and a.version != "lecture":
        cli.error("--glb nécessite --version lecture")
    if a.version == "lecture" and (a.sauver or a.empreinte or a.reflet):
        cli.error("Ces actions nécessitent la version de rendu")
    if a.atlas and (not a.glb or a.atlas % 8 or a.atlas < 2048):
        cli.error("Pour l'atlas, choisir un multiple de 8 à partir de 2048 et activer --glb")
    if not a.hdr.is_file() and a.version == "rendu":
        cli.error("Préciser l’éclairage extérieur avec --hdr")
    a.destination.mkdir(mode=0o700)
    return a


def jour(scene, a):
    monde = bpy.data.worlds.new("Campagne · Steinbach Field · Adrian Kubasa · Poly Haven · CC0")
    if bpy.app.version < (5, 0, 0):
        monde.use_nodes = True
    nd = monde.node_tree.nodes
    relier = monde.node_tree.links.new
    hdr = nd.new("ShaderNodeTexEnvironment")
    hdr.image = bpy.data.images.load(str(a.hdr.resolve(strict=True)))
    hdr.image.pack()
    hdr.location = (-550, 0)
    origine = nd.new("ShaderNodeTexCoord")
    origine.location = (-1150, 0)
    rotation = nd.new("ShaderNodeMapping")
    rotation.location = (-900, 0)
    rotation.inputs["Rotation"].default_value[2] = radians(a.soleil)
    relier(origine.outputs["Generated"], rotation.inputs[0])
    relier(rotation.outputs["Vector"], hdr.inputs[0])
    base = nd.get("Background")
    base.inputs["Strength"].default_value = 2.84 if a.rame == "patrick" else 1.70
    relier(hdr.outputs["Color"], base.inputs[0])
    scene.world = monde
    # Un matin de fin d’été. Le vitrage laisse passer la tache solaire.
    if a.version == "rendu":
        soleil = bpy.data.lights.new("Soleil · lumière rasante", "SUN")
        soleil.color = (1.0, 0.924, 0.81)
        soleil.energy = 7.97 if a.rame == "argent" else 2.19
        soleil.angle = radians(1.62)
        sens = Vector((1.54, 1.0, -0.497) if a.rame == "argent" else (-0.55, 1.0, -0.55)).normalized()
        lier("Soleil", soleil).rotation_euler = sens.to_track_quat("-Z", "Y").to_euler()


def chambre(scene, nom, options):
    source, vers, lentille, distance, ouverture = options
    data = bpy.data.cameras.new(nom)
    data.lens = lentille
    data.sensor_fit = "HORIZONTAL"
    data.sensor_width = 36.0
    data.clip_start = 0.018
    data.clip_end = 370.0
    data.dof.use_dof = True
    data.dof.focus_distance = distance
    data.dof.aperture_fstop = ouverture
    data.dof.aperture_blades = 9
    camera = lier(nom, data, source)
    camera.rotation_euler = (Vector(vers) - Vector(source)).to_track_quat("-Z", "Y").to_euler()
    return camera


def enregistrement(scene, a):
    """Cadrage d’ouverture et chemins relatifs, y compris les ressources incorporées."""
    nom = a.rame + "-bar.blend"
    legende = (
        "TGV Sud-Est · Patrick · 1981" if a.rame == "patrick" else "TGV Atlantique · Gris et bleu · 1989"
    )
    texte = bpy.data.texts.new("TGV 3D · Lisez-moi")
    texte.write(
        legende + "\n\n"
        "Voiture 4 · bar et office. Repère local en mètres, X vers la voiture 5, Z vertical.\n"
        "Sélectionnez une caméra dans « Prises de vue », puis utilisez Ctrl + Pavé numérique 0.\n"
        "La scène ouvre la vue d’ensemble. F12 lance un rendu Cycles.\n"
        "Toutes les images sont incorporées. Les éléments du service sont séparés du mobilier.\n\n"
        "TGV 3D · https://github.com/Connected-Mate/tgv-3d · CC BY 4.0\n"
        "Projet et dépôt indépendants, sans affiliation avec le groupe SNCF.\n"
        "Interprétation d’après une photographie de Michel Henri. Cotes estimées.\n"
        "Le mobilier hors champ, les menus et les produits ont été interprétés.\n"
        "Les marques et les références conservent leurs droits propres.\n"
        "Paysage et lumière du jour · Steinbach Field · Adrian Kubasa · Poly Haven · CC0.\n"
    )
    for ecran in bpy.data.screens:
        for zone in ecran.areas:
            for espace in zone.spaces:
                if espace.type == "FILE_BROWSER" and espace.params:
                    # Blender conserve des tableaux de taille fixe après l’octet nul.
                    espace.params.directory = b"//" + b"_" * 900
                    espace.params.filename = "_" * 200
                    espace.params.directory = b"//"
                    espace.params.filename = ""
            if zone.type == "VIEW_3D":
                vue = zone.spaces.active
                vue.overlay.show_overlays = False
                vue.clip_start = 0.01
                vue.clip_end = 90
                vue.shading.type = "MATERIAL"
                vue.shading.use_scene_world = True
                vue.shading.use_scene_lights = True
                cadre = vue.region_3d
                cadre.view_perspective = "CAMERA"
                cadre.view_camera_zoom = 4
    for i, im in enumerate(bpy.data.images):
        if im.source not in {"FILE", "GENERATED"} or not im.users:
            continue
        if not im.packed_file:
            im.pack()
        if im.file_format == "HDR":
            chemin = "//Textures/steinbach_field_4k.hdr"
        else:
            assert im.file_format == "PNG"
            chemin = f"//Textures/{a.rame}-{i+1:02d}.png"
        assert len(im.packed_files) == 1 and im.packed_file.size > 0
        # Nettoyer les deux copies du chemin, celle de l’image et celle de sa pièce jointe.
        for cible in ["//" + "_" * 990, chemin]:
            im.filepath_raw = cible
            im.packed_files[0].filepath = cible
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = scene.camera
    bpy.context.view_layer.update()
    assert all(v.startswith("//") for v in bpy.utils.blend_paths())
    bpy.context.preferences.filepaths.save_version = 0
    scene.render.filepath = "//tirage-"
    scene.render.threads_mode = "AUTO"
    try:
        reponse = bpy.ops.wm.save_as_mainfile(
            filepath=str(a.destination / nom), compress=True, relative_remap=False, copy=True
        )
        if reponse != {"FINISHED"}:
            raise RuntimeError("Enregistrement incomplet")
    finally:
        scene.render.threads_mode = "FIXED"
        scene.render.threads = 2


def construire(a):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ouvrir(a.version, faible=a.empreinte is not None)
    scene = bpy.context.scene
    nom = "Patrick · 1981" if a.rame == "patrick" else "Atlantique · 1989"
    scene.name = "TGV 3D · Voiture 4 · " + nom
    scene["source"] = (
        "Interprétation indépendante du bar en service commercial. Cotes intérieures et accessoires estimés."
    )
    scene["affiliation"] = "Projet et dépôt indépendants, sans affiliation avec le groupe SNCF."
    scene.unit_settings.system = "METRIC"
    scene.render.engine = "CYCLES"
    scene.render.resolution_x = a.largeur
    ratio = a.ratio or RATIOS[a.rame].get(a.prise, RATIOS[a.rame]["ensemble"])
    scene.render.resolution_y = round(a.largeur / ratio)
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = a.exposition + (0.46 if a.rame == "patrick" else -0.014)
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_depth = "8"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.compression = 28
    scene.render.film_transparent = False
    scene.render.use_file_extension = True
    scene.render.dither_intensity = 0.85
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 2
    c = scene.cycles
    c.samples = a.samples
    c.max_bounces = 10
    c.glossy_bounces = 4
    c.diffuse_bounces = 5
    c.transmission_bounces = 7
    c.transparent_max_bounces = 8
    c.use_denoising = True
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.008 if a.samples >= 100 else 0.025
    c.adaptive_min_samples = 12 if a.samples >= 100 else 0
    c.use_light_tree = True
    c.caustics_reflective = False
    c.caustics_refractive = False
    c.sample_clamp_indirect = 7
    c.seed = 415
    if a.gpu:
        pref = bpy.context.preferences.addons["cycles"].preferences
        pref.compute_device_type = "METAL"
        pref.refresh_devices()
        for d in pref.devices:
            d.use = d.type == "METAL"
        assert any(d.use for d in pref.devices)
        c.device = "GPU"
    if a.version == "rendu":
        jour(scene, a)
    if a.rame == "patrick":
        from sud_est import voiture
    else:
        from atlantique import voiture
    voiture()
    cameras = {}
    with rayon("Prises de vue"):
        for nom, opt in PRISES[a.rame].items():
            if a.camera and nom == a.prise:
                opt = (a.camera[:3], a.camera[3:6], *a.camera[6:])
            cameras[nom] = chambre(scene, nom, opt)
    scene.camera = cameras["ensemble"]
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    dest = a.destination
    objets = [q for q in scene.objects if q.type == "MESH"]
    fiches = []
    for o in objets:
        ob = o.evaluated_get(deps)
        g = ob.data
        points = [ob.matrix_world @ Vector(p) for p in ob.bound_box]
        cotes = [min(p[i] for p in points) for i in range(3)] + [max(p[i] for p in points) for i in range(3)]
        fiches.append(
            (o.users_collection[0].name, o.name, len(g.loop_triangles), [round(x, 6) for x in cotes])
        )
    bilan = dict(meshes=len(fiches), triangles=sum(f[2] for f in fiches), details=fiches)
    (dest / "volumes.json").write_text(json.dumps(bilan, ensure_ascii=False), encoding="utf-8")
    print("Maillages", bilan["meshes"], "triangles", bilan["triangles"], flush=True)
    if a.sauver:
        enregistrement(scene, a)
    if not a.sans_rendu:
        for ident, cam in cameras.items():
            if a.prise not in (ident, "toutes"):
                continue
            scene.camera = cam
            scene.render.resolution_y = round(a.largeur / (a.ratio or RATIOS[a.rame][ident]))
            scene.render.filepath = str(dest / (a.rame + "-" + ident + ".png"))
            bpy.ops.render.render(write_still=True)
    if a.reflet:
        from reflet import interieur

        interieur(scene, a)
    if a.empreinte:
        from eclairement import calculer

        if a.version != "rendu":
            raise ValueError("Les sources lumineuses sont absentes de la version de lecture")
        calculer(scene, a.empreinte, dest)
    if a.glb:
        from lecture import glb

        if a.version != "lecture":
            raise ValueError("Choisir --version lecture pour une maquette glTF")
        from atlas import repartir

        glb(
            scene,
            dest / (a.rame + "-bar.glb"),
            (lambda obj, zones: repartir(obj, dest, a.atlas, zones)) if a.atlas else None,
        )
    print("Terminé", a.rame, a.largeur, a.prise, flush=True)


if __name__ == "__main__":
    os.umask(0o077)
    construire(configuration())
