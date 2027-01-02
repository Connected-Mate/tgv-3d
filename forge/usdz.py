#!/usr/bin/env python3
"""Exporte les GLB rigides de la collection en USDZ autonome, mètres et axe Y.

    python3 usdz.py glb/m.glb --out m.usdz
    python3 usdz.py glb/m.glb glb/duplex.glb --out duo.usdz

Dépendances locales dans forge, NumPy, OpenUSD (pxr) et OpenImageIO.
Le Python de Blender 5.2
inclut ces modules. Le programme refuse d'écraser une sortie existante.
"""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import struct
import tempfile
import unicodedata
import zipfile

os.environ.setdefault("PXR_WORK_THREAD_LIMIT", "3")
os.environ.setdefault("VECLIB_MAXIMUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")

import numpy as np
import pigments
from pxr import Gf, Sdf, Tf, Usd, UsdGeom, UsdShade, Vt
from modele import Modele, local

T = Sdf.ValueTypeNames
FPS = 25
WRAP = {33071: "clamp", 10497: "repeat", 33648: "mirror"}


def ident(nom):
    ascii_nom = unicodedata.normalize("NFKD", nom).encode("ascii", "ignore").decode()
    return Tf.MakeValidIdentifier(ascii_nom or "Objet")


def exige(condition, message):
    if not condition:
        raise ValueError(message)


def donnees(tableau, constructeur=Vt.Vec3fArray, dtype=np.float32):
    return constructeur.FromNumpy(np.ascontiguousarray(tableau, dtype=dtype))


def ecrire_normales(dest, n, *, hauteur=False):
    """Coder des directions tangentes unitaires dans une image RVB brute."""
    import OpenImageIO as oiio
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    pixels = np.rint(127.5 * (1 + n)).astype(np.uint8)
    spec = oiio.ImageSpec(n.shape[1], n.shape[0], 3, oiio.UINT8)
    # Les PNG dérivés de hauteurs conservent leur encodage d'origine.
    # Dans les deux cas, le lecteur USD accède directement aux valeurs brutes.
    if not hauteur:
        spec.attribute("oiio:ColorSpace", "linear")
        spec.attribute("png:compressionLevel", 7)
    out = oiio.ImageOutput.create(str(dest))
    exige(out and out.open(str(dest), spec), f"Création impossible de {dest.name}")
    try:
        exige(out.write_image(pixels), "Échec de l'écriture du relief")
    finally:
        exige(out.close(), f"Fermeture impossible de {dest.name}")


def normales(src, dest, amplitude):
    # glTF multiplie X et Y après décodage, puis normalise. Préparer cette
    # direction avant l'encodage afin de réserver scale et bias au passage
    # standard de [0, 1] à [-1, 1] dans le lecteur USD.
    n = pigments.lire(src)[:, :, :3].astype(np.float32) / 127.5 - 1
    n[:, :, :2] *= amplitude
    ecrire_normales(dest, n)


def relief(src, dest, force, echelle, wrap):
    """Approximation du relief par les pentes locales de la hauteur en mètres."""
    import OpenImageIO as oiio
    oiio.attribute("threads", 1)
    image = oiio.ImageInput.open(str(src))
    exige(image, f"Lecture impossible de {src.name}")
    try:
        # Ces cartes sont des hauteurs linéaires en niveaux de gris.
        h = image.read_image(format=oiio.FLOAT)[:, :, 0]
    finally:
        image.close()
    dy, dx = np.gradient(h)
    for axe, pente, mode in ((0, dy, wrap[1]), (1, dx, wrap[0])):
        if mode == "repeat":
            pente[:] = (np.roll(h, -1, axe) - np.roll(h, 1, axe)) * .5
    # La coordonnée verticale de l'image est orientée vers le bas.
    n = np.stack((-dx * force * h.shape[1] * echelle[0],
                   dy * force * h.shape[0] * echelle[1], np.ones_like(h)), axis=-1)
    ecrire_normales(dest, n, hauteur=True)


