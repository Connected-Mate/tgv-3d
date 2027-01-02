"""Contrôle visuel des accès GLB en mètres, avec Python 3 et NumPy.

    python3 -B forge/controle_portes.py glb baies-finales.json [--detail] [--rames m]

Les courbes LINEAR sont lues dans le fichier, avec les transformations de
la scène. Pour les intersections entre surfaces mobiles et fixes, les courses
aller et retour identiques sont réunies. La dernière position de contact
désigne une translation depuis le repos, pas une profondeur d'interpénétration.
Un contact rigide après 3 mm d'extraction ou pendant le coulissement échoue.
Les joints souples, identifiés par matière, sont signalés séparément.

Les aires sont estimées par rayons orthogonaux double face jusqu'à la médiane
du train, pas de 3 mm, décalage arrondi au pixel le plus proche. Mains
courantes et vitrage comptent comme obstacles à la traversée. Les rapports
de vitrage mesurent uniquement l'ouverture géométrique derrière le verre.
Les détails sous le pas de grille peuvent échapper aux rayons. Les contacts
reposent sur les triangles, indépendamment de la grille. Ce contrôle de
maquette ne valide ni le fonctionnement mécanique ni les cotes réelles.
"""
import argparse
import json
from pathlib import Path
import numpy as np
from modele import Modele, FAMILLES, HISTORIQUES

def contacts(a, b, delta):
    """Intervalle de contact de chaque paire de triangles, sur a + t * delta, 0 <= t <= 1.

    Les axes séparateurs ne changent pas en translation pure. Les axes
    normaux aux arêtes dans le plan traitent aussi les triangles coplanaires.
    """
    ea, eb = (np.roll(t, -1, axis=1)-t for t in (a,b))
    na, nb = (np.cross(e[:,0],e[:,1]) for e in (ea,eb))
    axes = np.concatenate((na[:,None], nb[:,None],
        np.cross(ea[:,:,None],eb[:,None]).reshape(-1,9,3),
        np.cross(na[:,None],ea),np.cross(nb[:,None],eb)),axis=1)
    axes /= np.maximum(np.linalg.norm(axes,axis=2,keepdims=True),1.e-25)
    pa,pb = (np.einsum('ijk,ilk->ijl',axes,t-a[:,:1]) for t in (a,b))
    lo,hi = pb.min(2)-pa.max(2)-1.e-10, pb.max(2)-pa.min(2)+1.e-10
    v = np.einsum('ijk,k->ij',axes,delta)
    repos = np.abs(v) < 1e-14
    normal = np.where(repos,1.,v)
    u,w = lo/normal, hi/normal
    debut = np.maximum(0.,np.where(repos,0.,np.minimum(u,w)).max(1))
    fin = np.minimum(1.,np.where(repos,1.,np.maximum(u,w)).min(1))
    ok = ~np.any(repos & ((lo>1e-13)|(hi< -1e-13)),axis=1)
    return np.flatnonzero(ok & (fin>=debut)),debut,fin

def balayage(a,b,delta):
    inf = a.min(1)+np.minimum(delta,0.)
    sup = a.max(1)+np.maximum(delta,0.)
    lo,hi = b.min(1),b.max(1)
    ids = np.flatnonzero(((lo<=sup.max(0))&(hi>=inf.min(0))).all(1))
    for k in range(0,len(ids),64):
        part = ids[k:k+64]
        masque = np.ones((len(a),len(part)),bool)
        for j in (2,1,0):
            masque &= (inf[:,j,None]<=hi[part,j]) & (sup[:,j,None]>=lo[part,j])
        i,j = np.nonzero(masque)
        j = part[j]
        for s in range(0,len(i),4096):
            ia,ib = i[s:s+4096],j[s:s+4096]
            m,u,v = contacts(a[ia],b[ib],delta)
            if len(m):
                yield ia[m],ib[m],u[m],v[m]

def surfaces(m):
    for i,_,p,_,v,f in m.primitives():
        nom = m.node[i]['name']
        materiau = m.doc['materials'][p['material']]
        mat = materiau['name']
        if nom.startswith('Porte_R') and mat in VITRES:
            alpha = materiau['pbrMetallicRoughness']['baseColorFactor'][3]
            exiger(materiau.get('alphaMode')=='BLEND' and 0<alpha<1,nom+' verre opaque ou absent')
        exiger(np.isfinite(v).all(),nom+' coordonnées non finies')
        yield nom,mat,v,f,v.min(0),v.max(0)

