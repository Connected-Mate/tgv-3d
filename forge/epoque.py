"""Éditer les trois pages d’histoire, également utilisables sans JavaScript."""

from html import escape as e
import json

SERIES = {
    'patrick': {
        'chemin':'patrick', 'nom':'Patrick', 'serie':'TGV Sud-Est', 'numero':'01',
        'titre':'Patrick, le TGV Sud-Est orange en 3D', 'teinte':'Orange et gris anthracite',
        'epoque':'1981 – 1985', 'annee':1981, 'longueur':'200,19', 'voitures':8, 'motrices':'23001 et 23002',
        'resume':'Explorez le TGV Sud-Est orange n° 01. Huit vues 4K de Patrick, sa motrice, ses huit voitures et ses portes animées. Fichiers Blender, GLB et USDZ.',
        'chapo':'Le « 01 » blanc sur la porte de la motrice signe la première rame de présérie du Sud-Est. Retrouvez Patrick sous ses couleurs des premières années de Paris–Lyon.',
        'origine':'La SNCF reçoit Patrick en 1978 pour les essais de la ligne nouvelle. La rame 02, qui la rejoint, est surnommée Sophie. Le service commercial Paris–Lyon commence en septembre 1981. La maquette reprend la silhouette de cette période.',
        'particularite':'Regardez sous la première voiture. Le bogie le plus proche de la motrice entraîne lui aussi la rame. À l’autre extrémité, la huitième voiture présente la même disposition. Le modèle compte 386 sièges, dont 35 en seconde classe dans la voiture-bar.',
        'profil':'La longue grille sombre se prolonge jusque sous la signature TGV. Le pavillon remonte par paliers derrière le pare-brise.',
        'sources':[
            ('Du prototype au Sud-Est', 'https://patrimoine.sncf.com/2024/10/31/le-premier-tgv-ne-date-pas-de-1981-mais-de-1971/'),
            ('Les plans de Patrick et Sophie', 'https://docrail.fr/il-y-a-40-ans-le-tgv/'),
            ('La rame 53 en 1985', 'https://commons.wikimedia.org/wiki/File:02.08.85_Paris-Gare-de-Lyon_TGV_53.jpg'),
            ('Le bar en 1981', 'https://www.archives.sncf.com/interieur-de-la-voiture-bar-du-tgv-sud-est/'),
            ('Les bogies du Sud-Est', 'https://cgvf.fr/wp-content/uploads/2023/09/Bogie-des-TGV-PSE-2012.pdf'),
        ],
        'photos':[
            ('face','Le nez de Patrick','Sur les nervures du cache d’attelage, les quatre lettres blanches de la SNCF suivent les plis de la tôle. Le troisième fanal se loge au-dessus des deux vitres.'),
            ('cabine','Le poste de conduite','La vitre latérale et son petit déflecteur forment un triangle à l’arrière du pare-brise. Sur la porte, le numéro 01 est peint en blanc.'),
            ('raccord','Le raccord avec la voiture 1','Le soufflet sépare la motrice de la voiture de première classe. La bande anthracite passe de la grande grille aux fenêtres.'),
            ('porte','L’accès de première classe','Le vantail coulisse devant la caisse. La plaque de destination reste à gauche de l’accès et le marchepied se déploie sous le seuil.'),
            ('bar','La voiture 4','Cinq petites baies hautes signalent le couloir du bar. Un lettrage blanc, au niveau des fenêtres, en marque l’entrée.'),
            ('nuit','Les phares de la rame 01','Les deux optiques externes éclairent la voie. Derrière le pare-brise, les plafonniers soulignent le bord du pavillon bas.'),
        ]},
    'argent': {
        'chemin':'atlantique', 'nom':'Atlantique', 'serie':'TGV Atlantique', 'numero':'361',
        'titre':'TGV Atlantique gris et bleu en 3D', 'teinte':'Gris argent et bleu',
        'epoque':'1990', 'annee':1989, 'longueur':'237,59', 'voitures':10, 'motrices':'24121 et 24122',
        'resume':'La rame 361 du TGV Atlantique dans sa livrée bleu et argent de 1990. Découvrez ses dix voitures, ses huit vues 4K et ses fichiers GLB, Blender et USDZ.',
        'chapo':'Un filet blanc encadre le bleu sur une caisse argentée. Sous le pare-brise, le numéro 361 identifie la même rame qu’on retrouve plus loin sur la frise en livrée INOUI.',
        'origine':'Le TGV Atlantique entre en service commercial en 1989. La rame 361 rejoint la série le 3 août 1990. Le modèle évoque cette période, lorsque les motrices portent encore le sigle TGV blanc sur leur bandeau bleu.',
        'particularite':'Avec deux voitures supplémentaires, la rame mesure 37,40 mètres de plus que le Sud-Est. Les dix voitures sont à un niveau. Les bogies moteurs sont regroupés sous les deux motrices. Les 485 sièges se répartissent dans neuf voitures. La quatrième est entièrement consacrée au bar.',
        'profil':'La bande bleue s’amorce derrière la porte de conduite. Sur la motrice, l’angle du filet blanc suit l’inclinaison du bandeau.',
        'sources':[
            ('La fiche de la série Atlantique', 'https://www.tgvinoui.sncf/voyager/voyager-avec-tgv-inoui/tout-savoir-sur-la-flotte-tgv-inoui'),
            ('La mise en service de la rame 361', 'https://fr.wikipedia.org/wiki/TGV_Atlantique'),
            ('La composition des dix voitures', 'https://trains-europe.fr/sncf/tgv/atlantique.htm'),
            ('Les essais de 1989', 'https://docrail.fr/tgv-en-images-40-ans-de-grande-vitesse/'),
            ('La livrée à Guingamp en 1990', 'https://commons.wikimedia.org/wiki/File:30.07.90_Guingamp_TGV_314_%26_335.jpg'),
        ],
        'photos':[
            ('face','Le capot de la 361','La lumière glisse sur le gris argent du nez. Une grille étroite sépare les optiques et une pige d’attelage émerge au centre, en partie basse.'),
            ('cabine','Le numéro sous la vitre','La marque bleue 361 occupe une trappe du capot. Plus bas, un second numéro repère la motrice 24121.'),
            ('raccord','La motrice et la voiture 1','Le sigle TGV blanc s’arrête au soufflet. Le hublot du fourgon précède les deux paires de fenêtres du salon de huit places.'),
            ('porte','La première classe en rouge','Le rouge découpe un large pan oblique dans la bande bleue. À l’ouverture, le vantail et son hublot se déplacent le long de la voiture.'),
            ('bar','Le bar en jaune','Les baies hautes longent le couloir de la quatrième voiture. À l’extrémité côté voiture 5, le mot BAR se lit à la verticale, sur la porte jaune.'),
            ('nuit','La 361 à la tombée du jour','Sur l’autre face de la motrice, l’éclairage rasant fait ressortir les joints des trappes du capot et le galbe de la caisse.'),
        ]},
}

