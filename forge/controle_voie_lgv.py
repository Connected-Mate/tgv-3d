"""Tests en mémoire. Utiliser -- --flotte DOSSIER pour tester les cinq GLB."""
import argparse
from pathlib import Path
import sys
import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).resolve().parent))
import voie_lgv as lgv


def points(o):
    m = o.matrix_world
    return np.array([m @ v.co for v in o.data.vertices])


def arbre(objets):
    sommets, faces = [], []
    for o in objets:
        base = len(sommets)
        sommets.extend(points(o).tolist())
        faces.extend(tuple(i+base for i in p.vertices) for p in o.data.polygons)
    return BVHTree.FromPolygons(sommets, faces)


def verifier_modules():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    lots = lgv.construire(modules=2, x0=-48., eclisses=True)
    assert set(lots) == {'voie','catenaire'}
    meshes = [o for c in lots.values() for o in c.objects if o.type=='MESH']
    assert len({o.data for o in meshes}) < 40
    for m in {o.data for o in meshes}:
        bm = bmesh.new()
        bm.from_mesh(m)
        assert all(e.is_contiguous for e in bm.edges), m.name
        assert bm.calc_volume(signed=True)>0, m.name
        bm.free()
        assert m.uv_layers.active and min(f.area for f in m.polygons)>0, m.name
    assert len([i for i in bpy.data.images if i.packed_file])==8
    for prefixe in ('Rail_60E1_N','Rail_60E1_P','Contact','Porteur','Feeder','Protection','Ballast_'):
        objets = sorted([o for o in meshes if o.name.startswith(prefixe)],key=lambda o:o.matrix_world.translation.x)
        for a,b in zip(objets,objets[1:]):
            p,q = points(a),points(b)
            bord_a = p[p[:,0]==p[:,0].max()]
            bord_b = q[q[:,0]==q[:,0].min()]
            assert np.allclose(bord_a,bord_b,rtol=0,atol=5e-6), (a.name,b.name)
        assert abs(points(objets[0])[:,0].min()+48)<1e-5
        assert abs(points(objets[-1])[:,0].max()-48)<1e-5
    tt = sorted(o.matrix_world.translation.x for o in meshes if o.name.startswith('Traverse'))
    assert len(tt)==160 and np.allclose(np.diff(tt),.6,atol=5e-6,rtol=0.)
    rail = points(lots['voie'].objects['Rail_60E1_P_001'])
    assert abs(rail[:,2].max())<1e-7 and abs(rail[:,2].min()+.172)<1e-7
    assert abs(rail[rail[:,2]>-.020,1].min()*2-1.435)<1e-6
    assert np.isclose(np.ptp(rail[:,1]),.15)
    assert np.isclose(np.ptp(rail[rail[:,2]>-.020,1]),.072)
    ancrage = points(lots['voie'].objects['Attaches_P_00_001'])
    assert np.isclose(ancrage[:,2].min(),-.185)
    assert np.isclose(points(lots['voie'].objects['Traverse_00_001'])[:,2].max(),-.185)
    assert np.isclose(points(lots['catenaire'].objects['Contact_001'])[:,2].min(),5.56)
    print('96 m validés, continuité et topologie,',len(meshes),'objets,',
          len({o.data for o in meshes}),'maillages,',flush=True)
    print('Triangles par 48 m avec éclisses',sum(len(o.data.loop_triangles) for o in meshes)//2,flush=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    assert set(lgv.construire(voie=False, hauteur=5.4))=={'catenaire'}
    assert np.isclose(points(bpy.data.objects['Contact_001'])[:,2].min(),5.4)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    assert set(lgv.construire(catenaire=False))=={'voie'}


def verifier_contacts(dossier):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    lots = lgv.construire(modules=5)
    rails = arbre([o for o in lots['voie'].objects if o.name.startswith('Rail_60E1')])
    fils = [o for o in lots['catenaire'].objects if o.name.startswith('Contact_')]
    fil = arbre(fils)
    # Les centres des sections sont déduits du maillage du fil.
    sections = np.vstack([points(o).reshape(-1,12,3).mean(axis=1) for o in fils])
    for serie,attendu in [('m',28),('duplex',26),('oceane',26),('reseau',26),('atlantique',30)]:
        scene = bpy.context.scene
        chemin = dossier / serie / 'exterieur.glb'
        existants = set(scene.objects)
        bpy.ops.import_scene.gltf(filepath=str(chemin),merge_vertices=False,import_shading='NORMALS',loglevel=40)
        bpy.context.view_layer.update()
        importes = set(scene.objects)-existants
        objets = [o for o in importes if o.type=='MESH']
        jeux, gardes = [], []
        for o in objets:
            if min((o.matrix_world @ Vector(v)).z for v in o.bound_box)>.16:
                continue
            p = points(o)
            if not o.name.startswith('Essieu'):
                gardes.append(p[:,2].min())
                continue
            if p[:,2].min()>-.01:
                continue
            x = .5*(p[:,0].min()+p[:,0].max())
            roue = arbre([o])
            for s in (-1,1):
                boudin = p[(p[:,2]<-.0001)&(s*p[:,1]>0)]
                assert abs(boudin[:,2].min()+.026)<.0001
                assert abs(boudin[:,1]).max()<.7175
                y = s*.7535
                zr = rails.ray_cast((x,y,.1),(0,0,-1))[0].z
                zw = roue.ray_cast((x,y,-.1),(0,0,1))[0].z
                jeux.append(1000*(zw-zr))
        assert len(jeux)==2*attendu and max(map(abs,jeux))<.1 and min(gardes)>0, serie
        leve, = [o for o in objets if 'Archet Noir Mat' in o.name and points(o)[:,2].max()>5.2]
        archet = arbre([leve])
        p = points(leve)
        centre = .5*(p[:,0].min()+p[:,0].max())
        ecarts = []
        for sens in (-1,1):
            mesures = []
            for x in np.arange(centre, centre+sens*.18, sens*.0001):
                y = np.interp(x,sections[:,0],sections[:,1])
                z = archet.ray_cast((x,y,6.),(0,0,-1))[0]
                if z is not None:
                    h = fil.ray_cast((x,y,5.),(0,0,1))[0].z
                    mesures.append((h-z.z)*1000)
            ecarts.append(min(mesures))
        assert abs(min(ecarts))<.1 and max(ecarts)<3, (serie,ecarts)
        print(f'{serie} {len(jeux)} roues, écart maximal {max(map(abs,jeux)):.4f} mm, '
              f'contact archet {min(ecarts):.4f} mm, garde hors essieux {min(gardes)*1000:.2f} mm',flush=True)
        bpy.data.batch_remove(ids=importes)
        bpy.data.orphans_purge(do_recursive=True)


def apercu(chemin):
    scene = bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.device='CPU'
    scene.cycles.samples=6
    scene.cycles.use_denoising=False
    scene.render.threads_mode='FIXED'
    scene.render.threads=2
    scene.render.resolution_x=800
    scene.render.resolution_y=480
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG'
    scene.render.filepath=str(chemin.resolve())
    scene.world=bpy.data.worlds.new('Ambiance de contrôle')
    scene.world.color=(.5,.57,.72)
    bpy.ops.object.light_add(type='SUN',rotation=(.52,.48,-.4))
    bpy.context.object.data.energy=3
    bpy.context.object.data.angle=.07
    bpy.ops.object.camera_add(location=(1.0,-2.36,.63))
    scene.camera=bpy.context.object
    scene.camera.rotation_euler=(Vector((2.19,-.77,-.16))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
    scene.camera.data.lens=48
    bpy.ops.render.render(write_still=True)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--flotte', type=Path)
    parser.add_argument('--apercu', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    if not bpy.app.background:
        parser.error('Contrôle uniquement en arrière-plan')
    verifier_modules()
    if args.apercu:
        apercu(args.apercu)
    if args.flotte:
        verifier_contacts(args.flotte.resolve())
    print('Contrôles de voie réussis.')
