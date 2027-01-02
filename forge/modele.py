"""Lecture et réécriture locale de modèles GLB rigides, unités SI, axe vertical Y."""
from pathlib import Path
import copy
import hashlib
import json
import struct
import numpy as np

FAMILLES = ('m', 'oceane', 'duplex', 'reseau', 'atlantique')
ATELIER_HISTORIQUE = 'TGV 3D · collection historique'
HISTORIQUES = ('patrick','argent')
SIMPLE = ('reseau','atlantique',*HISTORIQUES)
SERIES = dict(m='1005', oceane='857', duplex='215', reseau='543', atlantique='361', patrick='01', argent='361')
LONGUEURS = dict(m=201.896, oceane=200.19, duplex=200.19, reseau=200.19, atlantique=237.59,
                patrick=200.19, argent=237.59)
TITRES = dict(m='TGV M', oceane='TGV Océane', duplex='TGV Duplex', reseau='TGV Réseau', atlantique='TGV Atlantique',
              patrick='TGV Sud-Est Patrick', argent='TGV Atlantique argent et bleu')
COMPOSANTES = {"SCALAR":1,"VEC2":2,"VEC3":3,"VEC4":4,"MAT4":16}
FORMAT = {5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1',5122:'<i2',5120:'i1'}

def couleur(code):
    x = np.frombuffer(bytes.fromhex(code.lstrip('#')), dtype=np.uint8).astype(float)/255.
    return np.where(x < .04045, x/12.92, ((x+.055)/1.055)**2.4).tolist()

def local(noeud):
    if 'matrix' in noeud:
        return np.asarray(noeud['matrix'],dtype=float).reshape((4,4)).T
    m=np.eye(4)
    if 'rotation' in noeud:
        x,y,z,w=noeud['rotation']
        m[:3,:3]=np.array([
            [1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)],
            [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)],
            [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])
    if 'scale' in noeud:m[:3,:3]*=noeud['scale']
    if 'translation' in noeud:m[:3,3]=noeud['translation']
    return m

def remplir(a,n=4,octet=b'\0'):
    return a+octet*(-len(a)%n)

