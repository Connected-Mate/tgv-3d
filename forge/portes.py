"""Vantaux voyageurs sur la rame au repos. Deux séquences de six secondes, une par côté."""
from pathlib import Path
import argparse, json
from itertools import groupby
from math import sin,cos,pi
import numpy as np
from modele import Modele, TITRES, SERIES, FAMILLES, HISTORIQUES, SIMPLE, ATELIER_HISTORIQUE
from decouper import extraire, JEU, arcs, rayon_baie, cassette, profondeur_sas
from vestibule import _Atelier, vestibule
from peinture import calibrer

FINITION={
    'j':('Porte · joint de frappe','1E2024',.03,.68,0.),
    'i':('Porte · chants inox','888D91',.71,.318,0.),
    'o':('Porte · contreparement','DEDBD6',.091,.39,0.),
    'r':('Porte · profil caoutchouc','35383C',.025,.635,0.),
    'p':('Porte · passage','545056',.23,.54,0.),
    'b':('Porte · bande contrastée','F3D468',.19,.46,0.),
    'l':('Porte · éclairage à quai','FFE8C9',.01,.31,.89),
    'a':('Porte · avertisseur','FFAF41',.093,.326,.56),
    'v':('Porte · bouton','A5E6A3',.062,.204,.33)
}
COURSE=6.

def sens(porte):
    return 'G' if porte['cote']>0 else 'D'

def numero(porte):
    return f"R{porte['voiture']:02d}_{sens(porte)}"

def point_de_peau(porte,y):
    # La cote extérieure est mesurée sur les triangles de chaque panneau.
    courbe=np.array(porte['profil'])
    return float(np.interp(y,courbe[:,0],np.abs(courbe[:,1])))

def surface(g,mat,a,b,c,d):
    for u,v,w in [(a,b,c),(a,c,d)]:
        n=np.cross(np.asarray(v)-u,np.asarray(w)-u)
        r=np.linalg.norm(n)
        if r>1.e-11:g.plan(mat,[u,v,w],n/r)

def bords(d,source,fragments):
    """Les deux arêtes extérieures, biseau compris, sans modifier la peau."""
    nom='Frenchberry' if d['rame']=='m' else 'Finition · FFFFFF'
    peau=np.vstack([source.tableau(p['attributes']['POSITION']) for p in fragments
                    if source.doc['materials'][p['material']]['name']==nom])
    x,y,z=peau.astype(float).T
    r=d['rayon']
    dx=np.abs(x)-d['largeur']*.5+r
    dy=np.maximum(0.,r-np.minimum(y,d['haut']-d['bas']-y))
    bord=(dx>-.00005)&(np.abs(np.hypot(dx,dy)-r)<.00005)
    lignes={}
    for sens in (-1,1):
        m=bord&(sens*x>0)
        yy,i=np.unique(y[m],return_index=True)
        assert abs(yy[0])<.00005 and abs(yy[-1]+d['bas']-d['haut'])<.00005
        yy[0],yy[-1]=0.,d['haut']-d['bas']
        lignes[sens]=yy+d['bas'],x[m][i]+d['x'],z[m][i]+d['z']
    return lignes

def joint_hublot(g,d,source,fragments,z):
    """Réutiliser le vrai contour du vitrage, y compris les rayons en angle.

    Les vitrages des Duplex suivent la courbure du vantail. Ceux du M
    comptent sept sommets de front, au lieu de deux pour les autres séries.
    """
    verre,=[source.tableau(p['attributes']['POSITION']) for p in fragments
            if source.doc['materials'][p['material']]['name'] in ('Vitrage · baie voyageurs','Baie Inoui')]
    points=np.unique(verre.astype(float),axis=0)+[d['x'],d['bas'],d['z']]
    ys,n=np.unique(points[:,1],return_counts=True)
    if not np.all(n==(7 if d['rame']=='m' else 2)) or len(ys)<8:
        raise ValueError(f'Contour de hublot non reconnu sur {d["rame"]} {numero(d)}')
    lignes=points[np.lexsort((points[:,0],points[:,1]))].reshape(len(ys),n[0],3)
    x=lignes[:,[0,-1],0]
    cx,cy=(x.max()+x.min())*.5,(ys[-1]+ys[0])*.5
    def contour(retrait):
        return (cy+(ys-cy)*(1-2*retrait/np.ptp(ys)),
                cx+(x-cx)*(1-2*retrait/np.ptp(x)))
    # Deux lèvres et une gorge sombre. Le joint rejoint le vitrage
    # au nu de sa surface sans faire ressortir la tôle colorée en biais.
    s=d['cote']
    def boucle(retrait,haut):
        yy,xx=contour(retrait)
        def rive(k,j):
            y=yy[j]
            if haut is None:
                zz=np.interp(y,ys,lignes[:,k,2])-s*.00005
            else:
                zz=z(y)-s*haut
            return xx[j,k],y,zz
        return [rive(-1,j) for j in range(len(yy))]+[rive(0,j) for j in reversed(range(len(yy)))]
    clair=.011 if d['rame']!='m' else .012
    profils=[boucle(-.019,0.),boucle(-.015,.003),boucle(-.010,.003),
             boucle(-.008,.0018),boucle(.007,.0018),boucle(clair,-.001),
             boucle(clair,None)]
    for p,q,mat in zip(profils,profils[1:],('r','r','j','j','r','j')):
        for i in range(len(p)):
            face=[p[i-1],p[i],q[i],q[i-1]]
            surface(g,mat,*(face if s<0 else face[::-1]))
    return contour(-.019)


