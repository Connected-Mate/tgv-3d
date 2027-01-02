# Diffuser la collection

Depuis la racine du dépôt, après le commit, placer la flotte de la publication correspondante dans `usdz/flotte.usdz`. Utiliser Python 3.9 ou plus récent et Git. Prévoir 2 Gio libres sur un volume acceptant les liens physiques.

Pour l’édition avec le studio et sa boucle de 15 secondes, exécuter les tests, le contrôle puis la création du ZIP avec les commandes suivantes.

```sh
python3 -B tests/test_archive.py
python3 -B forge/archive.py --sans-film
python3 -B forge/archive.py --sans-film ../tgv-3d.zip
```

Le mode `--sans-film` exclut la visite longue de 48 secondes. Il exige les 43 GLB, 44 USDZ et 13 fichiers Blender de la collection INOUI et de ses modules. Les deux rames historiques et leurs voitures-bars ajoutent quatre GLB, quatre USDZ, quatre fichiers Blender et 26 tirages 4K dans `historique/`. Le dossier `historique/lumiere/` contient les deux cartes d’éclairement, les deux panoramas de réflexion et le paysage commun aux bars. Les sept aperçus du studio et les fichiers de décor sont comptés à part. Les vidéos de la visite longue dans `films/` doivent être absentes du disque, de HEAD et du manifeste. Leurs affiches JPG doivent aussi être absentes de HEAD. Ce mode ne retire aucun fichier. Les deux copies légères dans `vitrine/studio/boucles/` font partie de la visionneuse dans les deux éditions.

Pour ajouter les deux cadrages de la visite longue, utiliser le mode par défaut.

```sh
python3 -B forge/archive.py
python3 -B forge/archive.py ../tgv-3d.zip
```

Sans destination, le contrôle se fait sans créer de ZIP. Pour désigner un autre dépôt, ajouter `--racine CHEMIN`. Le fichier de sortie doit être nouveau et hors du dépôt.

La sélection part de HEAD et exclut les deux fichiers de configuration Git. Les contenus locaux sélectionnés doivent correspondre aux objets Git. Seule la flotte USDZ est ajoutée hors Git. Le ZIP reprend les licences, la documentation de publication et `sitemap.xml` suivis par Git. Si le dossier `rames/` est présent dans HEAD, il doit réunir la page du catalogue, les cinq fiches, `catalogue.css` et `textes.json`.

Le catalogue `vitrine/collection.json` doit répertorier 74 vues distinctes par rame, soit 370 vues pour les cinq rames. Le contrôle exige les trois fichiers WebP de chaque vue (paysage, portrait `-tel` et miniature `-mini`), la vue de couverture de chaque motrice et les deux planches de profil par rame. Une image présente sur disque mais absente du commit bloque la création du ZIP.

Dans les deux éditions, les tailles et les empreintes SHA-256 des 100 modèles et modules de la collection INOUI et des douze fichiers 3D historiques doivent correspondre à leurs inventaires respectifs. Par défaut, le contrôle exige aussi les deux films `films/flotte.mp4` et `films/flotte-mobile.mp4`, leurs empreintes et leurs tailles dans l’inventaire, ainsi que leurs affiches JPG du même nom dans HEAD. Après extraction, ouvrir la photothèque et, pour l’édition avec films, lire les deux formats.

Le filtre refuse les liens symboliques, les chemins inattendus et certains motifs de données privées. Relire les sources avant diffusion reste nécessaire.

Le programme relit toutes les entrées, contrôle leur CRC et leur SHA-256, puis affiche le SHA-256 du ZIP et la révision. Conserver cette somme pour vérifier le téléchargement. La limite est strictement inférieure à 2 Gio. Après extraction, lancer `node servir.mjs` depuis le dossier `tgv-3d`.

## Préparer la lecture locale

Les deux téléchargements de la bande-annonce sur GitHub restent en pleine qualité. La vitrine inclut deux copies à débit réduit, en conservant les 450 images dans chaque format Full HD. La lecture n’utilise aucun service externe, y compris depuis un clone. Le ZIP historique de la version 1.4 précède l’ajout de ces copies.

Placer les originaux `TGV-3D-vertical.mp4` et `TGV-3D-paysage.mp4` dans le même dossier. Cette commande prépare les deux copies et vérifie leur cadence, les coupes, la continuité de la boucle et le budget de 15 Mo pour la paire. Elle requiert Python, FFmpeg avec libx264 et FFprobe.

```sh
python3 -B forge/boucles.py ../originaux ../boucles
```

Vérifier le résultat avant de mettre à jour `vitrine/studio/boucles/`. Relancer ensuite le contrôle du lecteur avec `node tests/lecture.mjs http://127.0.0.1:8000/`.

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
