# Diffuser la collection

Depuis la racine du dépôt, après le commit, placer la flotte de la publication correspondante dans `usdz/flotte.usdz`. Utiliser Python 3.9 ou plus récent et Git. Prévoir 2 Gio libres sur un volume acceptant les liens physiques.

Pour l’édition sans film, exécuter les tests, le contrôle puis la création du ZIP avec les commandes suivantes.

```sh
python3 -B tests/test_archive.py
python3 -B forge/archive.py --sans-film
python3 -B forge/archive.py --sans-film ../tgv-3d.zip
```

Le mode `--sans-film` exige 43 GLB, 44 USDZ et 13 fichiers Blender. Les deux MP4 doivent être absents du disque, de HEAD et du manifeste. Les affiches JPG doivent aussi être absentes de HEAD. Ce mode ne retire aucun fichier d’une édition avec films.

Pour l’édition avec les deux films, utiliser le mode par défaut.

```sh
python3 -B forge/archive.py
python3 -B forge/archive.py ../tgv-3d.zip
```

Sans destination, le contrôle se fait sans créer de ZIP. Pour désigner un autre dépôt, ajouter `--racine CHEMIN`. Le fichier de sortie doit être nouveau et hors du dépôt.

La sélection part de HEAD et exclut les deux fichiers de configuration Git. Les contenus locaux sélectionnés doivent correspondre aux objets Git. Seule la flotte USDZ est ajoutée hors Git. Le ZIP reprend les licences, la documentation de publication et `sitemap.xml` suivis par Git. Si le dossier `rames/` est présent dans HEAD, il doit réunir la page du catalogue, les cinq fiches, `catalogue.css` et `textes.json`.

Le catalogue `vitrine/collection.json` doit répertorier 74 vues distinctes par rame, soit 370 vues pour les cinq rames. Le contrôle exige les trois fichiers WebP de chaque vue (paysage, portrait `-tel` et miniature `-mini`), la vue de couverture de chaque motrice et les deux planches de profil par rame. Une image présente sur disque mais absente du commit bloque la création du ZIP.

Dans les deux éditions, les tailles et les empreintes SHA-256 des 100 modèles doivent correspondre à l’inventaire. Par défaut, le contrôle exige aussi les deux films `films/flotte.mp4` et `films/flotte-mobile.mp4`, leurs empreintes et leurs tailles dans l’inventaire, ainsi que leurs affiches JPG du même nom dans HEAD. Après extraction, ouvrir la photothèque et, pour l’édition avec films, lire les deux formats.

Le filtre refuse les liens symboliques, les chemins inattendus et certains motifs de données privées. Relire les sources avant diffusion reste nécessaire.

Le programme relit toutes les entrées, contrôle leur CRC et leur SHA-256, puis affiche le SHA-256 du ZIP et la révision. Conserver cette somme pour vérifier le téléchargement. La limite est strictement inférieure à 2 Gio. Après extraction, lancer `node servir.mjs` depuis le dossier `tgv-3d`.

## Refaire la bande-annonce

**Du studio aux Alpes** est une boucle de 15 secondes consacrée au TGV M 1005, au Duplex 215 et à l’Atlantique 361. Les rames restent à l’arrêt. La caméra fait le tour des motrices tandis que les décors changent. Le rendu ne dépend pas de la vitesse de lecture du navigateur.

Utiliser Node.js 20 ou plus récent, Playwright, Chrome avec WebGL 2, FFmpeg avec libx264 et FFprobe. Les variables `PLAYWRIGHT_PATH` et `CHROME_PATH` peuvent désigner le dossier du module Playwright et l’exécutable de Chrome. Depuis la racine du dépôt, essayer d’abord une version légère.

```sh
node forge/bande-annonce.mjs vertical ../essai.mp4 --apercu
python3 -B tests/bande-annonce.py vertical ../essai.mp4 --apercu
```

Pour une publication en Full HD, produire les deux formats séparément. Le script sert la collection sur l’adresse locale `127.0.0.1` et ouvre une instance isolée de Chrome. Il ne remplace jamais un fichier existant.

```sh
node forge/bande-annonce.mjs vertical ../TGV-3D-vertical.mp4
node forge/bande-annonce.mjs paysage ../TGV-3D-paysage.mp4
python3 -B tests/bande-annonce.py vertical ../TGV-3D-vertical.mp4
python3 -B tests/bande-annonce.py paysage ../TGV-3D-paysage.mp4
```

Chaque MP4 contient 450 images à 30 images par seconde, sans son. Le calcul combine huit vues par image et réduit la définition de travail à 1080 × 1920 ou à 1920 × 1080. Pour modifier la mise en scène, éditer `decoupage` dans [bande-annonce.mjs](bande-annonce.mjs). Si les coupes changent, adapter leurs positions dans [le contrôle vidéo](../tests/bande-annonce.py). Vérifier la lumière sur le nez, les roues et les fils de contact de part et d’autre de chaque coupe, puis la jonction des images 449 et 0.

Les MP4 sont des pièces jointes de la version GitHub. Ils restent hors de l’archive des modèles et du déploiement GitHub Pages. L’option `--sans-film` du script d’archive concerne la visite des cinq rames, distincte de ces deux vidéos du studio. Les [licences et crédits](../LICENCES.md) s’appliquent aux rendus et aux ressources utilisées.