def accastillage(g,d,z):
    """Platine, poussoir et protection basse fixés sur le revers mobile.

    Les cotes des pièces de détail sont des estimations. Les emboutis
    suivent le galbe de la face interne, y compris au pied de la porte.
    """
    s=d['cote']
    demi=d['largeur']*.5
    sens_vers_caisse=-1 if d['courseX']<0 else 1
    cx=d['x']+sens_vers_caisse*(demi-.127)
    cy=d['bas']+(d['haut']-d['bas'])*.39
    def coin(x,y,w,h,r,nb=3):
        points=[]
        for i,(u,v) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
            for j in range(nb+1):
                a=(i+j/nb)*pi/2.
                points.append((x+u*(w*.5-r)+r*cos(a),y+v*(h*.5-r)+r*sin(a)))
        return points
    def disque(x,y,r,n=18):
        return [(x+cos(2*pi*j/n)*r,y+sin(2*pi*j/n)*r) for j in range(n)]
    def sommet(p,ep):
        x,y=p
        return (x,y,z(y)-s*ep)
    def profil(coupes,face):
        precedent=None
        for mat,forme,ep in coupes:
            courbe=[sommet(p,ep) for p in forme]
            if precedent:
                for i in range(len(courbe)):
                    pts=[precedent[i-1],precedent[i],courbe[i],courbe[i-1]]
                    surface(g,mat,*(pts if s<0 else pts[::-1]))
            precedent=courbe
        if face:
            g.plan(face,precedent if s<0 else precedent[::-1],(0,0,-s))
    def pastille(x,y,r,ep,mat,n=18):
        p=[sommet(v,ep) for v in disque(x,y,r,n)]
        g.plan(mat,p if s<0 else p[::-1],(0,0,-s))
    if d['rame'] in HISTORIQUES:
        # Platine vissée et poussoir à faible saillie. La forme exacte de la
        # commande des années 1980 est interprétée, sans rétroéclairage vert.
        profil([(None,coin(cx,cy,.097,.153,.009),-.0004),
                ('r',coin(cx,cy,.096,.152,.009),.003),
                ('i',coin(cx,cy,.089,.145,.006),.006)],'i')
        for signe in (-1,1):
            pastille(cx,cy+signe*.058,.0045,.0067,'r',10)
            pastille(cx,cy+signe*.058,.003,.007,'i',8)
        profil([(None,disque(cx,cy,.033),.0058),('j',disque(cx,cy,.031),.010),
                ('i',disque(cx,cy,.025),.012),('r',disque(cx,cy,.021),.012),
                ('v',disque(cx,cy,.018),.015)],'v')
    else:
        profil([(None,coin(cx,cy,.116,.226,.025),-.0005),
                ('r',coin(cx,cy,.114,.224,.024),.0035),
                ('i',coin(cx,cy,.106,.216,.020),.007)],'i')
        for signe in (-1,1):
            pastille(cx,cy+signe*.088,.0046,.0074,'r',10)
            pastille(cx,cy+signe*.088,.0033,.0079,'i',8)
        profil([(None,disque(cx,cy,.044),.0068),('j',disque(cx,cy,.042),.012),
                ('r',disque(cx,cy,.038),.014),('v',disque(cx,cy,.029),.014),
                ('i',disque(cx,cy,.025),.017)],'j')
        for k in (-1,1):
            x0=cx+k*.008
            # Deux chevrons clairs dans l'axe du coulissement.
            for t in (1,-1):
                points=[(x0,cy+t*.011),(x0+k*.012,cy),(x0+k*.006,cy),(x0,cy+t*.006)]
                if k*t<0:points.reverse()
                g.plan('b',[sommet(v,.0173) for v in (points if s>0 else points[::-1])],(0,0,-s))
    # Plinthe découpée par morceaux pour suivre le changement de pente
    # de la tôle. Pas de grand polygone plaqué à travers le galbe.
    bas=max(d['seuil'],d['bas'])+.044
    haut=bas+.132
    gauche,droite=d['x']-demi+.061,d['x']+demi-.061
    pli=[y for y,_ in d['profil'] if bas+.0001<y<haut-.0001]
    niveaux=sorted({bas,bas+.004,haut-.004,haut,*pli})
    for i,(a,b) in enumerate(zip(niveaux,niveaux[1:])):
        if b-a<1.e-6:continue
        rel=lambda y:min(.0016,(y-bas)*.4,(haut-y)*.4)+.0001
        face=[sommet((u,y),rel(y)) for u,y in ((gauche,a),(droite,a),(droite,b),(gauche,b))]
        surface(g,'p' if i in (0,len(niveaux)-2) else 'i',*(face if s<0 else face[::-1]))
    for x in (gauche+.029,d['x'],droite-.029):
        for y in (bas+.024,haut-.024):
            pastille(x,y,.0036,.00195,'p',8)


