r"""Extraire le poste de conduite avec Blender 5.2 et son NumPy intégré.

Depuis la racine du dépôt, sélectionner la scène de cabine dans le studio
du TGV M. Choisir une sortie libre, car le GLB indiqué sera remplacé.

    blender -b --factory-startup --disable-autoexec --offline-mode -t 2 \
        blender/studio/m.blend -S "11 · Le poste de conduite" \
        --python-exit-code 1 -P forge/extraire-poste-m.py -- ../m-poste.glb

Avec un fichier source de cabine à scène unique, remplacer le chemin
du studio par celui du fichier et omettre l’option -S et son argument.

Pour mettre à jour uniquement les quatre vues, modifier VUES ci-dessous
puis lancer python3 -B forge/objectifs.py --check. Le fichier .blend
n'est requis que pour reconstruire le modèle.

L'unité est le mètre. Axe +X en avant, +Y en hauteur dans le GLB.
Les repères des vues sont exprimés dans ce même système (champ vertical).
La scène d'origine n'est jamais enregistrée.
"""
import json
import runpy
from pathlib import Path
import struct
import sys

import bpy
import numpy as np


VUES = {
    "Seuil": ((.181, 1.8, -.397), (1.483, 1.029, -.01), 62.9),
    "Au pupitre": ((.979, 1.318, 0), (2.274, 1.151, 0), 58.3),
    "Afficheurs": ((.959, 1.19, -.025), (1.767, .94, -.008), 55.7),
    "Fauteuil": ((1.443, 1.228, .477), (.59, 1.028, -.072), 62.1),
}


def lire(seq, champ, n=1, dtype=np.float32):
    valeurs = np.empty(len(seq) * n, dtype=dtype)
    seq.foreach_get(champ, valeurs)
    return valeurs.reshape(-1, n) if n > 1 else valeurs


def projection(mesh, echelle):
    """Déplier les coordonnées locales par face sur son plan principal."""
    co = lire(mesh.vertices, "co", 3)
    normales = lire(mesh.polygons, "normal", 3)
    axe = np.argmax(abs(normales), axis=1)
    # Plans YZ, XZ et XY. Inverser le premier axe sur les faces opposées.
    signes = np.where(normales[np.arange(len(axe)), axe] < 0, -1., 1.)
    composantes = np.array([[1, 2], [0, 2], [0, 1]])[axe]
    longueurs = lire(mesh.polygons, "loop_total", dtype=np.int32)
    index = lire(mesh.loops, "vertex_index", dtype=np.int32)
    uv = np.take_along_axis(co[index], np.repeat(composantes, longueurs, axis=0), axis=1)
    uv[:, 0] *= np.repeat(signes, longueurs)
    uv *= echelle
    couche = mesh.uv_layers.new(name="UV", do_init=False)
    couche.uv.foreach_set("vector", uv.ravel())
    mesh.update()


def grain(nom, frequence, periode, force, profondeur):
    """Approximer le relief procédural par une carte de normales périodique.

    La fréquence, la profondeur et la force viennent des nœuds Blender.
    Les quatre octaves sont filtrées à la résolution de la carte.
    """
    taille = 512
    rng = np.random.default_rng(8149)
    bruit = np.zeros((taille, taille))
    for k in range(4):
        grille = round(frequence * periode) * 2**k
        if grille > taille // 2:
            break
        points = rng.standard_normal((grille, grille))
        x = np.arange(taille) * grille / taille
        a = x.astype(int)
        b = (a + 1) % grille
        t = x - a
        t = t * t * (3 - 2 * t)
        ligne = points[:, a] * (1 - t) + points[:, b] * t
        bruit += (ligne[a] * (1 - t[:, None]) + ligne[b] * t[:, None]) / 2**k
    bruit *= .10 / bruit.std()
    normal = np.ones((taille, taille, 4), dtype=np.float32)
    for i in (0, 1):
        diff = np.roll(bruit, 1, axis=1 - i) - np.roll(bruit, -1, axis=1 - i)
        normal[:, :, i] = diff * profondeur * force * taille / (2 * periode)
    xyz = normal[:, :, :3]
    xyz /= np.linalg.norm(xyz, axis=2, keepdims=True)
    xyz[:] = .5 * xyz + .5
    image = bpy.data.images.new(nom, taille, taille, alpha=False, is_data=True)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(normal.ravel())
    image.update()
    image.file_format = 'PNG'
    image.pack()
    return image


