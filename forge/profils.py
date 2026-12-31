"""Recalculer les profils orthographiques de la vitrine avec Blender 5.2."""

import argparse
import json
from pathlib import Path
import shutil
import struct
import sys
import tempfile

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import png_profil

RACINE = Path(__file__).resolve().parents[1]
RAMES = ("m", "oceane", "duplex", "reseau", "atlantique")
VUES = ("longueur", "raccord")


def ouvrir(rame):
    source = RACINE / "blender" / "studio" / f"{rame}.blend"
    etat = bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
    scene = bpy.data.scenes.get("03 · Studio")
    if "FINISHED" not in etat or not scene or scene.get("Rame") != rame:
        raise RuntimeError(f"Scène de studio introuvable pour {rame}")
    bpy.context.window.scene = scene
    scene.timeline_markers.clear()
    scene.render.engine = "CYCLES"
    scene.render.use_compositing = False
    scene.render.use_sequencer = False
    scene.render.resolution_percentage = 100
    scene.render.pixel_aspect_x = scene.render.pixel_aspect_y = 1
    scene.render.use_border = False
    scene.render.film_transparent = False
    scene.render.use_stamp = False
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.denoising_use_gpu = False
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = .03
    scene.cycles.max_bounces = 10
    camera = bpy.data.objects.new("Profil", bpy.data.cameras.new("Projection"))
    scene.collection.objects.link(camera)
    camera.data.type = "ORTHO"
    camera.data.clip_end = 1600
    camera.data.dof.use_dof = False
    camera.rotation_euler = Vector((0, 1, 0)).to_track_quat("-Z", "Y").to_euler()
    scene.camera = camera
    return scene


def roulement(scene, longueur):
    """Deux bandes rasantes réservées aux essieux sur les planches orthographiques."""
    from math import ceil
    groupe = bpy.data.collections.new("Roulement de profil")
    for objet in scene.objects:
        if objet.type != "MESH" or not objet.material_slots:
            continue
        mat = objet.material_slots[0].material
        if mat and mat.name.startswith(("Jante", "Frette", "Disque", "Bogie · ", "Bras Laque", "Acier Panto",
                                        "Freins et sablières", "Lacet · ", "Porteur M", "Portee Rectifiee",
                                        "Caoutchouc", "Noir Mat")):
            groupe.objects.link(objet)
    if not groupe.objects:
        raise ValueError("Aucun organe de roulement trouvé")
    n = ceil(longueur / 14)
    pas = longueur / n
    for i in range(n):
        x = (i + .5) * pas
        # Deux boîtes éclairent déjà les motrices. Croiser leurs bords
        # progressivement au niveau des jupes et du premier porteur.
        dose = min(1.34, .399 + .031 * max(0., min(x, longueur - x) - 8.))
        for nom, puissance, couleur, distance, z, cible, largeur in (
            ("Sous le châssis", 5.30, (.762, .848, 1.), -2.184, .254, .637, .131),
            ("Au droit des essieux", 4.12, (1., .924, .848), -2.389, 1.316, .647, .202),
        ):
            lampe = bpy.data.lights.new(nom, "AREA")
            lampe.shape = "RECTANGLE"
            lampe.energy = dose * puissance * pas
            lampe.color = couleur
            lampe.size, lampe.size_y = pas - .025, largeur
            source = bpy.data.objects.new(nom, lampe)
            scene.collection.objects.link(source)
            source.location = (x, distance, z)
            axe = Vector((0, -1.02 - distance, cible - z))
            source.rotation_euler = axe.to_track_quat("-Z", "Y").to_euler()
            source.visible_camera = source.visible_transmission = False
            source.light_linking.receiver_collection = groupe


def cadrer(scene, vue, longueur, apercu):
    # Les centres et les champs en mètres correspondent à planche() dans vitrine/profil.mjs.
    image = scene.render.image_settings
    if vue == "longueur":
        frame, x, z = 107, longueur / 2, 2.64
        largeur, hauteur, pixels = longueur + 4, 6.8, 15360
        image.file_format = "WEBP"
        image.quality = 100  # Mode sans perte, contrôlé après l'encodage.
    else:
        frame, x, z = 101, 22.71, 2.31
        largeur, hauteur, pixels = 50, 6.819, 4140
        image.file_format = "PNG"
        image.compression = 28
    image.color_mode = "RGB"
    image.color_depth = "8"
    scene.frame_set(frame)
    scene.camera.location = (x, -15.88, z)
    scene.camera.data.ortho_scale = largeur
    scene.cycles.samples = 1 if apercu else 48
    scene.render.resolution_x = 768 if apercu else pixels
    scene.render.resolution_y = round(scene.render.resolution_x * hauteur / largeur)


def dimensions(fichier):
    with fichier.open("rb") as entree:
        entete = entree.read(32)
    if fichier.suffix == ".png" and entete[:8] == b"\x89PNG\r\n\x1a\n" and entete[24:26] == b"\x08\x02":
        return struct.unpack_from(">II", entete, 16)
    if fichier.suffix == ".webp" and entete[:4] == b"RIFF" and entete[8:16] == b"WEBPVP8L" and entete[20] == 47:
        bits = struct.unpack_from("<I", entete, 21)[0]
        return 1 + (bits & 16383), 1 + ((bits >> 14) & 16383)
    raise RuntimeError(f"PNG RVB 8 bits ou WebP sans perte attendu pour {fichier.name}")


def rendre(scene, nom, sortie):
    rendu = scene.render
    cible = sortie / (nom + rendu.file_extension)
    print(f"{cible.name} · {rendu.resolution_x} × {rendu.resolution_y} · CPU", flush=True)
    with tempfile.TemporaryDirectory(dir=sortie) as dossier:
        fichier = Path(dossier) / cible.name
        rendu.filepath = str(fichier)
        etat = bpy.ops.render.render(write_still=True, scene=scene.name)
        if "FINISHED" not in etat or dimensions(fichier) != (rendu.resolution_x, rendu.resolution_y):
            raise RuntimeError(f"Rendu incomplet pour {cible.name}")
        if fichier.suffix == ".png":
            donnees = png_profil.nettoyer(fichier.read_bytes())
            with cible.open("xb") as destination:
                destination.write(donnees)
        else:
            with fichier.open("rb") as source, cible.open("xb") as destination:
                shutil.copyfileobj(source, destination)


def main():
    parser = argparse.ArgumentParser(prog="profils.py", description=__doc__)
    parser.add_argument("--sortie", type=Path, required=True, help="Nouveau dossier à créer")
    parser.add_argument("--rame", choices=RAMES, help="Par défaut, les cinq rames")
    parser.add_argument("--vue", choices=VUES, help="Par défaut, les deux cadrages")
    parser.add_argument("--apercu", action="store_true", help="768 px et un échantillon par pixel")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if not bpy.app.background or bpy.data.filepath:
        parser.error("Lancer Blender en arrière-plan avec --factory-startup, sans fichier ouvert")
    collection = json.loads((RACINE / "vitrine/collection.json").read_text(encoding="utf-8"))
    sortie = args.sortie.expanduser().absolute()
    try:
        sortie.mkdir(mode=0o700)
    except FileExistsError:
        parser.error("La destination existe déjà. Choisir un nouveau dossier.")
    for rame in ([args.rame] if args.rame else RAMES):
        scene = ouvrir(rame)
        roulement(scene, collection[rame]["length"])
        for vue in ([args.vue] if args.vue else VUES):
            cadrer(scene, vue, collection[rame]["length"], args.apercu)
            rendre(scene, f"{rame}-{vue}", sortie)


if __name__ == "__main__":
    main()
