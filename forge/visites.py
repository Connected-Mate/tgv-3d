"""Fiches autonomes des deux voitures-bars de la collection historique."""
from html import escape
import json

from bar.prises import ALLEES, PRISES, RATIOS

BARS = {
    'patrick': {
        'nom': 'Le bar de Patrick',
        'titre': 'Voiture-bar du TGV Sud-Est (1981)',
        'resume': 'Visitez le bar du TGV Sud-Est orange en 3D. Découvrez le comptoir de Patrick, son kiosque à journaux et cinq rendus 4K. Modèle téléchargeable en GLB, Blender et USDZ.',
        'source': 'https://www.archives.sncf.com/interieur-de-la-voiture-bar-du-tgv-sud-est/',
        'credit': 'Archives SNCF · Août 1981',
        'notice': 'Le bar partage la quatrième voiture avec une salle de seconde classe. La main courante suit les cinq petites fenêtres. Face aux tablettes brunes, un jonc en inox épouse le retour orange du comptoir.',
        'vues': {
            'ensemble': ('Le bar', 'Le retour orange et les tablettes sous les cinq hublots'),
            'kiosque': ('Comptoir', 'Le jonc en inox et le kiosque à journaux'),
            'office': ('Allée', 'Le passage et le guéridon vus depuis l’autre bout du bar'),
            'repas': ('Plateau', 'Une collation sur le dessus poli du comptoir'),
            'detail': ('Presse', 'Les magazines du présentoir en laiton'),
        },
    },
    'argent': {
        'nom': 'Le bar de l’Atlantique',
        'titre': 'Voiture-bar du TGV Atlantique (1989)',
        'resume': 'Explorez le bar du TGV Atlantique gris et bleu en 3D. Retrouvez le plafond jaune et les deux îlots de 1989. Cinq rendus 4K et fichiers Blender, GLB et USDZ.',
        'source': 'https://www.timeout.fr/paris/actualites/une-geniale-expo-photo-sur-la-food-ferroviaire-est-a-decouvrir-en-ce-moment-a-ground-control-080425',
        'credit': 'Photographie de 1989 publiée dans Time Out',
        'notice': 'Deux rangées de fenêtres éclairent les îlots carrelés et les tabourets de la voiture 4. Le plafond jaune se prolonge au-dessus du guichet. La scène évoque le lancement de la série en 1989. La rame 361 de la collection date de 1990.',
        'vues': {
            'ensemble': ('Le bar', 'Les îlots et le plafond jaune de la voiture 4'),
            'kiosque': ('Guichet', 'Le bandeau du bar et le retour vitré du guichet'),
            'office': ('Allée', 'Le passage entre les tabourets et les îlots'),
            'repas': ('Déjeuner', 'Le carrelage hexagonal sous le déjeuner'),
            'detail': ('Carte', 'La carte en francs et les rayons de l’office'),
        },
    },
}

FORMATS = (
    ('glb', 'GLB', 'Visite web et moteurs 3D', 'model/gltf-binary'),
    ('blend', 'Blender', 'Scène, lumières et cinq caméras', 'application/x-blender'),
    ('usdz', 'USDZ', 'Aperçu sur Mac, iPhone et iPad', 'model/vnd.usdz+zip'),
)


