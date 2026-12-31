"""Microrelief, matité et dépôts projetés en mètres sur les carrosseries glTF.

Les cartes sont calculées et intégrées dans chaque rame. Les UV de l'encre,
les vitrages, les organes mécaniques et les cordons de caoutchouc restent intacts.
"""
import functools
import struct
import zlib
import numpy as np
from modele import LONGUEURS

def png(rgb):
    """PNG avec prédicteur vertical, sans profil externe pour les cartes de données."""
    def chunk(tag, b):
        return struct.pack('>I',len(b))+tag+b+struct.pack('>I',zlib.crc32(tag+b))
    h,w,_=rgb.shape
    brut=np.empty((h,1+w*3),np.uint8)
    brut[:,0]=2
    brut[0,1:]=rgb[0].ravel()
    brut[1:,1:]=(rgb[1:]-rgb[:-1]).reshape(h-1,-1)
    return (b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+
            chunk(b'IDAT',zlib.compress(brut.tobytes(),7))+chunk(b'IEND',b''))

def lisse(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return (3-2*t)*t*t

def integre(grille,n):
    # Interpolation périodique aux centres des texels.
    def axe(a):
        u=(np.arange(n)+.5)*len(a)/n
        k=np.floor(u).astype(int)
        f=lisse(0,1,u-k)[:,None]
        return a[k]*(1-f)+a[(k+1)%len(a)]*f
    return axe(axe(grille).T).T

@functools.lru_cache(maxsize=3)
def rouleaux(famille,n=768):
    # Trois vies de peinture. L'aluminium des 1N et ses jupes sont plus
    # marqués au niveau des bogies. Pas d'ombre ni de reflet dans l'albédo.
    age={'m':.43,'2n':.73,'1n':1.}[famille]
    hasard=np.random.default_rng(1168+int(100*age))
    def champ(a,b):
        return integre(hasard.standard_normal((a,b)),n)
    y=(4.73-5.03*(np.arange(n)+.5)/n)[:,None]
    jupe=1-lisse(.55,1.98,y)
    largeur=champ(6,19)
    metal=champ(86,7)
    support=champ(20,33)*.58+champ(32,44)*.35+largeur*.44
    pores=champ(n//3,n//3)*.51+hasard.standard_normal((n,n))*.43
    tache=champ(12,33)*.58+champ(42,87)*.41+pores*.28
    pluie=lisse(.49,1.46,champ(7,231)+champ(24,163)*.45)
    pluie*=lisse(-.5,1.23,champ(21,27))*(.21+.79*jupe)
    fin=hasard.standard_normal((n,n))
    # Les petits impacts ne sont pas un bruit uniforme. Une base diffusée
    # plus chaude entoure les concentrations de fines particules minérales.
    pic=lisse(2.12,3.8,fin+np.maximum(-.66,tache)*.42+jupe*.34)
    halo=sum(np.roll(pic,(a,b),(0,1)) for a,b in [(0,1),(1,0),(0,-1),(-1,0)])*.25
    traces=pluie*.28+(pic+.48*halo)*(.45+.55*jupe)
    patine=np.maximum(.012,.29+.053*support+.032*pores+.039*tache+.27*jupe+traces)
    patine*=age*(.49+.51*lisse(-.3,.57,y))
    albedo=255-np.rint(patine[...,None]*np.array([10.,14.,19.])+pic[...,None]*age*np.array([25.,27.,29.]))
    # La valeur moyenne du canal G vaut 0,625. Le bleu conserve le dosage
    # de métal de chaque pièce. Le même dépôt affecte aussi le vernis.
    satin=(.023*support+.016*metal+.014*pores+.029*tache+.058*jupe+
           .115*pluie+.222*traces)*(.48+.52*age)
    g=np.clip(np.rint(255*(.625+satin)),79,252).astype(np.uint8)
    matite=np.full((n,n,3),255,np.uint8)
    matite[:,:,1]=g
    # Ondulation ample de la feuille et peau d'orange du vernis. Variation
    # plus douce que les arrondis usinés des bords et des trappes.
    relief=largeur*7.9+support*1.63+metal*.211+pores*.619+champ(7,9)*5.7
    deriv=lambda axe:(np.roll(relief,1,axe)-np.roll(relief,-1,axe))*.5
    normale=np.stack([deriv(1),-deriv(0),np.full((n,n),58.)],axis=2)
    normale[:,:,:2]*=.48+.68*age
    normale/=np.linalg.norm(normale,axis=2,keepdims=True)
    cartes=(np.clip(albedo,0,255).astype(np.uint8),matite,np.rint((normale+1)*127.5).astype(np.uint8))
    return tuple(png(x) for x in cartes)

def texture(g,sampler,nom,contenu):
    g.binaire.extend(b'\0'*(-len(g.binaire)%4))
    vue=g.ajouter('bufferViews',dict(buffer=0,byteOffset=len(g.binaire),byteLength=len(contenu)))
    g.binaire.extend(contenu)
    image=g.ajouter('images',dict(name=nom,mimeType='image/png',bufferView=vue))
    indice=g.ajouter('textures',dict(name=nom,sampler=sampler,source=image))
    return {'index':indice}

def coords(xyz,longueur):
    x, y, z = xyz.T
    bout = np.minimum(x, longueur-x)
    sens = np.where(x < longueur*.5, 1., -1.)
    # Sur chaque retour du nez, la largeur augmente en même temps que
    # la distance à la pointe. Le terme signé sépare les deux bords des
    # triangles qui traversent l'axe et décale les motifs d'un flanc à l'autre.
    largeur = np.abs(z)
    biais = z*(.15+.85*lisse(1.66, 3.22, bout))
    retour = (.75*largeur-.83)*(1.-lisse(1., 6.8, bout))
    u = x+sens*retour+.315*biais
    v = 4.65-.85*y+.60*(largeur-1.4)+.29*biais
    return np.stack((u/4.21, v/5.03), axis=1).astype('<f4')


def peindre(g,rame):
    matieres=g.doc['materials']
    if any('finiTGV' in m.get('extras',{}) for m in matieres):
        raise ValueError('Les cartes de peinture sont déjà intégrées.')
    admissibles={i for i,m in enumerate(matieres)
                 if m.get('alphaMode','OPAQUE')=='OPAQUE' and
                 'KHR_materials_clearcoat' in m.get('extensions',{}) and
                 'normalTexture' not in m and 'baseColorTexture' not in m.get('pbrMetallicRoughness',{}) and
                 'metallicRoughnessTexture' not in m.get('pbrMetallicRoughness',{}) and
                 not m.get('name','').lower().startswith(('optique','dioptre','bras','bogie','email vitre','finition · 202c35'))}
    for mesh in g.doc['meshes']:
        for p in mesh['primitives']:
            if 'COLOR_0' in p['attributes']:
                admissibles.discard(p.get('material'))
    usages=set()
    faces=0
    for ni,pi,p,m,w,t in g.primitives():
        if p.get('material') not in admissibles: continue
        reference=g.node[ni]['mesh'],pi
        if reference in usages: continue
        usages.add(reference)
        # Plusieurs remorques de même construction partagent un maillage.
        # Projeter le modèle maître une seule fois préserve ces instances.
        a=p['attributes']
        if 'TEXCOORD_0' in a:
            # Ces surfaces sans texture peuvent avoir un patron d'atelier.
            # Le laisser disponible sur un canal secondaire.
            i=1
            while f'TEXCOORD_{i}' in a: i+=1
            a[f'TEXCOORD_{i}']=a['TEXCOORD_0']
        a['TEXCOORD_0']=g.attribut(coords(w,LONGUEURS[rame]))
        faces+=len(t)
    famille='1n' if rame in ('atlantique','reseau') else ('m' if rame=='m' else '2n')
    sampler=g.ajouter('samplers',dict(magFilter=9729,minFilter=9987,wrapS=10497,wrapT=10497))
    etiquettes=['Teinte · dépôts de surface','Peinture · matité et métal','Laque · microrelief']
    couleur,rugosite,relief=[texture(g,sampler,n+' '+famille,donnees)
                             for n,donnees in zip(etiquettes,rouleaux(famille))]
    for i in sorted(admissibles):
        mat=matieres[i]
        pbr=mat['pbrMetallicRoughness']
        pbr.update(baseColorTexture=couleur,metallicRoughnessTexture=rugosite,
                   roughnessFactor=min(1.,pbr['roughnessFactor']/.625))
        mat['normalTexture']=relief
        mat.setdefault('extras',{})['finiTGV']=famille
        ext=mat['extensions']['KHR_materials_clearcoat']
        ext['clearcoatRoughnessTexture']=rugosite
        ext['clearcoatRoughnessFactor']=min(1.,ext['clearcoatRoughnessFactor']/.625)
        ext['clearcoatNormalTexture']=relief
    return len(admissibles),len(usages),faces

if __name__=='__main__':
    import sys
    from pathlib import Path
    from modele import Modele
    entree,sortie,*ids=sys.argv[1:]
    for k in ids:
        g=Modele(Path(entree)/(k+'.glb'))
        print(k,*peindre(g,k),flush=True)
        g.ecrire(Path(sortie)/(k+'.glb'))
