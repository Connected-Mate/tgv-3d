"""Convertir les produits de couleur glTF en textures autonomes pour Apple.

Certains lecteurs USD décodent la texture et ignorent le multiplicateur
UsdUVTexture.scale ou le primvar de couleur. On conserve les UV des cartes
de normales et on prépare le produit en espace linéaire avant encodage sRGB.
"""
import numpy as np
from pathlib import Path
import OpenImageIO as oiio
from nuancier import palette

oiio.attribute('threads',1)
BLANC=(1.,1.,1.,1.)

def lire(fichier):
    opt=oiio.ImageSpec()
    opt.attribute('oiio:UnassociatedAlpha',1)
    inp=oiio.ImageInput.open(str(fichier),opt)
    if not inp:
        raise ValueError(f'Texture illisible {fichier.name}')
    try:
        p=inp.read_image(format=oiio.UINT8)
    finally:
        inp.close()
    h,w,n=p.shape
    if n==4:
        return p
    if n not in [1,2,3]:
        raise ValueError(f'Nombre de canaux inattendu {n}')
    rgb=p if n==3 else np.broadcast_to(p[:,:,:1],(h,w,3))
    alpha=p[:,:,1:2] if n==2 else np.full((h,w,1),255,dtype=np.uint8)
    return np.concatenate([rgb,alpha],axis=2)

def ecrire(fichier,pixels):
    h,w,n=pixels.shape
    assert n in (3,4) and pixels.dtype==np.uint8
    if n==4 and np.all(pixels[:,:,3]==255):
        pixels=pixels[:,:,:3]
        n=3
    opt=oiio.ImageSpec(w,h,n,oiio.UINT8)
    opt.attribute('oiio:UnassociatedAlpha',1)
    opt.attribute('oiio:ColorSpace','sRGB')
    opt.attribute('png:compressionLevel',5)
    opt.attribute('CompressionQuality',94)
    opt.attribute('jpeg:subsampling','4:4:4')
    out=oiio.ImageOutput.create(str(fichier))
    if not out or not out.open(str(fichier),opt):
        raise ValueError(f'Création impossible de {fichier.name}')
    try:
        if not out.write_image(np.ascontiguousarray(pixels)):
            raise ValueError(f'Encodage impossible de {fichier.name}')
    finally:
        out.close()

def teinter(pixels,facteur):
    # Table de conversion séparée pour chaque composante. L’alpha reste linéaire.
    x=np.arange(256,dtype=float)[:,None]/255.
    teinte=np.asarray(facteur)
    rgb=np.where(x<.04045,x/12.92,((x+.055)/1.055)**2.4)*teinte[:3]
    courbe=np.where(rgb<=.0031308,12.92*rgb,1.055*rgb**(1/2.4)-.055)
    lut=np.rint(255*np.clip(np.hstack([courbe,x*teinte[3]]),0,1)).astype(np.uint8)
    return lut[pixels,np.arange(4)]

def coloration(modele,primitive,matiere,images,uv_source):
    """Renvoie le facteur, le nom éventuel d'une texture et ses coordonnées."""
    a=primitive['attributes']
    pbr=matiere.get('pbrMetallicRoughness',{})
    facteur=tuple(pbr.get('baseColorFactor',BLANC))
    info=pbr.get('baseColorTexture')
    c=None
    if 'COLOR_0' in a:
        source=modele.tableau(a['COLOR_0'])
        c=np.ones((len(source),4),dtype=np.float32)
        c[:,:source.shape[1]]=source
        c*=facteur
        if matiere.get('alphaMode','OPAQUE')=='OPAQUE':
            c[:,3]=1
        if np.max(np.ptp(c,axis=0))<1e-6:
            facteur=tuple(c[0].tolist())
            c=None
    if c is None and (info is None or np.allclose(facteur,BLANC,atol=1.e-6)):
        return facteur,None,None
    if info is None:
        pixels,uv=palette(c,modele.faces(primitive))
    else:
        d=modele.doc
        img=d['images'][d['textures'][info['index']]['source']]
        fichier=Path(images.dossier)/('teinte.png' if img['mimeType']=='image/png' else 'teinte.jpg')
        fichier.write_bytes(modele.bloc(img['bufferView']))
        base=lire(fichier)
        if c is None:
            pixels,uv=teinter(base,facteur),None
        else:
            from tramage import cuire
            pixels,uv=cuire(base,uv_source,c,modele.faces(primitive))
    if uv is not None:
        uv=np.asarray(uv,dtype=np.float32)
        if uv.shape!=(len(c),2) or not np.isfinite(uv).all():
            raise ValueError('Texture sans coordonnées valides')
        uv=uv.copy()
        uv[:,1]=1-uv[:,1]
    return BLANC,images.cuire(pixels, c is not None and info is not None),uv
