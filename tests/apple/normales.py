#!/usr/bin/env python3
"""Vérifier le relief des USDZ par rapport aux GLB, avec NumPy, pxr et OpenImageIO.

    python3 -B tests/apple/normales.py usdz/*-*.usdz
    python3 -B tests/apple/normales.py --glb glb usdz/duplex-bar.usdz
"""
import argparse
from pathlib import Path
import sys
import tempfile
from zipfile import ZipFile

import numpy as np
from pxr import Usd, UsdGeom, UsdShade

RACINE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RACINE / "forge"))
from modele import Modele
from pigments import lire


def directions(cible, donnees, amplitude=1.):
    cible.write_bytes(donnees)
    normale = lire(cible)[:, :, :3].astype(float) / 127.5 - 1
    normale[:, :, :2] *= amplitude
    return normale / np.linalg.norm(normale, axis=2, keepdims=True)


def verifier(glb, usdz):
    modele = Modele(glb)
    doc = modele.doc
    scene = Usd.Stage.Open(str(usdz.resolve()))
    # Une matière glTF peut avoir plusieurs liaisons USD. Parcourir les
    # primitives dans l'ordre des nœuds, indépendamment du nom des finitions.
    parties = ((i, j, doc["materials"][p["material"]])
               for i, n, _ in modele.descendants() if "mesh" in n
               for j, p in enumerate(doc["meshes"][n["mesh"]]["primitives"]))
    meshes = (p for p in scene.Traverse() if p.IsA(UsdGeom.Mesh))
    vus = set()
    cartes = {}
    maximum = 0.
    with ZipFile(usdz) as archive, tempfile.TemporaryDirectory() as dossier:
        for (i, j, mat), mesh in zip(parties, meshes, strict=True):
            info = mat.get("normalTexture")
            if not info and "EXT_materials_bump" not in mat.get("extensions", {}):
                continue
            nom = f"{usdz.name}, nœud {i}, {mat.get('name', 'matière')}"
            assert mesh.GetName() == f"Partie_{j:02d}", nom
            lien = UsdShade.MaterialBindingAPI(mesh).GetDirectBinding().GetMaterialPath()
            surface, _, _ = UsdShade.Material(scene.GetPrimAtPath(lien)).ComputeSurfaceSource()
            source, canal, _ = surface.GetInput("normal").GetConnectedSource()
            tex = UsdShade.Shader(source.GetPrim())
            assert canal == "rgb" and tex.GetIdAttr().Get() == "UsdUVTexture", nom
            assert tex.GetInput("sourceColorSpace").Get() == "raw", nom
            assert tuple(tex.GetInput("scale").Get()) == (2., 2., 2., 1.), nom
            assert tuple(tex.GetInput("bias").Get()) == (-1., -1., -1., 0.), nom
            chemin = tex.GetInput("file").Get().path
            assert chemin in archive.namelist(), nom
            vus.add(lien)
            if not info:
                continue
            image = doc["textures"][info["index"]]["source"]
            amplitude = info.get("scale", 1.)
            cle = image, amplitude
            if cle in cartes:
                assert cartes[cle] == chemin, nom
                continue
            cartes[cle] = chemin
            original = modele.bloc(doc["images"][image]["bufferView"])
            resultat = archive.read(chemin)
            if amplitude == 1:
                assert resultat == original, nom
                continue
            assert resultat.startswith(b"\x89PNG") and resultat[24:26] == bytes((8, 2)), nom
            a = directions(Path(dossier) / "source.png", original, amplitude)
            b = directions(Path(dossier) / "resultat.png", resultat)
            assert a.shape == b.shape, nom
            angle = np.degrees(np.arccos(np.clip((a*b).sum(axis=2), -1, 1))).max()
            # L'arrondi à 8 bits introduit au plus 1/255 par composante,
            # soit un angle inférieur à arcsin(racine(3)/255) ≈ 0,39°.
            assert angle < .4, f"{nom}, écart angulaire {angle:.4f}°"
            maximum = max(maximum, angle)
    print(f"{usdz.name} · {len(vus)} matières · écart maximal {maximum:.3f}°")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--glb", type=Path, default=RACINE / "glb")
    p.add_argument("paquets", type=Path, nargs="+")
    args = p.parse_args()
    for paquet in args.paquets:
        verifier(args.glb / (paquet.stem + ".glb"), paquet)
