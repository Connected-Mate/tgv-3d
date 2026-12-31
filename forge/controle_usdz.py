#!/usr/bin/env python3
"""Vérifie un USDZ autonome de la flotte (OpenUSD Python, NumPy et outils USD Apple).

    python3 contrôle.py train.usdz --longueur 201.896 --portes 18
    python3 contrôle.py ensemble.usdz

Les longueurs sont en mètres. Le rapport JSON décrit la pose initiale. Un échec
donne le code 1. Le profil cible une couche binaire unique, avec textures PNG,
JPEG ou EXR facultatives, géométrie fixe et transformations animables. Les tests
Apple chargent la scène et vérifient le profil ARKit, sans afficher de fenêtre.
"""
import argparse
import json
import math
import re
import struct
import subprocess
import sys
import zipfile
from pathlib import Path, PurePosixPath

import numpy as np
from pxr import Ar, Usd, UsdGeom, UsdShade, UsdUtils


def check(ok, message):
    if not ok:
        raise ValueError(message)


def member(name):
    parts = name.split("/")
    check(not any(c in name for c in r"\:[]") and all(p not in ("", ".", "..") for p in parts),
          f"Chemin de ressource invalide ou externe {name!r}")
    return name


def package(path):
    """Contrôle le conteneur et les chemins déclarés avant de composer la scène."""
    with zipfile.ZipFile(path) as archive, path.open("rb") as stream:
        entries = sorted(archive.infolist(), key=lambda e: e.header_offset)
        check(entries and entries[0].header_offset == 0, "Premier fichier USD absent")
        names = {member(e.filename) for e in entries}
        check(len(names) == len(entries), "Fichiers en double dans le paquet")
        for i, e in enumerate(entries):
            name = e.filename
            check(not (e.compress_type or e.flag_bits & 1), f"{name} compressé ou chiffré")
            stream.seek(e.header_offset)
            header = stream.read(30)
            n, extra = struct.unpack_from("<HH", header, 26)
            check(header[:4] == b"PK\x03\x04" and (stream.tell() + n + extra) % 64 == 0,
                  f"{name} mal aligné (64 octets attendus)")
            with archive.open(e) as f:
                magic = f.read(8)
            ext = PurePosixPath(name).suffix.lower()
            if i == 0:
                check("/" not in name and ext in (".usdc", ".usd") and magic == b"PXR-USDC",
                      "La première entrée doit être une couche USDC à la racine")
            else:
                signatures = {".png": b"\x89PNG\r\n\x1a\n", ".jpg": b"\xff\xd8\xff",
                              ".jpeg": b"\xff\xd8\xff", ".exr": b"\x76\x2f\x31\x01"}
                check(ext in signatures and magic.startswith(signatures[ext]),
                      f"Type de fichier ou signature inattendue pour {name}")
        bad = archive.testzip()
        check(bad is None, f"CRC invalide pour {bad}")
    images = names - {entries[0].filename}
    for group in UsdUtils.ExtractExternalReferences(str(path)):
        for ref in group:
            check(member(ref.removeprefix("./")) in images,
                  f"Dépendance absente du paquet {ref!r}")
    return images


def apple(path):
    for command in (["usdcat", "-l", "-f"], ["usdchecker", "--arkit"]):
        result = subprocess.run([*command, str(path)], text=True, capture_output=True)
        diagnostic = (result.stdout + result.stderr).replace(str(path), path.name)
        check(result.returncode == 0, f"{command[0]} a échoué\n{diagnostic[:3000]}")
        if "warning" in diagnostic.lower():
            print(diagnostic[:3000], file=sys.stderr)


def materials(prims, path, images):
    count = 0
    used = set()
    for p in prims:
        if p.IsA(UsdShade.Material):
            shader, output, _ = UsdShade.Material(p).ComputeSurfaceSource()
            check(shader and output == "surface" and shader.GetIdAttr().Get() == "UsdPreviewSurface",
                  f"{p.GetPath()} sans sortie UsdPreviewSurface valide")
            count += 1
        if p.IsA(UsdShade.Shader) and UsdShade.Shader(p).GetIdAttr().Get() == "UsdUVTexture":
            asset = p.GetAttribute("inputs:file").Get()
            check(asset and asset.resolvedPath, f"Texture introuvable sur {p.GetPath()}")
            outer, inner = Ar.SplitPackageRelativePathOuter(asset.resolvedPath)
            check(Path(outer) == path and inner in images,
                  f"Texture hors du paquet sur {p.GetPath()}")
            used.add(inner)
    check(count, "Aucun matériau")
    return {"materiaux": count, "images": len(images), "images_resolues": len(used)}


