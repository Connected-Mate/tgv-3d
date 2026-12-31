"""Voie autonome en mètres pour Blender 5, sans dépendance externe.

Importer construire() ou exécuter en arrière-plan avec -- --blend CHEMIN.
Repère local : départ X=0, axe Y=0, sommet des deux rails Z=0.
"""
import argparse
from math import cos, sin, tau
from pathlib import Path
import random
import sys
import tempfile

import bpy
from mathutils import Vector
import numpy as np


MODULE = 48.0
PAS = .6
AXE = .7535
HAUTEUR = 5.56


def _grain(n, rng, freq):
    """Bruit interpolé dont la période est exactement celle de la carte."""
    a = rng.standard_normal((freq, freq), dtype=np.float32)
    t = np.arange(n, dtype=np.float32) * freq / n
    i = t.astype(int)
    f = (t-i).astype(np.float32)
    f = f*f*(3-2*f)
    b = a[:, i]*(1-f) + a[:, (i+1) % freq]*f
    return b[i, :]*(1-f[:, None]) + b[(i+1) % freq, :]*f[:, None]


def _pierre(n, rng):
    """Projeter des fragments de roche irréguliers à facettes sur une dalle périodique."""
    h, base, chaleur = np.zeros((3,n,n), dtype=np.float32)
    y,x = np.indices((73,73), dtype=np.float32)-36
    for _ in range(3900):
        i,j = rng.integers(n,size=2)
        r = rng.uniform(8.,29.)
        a = rng.uniform(0,tau)
        u = (x*cos(a)+y*sin(a))/r
        v = (y*cos(a)-x*sin(a))/(r*rng.uniform(.44,1.))
        # La pente de chaque face varie. Un dernier plan casse la pointe.
        bord = np.ones_like(x)
        faces = rng.integers(5,8)
        for k in range(faces):
            t = k*tau/faces+rng.uniform(-.27,.27)
            bord = np.minimum(bord, (rng.uniform(.65,1.)-u*cos(t)-v*sin(t))*rng.uniform(.6,1.7))
        cassure = rng.uniform(.26,.65)+u*rng.uniform(-.32,.32)+v*rng.uniform(-.32,.32)
        z = rng.uniform(.3,4.)+np.minimum(bord,cassure)*r*1.14
        ix,iy = (j+np.arange(-36,37))%n, (i+np.arange(-36,37))%n
        coupe = np.ix_(iy,ix)
        masque = (bord>0.) & (z>h[coupe])
        h[coupe] = np.where(masque,z,h[coupe])
        base[coupe] = np.where(masque,rng.normal(102.,19.),base[coupe])
        chaleur[coupe] = np.where(masque,rng.normal(),chaleur[coupe])
    ombre = np.zeros_like(h)
    for dx,dy in ((-5,0),(5,0),(0,5),(0,-5),(-8,8),(8,-8),(8,8),(-8,-8)):
        ombre += np.clip(np.roll(h,(dy,dx),axis=(0,1))-h,0.,6.)/48.
    fin = _grain(n,rng,n)
    couleur = (np.maximum(base,56.)+_grain(n,rng,175)*7+fin*10)*(1-.68*ombre)
    couleur *= .71+.29*np.clip(h/6.,0.,1.)
    relief = .87*h+.25*fin
    return np.stack((couleur+5+6*chaleur,couleur+chaleur,couleur-6-4*chaleur),axis=-1),relief


def _cartes(cle):
    rng = np.random.default_rng(7054)
    if cle == 'Ballast':
        return _pierre(1024, rng)
    n = 512
    a, b, c, d = (_grain(n, rng, k) for k in (6, 32, 130, n))
    if cle == 'Beton':
        base = 145 + a*10 + b*6 + c*6 + d*11 - np.maximum(0, c+d-2.6)*32
        return np.stack((base+4, base, base-10), axis=-1), .18*c+.095*d
    if cle == 'Oxyde':
        base = 77 + a*12 + b*8 + c*6 + d*6
        return np.stack((base*1.35, base, base*.8), axis=-1), .1*c+.08*d
    stries = rng.standard_normal((n, 1), dtype=np.float32)
    base = 186 + a*6 + b*2 + stries*8 + d*4
    return np.stack((base, base+5, base+9), axis=-1), .025*stries+.006*d