ETAPES = (
    (1981, 'patrick', 'Patrick', 'Début du service commercial du TGV Sud-Est sur Paris–Lyon.'),
    (1989, 'argent', 'Atlantique', 'L’Atlantique passe au bleu et à l’argent. La 361 arrive en 1990.'),
    (1992, 'reseau', 'Réseau', 'Les premières rames Réseau arrivent un an avant l’ouverture de Paris–Lille à grande vitesse.'),
    (1996, 'duplex', 'Duplex', 'Avec le Duplex, les voyageurs accèdent pour la première fois au niveau supérieur d’un TGV.'),
    (2016, 'oceane', 'Océane', 'Les premières rames Océane relient Paris à Bordeaux en décembre.'),
    (2021, 'atlantique', 'Atlantique rénové', 'Une nouvelle rénovation de la série Atlantique commence. Voici la 361 en livrée INOUI.'),
    (2026, 'm', 'TGV M', 'Des motrices raccourcies dégagent la place pour une neuvième voiture.'),
)


def url(code, vue='studio'):
    return '?mode=historique&amp;modele=' + code + '#' + vue


def image(code, vue, alt, rel, prioritaire=False):
    mode = 'fetchpriority="high"' if prioritaire else 'loading="lazy" decoding="async"'
    return (f'<img width="1024" height="576" {mode} '
            f'src="{rel}vitrine/memoire/{code}/{vue}.webp" alt="{e(alt)}">')