def voisinage(pieces,d):
    x,h,s = d['x'],d['largeur']*.5,d['cote']
    dx = d['courseX']
    lo = [x-h-.1+min(0,dx),d['bas']-.2,-1.85 if s<0 else -.05]
    hi = [x+h+.1+max(0,dx),d['haut']+.1,.05 if s<0 else 1.85]
    code = code_porte(d)
    tris,labels = {},{}
    for nom,mat,v,f,mini,maxi in pieces:
        groupe = 'fixe'
        if nom in ('Porte_'+code,'Retour_'+code):groupe='porte'
        elif nom=='Marche_'+code:groupe='marche'
        elif np.any(mini>hi) or np.any(maxi<lo):continue
        t = v[f]
        if groupe=='fixe':
            t = t[((t.min(1)<=hi)&(t.max(1)>=lo)).all(1)]
        if len(t):
            tris.setdefault(groupe,[]).append(t)
            labels.setdefault(groupe,[]).extend([mat]*len(t))
    return {k:(np.concatenate(v),np.array(labels[k])) for k,v in tris.items()}

def rayons(t,x,y,zmin=-np.inf,zmax=np.inf):
    """Toutes intersections sur la grille XY, double face. Axe de visée +Z."""
    a,b,c = np.moveaxis(t,1,0)
    u,v = b-a,c-a
    det = u[:,0]*v[:,1]-u[:,1]*v[:,0]
    lo,hi = t.min(1),t.max(1)
    x0 = np.searchsorted(x,lo[:,0])
    x1 = np.searchsorted(x,hi[:,0],side='right')
    y0 = np.searchsorted(y,lo[:,1])
    y1 = np.searchsorted(y,hi[:,1],side='right')
    ids = np.flatnonzero((x1>x0)&(y1>y0)&(np.abs(det)>1e-13)&(hi[:,2]>=zmin)&(lo[:,2]<=zmax))
    # Grouper les tests par rectangle englobant pour limiter la mémoire.
    cout = ((x1-x0)*(y1-y0))[ids]
    total = cout.cumsum()
    k=0
    while k<len(ids):
        fin = max(k+1,np.searchsorted(total,total[k]-cout[k]+200000,side='right'))
        n = cout[k:fin]
        j = np.repeat(ids[k:fin],n)
        r = np.arange(n.sum()) - np.repeat(n.cumsum()-n,n)
        dy,dx = np.divmod(r,x1[j]-x0[j])
        ix,iy = x0[j]+dx,y0[j]+dy
        px,py = x[ix]-a[j,0],y[iy]-a[j,1]
        l = (px*v[j,1]-py*v[j,0])/det[j]
        m = (py*u[j,0]-px*u[j,1])/det[j]
        z = a[j,2]+l*u[j,2]+m*v[j,2]
        ok = (l>=-1e-10)&(m>=-1e-10)&(l+m<=1+1e-10)&(z>=zmin)&(z<=zmax)
        yield j[ok],iy[ok],ix[ok],z[ok]
        k=fin

def projection(t,x,y,zmin=-np.inf,zmax=np.inf):
    carte = np.full((len(y),len(x)),-np.inf)
    for _,iy,ix,z in rayons(t,x,y,zmin,zmax):
        np.maximum.at(carte,(iy,ix),z)
    return carte

VITRES = ('Baie Inoui','Vitrage · baie voyageurs')
JOINTS = ('Joints','Porte · joint de frappe','Porte · profil caoutchouc',
          'Palier · joints et feuillures')
CLIP = np.arange(301)/25
ECHANTILLONS = CLIP[:151]
PAS = .003

def exiger(condition,message):
    if not condition:
        raise ValueError(message)

def code_porte(d):
    return "R%02d_%s"%(d['voiture'],'D' if d['cote']<0 else 'G')

