# Rames animées pour Blender 5.2

**flotte.blend** s’ouvre seul. Il contient les cinq rames animées, la voie et la caténaire. Les icônes de lien dans l’arborescence signalent des collections instanciées depuis les bibliothèques incorporées. Les sept fichiers individuels restent disponibles pour modifier une rame ou un module séparément. Ces modifications ne se répercutent pas sur la flotte autonome.

L’aperçu matériaux s’ouvre près des motrices. Dans chaque rame, le pavé numérique **0** cadre la porte de la première voiture. Pour changer de vue, choisir une caméra dans **Points de vue** puis utiliser **Ctrl + 0 du pavé numérique**. Dans la flotte, la caméra initiale cadre les cinq motrices et la caméra de porte vise la rame Réseau.

L’animation dure douze secondes à 25 images par seconde. Les objets des deux côtés se trouvent dans **Accès voyageurs**, par plateforme. Les repères de la chronologie indiquent le déploiement, l’ouverture, l’accueil, la fermeture et le retrait des marchepieds.

| Côté du quai | Séquence | Portes complètement ouvertes |
| --- | --- | --- |
| Gauche · G | Images 0 à 150 | 60 à 90 |
| Droite · D | Images 150 à 300 | 210 à 240 |

L’autre côté reste fermé. Pour isoler un seul mouvement, limiter la plage de lecture à la séquence correspondante.

| Rame | Axe Y dans la flotte | Longueur nominale |
|---|---:|---:|
| M 1005 | +10 m | 201,896 m |
| Duplex 215 | +5 m | 200,19 m |
| Océane 857 | 0 m | 200,19 m |
| Atlantique 361 | −5 m | 237,59 m |
| Réseau 543 | −10 m | 200,19 m |

Les modules LGV sont masqués au départ. Pour les voir, afficher les colonnes **écran** et **appareil photo** dans les filtres de l’arborescence. Activer **Voies** ou **Caténaires** avec l’écran pour la vue 3D et l’appareil photo pour le rendu. Chaque ligne reçoit cinq coupons de 48 m, à partir de X = −1,20 m. Ces deux collections sont indépendantes des rames et peuvent être supprimées de la scène.

## Les deux rames historiques

Les instructions ci-dessous concernent les rames entières. Pour retrouver les scènes de la voiture 4, leurs éclairages et leurs cinq caméras, suivez le [guide des bars historiques](BARS-HISTORIQUES.md).

Les fichiers [patrick.blend](../historique/patrick.blend) et [argent.blend](../historique/argent.blend) sont autonomes. Ils gardent les mêmes unités, repères et séquences que les rames INOUI. Chacun s’ouvre seul avec l’axe de la rame à Y = 0. La voie n’est pas incluse. Le Sud-Est a 16 accès et l’Atlantique en a 20.

Pour reconstruire uniquement les deux rames, se placer à la racine du dépôt. Les dossiers de sortie doivent être libres.

```sh
blender -b --factory-startup --disable-autoexec --offline-mode -t 2 \
  --python-exit-code 1 -P forge/exporter_collection.py -- \
  --historique --glb historique --sortie ../rames-historiques
blender -b --factory-startup --disable-autoexec --offline-mode -t 2 \
  --python-exit-code 1 -P forge/exporter_collection.py -- \
  --historique --glb historique --sortie ../rames-historiques --verifier
```

Le second passage rouvre les scènes et contrôle la position des battants et des marches sur les 301 images de l’animation.

## Reconstruction

Depuis le dossier `forge`, avec Blender et `zstd` dans le PATH, choisir une destination libre. La commande suivante crée les cinq rames à partir des GLB, copie les deux modules LGV et construit une flotte autonome. Omettre `--voie ../blender` pour une flotte sans modules.

```sh
blender -b --factory-startup --disable-autoexec --offline-mode -t 2 --python-exit-code 1 \
  -P exporter_collection.py -- --glb ../glb --sortie ../reconstruction --voie ../blender
```

Pour ne réimporter que les rames modifiées, ajouter `--reutiliser ..` en conservant l’inventaire `vitrine/fichiers.json` de la version de départ. Le script compare le SHA-256 de chaque GLB avec celui de l’inventaire. Si le GLB est inchangé, il vérifie aussi le fichier Blender correspondant, le copie dans le nouveau dossier et contrôle ses animations. La flotte est toujours réassemblée. Pour appliquer une modification de l’importeur à toutes les rames, omettre cette option.

Pour travailler avec des bibliothèques externes, ajouter `--liee` à la commande. Dans ce cas, déplacer le dossier complet. La flotte liée reprend les modifications des fichiers individuels à la prochaine ouverture.

## Contrôle

La reconstruction vérifie les déplacements des portes et des marches à chaque image dans les rames, les textures et leur alpha, les longueurs et les chemins dans les données décompressées. Elle rouvre la flotte autonome dans un dossier vide, compare les bibliothèques intégrées aux fichiers individuels et teste les 164 mouvements aux images 0, 75, 150, 225 et 300. Aucun rendu n’est lancé.

Pour réduire la taille des bibliothèques, la forge recompresse les trames Zstandard. Elle conserve les blocs déjà plus petits et compare chaque octet après décompression avant d’intégrer les cinq rames au fichier commun.

Pour contrôler uniquement une flotte autonome, placer `flotte.blend` dans un dossier et indiquer son emplacement avec `--sortie`.

```sh
blender -b --factory-startup --disable-autoexec --offline-mode -t 2 --python-exit-code 1 \
  -P exporter_collection.py -- --verifier --sortie ../blender
```

Pour vérifier aussi les fichiers individuels, ajouter `--glb ../glb`. Pour exiger la présence des deux modules, ajouter `--voie ../blender`. Pour contrôler une flotte liée, ajouter `--liee`.
