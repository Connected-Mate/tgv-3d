#!/usr/bin/env python3
"""Éditer les onze pages statiques et le plan du site à partir du catalogue local."""
from __future__ import annotations

import argparse
from html import escape as e
import json
import epoque
import visites
from pathlib import Path
from urllib.parse import urlencode

RACINE = Path(__file__).resolve().parents[1]
SITE = 'https://connected-mate.github.io/tgv-3d/'
GIT = 'https://github.com/Connected-Mate/tgv-3d'
CREDIT = 'Projet et dépôt indépendants, sans affiliation avec le groupe SNCF.'
CC = 'https://creativecommons.org/licenses/by/4.0/'
ORDRE = ('m', 'duplex', 'oceane', 'reseau', 'atlantique')
FORMATS = (('glb', 'glb', 'GLB', 'model/gltf-binary', 'Rame animée'),
           ('blender', 'blend', 'Blender', 'application/x-blender', 'Projet modifiable'),
           ('usdz', 'usdz', 'USDZ', 'model/vnd.usdz+zip', 'Aperçu Apple'))
DETAIL = {'m':'face', 'duplex':'livree', 'oceane':'porte', 'reseau':'voitures', 'atlantique':'profil'}
SALON = {'m':('bar','bar',6), 'duplex':('bar','comptoir',1), 'oceane':('salon-1','premiere',0),
         'reseau':('salon-1','premiere',0), 'atlantique':('bar','bar',0)}
GROS_PLANS = {
    'm': ('salon-1', 7, 'La gorge lumineuse en Première'),
    'duplex': ('salon-1', 5, 'La lampe de table en Première'),
    'oceane': ('salon-1', 6, 'La liseuse dans la têtière'),
    'reseau': ('salon-2', 5, 'La tablette en Seconde'),
    'atlantique': ('salon-1', 5, 'Le coin lecture en Première'),
}


IMAGES = {
    'm': [('jour-captage','Le pantographe','Archet du pantographe sous la caténaire'),
          ('jour-bord-conduite','La vue du conducteur','Pupitre et écrans de conduite face à la voie'),
          ('soir-feux','Les projecteurs','Optiques blanches allumées à quai le soir')],
    'duplex': [('jour-bogie','La suspension','Roue de la motrice, ressort et amortisseur'),
               ('jour-bord-table','Le carré de seconde','Table entre deux rangées de sièges en seconde classe'),
               ('soir-arriere','Les feux de fin de convoi','Deux feux rouges sur la motrice arrière')],
    'oceane': [('jour-baies','Les deux niveaux','Deux rangées de fenêtres séparées par un filet rouge'),
               ('jour-bord-carre','Le carré de première','Fauteuils et tablette en vis-à-vis côté fenêtre'),
               ('soir-cabine','La cabine côté quai','Profil du pare-brise et vitre latérale de la cabine')],
    'reseau': [('jour-articulation','Entre deux voitures','Bogie commun sous l’articulation de deux voitures'),
               ('jour-bord-fenetre','Côté fenêtre','Places en vis-à-vis et tablette de première classe'),
               ('soir-parebrise','Le pare-brise','Siège du conducteur visible à travers le vitrage')],
    'atlantique': [('jour-toiture','La ligne de toiture','Vue plongeante du raccord entre la motrice et la première voiture'),
                   ('jour-bord-poste','Au poste de conduite','Fauteuil et console du conducteur vus depuis le seuil'),
                   ('soir-voitures','Les voitures à quai','Porte rouge et baies de première classe à la tombée du jour')]
}
EXTERIEURS = {'m':'Feux et ouïes du nez', 'duplex':'Marquages sur la motrice', 'oceane':'Accès à une voiture',
              'reseau':'Voitures à un niveau en soirée', 'atlantique':'Profil de la motrice et des premières voitures'}
INTERIEURS = {'m':'La mezzanine du Bistro', 'duplex':'Le comptoir du bar', 'oceane':'La salle de première classe',
              'reseau':'L’allée de première classe', 'atlantique':'La voiture-bar'}