def panneau(d,source,fragments):
    lignes=bords(d,source,fragments)
    # Conserver le hublot et les éléments rapportés sur le vantail.
    # Les chants et le parement de revers suivent la courbure de la peau.
    g=_Atelier((-d['x'],-d['bas'],-d['z']))
    x,s,h,f,demi=d['x'],d['cote'],d['haut'],d['bas'],d['largeur']*.5
    e=d['profondeur']
    def z(y,u=1.):return s*(point_de_peau(d,y)-(.002+u*(e-.002)))
    niveaux,rives=joint_hublot(g,d,source,fragments,z)
    plage=sorted({*np.linspace(f,h,18),*lignes[-1][0],*lignes[1][0],*niveaux})
    def rive(k,y):
        return np.interp(y,niveaux,rives[:,k]),y,z(y)
    def champ(v,y,t=1.):
        yy,xx,zz=lignes[v]
        face=np.interp(y,yy,zz)
        return np.interp(y,yy,xx),y,face+t*(z(y)-face)
    def sens_face(mat,l1,l2,r1,r2):
        pts=[l1,r1,r2,l2]
        surface(g,mat,*(pts if s<0 else pts[::-1]))
    for bas,haut in zip(plage,plage[1:]):
        if haut-bas<1.e-6:continue
        for direction in [-1,1]:
            for u,v,mat in [(0,.25,'j'),(.25,.78,'i'),(.78,1.,'r')]:
                def p(y,t):return champ(direction,y,t)
                pts=[p(bas,u),p(haut,u),p(haut,v),p(bas,v)]
                surface(g,mat,*(pts if direction*s<0 else pts[::-1]))
        gb,gh=champ(-1,bas),champ(-1,haut)
        db,dh=champ(1,bas),champ(1,haut)
        if bas>=niveaux[0] and haut<=niveaux[-1]:
            sens_face('o',gb,gh,rive(0,bas),rive(0,haut))
            sens_face('o',rive(1,bas),rive(1,haut),db,dh)
        else:sens_face('o',gb,gh,db,dh)
    for y in [f,h]:
        points=[champ(-1,y),champ(-1,y,0),champ(1,y,0),champ(1,y)]
        surface(g,'j',*(points if (y==h)==(s>0) else points[::-1]))
    accastillage(g,d,z)
    finitions = FINITION
    if d['rame'] in HISTORIQUES:
        teinte = 'D6B275' if d['rame']=='patrick' else 'CDD0BE'
        finitions = dict(FINITION,v=('Porte · bouton',teinte,.2,.36,0.))
    return list(g.livrer(finitions))