def ecrire_glb(chemin,doc,binaire):
    doc['buffers']=[dict(byteLength=len(binaire))]
    entete=remplir(json.dumps(doc,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode(),octet=b' ')
    bloc=remplir(binaire)
    cible=Path(chemin)
    cible.parent.mkdir(parents=True,exist_ok=True)
    provisoire=cible.with_suffix('.glb.tmp')
    with provisoire.open('xb') as f:
        f.write(struct.pack('<4sIIII',b'glTF',2,28+len(entete)+len(bloc),len(entete),0x4e4f534a))
        f.write(entete)
        f.write(struct.pack('<II',len(bloc),0x004e4942))
        f.write(bloc)
    provisoire.replace(cible)

class Modele:
    def __init__(self,source):
        if source is None:
            self.doc=dict(asset=dict(version='2.0'),nodes=[],scenes=[{'nodes':[]}],scene=0,
                          materials=[],meshes=[],accessors=[],bufferViews=[])
            self.binaire=bytearray()
        else:
            raw=Path(source).read_bytes()
            magic,version,taille,n,tag=struct.unpack_from('<4sIIII',raw)
            assert magic==b'glTF' and version==2 and taille==len(raw) and tag==0x4e4f534a
            self.doc=json.loads(raw[20:20+n])
            assert len(self.doc['buffers'])==1 and raw[24+n:28+n]==b'BIN\0'
            self.binaire=bytearray(raw[28+n:28+n+self.doc['buffers'][0]['byteLength']])
            assert not self.doc.get('skins'),'Les personnages articulés ne sont pas pris en charge.'
        if self.doc['asset'].get('generator')!=ATELIER_HISTORIQUE:
            self.doc['asset']['generator']='TGV INOUI · atelier des maquettes'
        self.matieres={}
        self.bibliotheque={}
        self.node=self.doc['nodes']
        self.racines=self.doc['scenes'][self.doc.get('scene',0)]['nodes']

    def descendants(self):
        def marcher(nid,m):
            n=self.node[nid]
            m=m@local(n)
            yield nid,n,m
            for i in n.get('children',[]):yield from marcher(i,m)
        for i in self.racines:yield from marcher(i,np.eye(4))

    def primitives(self):
        for ni,node,m in self.descendants():
            if 'mesh' in node:
                for pi,prim in enumerate(self.doc['meshes'][node['mesh']]['primitives']):
                    a=prim['attributes']
                    pts=self.tableau(a['POSITION'])@m[:3,:3].T+m[:3,3]
                    tri=self.faces(prim)
                    yield ni,pi,prim,m,pts,tri

    def bloc(self,i):
        v=self.doc['bufferViews'][i]
        a=v.get('byteOffset',0)
        return self.binaire[a:a+v['byteLength']]

    def tableau(self,i):
        a=self.doc['accessors'][i]
        b=self.doc['bufferViews'][a['bufferView']]
        t=np.dtype(FORMAT[a['componentType']])
        dim=COMPOSANTES[a['type']]
        data=np.ndarray((a['count'],dim),t,self.binaire,b.get('byteOffset',0)+a.get('byteOffset',0),
                        (b.get('byteStride',dim*t.itemsize),t.itemsize)).copy()
        if a.get('normalized'):data=np.maximum(-1,data.astype('<f4')/np.iinfo(t).max)
        return data

    def faces(self,p):
        assert p.get('mode',4)==4
        if 'indices' in p:t=self.tableau(p['indices'])
        else:t=np.arange(self.doc['accessors'][p['attributes']['POSITION']]['count'],dtype='<u4')
        return t.reshape((-1,3))

    def ajouter(self,table,obj):
        t=self.doc.setdefault(table,[])
        t.append(obj)
        return len(t)-1

    def noeud(self,nom,parent=None,**data):
        i=self.ajouter('nodes',dict(name=nom,**data))
        dest=self.racines if parent is None else self.node[parent].setdefault('children',[])
        dest.append(i)
        return i

    def attribut(self,a,index=False,animation=False):
        a=np.asarray(a)
        if a.ndim==1:a=a[:,None]
        assert a.size and np.isfinite(a).all()
        ct=5126 if not index else (5123 if a.max()<65535 else 5125)
        v=np.ascontiguousarray(a,dtype=FORMAT[ct])
        k=next(n for n,dim in COMPOSANTES.items() if dim==a.shape[1])
        d=hashlib.sha256(v.tobytes()).digest(),k,ct,animation
        if d in self.bibliotheque:return self.bibliotheque[d]
        self.binaire.extend(b'\0'*(-len(self.binaire)%4))
        vue=dict(buffer=0,byteOffset=len(self.binaire),byteLength=v.nbytes)
        if not animation:vue['target']=34963 if index else 34962
        self.binaire.extend(v.tobytes())
        i=self.ajouter('accessors',dict(bufferView=self.ajouter('bufferViews',vue),componentType=ct,
                    type=k,count=len(v),min=v.min(axis=0).tolist(),max=v.max(axis=0).tolist()))
        self.bibliotheque[d]=i
        return i

    def piece(self,attributes,faces,mat):
        faces=np.asarray(faces).reshape(-1,3)
        assert faces.size and faces.min()>=0 and faces.max()<len(attributes['POSITION'])
        return dict(material=int(mat),indices=self.attribut(faces.reshape(-1),True),
                    attributes={k:self.attribut(v) for k,v in attributes.items()})

    def matiere(self,nom,code,metal,rugosite,emission=0.):
        key=nom,code,metal,rugosite,emission
        if key in self.matieres:return self.matieres[key]
        col=couleur(code)
        m=dict(name=nom,doubleSided=True,pbrMetallicRoughness=dict(
            baseColorFactor=col+[1.],metallicFactor=metal,roughnessFactor=rugosite))
        if emission>0:
            m['emissiveFactor']=[x*min(emission,1.) for x in col]
            if emission>1.:
                m['extensions']={'KHR_materials_emissive_strength':{'emissiveStrength':emission}}
                used=self.doc.setdefault('extensionsUsed',[])
                if 'KHR_materials_emissive_strength' not in used:used.append('KHR_materials_emissive_strength')
        self.matieres[key]=i=self.ajouter('materials',m)
        return i

    def maillage(self,nom,parties):
        assert parties
        k=json.dumps(parties,sort_keys=True)
        if k not in self.bibliotheque:
            self.bibliotheque[k]=self.ajouter('meshes',dict(name=nom,primitives=parties))
        return self.bibliotheque[k]

    def planches(self,nom,parent,pieces):
        parties=[]
        for p in pieces:
            m=self.matiere(p['nom'],p['couleur'],p['metal'],p['rugosite'],p.get('emission',0.))
            parties.append(self.piece({'POSITION':p['positions'],'NORMAL':p['normales']},p['triangles'],m))
        return self.noeud(nom,parent,mesh=self.maillage(nom,parties))

    def ecrire(self,dest):
        # Éliminer les maillages et plages d'origine remplacés par des pièces
        # mobiles. Garder les références communes entre voitures identiques.
        j=copy.deepcopy(self.doc)
        def resserrer(nom,usages):
            t=j[nom]
            ids=sorted({n[k] for n,k in usages})
            j[nom]=[t[i] for i in ids]
            rang={old:new for new,old in enumerate(ids)}
            for n,k in usages:n[k]=rang[n[k]]
        resserrer('meshes',[(n,'mesh') for n in j['nodes'] if 'mesh' in n])
        acces=[]
        for m in j['meshes']:
            for p in m['primitives']:
                if 'indices' in p:acces.append((p,'indices'))
                acces.extend((p['attributes'],k) for k in p['attributes'])
        for a in j.get('animations',[]):
            for s in a['samplers']:acces.extend(((s,'input'),(s,'output')))
        resserrer('accessors',acces)
        resserrer('bufferViews',[(a,'bufferView') for a in j['accessors']+j.get('images',[])])
        data=bytearray()
        for v in j['bufferViews']:
            debut=v.get('byteOffset',0)
            data.extend(b'\0'*(-len(data)%4))
            v['byteOffset']=len(data)
            data.extend(self.binaire[debut:debut+v['byteLength']])
        ecrire_glb(dest,j,data)