def _normales(h):
    x, y = ((np.roll(h, 1, axis=i) - np.roll(h, -1, axis=i))*.5 for i in (1, 0))
    v = np.stack((x, y, np.ones_like(x)), axis=-1)
    return 127.5 + 127.5*v/np.linalg.norm(v, axis=-1, keepdims=True)


def _image(nom, rgb, normale):
    """Enregistrer en PNG, relire et embarquer. Les fichiers de travail sont éphémères."""
    n = len(rgb)
    rgba = np.ones((n, n, 4), dtype=np.float32)
    rgba[:, :, :3] = np.clip(rgb/255, 0., 1.)
    with tempfile.TemporaryDirectory(prefix='lgv-') as tmp:
        chemin = Path(tmp) / (nom + '.png')
        image = bpy.data.images.new(nom, width=n, height=n, alpha=False)
        image.colorspace_settings.name = 'Non-Color' if normale else 'sRGB'
        image.pixels.foreach_set(rgba.ravel())
        image.file_format = 'PNG'
        image.filepath_raw = str(chemin)
        image.save()
        png = chemin.read_bytes()
        # Effacer la fin du chemin temporaire dans le champ C de Blender.
        image.filepath_raw = '//' + '_' * 1021
        image.filepath_raw = '//' + chemin.name
        image.pack(data=png, data_len=len(png))
    return image


class Palette:
    def __init__(self):
        self.mats = {}

    def mat(self, nom, couleur, metal, rugosite, texture=None):
        mat = bpy.data.materials.new('LGV_' + nom)
        self.mats[nom] = mat
        if bpy.app.version < (5,0,0):
            mat.use_nodes = True
        rgb = tuple((v/255.)**2.2 for v in bytes.fromhex(couleur))
        mat.diffuse_color = (*rgb, 1)
        mat.metallic = metal
        mat.roughness = rugosite
        arbre = mat.node_tree
        bs = next(n for n in arbre.nodes if n.type == 'BSDF_PRINCIPLED')
        bs.inputs['Base Color'].default_value = mat.diffuse_color
        bs.inputs['Metallic'].default_value = metal
        bs.inputs['Roughness'].default_value = rugosite
        if not texture:
            return
        albedo, h = _cartes(texture)
        for normal, carte in enumerate((albedo, _normales(h))):
            tex = arbre.nodes.new('ShaderNodeTexImage')
            tex.location = (-780, 260-normal*390)
            tex.image = _image(mat.name + ('_N' if normal else '_C'), carte, normal)
            sortie = tex.outputs['Color']
            if normal:
                nm = arbre.nodes.new('ShaderNodeNormalMap')
                nm.location = (-410, -130)
                arbre.links.new(sortie, nm.inputs['Color'])
                sortie = nm.outputs['Normal']
            arbre.links.new(sortie, bs.inputs['Normal' if normal else 'Base Color'])


