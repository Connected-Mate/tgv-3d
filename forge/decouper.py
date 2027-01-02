"""Extraction des vantaux et découpe des caisses sans renormaliser leurs dimensions.

Les sommets d'intersection interpolent toutes les propriétés d'origine. Le maillage
situé hors des baies est réemployé, sans passer par une approximation volumique.
"""
import numpy as np
from modele import SIMPLE
from collections import defaultdict
from math import cos,sin,pi

def sous_ensemble(attributs,tri):
    ids,inv=np.unique(tri.ravel(),return_inverse=True)
    return {k:v[ids] for k,v in attributs.items()},inv.reshape((-1,3))

def partager(poly,distance):
    interieur=[]
    exterieur=[]
    dernier=poly[-1]
    d=distance(dernier)
    for p in poly:
        e=distance(p)
        if (e<0)!=(d<0):
            q=dernier+(p-dernier)*(d/(d-e))
            interieur.append(q)
            exterieur.append(q)
        (exterieur if e<0 else interieur).append(p)
        d=e
        dernier=p
    return interieur,exterieur

def enlever(poly,minimum,maximum,coins):
    for axe in (0,1,2):
        for valeur,sens in [(minimum[axe],1),(maximum[axe],-1)]:
            if len(poly)<3:return
            poly,dehors=partager(poly,lambda p:(p[axe]-valeur)*sens)
            if len(dehors)>2:yield dehors
    for nx,ny,c in coins:
        if len(poly)<3:return
        poly,dehors=partager(poly,lambda p:c-nx*p[0]-ny*p[1])
        if len(dehors)>2:yield dehors

def coupe(attributs,tri,matrice,volumes):
    if not len(tri):return None
    pos=attributs['POSITION']@matrice[:3,:3].T+matrice[:3,3]
    monde=pos[tri]
    mins,maxs=monde.min(axis=1),monde.max(axis=1)
    intact=np.ones(len(tri),bool)
    chutes={}
    modifie=False
    for petit,grand,coins in volumes:
        masque=(~np.any((maxs<=petit+1e-8)|(mins>=grand-1e-8),axis=1))
        if not masque.any():continue
        modifie=True
        plein=np.all((mins>=petit)&(maxs<=grand),axis=1)
        # Une face inscrite dans le rectangle peut encore déborder du congé.
        if coins:
            ids=np.flatnonzero(plein)
            for nx,ny,c in coins:
                plein[ids]&=np.all(monde[ids,:,0]*nx+monde[ids,:,1]*ny<=c,axis=1)
        intact[plein]=False
        if chutes:
            for i in list(chutes):
                if plein[i]:del chutes[i]
        for i in np.flatnonzero(masque&~plein):
            if intact[i]:
                morceaux=[list(np.column_stack([monde[i]]+[v[tri[i]] for v in attributs.values()]))]
                intact[i]=False
            elif i in chutes:morceaux=chutes.pop(i)
            else:continue
            rogne=[r for poly in morceaux for r in enlever(poly,petit,grand,coins)]
            if rogne:chutes[i]=rogne
    if not modifie:return None
    reste,t=sous_ensemble(attributs,tri[intact])
    if not chutes:return reste,t
    seq=[]
    for morceaux in chutes.values():
        for poly in morceaux:
            for k in range(1,len(poly)-1):
                seq.extend((poly[0],poly[k],poly[k+1]))
    xy=np.asarray(seq).reshape((-1,3,len(seq[0])))
    taille=np.linalg.norm(np.cross(xy[:,1,:3]-xy[:,0,:3],xy[:,2,:3]-xy[:,0,:3]),axis=1)
    xy=xy[taille>5e-11].reshape((-1,xy.shape[2]))
    if not len(xy):return reste,t
    decal=len(reste['POSITION'])
    index=np.arange(decal,decal+len(xy)).reshape((-1,3))
    def unite(a):
        return a/np.maximum(np.linalg.norm(a,axis=1,keepdims=True),1e-20)
    j=3
    for k,v in attributs.items():
        w=v.shape[1]
        plus=xy[:,j:j+w]
        j+=w
        if k=='NORMAL':plus=unite(plus)
        if k=='TANGENT':plus[:,:3]=unite(plus[:,:3])
        reste[k]=np.vstack([reste[k],plus.astype(v.dtype)])
    return reste,np.vstack((t,index))

# Même gabarit pour la fraise et l'habillage, en mètres.
JEU=.003
def arcs(d):
    return {'m':9,'duplex':6,'oceane':6}.get(d['rame'],0)

def rayon_baie(d,sy):
    # Le seuil du M est plus bas. Sur celui-ci seulement, ouvrir les deux
    # congés du bas pour loger la lèvre moulée sans rogner le passage.
    return .079 if sy<0 and d['rame']=='m' else d['rayon']

def angles(d):
    # Plans des cordes de chaque quart de cercle. La peau d'origine est
    # discrétisée sur 9 segments pour le M, 6 pour les autres rames à étage.
    n=arcs(d)
    if not n:return
    for sx in (-1,1):
        for sy in (-1,1):
            r=rayon_baie(d,sy)
            cx=d['x']+sx*(d['largeur']*.5-r)
            cy=d['haut']-r if sy>0 else d['bas']+r
            for i in range(n):
                t=(i+.5)*pi/(2*n)
                nx,ny=sx*cos(t),sy*sin(t)
                yield nx,ny,cx*nx+cy*ny+(r+JEU)*cos(pi/(4*n))

