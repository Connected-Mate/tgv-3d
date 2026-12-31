"""Contrôles communs au premier export et à la relecture avec --verifier."""
from collections import Counter
import getpass
import json
import struct
import subprocess

import bpy
import numpy as np
from mathutils import Vector

AXES = dict(m=10, duplex=5, oceane=0, atlantique=-5, reseau=-10)
LONGUEUR = dict(m=201.896, duplex=200.19, oceane=200.19, atlantique=237.59, reseau=200.19)


MOBILES = dict(m=36, duplex=28, oceane=28, atlantique=40, reseau=32)


def portable(fichier):
    interdits = [b'/Users/', b'/private/', b'/Applications/', b'/home/', b'/Volumes/', b'/tmp/',
                 b'/opt/', b'/var/folders/', b'/Library/', b'/Documents/', b'/Codex/']
    identifiant = getpass.getuser().encode()
    if len(identifiant) >= 5:
        interdits.append(identifiant)
    with subprocess.Popen(['zstd', '-qdc', str(fichier)], stdout=subprocess.PIPE) as proc:
        fin = b''
        while bloc := proc.stdout.read(2**20):
            data = fin + bloc
            assert not any(motif in data for motif in interdits), f'Chemin local dans {fichier.name}'
            fin = data[-256:]
        assert proc.wait() == 0


def ouvrir(fichier):
    portable(fichier)
    bpy.ops.wm.open_mainfile(filepath=str(fichier.resolve()), load_ui=True, use_scripts=False)
    s = bpy.context.scene
    assert (s.frame_start, s.frame_end, s.frame_current, s.render.fps, s.render.fps_base) == (0,300,0,25,1)
    assert s.camera and len(bpy.data.cameras) == 3
    assert all(p.startswith('//') for p in bpy.utils.blend_paths())
    assert all(im.packed_file and min(im.size)>0 and im.filepath.startswith('//')
               and all(f.filepath.startswith('//') for f in im.packed_files)
               for im in bpy.data.images if im.source == 'FILE')
    assert all(a.spaces.active.shading.type == 'MATERIAL'
               for a in bpy.context.screen.areas if a.type == 'VIEW_3D')


def textures(doc, data):
    def contenu(i):
        vue = doc['bufferViews'][i['bufferView']]
        off = vue.get('byteOffset', 0)
        return data[off:off+vue['byteLength']]
    images = [contenu(i) for i in doc['images']]
    assert Counter(images) == Counter(i.packed_file.data for i in bpy.data.images if i.source == 'FILE')
    # Vérifier le branchement de l'alpha, y compris les matériaux sans éclairage.
    prevu = Counter()
    for m in doc['materials']:
        tex = m['pbrMetallicRoughness'].get('baseColorTexture')
        if tex and m.get('alphaMode') in ('BLEND','MASK'):
            seuil = round(m.get('alphaCutoff',.5), 5) if m['alphaMode']=='MASK' else None
            prevu[images[doc['textures'][tex['index']]['source']], seuil] += 1
    observe = Counter()
    for mat in bpy.data.materials:
        if not mat.node_tree:
            continue
        noeuds = mat.node_tree.nodes
        seuils = [round(n.inputs[1].default_value, 5) for n in noeuds
                  if n.type == 'MATH' and n.operation == 'LESS_THAN']
        for n in noeuds:
            if n.type == 'TEX_IMAGE' and n.outputs['Alpha'].is_linked:
                observe[n.image.packed_file.data, next(iter(seuils), None)] += 1
    assert prevu == observe, (sum(prevu.values()), sum(observe.values()))


