"""Préparation de la maquette d'intérieur pour les lecteurs glTF et USD."""

import json
import struct
from collections import defaultdict

import bpy


def couches(scene, secteurs):
    from plages import marquer

    graphe = bpy.context.evaluated_depsgraph_get()
    groupes = defaultdict(list)
    depot = bpy.data.collections.new("Lecture")
    scene.collection.children.link(depot)
    # Modifier les copies évaluées, sans fusionner les pièces éditables du .blend.
    sources = list(q for q in scene.objects if q.type == "MESH")
    for objet in sources:
        o = objet.evaluated_get(graphe)
        nom = objet.users_collection[0].name
        geo = bpy.data.meshes.new_from_object(o, preserve_all_data_layers=True, depsgraph=graphe)
        geo.transform(o.matrix_world)
        geo.update()
        if not len(geo.vertices) or not len(geo.polygons):
            raise RuntimeError("Maillage vide " + o.name)
        if not len(geo.materials) or not all(geo.materials):
            raise RuntimeError("Matière absente " + o.name)
        if geo.validate(verbose=False):
            raise ValueError("Maillage incorrect " + o.name)
        if secteurs is not None:
            marquer(objet, geo, secteurs)
        joint = bpy.data.objects.new(nom + " · " + o.name, geo)
        depot.objects.link(joint)
        blocs = (nom, tuple(uv.name for uv in geo.uv_layers), tuple(a.name for a in geo.color_attributes))
        groupes[blocs].append(joint)
    cache = []
    bpy.ops.object.select_all(action="DESELECT")
    for (nom, uv, col), elements in groupes.items():
        premier = elements[0]
        if len(elements) > 1:
            with bpy.context.temp_override(
                active_object=premier,
                selected_editable_objects=elements,
                selected_objects=elements,
                object=premier,
            ):
                assert bpy.ops.object.join() == {"FINISHED"}
        premier.name = "R4 · " + nom
        cache.append(premier)
    bpy.context.view_layer.update()
    return cache


def enveloppe(doc):
    return sum(doc["accessors"][p["indices"]]["count"] // 3 for m in doc["meshes"] for p in m["primitives"])


def glb(scene, chemin, apres_calcul=None):
    if chemin.exists() or chemin.is_symlink():
        raise FileExistsError(chemin.name)
    secteurs = {} if apres_calcul else None
    groupes = couches(scene, secteurs)
    if apres_calcul:
        apres_calcul(groupes, secteurs)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in groupes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = groupes[0]
    bpy.context.view_layer.update()
    # Les textures créées en mémoire sont incluses une seule fois.
    r = bpy.ops.export_scene.gltf(
        filepath=str(chemin),
        export_format="GLB",
        use_selection=True,
        export_animations=False,
        export_lights=False,
        export_cameras=False,
        export_vertex_color="MATERIAL",
        export_all_vertex_colors=False,
        export_yup=True,
        export_extras=False,
        export_normals=True,
        export_apply=False,
        export_tangents=False,
        export_image_format="AUTO",
        export_materials="EXPORT",
    )
    if r != {"FINISHED"}:
        raise RuntimeError("Export interrompu")
    with chemin.open("rb") as f:
        ident, revision, taille, n, genre = struct.unpack("<4sIII4s", f.read(20))
        assert ident == b"glTF" and genre == b"JSON" and revision == 2 and taille == chemin.stat().st_size
        doc = json.loads(f.read(n))
    assert not doc.get("animations") and not doc.get("cameras")
    assert all("uri" not in im for im in doc.get("images", []) + doc["buffers"])
    nb = enveloppe(doc)
    print(
        "Maquette glTF",
        len(groupes),
        "groupes",
        len(doc["materials"]),
        "matières",
        len(doc.get("images", [])),
        "images",
        nb,
        "triangles",
        taille,
        "octets",
        flush=True,
    )