def vignettes(r):
    i = r['id']
    nom = f"{train(r)} {r['number']}"
    images = {v['file'] for v in r['images']}
    vues = []
    for angle, titre, description in IMAGES[i]:
        cle = i + '-studio-' + angle
        if cle not in images:
            raise ValueError(f'Vue absente pour {nom} · {cle}')
        cible = url3d(r, 'photos', photo=cle)
        vues.append(f"""<a href="../../planches/{cle}.webp" data-visite="../../{cible}">
          <img src="../../planches/{cle}-mini.webp" alt="{e(description)} · {nom}" width="1280" height="720" loading="lazy" decoding="async">
          <span>{e(titre)} <span aria-hidden="true">↗</span></span></a>""")
    return '\n'.join(vues)


def lire(nom):
    return json.loads((RACINE / nom).read_text(encoding='utf-8'))


def voie(i=None):
    return 'rames/' + ('tgv-' + i + '/' if i else '')


def train(r):
    return r['name'] if r['name'].startswith('TGV ') else 'TGV ' + r['name']


def nombre(n):
    return f'{n:.3f}'.rstrip('0').rstrip('.').replace('.', ',')


def studio(i, nom='motrice', ambiance='fond', mini=True):
    return f"planches/{i}-studio-{ambiance}-{nom}{'-mini' if mini else ''}.webp"


def url3d(r, page='volume', **args):
    return '?'+e(urlencode(dict(rame=r['id'], **args)))+'#'+page


