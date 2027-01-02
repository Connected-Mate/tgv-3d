import bpy
from mathutils import Vector


def sphere(scene, center, nom, dossier, largeur, format="HDR"):
    vue = scene.camera
    data = vue.data
    data.type = "PANO"
    data.panorama_type = "EQUIRECTANGULAR"
    data.dof.use_dof = False
    data.clip_start = 0.006
    # Visée sur X, horizon à mi-hauteur.
    vue.rotation_euler = Vector((1, 0, 0)).to_track_quat("-Z", "Y").to_euler()
    vue.location = center
    scene.render.resolution_x = largeur
    scene.render.resolution_y = largeur // 2
    scene.render.image_settings.file_format = format
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "32" if format == "HDR" else "8"
    scene.render.filepath = str(dossier / nom)
    bpy.ops.render.render(write_still=True)


def interieur(scene, a):
    center = (4.212, -0.424, 1.416) if a.rame == "patrick" else (8.984, -0.458, 1.537)
    sphere(scene, center, "reflet", a.destination, a.largeur)