def rame(code, source):
    s = bpy.context.scene
    assert not bpy.data.libraries
    raw = source.read_bytes()
    taille, = struct.unpack_from('<I', raw, 12)
    doc = json.loads(raw[20:20+taille])
    data = raw[28+taille:]
    textures(doc, data)
    assert len(bpy.data.collections[s.name].all_objects) == len(doc['nodes'])
    abscisses = [(o.matrix_world @ Vector(v)).x for o in s.objects if o.type=='MESH' for v in o.bound_box]
    # Les appendices des motrices 361 et 543 dépassent de 94 mm aux deux extrémités.
    for n, x in enumerate((0, LONGUEUR[code]), 1):
        col = bpy.data.collections[f'Motrice M{n}']
        tete, = (o for o in col.objects if o.parent.name not in col.objects)
        assert abs(tete.matrix_world.translation.x - x) < .0001
    # Les boîtes du tube incliné bornent le chanfrein par excès.
    if code in ('atlantique', 'reseau'):
        assert all(.093 < d < .112 for d in (-min(abscisses), max(abscisses) - LONGUEUR[code]))
    else:
        assert abs(min(abscisses)) < .14 and abs(max(abscisses) - LONGUEUR[code]) < .14, (code,min(abscisses),max(abscisses))

    def tableau(i, largeur):
        a = doc['accessors'][i]
        vue = doc['bufferViews'][a['bufferView']]
        off = vue.get('byteOffset',0) + a.get('byteOffset',0)
        assert a['componentType'] == 5126 and a['count'] == 301
        return np.frombuffer(data, '<f4', 301*largeur, off).reshape((301,largeur))

    anim, = doc['animations']
    cibles = {}
    for canal in anim['channels']:
        nom = doc['nodes'][canal['target']['node']]['name']
        courbe = anim['samplers'][canal['sampler']]
        assert np.allclose(tableau(courbe['input'],1).ravel(), np.arange(301)/25)
        xyz = tableau(courbe['output'],3)[:, [0,2,1]] * [1,-1,1]
        depart = 0 if nom.endswith('_G') else 150
        repos = xyz[150-depart:301-depart]
        assert np.all(xyz[0] == repos) and np.all(xyz[0] == xyz[-1])
        assert np.linalg.norm(xyz[depart+75]-xyz[0]) > .2
        cibles[s.objects[nom]] = xyz
    assert len(cibles) == MOBILES[code]
    for frame in range(301):
        s.frame_set(frame)
        observe = np.asarray([o.matrix_world.translation[:] for o in cibles])
        attendu = np.asarray([xyz[frame] for xyz in cibles.values()])
        assert np.allclose(observe, attendu, atol=.00005, rtol=0), (code, frame)
    print(f'RELU {code} · {len(cibles)} mobiles × 301 images · {len(doc["images"])} textures', flush=True)


def flotte(modules, liee=False, voisins=None):
    s = bpy.context.scene
    refs = {f'//{code}.blend' for code in AXES}
    if modules:
        refs.update({'//voie.blend','//catenaire.blend'})
        for nom, code in [('Voies', 'voie'), ('Caténaires', 'catenaire')]:
            c = bpy.data.collections[nom]
            assert c.hide_viewport and c.hide_render
            assert len(c.objects) == 25
            assert all(o.instance_collection.name == 'LGV_' + code
                       and o.instance_collection.library.filepath == '//' + code + '.blend'
                       for o in c.objects)
            assert {(round(o.location.x,2), o.location.y) for o in c.objects} == {
                (48*i-1.2,y) for i in range(5) for y in AXES.values()}
    assert {lib.filepath for lib in bpy.data.libraries} == refs
    assert not any(not o.library for o in bpy.data.meshes)
    assert s.camera.name == '03 · Avant'
    assert len(bpy.data.libraries) == len(refs)
    for lib in bpy.data.libraries:
        assert not lib.is_missing and all(not bloc.is_missing for bloc in lib.users_id)
        assert bool(lib.packed_file) == (not liee), lib.filepath
        if not liee and voisins is not None:
            assert lib.packed_file.data == (voisins / lib.filepath[2:]).read_bytes(), lib.filepath
    assert all(im.library for im in bpy.data.images if im.source == 'FILE')
    trains = bpy.data.collections['Cinq rames'].objects
    assert len(trains) == 5
    assert {o.instance_collection.library.filepath for o in trains} == {f'//{code}.blend' for code in AXES}
    mobiles = []
    for o in trains:
        c = o.instance_collection
        code = c.library.filepath[2:-6]
        assert o.location[:] == (0, AXES[code], 0)
        pieces = [p for p in c.all_objects if p.animation_data and p.animation_data.action]
        assert Counter(p.name.split('_')[0] for p in pieces) == {
            'Porte': MOBILES[code] // 2, 'Marche': MOBILES[code] // 2}
        mobiles.extend(pieces)
    s.frame_set(0)
    origines = [p.matrix_world.translation.copy() for p in mobiles]
    for frame in (75, 150, 225, 300):
        s.frame_set(frame)
        for p, origine in zip(mobiles, origines):
            delta = (p.matrix_world.translation - origine).length
            attendu = 75 if p.name.endswith('_G') else 225
            assert (delta > .2 if frame == attendu else delta < .00005), (frame, p.name)
    s.frame_set(0)
    mode = 'liées' if liee else 'intégrées'
    print(f'RELU flotte · 5 rames · {len(mobiles)} mobiles · {len(refs)} bibliothèques {mode}', flush=True)
