"""Importer avec Blender 5.2 la flotte INOUI ou, à part, les deux rames historiques.

Pour les deux rames historiques seules, employer --historique --glb ../historique
--sortie ../reconstruction. Ajouter --verifier pour relire les deux bibliothèques
en comparant leur animation et leurs images aux GLB d'origine.
"""
import argparse
import os
from pathlib import Path
import re
import shutil
import sys
import tempfile

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import controle_collection as test
from compacter_rame import compacter


def scene_vide(nom):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.name = nom
    s.unit_settings.system = 'METRIC'
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.render.threads_mode = 'FIXED'
    s.render.threads = 3
    s.render.filepath = '//'
    s.render.fps = 25
    s.frame_start, s.frame_end = 0, 300
    s.frame_set(0)
    for cote, depart in [('G', 0), ('D', 150)]:
        for t, label in ((0, 'Déploiement'), (19, 'Ouverture'), (60, 'Accueil'),
                         (90, 'Fermeture'), (132, 'Retrait')):
            s.timeline_markers.new(cote + ' · ' + label, frame=depart+t)
    s.timeline_markers.new('Fermé', frame=300)
    s.world = bpy.data.worlds.new('Lumière diffuse')
    s.world.color = (.62, .68, .75)
    return s


def collection(parent, nom):
    c = bpy.data.collections.new(nom)
    parent.children.link(c)
    return c


def organiser(s, code):
    # Seules les appartenances changent. La parenté et les repères du GLB sont intacts.
    racine, = (o for o in s.objects if o.parent is None)
    acces = s.objects['Acces_voyageurs']
    corps, = (o for o in racine.children if o != acces)
    rame = collection(s.collection, racine.name)
    s.name = rame.name

    def ranger(o, cible, branche=False):
        for obj in [o, *o.children_recursive] if branche else [o]:
            cible.objects.link(obj)
            s.collection.objects.unlink(obj)
            if obj.type == 'EMPTY':
                obj.empty_display_size = .08

    ranger(racine, rame)
    ranger(corps, rame)
    moteurs = [collection(rame, f'Motrice M{n}') for n in (1, 2)]
    voitures = collection(rame, 'Remorques')
    bogies = collection(rame, 'Bogies et articulations') if code != 'm' else None
    elements = sorted(corps.children, key=lambda o: o.matrix_world.translation.x)
    for i, o in enumerate(elements):
        x = o.matrix_world.translation.x
        numero = re.match(r'Voiture (\d+)', o.name)
        if x < .1 or x > test.LONGUEUR[code] - .1:
            cible = moteurs[int(x > .1)]
        elif code == 'm' or numero:
            n = i if code == 'm' else int(numero[1])
            bar = 'Le Bar' in o.name or (code in test.HISTORIQUE and n == 4)
            titre = f'Voiture R{n:02d}' + (' · Le Bar' if bar else '')
            cible = collection(voitures, titre)
        else:
            cible = bogies
        ranger(o, cible, True)

    groupe = collection(rame, 'Accès voyageurs')
    ranger(acces, groupe)
    portes = {}
    for o in sorted(acces.children, key=lambda obj: obj.name):
        n = re.search(r'R\d\d', o.name)[0]
        if n not in portes:
            portes[n] = collection(groupe, 'Plateforme ' + n)
        ranger(o, portes[n], True)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = None


