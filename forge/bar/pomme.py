r"""Conserver la lumière d'ambiance des bars dans les lecteurs USD sans shader Web.

Depuis la racine du dépôt, utiliser le Python de Blender 5.2.

    python3 forge/bar/pomme.py historique/patrick-bar.glb \
        --carte historique/lumiere/patrick-carte.webp --out apercu/patrick-bar.usdz

Remplacer patrick par argent pour l'Atlantique. La carte et le GLB
doivent venir du même dépliage. Le GLB d'origine reste disponible pour un
éclairage indépendant, y compris via forge/usdz.py sans ce traitement.
"""

import argparse
import sys
import tempfile
from pathlib import Path

import numpy as np


def eclairement(carte, gain):
    """Décoder la carte linéaire et ménager une réserve pour les lumières du lecteur."""
    flux = 8.0 * (carte.astype(np.float32) / 255.0) ** 2.5
    return np.minimum(1.13, 0.07 + 0.70 * gain * flux**0.73)


def srgb(rgb):
    x = np.clip(rgb, 0.0, 1.0)
    return np.rint(255 * np.where(x < 0.0031308, 12.92 * x, 1.055 * x ** (1 / 2.4) - 0.055)).astype(np.uint8)


def eclairer(base, metal, flux):
    # Le métal reflète encore le décor du lecteur. Atténuer l'ombre diffuse
    # pour préserver cette réponse sur les mains courantes et les joncs.
    return base * (flux * (1 - 0.27 * metal) + 0.14 * metal)


def inserer_image(g, fichier, origine=None):
    """Référencer les pixels incorporés sans introduire de chemins de travail."""
    data = fichier.read_bytes()
    g.binaire.extend(b"\0" * (-len(g.binaire) % 4))
    vue = g.ajouter("bufferViews", dict(buffer=0, byteOffset=len(g.binaire), byteLength=len(data)))
    g.binaire.extend(data)
    image = g.ajouter("images", dict(bufferView=vue, mimeType="image/png"))
    if origine is None:
        sampler = g.ajouter("samplers", dict(wrapS=33071, wrapT=33071))
        texture = dict(sampler=sampler)
    else:
        texture = g.doc["textures"][origine].copy()
    return g.ajouter("textures", dict(texture, source=image))


def extraire(g, info, fichier):
    import pigments

    texture = g.doc["textures"][info["index"]]
    source = g.doc["images"][texture["source"]]
    fichier.write_bytes(g.bloc(source["bufferView"]))
    return pigments.lire(fichier)


def retroeclairage(g, matiere, dossier):
    # En glTF, une texture émissive sans facteur multiplie du noir.
    # Les anciens étuis partagent cette image avec l'encre du carton.
    if not any(matiere.get("emissiveFactor", ())):
        matiere.pop("emissiveTexture", None)
        matiere.pop("emissiveFactor", None)
        return
    import pigments

    # Les lecteurs qui ignorent UsdUVTexture.scale surexposent le menu et
    # l'enseigne. Intégrer le facteur dans les pixels avant encodage sRGB.
    info = matiere["emissiveTexture"]
    fichier = dossier / "retro.png"
    amplitude = tuple(matiere["emissiveFactor"]) + (1.0,)
    pigments.ecrire(fichier, pigments.teinter(extraire(g, info, fichier), amplitude))
    info["index"] = inserer_image(g, fichier, info["index"])
    matiere["emissiveFactor"] = [1.0] * 3
    # Réduire uniquement la lumière réfléchie par le papier rétroéclairé.
    matiere["pbrMetallicRoughness"]["baseColorFactor"] = [0.39, 0.38, 0.35, 1.0]


def echantillonner(image, u, v):
    """Filtrer les motifs périodiques au centre des texels, en repère glTF."""

    def indices(a, n):
        s = a * n - 0.5
        i = np.floor(s).astype(int)
        return i % n, (i + 1) % n, (s - i).astype(np.float32)

    h, w = image.shape[:2]
    i, ii, dx = indices(u, w)
    j, jj, dy = indices(v, h)
    dx = dx[None, :, None]
    dy = dy[:, None, None]
    haut = image[j[:, None], i] * (1 - dx) + image[j[:, None], ii] * dx
    bas = image[jj[:, None], i] * (1 - dx) + image[jj[:, None], ii] * dx
    return (1 - dy) * haut + dy * bas


