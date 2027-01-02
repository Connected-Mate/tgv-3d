"""Outils de construction pour les voitures-bars. Unité de travail, le mètre."""

from __future__ import annotations

from contextlib import contextmanager
from functools import lru_cache
from math import cos, pi, radians, sin

import bmesh
import bpy
from mathutils import Vector

_groupes = []
_donnees = {}
_mode = "rendu"


_forme_legere = False


def ouvrir(bloc, faible=False):
    global _mode, _forme_legere
    _mode = bloc
    _forme_legere = faible or bloc == "lecture"
    _groupes.clear()
    _donnees.clear()
    mat.cache_clear()


def destination():
    return _groupes[-1] if _groupes else bpy.context.scene.collection


@contextmanager
def rayon(nom):
    g = bpy.data.collections.new(nom)
    destination().children.link(g)
    _groupes.append(g)
    avant = bpy.context.view_layer.active_layer_collection

    def enfant(parent):
        if parent.collection == g:
            return parent
        for c in parent.children:
            q = enfant(c)
            if q:
                return q

    couche = enfant(bpy.context.view_layer.layer_collection)
    if couche:
        bpy.context.view_layer.active_layer_collection = couche
    try:
        yield g
    finally:
        _groupes.pop()
        bpy.context.view_layer.active_layer_collection = avant


def rgb(code):
    if not isinstance(code, (str, int)):
        return tuple(code)
    v = code if isinstance(code, int) else int(code.removeprefix("#"), 16)

    def lineaire(x):
        x /= 255.0
        return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4

    return tuple(lineaire((v >> i) & 255) for i in (16, 8, 0))


@lru_cache(maxsize=None)
def mat(nom, couleur, r=0.40, m=0.0, grain=0.0, e=0.0, vernis=0.0, diffus=0.0):
    """Les larges matériaux restent lisibles sur Principled, y compris sans microrelief."""
    c = rgb(couleur)
    a = bpy.data.materials.new(nom)
    a.diffuse_color = (*c, 1)
    if bpy.app.version < (5, 0, 0):
        a.use_nodes = True
    n = a.node_tree.nodes
    p = n.get("Principled BSDF")
    p.location = (100, 0)
    n.get("Material Output").location = (490, 0)
    relier = a.node_tree.links.new

    def valeur(n, v):
        if n in p.inputs:
            p.inputs[n].default_value = v

    valeur("Base Color", (*c, 1))
    valeur("Roughness", r)
    valeur("Metallic", m)
    valeur("Coat Weight", vernis)
    valeur("Coat Roughness", min(0.29, r))
    if m > 0.7:
        valeur("Anisotropic IOR Level", 0.24)
    if e:
        valeur("Emission Color", (*c, 1))
        valeur("Emission Strength", e)
    if (grain or diffus) and _mode == "rendu":
        co = n.new("ShaderNodeNewGeometry")
        co.location = (-1010, 0)
        bruit = n.new("ShaderNodeTexNoise")
        bruit.location = (-810, 0)
        bruit.inputs["Scale"].default_value = abs(grain) or 100
        bruit.inputs["Detail"].default_value = 2.3
        bruit.inputs["Roughness"].default_value = 0.58
        relier(co.outputs["Position"], bruit.inputs["Vector"])
        amplitude = 0.049 if m > 0.49 else 0.054
        ver = n.new("ShaderNodeMath")
        ver.operation = "MULTIPLY_ADD"
        ver.location = (-190, -95)
        ver.inputs[1].default_value = amplitude * 2
        ver.inputs[2].default_value = r - amplitude
        relier(bruit.outputs["Fac"], ver.inputs[0])
        relier(ver.outputs[0], p.inputs["Roughness"])
        if grain > 0:
            b = n.new("ShaderNodeBump")
            b.location = (-160, -340)
            b.inputs["Distance"].default_value = min(0.00064, 0.041 / max(grain, 1.0))
            b.inputs["Strength"].default_value = 0.26
            relier(bruit.outputs["Fac"], b.inputs["Height"])
            relier(b.outputs["Normal"], p.inputs["Normal"])
        if diffus:
            ramp = n.new("ShaderNodeValToRGB")
            ramp.location = (-330, 230)
            for pt, index in enumerate((1.0 - diffus, 1.0 + diffus)):
                ramp.color_ramp.elements[pt].color = (*[min(1, x * index) for x in c], 1.0)
            relier(bruit.outputs["Fac"], ramp.inputs["Fac"])
            relier(ramp.outputs["Color"], p.inputs["Base Color"])
    return a


