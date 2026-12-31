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