def cadrer(s, longueur, porte, code=None):
    vues = collection(s.collection, 'Points de vue')
    def camera(nom, origine, cible, focale):
        obj = bpy.data.objects.new(nom, bpy.data.cameras.new(nom))
        vues.objects.link(obj)
        obj.location = origine
        obj.rotation_euler = (Vector(cible) - Vector(origine)).to_track_quat('-Z', 'Y').to_euler()
        obj.data.lens = focale
        obj.data.display_size = .3
        return obj

    x, y, z = porte
    s.camera = camera('01 · Porte R01', (x-1.6, y-6.7, z+1.4), (x+.5, y, z+.85), 42)
    centre = longueur/2
    total = camera('02 · Ensemble', (centre-38, -180, 95), (centre, 0, 2), 45)
    total.data.type = 'ORTHO'
    total.data.ortho_scale = longueur*1.12
    flotte = bool(bpy.data.libraries)
    cible = (7., 0., 1.9)
    origine = (-29., -16., 11.) if flotte else (-8., -8., 3.8)
    if code in test.HISTORIQUE:
        cible, origine = (6.1, 0., 1.93), (-8., -8., 2.55)
    nez = camera('03 · Avant', origine, cible, 48)
    if flotte or code in test.HISTORIQUE:
        s.camera = nez
    if code in test.HISTORIQUE:
        # Le côté gauche montre les cinq jours hauts du Sud-Est ou les
        # doubles baies et le lettrage du portillon de l'Atlantique.
        if code == 'patrick':
            position, regard = (83.2, -12.65, 3.2), (85.45, -1.45, 1.97)
        else:
            position, regard = (95.35, -16.9, 3.1), (93., -1.45, 1.97)
        camera('04 · Voiture-bar R04', position, regard, 50)
        profil = camera('05 · Profil M1', (11.075, -24, 2.45), (11.075, 0, 2.45), 50)
        profil.data.type = 'ORTHO'
        profil.data.ortho_scale = 24.7

    for ecran in bpy.data.screens:
        for zone in ecran.areas:
            for espace in zone.spaces:
                if espace.type == 'FILE_BROWSER' and espace.params:
                    # Écraser aussi la fin des champs C après le caractère nul.
                    espace.params.directory = b'//' + b'_'*900
                    espace.params.filename = '_'*200
                    espace.params.directory = b'//'
                    espace.params.filename = ''
            if zone.type == 'VIEW_3D':
                vue = zone.spaces.active
                vue.overlay.show_overlays = False
                vue.shading.type = 'MATERIAL'
                vue.shading.use_scene_world = False
                vue.shading.use_scene_lights = False
                vue.lens = nez.data.lens
                vue.clip_start = .01
                cadre = vue.region_3d
                cadre.view_perspective = 'PERSP'
                cadre.view_location = cible
                cadre.view_rotation = nez.rotation_euler.to_quaternion()
                cadre.view_distance = (Vector(cible) - Vector(origine)).length
    bpy.context.view_layer.update()


def enregistrer(nom):
    bpy.ops.wm.save_as_mainfile(filepath=nom, compress=True, relative_remap=False, copy=True)
    if Path(nom).stem in test.AXES or Path(nom).stem in test.HISTORIQUE:
        gain = compacter(Path(nom), test.portable)
        print(f'{nom} · gain sans perte {gain} octets', flush=True)
    test.ouvrir(Path(nom))


def importer(code, source):
    s = scene_vide(code)
    bpy.ops.import_scene.gltf(filepath=str(source), import_pack_images=True,
                              merge_vertices=False, import_shading='NORMALS', loglevel=40)
    s.frame_set(0)
    organiser(s, code)
    for i, image in enumerate(im for im in bpy.data.images if im.source == 'FILE'):
        assert image.packed_file
        image.name = f'{code}_{i+1:02d}'
        image.filepath_raw = '//' + image.name + '.' + image.file_format.lower()
        for fichier in image.packed_files:
            fichier.filepath = image.filepath_raw
    cadrer(s, test.LONGUEUR[code], s.objects['Porte_R01_G'].matrix_world.translation, code)
    enregistrer(code + '.blend')
    test.rame(code, source)


def lier(nom, titre=None):
    with bpy.data.libraries.load(nom, link=True) as (src, dst):
        if not titre:
            titre, = (n for n in src.collections if n.startswith('TGV '))
        assert titre in src.collections
        dst.collections = [titre]
    c, = dst.collections
    return c


def instance(groupe, c, x, y):
    o = bpy.data.objects.new(c.name, None)
    groupe.objects.link(o)
    o.instance_type = 'COLLECTION'
    o.instance_collection = c
    o.empty_display_size = .35
    o.location = (x, y, 0)
    return o


def flotte(modules, liee=False):
    s = scene_vide('Flotte')
    rames = collection(s.collection, 'Cinq rames')
    for code, y in test.AXES.items():
        c = lier(code + '.blend')
        instance(rames, c, 0, y)
    porte = c.all_objects['Porte_R01_G'].location + Vector((0, y, 0))
    if modules:
        for nom, titre in [('voie', 'Voies'), ('catenaire', 'Caténaires')]:
            c = lier(nom + '.blend', 'LGV_' + nom)
            groupe = collection(s.collection, titre)
            for y in test.AXES.values():
                for i in range(5):
                    instance(groupe, c, 48*i - 1.2, y)
            groupe.hide_viewport = groupe.hide_render = True
    # Chaque nouvel appel à libraries.load recalcule les liens déjà présents.
    for lib in bpy.data.libraries:
        lib.filepath = '//' + Path(lib.filepath).name
    cadrer(s, max(test.LONGUEUR.values()), porte)
    enregistrer('flotte.blend')
    if liee:
        test.flotte(modules, liee=True)
        return
    # Après la première réouverture, les chemins // désignent les fichiers générés.
    # Écrire et rouvrir dans un dossier vide pour exclure tout recours aux voisins.
    if bpy.ops.file.pack_libraries() != {'FINISHED'}:
        raise RuntimeError('Impossible d’intégrer les bibliothèques de la flotte.')
    for lib in bpy.data.libraries:
        nom = lib.filepath
        # Le compactage peut laisser la fin du chemin absolu dans le champ C.
        lib.filepath = '//' + '_' * 1021
        lib.filepath = nom
    dossier = Path('autonome')
    dossier.mkdir()
    fichier = dossier / 'flotte.blend'
    enregistrer(str(fichier))
    test.flotte(modules, voisins=Path.cwd())
    fichier.replace('flotte.blend')


