"""Finitions glTF de jour des extérieurs. Le vernis reste facultatif."""

_VERNIS = "KHR_materials_clearcoat"
_INTENSITE = "KHR_materials_emissive_strength"

# Métallisation effective, rugosité, puis poids et rugosité du vernis.
# La base seule doit aussi rendre le satin de la peinture dans les lecteurs
# sans vernis. Le film des parties basses est plus mat que celui des capots.
_BLANC_M = (.045, .263, .78, .115)
_PERLE = (.095, .274, .72, .127)
_LAQUES = {
    "orange tgv · flancs": (.157, .308, .605, .157),
    "orange tgv · carénage": (.192, .425, .367, .239),
    "gris orage · bandeau": (.249, .339, .626, .172),
    "blanc · liséré": (.093, .306, .574, .157),
    "aluminium · atlantique": (.537, .318, .518, .149),
    "aluminium · bouclier inférieur": (.444, .368, .395, .191),
    "aluminium embouti · atlantique": (.442, .395, .405, .199),
    "bleu atlantique · bandeau": (.257, .306, .637, .152),
    "bleu atlantique · relief": (.317, .327, .454, .18),
    "gris anthracite · châssis": (.341, .468, .235, .271),
    "pavillon pse · tôle pliée": (.374, .468, .187, .247),
    "gris acier · pavillon": (.416, .463, .225, .264),
    "blanc ceramique": _BLANC_M,
    "blanc ceramique vague": _BLANC_M,
    "gris perle": _PERLE,
    "gris perle vague": _PERLE,
    "flanc • vague gris perle": _PERLE,
    "accès m • retour laqué": _PERLE,
    "frenchberry": (.082, .272, .76, .12),
    "bas de caisse": (.275, .356, .39, .219),
    "dioptre": (.36, .228, .47, .156),
    "masque": (.12, .176, .84, .09),
    "optiques": (.19, .158, .77, .085),
    "pare brise": (.13, .186, .68, .096),  # Cadre opaque du M
    "email vitre": (.14, .152, .72, .082),
    "carenage captage": (.28, .34, .42, .2),
    "pavillon • revêtement clair": (.149, .384, .32, .235),
    "finition · edebe7": (.125, .27, .73, .13),
    "finition · c5c9ce": (.307, .287, .63, .146),
    "finition · d7d8da": (.255, .296, .57, .15),
    "finition · c60e3b": (.11, .28, .72, .133),
    "finition · 515663": (.31, .383, .37, .231),
    "finition · 292a30": (.13, .26, .73, .139),
    "finition · ffffff": (.11, .295, .69, .145),  # Rubans en COLOR_0
    "revêtement · ffffff": (.19, .571),
}

# Réseau et Atlantique. Acier peint, capot, jupes et filtre d'admission.
_UN_NIVEAU = {
    "finition · e4e6e5": (.229, .241, .734, .114),
    "finition · 343943": (.178, .24, .81, .087),
    "finition · d0d5da": (.21, .29, .57, .142),
    "finition · b7bdc3": (.36, .284, .63, .121),
    "finition · 808995": (.28, .349, .43, .18),
    "finition · 929ca6": (.38, .316, .52, .151),
    "finition · 464d57": (.21, .414, .33, .258),
    "finition · 303743": (.16, .455),
    "finition · 1b1e25": (.158, .292, .53, .125),
    "finition · 3c4656": (.217, .313, .59, .156),
    "finition · 293443": (.34, .272, .57, .153),
    "finition · d41450": (.107, .304, .68, .141),
    "finition · be0a43": (.108, .305, .67, .145),
    "finition · 202c35": (.15, .137, .78, .077),
    "métal · 25272d": (.18, .423),
    "revêtement · c9c9d2": (.095, .558),
    "optique verre fume": (.064, .122, .76, .061),
}

_BOGIES = {
    "jante": (.55, .482),
    "jante · roue monobloc de remorque": (.64, .412),
    "frette": (.86, .216),
    "disque": (.71, .31),
    "portee rectifiee": (.88, .202),
    "bras laque": (.26, .33, .31, .234),
    "acier panto": (.71, .353),
    "noir mat": (.12, .58),
    "caoutchouc": (0., .723),
    "bogie · châssis et coussins": (.33, .596, .16, .298),
    "freins et sablières": (.39, .681),
}

# L'alpha des vitrages est une approximation de la transmission en jour.
# Les plans avant et les baies latérales n'ont pas la même épaisseur.
_VITRES = {
    "pare brise feuillete": .39,
    "verre cabine m": .445,
    "vitrage · 141414": .485,
    "vitrage · 27323e": .475,
    "baie inoui": .708,
    "vitrage · baie voyageurs": .685,
    "glace optique": .167,
    "glace optique arrière": .19,
    "vitrage · a7bbc8": .175,
    "vitrage lanterne 1n": .18,
    "fanal · glace fumée": .266,
    "optique lentille": .093,
}