def materiaux(objets):
    cartes = {}
    for mat in sorted({o.active_material for o in objets}, key=lambda m: m.name):
        arbre = mat.node_tree
        noeuds = {n.type: n for n in arbre.nodes}
        if 'BUMP' not in noeuds:
            continue
        bsdf = noeuds['BSDF_PRINCIPLED']
        bump = noeuds['BUMP']
        freq = noeuds['TEX_NOISE'].inputs['Scale'].default_value
        repetitions = freq / 64
        if 'TEX_IMAGE' in noeuds:
            # La maille du fauteuil utilise la projection locale de Blender.
            # Incorporer son échelle aux UV, sans KHR_texture_transform.
            repetitions = noeuds['MAPPING'].inputs['Scale'].default_value[0]
            tissu = noeuds['TEX_IMAGE']
            arbre.links.remove(tissu.inputs['Vector'].links[0])
            tissu.projection = 'FLAT'
        for obj in objets:
            if obj.active_material == mat:
                projection(obj.data, repetitions)
        params = (freq, 1 / repetitions, bump.inputs['Strength'].default_value,
                  bump.inputs['Distance'].default_value)
        if params not in cartes:
            cartes[params] = grain(f"Grain-{round(freq)}", *params)
        texture = arbre.nodes.new("ShaderNodeTexImage")
        texture.image = cartes[params]
        normale = arbre.nodes.new("ShaderNodeNormalMap")
        arbre.links.new(texture.outputs["Color"], normale.inputs["Color"])
        arbre.links.new(normale.outputs["Normal"], bsdf.inputs["Normal"])


def verifier(chemin, nombre):
    with chemin.open("rb") as f:
        signature, ver, taille, longueur, type_bloc = struct.unpack('<4sIII4s', f.read(20))
        assert (signature, ver, taille, type_bloc) == (b'glTF', 2, chemin.stat().st_size, b'JSON')
        doc = json.loads(f.read(longueur))
    assert len(doc['nodes']) == len(doc['meshes']) == nombre
    assert not {'animations', 'cameras', 'lights'}.intersection(doc)
    assert all(im["mimeType"] in {'image/png', 'image/jpeg'} and 'bufferView' in im
               for im in doc["images"])
    assert {'cabine-tricot', 'cabine-allure', 'cabine-paysage', 'cabine-rame'} <= {
        im['name'] for im in doc['images']}
    for mesh in doc['meshes']:
        for p in mesh['primitives']:
            m = doc['materials'][p['material']]
            if m['name'].startswith('Affiche'):
                assert 'emissiveTexture' in m
            for bloc in (m, m['pbrMetallicRoughness']):
                for key, desc in bloc.items():
                    if key.endswith("Texture"):
                        assert desc.get('texCoord', 0) == 0 and 'TEXCOORD_0' in p['attributes']
    print(nombre, "maillages,", len(doc['images']), "images,", taille, "octets")


def noms_du_poste(scene, objets):
    """Retrouver les noms de la cabine avant son assemblage dans le studio."""
    scene.name = "TGV INOUI – Nouvelle génération"
    for mat in {o.active_material for o in objets}:
        # Des matériaux de la rame extérieure portent le même nom. Blender
        # ajoute alors un suffixe à ceux de la cabine lors de l'assemblage.
        nom, _, suffixe = mat.name.rpartition(".")
        if suffixe.isdigit() and nom in {"Aluminium", "Caoutchouc", "Inox poli"}:
            mat.rename(nom, mode="ALWAYS")
        # L'exporteur glTF lit le nom du fichier, générique dans le studio.
        # L'image incorporée conserve le nom d'origine de l'écran ou du tissu.
        for noeud in mat.node_tree.nodes:
            if noeud.type != 'TEX_IMAGE':
                continue
            image = noeud.image
            if image and image.packed_file and image.name.startswith("cabine-"):
                image.filepath_raw = "//" + image.name


def extraire(chemin):
    scene = bpy.context.scene
    scene.cycles.device = 'CPU'
    assert chemin.suffix.lower() == ".glb" and scene.unit_settings.scale_length == 1
    # Une liste explicite exclut le défilement, la ligne et les éclairages.
    groupes = ("Cabine · coque_", "Cabine · fauteuil_", "Verrière · montants_",
               "Verrière · balai et store_", "Pupitre · exposition_")
    objets = [o for o in scene.objects if o.type == 'MESH' and o.name.startswith(groupes)]
    if len(objets) != 57 or any(len(o.material_slots) != 1 for o in objets):
        raise ValueError("Vérifier la scène active du poste de conduite et les groupes de la cabine.")
    if len(bpy.data.scenes) > 1:
        noms_du_poste(scene, objets)
    runpy.run_path(str(Path(__file__).with_name("sellerie_conduite.py")))["installer"](scene)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objets:
        o.select_set(True)
    materiaux(objets)
    bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(
        filepath=str(chemin), export_format='GLB', use_selection=True, use_active_scene=True,
        export_yup=True, export_animations=False, export_lights=False,
        export_cameras=False, export_texcoords=True, export_normals=True,
        export_image_format='AUTO', export_extras=False)
    verifier(chemin, len(objets))


if __name__ == "__main__":
    if '--' not in sys.argv or len(sys.argv) != sys.argv.index('--') + 2:
        raise ValueError("Indiquer un fichier de sortie après --, par exemple glb/m-poste.glb")
    extraire(Path(sys.argv[-1]).resolve())