class Forme:
    """Balayages de sections orientées dans le sens de progression."""
    def __init__(self):
        self.points, self.faces, self.indices, self.lisses = [], [], [], []
        self.mats = []

    def face(self, ids, mat, lisse=False):
        if mat not in self.mats:
            self.mats.append(mat)
        self.indices.append(self.mats.index(mat))
        self.lisses.append(lisse)
        self.faces.append(ids)

    def extrusion(self, anneaux, mat, lisse=False, extremite=None):
        base, n = len(self.points), len(anneaux[0])
        bout = extremite or (mat if isinstance(mat, str) else mat[0])
        self.face(tuple(reversed(range(base, base+n))), bout)
        for i, section in enumerate(anneaux):
            self.points.extend(section)
            if i:
                for j in range(n):
                    a, b = base+j, base+(j+1) % n
                    self.face((a, b, b+n, a+n), mat if isinstance(mat, str) else mat[j], lisse)
                base += n
        self.face(tuple(range(base, base+n)), bout)

    def bloc(self, centre, taille, mat, chanfrein=0):
        x, y, z = centre
        a, b, c = (d/2 for d in taille)
        r = chanfrein
        if not r:
            profil = [(-a,-b),(a,-b),(a,b),(-a,b)]
        else:
            profil = [(-a+r,-b),(a-r,-b),(a,-b+r),(a,b-r),
                      (a-r,b),(-a+r,b),(-a,b-r),(-a,-b+r)]
        self.extrusion([[(x+dx,y+dy,z+h) for dx,dy in profil] for h in (-c,c)], mat)

    def tube(self, chemin, rayon, mat, n=10, lisse=True):
        points = list(map(Vector, chemin))
        sections = []
        for i, p in enumerate(points):
            direction = (points[min(i+1,len(points)-1)] - points[max(i-1,0)]).normalized()
            if i == 0:
                u = Vector((0,1,0)) if abs(direction.y) < .8 else Vector((1,0,0))
            v = direction.cross(u).normalized()
            u = v.cross(direction)
            r = rayon if isinstance(rayon, (int,float)) else rayon[i]
            sections.append([tuple(p + (u*cos(tau*j/n) + v*sin(tau*j/n))*r) for j in range(n)])
        self.extrusion(sections, mat, lisse)

    def tige(self, a, b, rayon, mat, n=10):
        self.tube((a,b), rayon, mat, n, n>6)

    def maillage(self, nom, palette, decalage=0.):
        mesh = bpy.data.meshes.new('LGV_' + nom)
        mesh.from_pydata(self.points, [], self.faces)
        for cle in self.mats:
            mesh.materials.append(palette.mats[cle])
        mesh.polygons.foreach_set('material_index', np.asarray(self.indices, dtype=np.int32))
        mesh.polygons.foreach_set('use_smooth', np.asarray(self.lisses, dtype=bool))
        mesh.update()
        # UV métriques par projection majeure, sans dépendance au repère de scène.
        normales = np.empty((len(mesh.polygons), 3), dtype=np.float32)
        mesh.polygons.foreach_get('normal', normales.ravel())
        axe = np.repeat(np.argmax(abs(normales), axis=1), list(map(len, self.faces)))
        indices = np.empty(len(mesh.loops), dtype=np.int32)
        mesh.loops.foreach_get('vertex_index', indices)
        xyz = np.asarray(self.points, dtype=np.float32)[indices]
        uv = np.stack((np.where(axe==0, xyz[:,1], xyz[:,0]),
                       np.where(axe==2, xyz[:,1], xyz[:,2])), axis=-1)
        uv = uv/1.2 + decalage
        couche = mesh.uv_layers.new(name='UVMap')
        couche.data.foreach_set('uv', uv.ravel())
        mesh.update()
        return mesh


def _rail(p):
    # Profil symétrique en mm. Couronne et congés repris du modèle de la flotte.
    demi = [(3,0),(10.23,-.174),(16,-.478),(22,-1.23),(26,-2.16),
            (29.3,-3.57),(32.1,-5.64),(34.18,-8.22),(35.5,-11.24),(36,-14.3),
            (34.85,-37.4),(34.2,-39.2),(32.55,-40.36),(18.4,-45.5),(15.3,-47.23),
            (12.75,-49.7),(11.05,-52.7),(9.5,-58),(8.58,-64),(8.25,-70),
            (8.25,-109),(9.46,-126),(10.6,-133.2),(12,-139.2),(15,-143.3),
            (19,-147.3),(24,-149.9),(41,-156.08),(46,-157.9),(72,-160.43),
            (74.2,-161.6),(75,-163.5),(75,-170),(74.41,-171.41),(73,-172)]
    contour = demi[::-1] + [(-d,z) for d,z in demi]
    nuances = []
    for i, (_,z) in enumerate(contour):
        h = (z+contour[(i+1) % len(contour)][1])/2
        nuances.append('Roulement' if h > -3.2 else 'Epaule' if h > -13 else 'Flanc')
    f = Forme()
    f.extrusion([[(x,y*.001,z*.001) for y,z in contour] for x in (0,MODULE)],
                nuances, True, 'Epaule')
    return f.maillage('Rail_60E1', p)