def _surface(mat, metal, rugosite, poids=0., matite=0.):
    pbr = mat["pbrMetallicRoughness"]
    pbr.update(metallicFactor=metal, roughnessFactor=rugosite)
    if poids:
        couche = mat.setdefault("extensions", {}).setdefault(_VERNIS, {})
        couche.update(clearcoatFactor=poids, clearcoatRoughnessFactor=matite)


def _feux(mat, nom, rame):
    # En glTF standard, COLOR_0 module la base mais pas l'émission. Conserver
    # le dégradé des lentilles avec un plancher lumineux limité, sans halo
    # uniforme sur les glaces. Les bagues du M sont communes aux deux sens.
    if nom in ("lentilles blanches", "lentilles rouges"):
        blanc = nom == "lentilles blanches"
        _surface(mat, .015, .235)
        mat["emissiveFactor"] = [1., .89, .69] if blanc else [1., .005, .012]
        force = (1.04 if blanc else .83) if rame == "m" else (1.61 if blanc else 1.24)
    else:
        intensite = mat.get("extensions", {}).get(_INTENSITE, {}).get("emissiveStrength", 1.)
        couleur = mat.get("emissiveFactor")
        # Des diodes éteintes et allumées portent exactement le même nom.
        if not couleur or not max(couleur) or intensite == 0:
            return
        if nom == "optique diodes":
            force = 1.94 if couleur[1] > .1 else 1.42
        elif nom == "optique · parabole du phare":
            force = .38
        elif nom == "optique · retour du feu rouge":
            force = .112
        elif nom == "conduite · diffuseur chaud de plafond":
            force = 1.46 if intensite > .45 else .18
        elif nom == "salon · liseuses et rampes":
            force = .82
        else:
            return
    mat.setdefault("extensions", {}).setdefault(_INTENSITE, {})["emissiveStrength"] = force


def calibrer(doc, rame):
    """Ajuste en place le JSON d'un exterieur.glb avant l'export GLB ou USD."""
    simple = rame in ("atlantique", "reseau", "patrick", "argent")
    # Certaines pièces du pantographe et du bogie moteur sont homonymes.
    moteurs = {
        p.get("material") for mesh in doc.get("meshes", ())
        if mesh.get("name", "").startswith(("Bogie", "Essieu"))
        for p in mesh["primitives"]
    }
    for i, mat in enumerate(doc.get("materials", ())):
        nom = mat.get("name", "").casefold()
        pbr = mat.get("pbrMetallicRoughness")
        if not pbr or "KHR_materials_unlit" in mat.get("extensions", {}):
            continue
        if nom in _VITRES and mat.get("alphaMode") == "BLEND":
            pbr["baseColorFactor"][3] = _VITRES[nom]
            if nom in ("baie inoui", "vitrage · baie voyageurs"):
                _surface(mat, .082, .101, .62, .065)
            elif nom.startswith(("pare brise", "verre cabine", "vitrage · 14", "vitrage · 27")):
                _surface(mat, .045, .078, .54, .056)
            else:
                _surface(mat, .026, .089, .34, .053)
        elif nom.startswith(("identite ", "marquage ")):
            _surface(mat, .096, .294, .59, .145)
            # L'anticrénelage MSAA de la source ne voyage pas en glTF.
            # Conserver la couverture des petites lettres dans l'alpha.
            if nom.startswith("identite ") and mat.get("alphaMode") == "MASK" and "baseColorTexture" in pbr:
                mat["alphaMode"] = "BLEND"
                mat.pop("alphaCutoff", None)
        elif nom in _BOGIES and (i in moteurs or nom.startswith(("bogie ·", "jante ·", "freins "))):
            _surface(mat, *_BOGIES[nom])
        elif simple and nom in _UN_NIVEAU:
            _surface(mat, *_UN_NIVEAU[nom])
            if nom == "finition · e4e6e5":
                # Pigment de la peinture argentée, sans teinte du soleil.
                pbr["baseColorFactor"][:3] = [.716, .744, .783]
        elif nom == "finition · 292a30" and pbr["metallicFactor"] > .3:
            _surface(mat, .33, .436, .28, .263)  # Graphite, distinct du masque
        elif nom in _LAQUES:
            _surface(mat, *_LAQUES[nom])
        else:
            _feux(mat, nom, rame)

    for extension in (_VERNIS, _INTENSITE):
        if any(extension in m.get("extensions", {}) for m in doc.get("materials", ())):
            usages = doc.setdefault("extensionsUsed", [])
            if extension not in usages:
                usages.append(extension)
