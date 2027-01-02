"""Futaie et sous-bois pour la vue depuis les baies.
Reproduit quatre silhouettes à partir du seul feuillu du studio.
À la racine du dépôt, avec Blender 5.2 et cwebp, vers un dossier temporaire D.

blender --background --factory-startup --disable-autoexec --threads 3 --python-exit-code 3 --python forge/futaie.py -- vitrine/studio/terrain/feuillu.glb D/futaie.png
cwebp -q 81 -alpha_q 85 -m 5 D/futaie.png -o D/futaie.webp

Une fois validée, la planche WebP rejoint vitrine/dehors à côté du module paysage.
La source Tree Small 02 de Poly Haven est détaillée dans LICENCES.md.
"""
import bpy
import sys
import math
from mathutils import Vector
from pathlib import Path
src, target = [Path(i).resolve() for i in sys.argv[sys.argv.index('--')+1:]]
assert src.name == "feuillu.glb" and target.name == "futaie.png"
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.device='CPU'
sc.cycles.samples=12
sc.cycles.max_bounces=3
sc.cycles.diffuse_bounces=2
sc.cycles.transparent_max_bounces=36
sc.cycles.use_adaptive_sampling=True
sc.cycles.use_denoising=True
sc.render.film_transparent=True
sc.view_settings.view_transform='Standard'
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGBA'
sc.render.resolution_x=sc.render.resolution_y=1152
sc.render.resolution_percentage=100
sc.render.filepath=str(target)
world=bpy.data.worlds.new("Sous-bois, éclairage diffus")
env=world.node_tree.nodes.get('Background')
env.inputs['Color'].default_value=(.72,.87,1.,1.)
env.inputs['Strength'].default_value=.712
sc.world=world
bpy.ops.object.light_add(type='SUN',location=(-3.,-4.,7.))
sun=bpy.context.object
sun.rotation_euler=Vector((.58,.38,-.72)).to_track_quat('-Z','Y').to_euler()
sun.data.energy=3.83
sun.data.color=(1.,.945,.794)
sun.data.angle=.086
bpy.ops.object.camera_add(location=(0,-32,0),rotation=(math.pi/2,0,0))
cam=bpy.context.object
cam.data.type="ORTHO"
cam.data.ortho_scale=2
sc.camera=cam
bpy.ops.import_scene.gltf(filepath=str(src))
trees=[x for x in sc.objects if x.type=='MESH']
assert len(trees)==1,trees
tree=trees[0]
tree.data.transform(tree.matrix_world)
tree.parent=None
tree.matrix_world.identity()
for m in tree.data.materials:
    p=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED')
    if m.name.startswith('Feuillage'):
        p.inputs['Subsurface Weight'].default_value=0.
        c=p.inputs['Base Color'].links[0].from_socket
        # Peu de transmission dans les nervures, lumière diffuse à travers la feuille.
        tr=m.node_tree.nodes.new('ShaderNodeBsdfTranslucent')
        m.node_tree.links.new(c,tr.inputs['Color'])
        mix=m.node_tree.nodes.new('ShaderNodeMixShader')
        mix.inputs['Fac'].default_value=.15
        m.node_tree.links.new(p.outputs[0],mix.inputs[1])
        # Respect du masque des aplats
        alpha=p.inputs['Alpha'].links[0].from_socket
        trans=m.node_tree.nodes.new('ShaderNodeBsdfTransparent')
        crop=m.node_tree.nodes.new('ShaderNodeMixShader')
        m.node_tree.links.new(alpha,crop.inputs[0])
        m.node_tree.links.new(trans.outputs[0],crop.inputs[1])
        m.node_tree.links.new(tr.outputs[0],crop.inputs[2])
        m.node_tree.links.new(crop.outputs[0],mix.inputs[2])
        out=next(x for x in m.node_tree.nodes if x.type=='OUTPUT_MATERIAL')
        m.node_tree.links.new(mix.outputs[0],out.inputs[0])

# Quatre éclairages de feuilles et fourches singulières. Les bosquets et
# les brins des haies sont rabattus au ras de la souche.
for i,details in enumerate([
    [(0.,0.,1.,.69,-.146)],
    [(-.104,0.,1.,3.92,-.032),(.075,.15,.90,1.34,.026)],
    [(0.,0.,1.,4.89,.01),(.29,.12,.87,2.1,-.38),(-.25,-.28,.97,2.56,.225)],
    [(0.,0.,1.,1.776,-.085),(-.24,.14,.776,4.9,.27)]
]):
    items=[]
    for cx,cy,k,t,pente in details:
        o=tree.copy()
        o.data=tree.data.copy()
        sc.collection.objects.link(o)
        items.append(o)
        for v in o.data.vertices:
            x,y,z=v.co
            u=x*math.cos(t)-y*math.sin(t)
            v1=x*math.sin(t)+y*math.cos(t)
            base=z/4.55
            a=base**2
            # Courbure douce des pousses, largeurs variables d'un houppier à l'autre.
            courbe=.118*math.sin(1.37*z+i)*base
            if i>=2:z-=1.87 if i==2 else 1.77
            v.co=(k*(u+pente*z+courbe)+cx*3.,k*v1+cy*3.,k*z)
        o.data.update()
    allv=[v.co.copy() for o in items for v in o.data.vertices]
    lo,hi=min(v.x for v in allv),max(v.x for v in allv)
    bas,haut=min(v.z for v in allv),max(v.z for v in allv)
    if i>=2:bas=-.171
    sw=.939/(hi-lo)
    sh=.933/(haut-bas)
    for o in items:
        o.scale=(sw,sw,sh)
        o.location=((-1 if i%2==0 else 0)+.5-sw*.5*(hi+lo),i*2.7,(0 if i<2 else -1)+.033-sh*bas)
        # Rogner les fûts de la haie avant d'assembler les quatre vues.
        if i>=2:
            import bmesh
            bm=bmesh.new()
            bm.from_mesh(o.data)
            bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),dist=.0001,
              plane_co=(0,0,bas),plane_no=(0,0,1),clear_inner=True)
            bm.to_mesh(o.data)
            bm.free()
bpy.data.objects.remove(tree,do_unlink=True)
bpy.ops.render.render(write_still=True)