def _traverse(p, variante):
    f = Forme()
    demi = [(.306,-.23,.104),(.562,-.185,.118),(.941,-.185,.118),
            (1.194,-.198,.113),(1.229,-.205,.112),(1.250,-.226,.099)]
    sections = []
    for y,z,w in [(-y,z,w) for y,z,w in demi[::-1]]+demi:
        sections.append([(-.145,y,-.365),(-w,y,z-.014),(-w+.016,y,z),
                         (w-.016,y,z),(w,y,z-.014),(.145,y,-.365)])
    f.extrusion(sections, 'Beton')
    # Quatre abouts d'armature par extrémité de traverse.
    for s in (-1, 1):
        for x in (-.072,.072):
            for z in (-.325,-.255):
                f.tige((x,s*1.249,z),(x,s*1.251,z),.006,'Acier',8)
    return f.maillage('Traverse_%02d' % variante, p, variante*.173)


def _attaches(p, variante):
    f = Forme()
    f.bloc((0,0,-.1785),(.185,.164,.013),'Semelle',.005)
    bras = [(50,53,-151.4),(61,72,-142),(64,100,-134),(61,129,-140),
            (54,141,-149),(42,145,-153.7),(28,140,-149),(21,128,-141),
            (19,105,-135),(18,87,-134),(13,74,-132)]
    chemin = bras + [(0,69,-131)] + [(-u,v,w) for u,v,w in bras[::-1]]
    for s in (-1,1):
        f.bloc((0,s*.124,-.1725),(.156,.084,.025),'Guide',.007)
        for x in (-.06,.06):
            f.bloc((x,s*.122,-.1585),(.012,.065,.004),'Guide',.002)
        f.tube([(x*.001,s*y*.001,z*.001) for x,y,z in chemin], .0075,'Ressort',8)
        y = s*.105
        f.tige((0,y,-.169),(0,y,-.124),.011,'Acier')
        f.tube([(0,y,z) for z in (-.128,-.122,-.121)], [.029,.029,.028],'Acier',14)
        angle = variante*2.35+s*.32
        f.extrusion([[(r*cos(angle+i*tau/6),y+r*sin(angle+i*tau/6),z) for i in range(6)]
                     for r,z in ((.020,-.121),(.020,-.103),(.017,-.100))], 'Ecrou')
        f.tige((0,y,-.100),(0,y,-.099),.007,'Acier',10)
    return f.maillage('Attaches_%02d' % variante, p)


def _eclisses(p):
    f = Forme()
    for s in (-1,1):
        f.bloc((0,s*.022,-.093),(.72,.027,.071),'Flanc',.003)
    for x in (-.30,-.18,-.06,.06,.18,.30):
        f.tige((x,-.058,-.093),(x,.058,-.093),.013,'Acier')
        for s in (-1,1):
            f.tige((x,s*.035,-.093),(x,s*.041,-.093),.024,'Acier',12)
            f.tige((x,s*.041,-.093),(x,s*.055,-.093),.020,'Ecrou',6)
    return f.maillage('Eclisses', p)