class Images:
    def __init__(self, dossier):
        self.dossier = dossier
        self.fichiers = {}
        self.canaux = {}

    def scalaire(self, modele, info, canal, facteur):
        """Cuire le produit linéaire, même si le lecteur ignore UsdUVTexture.scale."""
        import OpenImageIO as oiio
        d = modele.doc
        image = d["images"][d["textures"][info["index"]]["source"]]
        source = modele.bloc(image["bufferView"])
        empreinte = hashlib.sha256(source).digest()
        if empreinte not in self.canaux:
            ext = {"image/png": "png", "image/jpeg": "jpg"}[image["mimeType"]]
            fichier = self.dossier / ("donnees." + ext)
            fichier.write_bytes(source)
            self.canaux[empreinte] = pigments.lire(fichier)
        valeurs = self.canaux[empreinte][:, :, canal]
        # Le bleu uniforme des laques préserve exactement le métal d'origine.
        if valeurs.min() == valeurs.max():
            return facteur * (int(valeurs[0, 0]) / 255.)
        lut = np.rint(np.arange(256) * facteur).astype(np.uint8)
        pixels = lut[valeurs]
        cle = "scalaire", pixels.shape, hashlib.sha256(pixels).digest()
        if cle not in self.fichiers:
            nom = f"textures/t{len(self.fichiers):03d}.png"
            cible = self.dossier / nom
            cible.parent.mkdir(exist_ok=True)
            spec = oiio.ImageSpec(*pixels.shape[::-1], 1, oiio.UINT8)
            spec.attribute("oiio:ColorSpace", "linear")
            spec.attribute("png:compressionLevel", 7)
            out = oiio.ImageOutput.create(str(cible))
            exige(out and out.open(str(cible), spec), f"Création impossible de {nom}")
            try:
                # Le canal explicite évite la transposition d'un tableau 2D.
                exige(out.write_image(pixels[:, :, None]), f"Encodage impossible de {nom}")
            finally:
                exige(out.close(), f"Fermeture impossible de {nom}")
            self.fichiers[cle] = nom
        return self.fichiers[cle]

    def cuire(self, pixels, tissage=False):
        cle = "teinte", tissage, pixels.shape, hashlib.sha256(pixels.tobytes()).digest()
        if cle not in self.fichiers:
            ext = "jpg" if tissage and np.all(pixels[..., 3] == 255) else "png"
            nom = f"textures/t{len(self.fichiers):03d}.{ext}"
            cible = self.dossier / nom
            cible.parent.mkdir(exist_ok=True)
            pigments.ecrire(cible, pixels)
            self.fichiers[cle] = nom
        return self.fichiers[cle]

    def ajouter(self, modele, info, force=None, amplitude=1.):
        d = modele.doc
        texture = d["textures"][info["index"]]
        image = d["images"][texture["source"]]
        sampler = d["samplers"][texture["sampler"]] if "sampler" in texture else {}
        wrap = tuple(WRAP[sampler.get(k, 10497)] for k in ("wrapS", "wrapT"))
        ext = {"image/png": "png", "image/jpeg": "jpg"}[image["mimeType"]]
        source = modele.bloc(image["bufferView"])
        echelle = transformation(info)[1]
        # Une même carte peut servir à la coque et à la sellerie à des
        # intensités différentes. Les cartes à l'échelle 1 restent intactes.
        pente = force is not None
        cle = (hashlib.sha256(source).digest(), amplitude, force,
               echelle if pente else None, wrap if pente else None)
        if cle not in self.fichiers:
            suffixe = "png" if pente or amplitude != 1 else ext
            nom = f"textures/t{len(self.fichiers):03d}.{suffixe}"
            cible = self.dossier / nom
            cible.parent.mkdir(exist_ok=True)
            if pente or amplitude != 1:
                entree = self.dossier / ("relief." + ext)
                entree.write_bytes(source)
                if pente:
                    relief(entree, cible, force, echelle, wrap)
                else:
                    normales(entree, cible, amplitude)
            else:
                cible.write_bytes(source)
            self.fichiers[cle] = nom
        return self.fichiers[cle], wrap


