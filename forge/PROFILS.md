# Recalculer les profils HD

Depuis la racine de la bibliothèque, utiliser Blender 5.2 avec Cycles et son encodeur WebP intégré. Cette commande produit un aperçu des deux cadrages du TGV M en 768 pixels de large, à un échantillon par pixel.

```sh
blender -b --factory-startup --disable-autoexec --offline-mode -t 2 --python-exit-code 1 \
  -P forge/profils.py -- --sortie apercu-m --rame m --apercu
```

Pour les dix planches à la taille de la vitrine, prévoir un calcul long sur processeur, à 48 échantillons par pixel au maximum.

```sh
blender -b --factory-startup --disable-autoexec --offline-mode -t 2 --python-exit-code 1 \
  -P forge/profils.py -- --sortie profils-hd
```

Le dossier de sortie doit être neuf et son parent doit exister. Le script ouvre la scène **03 · Studio** de chaque fichier `blender/studio/<rame>.blend` sans l’enregistrer. Il lit les longueurs dans `vitrine/collection.json`. Les fichiers de `planches/` restent intacts.

Pour limiter le calcul, ajouter `--rame` suivi de `m`, `oceane`, `duplex`, `reseau` ou `atlantique`, ou choisir une seule vue avec `--vue longueur` ou `--vue raccord`.

| Vue | Fichier produit | Cadrage orthographique |
|---|---|---|
| 107 | `<rame>-longueur.webp` | Rame entière avec 2 m de marge de chaque côté, hauteur de 6,8 m. WebP sans perte de 15 360 px de large. |
| 101 | `<rame>-raccord.png` | Motrice de tête et première voiture, champ de 50 × 6,819 m. PNG RVB 8 bits de 4 140 × 565 px. |

Chaque rame reçoit deux bandes de lumière rasante le long des essieux. Elles sont liées aux pièces du roulement pour conserver la patine des jupes et l’ombre au sol. Leur intensité décroît près des motrices, déjà éclairées dans le studio. Ces sources n’existent que pendant le calcul du profil.

Les coordonnées correspondent à la fonction `planche` de `vitrine/profil.mjs`. Avant de copier des rendus HD dans `planches/`, vérifier le cadrage et le niveau du rail.
