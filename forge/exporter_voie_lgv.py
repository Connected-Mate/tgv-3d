"""Générer voie et caténaire de 48 m, puis vérifier les quatre fichiers avec Blender 5."""
import argparse
import json
import os
from pathlib import Path
import struct
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import voie_lgv


def verifier_glb(fichier, n_images):
    data = fichier.read_bytes()
    signature, version, taille, longueur, type_json = struct.unpack_from('<4sIII4s', data)
    assert (signature,version,taille,type_json)==(b'glTF',2,len(data),b'JSON')
    meta = json.loads(data[20:20+longueur])
    taille_bin, type_bin = struct.unpack_from('<I4s', data, 20+longueur)
    assert type_bin == b'BIN\0' and taille_bin+28+longueur==len(data)
    assert not any(cle in meta for cle in ('cameras','animations','skins'))
    assert 'KHR_lights_punctual' not in meta.get('extensionsUsed',())
    assert len(meta['buffers'])==1 and 'uri' not in meta['buffers'][0]
    assert len(meta['images'])==n_images
    for v in meta['bufferViews']:
        assert 0<=v.get('byteOffset',0)<=taille_bin-v['byteLength']
    for i in meta['images']:
        assert 'uri' not in i and i['mimeType']=='image/png'
        v = meta['bufferViews'][i['bufferView']]
        off = 28+longueur+v.get('byteOffset',0)
        assert data[off:off+8] == b'\x89PNG\r\n\x1a\n'
    assert sum('normalTexture' in m for m in meta['materials'])==n_images//2
    assert sum('baseColorTexture' in m['pbrMetallicRoughness'] for m in meta['materials'])==n_images//2
    assert all({'POSITION','NORMAL','TEXCOORD_0'}<=p['attributes'].keys()
               for mesh in meta['meshes'] for p in mesh['primitives'])
    assert len(meta['meshes']) < sum('mesh' in o for o in meta['nodes'])
    # Chaque axe de rail est transposé en -Z dans le repère Y haut du GLB.
    if fichier.stem=='voie':
        axes = [o['translation'][2] for o in meta['nodes'] if o['name'].startswith('Rail_60E1')]
        assert np.allclose(sorted(axes),[-.7535,.7535])
    else:
        fil, = [o for o in meta['nodes'] if o['name'].startswith('Contact_')]
        position = meta['meshes'][fil['mesh']]['primitives'][0]['attributes']['POSITION']
        assert np.isclose(meta['accessors'][position]['min'][1],5.56)
    print(f'{fichier.name} {len(meta["meshes"])} maillages, {len(meta["images"])} PNG, {len(data)} octets',flush=True)


def signature_scene():
    bpy.context.view_layer.update()
    assert all(o.type in {'MESH','EMPTY'} for o in bpy.context.scene.objects)
    objets = [o for o in bpy.context.scene.objects if o.type=='MESH']
    assert all(o.data.uv_layers.active for o in objets)
    assert len({o.data for o in objets})<len(objets)
    bornes = {}
    for o in objets:
        coins = np.asarray([o.matrix_world @ Vector(v) for v in o.bound_box])
        bornes[o.name] = np.stack((coins.min(axis=0),coins.max(axis=0)))
    assert np.isclose(min(b[0,0] for b in bornes.values()),0,atol=1.e-6)
    assert np.isclose(max(b[1,0] for b in bornes.values()),48.)
    return bornes, len({o.data for o in objets}), sum(len(o.data.loop_triangles) for o in objets)


def verifier_scene(attendu, n_images, blend):
    bornes, nb, triangles = signature_scene()
    assert (nb,triangles)==attendu[1:], (nb,triangles,attendu[1:])
    assert bornes.keys()==attendu[0].keys()
    assert all(np.allclose(b,attendu[0][nom],atol=5.e-6,rtol=0.) for nom,b in bornes.items())
    images = [i for i in bpy.data.images if i.source=='FILE']
    assert len(images)==n_images
    assert all(i.packed_file and min(i.size)>0 for i in images)
    if blend:
        assert all(i.filepath.startswith('//') for i in images)
        assert all(f.filepath.startswith('//') for i in images for f in i.packed_files)
        assert not bpy.data.libraries and all(p.startswith('//') for p in bpy.utils.blend_paths())
    print(f'Lecture {"Blender" if blend else "GLB"} validée, {len(bornes)} objets, {triangles} triangles',flush=True)


def exporter(lot, dossier):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 2
    scene.render.filepath = '//'
    voie = lot=='voie'
    n_images = 8 if voie else 2
    voie_lgv.construire(voie=voie,catenaire=not voie)
    # Ouvrir la vue 3D sur le premier coupon.
    for ecran in bpy.data.screens:
        for a in ecran.areas:
            # Le sélecteur de fichiers de la configuration d'usine mémorise le dossier personnel.
            for espace in a.spaces:
                if espace.type=='FILE_BROWSER' and espace.params:
                    # Ces champs sont sérialisés sur toute leur longueur, y compris après le NUL.
                    espace.params.directory = b'//' + b'_'*768
                    espace.params.filename = '_'*128
                    espace.params.directory = b'//'
                    espace.params.filename = ''
            if a.type=='VIEW_3D':
                vue = a.spaces.active
                vue.region_3d.view_location = (24.,0.,-.25 if voie else 3.5)
                vue.region_3d.view_distance = 36.
                vue.overlay.show_overlays = False
                vue.shading.color_type = 'MATERIAL'
    attendu = signature_scene()
    blend, glb = (dossier/(lot+ext) for ext in ('.blend','.glb'))
    bpy.ops.wm.save_as_mainfile(filepath=blend.name,compress=True,relative_remap=False,copy=True)
    bpy.ops.wm.open_mainfile(filepath=str(blend),load_ui=False,use_scripts=False)
    verifier_scene(attendu,n_images,True)
    bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',export_yup=True,
        export_animations=False,export_lights=False,export_cameras=False,
        export_materials='EXPORT',export_apply=False,export_extras=True,
        export_texcoords=True,export_normals=True,export_image_format='AUTO')
    verifier_glb(glb,n_images)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(glb),merge_vertices=False,import_shading='NORMALS',
                              import_pack_images=True,loglevel=40)
    verifier_scene(attendu,n_images,False)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sortie',type=Path,required=True)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    sortie = args.sortie.resolve()
    lots = ('voie','catenaire')
    noms = [lot+ext for lot in lots for ext in ('.blend','.glb')]
    if not bpy.app.background or any((sortie/nom).exists() for nom in noms):
        parser.error('Utiliser le mode arrière-plan et un dossier sans fichiers homonymes')
    sortie.mkdir(parents=True,exist_ok=True)
    origine = Path.cwd()
    with tempfile.TemporaryDirectory(prefix='.lgv-',dir=sortie) as tmp:
        try:
            os.chdir(tmp)
            for lot in lots:
                exporter(lot,Path(tmp))
            for nom in noms:
                os.link(nom,sortie/nom)
        finally:
            os.chdir(origine)


if __name__=='__main__':
    main()