def transformation(info):
    tr = info.get("extensions", {}).get("KHR_texture_transform", {})
    return (tr.get("texCoord", info.get("texCoord", 0)), tuple(tr.get("scale", (1, 1))),
            tr.get("rotation", 0), tuple(tr.get("offset", (0, 0))))


def gltf_uv(modele, attributs, tr):
    canal, echelle, rotation, decalage = tr
    uv = modele.tableau(attributs[f"TEXCOORD_{canal}"]) * echelle
    if rotation:
        c, s = math.cos(rotation), math.sin(rotation)
        uv = uv @ np.array([[c, s], [-s, c]])
    uv += decalage
    return uv


def coordonnees(modele, attributs, tr):
    uv = gltf_uv(modele, attributs, tr)
    # Appliquer KHR_texture_transform dans le repère glTF, avant le changement d'origine.
    uv[:, 1] = 1 - uv[:, 1]
    return donnees(uv, Vt.Vec2fArray)


def entree(shader, nom, type_, valeur):
    inp = shader.CreateInput(nom, type_)
    if isinstance(valeur, UsdShade.Output):
        exige(inp.ConnectToSource(valeur), f"Connexion impossible vers {inp.GetFullName()}")
    else:
        inp.Set(valeur)
    return inp


class Materiau:
    def __init__(self, scene, chemin, modele, images, mat, primitive):
        self.scene = scene
        self.chemin = chemin
        self.materiau = UsdShade.Material.Define(scene, chemin)
        self.materiau.GetPrim().SetDisplayName(mat.get("name", "Matière"))
        self.uv = {}
        self.double = mat.get("doubleSided", False)
        pbr = mat.get("pbrMetallicRoughness", {})
        ext = mat.get("extensions", {})
        image = pbr.get("baseColorTexture")
        a = primitive["attributes"]
        brut = gltf_uv(modele, a, transformation(image)) if image and "COLOR_0" in a else None
        self.facteur, cuit, self.coord = pigments.coloration(modele, primitive, mat, images, brut)
        self.transparent = mat.get("alphaMode", "OPAQUE") != "OPAQUE"

        def texture(nom, info, facteur, normal=False, force=None, carte=None):
            tr = transformation(info or {})
            if carte:
                path = carte
                if nom == "Albedo" and self.coord is not None:
                    tr = "teinte"
                    # Les coordonnées de l'atlas sont locales. Préserver la
                    # répétition pour les cartes de tissu laissées périodiques.
                    wrap = ("repeat", "repeat")
                else:
                    d = modele.doc
                    tex0 = d["textures"][info["index"]]
                    sampler = d["samplers"][tex0["sampler"]] if "sampler" in tex0 else {}
                    wrap = tuple(WRAP[sampler.get(k, 10497)] for k in ("wrapS", "wrapT"))
            else:
                amplitude = info.get("scale", 1.) if normal else 1.
                path, wrap = images.ajouter(modele, info, force, amplitude)
            if tr not in self.uv:
                self.uv[tr] = "st" if not self.uv else f"st{len(self.uv)}"
            st = self.uv[tr]
            tex = self.shader(nom, "UsdUVTexture")
            entree(tex, "file", T.Asset, Sdf.AssetPath(path))
            entree(tex, "sourceColorSpace", T.Token, "raw" if normal or facteur is None else "sRGB")
            entree(tex, "st", T.Float2, self.lecteur(st, T.Float2, (0., 0.)))
            entree(tex, "wrapS", T.Token, wrap[0])
            entree(tex, "wrapT", T.Token, wrap[1])
            if normal:
                entree(tex, "scale", T.Float4, (2., 2., 2., 1.))
                entree(tex, "bias", T.Float4, (-1., -1., -1., 0.))
            elif facteur is not None:
                entree(tex, "scale", T.Float4, facteur)
            return tex

        def scalaire(nom, info, facteur, canal=1):
            if not info or not facteur:
                return facteur
            carte = images.scalaire(modele, info, canal, facteur)
            if isinstance(carte, str):
                return texture(nom, info, None, carte=carte).CreateOutput("r", T.Float)
            return carte

        surface = self.shader("Surface", "UsdPreviewSurface")
        self.materiau.CreateSurfaceOutput().ConnectToSource(surface.CreateOutput("surface", T.Token))
        rgb, alpha = self.facteur[:3], self.facteur[3]
        if image is not None or cuit:
            albedo = texture("Albedo", image, self.facteur, carte=cuit)
            rgb = albedo.CreateOutput("rgb", T.Float3)
            alpha = albedo.CreateOutput("a", T.Float)
        if self.transparent:
            entree(surface, "opacity", T.Float, alpha)
            if mat["alphaMode"] == "MASK":
                entree(surface, "opacityThreshold", T.Float, mat.get("alphaCutoff", .5))
        if "KHR_materials_unlit" in ext:
            entree(surface, "diffuseColor", T.Color3f, (0., 0., 0.))
            entree(surface, "emissiveColor", T.Color3f, rgb)
            entree(surface, "metallic", T.Float, 1.)
            entree(surface, "roughness", T.Float, 1.)
            return
        entree(surface, "diffuseColor", T.Color3f, rgb)
        mr = pbr.get("metallicRoughnessTexture")
        entree(surface, "roughness", T.Float, scalaire("Matite", mr, pbr.get("roughnessFactor", 1.)))
        entree(surface, "metallic", T.Float, scalaire("Metal", mr, pbr.get("metallicFactor", 1.), 2))
        if "emissiveFactor" in mat:
            intensite = ext.get("KHR_materials_emissive_strength", {}).get("emissiveStrength", 1.)
            emission = tuple(x * intensite for x in mat["emissiveFactor"])
            if "emissiveTexture" in mat:
                tex = texture("Emission", mat["emissiveTexture"], emission + (1.,))
                emission = tex.CreateOutput("rgb", T.Float3)
            entree(surface, "emissiveColor", T.Color3f, emission)
        if "KHR_materials_clearcoat" in ext:
            vernis = ext["KHR_materials_clearcoat"]
            entree(surface, "clearcoat", T.Float, vernis.get("clearcoatFactor", 0.))
            entree(surface, "clearcoatRoughness", T.Float,
                   scalaire("MatiteVernis", vernis.get("clearcoatRoughnessTexture"),
                            vernis.get("clearcoatRoughnessFactor", 0.)))
        if "KHR_materials_sheen" in ext:
            # Preview Surface n'a pas de couche de diffusion satinée.
            self.materiau.GetPrim().SetCustomDataByKey("gltf:sheen", json.dumps(ext["KHR_materials_sheen"]))
        if "normalTexture" in mat or "EXT_materials_bump" in ext:
            bump = ext.get("EXT_materials_bump", {})
            info = mat.get("normalTexture", bump.get("bumpTexture"))
            force = None if "normalTexture" in mat else bump.get("bumpFactor", 1.)
            tex = texture("Normales", info, None, normal=True, force=force)
            entree(surface, "normal", T.Normal3f, tex.CreateOutput("rgb", T.Float3))

    def shader(self, nom, schema):
        shader = UsdShade.Shader.Define(self.scene, self.chemin + "/" + nom)
        shader.CreateIdAttr(schema)
        return shader

    def lecteur(self, nom, type_, defaut):
        shader = self.shader("Lire_" + nom, "UsdPrimvarReader_" + str(type_))
        entree(shader, "varname", T.String, nom)
        entree(shader, "fallback", type_, defaut)
        return shader.CreateOutput("result", type_)


