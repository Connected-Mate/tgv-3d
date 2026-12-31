"""Contrôle pixel à pixel d'une rame laquée. Usage : python3 controle_matite.py m.glb m.usdz"""
import hashlib
from pathlib import Path
import sys
import tempfile
import zipfile

import numpy as np
from pxr import Usd, UsdShade, UsdGeom
import pigments
from modele import Modele


def verifier(glb, usdz):
    modele = Modele(glb)
    d = modele.doc
    peintures = {i: m for i, m in enumerate(d['materials']) if m.get('extras', {}).get('finiTGV')}
    scene = Usd.Stage.Open(str(usdz.resolve()))
    trouves = set()
    cartes = {}

    def image(info):
        tex = d['textures'][info['index']]
        return modele.bloc(d['images'][tex['source']]['bufferView'])

    def source(nom, sortie):
        s, canal, _ = surface.GetInput(nom).GetConnectedSource()
        tex = UsdShade.Shader(s.GetPrim())
        assert canal == sortie and tex.GetIdAttr().Get() == 'UsdUVTexture', nom
        assert tex.GetInput('sourceColorSpace').Get() == 'raw', nom
        assert tex.GetInput('st').GetConnectedSource()[0].GetInput('varname').Get() == 'st', nom
        return tex, tex.GetInput('file').Get().path

    with zipfile.ZipFile(usdz) as archive, tempfile.TemporaryDirectory() as tmp:
        fichier = Path(tmp) / 'carte.png'
        # Plusieurs pièces partagent un nom de finition sans partager le même métal.
        # Suivre les affectations réelles, dans l'ordre des nœuds de chaque scène.
        parties = ((i, j, p['material']) for i, n, _ in modele.descendants() if 'mesh' in n
                   for j, p in enumerate(d['meshes'][n['mesh']]['primitives']))
        maillages = (p for p in scene.Traverse() if p.IsA(UsdGeom.Mesh))
        liaisons = {}
        for (i, j, k), mesh in zip(parties, maillages, strict=True):
            assert mesh.GetName() == f'Partie_{j:02d}', mesh.GetPath()
            nom_noeud = modele.node[i].get('name')
            if nom_noeud:
                assert mesh.GetParent().GetDisplayName() == nom_noeud, mesh.GetPath()
            if k not in peintures:
                continue
            liaison = UsdShade.MaterialBindingAPI(mesh).GetDirectBinding().GetMaterialPath()
            assert liaison and liaisons.setdefault(k, liaison) == liaison, mesh.GetPath()
            if k in trouves:
                continue
            prim = scene.GetPrimAtPath(liaison)
            mat = peintures[k]
            nom = prim.GetDisplayName()
            assert prim.IsA(UsdShade.Material) and nom == mat['name'], (k, liaison)
            trouves.add(k)
            surface, _, _ = UsdShade.Material(prim).ComputeSurfaceSource()
            pbr = mat['pbrMetallicRoughness']
            vernis = mat['extensions']['KHR_materials_clearcoat']
            metal = surface.GetInput('metallic')
            assert not metal.HasConnectedSource() and np.isclose(metal.Get(), pbr.get('metallicFactor', 1.)), nom
            _, normale = source('normal', 'rgb')
            assert archive.read(normale) == image(mat['normalTexture']), nom
            for cible, info, facteur in [
                    ('roughness', pbr['metallicRoughnessTexture'], pbr['roughnessFactor']),
                    ('clearcoatRoughness', vernis['clearcoatRoughnessTexture'], vernis['clearcoatRoughnessFactor'])]:
                fichier.write_bytes(image(info))
                brut = pigments.lire(fichier)
                assert np.all(brut[:, :, 2] == 255), nom
                attendu = np.rint(brut[:, :, 1].astype(float) * facteur).astype(np.uint8)
                tex, chemin = source(cible, 'r')
                assert not tex.GetInput('scale') and not tex.GetInput('bias'), nom
                png = archive.read(chemin)
                assert png[24:26] == bytes([8, 0]) and b'gAMA\x00\x01\x86\xa0' in png, nom
                fichier.write_bytes(png)
                np.testing.assert_array_equal(pigments.lire(fichier)[:, :, 0], attendu, err_msg=nom)
                cle = attendu.shape, hashlib.sha256(attendu).digest()
                assert cartes.setdefault(cle, chemin) == chemin, nom
        assert trouves and trouves == peintures.keys(), (peintures.keys() - trouves)
        taille = sum(archive.getinfo(f).file_size for f in cartes.values())
        print(f'{len(trouves)} matières, {len(cartes)} PNG gris linéaires, {taille} octets')


if __name__ == '__main__':
    verifier(*map(Path, sys.argv[1:]))