def verriere():
    a = mat("Baie · verre feuilleté", "c4d6d3", 0.122, 0.18)
    if a.get("vitre"):
        return a
    a["vitre"] = True
    a.diffuse_color = (*rgb("c4d6d3"), 0.128)
    p = a.node_tree.nodes["Principled BSDF"]
    if _mode != "rendu":
        p.inputs["Alpha"].default_value = 0.128
        a.surface_render_method = "DITHERED"
        return a
    # Verre mince. Une seule interface réfléchit les tubes de la salle.
    # Les rayons d'ombre et la face intérieure voient le verre traversé.
    n = a.node_tree.nodes
    relier = a.node_tree.links.new
    mix = n.new("ShaderNodeMixShader")
    mix.location = (730, 0)
    p.inputs["Base Color"].default_value = (0.62, 0.65, 0.696, 1.0)
    p.inputs["Roughness"].default_value = 0.045
    p.inputs["Metallic"].default_value = 1.0
    clair = n.new("ShaderNodeBsdfTransparent")
    clair.location = (60, 200)
    clair.inputs["Color"].default_value = (0.929, 0.963, 0.955, 1)
    spec = n.new("ShaderNodeFresnel")
    spec.location = (20, -400)
    spec.inputs["IOR"].default_value = 1.472
    mult = n.new("ShaderNodeMath")
    mult.operation = "MULTIPLY_ADD"
    mult.location = (230, 350)
    mult.inputs[1].default_value = 0.56
    mult.inputs[2].default_value = 0.027
    geom = n.new("ShaderNodeNewGeometry")
    geom.location = (10, 580)
    dos = n.new("ShaderNodeMath")
    dos.operation = "SUBTRACT"
    dos.location = (230, 580)
    dos.inputs[0].default_value = 1.0
    relier(geom.outputs["Backfacing"], dos.inputs[1])
    inter = n.new("ShaderNodeMath")
    inter.operation = "MULTIPLY"
    inter.location = (490, 270)
    relier(spec.outputs[0], mult.inputs[0])
    relier(mult.outputs[0], inter.inputs[0])
    relier(dos.outputs[0], inter.inputs[1])
    relier(inter.outputs[0], mix.inputs[0])
    relier(clair.outputs[0], mix.inputs[1])
    relier(p.outputs[0], mix.inputs[2])
    n["Material Output"].location = (1020, 0)
    relier(mix.outputs[0], n["Material Output"].inputs["Surface"])
    return a


def lier(nom, data, p=(0, 0, 0), rot=None):
    a = bpy.data.objects.new(nom, data)
    destination().objects.link(a)
    a.location = p
    if rot:
        a.rotation_euler = rot
    return a


def structure(nom, v, f, matiere, arrondi=0.0, segments=3, lisse=False, normal=True):
    geo = bpy.data.meshes.new(nom)
    geo.from_pydata(v, [], f)
    if matiere:
        geo.materials.append(matiere)
    if normal:
        bm = bmesh.new()
        bm.from_mesh(geo)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(geo)
        bm.free()
    geo.update()
    ob = lier(nom, geo)
    if lisse or arrondi:
        for poly in geo.polygons:
            poly.use_smooth = True
        geo.set_sharp_from_angle(angle=radians(44))
    if arrondi:
        mod = ob.modifiers.new("Rayon du chant", "BEVEL")
        mod.limit_method = "ANGLE"
        mod.angle_limit = radians(32)
        mod.width = arrondi
        mod.segments = min(segments, 2) if _forme_legere else segments
        mod.harden_normals = True
        mod.use_clamp_overlap = True
        mod.miter_outer = "MITER_ARC"
        pond = ob.modifiers.new("Reflets plats", "WEIGHTED_NORMAL")
        pond.keep_sharp = True
    return ob


def rect(w, d, r, nb=7, chanfrein=False):
    a = w * 0.5
    b = d * 0.5
    assert min(a, b) > 0.0 and 0 <= r <= min(a, b) + 1e-8, (w, d, r)
    if r == 0:
        return [(a, -b), (a, b), (-a, b), (-a, -b)]
    res = []
    nb = 1 if chanfrein else nb
    for j in range(4):
        x = (a - r) * (1 if j in (0, 3) else -1)
        y = (b - r) * (1 if j < 2 else -1)
        for k in range(nb + 1):
            t = (j + k / nb) * pi / 2
            res.append((x + r * cos(t), y + r * sin(t)))
    return res


def parois(n, depart, fin):
    return [(depart + k, depart + (k + 1) % n, fin + (k + 1) % n, fin + k) for k in range(n)]


def ruban(nom, contours, matiere, boucle=False, r=0.0, segments=3, lisse=True):
    n = len(contours[0])
    assert n >= 3 and all(len(p) == n for p in contours)
    v = [k for c in contours for k in c]
    f = []
    for i in range(len(contours) - 1):
        f += parois(n, n * i, n * (i + 1))
    if boucle:
        f += parois(n, n * (len(contours) - 1), 0)
    return structure(nom, v, f, matiere, r, segments, lisse)


