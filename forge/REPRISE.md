# Placer une rame dans une autre scène

Pour une rame animée, emporter un seul fichier, par exemple `glb/m.glb`, `usdz/m.usdz` ou `blender/m.blend`. Les textures sont intégrées. Les variantes `-poste`, `-salon`, `-bar` et `-fauteuil` sont des scènes de détail avec leur propre origine. Pour le poste du TGV M, importer toute la scène GLB, qui comporte 57 objets racines.

## Réutiliser Patrick ou l’Atlantique gris et bleu

Choisissez `historique/patrick` pour le Sud-Est orange ou `historique/argent` pour l’Atlantique 361 de 1990. Chaque nom existe avec les extensions `.glb`, `.usdz` et `.blend`. Ces rames sont indépendantes de la flotte INOUI et suivent le même axe longitudinal X. Pour les centrer, déplacez ensemble toutes les racines du modèle et les modules de voie de −100,095 m ou −118,795 m respectivement.

Pour la voiture-bar seule, ouvrez `historique/patrick-bar` ou `historique/argent-bar` dans le format de votre choix. Le repère local est en mètres, X vers la voiture 5. Le sol de la salle est à Z = 0 dans Blender et à Y = 0 en GLB et en USDZ. Le [guide des bars historiques](BARS-HISTORIQUES.md) détaille les cadrages et la lumière.

Dans le dossier `historique/photos/`, chaque album contient huit vues extérieures de 3 840 × 2 160 pixels et cinq vues du bar de 3 840 pixels de large. La page [Histoire](../histoire/) les légende et renvoie aux sources. Les originaux et leurs adaptations doivent être crédités selon les [conditions de réutilisation](../LICENCES.md).

## Réexporter le poste du TGV M

Avec Blender 5.2, ouvrez la scène **11 · Le poste de conduite** dans `blender/studio/m.blend`. Après vos retouches, enregistrez une copie et conservez les noms des groupes. Depuis la racine du dépôt, adaptez le chemin de la copie et choisissez un nom de sortie libre.

```sh
blender -b --factory-startup --disable-autoexec --offline-mode -t 2 \
  blender/studio/m.blend -S "11 · Le poste de conduite" \
  --python-exit-code 1 -P forge/extraire-poste-m.py -- ../m-poste.glb
```

Le [script](extraire-poste-m.py) exporte les 57 objets de la cabine avec leurs textures. Les caméras, le décor et les lumières restent dans Blender.

## Poser le TGV M sur 240 m de voie

1. Importer la rame à l’origine en conservant ses transformations. Une unité vaut un mètre. Le nez de tête est près de X = 0 et la rame s’étend vers +X.
2. Ajouter `voie` et `catenaire` du même format. Placer cinq exemplaires de chaque module aux abscisses **−1,20 · 46,80 · 94,80 · 142,80 · 190,80 m**, les deux autres coordonnées à zéro.
3. Vérifier le contact des roues et de l’archet. Le dessus des rails est à la hauteur zéro et le dessous du fil à 5,56 m. **Désactiver la pose automatique au sol.** Les boudins des roues descendent de 26 mm sous le dessus des rails. Le ballast descend de 72 cm.

Pour centrer le TGV M sur l’origine, décaler ensemble le train, la voie et la caténaire de **−100,948 m en X**, soit la moitié de la longueur nominale de la rame vers −X.

## Déplacer le train avec ses portes

Déplacer la racine de la rame entière. Dans le GLB, la carrosserie et `Acces_voyageurs` sont deux branches sœurs. Déplacer la carrosserie seule laisse les portes et les marches sur place.

| Dans le repère du fichier | Verticale | Quai G à 3 s | Quai D à 9 s |
| --- | --- | --- | --- |
| GLB et USDZ | +Y | +Z | −Z |
| Blender | +Z | −Y | +Y |

Ces côtés se mesurent depuis l’axe de chaque rame. À 25 images/s, vérifier les images 75 et 225 pour les portes ouvertes, puis 0, 150 et 300 pour les deux côtés fermés.

## Réutiliser une motrice ou une voiture

Dans la vitrine, sélectionner l’élément sur le schéma de la rame, puis ouvrir **Fichiers**. La sélection reste active. L’export GLB conserve les matériaux, les textures et les animations du véhicule. Les deux bogies suivent la voiture, même lorsqu’elle partage l’un d’eux avec sa voisine. Ce fichier est adapté à une présentation de la voiture seule.

Pour extraire la première remorque de l’Atlantique depuis la racine du dépôt avec Node.js, choisir un nom de sortie libre.

```sh
node forge/prelever.mjs atlantique R01 ../atlantique-R01.glb
```

Le nom de la rame est `m`, `duplex`, `oceane`, `atlantique` ou `reseau`. Les deux motrices s’appellent `M1` et `M2`. Les remorques vont de `R01` à `R08`, `R09` pour le TGV M ou `R10` pour l’Atlantique.

### Reconstruire la rame entière

Choisir le mode `serie` et donner le nom d’un nouveau dossier. Les bogies et soufflets partagés apparaissent alors une seule fois dans la rame.

```sh
node forge/prelever.mjs m serie ../elements-m
```

Ouvrir `../elements-m/assemblage.json`. Pour chaque entrée de `elements`, charger le GLB indiqué par `fichier` et déplacer sa racine selon le vecteur `translation` en mètres. L’axe X suit la voie. Garder la même échelle sur les onze éléments. Dans un logiciel qui convertit les axes à l’import, appliquer la même conversion au vecteur de translation.

Pour animer la rame remontée, démarrer à la même image tous les clips de 12 secondes. Les motrices et les voitures sans accès extérieur restent fixes. La série reprend le niveau de détail visible depuis le quai. Les salons et les cabines à visiter sont des fichiers séparés.

## Reprendre la flotte

Les voies et les caténaires de `blender/flotte.blend` sont masquées à l’ouverture. `usdz/flotte.usdz` contient les cinq trains seuls. Pour compléter un clone, récupérer la [flotte USDZ de la version 1.6](https://github.com/Connected-Mate/tgv-3d/releases/download/v1.6/flotte.usdz).

À partir de la version 1.2, chaque rame est sur la même voie dans les deux fichiers. Le changement de verticale inverse le signe de la coordonnée latérale. En reprenant une scène USDZ plus ancienne, vérifier la position des modèles autres que le TGV M avant de réutiliser les caméras.

| Rame | Y dans flotte.blend | Z dans flotte.usdz |
| --- | ---: | ---: |
| M | +10 m | −10 m |
| Duplex | +5 m | −5 m |
| Océane | 0 m | 0 m |
| Atlantique | −5 m | +5 m |
| Réseau | −10 m | +10 m |

Pour en savoir plus, consulter [les collections Blender](COLLECTION.md) et [les modules de voie](VOIE.md).