def pistes(m,portes):
    """Translations monde du clip, relatives à la pose de repos, enfants solidaires."""
    monde = {i:mx for i,_,mx in m.descendants()}
    parent = {j:i for i in monde for j in m.node[i].get('children',[])}
    attendus = {p+code_porte(d): d for d in portes for p in ('Porte_','Marche_')}
    anim, = m.doc['animations']
    valeurs = {}
    for c in anim['channels']:
        cible = c['target']
        i = cible['node']
        n = m.node[i]
        nom = n['name']
        courbe = anim['samplers'][c['sampler']]
        exiger(nom in attendus and nom not in valeurs and i in monde,nom+' cible inattendue')
        exiger(cible['path']=='translation' and 'matrix' not in n and
               courbe.get('interpolation','LINEAR')=='LINEAR',nom+' translation LINEAR requise')
        t,v = (m.tableau(courbe[k]).astype(float) for k in ('input','output'))
        exiger(t.shape==(301,1) and np.allclose(t[:,0],CLIP,rtol=0,atol=5e-7)
               and v.shape==(301,3) and np.isfinite(v).all(),nom+' clés incorrectes')
        d = attendus[nom]
        inactif,actif = (v[150:],v[:151]) if d['cote']>0 else (v[:151],v[150:])
        exiger(np.array_equal(inactif,np.broadcast_to(v[0],inactif.shape))
               and np.array_equal(v[0],v[-1]) and np.array_equal(v[0],v[150]),
               nom+' mouvement simultané ou pose finale différente')
        v = actif
        decal = (v-n['translation'])@monde[parent[i]][:3,:3].T
        porte = nom.startswith('Porte_')
        if porte:
            exiger(np.allclose(monde[i][:3,3],[d['x'],d['bas'],d['z']],rtol=0,atol=.00005),
                   nom+' origine incohérente')
            enfant, = n['children']
            exiger(m.node[enfant]['name']=='Retour_'+code_porte(d),nom+' contreparement détaché')
        def lisse(a,b):
            r = np.clip((np.minimum(ECHANTILLONS,6-ECHANTILLONS)-a)/(b-a),0,1)
            return r**3*(10+r*(-15+6*r))
        ref = np.zeros_like(v)
        if porte:
            ref[:,0] = d['courseX']*lisse(.747,2.4)
            ref[:,2] = d['courseZ']*lisse(.164,.747)
        else:
            ref[:,2] = d['cote']*.252*lisse(0,.731)
        exiger(np.allclose(decal,ref,rtol=0,atol=.00003),nom+' courbe ou repère incorrect')
        exiger(np.array_equal(decal,decal[::-1]),nom+' fermeture asymétrique')
        valeurs[nom] = decal
    exiger(valeurs.keys()==attendus.keys(),'Pistes manquantes')
    return valeurs

def segments(decal):
    """Réunir les segments successifs de même direction. Le retour est symétrique."""
    origine = decal[0]
    direction = None
    for a,b in zip(decal[:75],decal[1:76]):
        delta = b-a
        if not delta.any():continue
        suivant = delta/np.linalg.norm(delta)
        if direction is not None and not np.allclose(direction,suivant,rtol=0,atol=1e-12):
            yield origine,a-origine
            origine = a
        direction = suivant
    yield origine,decal[75]-origine

def collisions(p,porte,marche):
    """Valeur maximale de la course au contact, en mm. Ce n'est pas une profondeur."""
    b,lb = p['fixe']
    seuils = {}
    for groupe,decal in [('porte',porte),('marche',marche)]:
        a,la = p[groupe]
        for origine,delta in segments(decal):
            glisse = abs(delta[0])>abs(delta[2])
            phase = 'coulissement' if glisse else groupe
            axe = 0 if glisse else 2
            for i,j,u,v in balayage(a+origine,b,delta):
                mm = 1000*np.abs(origine[axe]+v*delta[axe])
                souple = np.isin(la[i],JOINTS)|np.isin(lb[j],JOINTS)
                for mat in np.unique(lb[j]):
                    for joint in (False,True):
                        q = (lb[j]==mat)&(souple==joint)
                        if q.any():
                            cle = (phase,'joint' if joint else 'rigide',str(mat))
                            seuils[cle] = max(seuils.get(cle,0),mm[q].max())
    return seuils

def grille(debut,fin):
    return np.arange(debut+PAS/2,fin,PAS)