def geometry(prims, start):
    meshes = [p for p in prims if p.IsA(UsdGeom.Mesh)]
    check(meshes, "Aucun maillage")
    bound, _ = UsdShade.MaterialBindingAPI.ComputeBoundMaterials(meshes)
    cache = UsdGeom.XformCache(start)
    lo, hi = np.full(3, np.inf), np.full(3, -np.inf)
    vertices = faces = 0
    for p, mat in zip(meshes, bound):
        name = str(p.GetPath())
        mesh = UsdGeom.Mesh(p)
        pts = np.asarray(mesh.GetPointsAttr().Get(start))
        check(pts.ndim == 2 and pts.shape[1] == 3 and len(pts) and np.isfinite(pts).all(),
              f"{name} sommets invalides")
        counts = mesh.GetFaceVertexCountsAttr().Get(start)
        indices = mesh.GetFaceVertexIndicesAttr().Get(start)
        check(counts and indices and np.min(counts) >= 3, f"{name} faces invalides")
        valid, reason = UsdGeom.Mesh.ValidateTopology(indices, counts, len(pts))
        check(valid, f"{name} topologie invalide {reason}")
        if not mat:
            subsets = UsdShade.MaterialBindingAPI(p).GetMaterialBindSubsets()
            covered = np.zeros(len(counts), dtype=bool)
            for subset in subsets:
                api = UsdShade.MaterialBindingAPI(subset.GetPrim())
                check(api.ComputeBoundMaterial()[0], f"{subset.GetPath()} sans matériau")
                covered[np.asarray(subset.GetIndicesAttr().Get(start))] = True
            check(covered.all(), f"{name} faces sans matériau")
        sizes = {"constant": 1, "uniform": len(counts), "vertex": len(pts),
                 "varying": len(pts), "faceVarying": len(indices)}
        pv = UsdGeom.PrimvarsAPI(p).GetPrimvar("normals")
        if pv and pv.HasValue():
            normals, mode = pv.ComputeFlattened(start), pv.GetInterpolation()
        else:
            normals, mode = mesh.GetNormalsAttr().Get(start), mesh.GetNormalsInterpolation()
        check(normals and len(normals) == sizes.get(mode), f"{name} normales {mode} absentes ou incomplètes")
        length = np.linalg.norm(np.asarray(normals), axis=1)
        check(np.isfinite(length).all() and np.max(np.abs(length - 1)) < .05,
              f"{name} normales non unitaires")
        matrix = np.asarray(cache.GetLocalToWorldTransform(p))
        check(np.isfinite(matrix).all() and np.linalg.det(matrix[:3, :3]) != 0,
              f"{name} transformation invalide")
        # Des sommets inutilisés ne doivent pas allonger artificiellement la rame.
        used = np.zeros(len(pts), dtype=bool)
        used[np.asarray(indices)] = True
        xyz = np.einsum("ni,ij->nj", pts if used.all() else pts[used], matrix[:3, :3]) + matrix[3, :3]
        check(np.isfinite(xyz).all(), f"{name} coordonnées mondiales invalides")
        lo = np.minimum(lo, xyz.min(axis=0))
        hi = np.maximum(hi, xyz.max(axis=0))
        vertices += len(pts)
        faces += len(counts)
    check(np.all(hi > lo), "Volume nul sur au moins un axe")
    return {"maillages": len(meshes), "sommets": vertices, "faces": faces,
            "min_xyz_m": lo.round(6).tolist(), "max_xyz_m": hi.round(6).tolist(),
            "dimensions_xyz_m": (hi - lo).round(6).tolist()}


