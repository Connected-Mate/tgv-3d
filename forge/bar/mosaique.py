"""Mosaïque des deux plateaux et éclats du sol, sans image photographique."""

from math import cos, pi, sin, sqrt
from random import Random

import bpy
import numpy as np
from atelier import mat, structure


def couper(points, ax, ay, c):
    """Intersection avec le demi-plan ax·x + ay·y ≤ c."""
    if not points:
        return []
    out = []
    x0, y0 = points[-1]
    d0 = ax * x0 + ay * y0 - c
    for x1, y1 in points:
        d1 = ax * x1 + ay * y1 - c
        if (d0 > 0) != (d1 > 0):
            t = d0 / (d0 - d1)
            out.append((x0 + t * (x1 - x0), y0 + t * (y1 - y0)))
        if d1 <= 0:
            out.append((x1, y1))
        x0, y0, d0 = x1, y1, d1
    return out


def carreaux(x, y, z, numero):
    # La lettre du sigle sur la serviette, le gobelet et l'assiette du
    # cliché donnent une estimation de l'échelle. Entre plats, 23 mm.
    matieres = [
        mat("Faïence · " + str(k + 1), c, 0.139 + 0.014 * k, 0.047, 268, vernis=0.42)
        for k, c in enumerate(("dcd9d1", "ded6c9", "d7d4ca", "d6d3cd", "dedcd8", "d3cec2"))
    ]
    joints = mat("Biseau · grège", "867967", 0.47, 0.017, 288)
    rng = Random(813 + numero)
    dx = 0.0234
    dy = dx * sqrt(3) / 2
    n = (dx - 0.00112) / sqrt(3)
    sommet = [(n * cos((j + 0.5) * pi / 3), n * sin((j + 0.5) * pi / 3)) for j in range(6)]
    lx = 0.2845
    ly = 0.2555
    ray = 0.063
    limites = [(1, 0, lx), (-1, 0, lx), (0, 1, ly), (0, -1, ly)]
    limites += [(sx, sy, lx + ly - ray) for sx in (1, -1) for sy in (1, -1)]
    v = []
    f = []
    ids = []
    for j in range(-14, 15):
        for i in range(-24, 25):
            u = (i + 0.5 * (j % 2)) * dx
            b = j * dy
            contours = [(u + xx, b + yy) for xx, yy in sommet]
            if abs(u) + n > lx or abs(b) + n > ly or abs(u) + abs(b) + 2 * n > lx + ly - ray:
                for a, c, d in limites:
                    contours = couper(contours, a, c, d)
            m = len(contours)
            if m < 3:
                continue
            xm = sum(c[0] for c in contours) / m
            ym = sum(c[1] for c in contours) / m
            offset = len(v)
            for h, t in ((-0.00372, 1.0), (-0.00059, 1.0), (0, 0.944)):
                v.extend((x + xm + t * (xx - xm), y + ym + t * (yy - ym), z + h) for xx, yy in contours)
            couleur = rng.choice((0, 0, 1, 2, 2, 2, 3, 4, 4, 5))
            f.append(tuple(range(offset + m - 1, offset - 1, -1)))
            ids.append(6)
            f.append(tuple(range(offset + m * 2, offset + m * 3)))
            ids.append(couleur)
            for k in range(m):
                a = offset + k
                c = offset + (k + 1) % m
                f.extend(((a, c, c + m, a + m), (a + m, c + m, c + 2 * m, a + 2 * m)))
                ids.extend((6, 6))
    a = structure("Tesselles hexagonales", v, f, None, normal=False)
    for m in matieres + [joints]:
        a.data.materials.append(m)
    a.data.polygons.foreach_set("material_index", np.array(ids, dtype=np.int32))
    return len([k for k in f if len(k) == 6]) // 2


def sol(obj, matiere):
    # Les éclats de minéral inclus dans la résine sont dessinés en place
    # dans une trame répétable. Les quatre côtés se raccordent.
    taille = 1024
    img = np.ones((taille, taille, 4), dtype=np.float32)
    img[:, :, :3] = np.array((0.465, 0.440, 0.408), dtype=np.float32)
    r = np.random.default_rng(1263)
    delta = r.normal(0.0, 0.018, size=(512, 512)).astype(np.float32)
    img[:, :, :3] += delta.repeat(2, axis=0).repeat(2, axis=1)[:, :, None]
    y, x = np.mgrid[-7:8, -7:8]
    for i in range(1651):
        cx, cy = r.integers(0, taille, 2)
        angle = r.random() * pi
        a = r.uniform(1.02, 3.83)
        u = (x * cos(angle) + y * sin(angle)) / a
        v = (-x * sin(angle) + y * cos(angle)) / (a * r.uniform(0.407, 1.14))
        d = (np.abs(u) ** 2.8 + np.abs(v) ** 2.8) ** (1 / 2.8)
        f = np.maximum(0.0, np.minimum(1.0, 0.5 + a * (1.0 - d)))
        iy, ix = np.nonzero(f)
        ii = ((cy + iy - 7) % taille, (cx + ix - 7) % taille)
        p = img[ii][:, :3]
        t = r.choice((0.92, 0.94, 0.88, 0.77, 0.96, 0.53, 0.73, 0.975, 0.68, 0.239))
        img[ii[0], ii[1], :3] = p + f[iy, ix, None] * (np.array([t, t * 0.955, t * 0.899]) - p)
    a = bpy.data.images.new("Eclats du sol", width=taille, height=taille, alpha=False)
    a.colorspace_settings.name = "sRGB"
    a.pixels.foreach_set(img.ravel())
    a.update()
    a.file_format = "PNG"
    a.filepath_raw = "//sol-1989.png"
    a.pack()
    g = obj.data
    uv = g.uv_layers.new(name="Plancher")
    for loop in g.loops:
        x, y, _ = g.vertices[loop.vertex_index].co
        uv.data[loop.index].uv = (x / 1.316, y / 1.316)
    n = matiere.node_tree
    tex = n.nodes.new("ShaderNodeTexImage")
    tex.image = a
    tex.location = (-591, 496)
    n.links.new(tex.outputs["Color"], n.nodes.get("Principled BSDF").inputs["Base Color"])