def _assise(p, variante):
    # Profil extérieur identique en bout de chaque coupon de 2,40 m.
    rng = random.Random(46371+variante)
    demi = [(0,-.272),(.42,-.266),(.76,-.251),(1.03,-.241),(1.25,-.237),
            (1.43,-.23),(1.59,-.239),(1.69,-.27),(2.23,-.605)]
    f = Forme()
    def sol(x,y):
        a = abs(y)
        (u,h),(v,k) = next((q,r) for q,r in zip(demi,demi[1:]) if q[0] <= a <= r[0])
        return h+(k-h)*(a-u)/(v-u)+.009*sin(tau*x/2.4)*cos(8*y+variante)
    sections = []
    profil = [a for a,_ in demi[::-1]] + [-a for a,_ in demi[1:]]
    for i in range(25):
        x = i*.1
        sections.append([(x,2.23,-.72)]+[(x,y,sol(x,y)) for y in profil]+[(x,-2.23,-.72)])
    f.extrusion(sections,'Ballast')
    lit = f.maillage('Lit_%02d' % variante, p)
    f = Forme()
    # Grains de premier plan en volume par-dessus le concassé texturé.
    for _ in range(1640):
        x,y = rng.uniform(.043,2.357), rng.uniform(-2.18,2.18)
        if abs(y)<1.282 and abs(x%PAS-PAS/2)<.165:
            continue
        z = sol(x,y)
        r,angle = rng.uniform(.013,.032), rng.uniform(0,tau)
        pente = -.62 if y>1.69 else .62 if y< -1.69 else 0
        base = len(f.points)
        f.points.append((x,y,z-r*.76))
        for j in range(5):
            a = angle+j*tau/5+rng.uniform(-.24,.24)
            u,v = r*cos(a), r*sin(a)*rng.uniform(.68,1.14)
            f.points.append((x+u,y+v,z+pente*v+r*rng.uniform(-.31,.43)))
        f.points.append((x+.22*r*cos(angle),y+.22*r*sin(angle),z+r*rng.uniform(.52,1.1)))
        mat = rng.choice(['Gneiss','Basalte','Gres','Silex','Basalte','Gneiss'])
        for j in range(5):
            a,b = base+1+j,base+1+(j+1)%5
            f.face((base,b,a),mat)
            f.face((base+6,a,b),mat)
    return lit, f.maillage('Concasse_%02d' % variante, p)


def _support(p, hauteur, signe):
    f = Forme()
    # Poteau en H, massif d'ancrage et platine boulonnée.
    y = -3.1
    f.bloc((0,y,-.5475),(.72,.70,.345),'Beton',.035)
    f.bloc((0,y,-.355),(.46,.44,.04),'Acier',.008)
    for x in (-.17,.17):
        for dy in (-.17,.17):
            f.tige((x,y+dy,-.38),(x,y+dy,-.268),.016,'Acier')
            f.tige((x,y+dy,-.335),(x,y+dy,-.329),.034,'Galva')
            f.tige((x,y+dy,-.329),(x,y+dy,-.301),.028,'Ecrou',6)
    zc = hauteur+.007
    zt = zc+2.35
    for dy in (-.11,.11):
        f.bloc((0,y+dy,(zt-.335)/2),(.24,.022,zt+.335),'Galva',.004)
    f.bloc((0,y,(zt-.335)/2),(.016,.20,zt+.335),'Galva')
    f.bloc((0,y,zt+.0175),(.27,.27,.035),'Galva',.006)
    for z in (zc-.1,zc+1.98):
        f.bloc((0,-2.955,z),(.31,.065,.13),'Acier',.008)
        for x in (-.097,.097):
            f.tige((x,-3,z),(x,-2.903,z),.018,'Galva',6)
    pylone = f.maillage('Poteau',p)
    f = Forme()
    yc = signe*.18
    haut = Vector((0,yc,zc+1.4))
    for z in (zc-.1,zc+1.98):
        origine = Vector((0,-2.95,z))
        axe = (haut-origine).normalized()
        f.tige(origine,haut,.029,'Galva',12)
        def point(d):
            return origine+axe*d
        f.tige(point(.16),point(.86),.045,'Email',12)
        for j in range(8):
            d = .19+j*.088
            f.tube([point(d+t) for t in (0,.018,.032)], [.052,.094,.084],'Email',12)
        for d in (.1,.86):
            f.tige(point(d),point(d+.06),.058,'Acier',12)
    f.bloc(haut,(.115,.08,.08),'Acier',.006)
    depart = Vector((0,-2.95,zc-.1)).lerp(haut,.72/1.5)
    bout = (0,signe*1.17,zc+.62)
    f.tige(depart,bout,.025,'Galva')
    f.tige(haut,bout,.008,'Acier')
    f.tige(bout,(0,bout[1],zc+.3),.019,'Acier')
    f.tube([(0,bout[1],zc+.3),(0,signe*.39,zc+.07),(0,yc,zc+.016)],.014,'Galva')
    f.bloc((0,yc,zc+.018),(.09,.028,.032),'Acier',.004)
    f.tige((0,-3.15,zt-.05),(0,-3.55,zt-.05),.026,'Galva')
    f.tige((0,-3.55,zt-.05),(0,-3.55,zc+1.88),.027,'Acier')
    for j in range(5):
        z = zc+1.96+j*.064
        f.tige((0,-3.55,z),(0,-3.55,z+.024),.075,'Email',12)
    f.tige((0,-3.20,zc),(0,-3.39,zc),.019,'Galva')
    return pylone, f.maillage('Console_'+('P' if signe>0 else 'N'),p)