def doors(stage, prims, number):
    found = [p for p in prims if re.fullmatch(r"Porte_R\d{2}_[GD]", p.GetName())]
    check(len(found) == number, f"{len(found)} portes trouvées, {number} attendues")
    if number == 0:
        return {"portes": 0}
    names = {p.GetName() for p in found}
    check(len(names) == number and all(n[:-1] + "G" in names and n[:-1] + "D" in names for n in names),
          "Paires de portes incomplètes ou dupliquées")
    fps = stage.GetTimeCodesPerSecond()
    check(fps in (24, 25) and stage.GetStartTimeCode() == 0 and stage.GetEndTimeCode() == 12 * fps,
          "Animation attendue de 0 à 12 s à 24 ou 25 unités de temps par seconde")
    moves = []
    for p in found:
        ops = UsdGeom.Xformable(p).GetOrderedXformOps()
        op = next((o for o in ops if o.GetOpName() == "xformOp:translate"), None)
        check(op and op.GetNumTimeSamples() >= 3, f"{p.GetName()} translation sans clés")
        debut = 0 if p.GetName().endswith("_G") else 6
        times = tuple((debut + t) * fps for t in (0, 2.4, 6))
        inactif = (6 - debut) * fps
        a, b, c = [np.asarray(op.Get(t)) for t in times]
        check(all(np.array_equal(np.asarray(op.Get(inactif+i)), a) for i in range(int(fps)*6+1)),
              f"{p.GetName()} mobile du côté opposé au quai")
        check(np.linalg.norm(b - a) > .001 and np.linalg.norm(c - a) < .001,
              f"{p.GetName()} ouverture ou retour à la position fermée incorrect")
        # Vérifier le mouvement de la géométrie après composition des transformations.
        mesh = next((q for q in Usd.PrimRange(p, Usd.TraverseInstanceProxies())
                     if q.IsA(UsdGeom.Mesh)), None)
        check(mesh, f"{p.GetName()} sans maillage")
        xform = UsdGeom.Xformable(mesh)
        pos = [np.asarray(xform.ComputeLocalToWorldTransform(t).ExtractTranslation()) for t in times]
        delta = np.linalg.norm(pos[1] - pos[0])
        check(np.isfinite(delta) and delta > .001 and np.linalg.norm(pos[2] - pos[0]) < .001,
              f"{p.GetName()} mouvement du maillage incorrect en coordonnées mondiales")
        moves.append(float(delta))
    return {"portes": number, "duree_s": 12, "unites_par_s": fps,
            "deplacement_min_max_m": [round(min(moves), 6), round(max(moves), 6)]}


def inspect(args):
    path = args.file.resolve(strict=True)
    check(path.suffix.lower() == ".usdz", "Fichier USDZ attendu")
    images = package(path)
    stage = Usd.Stage.Open(str(path))
    check(stage and stage.GetDefaultPrim() and not stage.GetCompositionErrors(),
          "Composition ou defaultPrim invalide")
    check(stage.HasAuthoredMetadata("metersPerUnit") and UsdGeom.GetStageMetersPerUnit(stage) == 1,
          "Unité attendue en mètres")
    check(stage.HasAuthoredMetadata("upAxis") and UsdGeom.GetStageUpAxis(stage) == "Y",
          "Axe vertical Y attendu")
    prims = list(stage.Traverse(Usd.TraverseInstanceProxies()))
    result = {"unite": "m", "haut": "Y", **materials(prims, path, images),
              **geometry(prims, Usd.TimeCode(stage.GetStartTimeCode()))}
    if path.stem == "flotte":
        # Même voie par rame que dans flotte.blend après changement de verticale.
        prevus = {'m': -10, 'duplex': -5, 'oceane': 0, 'atlantique': 5, 'reseau': 10}
        enfants = stage.GetDefaultPrim().GetChildren()
        check(len(enfants) == len(prevus), "La flotte doit contenir exactement cinq rames")
        for i, (code, cote) in enumerate(prevus.items(), 1):
            enfant = stage.GetDefaultPrim().GetChild(f'Modele_{i:02d}_{code}')
            check(enfant and enfant.IsA(UsdGeom.Xform), f"Rame absente ou mal ordonnée {code}")
            xform = UsdGeom.Xformable(enfant)
            attendu = np.eye(4)
            attendu[3, 2] = cote
            check(not xform.TransformMightBeTimeVarying() and np.allclose(
                  np.array(xform.GetLocalTransformation()), attendu, rtol=0, atol=1e-5),
                  f"Changement de voie ou d'échelle de la rame {code}")
        result["voies_m"] = prevus
    if args.longueur is not None:
        x, y, z = result["dimensions_xyz_m"]
        check(x > max(y, z) and math.isclose(x, args.longueur, abs_tol=args.tolerance, rel_tol=0),
              f"Longueur X mesurée {x} m, attendu {args.longueur} ± {args.tolerance} m")
    if args.portes is not None:
        result.update(doors(stage, prims, args.portes))
    apple(path)
    return {**result, "apple": ["usdcat -l -f", "usdchecker --arkit"]}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("file", type=Path)
    parser.add_argument("--longueur", type=float, help="longueur attendue sur X en mètres")
    parser.add_argument("--tolerance", type=float, default=.02, help="écart admis en mètres (0.02)")
    parser.add_argument("--portes", type=int, help="nombre de vantaux mobiles attendus")
    args = parser.parse_args()
    report = {"fichier": args.file.name}
    try:
        report.update(inspect(args), valide=True)
    except Exception as exc:
        report.update(valide=False, erreur=str(exc))
    print(json.dumps(report, ensure_ascii=False, allow_nan=False))
    return 0 if report["valide"] else 1


if __name__ == "__main__":
    sys.exit(main())