def page(site, git, credit, titre, description, code, contenu, schema):
    rel = '../../' if code else '../'
    chemin = 'histoire/' + (SERIES[code]['chemin']+'/' if code else '')
    canonical = site + chemin
    vignette = site+'vitrine/memoire/'+(code or 'patrick')+'/avant.webp'
    schema = {'@context':'https://schema.org', 'inLanguage':'fr', 'url':canonical,
              'description':description, 'isAccessibleForFree':True, **schema}
    donnees = json.dumps(schema, separators=(',', ':'), ensure_ascii=False).replace('</','<\\/')
    libelle = 'Le TGV Sud-Est orange de trois quarts' if code != 'argent' else 'Le TGV Atlantique gris et bleu de trois quarts'
    return f'''<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>{e(titre)} | TGV 3D</title>
  <meta name="description" content="{e(description)}">
  <meta name="theme-color" content="#10141a">
  <link rel="canonical" href="{canonical}">
  <link rel="sitemap" href="{rel}sitemap.xml" type="application/xml">
  <link rel="icon" href="{rel}vitrine/signe.svg" type="image/svg+xml">
  <meta name="robots" content="max-image-preview:large">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="fr_FR">
  <meta property="og:site_name" content="TGV 3D">
  <meta property="og:title" content="{e(titre)}">
  <meta property="og:description" content="{e(description)}">
  <meta property="og:url" content="{canonical}">
  <meta property="og:image" content="{vignette}">
  <meta property="og:image:alt" content="{libelle}">
  <meta property="og:image:width" content="1024">
  <meta property="og:image:height" content="576">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">{donnees}</script>
  <link rel="stylesheet" href="{rel}histoire/collection.css">
</head>
<body class="{code or 'sommaire'}">
  <a class="saut" href="#recit">Aller au contenu</a>
  <aside>{credit}</aside>
  <header><nav class="large" aria-label="Navigation principale">
    <a class="marque" href="{rel}"><img width="39" height="25" alt="" src="{rel}vitrine/signe.svg">TGV 3D</a>
    <a href="{rel}histoire/"{' aria-current="page"' if not code else ''}>Historique</a>
    <a class="bouton" href="{rel}{url(code or 'patrick')}">Studio 3D <span aria-hidden="true">↗</span></a>
  </nav></header>
  <main id="recit">{contenu}
  </main>
  <footer><nav class="large" aria-label="Ressources">
    <a href="{rel}histoire/">La chronologie</a>
    <a href="{rel}rames/">Les cinq TGV INOUI</a>
    <a href="{git}/blob/main/forge/HISTOIRE.md">Sources et restitution</a>
    <a href="{git}/blob/main/LICENCES.md">Licences</a>
    <a href="{git}">GitHub ↗</a>
  </nav></footer>
</body>
</html>
'''


def index(site, git, credit):
    contenu = '''
    <div class="large introduction">
      <div class="entree">
        <div><p class="etiquette">Collection historique</p><h1>Du Sud-Est au TGV M</h1></div>
        <p>En 1981, huit voitures orange relient Paris à Lyon. Huit ans plus tard, l’Atlantique gris et bleu en aligne dix. Ouvrez les deux rames en 3D ou parcourez leurs tirages en 4K.</p>
      </div>
      <div class="duo">'''
    items = []
    for n, (cle, rame) in enumerate(SERIES.items(), 1):
        sous = rame['chemin']+'/'
        items.append({'@type':'ListItem','position':n,'url':site+'histoire/'+sous,'name':rame['titre']})
        contenu += f'''
        <a class="rame {cle}" href="{sous}">
          {image(cle, 'avant', rame['serie']+' · '+rame['teinte'], '../', n == 1)}
          <div><p class="etiquette">{rame['epoque']} · Rame {rame['numero']}</p><h2>{rame['nom']} <span aria-hidden="true">↗</span></h2>
          <p>{rame['teinte']} · {rame['voitures']} voitures</p></div>
        </a>'''
    contenu += '''
      </div>
    </div>
    <section class="papier"><div class="large">
      <div class="entree">
        <div><p class="etiquette">1981 – 2026</p><h2>Sept étapes en 3D</h2></div>
        <p>Chaque date ouvre la rame dans le studio. Les deux premières maquettes portent leurs livrées d’époque. À partir du Réseau, la date situe la série ou sa rénovation, avec les modèles dans leurs couleurs INOUI actuelles.</p>
      </div>
      <ol class="dates">'''
    for an, code, nom, texte in ETAPES:
        contenu += f'''
        <li><a href="../{url(code)}"><time datetime="{an}">{an}</time><b>{nom}</b><span>{texte}</span><i aria-hidden="true">↗</i></a></li>'''
    contenu += '''
      </ol>
    </div></section>'''
    return page(site, git, credit, 'Histoire des TGV en 3D, de Patrick au TGV M',
                'Explorez sept étapes de l’histoire des TGV. Téléchargez le TGV Sud-Est orange et l’Atlantique bleu et argent en GLB, Blender et USDZ.',
                None, contenu, {'@type':'CollectionPage','name':'Du Sud-Est au TGV M',
                                'mainEntity':{'@type':'ItemList','itemListElement':items}})