def _ligne(p, hauteur):
    zc = hauteur+.007
    def y(x):
        return .18*(1-abs(x-12)/12) if x<=36 else .18*(x-48)/12
    def fleche(x):
        return ((x % 24)-12)**2 / 144
    def cable(nom, points, r, mat):
        # Anneaux perpendiculaires à X pour joindre exactement deux coupons.
        f = Forme()
        f.extrusion([[(x,b+r*cos(tau*j/12),z+r*sin(tau*j/12))
                     for j in range(12)] for x,b,z in points], mat, True)
        return f.maillage(nom,p)
    fils = {}
    fils['Contact'] = cable('Contact',[(x,y(x),zc) for x in (0,12,36,48)],.007,'Cuivre')
    fils['Porteur'] = cable('Porteur',[(x,y(x),zc+1.4-.32*fleche(x)) for x in range(49)],.009,'Bronze')
    fils['Feeder'] = cable('Feeder',[(x,-3.55,zc+1.88-.23*fleche(x)) for x in range(49)],.012,'Galva')
    fils['Protection'] = cable('Protection',[(x,-3.39,zc-.17*fleche(x)) for x in range(49)],.008,'Acier')
    f = Forme()
    for x in range(3,48,6):
        z = zc+1.4-.32*fleche(x)
        f.tige((x,y(x),zc+.01),(x,y(x),z),.004,'Bronze',8)
        for h in (zc+.015,z):
            f.bloc((x,y(x),h),(.055,.024,.023),'Acier',.003)
    fils['Pendules'] = f.maillage('Pendules',p)
    return fils