def plaque(nom, xy, z0, z1, matiere, r=0.0, seg=3):
    assert z1 > z0, (nom, z0, z1)
    n = len(xy)
    v = [(x, y, h) for h in (z0, z1) for x, y in xy]
    f = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + parois(n, 0, n)
    return structure(nom, v, f, matiere, r, seg, len(xy) > 9)


def bloc(nom, p, d, a, r=0.0, rot=None, seg=3):
    w, b, h = d
    assert w > 0 and b > 0 and h > 0
    q = plaque(nom, rect(w, b, 0), -h / 2, h / 2, a, min(min(d) * 0.48, r), seg)
    q.location = p
    if rot:
        q.rotation_euler = rot
    return q


def ovale(nom, p, d, a, coin, chant=0.002, angle=0.0, coupe=False, nb=7, rot=None):
    w, b, h = d
    q = plaque(nom, rect(w, b, coin, nb, coupe), -h / 2, h / 2, a, min(chant, h * 0.48))
    q.location = p
    q.rotation_euler = rot or (0, 0, angle)
    return q


def cadre(nom, p, profils, a, rot=None, coupe=False, chant=0.001, nb=8):
    """Sections (largeur, profondeur, rayon, cote), normales sortantes."""
    tours = [[(x, y, h) for x, y in rect(w, d, r, nb, coupe)] for w, d, r, h in profils]
    q = ruban(nom, tours, a, True, chant)
    q.location = p
    if rot:
        q.rotation_euler = rot
    return q


def jonction(nom, p, d, rayon, largeur, a, rot=None, coupe=False, r=0.001, nb=7):
    w, b, h = d
    t = 2 * largeur
    assert rayon > largeur, (nom, rayon, largeur)
    return cadre(
        nom,
        p,
        [
            (w, b, rayon, -h / 2),
            (w, b, rayon, h / 2),
            (w - t, b - t, rayon - largeur, h / 2),
            (w - t, b - t, rayon - largeur, -h / 2),
        ],
        a,
        rot,
        coupe,
        r,
        nb,
    )


def cyl(nom, p, rayon, h, a, rot=None, chant=0.0007, n=24):
    xy = [(rayon * cos(t * 2 * pi / n), rayon * sin(t * 2 * pi / n)) for t in range(n)]
    obj = plaque(nom, xy, -h * 0.5, h * 0.5, a, min(chant, rayon * 0.4, h * 0.45), 2)
    obj.location = p
    if rot:
        obj.rotation_euler = rot
    return obj


def tige(nom, p, q, r, a, n=12, chant=0.0):
    sens = Vector(q) - Vector(p)
    obj = cyl(nom, (Vector(p) + Vector(q)) / 2, r, sens.length, a, chant=chant, n=n)
    obj.rotation_euler = sens.to_track_quat("Z", "Y").to_euler()
    return obj


def tour(nom, p, profil, a, n=32, fermer=False):
    sections = [[(r * cos(2 * pi * i / n), r * sin(2 * pi * i / n), z) for i in range(n)] for r, z in profil]
    ob = ruban(nom, sections, a, fermer, 0.0, lisse=True)
    ob.location = p
    return ob


def lum(nom, p, vers, taille, force, color="fff5e3", ext=0.7):
    if _mode != "rendu":
        return
    luminaire = bpy.data.lights.new(nom, "AREA")
    o = lier(nom, luminaire, p)
    o.rotation_euler = (Vector(vers) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
    luminaire.shape = "RECTANGLE"
    luminaire.size = taille[0]
    luminaire.size_y = taille[1]
    luminaire.energy = force
    luminaire.color = rgb(color)
    luminaire.spread = pi * ext
    luminaire.specular_factor = 0.42
    return o


def forme_legere():
    """Même géométrie pour les sondes d’éclairage et la maquette de lecture."""
    return _forme_legere


def ambiance():
    return _mode


def communs():
    return dict(
        blanc=mat("Panneaux · écru", "e7e1d0", 0.38, 0, 465, vernis=0.13, diffus=0.035),
        chant=mat("Chant · aluminium anodisé", "c6c2b9", 0.206, 0.875, -248),
        alu=mat("Acier brossé · champagne", "c2b9ad", 0.247, 0.87, -180),
        poli=mat("Miroir · inox embouti", "dedcd7", 0.103, 0.94, -132, vernis=0.13),
        gris=mat("Satin · gris sable", "988e81", 0.406, 0.24, 310),
        sable=mat("Coque · grège", "b2a693", 0.338, 0.12, 320),
        noir=mat("Joint · élastomère", "211f1d", 0.594, 0.0, 305),
        fente=mat("Ombre de feuillure", "0e0e0f", 0.68),
        verre=verriere(),
        lumiere=mat("Tube · dépoli chaud", "ffedcc", 0.334, e=4.2),
        froid=mat("Tube · verre opalin", "fff7df", 0.33, e=6.2),
        dore=mat("Laiton patiné", "c7995d", 0.226, 0.88, -110),
    )