def fiche(site, git, credit, cc, code, inventaire):
    r = SERIES[code]
    autre = SERIES['argent' if code == 'patrick' else 'patrick']
    rel = '../../'
    profil = 'Profil de la motrice '+r['serie']+' n° '+r['numero']

    def tirage(vue, nom):
        return (f'<a class="tirage" aria-label="{e(nom)} · Ouvrir le rendu 4K" '
                f'href="{rel}historique/photos/{code}/{vue}.webp">'
                f'{image(code, vue, nom, rel, vue == "avant")}<span>4K ↗</span></a>')

    contenu = f'''
    <article>
      <div class="hero large">
        <div>
          <p class="etiquette">{r['serie']} · Rame {r['numero']}</p>
          <h1>{r['nom']}</h1>
          <p>{r['chapo']}</p>
          <div class="actions">
            <a class="bouton clair" href="{rel}{url(code,'patrimoine')}">Explorer la rame <span aria-hidden="true">↗</span></a>
            <a href="bar/">Visiter le bar <span aria-hidden="true">↗</span></a>
            <a href="#fichiers">Télécharger ↓</a>
          </div>
        </div>
        {tirage('avant', r['titre']+' · vue de trois quarts')}
      </div>
      <dl class="large">
        <div><dt>Époque</dt><dd>{r['epoque']}</dd></div>
        <div><dt>Longueur</dt><dd>{r['longueur']} m</dd></div>
        <div><dt>Voitures</dt><dd>{r['voitures']} · un niveau</dd></div>
        <div><dt>Motrices</dt><dd>{r['motrices']}</dd></div>
      </dl>
      <section class="papier">
        <div class="large">
          <div class="histoire">
            {tirage('profil',profil)}
            <div>
              <p class="etiquette">{r['teinte']}</p>
              <h2>{r['serie']}</h2>
              <p>{r['origine']}</p>
              <p>{r['particularite']}</p>
            </div>
          </div>
          <div class="entree">
            <h2>Les détails de la rame</h2>
            <p>{r['profil']} Sélectionnez une image pour examiner le tirage 4K.</p>
          </div>
          <div class="vues">'''
    for i, (vue, titre, texte) in enumerate(r['photos'], 1):
        contenu += f'''
            <figure>
              {tirage(vue,titre+' · '+r['nom'])}
              <figcaption><span>{i:02}</span><div><h3>{titre}</h3><p>{texte}</p></div></figcaption>
            </figure>'''
    contenu += f'''
          </div>
        </div>
      </section>
      <section id="fichiers" class="large">
        <div class="entree">
          <div><p class="etiquette">Rame {r['numero']} · Unités en mètres</p><h2>Les fichiers 3D</h2></div>
          <p>Chaque format contient la rame complète avec l’animation des portes. Les voies sont séparées. La cabine et les salons d’époque ne se visitent pas.</p>
        </div>
        <div class="formats">'''
    encodages = []
    for ext, nom, media, aide in (
            ('glb','GLB','model/gltf-binary','Web et logiciels 3D'),
            ('blend','Blender','application/x-blender','Projet modifiable'),
            ('usdz','USDZ','model/vnd.usdz+zip','Appareils Apple')):
        fichier = 'historique/'+code+'.'+ext
        taille = f"{inventaire[fichier]['octets']/1e6:.1f}".replace('.',',')+' Mo'
        encodages.append({'@type':'MediaObject', 'encodingFormat':media, 'contentSize':taille,
                          'contentUrl':git+'/raw/refs/heads/main/'+fichier})
        contenu += f'''
          <a href="{rel}{fichier}" download><b>{nom}</b><small>{taille}</small><span>{aide}</span><i aria-hidden="true">↓</i></a>'''
    contenu += f'''
        </div>
        <p>Maquette et tirages originaux sous <a href="{cc}">CC BY 4.0</a>. Les marques et les références conservent leurs <a href="{git}/blob/main/LICENCES.md">conditions propres</a>.</p>
      </section>
      <section class="documents large">
        <h2>Repères et sources</h2>
        <p>Les plans et vues d’époque documentent plusieurs exemplaires. Les teintes, la toiture et les petits marquages sont des reconstitutions.</p>
        <ul>'''
    for nom, adresse in r['sources']:
        contenu += f'''
          <li><a href="{e(adresse)}">{nom} ↗</a></li>'''
    contenu += f'''
        </ul>
        <a class="suivant" href="../{autre['chemin']}/"><span>Autre rame historique</span>{autre['nom']} ↗</a>
      </section>
    </article>'''
    modele = {'@type':'3DModel','name':r['titre'],'image':site+f'vitrine/memoire/{code}/avant.webp',
              'license':cc,'encoding':encodages,'usageInfo':git+'/blob/main/LICENCES.md',
              'isPartOf':{'@type':'CollectionPage','url':site+'histoire/'}}
    return page(site, git, credit, r['titre']+' · Blender, GLB et USDZ',
                r['resume'],code,contenu,modele)
