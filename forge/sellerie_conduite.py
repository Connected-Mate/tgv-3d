"""Finition du siège de conduite du M, repère Blender en mètres.

L'assise, le siège et l'appui-tête partagent leurs finitions. Conserver les
groupes du fichier de départ, y compris pour l'export monomatériau en glTF.
"""
from math import ceil, cos, exp, sin, tau

import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree


_MARQUE = "sellerie_conduite"
_AVANT = Vector((1, 0, 0))
_HAUT = Vector((0, 0, 1))


def _courbure(p, lombaires):
    # Le terme linéaire de l'inclinaison est déjà porté par les sommets.
    h = p.z - .569
    x = .842*p.y**2 + .009*cos(12*h)
    if lombaires:
        x += .012*exp(-((p.z-.687)/.104)**2) + .052*p.y**2
    return x


def _galber(mesh, tissu):
    """Rééchantillonner les grandes faces planes entre les congés d'origine."""
    points = [v.co.copy() for v in mesh.vertices]
    faces = []
    commun = {}
    # Les derniers panneaux sont les deux épaisseurs de mousse puis la
    # têtière, ou le tissu lombaire, les deux joues et la têtière.
    debut = len(mesh.polygons) - 3*6*21**2 - (6*19**2 if tissu else 0)
    tete = len(mesh.polygons) - 6*(19 if tissu else 21)**2

    def pas(a, b):
        v = points[b]-points[a]
        return max(1, ceil(max(abs(v.y), abs(v.z))/.058))

    def rang(a, b, d, appui):
        if d == 1:
            return (a, b)
        cle = min(a, b), max(a, b)
        if cle not in commun:
            u, v = (points[i] for i in cle)
            ids = [cle[0]]
            for i in range(1, d):
                t = i/d
                q = u.lerp(v, t)
                q.x += (_courbure(q, appui) - (1-t)*_courbure(u, appui)
                        - t*_courbure(v, appui))
                ids.append(len(points))
                points.append(q)
            commun[cle] = ids + [cle[1]]
        return commun[cle] if a < b else commun[cle][::-1]

    for f in mesh.polygons:
        if f.index < debut:
            faces.append(tuple(f.vertices))
            continue
        a, b, c, d = f.vertices
        nx, ny = pas(a, b), pas(a, d)
        appui = tissu and f.index < tete
        if nx == ny == 1:
            faces.append((a, b, c, d))
            continue
        gauche = rang(a, d, ny, appui)
        droite = rang(b, c, ny, appui)
        ligne = rang(a, b, nx, appui)
        for u, v in zip(gauche[1:], droite[1:]):
            autre = rang(u, v, nx, appui)
            faces.extend((ligne[i], ligne[i+1], autre[i+1], autre[i]) for i in range(nx))
            ligne = autre
    return points, faces


def _support(arbre, p, normale):
    if normale is None:
        q, n, _, _ = arbre.find_nearest(p, .012)
    elif normale is _HAUT:
        # L'assise passe sous le bas de la joue du dossier. La projection
        # verticale part juste au-dessus du tissu pour ne pas accrocher la joue.
        q, n, _, _ = arbre.ray_cast(p+.002*normale, -normale, .006)
    else:
        q, n, _, _ = arbre.ray_cast(p+.045*normale, -normale, .087)
    if q is None:
        raise ValueError("Point de couture hors garniture")
    return q, n


def _fil(lot, surface, guide, axe, rayon, retrait, ferme=False, brins=7):
    points, faces = lot
    # Les grands segments droits dans le patron (tête, manchettes)
    # suivent désormais les mêmes courbures que les points des coins.
    pas = []
    for i, p in enumerate(guide):
        pas.append(p)
        if i+1 < len(guide) or ferme:
            q = guide[(i+1) % len(guide)]
            n = ceil((p-q).length/.018)
            pas.extend(p.lerp(q, j/n) for j in range(1, n))
    appuis = [_support(surface, p, axe) for p in pas]
    debut = len(points)
    for i, (q, n) in enumerate(appuis):
        avant = appuis[(i+1) % len(pas)][0] if ferme or i+1 < len(pas) else q
        arriere = appuis[i-1][0] if ferme or i else q
        t = ((avant-q).normalized()+(q-arriere).normalized()).normalized()
        y = t.cross(n).normalized()
        x = y.cross(t)
        for j in range(brins):
            a = tau*j/brins
            points.append(q-retrait*n+rayon*(cos(a)*x+sin(a)*y))
    _relier(faces, debut, len(pas), brins, ferme)


