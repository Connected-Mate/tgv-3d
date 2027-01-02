"""Relevé des portes dans les GLB de la flotte à quai. Dépendance NumPy.

Depuis la racine du dépôt, sur les cinq exports avant découpe des portes
(assemblages/<série>/exterieur.glb), pour régénérer forge/ouvrants.json :
    python3 -B forge/ouvrants.py

Les rames animées de glb/ ont déjà été découpées. Pour les utiliser telles
quelles, garder le relevé fourni. Pour traiter de nouveaux exports bruts,
--source indique le dossier des cinq séries et --sortie le fichier à écrire.
On peut remplacer uniquement les exports Réseau et Atlantique, en gardant
les trois autres dans assemblages/ et en régénérant la liste complète :
    python3 -B forge/ouvrants.py --un-niveau NOUVEL_EXPORT

Toutes les coordonnées sont en mètres dans le monde GLB. Les plages mobiles
et doublure sont [indiceNoeud, indicePrimitive, premierTriangle, nombre],
indices à partir de zéro, avant toute modification des primitives. Les
doublures sont les tunnels actuels des baies. À raccourcir ou retirer pour
ne pas les laisser suspendus dans le passage. Le seuil et le cadre restent
sur la caisse. La peau et la vitre sont données par leurs deux coins XYZ
extrêmes. Le profil de la peau liste Y et Z signé au point le plus extérieur
de chaque rangée de sommets. Les valeurs de profondeur et de course sont
des estimations de mise en scène, pas des spécifications du constructeur.
La sortie transversale précède la translation longitudinale.

Sources de forme : fleet/duplex.mjs (coach), atlantique.mjs (vestibule),
horizon.mjs (encadrement) et seuil.mjs, complétées par le maillage exporté.
Le sens vers la poignée et le recouvrement partiel de la baie des 2N
s'appuient sur la photographie de Remontees de la voiture 8 à Valence :
https://commons.wikimedia.org/wiki/File:TGV_2N2_Nice-Lyon_en_gare_de_Valence_TGV_voie_4_(1).jpg
Pour le M et les rames à un niveau, le sens est estimé d'après les verrous,
le dégagement longitudinal et les glissières visibles des modèles.
"""
import argparse
from pathlib import Path
import struct
import json
import numpy as np

DOSSIER = Path(__file__).resolve().parent
ASSEMBLAGES = DOSSIER.parent / "assemblages"

def primitives(fichier):
    data = fichier.read_bytes()
    n = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20+n])
    raw = memoryview(data)[28+n:]
    def tableau(i):
        a = doc["accessors"][i]
        b = doc["bufferViews"][a["bufferView"]]
        dtype = np.dtype({5126:"<f4",5125:"<u4",5123:"<u2",5121:"u1"}[a["componentType"]])
        dim = {"VEC3":3,"SCALAR":1}[a["type"]]
        return np.ndarray((a["count"], dim), dtype, raw,
            b.get("byteOffset", 0) + a.get("byteOffset", 0),
            (b.get("byteStride", dim*dtype.itemsize), dtype.itemsize))
    def descendre(i, monde):
        node = doc["nodes"][i]
        assert not {"translation","rotation","scale"}.intersection(node)
        if "matrix" in node:
            monde = monde @ np.reshape(node["matrix"], (4,4)).T
        if "mesh" in node:
            for j, p in enumerate(doc["meshes"][node["mesh"]]["primitives"]):
                v = tableau(p["attributes"]["POSITION"]) @ monde[:3,:3].T + monde[:3,3]
                ids = tableau(p["indices"]).ravel() if "indices" in p else np.arange(len(v))
                yield i,j,doc["materials"][p["material"]]["name"],v,ids.reshape(-1,3)
        for k in node.get("children",[]):
            yield from descendre(k,monde)
    for k in doc["scenes"][doc.get("scene",0)]["nodes"]:
        yield from descendre(k,np.eye(4))