def cadre(d):
    x,h=d['x'],d['largeur']*.5
    s=d['cote']
    fond=profondeur_sas(d)
    seuil=max(d['seuil'],d['bas'])+.012
    haut=d['haut']-.045
    g=_Atelier((0.,0.,0.))
    # Les lèvres du joint forment une butée derrière le contreparement.
    # Les tableaux rejoignent le palier, en suivant le galbe du vantail.
    n=arcs(d)
    ri=.012 if n else 0.
    rayon_joint=.070 if d['rame']=='m' else ri
    contour=[]
    for j,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
        r=rayon_baie(d,sy)
        cy=(d['haut']-r if sy>0 else d['bas']+r)
        ci=(haut-ri if sy>0 else seuil+ri)
        for k in range(n+1):
            t=(j+k/max(n,1))*pi/2
            a,b=(cos(t),sin(t)) if n else (sx,sy)
            u=x+sx*(h-r)+a*(r+JEU),cy+b*(r+JEU)
            v=x+sx*(h-.042-ri)+a*ri,ci+b*ri
            # Le joint inférieur du M rejoint le rayon du panneau. Son
            # talon inox s'arrête sur le bord rectiligne du seuil.
            rj=rayon_joint if sy<0 else ri
            cj=seuil+rj if sy<0 else ci
            joint=x+sx*(h-.042-rj)+a*rj,cj+b*rj
            contour.append((u,v,joint))
        # Deux chants verticaux, échantillonnés de bas en haut ou inversement.
        if j in (1,3):
            for t in np.linspace(0,1,41)[1:-1]:
                y=cy-sy*t*(d['haut']-d['bas']-r-rayon_baie(d,-sy))
                yi=ci-sy*t*(haut-seuil-2*ri)
                yj=yi+(rayon_joint-ri)*(t if sy>0 else 1-t)
                contour.append(((x+sx*(h+JEU),y),(x+sx*(h-.042),yi),(x+sx*(h-.042),yj)))
    def profil(u,v,joint):
        def p(t,offset):
            xx=u[0]+t*(v[0]-u[0])
            yy=u[1]+t*(v[1]-u[1])
            z=point_de_peau(d,yy)-offset
            return xx,yy,s*z
        e=d['profondeur']+.008
        # Joue d'entrée noire, gorge caoutchouc, méplat inox, joint de frappe.
        return (p(0,.004),p(0,.015),p(0,e-.004),p(.08,e),
                p(.68,e),p(.74,e-.003),(*joint,s*(point_de_peau(d,joint[1])-e+.003)),(*joint,s*(fond-.002)))
    lignes=[profil(*points) for points in contour]
    for a,b in zip(lignes,lignes[1:]+lignes[:1]):
        for i,mat in enumerate(('j','r','j','i','r','j','j')):
            pts=[a[i],b[i],b[i+1],a[i+1]]
            surface(g,mat,*(pts if s>0 else pts[::-1]))
    g.bloc('l',x-h+.132,x+h-.132,haut-.020,haut-.010,s*(fond-.014),s*(fond-.004))
    if d['rame'] in ('duplex','oceane'):
        # Le profilé de seuil des 2N dépasse de 84 mm au-delà de la
        # peau. Refaire la face supérieure enlevée par la découpe.
        y=d['bas']-JEU
        g.plaque('i',1,y,s*(point_de_peau(d,y)-.004),s*1.4688,x-h+.04,x+h-.04,1)
        for z in (1.398,1.416,1.434,1.452):
            g.plaque('r',1,y+.0006,s*z,s*(z+.004),x-h+.056,x+h-.056,1)
    logement(g,d)
    return list(g.livrer(FINITION))

def logement(g,d):
    # La palette reste engagée dans une cassette à fond fermé, y compris
    # à pleine extension. La collerette masque les coupes de la jupe.
    w,t,z=cassette(d)
    s=d['cote']
    x=d['x']
    a,b=x-w-JEU,x+w+JEU
    bas,haut=t-.038,t+.005
    g.plaque('j',2,s*1.082,a,b,bas,haut,s)
    for y,k in [(bas,1),(haut,-1)]:
        g.plaque('r',1,y,s*1.082,s*(z-.085),a,b,k)
        g.bloc('j',a-.009,b+.009,y,y-.007*k,s*(z-.085),s*z)
        g.plaque('i',2,s*(z+.0005),a-.006,b+.006,y-.002*k,y-.004*k,s)
    for u,k in [(a,1),(b,-1)]:
        g.plaque('r',0,u,bas,haut,s*1.082,s*(z-.085),k)
        g.bloc('j',u,u-.009*k,bas,haut,s*(z-.085),s*z)

def palier_mobile(d):
    g=_Atelier((0,0,0))
    h,_,_=cassette(d)
    c=d['cote']
    # Le talon reste guidé sur 61 mm. Les bandes affleurent le nez de marche.
    g.bloc('i',-h,h,-.035,-.004,-.126*c,.174*c)
    g.bloc('r',-h+.005,h-.005,-.004,.0002,-.12*c,.174*c)
    for t in np.arange(-.103,.167,.018):
        g.bloc('p',-h+.008,h-.008,.0002,.0018,(t-.004)*c,(t+.004)*c)
    if d['rame'] in SIMPLE:
        # La tranche de la marche repliée est grise. Seule la surface
        # antidérapante, dégagée à l'ouverture, porte la bande de sécurité.
        g.bloc('i',-h,h,-.035,.0004,.174*c,.1875*c)
        g.bloc('b',-h+.005,h-.005,.0004,.0017,.174*c,.1865*c)
    else:
        g.bloc('b',-h,h,-.035,.0017,.174*c,.1875*c)
    return list(g.livrer(FINITION))