def linoleum(g, attributs, carte, info, dossier):
    import pigments

    # Le grain se répète, l'ombre de chaque tabouret est unique. Estimer la
    # correspondance entre les deux projections sur la grande face du sol.
    uv = g.tableau(attributs["TEXCOORD_0"])
    lumiere = g.tableau(attributs["TEXCOORD_1"])
    haut = g.tableau(attributs["NORMAL"])[:, 1]
    y = g.tableau(attributs["POSITION"])[:, 1]
    dessus = (np.abs(y) < 1e-5) & (haut > 0.99) & (lumiere[:, 1] < 0.875)
    positions = np.c_[uv[dessus], np.ones(dessus.sum())]
    axes, _, rang, _ = np.linalg.lstsq(positions, lumiere[dessus], rcond=None)
    if (
        rang != 3
        or not np.allclose(positions @ axes, lumiere[dessus], atol=1e-5)
        or max(abs(axes[1, 0]), abs(axes[0, 1])) > 1e-5
    ):
        raise ValueError("La projection du linoléum a changé")

    motif = extraire(g, info, dossier / "motif.png")[:, :, :3].astype(np.float32) / 255.0
    motif = np.where(motif < 0.04045, motif / 12.92, ((motif + 0.055) / 1.055) ** 2.4)
    h, w, _ = motif.shape
    motif = motif.reshape(h // 2, 2, w // 2, 2, 3).mean((1, 3))
    a, b = uv.min(0), uv.max(0)
    largeur, hauteur = 4096, 832
    taille = np.array([largeur, hauteur])
    coord = (0.5 + (uv - a) / (b - a) * (taille - 1)) / taille
    attributs["TEXCOORD_0"] = g.attribut(coord)
    x = np.linspace(a[0], b[0], largeur)
    y = np.linspace(a[1], b[1], hauteur)
    image = np.empty((hauteur, largeur, 3), np.uint8)
    for k in range(0, hauteur, 64):
        v = y[k : k + 64]
        grain = echantillonner(motif, x, v)
        flux = echantillonner(carte, axes[0, 0] * x + axes[2, 0], axes[1, 1] * v + axes[2, 1])
        reflet = eclairement(flux, 0.62) * np.array([1.0, 0.865, 0.69], np.float32)
        image[k : k + 64] = srgb(grain * reflet)
    fichier = dossier / "linoleum.png"
    pigments.ecrire(fichier, image)
    info["index"] = inserer_image(g, fichier)


def coefficients(matiere):
    """Compensation de l'éclairage zénithal du lecteur sur les grandes surfaces."""
    pbr = matiere["pbrMetallicRoughness"]
    base = np.array(pbr.get("baseColorFactor", [1.0] * 4)[:3], np.float32)
    nom = matiere["name"]
    if nom.startswith("Pavillon ·"):
        base *= 1.62
        if nom.endswith("jaune soleil"):
            base[2] += 0.15
    elif nom == "Guichet · corail":
        base *= 1.36
    elif nom == "Moquette · brun nuit":
        base *= 0.44
    return base, pbr.get("metallicFactor", 1.0)


def verrerie(matiere):
    """Le verre mince cumule l'opacité des parois et du liquide en alpha simple."""
    nom = matiere["name"]
    base = matiere["pbrMetallicRoughness"].get("baseColorFactor")
    if base is None:
        return
    if nom.startswith("Buvette · "):
        if "verre" in nom:
            transmission = (0.83, 0.88, 0.86) if "limonade" in nom else (0.24, 0.37, 0.22)
            base[:3] = [v * t for v, t in zip(base[:3], transmission)]
            base[3] *= 0.72
        elif "vin" in nom:
            base[:3] = [v * t for v, t in zip(base[:3], (0.45, 0.12, 0.19))]
            base[3] *= 0.85
        else:
            base[3] *= 0.58
    elif nom in {
        "Atlantique · Gobelet à pans coupés",
        "Atlantique · Petite bouteille nervurée",
        "Atlantique · Eau plate",
    }:
        base[3] *= 0.61


def gobelet(g, attributs, points, pbr, dossier):
    import pigments

    # Double paroi. Souligner le bord roulé et le pied en gardant la boisson
    # visible au centre, même sans réfraction dans le lecteur.
    hauteur = (points[:, 1] - points[:, 1].min()) / np.ptp(points[:, 1])
    uv = np.column_stack(((0.5 + hauteur * 31) / 32, np.full(len(hauteur), 0.5)))
    attributs["TEXCOORD_0"] = g.attribut(uv)
    image = np.full((8, 32, 4), [213, 223, 227, 50], dtype=np.uint8)
    image[:, 0] = [214, 224, 229, 121]
    image[:, 1] = [213, 223, 227, 65]
    image[:, -3] = [178, 194, 201, 60]
    image[:, -2] = [110, 142, 154, 118]
    image[:, -1] = [236, 243, 246, 172]
    fichier = dossier / "verre.png"
    pigments.ecrire(fichier, image)
    pbr["baseColorTexture"] = dict(index=inserer_image(g, fichier))
    pbr.pop("baseColorFactor", None)


def ombrer_uv(uv, faces, carte, gain, masque, image, index, base, metal):
    """Associer chaque îlot au matériau et regrouper les sondes par matériau."""
    n = len(carte)
    petit = uv[:, 1] > 0.875
    triangle = petit[faces]
    if np.any(triangle.any(1) != triangle.all(1)):
        raise ValueError("Éclairage continu et ponctuel sur une même face")

    # atlas.repartir réserve quatre texels autour des îlots, hors des sondes.
    # Prolonger la teinte dans la marge évite les coutures au filtrage.
    texels = uv[faces[~triangle[:, 0]]] * n - 0.5
    debut = np.floor(texels.min(1) + 0.0001).astype(int) - 4
    fin = np.ceil(texels.max(1) - 0.0001).astype(int) + 5
    for (x, y), (x1, y1) in zip(debut, fin):
        if x < 0 or y < 0 or x1 > n or y1 > len(masque):
            raise ValueError("Îlot hors de la carte. Vérifier la résolution et le canal UV")
        masque[y:y1, x:x1] = index

    if not petit.any():
        return
    # Les sondes arbitrairement voisines dans le WebP ne doivent jamais être
    # interpolées entre elles. Reparamétrer le huitième inférieur en 32 × 4
    # plages de teinte (clarté et chaleur), avec de larges marges aux mipmaps.
    cote = n // 32
    x = (index - 1) % 32 * cote
    y = len(masque) + (index - 1) // 32 * cote
    bord = (cote - 18) // 2
    i, j = (uv[petit] * n).astype(int).T
    flux = eclairement(carte[j, i], gain)
    valeur = flux.mean(1) / 1.13
    chaleur = np.clip((flux[:, 0] - flux[:, 2]) * 1.15 + 0.5, 0, 1)
    uv[petit] = (np.array([x, y]) + bord + 0.5 + 17 * np.column_stack((valeur, chaleur))) / n
    axe = np.clip((np.arange(cote) - bord) / 17, 0, 1)
    rampe = axe[None, :, None] * 1.13 + (axe[:, None, None] - 0.5) * np.array([0.5, 0, -0.5]) / 1.15
    image[y : y + cote, x : x + cote] = srgb(eclairer(base, metal, rampe))


def reduire(image):
    """Réduire l'atlas d'un facteur deux une fois les sondes reconstruites."""
    h, w, _ = image.shape
    somme = image.reshape(h // 2, 2, w // 2, 2, 3).sum((1, 3), dtype=np.uint16)
    return np.rint(somme.astype(np.float32) * 0.25).astype(np.uint8)


def habiller(g, carte, code, dossier, pleine_resolution=False):
    import pigments

    n = len(carte)
    if n < 2048 or n > 4096 or n % 8 or carte.shape != (n, n, 3):
        raise ValueError("Carte carrée de 2048 à 4096 pixels, multiple de 8 attendue")
    gain = {"patrick": 1.42, "argent": 1.06}[code]
    image = np.zeros_like(carte)
    masque = np.zeros((n * 7 // 8, n), np.uint8)
    bases = np.zeros((129, 3), np.float32)
    metaux = np.zeros((129, 1), np.float32)
    indices = {}

    for matiere in g.doc["materials"]:
        if "emissiveTexture" in matiere:
            retroeclairage(g, matiere, dossier)
        if matiere.get("alphaMode") == "BLEND":
            verrerie(matiere)

    for _, _, p, _, points, faces in g.primitives():
        matiere = g.doc["materials"][p["material"]]
        pbr = matiere["pbrMetallicRoughness"]
        attributs = p["attributes"]
        if matiere["name"] == "Boisson · rubis":
            # Sous verre, ne pas appliquer une seconde ombre à la boisson.
            pbr["baseColorFactor"] = [0.079, 0.0016, 0.0048, 1.0]
            continue
        if matiere["name"] == "Gobelet · transparent":
            gobelet(g, attributs, points, pbr, dossier)
            continue
        if matiere["name"] == "Revêtement · linoléum":
            linoleum(g, attributs, carte, pbr["baseColorTexture"], dossier)
        if (
            "baseColorTexture" in pbr
            or "emissiveFactor" in matiere
            or matiere.get("alphaMode", "OPAQUE") != "OPAQUE"
        ):
            continue

        uv = g.tableau(attributs.get("TEXCOORD_1", attributs["TEXCOORD_0"]))
        if not ((uv > 0) & (uv < 1)).all():
            raise ValueError("Canal des sondes invalide")
        if "COLOR_0" in attributs:
            # La forge possède déjà une palette adaptée aux aliments peints.
            couleurs = g.tableau(attributs["COLOR_0"])
            i, j = (uv * n).astype(int).T
            couleurs[:, :3] *= np.clip(0.17 + 0.78 * eclairement(carte[j, i], gain), 0.21, 1)
            attributs["COLOR_0"] = g.attribut(couleurs)
            continue

        index = indices.setdefault(p["material"], len(indices) + 1)
        if index >= len(bases):
            raise ValueError("Plus de 128 matières à intégrer à l'atlas")
        base, metal = coefficients(matiere)
        bases[index], metaux[index] = base, metal
        ombrer_uv(uv, faces, carte, gain, masque, image, index, base, metal)
        attributs["TEXCOORD_0"] = g.attribut(uv)

    # Travailler par bandes pour plafonner la mémoire lors des calculs en flottant.
    for y in range(0, len(masque), 128):
        r = slice(y, min(len(masque), y + 128))
        i = masque[r]
        image[r] = srgb(eclairer(bases[i], metaux[i], eclairement(carte[r], gain)))
    if not pleine_resolution and n > 2048:
        image = reduire(image)
    fichier = dossier / "ambiance.png"
    pigments.ecrire(fichier, image)
    texture = inserer_image(g, fichier)
    for i in indices:
        pbr = g.doc["materials"][i]["pbrMetallicRoughness"]
        pbr["baseColorTexture"] = dict(index=texture)
        pbr.pop("baseColorFactor", None)


def convertir(source, carte, sortie, pleine_resolution=False):
    import pigments
    import usdz
    from modele import Modele

    if source.name not in {"patrick-bar.glb", "argent-bar.glb"} or sortie.suffix.lower() != ".usdz":
        raise ValueError("Entrée patrick-bar.glb ou argent-bar.glb et sortie USDZ attendues")
    if sortie.exists() or sortie.is_symlink():
        raise FileExistsError(sortie)
    code = source.stem.removesuffix("-bar")
    if carte.name in {"patrick-carte.webp", "argent-carte.webp"} and carte.name != code + "-carte.webp":
        raise ValueError("La carte appartient à l’autre rame")
    g = Modele(source)
    sortie.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=sortie.parent, prefix=".bar-") as tmp:
        dossier = Path(tmp)
        habiller(g, pigments.lire(carte)[:, :, :3], code, dossier, pleine_resolution)
        copie = dossier / source.name
        g.ecrire(copie)
        usdz.convertir([copie], sortie)


if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    cli.add_argument("glb", type=Path)
    cli.add_argument("--carte", type=Path, required=True, help="Éclairement WebP de la même rame")
    cli.add_argument("--out", type=Path, required=True, help="Nouveau fichier USDZ")
    cli.add_argument(
        "--pleine-resolution", action="store_true", help="Conserver l'atlas ambiant à sa taille d'origine"
    )
    args = cli.parse_args()
    convertir(args.glb, args.carte, args.out, args.pleine_resolution)