def reprendre(racine, inventaire, source, code):
    """Réutiliser une bibliothèque validée dans un dossier de travail vide."""
    from inventaire import empreinte
    if inventaire.get(f'glb/{code}.glb') != empreinte(source):
        return False
    nom = f'blender/{code}.blend'
    ancien = racine / nom
    if ancien.is_symlink() or ancien.resolve() != ancien or not ancien.is_file():
        raise ValueError(f'Fichier local ordinaire requis pour {nom}')
    cible = Path(ancien.name)
    # Le résultat reste modifiable indépendamment de la collection de départ.
    with ancien.open('rb') as entree, cible.open('xb') as sortie:
        shutil.copyfileobj(entree, sortie, length=1024 * 1024)
    if inventaire.get(nom) != empreinte(cible):
        raise ValueError(f'Empreinte différente pour {nom}')
    test.ouvrir(cible)
    test.rame(code, source)
    print('Bibliothèque réutilisée', code, flush=True)
    return True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--glb', type=Path, help='Dossier des rames GLB animées')
    parser.add_argument('--sortie', type=Path, required=True)
    parser.add_argument('--reutiliser', type=Path,
                        help='Racine de la collection précédente, inventaire et rames Blender vérifiés')
    parser.add_argument('--voie', type=Path, help='Dossier source des deux modules Blender facultatifs')
    parser.add_argument('--liee', action='store_true', help='Conserver les liens externes au lieu d’intégrer les bibliothèques')
    parser.add_argument('--verifier', action='store_true', help='Relire seulement les fichiers existants')
    parser.add_argument('--historique', action='store_true',
                        help='Patrick et Atlantique gris et bleu, deux fichiers autonomes hors flotte')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    if not bpy.app.background or not shutil.which('zstd'):
        parser.error('Prévoir Blender en arrière-plan et zstd dans le PATH.')
    if not args.glb and not args.verifier:
        parser.error('Indiquer --glb pour créer la collection.')
    if args.historique:
        if not args.glb:
            parser.error('Indiquer --glb pour comparer les deux rames historiques à leurs sources.')
        if args.voie or args.liee or args.reutiliser:
            parser.error('--voie, --liee et --reutiliser sont réservés à la flotte INOUI.')
    rames = test.HISTORIQUE if args.historique else test.AXES
    source = args.glb.resolve() if args.glb else None
    sortie = args.sortie.resolve()
    precedente = args.reutiliser.resolve() if args.reutiliser else None
    if precedente:
        if args.verifier:
            parser.error('--reutiliser est réservé à la construction de la flotte.')
        from inventaire import lire
        inventaire = lire(precedente / 'vitrine/fichiers.json')
    if args.verifier:
        if source:
            for code in rames:
                test.ouvrir(sortie/(code+'.blend'))
                test.rame(code, source/(code+'.glb'))
        if args.historique:
            return
        test.ouvrir(sortie/'flotte.blend')
        modules = bool(args.voie) or 'Voies' in bpy.data.collections
        test.flotte(modules, liee=args.liee, voisins=sortie if source else None)
        return
    modules = args.voie.resolve() if args.voie else None
    noms = [code + '.blend' for code in rames]
    if not args.historique:
        noms.append('flotte.blend')
    if modules:
        noms += ['voie.blend', 'catenaire.blend']
    if any((sortie/nom).exists() or (sortie/nom).is_symlink() for nom in noms):
        parser.error('Choisir un dossier de sortie sans fichiers homonymes.')
    if args.historique and any(not (source / (code+'.glb')).is_file() for code in rames):
        parser.error('Le dossier --glb doit contenir patrick.glb et argent.glb.')
    sortie.mkdir(parents=True, exist_ok=True)
    origine = Path.cwd()
    with tempfile.TemporaryDirectory(prefix='.collection-', dir=sortie) as tmp:
        try:
            os.chdir(tmp)
            for code in rames:
                glb = source / (code+'.glb')
                if precedente and reprendre(precedente, inventaire, glb, code):
                    continue
                importer(code, glb)
            if modules:
                for nom in ('voie.blend', 'catenaire.blend'):
                    shutil.copyfile(modules/nom, nom)
                    test.portable(Path(nom))
            if not args.historique:
                flotte(bool(modules), liee=args.liee)
            for nom in noms:
                os.link(nom, sortie/nom)
        finally:
            os.chdir(origine)


if __name__ == '__main__':
    main()