def mesure(p,d,porte,marche):
    """Rayons perpendiculaires au flanc, du quai vers la médiane de la rame."""
    s,x,h = d['cote'],d['x'],d['largeur']*.5
    sens = [1,1,s]
    a,la = p['porte']
    b,lb = p['fixe']
    c,_ = p['marche']
    a = (a+porte[0])*sens
    b = b*sens
    c = c*sens
    erreurs = []
    def test(ok,message):
        if not ok:erreurs.append(message)
    test(c[:,:,1].max()+.003<a[:,:,1].min(),'marche au niveau du vantail')
    test(np.max((c+marche[75]*sens)[:,:,2])>1.6,'marche trop courte')
    test(abs((c[:,:,0].min()+c[:,:,0].max())*.5-x)<.001,'marche décentrée')
    # Vue de dessus et vue de face, sur le nez de marche sorti.
    nez = c+marche[75]*sens
    xm = grille(x-h+.075,x+h-.075)
    test(np.isfinite(projection(nez[:,:,[0,2,1]],xm,grille(1.51,1.60))).all(),
         'trou dans la marche')
    ym = grille(nez[:,:,1].min()+.004,nez[:,:,1].max()-.004)
    test(np.all(projection(nez,xm,ym)>projection(b,xm,ym,0.)),'marche sortie masquée')
    vitre = np.isin(la,VITRES)
    exiger(vitre.any(),'vitre absente')
    vv = a[vitre].reshape(-1,3)*sens
    test(np.allclose([vv.min(0),vv.max(0)],d['vitre'],rtol=0,atol=.0001),'vitre déplacée')
    peau = a[la==('Frenchberry' if d['rame']=='m' else 'Finition · FFFFFF')]
    exiger(len(peau)>0,'peau absente')
    test(np.allclose([peau.min((0,1))[:2],peau.max((0,1))[:2]],
                     np.array(d['peau'])[:,:2],rtol=0,atol=.0001),'contour du vantail')
    bas = max(d['bas'],d['seuil'])+.010
    haut = d['haut']-.044
    xx = grille(x-h,x+h)
    yy = grille(d['bas'],d['haut'])
    ouv = (np.abs(xx-x)<h-.042)&((yy[:,None]>bas)&(yy[:,None]<haut))
    coeur = (np.abs(xx-x)<h-.045)&((yy[:,None]>bas+.003)&(yy[:,None]<haut-.003))
    verre = projection(a[vitre],xx,yy)
    opaque = projection(a[~vitre],xx,yy)
    mobile = np.maximum(opaque,verre)
    fixe = np.full_like(mobile,-np.inf)
    caisse = ~np.isin(lb,JOINTS+('Porte · éclairage à quai',))
    stries = np.isin(lb,('Palier · inox brossé','Palier · sérigraphie'))
    obstacle = set()
    for j,iy,ix,z in rayons(b,xx,yy,0.):
        np.maximum.at(fixe,(iy,ix),z)
        # La rampe de sol et ses stries montent juste à l'intérieur du seuil.
        strie = stries[j] & (yy[iy]<bas+.007)
        gene = coeur[iy,ix] & (z>1.25) & caisse[j] & ~strie
        obstacle.update(lb[j[gene]].tolist())
    test(not obstacle,'obstacle dans la baie '+', '.join(sorted(obstacle)))
    test(np.isfinite(verre).sum()*PAS**2>.20,'vitre trop petite')
    clair = np.mean(~np.isfinite(opaque[np.isfinite(verre)]))
    test(clair>.90,'vitre obstruée')
    trous = coeur & (np.maximum(mobile,fixe)<1.25)
    test(not trous.any(),f'jour fermé {trous.sum()*PAS**2*1e4:.2f} cm²')
    # Sur cette projection, combien de cm² du vantail sont recouverts par
    # une pièce fixe débordant de plus de 3 mm à la fermeture ?
    cache = (fixe>mobile+.003)&np.isfinite(mobile)
    visible = cache.sum()*PAS**2*1e4
    # Toutes les clés, par translation en pixels du masque du vantail.
    # Le verre constitue également un obstacle au passage des voyageurs.
    libre = ouv & ~np.isfinite(fixe)
    plein = np.isfinite(mobile)
    def surface(dx):
        masque = np.zeros_like(plein)
        if abs(dx)<len(xx):
            if dx>=0:masque[:,dx:] = plein[:,:len(xx)-dx]
            else:masque[:,:dx] = plein[:,-dx:]
        return np.sum(libre & ~masque)*PAS**2
    valeurs,inv = np.unique(np.rint((porte[:,0]-porte[0,0])/PAS).astype(int),return_inverse=True)
    surfaces = np.array([surface(n) for n in valeurs])[inv]
    test(np.all(np.diff(surfaces[:76])>=-.002),'passage non progressif')
    test(surfaces[75]>.90*min(d['largeur']-.084,abs(d['courseX'])-.042)*(haut-bas),
         'passage final insuffisant')
    # Les roues proches des paliers 1N peuvent atteindre le bas des rampes.
    fixe_sol = np.isin(lb,('Palier · sol antidérapant','Palier · inox brossé'))
    autre = ~(np.char.startswith(lb,'Palier ·')|np.char.startswith(lb,'Porte ·'))
    z = grille(.05,1.3)
    xs = grille(x-h+.14,x+h-.14)
    def plancher(q):
        return projection(b[q][:,:,[0,2,1]],xs,z,bas-.02,bas+.12)
    sol = plancher(fixe_sol)
    test(np.isfinite(sol).all(),'trou dans le palier')
    test(not np.any(plancher(autre)>sol+.003),'pièce traversant le sol')
    return erreurs,(surfaces[75],clair,visible)