def lisse(t,a,b):
    f=min(1.,max(0.,(t-a)/(b-a)))
    return f**3*(10+f*(-15+6*f))

def trajectoire(d,instant):
    """Ouverture visuelle. Les courses ne sont pas des données mécaniques certifiées."""
    u=min(instant,COURSE-instant)
    return (d['courseX']*lisse(u,.747,2.4),0.,d['courseZ']*lisse(u,.164,.747))

def extension(d,instant):
    u=min(instant,COURSE-instant)
    return (0.,0.,d['cote']*.252*lisse(u,.0,.731))

def montage(source,portes,rame):
    desc=source.doc
    if rame in HISTORIQUES:
        desc['asset']['generator']=ATELIER_HISTORIQUE
    assert not desc.get('animations')
    assert len(source.racines)==1
    racine=source.racines[0]
    assert 'matrix' not in source.node[racine]
    source.node[racine]['name']=TITRES[rame]+' '+SERIES[rame]
    paires=[list(g) for k,g in groupby(sorted(portes,key=lambda p:(p['voiture'],p['cote'])),lambda p:p['voiture'])]
    calibrer(desc,rame)
    mobiles,chiffres=extraire(source,portes,paires)
    baie=source.noeud('Acces_voyageurs',racine)
    desc['scenes'][0]['name']=source.node[racine]['name']
    for paire in paires:
        n=paire[0]['voiture']
        p=source.noeud(f'Plateforme_R{n:02d}',baie)
        source.planches(f'Sas_R{n:02d}',p,vestibule(paire))
        for d in paire:
            source.planches('Dormant_'+numero(d),p,cadre(d))
    # Un seul clip pourra être lu ou figé sur un instant quelconque dans
    # les lecteurs glTF et USD. La vitrine donne aussi la main par côté.
    anim=dict(name='Accueil à quai · gauche puis droite',channels=[],samplers=[])
    desc['animations']=[anim]
    temps=np.arange(301)/25.
    delai=source.attribut(temps,animation=True)
    def animer(i,origine,fn,d):
        # Le côté opposé au quai reste fermé. Toutes les pistes portent
        # les deux poses de repos pour les lecteurs qui recalent les clips.
        debut=0 if d['cote']>0 else 150
        valeurs=np.tile(origine,(len(temps),1))
        valeurs[debut:debut+151]+=np.array([fn(d,t) for t in temps[:151]])
        source.node[i]['translation']=valeurs[0].tolist()
        s=dict(input=delai,output=source.attribut(valeurs,animation=True),interpolation='LINEAR')
        anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=i,path='translation')))
        anim['samplers'].append(s)
    for d,fragments in zip(portes,mobiles):
        code=numero(d)
        name='Porte_'+code
        centre=np.array([d['x'],d['bas'],d['z']])
        temps_reel=dict(voiture=d['voiture'],cote=sens(d),courseX=d['courseX'],courseZ=d['courseZ'])
        i=source.noeud(name,baie,mesh=source.maillage(name,fragments),extras=temps_reel)
        source.planches('Retour_'+code,i,panneau(d,source,fragments))
        animer(i,centre,trajectoire,d)
        p=source.planches('Marche_'+code,baie,palier_mobile(d))
        _,niveau,nez=cassette(d)
        animer(p,np.array([d['x'],niveau,(nez-.1905)*d['cote']]),extension,d)
    return chiffres

def executer(racine,sortie,fiche,ids):
    catalogue=json.loads(Path(fiche).read_text())
    for i in ids:
        portes=[d for d in catalogue if d['rame']==i]
        glb=Modele(Path(racine,i,'exterieur.glb'))
        chiffres=montage(glb,portes,i)
        f=Path(sortie,i+'.glb')
        glb.ecrire(f)
        print(TITRES[i], len(portes), 'accès', chiffres, len(glb.doc['animations'][0]['channels']), 'pistes',round(f.stat().st_size/1.e6,1),'Mo',flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    p.add_argument('ouvrants',type=Path)
    p.add_argument('sortie',type=Path)
    p.add_argument('--rames',nargs='+',choices=FAMILLES+HISTORIQUES,default=FAMILLES)
    a=p.parse_args()
    executer(a.source,a.sortie,a.ouvrants,a.rames)