def geometrie(mesh, modele, primitive, mat):
    a = primitive["attributes"]
    points = modele.tableau(a["POSITION"])
    normales = modele.tableau(a["NORMAL"])
    tri = modele.faces(primitive)
    exige(len(points) == len(normales) and tri.size and tri.max() < len(points),
          f"Topologie invalide sur {mesh.GetPath()}")
    mesh.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
    mesh.CreateDoubleSidedAttr(mat.double)
    mesh.CreatePointsAttr(donnees(points))
    mesh.CreateExtentAttr(donnees([points.min(axis=0), points.max(axis=0)]))
    mesh.CreateNormalsAttr(donnees(normales))
    mesh.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
    mesh.CreateFaceVertexIndicesAttr(donnees(tri.ravel(), Vt.IntArray, np.int32))
    mesh.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(len(tri), 3, np.int32)))
    api = UsdGeom.PrimvarsAPI(mesh)
    def variable(nom, type_, valeurs):
        exige(len(valeurs) == len(points), f"Attribut {nom} incomplet sur {mesh.GetPath()}")
        api.CreatePrimvar(nom, type_, UsdGeom.Tokens.vertex).Set(valeurs)

    for tr, nom in mat.uv.items():
        uv = donnees(mat.coord, Vt.Vec2fArray) if tr == "teinte" else coordonnees(modele, a, tr)
        variable(nom, T.TexCoord2fArray, uv)
    if not mat.uv and "TEXCOORD_0" in a:
        variable("st", T.TexCoord2fArray, coordonnees(modele, a, transformation({})))
    mesh.CreateDisplayColorAttr(donnees([mat.facteur[:3]]))