def construire(modules=1, x0=0., voie=True, catenaire=True, hauteur=HAUTEUR, eclisses=False):
    """Ajouter une ligne modulaire dans la scène active et renvoyer ses collections."""
    if type(modules) is not int or modules < 1:
        raise ValueError('modules doit être un entier positif')
    if not voie and not catenaire:
        raise ValueError('Sélectionner la voie ou la caténaire')
    if not np.isfinite(x0) or not 5.2 <= hauteur <= 5.9:
        raise ValueError('Origine ou hauteur de contact invalide')
    p = Palette()
    p.mat('Beton','948f86',0,.86,'Beton')
    p.mat('Acier','494844',.72,.47)
    p.mat('Ecrou','81796e',.77,.41)
    if voie:
        p.mat('Roulement','c6ccd1',1,.21,'Poli')
        p.mat('Epaule','777877',.86,.34)
        p.mat('Flanc','714e3a',.42,.71,'Oxyde')
        p.mat('Guide','483c33',.08,.72)
        p.mat('Semelle','252423',0,.91)
        p.mat('Ressort','895437',.49,.53)
        p.mat('Ballast','605c57',0,.93,'Ballast')
        for nom, ton in [('Gneiss','706e69'),('Basalte','514e4c'),('Gres','796659'),('Silex','918e8a')]:
            p.mat(nom,ton,0,.92)
        rail = _rail(p)
        traverses = [_traverse(p,k) for k in range(6)]
        attaches = [_attaches(p,k) for k in range(4)]
        lits = [_assise(p,k) for k in range(4)]
        if eclisses:
            joint = _eclisses(p)
    if catenaire:
        p.mat('Galva','b2bdbe',.81,.35)
        p.mat('Cuivre','b97951',.90,.32)
        p.mat('Bronze','816a50',.78,.44)
        p.mat('Email','643024',.08,.19)
        fils = _ligne(p, hauteur)
        pylone, gauche = _support(p, hauteur, -1)
        doublon, droite = _support(p, hauteur, 1)
        bpy.data.meshes.remove(doublon)
    resultat = {}
    scene = bpy.context.scene
    rng = random.Random(127)
    for nom, actif in [('voie',voie),('catenaire',catenaire)]:
        if not actif:
            continue
        collection = bpy.data.collections.new('LGV_' + nom)
        scene.collection.children.link(collection)
        resultat[nom] = collection

        def objet(libelle, mesh, x, y=0., parent=None):
            ob = bpy.data.objects.new(libelle, mesh)
            collection.objects.link(ob)
            ob.parent = parent
            ob.location = (x,y,0.)
            if mesh is None:
                ob.empty_display_size = .25
            return ob

        racine = objet('LGV_'+nom+'_%dm' % (MODULE*modules),None,x0)
        racine['longueur_m'] = MODULE*modules
        if nom == 'voie':
            racine['ecartement_m'] = 1.435
        else:
            racine['contact_m'] = hauteur
        for k in range(modules):
            coupon = objet(nom+'_%03d' % (k+1),None,k*MODULE,parent=racine)
            def ajouter(label, mesh, x=0., y=0.):
                return objet('%s_%03d' % (label,k+1),mesh,x,y,coupon)
            if nom == 'voie':
                for s,cote in [(-1,'N'),(1,'P')]:
                    ajouter('Rail_60E1_'+cote,rail,0,s*AXE)
                    if eclisses:
                        ajouter('Eclisses_'+cote,joint,MODULE/2,s*AXE)
                for i in range(80):
                    x = (i+.5)*PAS
                    ajouter('Traverse_%02d' % i,rng.choice(traverses),x)
                    for s,cote in [(-1,'N'),(1,'P')]:
                        ajouter('Attaches_%s_%02d' % (cote,i),rng.choice(attaches),x,s*AXE)
                for i in range(20):
                    lit,pierres = lits[(i+k+int(i/5))%len(lits)]
                    ajouter('Ballast_%02d' % i,lit,i*2.4)
                    ajouter('Concasse_%02d' % i,pierres,i*2.4)
            else:
                for cle, mesh in fils.items():
                    ajouter(cle,mesh)
                for x, bras in [(12,droite),(36,gauche)]:
                    ajouter('Poteau_%02d' % x,pylone,x)
                    ajouter('Console_%02d' % x,bras,x)
    bpy.context.view_layer.update()
    return resultat


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--blend', required=True, type=Path)
    parser.add_argument('--modules', default=1, type=int)
    parser.add_argument('--x0', default=0., type=float)
    parser.add_argument('--hauteur', default=HAUTEUR, type=float)
    parser.add_argument('--lot', choices=['voie','catenaire','ensemble'], default='ensemble')
    parser.add_argument('--eclisses', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    chemin = args.blend.resolve()
    if not bpy.app.background or chemin.suffix.lower() != '.blend' or chemin.exists():
        parser.error('Lancer en arrière-plan avec un nouveau chemin .blend')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    construire(args.modules,args.x0,args.lot!='catenaire',args.lot!='voie',args.hauteur,args.eclisses)
    bpy.ops.wm.save_as_mainfile(filepath=str(chemin),compress=True)


if __name__ == '__main__':
    main()