# Les champs courseX, courseZ et profondeur sont des propositions visuelles.
# Les cotes de peau sont lues dans les GLB, dans le repère monde, en mètres.
SERIES = dict(m='M', duplex='2N', oceane='2N', reseau='1N', atlantique='1N')
HISTORIQUES = ('patrick','argent')
NB = dict(m=9, duplex=8, oceane=8, reseau=8, atlantique=10, patrick=8, argent=10)
LETTRES = {'Marquage · Ancienne classe 1','Marquage · Ancienne classe 2','Marquage · Ancien bar'}
PEAU = {'M':'Frenchberry','2N':'Finition · FFFFFF','1N':'Finition · FFFFFF'}
MATERIAUX = {
    'M': {'Frenchberry', 'Joints', 'Carbone','Inox','Email Vitre','Baie Inoui',
          'Poignee','Identite Remorque','Aluminium','Afficheur Inoui',
          'Remorque • soufflets, seuil et gouttière','Joint écran',
          'Profilé inox','Couronne de commande'},
    '2N': {'Finition · FFFFFF','Métal · CBCDD3','Finition · 7D848A',
           'Finition · 595C63','Finition · 22242B','Finition · 15181E','Vitrage · baie voyageurs'},
    '1N': {'Finition · FFFFFF','Finition · BE0A43','Finition · 171A1C','Métal · 71777C',
           'Vitrage · baie voyageurs','Finition · 11151C','Finition · E8C456','Métal · BAC3C9'}
}
DOUBLURE = 'Salon · sous les baies'
SEUIL = 'Inox · profilé de seuil'

def plages(i,j,faces):
    if not len(faces): return []
    return [[i,j,int(g[0]),len(g)] for g in np.split(faces,np.flatnonzero(np.diff(faces)!=1)+1)]

def jeu_transversal(pieces, porte):
    """Borne prudente après déboîtement, avant le coulissement.

    On projette tous les triangles fixes pouvant recouper le balayage XY,
    sans rogner leurs sommets. On prend le point le plus extérieur de cet
    ensemble, et le point le plus intérieur du vantail épaissi côté caisse.
    La mesure suppose que le tunnel de vitrage originel est retiré.
    """
    x,s = porte['x'], porte['cote']
    debut = x+min(0,porte['courseX'])-porte['largeur']*.5
    fin = x+max(0,porte['courseX'])+porte['largeur']*.5
    interieur = min(s*bord[2] for bord in porte['peau'])+abs(porte['courseZ'])-porte['profondeur']
    obstacle = 0.
    for i,j,nom,v,f,a,b in pieces:
        if a>fin or b<debut or (v[:,2]*s).max()<obstacle:
            continue
        p = v[f]
        fixe = ((p[:,:,0].min(1)<fin) & (p[:,:,0].max(1)>debut) &
                (p[:,:,1].min(1)<porte['haut']) & (p[:,:,1].max(1)>porte['bas']))
        for u,w,k,c in porte['mobiles']+porte['doublure']:
            if (u,w)==(i,j):
                fixe[k:k+c] = False
        if fixe.any():
            obstacle = max(obstacle,(s*p[fixe,:,2]).max())
    return round(float(interieur-obstacle),6)