def cassette(d):
    # Demi-largeur de palette, niveau de la face d'appui, nu du carter.
    dy,z={'m':(.127,1.437),'duplex':(.068,1.452),'oceane':(.068,1.452)}.get(d['rame'],(.096,1.416))
    return d['largeur']*.5-.062,d['bas']-dy,z

def profondeur_sas(d):
    return {'m':1.368,'duplex':1.325,'oceane':1.325}.get(d['rame'],1.345)

def espaces(paires):
    boites=[]
    def volume(u,v,coins=()):
        boites.append((np.array(u),np.array(v),coins))
    for paire in paires:
        a=paire[0]
        x,h=a['x'],a['largeur']*.5
        simple=a['rame'] in SIMPLE
        y=max(a['seuil'],a['bas'])
        pas=1 if a['courseX']>0 else -1
        z=profondeur_sas(a)
        # Évider le palier, puis usiner séparément chaque flanc à la forme
        # du vantail. Le bas de la porte passe sous le plancher du sas.
        volume([x-h-.080,y+.004,-z],[x+h+.080,a['haut']+.039,z])
        for d in paire:
            s=d['cote']
            z1,z2=sorted((s*(z-.004),s*1.7))
            volume([x-h-JEU,d['bas']-JEU,z1],[x+h+JEU,d['haut']+JEU,z2],tuple(angles(d)))
            w,t,_=cassette(d)
            z1,z2=sorted((s*1.08,s*1.7))
            volume([x-w-JEU,t-.038,z1],[x+w+JEU,t+.005,z2])
        if not simple:
            u=x+pas*h
            volume([min(u,u+pas*.66),y+.004,-.372],[max(u,u+pas*.66),a['haut']-.045,.372])
    return boites

def extraire(source,portes,paires):
    sources=list(source.descendants())
    affectation=defaultdict(list)
    for k,d in enumerate(portes):
        for cle,val in [('doublure',-1),('mobiles',k+1)]:
            for i,j,p,n in d[cle]:
                assert j==0
                affectation[i].append((val,p,n))
    volumes=espaces(paires)
    pieces=[[] for d in portes]
    changements=defaultdict(int)
    # Les roues passent sous la plate-forme. Leur dimension et le débattement
    # de la suspension restent ceux de la rame d'origine.
    exclure=set()
    def ignorer(i):
        exclure.add(i)
        for k in source.node[i].get('children',[]):ignorer(k)
    for i,n,m in sources:
        nom=n.get('name','').lower()
        if 'bogie' in nom or 'essieu' in nom:ignorer(i)
    for i,n,m in sources:
        if 'mesh' not in n:continue
        if i in exclure and i not in affectation:continue
        ma=source.doc['meshes'][n['mesh']]
        assert len(ma['primitives'])==1
        p=ma['primitives'][0]
        a=source.doc['accessors'][p['attributes']['POSITION']]
        bas,haut=map(np.asarray,(a['min'],a['max']))
        c=m[:3,:3]@((haut+bas)/2)+m[:3,3]
        demi=np.abs(m[:3,:3])@((haut-bas)/2)
        voisins=[(u,v,w) for u,v,w in volumes if (c+demi>=u).all() and (c-demi<=v).all()]
        if not voisins and i not in affectation:continue
        tri=source.faces(p)
        att={k:source.tableau(j) for k,j in p['attributes'].items()}
        groupe=np.zeros(len(tri),'<i4')
        for numero,premier,compte in affectation[i]:
            intervalle=groupe[premier:premier+compte]
            assert len(intervalle)==compte and (intervalle==0).all(),(n['name'],numero,premier,compte)
            intervalle[:]=numero
        for val in np.unique(groupe):
            if val<=0:continue
            k=val-1
            d=portes[k]
            lot,t=sous_ensemble(att,tri[groupe==val])
            x,y,z=d['x'],d['bas'],d['z']
            lot['POSITION']=lot['POSITION']@m[:3,:3].T+m[:3,3]-[x,y,z]
            assert np.max(np.abs(lot['POSITION'][:,0]))<=.5*d['largeur']+.077,(n['name'],lot['POSITION'].max(0),d['x'])
            if 'NORMAL' in lot:
                norm=lot['NORMAL']@np.linalg.inv(m[:3,:3])
                lot['NORMAL']=norm/np.maximum(np.linalg.norm(norm,axis=1,keepdims=True),1e-20)
            if 'TANGENT' in lot:
                tang=lot['TANGENT'][:,:3]@m[:3,:3].T
                lot['TANGENT'][:,:3]=tang/np.maximum(np.linalg.norm(tang,axis=1,keepdims=True),1e-20)
            if np.linalg.det(m[:3,:3])<0:t=t[:,[0,2,1]]
            pieces[k].append(source.piece(lot,t,p['material']))
            changements['mobiles']+=len(t)
        fixe=tri[groupe==0]
        ret=coupe(att,fixe,m,voisins)
        if ret is None:
            if len(fixe)==len(tri):continue
            ret=sous_ensemble(att,fixe)
        changements['surfaces']+=1
        if not len(ret[1]):del n['mesh']
        else:n['mesh']=source.maillage(ma.get('name',n['name']),[source.piece(*ret,p['material'])])
    assert all(pieces),[i for i,p in enumerate(pieces) if not p]
    return pieces,dict(changements)
