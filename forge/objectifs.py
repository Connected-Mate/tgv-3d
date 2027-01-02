"""Régénérer vitrine/objectifs.json depuis la racine du dépôt.

    python3 -B forge/objectifs.py [--check]

Les cadrages proviennent de forge/cadrages.json et, pour le poste du M,
de la constante VUES de forge/extraire-poste-m.py. Blender est inutile.
Après un nouvel export, --assemblages assemblages relit les cinq fichiers
<série>/manifest.json et actualise aussi forge/cadrages.json.

Coordonnées locales du GLB en mètres, +Y en hauteur, +X vers le pupitre.
Champs verticaux en degrés pour paysage et portrait (9:16 à 0,46:1).
Interpoler selon le format entre 1,55:1 et 9:16.
Avec --check, NumPy sert à transformer les maillages de glb/ et à sonder
l'axe optique de chaque vue avant l'écriture des fichiers.
"""
import argparse
import ast
import json
from pathlib import Path
import struct

ICI = Path(__file__).resolve().parent
GLB = ICI.parent / 'glb'
CADRAGES = ICI / 'cadrages.json'
SORTIE = ICI.parent / 'vitrine' / 'objectifs.json'


def vue(nom, eye, target, fov, portrait):
    return dict(nom=nom, eye=[round(x, 5) for x in eye],
                target=[round(x, 5) for x in target], fov=fov, portrait=portrait)


def extraire(assemblages):
    """Conserver uniquement les noms des pièces et leurs caméras intérieures."""
    cadrages = {}
    for serie in ('m', 'duplex', 'oceane', 'atlantique', 'reseau'):
        manifest = assemblages / serie / 'manifest.json'
        cadrages[serie] = {}
        for f in json.loads(manifest.read_text(encoding='utf-8'))['fichiers']:
            if f['type'] == 'exterieur':
                continue
            piece = Path(f['chemin']).stem
            cadrages[serie][piece] = [
                {k: c[k] for k in ('titre', 'eye', 'target', 'fov')}
                for c in f['cameras']
            ]
    return cadrages


def details_salon(serie, piece):
    """Trois échelles de lecture depuis le carré central, axe +X vers le vis-à-vis."""
    premiere = piece.endswith('-1')
    haut = '-bas-' not in piece
    un = serie in ('atlantique', 'reseau')
    m = serie == 'm'
    # Les lampes partagent l'axe du carré. Le service côté voyageur
    # occupe une moitié de table, devant le siège donnant sur la baie.
    x = -.18 if premiere else -.159
    z = (.947 if serie == 'oceane' else 1.01) if premiere else 1.049
    if m:
        plateau = vue('Le petit déjeuner' if premiere else 'La lampe de baie',
                      [-.524, 1.124, .576], [0, .819, 1.014], 37, 61)
    elif serie == 'duplex' and premiere:
        plateau = vue('La lampe de table', [-.586, 1.173, .559], [-.062, .826, 1.033], 39, 62)
    else:
        plateau = vue('La lecture' if premiere else 'La tablette',
                      [-.555, 1.202, .624], [x, .729, z], 36, 57)
    # Inclure le bouton de la liseuse du M et celle de l’Océane.
    if m:
        coussin = vue('La liseuse' if premiere else 'La têtière',
                      [.207, 1.177, .072], [.91 if premiere else .836, 1.058, .386 if premiere else .55], 26, 44)
    else:
        coussin = vue('La liseuse' if serie == 'oceane' and premiere else 'La sellerie',
                      [.174, 1.117, .534], [.866 if premiere else .765, 1.002, z-.066], 32, 54)
    # Vers le pavillon, rester en dessous du retour des casiers.
    if m:
        lum = vue('La gorge lumineuse', [-1.648, 1.343, -.087], [.212, 1.663 if haut else 1.624, .746], 42, 59)
    elif un:
        lum = vue('Le porte-bagages', [-1.42, 1.321, .161], [.168, 1.663, 1.074], 42, 64)
    else:
        lum = vue('Le plafonnier', [-1.592, 1.28, .174], [.379, 1.488, .964], 41, 58)
    return [plateau, coussin, lum]


