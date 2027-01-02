# Publier une version de TGV 3D

Projet et dépôt indépendants, sans affiliation avec le groupe SNCF.

Les fichiers modifiables, la visionneuse et ses outils sont dans `main`. La branche `gh-pages` contient uniquement les fichiers du site. Les téléchargements groupés sont attachés à une version de GitHub. Les mises à jour sont manuelles.

## Modifier une rame

1. Partir de la dernière révision publique. Respecter les [origines et unités des modèles](forge/REPRISE.md). Mettre à jour ensemble les formats concernés, en conservant les noms des nœuds animés.
2. Contrôler les chemins de textures, les auteurs des images et les [crédits](LICENCES.md). Écarter les sauvegardes Blender, les répertoires de travail, les informations personnelles et les photos sans autorisation de diffusion.
3. Mettre à jour `vitrine/collection.json`, les images modifiées et les textes dans `rames/textes.json`. Actualiser la [feuille de route](FEUILLE-DE-ROUTE.md) quand une fonctionnalité est disponible.
4. Avant de vérifier l’inventaire complet, placer la flotte USDZ de l’édition dans `usdz/flotte.usdz`, même si les modèles sont inchangés. Le [plafond de GitHub](https://docs.github.com/fr/repositories/working-with-files/managing-large-files/about-large-files-on-github) est de 100 Mio par fichier. Seule la flotte USDZ dépasse ce plafond. Elle se télécharge avec les [versions](https://github.com/Connected-Mate/tgv-3d/releases). Si les modèles INOUI changent, régénérer leur inventaire avec `python3 -B forge/inventaire.py --partiel`. Cette option accepte l’absence de la visite de 48 secondes. Pour les rames historiques, exécuter séparément `python3 -B forge/inventaire.py --historique` avant de régénérer les fiches. Les [copies de lecture de la bande-annonce](forge/ARCHIVE.md#préparer-la-lecture-locale) appartiennent à la visionneuse. Le contrôle de l’archive vérifie les 100 modèles et modules de la collection INOUI et les douze fichiers 3D historiques.
5. Pour une nouvelle version, harmoniser le numéro des liens de téléchargement dans `vitrine/fichiers.mjs` et le [guide](README.md). Vérifier aussi `forge/REPRISE.md` et `LICENCES.md`. Garder les anciennes versions accessibles sur GitHub.

Consulter le [guide des deux voitures-bars historiques](forge/BARS-HISTORIQUES.md) avant de modifier leurs scènes de détail. Après un changement de géométrie, régénérer les cartes d’éclairement avec le dépliage des nouveaux GLB et vérifier les trajets avec `python3 -B tests/test_bars_anciens.py`.

Les aperçus du studio reprennent chaque voiture des GLB complets. Pour les refaire, installer [meshoptimizer 0.23.0 dans un répertoire de travail séparé](forge/apercus.mjs) et définir `MESHOPTIMIZER_DIR` comme indiqué en tête du script. Choisir un répertoire de sortie neuf. Les deux commandes produisent respectivement les cinq rames INOUI et les deux rames historiques.

```sh
node forge/apercus.mjs . ../apercus
node forge/apercus.mjs . ../apercus --historique
```

Après remplacement des GLB concernés dans `vitrine/studio/modeles/`, contrôler les deux jeux à l’octet près. Les tests de géométrie vérifient en particulier les vitrages, les marquages, les dossiers, les rampes lumineuses et le contact des roues sur le rail.

```sh
node forge/apercus.mjs . vitrine/studio/modeles --verifier
node forge/apercus.mjs . vitrine/studio/modeles --historique --verifier
node --test tests/baies-distantes.test.mjs tests/lointain.test.mjs
```

Pour une voiture-bar ou une cabine, mettre à jour le [guide des références](forge/BARS-ET-CABINES.md). Distinguer les photos de la rame, celles d’autres exemplaires et les détails estimés. Vérifier les [liens vers les cinq aménagements](README.md#monter-à-bord) après tout changement de cadrage.

Pour ajouter une famille de trains, étendre aussi les listes de rames, les vues légendées et les contrôles de nombre dans `forge` et `tests`. Vérifier les accès, les points de vue et les volumes de la rame avant de publier sa fiche.

## Vérifier la collection

Utiliser Python 3.11 ou plus récent avec NumPy, une version LTS de Node.js et Git. Les contrôles de géométrie supplémentaires sont détaillés dans le [guide](README.md#verification).

```sh
python3 -B forge/inventaire.py --historique --verifier
python3 -B forge/fiches.py
python3 -B forge/fiches.py --verifier
python3 -B forge/inventaire.py --partiel --verifier
python3 -B forge/objectifs.py --check
python3 -B -m unittest discover -s tests -p 'test_*.py'
node --test tests/*.test.mjs
node servir.mjs
```

La commande `python3 -B forge/objectifs.py --check` vérifie les axes de prise de vue dans les GLB. La suite Python inclut [le contrôle du passage entre les rangées](tests/test_allees.py) dans les 16 salons.

Dans un autre terminal, remplacer `URL` par l’adresse locale avec sa barre finale. Les tests utilisent Chrome et Playwright. La variable `PLAYWRIGHT_PATH` permet de réutiliser une installation existante.

| Contrôle | Commande |
| --- | --- |
| Catalogue et fiches des rames | `node tests/publication.mjs URL` |
| Curseur de comparaison et zoom synchronisé sur deux vues | `node tests/reel.mjs URL` puis `node tests/deux-vues.mjs URL` |
| Comparer depuis une visite et retrouver le même angle au retour | `node tests/photos-bord.mjs URL` |
| Lecteur vidéo | `node tests/lecture.mjs URL` |
| Frise et bascule INOUI | `node tests/chronologie.mjs URL` puis `node tests/enchainements.mjs URL` |
| Rames historiques, 36 portes et 16 tirages | `node tests/patrimoine.mjs URL` puis `node tests/album-historique.mjs URL` |
| Bars de 1981 et 1989, déplacement, téléchargement, dix tirages et mode sans WebGL | `node tests/visite-bar.mjs URL` |
| Studio et capture locale | `node tests/studio.mjs URL` puis `node tests/tournage.mjs URL` |
| Cadrages sur petit écran et reflets | `node tests/visite-salons.mjs URL` |
| Avancer dans l’allée, faire une pause, partager la position et retrouver la vue | `node tests/marche.mjs URL` |
| Visite automatique depuis la vue choisie, arrêt et retour arrière | `node tests/visite-a-bord.mjs URL` |
| Tirages HD sans WebGL et retour en 3D au bon étage | `node tests/tirages-a-bord.mjs URL` |

Sur une machine avec WebGL 2 et une cible HDR, utiliser `node tests/rendu-salles.mjs URL --complet`. Ce test parcourt les 231 points de vue de jour et de nuit, soit 462 rendus. Il recherche les valeurs infinies ou indéfinies dans les couleurs des pixels. Vérifier la ligne récapitulative pour s’assurer que l’anticrénelage MSAA a été testé sur cette machine.

Sur macOS, [le parcours WebKit](tests/RecetteMaquettes.swift) couvre les deux collections, la frise, les portes et les comparaisons sur deux largeurs d’écran. Le format étroit simule uniquement la disposition du téléphone.

Contrôler les neuf pages statiques, l’ouverture d’une porte en 3D, les photos, le retour arrière et les téléchargements sur mobile.

Relire les changements et vérifier l’identité publique du commit avant de les enregistrer dans `main`. Pour la [version téléchargeable](forge/ARCHIVE.md), rattacher `tgv-3d.zip`, `flotte.usdz`, `flotte.blend` et les [deux MP4 du studio](forge/ARCHIVE.md#refaire-la-bande-annonce) au même commit. Contrôler les tailles et empreintes SHA-256 des cinq fichiers avant de publier.

## Mettre à jour GitHub Pages

Dans un dépôt propre, synchronisé avec `origin/main`, `python3 -B forge/pages.py ../site-tgv-3d` construit une copie de contrôle dans un nouveau dossier. Les 43 GLB de la collection INOUI et les aperçus des deux collections sont servis sur place. Les deux GLB historiques en pleine définition, les grands tirages, les USDZ individuels et les projets Blender sont liés à la révision Git exacte. Le ZIP contient aussi les ressources nécessaires à un usage local.

Pour créer le commit du site dans le même dépôt sans changer de branche, utiliser la commande suivante. La dernière ligne indique le nouvel identifiant Git. Cette étape ne publie rien.

```sh
git fetch origin main gh-pages
python3 -B forge/branche.py --parent "$(git rev-parse origin/gh-pages)"
```

Relire le contenu avec `git show --stat IDENTIFIANT`. Publier par `git push origin IDENTIFIANT:refs/heads/gh-pages` en remplaçant `IDENTIFIANT` par la dernière ligne. Si la branche a évolué entre-temps, refaire la préparation depuis la version courante. Pour la toute première publication, omettre `--parent` et configurer GitHub Pages sur la racine de `gh-pages`.

Après le déploiement, vérifier [l’accueil](https://connected-mate.github.io/tgv-3d/), [le catalogue](https://connected-mate.github.io/tgv-3d/rames/), [le plan du site](https://connected-mate.github.io/tgv-3d/sitemap.xml) et les téléchargements dans un navigateur sans connexion à GitHub. Le test public s’exécute avec `node tests/publication.mjs https://connected-mate.github.io/tgv-3d/`.