def _relier(faces, debut, n, m, ferme):
    for i in range(n if ferme else n-1):
        a = debut+i*m
        b = debut+((i+1) % n)*m
        for j in range(m):
            k = (j+1) % m
            faces.append((a+j, a+k, b+k, b+j))
    if not ferme:
        dernier = debut+(n-1)*m
        faces.append(tuple(reversed(range(debut, debut+m))))
        faces.append(tuple(range(dernier, dernier+m)))


def _bague(lot, centre, direction, profil, n=20):
    """Embout d'appui-tête creux suivant l'angle des tiges inox."""
    points, faces = lot
    debut = len(points)
    axe = direction.normalized()
    x = Vector((0, 1, 0))
    y = axe.cross(x)
    for hauteur, rayon in profil:
        p = centre + hauteur*axe
        for j in range(n):
            angle = tau*j/n
            points.append(p + rayon*(cos(angle)*x+sin(angle)*y))
    _relier(faces, debut, len(profil), n, True)


def _garder(mesh, n):
    points = [v.co.copy() for v in mesh.vertices[:n]]
    faces = [tuple(f.vertices) for f in mesh.polygons if max(f.vertices) < n]
    return points, faces


def installer(scene):
    """Habiller une seule fois les maillages du poste, sans créer d'objet."""
    pieces = {o.name.split("_", 1)[1].split(".")[0]: o.data for o in scene.objects
              if o.type == "MESH" and o.name.startswith("Cabine · fauteuil_")}
    couture = pieces["Piqûre de sellier"]
    if couture.get(_MARQUE):
        return
    renfort, tissu = pieces["Renfort de dossier"], pieces["Tissu à pois"]
    creux, colliers = pieces["Caoutchouc"], pieces["ABS noir satiné"]
    acier = pieces["Inox poli"]
    if [len(m.vertices) for m in (couture, renfort, tissu, creux, colliers, acier)] != [
            2768, 16436, 17180, 3752, 464, 56]:
        raise ValueError("Vérifier la topologie du fauteuil de conduite")

    dossier, garnissage = _galber(renfort, False), _galber(tissu, True)
    cuir = BVHTree.FromPolygons(*dossier)
    laine = BVHTree.FromPolygons(*garnissage)
    fil = [], []
    jonc = _garder(creux, 3752-68*16)
    embouts = _garder(colliers, 464)

    # La couture du fichier source est une suite d'anneaux à huit sommets.
    patron = [sum((v.co for v in couture.vertices[i:i+8]), Vector())/8
              for i in range(0, 2768, 8)]
    for i in (0, 1):
        a = 78*i
        _fil(fil, laine, patron[a:a+26], _HAUT, .00104, .00019)
        _fil(fil, cuir, patron[a+26:a+78], None, .00128, .00027, True)
        b = 242+30*i
        _fil(fil, laine, patron[b:b+30], _AVANT, .00112, .00022)
        # Jonc de la housse arrière. Le rang de points de 6 mm de pas
        # laisse une marge de 9 mm environ à chaque extrémité.
        c = 156+43*i
        dos = patron[c:c+43]
        _fil(jonc, cuir, dos, -_AVANT, .00131, .00034)
        for k in range(102):
            z = .573+.006*k
            guide = [Vector((.719-.162*(h-.569)+.842*dos[0].y**2+.009*cos(12*(h-.569)),
                             dos[0].y, h)) for h in (z, z+.0039)]
            _fil(fil, cuir, guide, -_AVANT, .00058, -.00092, brins=5)
        tige = [sum((v.co for v in acier.vertices[j:j+14]), Vector())/14
                for j in (28*i, 28*i+14)]
        axe = (tige[1]-tige[0]).normalized()
        _bague(embouts, tige[0]+.052*axe, axe,
               [(-.027, .018), (-.012, .018), (-.01, .021), (.001, .021),
                (.004, .018), (.004, .0121), (-.027, .0121)])
        _bague(jonc, tige[1]-.051*axe, axe,
               [(-.002, .015), (-.001, .017), (.009, .017), (.009, .0121), (-.002, .0121)])
    _fil(fil, laine, patron[302:], _AVANT, .00112, .00021, True)

    for mesh, (points, faces) in [(renfort, dossier), (tissu, garnissage),
                                  (couture, fil), (creux, jonc), (colliers, embouts)]:
        mesh.clear_geometry()
        mesh.from_pydata(points, [], faces, shade_flat=False)
        if mesh in (renfort, tissu):
            # Les faces opposées de certains congés ont les mêmes sommets
            # à un micron près. Souder avant le calcul des normales.
            bm = bmesh.new()
            try:
                bm.from_mesh(mesh)
                bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.000001)
                if any(not e.is_contiguous for e in bm.edges):
                    raise ValueError("Raccord de garniture ouvert")
                bm.to_mesh(mesh)
            finally:
                bm.free()
        mesh.update()
    couture[_MARQUE] = 1
