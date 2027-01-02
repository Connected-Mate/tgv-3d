"""Calculer la lumière diffuse du bar à partir de la préparation de l'export GLB."""

import time

import bpy
import numpy as np


def grappe(table, largeur):
    n = len(table)
    v = table[:, 3:]
    a = np.cross(v, np.where((np.abs(v[:, 2]) > 0.83)[:, None], (0.0, 1.0, 0.0), (0.0, 0.0, 1.0)))
    a /= np.maximum(1e-8, np.linalg.norm(a, axis=1)[:, None])
    b = np.cross(v, a)
    xy = np.array([[-0.463, -0.436], [0.469, -0.432], [0.0, 0.476]], np.float32)
    pos = table[:, :3] + v * 0.00034
    ids = np.arange(n)
    uv = np.column_stack([ids % largeur, ids // largeur]) + 0.5
    delta = np.einsum("tij,kj->tki", np.stack([a, b], axis=-1), xy)
    co = pos[:, None] + 0.00034 * delta
    return np.dstack((co, uv[:, None] + xy)).reshape(-1, 5).astype(np.float32)


def calculer(scene, empreinte, destination):
    from atelier import lier, mat

    debut = time.monotonic()
    with np.load(empreinte, allow_pickle=False) as t:
        n = int(t["largeur"])
        bord = int(t["bord"])
        table = t["points"]
        sec = np.concatenate([t["faces"], grappe(table, n)])
        tailles = np.concatenate([t["polygones"].astype(np.int32), np.full(len(table), 3, dtype=np.int32)])
    assert np.isfinite(sec).all() and np.min(sec[:, 3:]) > 0.0 and np.max(sec[:, 3:]) < n
    # Une mire diffuse de réflectance unité, sans ombre et invisible aux autres rayons.
    g = bpy.data.meshes.new("Sondes · géométrie temporaire")
    g.vertices.add(len(sec))
    g.vertices.foreach_set("co", sec[:, :3].flatten())
    g.loops.add(len(sec))
    g.loops.foreach_set("vertex_index", np.arange(len(sec), dtype=np.int32))
    g.polygons.add(len(tailles))
    g.polygons.foreach_set("loop_start", np.cumsum(tailles, dtype=np.int32) - tailles)
    g.polygons.foreach_set("use_smooth", np.zeros(len(tailles), bool))
    g.update(calc_edges=True)
    uv = g.uv_layers.new(name="Sondes", do_init=False)
    uv.uv.foreach_set("vector", (sec[:, 3:] / n).flatten())
    g.update()
    assert len(g.polygons) == len(tailles) and len(uv.uv) == len(sec)
    o = lier("Récepteurs", g)
    o.visible_shadow = o.visible_glossy = o.visible_transmission = o.visible_diffuse = (
        o.visible_volume_scatter
    ) = False
    a = mat("Mire · diffuse", "ffffff", 0.99)
    g.materials.append(a)
    nd = a.node_tree.nodes
    df = nd.new("ShaderNodeBsdfDiffuse")
    df.inputs["Color"].default_value = (1, 1, 1, 1)
    a.node_tree.links.new(df.outputs[0], nd.get("Material Output").inputs[0])
    im = bpy.data.images.new("Éclairement", width=n, height=n, alpha=True, float_buffer=True, is_data=True)
    im.colorspace_settings.name = "Non-Color"
    tex = nd.new("ShaderNodeTexImage")
    tex.image = im
    tex.select = True
    nd.active = tex
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.context.view_layer.update()
    scene.render.bake.target = "IMAGE_TEXTURES"
    scene.cycles.bake_type = "DIFFUSE"
    print("Mire", n, len(sec), "points,", len(table), "sommets à prélever", flush=True)
    formule = bpy.ops.object.bake(
        type="DIFFUSE",
        target="IMAGE_TEXTURES",
        pass_filter={"DIRECT", "INDIRECT"},
        use_clear=True,
        margin_type="EXTEND",
        margin=bord,
    )
    if formule != {"FINISHED"}:
        raise RuntimeError("Éclairement non calculé")
    lumiere = np.empty(n * n * 4, dtype=np.float32)
    im.pixels.foreach_get(lumiere)
    lumiere = lumiere.reshape(n, n, 4)
    if not np.isfinite(lumiere).all():
        raise RuntimeError("Carte non finie")
    np.save(destination / "eclairement.npy", lumiere, allow_pickle=False)
    col = lumiere.reshape(-1, 4)[: len(table)]
    plat = lumiere[n // 8 :].reshape(-1, 4)
    for nom, x in [("sommets", col), ("plans", plat)]:
        print(
            nom,
            "actifs",
            (x[:, 3] > 0.02).mean(),
            "moyenne",
            x.mean(axis=0).round(3),
            "lumière",
            np.percentile(x[:, 0], [2, 50, 95, 99, 100]).round(3),
            flush=True,
        )
    print("Lumière calculée en", round(time.monotonic() - debut, 2), "s", flush=True)