def lire(cadrages):
    result = {}
    for serie, pieces in cadrages.items():
        for piece, cameras in pieces.items():
            cle = serie + '-' + piece
            vues = [c.copy() for c in cameras]
            if piece.startswith('salon'):
                vues[0]['titre'] = 'Dans l’allée'
                champs = [81, 77, 80, 80, 83]
            elif piece.startswith('fauteuil'):
                # Recentrer sur le volume visible, accoudoirs et socle compris.
                vues[0]['titre'] = 'De trois quarts'
                vues[0]['target'] = [-.086, .58, .038]
                vues[1]['target'] = [-.115 if serie == 'm' else -.214, .58, 0]
                vues[2]['target'] = [-.186, .61, -.034]
                champs = [47, 46 if serie == 'm' else 53, 49, 48]
            elif piece == 'poste':
                vues = [vues[3], *vues[:3]]
                champs = [86, 84, 79, 69]
            elif cle == 'm-bar':
                vues = [vues[i] for i in (0, 5, 1, 2, 3, 4, 6, 7)]
                champs = [81]*8
            elif piece == 'bar':
                vues = [vues[i] for i in (0, 1, 3, 2)]
                champs = [81, 76, 75, 77]
            else:
                raise ValueError(cle)
            assert len(vues) == len(champs)
            result[cle] = [vue(c['titre'], c['eye'], c['target'], c['fov'], p)
                           for c, p in zip(vues, champs)]
            if piece.startswith('salon'):
                result[cle].extend(details_salon(serie, piece))
    # Lire la constante sans exécuter le script Blender ni importer bpy.
    source = ICI / 'extraire-poste-m.py'
    definition = next(x.value for x in ast.parse(source.read_text(encoding='utf-8')).body
                      if isinstance(x, ast.Assign) and getattr(x.targets[0], 'id', '') == 'VUES')
    champs = {'Seuil': 84, 'Au pupitre': 81, 'Afficheurs': 65, 'Fauteuil': 83}
    result['m-poste'] = [vue('Depuis le seuil' if k == 'Seuil' else k, *c, champs[k])
                         for k, c in ast.literal_eval(definition).items()]
    # Les premières vues conservent leurs numéros dans les liens partagés.
    # Les compléments montrent les assises, les kiosques et les pupitres.
    result['atlantique-poste'].extend([
        vue('La place à droite', [-1.393, 1.391, -0.74], [-0.255, 1.081, 0.659], 53, 78),
    ])
    result['reseau-poste'].extend([
        vue('La place à droite', [-1.393, 1.391, -0.74], [-0.255, 1.081, 0.659], 53, 78),
    ])
    result['duplex-poste'].extend([
        vue('Le pupitre de trois quarts', [-0.433, 1.187, -0.402], [0.382, 0.895, 0.056], 53, 74),
    ])
    result['oceane-poste'].extend([
        vue('Derrière le fauteuil', [-0.715, 1.363, 0.613], [0.294, 1.007, -0.186], 66, 84),
    ])
    result['m-poste'].extend([
        vue('À côté du conducteur', [0.883, 1.166, -0.869], [1.457, 0.956, -0.113], 77, 87),
    ])
    lacroix = [
        vue('Assis côté vitre', [-8.3145, 1.203, 0.977], [-6.7305, 0.902, 0.446], 62, 76),
        vue('Les dix places', [-7.29, 1.42, -0.141], [-4.86, 1.24, 0.06], 49, 71),
        vue('Du bar vers les tables', [-0.912, 1.557, 0.012], [-4.39, 1.16, 0.009], 63, 82),
    ]
    result['duplex-bar'].extend([
        vue('Les portes du fond', [-2.107, 1.31, -0.243], [-4.894, 1.004, 0.012], 55, 79),
        vue('Inox et appliques', [-3.63, 1.295, 0.251], [-2.054, 1.097, -1.022], 39, 58),
    ])
    result['oceane-bar'].extend([
        vue('Depuis la banquette', [-5.903, 1.078, -0.026], [-1.903, 0.51, 0.324], 46.5, 69),
        vue('Les lampes rouges', [-0.307, 1.213, 0.26], [-5.477, 1.063, 0.414], 56.4, 76),
    ])
    result['m-bar'].extend([
        vue('Les caisses automatiques', [-1.50123, 1.61535, -0.22198], [-0.62856, 1.40916, 0.22067], 46.26, 69),
        vue('À la caisse', [0.443, 1.698, -0.067], [1.086, 1.161, 0.908], 51.8, 73),
        vue('Les deux îlots', [2.81282, 1.70002, -0.57157], [1.86201, 1.46954, -0.36461], 56.76, 74),
        vue('Les machines à café', [1.427, 1.446, -0.073], [3.04, 1.205, 0.703], 57.15, 72),
    ])
    for serie in ('atlantique', 'reseau'):
        result[serie + '-bar'].extend(lacroix)
    ecart = set(result) ^ {p.stem for p in GLB.glob('*-*.glb')}
    if ecart:
        raise ValueError(f"Écart entre les cadrages et les GLB intérieurs de {GLB} : {sorted(ecart)}")
    return result