def animations(modele):
    result = {}
    for clip in modele.doc.get("animations", []):
        for canal in clip["channels"]:
            cible = canal["target"]
            echantillons = clip["samplers"][canal["sampler"]]
            exige(cible["path"] == "translation" and cible["node"] not in result and
                  echantillons.get("interpolation", "LINEAR") == "LINEAR",
                  "Une seule piste linéaire de translation est prise en charge par nœud")
            temps = modele.tableau(echantillons["input"]).ravel()
            valeurs = modele.tableau(echantillons["output"])
            exige(len(temps) == len(valeurs) == 301 and
                  np.allclose(temps * FPS, np.arange(301), atol=.00002, rtol=0),
                  "La piste ne couvre pas les images 0 à 300 à 25 images par seconde")
            result[cible["node"]] = valeurs
    return result


def inserer(scene, racine, chemin, images, position):
    modele = Modele(chemin)
    d = modele.doc
    groupe = UsdGeom.Xform.Define(scene, racine)
    groupe.AddTranslateOp().Set((0., 0., position))
    UsdGeom.Scope.Define(scene, racine + "/Matieres")
    pistes = animations(modele)
    cibles = {}
    matieres = {}
    originaux = {}
    if pistes:
        scene.SetStartTimeCode(0)
        scene.SetEndTimeCode(300)

    def ajouter(i, parent):
        n = modele.node[i]
        nom = ident(n.get("name", f"Objet_{i}"))
        path = parent + "/" + nom
        if scene.GetPrimAtPath(path):
            path += f"_{i}"
        exige(not scene.GetPrimAtPath(path), f"Nom en doublon {path}")
        objet = UsdGeom.Xform.Define(scene, path)
        objet.GetPrim().SetDisplayName(n.get("name", nom))
        if "extras" in n:
            objet.GetPrim().SetCustomDataByKey("gltf:extras", json.dumps(n["extras"], ensure_ascii=False))
        if i in pistes:
            exige(not {"scale", "matrix", "rotation"}.intersection(n), "Transformation animée inattendue")
            op = objet.AddTranslateOp()
            op.Set(Gf.Vec3d(*n["translation"]))
            for instant, valeur in enumerate(pistes[i].tolist()):
                op.Set(Gf.Vec3d(*valeur), instant)
            cibles[path] = pistes[i]
        elif any(k in n for k in ("matrix", "scale", "rotation", "translation")):
            objet.AddTransformOp().Set(Gf.Matrix4d(*local(n).T.flatten().tolist()))

        if "mesh" in n:
            maillage = d["meshes"][n["mesh"]]
            for j, p in enumerate(maillage["primitives"]):
                # Deux instances d’une même géométrie partagent teinte et UV.
                # Les autres peuvent avoir le même tissu mais un ombrage différent.
                cle = p["material"], (n["mesh"], j) if "COLOR_0" in p["attributes"] else None
                if cle not in matieres:
                    m = d["materials"][cle[0]]
                    ref = f"{racine}/Matieres/M{len(matieres):03d}_{ident(m.get('name', 'Matiere'))}"
                    matieres[cle] = Materiau(scene, ref, modele, images, m, p)
                mat = matieres[cle]
                mesh = UsdGeom.Mesh.Define(scene, f"{path}/Partie_{j:02d}")
                ref = n["mesh"], j
                if ref in originaux:
                    # La géométrie seule est référencée. La pose appartient au parent.
                    mesh.GetPrim().GetReferences().AddInternalReference(originaux[ref])
                else:
                    originaux[ref] = mesh.GetPath()
                    mesh.GetPrim().SetDisplayName(maillage.get("name", nom))
                    geometrie(mesh, modele, p, mat)
                # Relation locale également sur les copies, car la matière se trouve
                # en dehors de la branche référencée.
                UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(mat.materiau)
        for enfant in n.get("children", []):
            ajouter(enfant, path)

    for i in modele.racines:
        ajouter(i, racine)
    exige(len(cibles) == len(pistes), "Un mobile ne fait pas partie de la scène")
    return cibles