def releve(rame, source=ASSEMBLAGES):
    ancien = rame in HISTORIQUES
    serie = '1N' if ancien else SERIES[rame]
    selection = MATERIAUX[serie] | {DOUBLURE}
    if ancien:
        selection = selection | LETTRES
    pieces = [(i,j,n,v,f,v[:,0].min(),v[:,0].max()) for i,j,n,v,f in primitives(source/rame/'exterieur.glb')
              ]
    seuils = sorted([(round(float((v[:,0].min()+v[:,0].max())*.5),4),v)
                     for i,j,n,v,f,a,b in pieces if n == SEUIL])
    voitures = [i for i in range(1,NB[rame]+1) if i!=4 or serie!='2N']
    assert len(voitures)==len(seuils)
    for num,(x,seuil) in zip(voitures,seuils):
        locales = [(i,j,n,v[f]) for i,j,n,v,f,a,b in pieces if a<=x+.695 and b>=x-.695
                   and n in selection]
        for s in (-1,1):
            mobiles,doublure,peau,verre = [],[],[],[]
            for i,j,n,p in locales:
                dx = np.abs(p[:,:,0]-x).max(axis=1)
                lo = p[:,:,1].min(axis=1)
                hi = p[:,:,1].max(axis=1)
                # Reprendre la profondeur dans le plan des vitrages pour le
                # tri des accessoires. Le profil de la porte conserve ses
                # coordonnées mesurées sur le bas de caisse incliné.
                devers = np.clip((1.58-p[:,:,1])*(.047/.636),0.,.047) if serie=='1N' else 0
                z = (s*p[:,:,2]+devers).min(axis=1)
                if n == DOUBLURE:
                    masque = (dx<.4)&(lo>1.2)&(hi<2.6)&(z>1.30)
                    doublure.extend(plages(i,j,np.flatnonzero(masque)))
                    continue
                if n == PEAU[serie]:
                    masque = (dx<.6721)&(lo>.5979)&(hi<2.8901)&(z>1.38)
                    peau.append(p[masque])
                elif serie == 'M':
                    masque = (dx<.59)&(lo>1.24)&(hi<2.63)&(z>1.454)
                elif serie == '2N':
                    masque = (dx<.532)&(lo>1.20)&(hi<2.10)&(z>1.478)
                else:
                    masque = (dx<.5891)&(lo>.8799)&(hi<2.8061)&(z>1.4717)
                    if n=='Finition · 11151C': masque &= z>1.484
                if n in ('Vitrage · baie voyageurs','Baie Inoui'):
                    verre.append(p[masque])
                mobiles.extend(plages(i,j,np.flatnonzero(masque)))
            pts = np.concatenate(peau).reshape(-1,3)
            vitre = np.concatenate(verre).reshape(-1,3)
            def limites(v):
                return np.round(np.stack((v.min(0),v.max(0))),6).tolist()
            bas, haut = pts[:,1].min(), pts[:,1].max()
            largeur = np.ptp(pts[:,0])
            assert abs(largeur-{'M':1.344,'2N':1.129,'1N':1.179}[serie])<.0001
            def valeur(a): return round(float(a),6)
            # Profil de la face au droit des rangées de son maillage.
            # Z le plus extérieur sur chaque ligne de sommet.
            profil = {}
            for _,y,z in pts:
                k=valeur(y)
                profil[k]=max(profil.get(k,0),s*z)
            profil = [[y,valeur(s*z)] for y,z in sorted(profil.items())]
            z = np.interp((bas+haut)*.5,*np.array(profil).T)
            # Accès orientés selon la position des verrouillages et du rail.
            # Sur Atlantique, le sas de la voiture-bar est du côté de la V5.
            # Sur Réseau il jouxte la V3 et le vantail file vers la V5.
            derniere_vers_queue = {'m': 2, 'duplex': 3, 'oceane': 3, 'atlantique': 3, 'reseau': 4,
                                    'patrick': 3, 'argent': 3}
            sens = 1 if num <= derniere_vers_queue[rame] else -1
            course = {'M':1.365,'2N':.92,'1N':1.197}[serie]
            sortie = {'M':.112,'2N':.155,'1N':.111}[serie]
            # Le bord du vantail doit rester sur la même caisse.
            if serie == 'M':
                bord = 4.03
            elif serie == '2N':
                bord = 3.815
            else:
                bord = 21.845-(6.03 if rame in ('atlantique','argent') else 5.95) if num in (1, NB[rame]) else 18.70-2.93
            libre = bord-largeur*.5-course
            assert libre>.2
            # Contrôles destinés à détecter une modification des regroupements.
            compte = sum(g[3] for g in mobiles),sum(g[3] for g in doublure)
            attendus = {'M':[(3728,80),(3730,80)],'2N':[(1518,160)],'1N':[(1578,208)]}
            # Le portillon de service n'a pas la sous-couche rouge
            # des portes voyageurs (170 triangles par vantail 1N).
            if serie == '1N' and num == 4:
                attendus['1N'] = [(1408,208)]
            # Vantail historique sans sous-couche rouge, avec le chiffre
            # de classe ou l'inscription BAR peint sur deux triangles.
            if ancien:
                # La découpe de la baie étroite dans les aplats de couleur
                # change avec le sens de coulissement, au raccord R3/R4.
                attendus['1N'] = [(1380 if num<=3 else 1396,208)]
            if compte not in attendus[serie]:
                raise ValueError(f"{rame} R{num} Z{s:+d} : décompte inattendu {compte}")
            porte = dict(rame=rame,voiture=num,cote=s,x=x,largeur=valeur(largeur),
                       bas=valeur(bas), haut=valeur(haut), z=valeur(z),
                       profondeur={'M':.055,'2N':.050,'1N':.047}[serie],
                       courseX=sens*course, courseZ=s*sortie, margeBoutCaisse=valeur(libre),
                       rayon={'M':.117,'2N':.040,'1N':0}[serie],
                       seuil=valeur(seuil[:,1].max()), peau=limites(pts), vitre=limites(vitre),
                       profil=profil, mobiles=mobiles,doublure=doublure)
            porte['jeuMinZ'] = jeu_transversal(pieces,porte)
            assert porte['jeuMinZ'] > .005
            yield porte