def entete(titre, description, i, image, contenu, schema):
    rel = '../../' if i else '../'
    ici = SITE + voie(i)
    legende = schema['name'] if i else 'Le Duplex, le TGV M et l’Atlantique côte à côte'
    crumbs = [('TGV 3D', SITE), ('Les cinq rames', SITE+voie())]
    if i:
        crumbs.append((schema['name'], ici))
    donnees = {
        '@context':'https://schema.org',
        '@graph': [schema, {'@type':'BreadcrumbList','itemListElement':[
            {'@type':'ListItem','position':k,'name':v,'item':p}
            for k, (v,p) in enumerate(crumbs, 1)]}]
    }
    ld = json.dumps(donnees,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
    return f"""<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{e(titre)}</title>
  <meta name="description" content="{e(description)}">
  <link rel="canonical" href="{ici}">
  <link rel="icon" type="image/svg+xml" href="{rel}vitrine/signe.svg">
  <link rel="preload" href="{rel}vitrine/manrope.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="{rel}rames/catalogue.css">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="fr_FR">
  <meta property="og:site_name" content="TGV 3D">
  <meta property="og:url" content="{ici}">
  <meta property="og:title" content="{e(titre)}">
  <meta property="og:description" content="{e(description)}">
  <meta property="og:image" content="{SITE}{image}">
  <meta property="og:image:alt" content="Vue en studio · {e(legende)}">
  <meta name="robots" content="max-image-preview:large">
  <meta property="og:image:type" content="image/webp">
  <meta property="og:image:width" content="{3840 if i else 1920}">
  <meta property="og:image:height" content="{2160 if i else 1080}">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">{ld}</script>
  <noscript><style>
    #fiche a[href*="?rame="],#fiche .sommaire .action,#fiche .communs>a{{display:none}}
    .indication{{margin:20px auto 0;color:var(--leger);font-size:15px}}
  </style></noscript>
</head>
<body>
  <a class="saut" href="#fiche">Aller au contenu</a>
  <aside class="notice">{CREDIT}</aside>
  <header><nav class="large" aria-label="Navigation">
    <a class="marque" href="{rel}"><img width="39" height="25" alt="" src="{rel}vitrine/signe.svg">TGV 3D</a>
    <a class="lien" href="{rel}rames/"{' aria-current="page"' if not i else ''}>Les cinq rames</a>
    <a href="{GIT}">GitHub <span aria-hidden="true">↗</span></a>
  </nav></header>
  <main id="fiche" class="large">
    <noscript><p class="indication">Les photos et les téléchargements sont disponibles ici. Pour manipuler les modèles en 3D, activez JavaScript.</p></noscript>{contenu}</main>
  <footer><div class="large">
    <p>{CREDIT} Les maquettes sont des reconstitutions. Les noms et les marques restent la propriété de leurs titulaires.</p>
    <div><a href="{rel}histoire/">Collection historique</a>
    <a href="{GIT}/blob/main/LICENCES.md">Licences et crédits</a>
    <a href="{GIT}/blob/main/FEUILLE-DE-ROUTE.md">Prochaines étapes</a>
    <a href="{GIT}/issues/new">Signaler un écart</a></div>
  </div></footer>
  <script>
    for (const lien of document.querySelectorAll('a[data-visite]')) lien.href = lien.dataset.visite
  </script>
</body>
</html>
"""


def carte(r,rel,priority=False):
    nom=train(r)
    i=r['id']
    n=r['number']
    niveaux='deux niveaux' if r['decks']==2 else 'un niveau'
    return f"""<a class="carte" href="{rel}{voie(i)}">
    <img src="{rel}{studio(i)}" width="1280" height="720" alt="Motrice du {nom} {n}" {'fetchpriority="high"' if priority else 'loading="lazy"'} decoding="async">
    <div><span class="serie">Rame {n} · {r['cars']} voitures à {niveaux}</span>
    <h2>{nom} <span aria-hidden="true">↗</span></h2></div></a>"""


def catalogue(rames):
    cartes='\n'.join(carte(rames[i],'../',i=='m') for i in ORDRE)
    contenu=f"""
    <section class="sommaire">
      <p class="surtitre">Collection INOUI · 05 rames</p>
      <h1>Les cinq rames</h1>
      <p class="chapô">Choisissez une rame, regardez comment elle est construite et téléchargez-la pour votre projet. Chaque modèle est disponible en GLB, USDZ et Blender.</p>
      <a class="action" href="../#volume">Ouvrir la visionneuse 3D <span aria-hidden="true">↗</span></a>
    </section>
    <section class="grille" aria-label="Choisir une rame">{cartes}
      <section class="futur">
        <p class="surtitre">Collection historique</p>
        <h2>De Patrick à l’Atlantique</h2>
        <p>Retrouvez la rame 01 orange des débuts de la grande vitesse et la rame 361 dans sa livrée gris et bleu de 1990.</p>
        <a href="../histoire/">Voir les deux modèles historiques <span aria-hidden="true">↗</span></a>
      </section>
    </section>
    <section class="communs"><h2>Réunir les cinq rames</h2>
      <p>Les fichiers de flotte réunissent les cinq trains à la même échelle. Les rails et les caténaires sont fournis séparément.</p>
      <a class="action" href="../#fichiers">Télécharger la flotte</a>
      <noscript><a class="action" href="{GIT}/releases/latest">Télécharger la flotte sur GitHub</a></noscript>
    </section>"""
    titre='Modèles 3D de TGV à télécharger en GLB, USDZ et Blender'
    desc='Comparez les TGV M, Duplex, Océane, Réseau et Atlantique en 3D. Cinq rames à l’échelle avec portes animées, intérieurs et voies séparées.'
    sch={'@type':'CollectionPage','name':'Les cinq rames','inLanguage':'fr','url':SITE+voie(),
         'description':desc,'mainEntity':{'@type':'ItemList','numberOfItems':5,
         'itemListElement':[{'@type':'ListItem','position':j,'name':train(rames[i]),'url':SITE+voie(i)}
                            for j,i in enumerate(ORDRE,1)]}}
    return entete(titre,desc,None,'vitrine/studio/affiches/trio.webp',contenu,sch)


def fiche(i,rames,texte,inventaire):
    rel='../../'
    r=rames[i]
    nom=train(r)
    n=r['number']
    lieu,angle,numero=SALON[i]
    interieur=studio(i,'bord-'+angle,'jour')
    sur_photo=url3d(r,espace=lieu,**({'vue':numero} if numero else {}))
    salon,detail,titre_detail=GROS_PLANS[i]
    gros_plan=url3d(r,espace=salon,vue=detail)
    photo=studio(i,DETAIL[i], 'soir' if i=='reseau' else 'fond')
    options={'oceane':{'voiture':8,'portes':60}, 'reseau':{'voiture':1,'ambiance':'nuit'}}.get(i,{})
    vue=url3d(r,point=texte['repere'],**options)
    places=sum(bool(c.get('porte')) for c in r['caisses'])*2
    adresse=SITE+voie(i)
    modele=studio(i,mini=False)
    dl=[]
    encodages=[]
    for dossier,ext,nom_f,mime,qual in FORMATS:
        chemin=f'{dossier}/{i}.{ext}'
        taille=inventaire[chemin]['octets']
        dl.append(f'<a class="telecharger" href="{rel}{chemin}" download><b>{nom_f}<span aria-hidden="true">↓</span></b><small>{qual} · {nombre(round(taille/1e6,1))} Mo</small></a>')
        encodages.append({'@type':'MediaObject','name':nom_f,'contentUrl':SITE+chemin if ext=='glb' else GIT+'/raw/refs/heads/main/'+chemin,
                          'encodingFormat':mime,'contentSize':str(taille)+' bytes'})
    suivant=ORDRE[(ORDRE.index(i)+1)%len(ORDRE)]
    contenu=f"""
    <nav class="fil" aria-label="Fil d’Ariane"><a href="../">Les cinq rames</a> <span aria-hidden="true">/</span> {nom}</nav>
    <article>
      <div class="heros">
        <div>
          <p class="surtitre">Rame {n} · {e(r['series'])}</p>
          <h1>{nom} <span>en 3D</span></h1>
          <p class="chapô">{e(texte['intro'])}</p>
          <div class="actions"><a class="action" href="{rel}{url3d(r)}">Explorer en 3D <span aria-hidden="true">↗</span></a><a href="#telecharger">Télécharger</a></div>
        </div>
        <a class="couverture" href="{rel}{modele}" data-visite="{rel}{url3d(r)}" aria-label="Voir le {nom} {n}">
          <img width="3840" height="2160" src="{rel}{modele}" srcset="{rel}{studio(i)} 1280w, {rel}{modele} 3840w" sizes="(max-width: 800px) 94vw, 55vw" fetchpriority="high" alt="Vue de trois quarts du {nom}, rame {n}">
        </a>
      </div>
      <dl class="chiffres">
        <div><dt>Longueur du modèle</dt><dd>{nombre(r['length'])} m</dd></div>
        <div><dt>Voitures</dt><dd>{r['cars']}</dd></div>
        <div><dt>{'Niveaux' if r['decks']>1 else 'Niveau'}</dt><dd>{r['decks']}</dd></div>
        <div><dt>Portes animées</dt><dd>{places}</dd></div>
      </dl>
      <div class="reportage">
        <section>
          <a href="{rel}{photo.replace('-mini.webp','.webp')}" data-visite="{rel}{vue}"><img loading="lazy" src="{rel}{photo}" width="1280" height="720" alt="{e(EXTERIEURS[i])} · {nom} {n}"></a>
          <h2>{e(texte['titre_detail'])}</h2><p>{e(texte['detail'])}</p>
          <a href="{rel}{vue}">Voir le détail en 3D <span aria-hidden="true">↗</span></a>
        </section>
        <section>
          <a href="{rel}{interieur.replace('-mini.webp','.webp')}" data-visite="{rel}{sur_photo}"><img loading="lazy" src="{rel}{interieur}" width="1280" height="720" alt="{e(INTERIEURS[i])} · {nom} {n}"></a>
          <h2>À bord du {nom}</h2><p>{e(texte['interieur'])}</p>
          <div class="visites"><a href="{rel}{url3d(r,espace=lieu)}">Visiter l’intérieur <span aria-hidden="true">↗</span></a>
            <a href="{rel}{gros_plan}">{e(titre_detail)} <span aria-hidden="true">↗</span></a></div>
        </section>
      </div>
      <section class="selection">
        <h2>Le {nom} en détail</h2>
        <div>{vignettes(r)}</div>
      </section>
      <div class="traces">
        <p>Référence · <a href="{e(texte['source'])}">{e(texte['source_titre'])}</a></p>
        <a href="{rel}{url3d(r,'photos')}">Les 74 vues du {nom} <span aria-hidden="true">↗</span></a>
      </div>
      <section class="obtenir" id="telecharger">
        <p class="surtitre">Échelle 1:1 · Unité de travail en mètres</p>
        <h2>Télécharger le {nom} en 3D</h2>
        <p>Les trois fichiers contiennent la rame entière et ses portes animées. La voie et les espaces intérieurs sont disponibles séparément.</p>
        <div class="formats">{''.join(dl)}</div>
        <a href="{rel}{url3d(r,'fichiers')}">Choisir une voiture, un intérieur ou la voie <span aria-hidden="true">↗</span></a>
        <p class="credit">Création originale sous <a href="{CC}">CC BY 4.0</a>. Pour réutiliser ces fichiers, consultez les <a href="{GIT}/blob/main/LICENCES.md">crédits et droits des tiers</a>.</p>
      </section>
    </article>
    <nav class="suite" aria-label="Autres modèles"><a href="../">Toutes les rames</a>
      <a href="../tgv-{suivant}/">{train(rames[suivant])} <span aria-hidden="true">→</span></a></nav>"""
    galerie=[SITE+modele,SITE+photo,SITE+interieur]
    galerie.extend(SITE+f'planches/{i}-studio-{angle}-mini.webp' for angle,_,_ in IMAGES[i])
    schema={'@type':'3DModel','@id':adresse+'#modele','name':nom+' '+n+' en 3D','url':adresse,
            'description':texte['description'],'image':galerie,'inLanguage':'fr',
            'license':CC,'usageInfo':GIT+'/blob/main/LICENCES.md','isAccessibleForFree':True,
            'encoding':encodages,'isPartOf':{'@type':'CollectionPage','url':SITE+voie()}}
    return entete(nom+' en 3D · Rame '+n+' à télécharger | GLB, USDZ, Blender',texte['description'],i,modele,contenu,schema)


def produire():
    trains=lire('vitrine/collection.json')
    textes=lire('rames/textes.json')
    if set(textes)!=set(ORDRE) or set(trains)!=set(ORDRE):
        raise ValueError('Fiches de rames incomplètes')
    inventaire=lire('vitrine/fichiers.json')
    yield 'rames/index.html',catalogue(trains)
    for i in ORDRE:
        yield voie(i)+'index.html',fiche(i,trains,textes[i],inventaire)
    anciens=lire('historique/fichiers.json')
    yield 'histoire/index.html',epoque.index(SITE,GIT,CREDIT)
    pages=['',voie()]+[voie(i) for i in ORDRE]+['histoire/']
    for code, rame in epoque.SERIES.items():
        chemin='histoire/'+rame['chemin']+'/'
        pages.append(chemin)
        yield chemin+'index.html',epoque.fiche(SITE,GIT,CREDIT,CC,code,anciens)
        pages.append(chemin+'bar/')
        yield chemin+'bar/index.html',visites.fiche(SITE,GIT,CREDIT,CC,code,epoque.SERIES,anciens)
    xml=['<?xml version="1.0" encoding="UTF-8"?>','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    xml += [f'  <url><loc>{SITE}{page}</loc></url>' for page in pages]
    yield 'sitemap.xml','\n'.join(xml+['</urlset>',''])


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--verifier', action='store_true')
    args=p.parse_args()
    for nom,html in produire():
        cible=RACINE/nom
        if args.verifier:
            if cible.read_text(encoding='utf-8')!=html:
                raise SystemExit('À actualiser · '+nom)
        else:
            cible.parent.mkdir(parents=True,exist_ok=True)
            cible.write_text(html,encoding='utf-8')
    print('11 pages de collection et 12 URL canoniques')