def empaqueter(dossier, membres, sortie):
    # Aucun flux compressé. Le premier octet utile de chaque entrée est aligné sur 64.
    with zipfile.ZipFile(sortie, "x", allowZip64=False) as archive:
        for nom in membres:
            info = zipfile.ZipInfo(nom)
            info.external_attr = 0o100644 << 16
            n = -(archive.fp.tell() + 30 + len(nom.encode("ascii")) + 4) % 64
            info.extra = struct.pack("<HH", 0x1986, n) + bytes(n)
            with (dossier / nom).open("rb") as src, archive.open(info, "w") as dst:
                shutil.copyfileobj(src, dst, 1024 * 1024)


def convertir(fichiers, sortie):
    exige(sortie.suffix.lower() == ".usdz", "L'extension de sortie doit être .usdz")
    if sortie.exists() or sortie.is_symlink():
        raise FileExistsError(sortie)
    sortie.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=sortie.parent, prefix=".export-") as tmp:
        dossier = Path(tmp).resolve()
        images = Images(dossier)
        scene = Usd.Stage.CreateNew(str(dossier / "scene.usdc"))
        scene.SetDefaultPrim(UsdGeom.Xform.Define(scene, "/Collection").GetPrim())
        UsdGeom.SetStageMetersPerUnit(scene, 1)
        UsdGeom.SetStageUpAxis(scene, UsdGeom.Tokens.y)
        scene.SetTimeCodesPerSecond(FPS)
        scene.SetFramesPerSecond(FPS)
        cibles = {}
        for i, fichier in enumerate(fichiers):
            racine = f"/Collection/Modele_{i+1:02d}_{ident(fichier.stem)}"
            z = 5 * (i - (len(fichiers) - 1) / 2)
            cibles.update(inserer(scene, racine, fichier, images, z))
        exige(scene.GetRootLayer().Save(), "Écriture USDC impossible")
        del scene
        paquet = dossier / "scene.usdz"
        empaqueter(dossier, ["scene.usdc", *images.fichiers.values()], paquet)
        relu = Usd.Stage.Open(str(paquet))
        exige(relu and relu.GetDefaultPrim() and not relu.GetCompositionErrors(), "USDZ invalide")
        for path, valeurs in cibles.items():
            attr = relu.GetPrimAtPath(path).GetAttribute("xformOp:translate")
            exige(attr.GetTimeSamples() == list(range(301)) and
                  np.array_equal([attr.Get(t) for t in range(301)], valeurs),
                  f"Différence de trajectoire après relecture de {path}")
        del relu
        # Publication atomique dans le même système de fichiers, sans remplacement.
        os.link(paquet, sortie)
        print(json.dumps(dict(fichier=sortie.name, modeles=len(fichiers), images=len(images.fichiers),
                              pistes=len(cibles), octets=sortie.stat().st_size), ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("glb", type=Path, nargs="+")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    convertir(args.glb, args.out)