def main():
    parser = argparse.ArgumentParser(description='Relever les portes des cinq rames à quai.')
    parser.add_argument('--source', type=Path, default=ASSEMBLAGES,
                        help='Dossier des cinq exports bruts (assemblages/ par défaut)')
    parser.add_argument('--un-niveau', type=Path, help='Répertoire de remplacement Réseau et Atlantique')
    parser.add_argument('--sortie', type=Path, default=DOSSIER/'ouvrants.json',
                        help='Relevé à écrire (forge/ouvrants.json par défaut)')
    parser.add_argument('--historique',action='store_true',
                        help='Ne traiter que le Sud-Est et l’Atlantique gris et bleu')
    args = parser.parse_args()
    if args.historique and args.sortie.resolve() == (DOSSIER/'ouvrants.json').resolve():
        parser.error('Prévoir un relevé distinct avec --sortie pour les rames historiques.')
    portes = []
    rames = dict.fromkeys(HISTORIQUES, '1N') if args.historique else SERIES
    for rame,serie in rames.items():
        source = args.un_niveau if serie=='1N' and args.un_niveau else args.source
        fichier = source / rame / 'exterieur.glb'
        if not fichier.is_file():
            parser.error(f"Export avant découpe manquant {fichier}. Préciser --source.")
        groupe = list(releve(rame,source))
        assert len(groupe)==2*(NB[rame]-(serie=='2N'))
        assert len(set((p['voiture'],p['cote']) for p in groupe))==len(groupe)
        for a,b in zip(groupe[::2],groupe[1::2]):
            assert a['x']==b['x'] and a['courseX']==b['courseX']
            assert a['courseZ']==-b['courseZ']
            assert abs(a['z']+b['z'])<.001
        print(rame,len(groupe),'vantaux, jeu transversal minimal', min(p['jeuMinZ'] for p in groupe),'m')
        portes.extend(groupe)
    args.sortie.write_text('[\n'+',\n'.join(json.dumps(p,ensure_ascii=False)
                         for p in portes)+'\n]\n',encoding='utf-8', newline='\n')

if __name__ == '__main__':
    main()