def verifier(glb,catalogue,rame,detail=False):
    m = Modele(glb/(rame+'.glb'))
    portes = [d for d in catalogue if d['rame']==rame]
    n = dict(m=9,oceane=8,duplex=8,atlantique=10,reseau=8,patrick=8,argent=10)[rame]
    codes = {(k,s) for k in range(1,n+1) if k!=4 or rame not in ('oceane','duplex')
             for s in (-1,1)}
    exiger(len(portes)==len(codes) and {(d['voiture'],d['cote']) for d in portes}==codes,
           'Relevé de portes incomplet')
    courbes = pistes(m,portes)
    pieces = list(surfaces(m))
    erreurs = {}
    courses = {}
    valeurs = []
    for d in portes:
        code = code_porte(d)
        p = voisinage(pieces,d)
        porte,marche = courbes['Porte_'+code],courbes['Marche_'+code]
        constats,val = mesure(p,d,porte,marche)
        valeurs.append(val)
        for cle,mm in collisions(p,porte,marche).items():
            phase,type_contact,mat = cle
            courses[cle] = max(courses.get(cle,0),mm)
            if type_contact=='rigide' and (phase=='coulissement' or mm>3):
                constats.append(f'{phase} touche {mat}')
        if detail:
            print(f'  {code} · libre {val[0]:.3f} m² · vitre {val[1]:.1%} · recouvert {val[2]:.1f} cm²',
                  *constats,sep=' / ',flush=True)
        for message in constats:
            erreurs.setdefault(message,[]).append(code)
    libre,clair,recouvert = np.array(valeurs).T
    print(f'{rame} · {len(portes)} accès × 301 clés · libre {libre.min():.3f}–{libre.max():.3f} m²'
          f' · vitre libre ≥ {clair.min():.1%} · recouvert ≤ {recouvert.max():.1f} cm²',flush=True)
    for (phase,type_contact,mat),mm in sorted(courses.items()):
        print(f'  {phase} · {type_contact} · {mat} · dernier contact à {mm:.2f} mm')
    for message,liste in erreurs.items():
        acces = 'tous les accès' if len(liste)==len(portes) else ' '.join(liste)
        print(f'  ÉCHEC {message} ({acces})')
    return not erreurs

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('glb',type=Path)
    parser.add_argument('baies',type=Path)
    parser.add_argument('--rames',choices=FAMILLES+HISTORIQUES,nargs='+',default=FAMILLES)
    parser.add_argument('--detail',action='store_true')
    args = parser.parse_args()
    catalogue = json.loads(args.baies.read_text(encoding='utf-8'))
    ok = [verifier(args.glb,catalogue,r,args.detail) for r in args.rames]
    return int(not all(ok))

if __name__=='__main__':
    raise SystemExit(main())
