# Publier une version de TGV 3D

Projet et dépôt indépendants, sans affiliation avec le groupe SNCF.

Les fichiers modifiables, la visionneuse et ses outils sont dans `main`. La branche `gh-pages` contient uniquement les fichiers du site. Les téléchargements groupés sont attachés à une version de GitHub. Les mises à jour sont manuelles.

## Modifier une rame

1. Partir de la dernière révision publique. Respecter les [origines et unités des modèles](forge/REPRISE.md). Mettre à jour ensemble les formats concernés, en conservant les noms des nœuds animés.
2. Contrôler les chemins de textures, les auteurs des images et les [crédits](LICENCES.md). Écarter les sauvegardes Blender, les répertoires de travail, les informations personnelles et les photos sans autorisation de diffusion.
3. Mettre à jour `vitrine/collection.json`, les images modifiées et les textes dans `rames/textes.json`. Actualiser la [feuille de route](FEUILLE-DE-ROUTE.md) quand une fonctionnalité est disponible.
4. Avant de vérifier l’inventaire complet, placer la flotte USDZ de l’édition dans `usdz/flotte.usdz`, même si les modèles sont inchangés. Ce fichier trop volumineux pour Git est distribué avec les [versions](https://github.com/Connected-Mate/tgv-3d/releases). Si les modèles changent, régénérer l’inventaire par `python3 -B forge/inventaire.py --partiel`. Dans cette édition, `--partiel` accepte l’absence de la visite de 48 secondes. Les [copies de lecture de la bande-annonce](forge/ARCHIVE.md#préparer-la-lecture-locale) appartiennent à la visionneuse. Le contrôle de l’archive vérifie qu’il y a exactement cent modèles.
5. Pour une nouvelle version, harmoniser le numéro des liens de téléchargement dans `vitrine/fichiers.mjs` et le [guide](README.md). Vérifier aussi `forge/REPRISE.md` et `LICENCES.md`. Garder les anciennes versions accessibles sur GitHub.

Pour ajouter une famille de trains, étendre aussi les listes de rames, les vues légendées et les contrôles de nombre dans `forge` et `tests`. Vérifier les accès, les points de vue et les volumes de la rame avant de publier sa fiche.

## Vérifier la collection

Utiliser Python 3.11 ou plus récent, une version LTS de Node.js et Git. Les contrôles de géométrie supplémentaires sont détaillés dans le [guide](README.md#verification).

```sh
python3 -B forge/fiches.py
python3 -B forge/fiches.py --verifier
python3 -B forge/inventaire.py --partiel --verifier
python3 -B -m unittest discover -s tests -p 'test_*.py'
node --test tests/servir.test.mjs tests/etudes.test.mjs
node servir.mjs
```

Depuis un autre terminal, lancer `node tests/publication.mjs URL`, en remplaçant `URL` par l’adresse locale avec sa barre finale. Le test utilise Chrome et Playwright. La variable `PLAYWRIGHT_PATH` permet de réutiliser une installation existante. Contrôler le lecteur avec `node tests/lecture.mjs URL`. Vérifier le studio et la capture locale avec `node tests/studio.mjs URL` et `node tests/tournage.mjs URL`. Contrôler les six pages statiques, l’ouverture d’une porte en 3D, les photos, le retour arrière et les téléchargements sur mobile.

Relire les changements et vérifier l’identité publique du commit avant de les enregistrer dans `main`. Pour la [version téléchargeable](forge/ARCHIVE.md), rattacher `tgv-3d.zip`, `flotte.usdz`, `flotte.blend` et les [deux MP4 du studio](forge/ARCHIVE.md#refaire-la-bande-annonce) au même commit. Contrôler les tailles et empreintes SHA-256 des cinq fichiers avant de publier.

## Mettre à jour GitHub Pages

Dans un dépôt propre, synchronisé avec `origin/main`, `python3 -B forge/pages.py ../site-tgv-3d` construit une copie de contrôle dans un nouveau dossier. Les modèles GLB et les aperçus sont servis sur place. Les grands tirages, les USDZ individuels et les projets Blender sont liés à la révision Git exacte. Le ZIP contient aussi les ressources nécessaires à un usage local.

Pour créer le commit du site dans le même dépôt sans changer de branche, utiliser la commande suivante. La dernière ligne indique le nouvel identifiant Git. Cette étape ne publie rien.

```sh
git fetch origin main gh-pages
python3 -B forge/branche.py --parent "$(git rev-parse origin/gh-pages)"
```

Relire le contenu avec `git show --stat IDENTIFIANT`. Publier par `git push origin IDENTIFIANT:refs/heads/gh-pages` en remplaçant `IDENTIFIANT` par la dernière ligne. Si la branche a évolué entre-temps, refaire la préparation depuis la version courante. Pour la toute première publication, omettre `--parent` et configurer GitHub Pages sur la racine de `gh-pages`.

Après le déploiement, vérifier [l’accueil](https://connected-mate.github.io/tgv-3d/), [le catalogue](https://connected-mate.github.io/tgv-3d/rames/), [le plan du site](https://connected-mate.github.io/tgv-3d/sitemap.xml) et les téléchargements dans un navigateur sans connexion à GitHub. Le test public s’exécute avec `node tests/publication.mjs https://connected-mate.github.io/tgv-3d/`.