def verifier(cle, vues):
    import numpy as np
    raw = (GLB / (cle + '.glb')).read_bytes()
    sig, ver, length, n, typ = struct.unpack_from('<4sIII4s', raw)
    assert (sig, ver, length, typ) == (b'glTF', 2, len(raw), b'JSON')
    doc = json.loads(raw[20:20+n])

    def tableau(i):
        a = doc['accessors'][i]
        buf = doc['bufferViews'][a['bufferView']]
        k = {'VEC3': 3, 'SCALAR': 1}[a['type']]
        t = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']])
        offset = 28 + n + buf.get('byteOffset', 0) + a.get('byteOffset', 0)
        strides = (buf.get('byteStride', t.itemsize * k), t.itemsize)
        return np.ndarray((a['count'], k), t, raw, offset, strides)

    def descendre(i, monde):
        node = doc['nodes'][i]
        assert not {'rotation', 'scale'}.intersection(node)
        local = np.eye(4)
        if 'matrix' in node:
            local = np.reshape(node['matrix'], (4, 4)).T
        else:
            local[:3, 3] = node.get('translation', [0]*3)
        mat = monde @ local
        if 'mesh' in node:
            for p in doc['meshes'][node['mesh']]['primitives']:
                assert p.get('mode', 4) == 4
                pts = tableau(p['attributes']['POSITION']) @ mat[:3, :3].T + mat[:3, 3]
                ids = tableau(p['indices']).reshape(-1, 3) if 'indices' in p else np.arange(len(pts)).reshape(-1, 3)
                yield pts, ids, doc['materials'][p['material']].get('name', '?')
        for child in node.get('children', []):
            yield from descendre(child, mat)

    objets = [o for root in doc['scenes'][doc.get('scene', 0)]['nodes']
              for o in descendre(root, np.eye(4))]
    lo = np.array([points.min(axis=0) for points, _, _ in objets])
    hi = np.array([points.max(axis=0) for points, _, _ in objets])
    distances = []
    for j, c in enumerate(vues):
        eye, target = np.array(c['eye']), np.array(c['target'])
        direction = target - eye
        direction /= np.linalg.norm(direction)
        if '-fauteuil-' in cle and j < 3:
            droite = np.cross(direction, [0,1,0])
            droite /= np.linalg.norm(droite)
            delta = np.vstack([p for p, _, _ in objets]) - eye
            proj = delta @ np.stack([droite, np.cross(droite, direction)], axis=1)
            xy = np.max(np.abs(proj / (delta @ direction)[:, None]), axis=0)
            for ratio, k in [(16/9, 'fov'), (.46, 'portrait')]:
                marge = np.max(xy / [ratio, 1]) / np.tan(np.radians(c[k]/2))
                assert marge < .94, (cle, j, k, marge)
        inv = 1 / np.where(direction == 0, 1.e-12, direction)
        x, y = (lo - eye)*inv, (hi - eye)*inv
        debut = np.maximum(0, np.minimum(x, y).max(axis=1))
        fin = np.maximum(x, y).min(axis=1)
        proche, mat = np.inf, ''
        for i in np.argsort(debut):
            if debut[i] > proche:
                break
            if debut[i] > fin[i]:
                continue
            pts, ids, nom = objets[i]
            a, b, d = pts[ids].transpose(1, 0, 2)
            e, g = b - a, d - a
            h = np.cross(direction, g)
            det = np.einsum('ij,ij->i', e, h)
            invdet = 1/np.where(abs(det) < 1.e-13, np.nan, det)
            s = eye - a
            q = np.cross(s, e)
            u = np.einsum('ij,ij->i', s, h)*invdet
            v = np.einsum('ij,j->i', q, direction)*invdet
            t = np.einsum('ij,ij->i', q, g)*invdet
            hit = t[(u >= 0) & (v >= 0) & (u+v <= 1) & (t > 0) & (t < proche)]
            if hit.size:
                proche, mat = hit.min(), nom
        assert .5 < proche < 16, (cle, c['nom'], proche, mat)
        distances.append(proche)
    print(cle, len(vues), 'axes vérifiés, première surface à %.3f–%.3f m' %
          (min(distances), max(distances)))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Régénérer vitrine/objectifs.json.')
    parser.add_argument('--check', action='store_true', help='Contrôler les vues avec NumPy')
    parser.add_argument('--assemblages', type=Path, metavar='DOSSIER',
                        help='Actualiser aussi forge/cadrages.json depuis les cinq manifest.json')
    args = parser.parse_args()
    cadrages = (extraire(args.assemblages) if args.assemblages
                else json.loads(CADRAGES.read_text(encoding='utf-8')))
    data = lire(cadrages)
    if args.check:
        for key, views in data.items():
            verifier(key, views)
    if args.assemblages:
        CADRAGES.write_text(json.dumps(cadrages, ensure_ascii=False, indent=2) + '\n',
                            encoding='utf-8', newline='\n')
    if args.check and not args.assemblages:
        if data != json.loads(SORTIE.read_text(encoding='utf-8')):
            raise SystemExit('Les objectifs enregistrés diffèrent des cadrages calculés.')
    else:
        SORTIE.parent.mkdir(exist_ok=True)
        SORTIE.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n',
                          encoding='utf-8', newline='\n')
    print(len(data), 'modèles,', sum(map(len, data.values())), 'vues')
