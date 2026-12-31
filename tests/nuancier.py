from pathlib import Path
import numpy as np,sys
librairie = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(librairie / 'forge'))
from modele import Modele

def lots():
    for path in sorted((librairie/'glb').glob('*.glb')):
        if sys.argv[1:] and path.stem not in sys.argv[1:]: continue
        model=Modele(path)
        for mesh in model.doc['meshes']:
            for p in mesh['primitives']:
                a=p['attributes']
                mat=model.doc['materials'][p['material']]
                base=mat.get('pbrMetallicRoughness',{})
                if 'COLOR_0' not in a or 'baseColorTexture' in base:continue
                c=np.ones((model.doc['accessors'][a['COLOR_0']]['count'],4),dtype='f')
                colors=model.tableau(a['COLOR_0'])
                c[:,:colors.shape[1]]=colors
                c*=np.array(base.get('baseColorFactor',[1.,1.,1.,1.]),dtype='f')
                if np.all(c==c[0]):continue
                yield path.stem,mat['name'],c,model.faces(p)

from nuancier import palette
import time

def gamma(x):
    v=np.clip(x,0.,1.)
    t=v[:,:3]
    t[:]=np.where(t<=.0031308,12.92*t,1.055*t**(1/2.4)-.055)
    return 255.*v

def bilan(texture,uv,c):
    xy=uv.astype(float)*texture.shape[1::-1]-.5
    i,j=np.floor(xy).astype(int).T
    a,b=(xy-np.column_stack((i,j))).T[:,:,None]
    couleur=(1-b)*((1-a)*texture[j,i]+a*texture[j,i+1])+b*((1-a)*texture[j+1,i]+a*texture[j+1,i+1])
    return np.max(abs(gamma(couleur)-gamma(c)),axis=1),np.max(abs(couleur-c)*255,axis=1)

def controle():
    maxdims=0
    tons=[]
    der=[]
    pics=[]
    deb=time.perf_counter()
    yeux=[]
    metaux=[]
    duree=0
    for fichier,nom,c,t in lots():
        start=time.perf_counter()
        p,u=palette(c,t)
        duree+=time.perf_counter()-start
        assert p.dtype==np.uint8 and p.ndim==3 and p.shape[2]==4
        assert u.dtype==np.float32 and u.shape==(len(c),2) and u.min()>=0 and u.max()<=1
        maxdims=max(maxdims,*p.shape)
        x=p.astype(float)/255.
        rgb=x[:,:,:3]
        rgb[:]=np.where(rgb<=.04045,rgb/12.92,((rgb+.055)/1.055)**2.4)
        es,ls=bilan(x,u,c)
        ef,lf=bilan(x,u[t].mean(axis=1),c[t].mean(axis=1))
        tons.append((es,ef,ls,lf))
        if 'Lentilles' in nom:yeux.append(max(es.max(),ef.max()))
        if nom.startswith(('Inox','Jante','Frette','Disque','Acier','Bogie')):metaux.append(np.concatenate((es,ef)))
        der.append((float(max(es.max(),ef.max())),nom,fichier,len(c),p.shape))
        pics.append((p.size/4,nom,fichier,p.shape))
    print(len(tons),'lots',len(set(b[2] for b in pics)),'fichiers avec couleurs',sum(b[0] for b in pics)/1e6,'Mpx','palette',round(duree,2),'s','total',round(time.perf_counter()-deb,2),'s')
    print('grands',sorted(pics,reverse=True)[:3])
    print('pire erreur sRGB',sorted(der,reverse=True)[:10])
    for label,a in zip(['sRGB sommets','sRGB faces','lin sommets','lin faces'],zip(*tons)):
        v=np.concatenate(a)
        print(label,len(v),np.round([v.mean(),*np.percentile(v,[90,99,99.9,100])],4),'err>2',int((v>2).sum()))
    if yeux:print('Lentilles',len(yeux),'max',max(yeux))
    if metaux:print('Métaux',len(metaux),'p99 et max',np.percentile(np.concatenate(metaux),[99,100]))
    for f in ('duplex','atlantique','m-salon-1'):
        liste=[a[0] for a in der if a[2]==f and (f=='m-salon-1' or a[1]=='Finition · FFFFFF')]
        if liste:print('max',f,len(liste),max(liste))
if __name__=='__main__':controle()