def chaine(objet):
    return json.dumps(objet, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')


def outil(nom, dessin, titre, contenu=''):
    libelle = escape(titre)
    return (f'<button type="button" data-action="{nom}" title="{libelle}" aria-label="{libelle}">'
            f'<i data-icone="{dessin}"></i>{contenu}</button>')


def fiche(site, git, credit, licence, code, series, inventaire):
    rel = '../../../'
    bar, rame = BARS[code], series[code]
    titre, nom, annee = bar['titre'], bar['nom'], str(rame['annee'])
    adresse = site + 'histoire/' + rame['chemin'] + '/bar/'
    assert list(bar['vues']) == list(PRISES[code]) == list(RATIOS[code])
    fichiers, tirages, encodages, photos, ages = [], [], [], [], []
    for identifiant, r in series.items():
        ref = '../../' + r['chemin'] + '/bar/'
        selection = ' aria-current="page"' if identifiant == code else ''
        ages.append(f'<a href="{ref}" data-periode="{identifiant}"{selection}>'
                    f'<i></i><span>{r["annee"]}</span> <b>{r["nom"]}</b></a>')
    for ext, label, description, type_mime in FORMATS:
        chemin = f'historique/{code}-bar.{ext}'
        taille = inventaire[chemin]['octets']
        octets = f'{taille / 1e6:.1f}'.replace('.', ',') + ' Mo'
        fichiers.append(f'<a href="{rel}{chemin}" download><b>{label}</b>'
                        f'<span>{description}</span><small>{octets}</small><i data-icone="charge"></i></a>')
        encodages.append({'@type':'MediaObject', 'encodingFormat':type_mime,
                          'contentUrl':git + '/raw/refs/heads/main/' + chemin, 'contentSize':str(taille)+' B'})
    for vue, (legende, alt) in bar['vues'].items():
        chemin = f'historique/photos/{code}/bar-{vue}.webp'
        mini = f'vitrine/memoire/{code}/bar-{vue}.webp'
        photos.append(site + mini)
        tirages.append(f'<a href="{rel}{chemin}" download data-vue="{vue}" title="{escape(alt)}">'
                       f'<img src="{rel}{mini}" width="1024" height="{round(1024 / RATIOS[code][vue])}" alt="">'
                       f'<span>{legende}</span></a>')
    conf = {'code':code, 'allee':ALLEES[code], 'prises':PRISES[code],
            'legendes':{cle:alt for cle, (_, alt) in bar['vues'].items()}}
    schema = {'@context':'https://schema.org','@type':'3DModel','@id':adresse+'#modele','url':adresse,
              'name':titre+' en 3D','inLanguage':'fr','description':bar['resume'],'image':photos,
              'encoding':encodages,'license':licence,'usageInfo':git+'/blob/main/LICENCES.md',
              'isAccessibleForFree':True,'isPartOf':{'@type':'CollectionPage','url':site+'histoire/'}}
    retour = rel + '?mode=historique&amp;modele=' + code + '&amp;voiture=4#patrimoine'
    croix = outil('fermer','retirer','Fermer')
    aide = outil('aide','aide','À propos de la visite et photo d’époque')
    importations = {'imports':{'three':rel+'vitrine/three/three.module.min.js','three/addons/':rel+'vitrine/three/'}}
    return f'''<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#101419">
  <title>{titre} en 3D · Blender, GLB et USDZ | TGV 3D</title>
  <meta name="description" content="{bar['resume']}">
  <link rel="canonical" href="{adresse}">
  <link rel="icon" type="image/svg+xml" href="{rel}vitrine/signe.svg">
  <meta name="robots" content="max-image-preview:large">
  <meta property="og:type" content="website">
  <meta property="og:title" content="{titre} en 3D">
  <meta property="og:description" content="{bar['resume']}">
  <meta property="og:url" content="{adresse}">
  <meta property="og:image" content="{photos[0]}">
  <meta property="og:image:alt" content="{bar['vues']['ensemble'][1]}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="preload" href="{rel}vitrine/dm.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="{rel}vitrine/manrope.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="{rel}vitrine/visite-bar.css">
  <script type="application/ld+json">{chaine(schema)}</script>
  <script type="application/json" id="parcours">{chaine(conf)}</script>
  <script type="importmap">{chaine(importations)}</script>
  <script type="module" src="{rel}vitrine/visite-bar.mjs"></script>
</head>
<body data-rame="{code}">
  <main id="salon">
    <div id="regard" tabindex="0" role="region" aria-label="Vue du bar en trois dimensions" aria-describedby="gestes">
      <img id="attente" src="{rel}vitrine/memoire/{code}/bar-ensemble.webp" fetchpriority="high" alt="{bar['vues']['ensemble'][1]}">
      <img id="epreuve" alt="" draggable="false" hidden>
    </div>
    <div class="degrade" aria-hidden="true"></div>
    <header>
      <p class="indep">{credit}</p>
      <div class="entete">
        <a id="retour" href="{retour}" aria-label="Explorer la voiture 4 sur la rame entière"><i data-icone="retour"></i><span>La rame</span></a>
        <nav class="periodes" aria-label="Voitures-bars historiques">{''.join(ages)}</nav>
        <div class="actions">
          {outil('partager','partager','Copier le lien de cette vue')}
          <a id="telecharger" href="#fichiers" aria-label="Télécharger la voiture-bar" title="Télécharger la voiture-bar"><i data-icone="charge"></i><span>Télécharger</span></a>
        </div>
      </div>
    </header>
    <div class="rail" role="group" aria-label="Cadrage">
      {outil('plus','plus','Zoom avant (+)')}
      {outil('moins','moins','Zoom arrière (−)')}
      {outil('origine','reset','Recentrer (R)')}
      {outil('photo','appareil','Enregistrer une image HD')}
      {outil('discret','plein','Masquer les commandes (H)')}
    </div>
    <button id="rouvrir" data-action="montrer" aria-label="Afficher les commandes" hidden><i data-icone="reduire"></i></button>
    <footer>
      <div class="cartel">
        <p>Voiture 4 · {rame['serie']} · {annee}</p>
        <div class="ligne"><h1>{nom}</h1>{aide}</div>
        <div class="modes" role="group" aria-label="Affichage">
          <button type="button" data-mode="volume" aria-pressed="true"><i data-icone="vue" data-taille="16"></i>Visite 3D</button>
          <button type="button" data-mode="photo" aria-pressed="false">Photos 4K</button>
        </div>
      </div>
      <nav class="pellicule" aria-label="Cinq points de vue">{''.join(tirages)}</nav>
      <div class="promenade">
        <div id="deplacement">
          <label for="avancer">Avancer dans l’allée</label>
          <div class="ligne">
            {outil('reculer','precedent','Reculer dans l’allée')}
            <input id="avancer" type="range" min="0" max="1000" step="1" value="0">
            {outil('avancer','suivant','Avancer dans l’allée')}
          </div>
        </div>
        <button id="tirage" data-action="original" hidden><i data-icone="charge"></i>Télécharger la photo</button>
      </div>
    </footer>
    <p id="statut" role="status" hidden></p>
  </main>
  <aside id="fichiers" class="fiche" aria-labelledby="titre-fichiers">
    <a class="revenir" href="#salon">Retour à la visite</a>{croix}
    <p class="rubrique">TGV 3D · Collection historique</p>
    <h2 id="titre-fichiers">{nom}</h2>
    <p>{titre}. La scène comprend le mobilier et les objets de service. Les dimensions sont estimées.</p>
    <div class="formats">{''.join(fichiers)}</div>
    <p>Fichiers et tirages sous <a href="{licence}" target="_blank" rel="noopener">CC BY 4.0</a>. Les marques et les références conservent leurs droits propres.</p>
    <nav><a href="{git}" target="_blank" rel="noopener">Code sur GitHub ↗</a><a href="../">Rame entière ↗</a></nav>
  </aside>
  <aside id="notice" class="fiche" aria-labelledby="titre-notice">
    {croix}<p class="rubrique">{annee} · Modèle indépendant</p>
    <h2 id="titre-notice">{nom}</h2>
    <p>{bar['notice']}</p>
    <p>Les dimensions, les couleurs et les parties hors champ sont estimées. Les menus, les prix et les emballages ont été recréés pour la scène.</p>
    <a class="document" href="{bar['source']}" target="_blank" rel="noopener">Voir la photo d’époque ↗<small>Michel Henri · {bar['credit']}</small></a>
    <h3>Se déplacer</h3>
    <p id="gestes">Faites glisser la vue pour regarder autour de vous. Pincez ou utilisez la molette pour zoomer. Les flèches haut et bas déplacent le regard dans l’allée. Les flèches gauche et droite permettent de tourner.</p>
    <nav><a href="{rel}?mode=historique&amp;modele={code}#studio">La frise ↗</a><a href="{git}/blob/main/forge/BARS-HISTORIQUES.md" target="_blank" rel="noopener">Sources ↗</a></nav>
  </aside>
  <noscript><p>Les cinq tirages 4K et les modèles sont disponibles ci-dessus. Activez JavaScript pour la visite 3D.</p></noscript>
</body>
</html>
'''
