# Voie LGV modulaire

Dans Blender, poser l’origine de la rame et celle de la voie au même endroit. La voie court de X = 0 à X = 48 m, avec l’axe à Y = 0 et les sommets des rails à Z = 0. Dupliquer les deux racines avec un décalage de 48 m en X pour prolonger la ligne. Les deux collections peuvent aussi être utilisées séparément.

| Repère | Modèle de la flotte | Module réutilisable |
|---|---|---|
| Rails | Profil visuel 60E1, écartement de 1 435 mm | Même profil, largeur du champignon de 72 mm, patin de 150 mm, hauteur de 172 mm |
| Traverses | Pas de 600 mm, détail variable selon la caméra | 80 monoblocs par coupon, première à 300 mm, dernière à 47,70 m |
| Fixations | Ressorts détaillés sur la face exposée | 160 paires de ressorts, avec semelles, guides et tirefonds |
| Ballast | Habillage local, matériaux procéduraux de la scène | Cailloux en volume et textures périodiques sur toute la voie |
| Caténaire | Portées de 61 m dans la scène de gare | Deux portées de 24 m pour répéter le désaxement de ±180 mm sur 48 m |
| Contact | Archet levé mesuré sur chaque rame | Dessous du fil à 5,56 m, modifiable |

Le coupon est une maquette visuelle. Les portées courtes permettent de répéter la caténaire avec le même module. Le rail est continu. L’option `--eclisses` ajoute des ferrures de joint illustratives à mi-longueur, sans interrompre le roulement. Les supports se trouvent à Y = −3,10 m. Le ballast atteint Y = ±2,23 m et descend jusqu’à Z = −0,72 m, au même niveau que la base des supports.

## Génération avec Blender 5

Depuis le dossier des scripts, choisir un nom de sortie libre. Un seul coupon suffit pour les détails. Cinq coupons couvrent les cinq longueurs de rame.

```sh
blender -b --factory-startup --disable-autoexec -t 2 --python-exit-code 1 \
  -P voie_lgv.py -- --lot ensemble --modules 5 --blend ligne_240m.blend
```

Utiliser `--lot voie` ou `--lot catenaire` pour séparer les éléments. Les options `--x0 -12` et `--hauteur 5.56` règlent le départ et le dessous du fil en mètres. Pour garder une marge aux deux extrémités de la rame Atlantique, prévoir six modules.

Dans une scène existante, ajouter le dossier des scripts à `sys.path`, puis appeler la fonction ci-dessous. Elle conserve les objets de la scène et renvoie les collections créées. Une unité Blender correspond à un mètre.

```python
import voie_lgv
lots = voie_lgv.construire(modules=5, x0=0., voie=True, catenaire=True,
                          hauteur=5.56, eclisses=False)
print(lots["voie"].name, lots["catenaire"].name)
```

Les maillages répétés sont liés. Les matériaux emploient le BSDF Principled, des UV et des PNG intégrés de couleur et de normales tangentes. Le script calcule ces cartes localement avec NumPy fourni par Blender. Chaque collection a sa propre racine de déplacement et chaque coupon son parent. Les noms `N` et `P` désignent le signe de Y.

## Vérification

```sh
blender -b --factory-startup --disable-autoexec -t 2 --python-exit-code 1 \
  -P controle_voie_lgv.py -- --flotte /chemin/assemblages --apercu detail.png
```

Les deux arguments sont facultatifs. Sans eux, le test vérifie la continuité sur 96 m, la topologie, les UV, les textures, le pas des traverses et les deux lots indépendants. L’aperçu utilise Cycles sur CPU. Le dossier de flotte contient les cinq sous-dossiers `m`, `duplex`, `oceane`, `reseau` et `atlantique`, chacun avec son fichier `exterieur.glb`. Le test mesure le jeu vertical à chaque roue et le contact avec l’archet levé de chaque rame sur 240 m.

### Mesures obtenues avec Blender 5.2.3 LTS

Sur deux coupons avec éclisses, 586 objets de géométrie se partagent 28 maillages. Le test vérifie les raccords de rail, de ballast et des quatre câbles à 0,005 mm près. Sur les GLB de référence, le jeu vertical maximal entre le rail et les 272 roues est inférieur à 0,001 mm. Chaque archet levé touche le fil à moins de 0,001 mm. La garde minimale des autres pièces au-dessus du plan du rail est de 62,88 mm.

| Série | Essieux vérifiés | Roues vérifiées |
|---|---:|---:|
| M | 28 | 56 |
| Duplex | 26 | 52 |
| Océane | 26 | 52 |
| Réseau | 26 | 52 |
| Atlantique | 30 | 60 |

## Régénérer les quatre fichiers de 48 m

Placer `exporter_voie_lgv.py` et `voie_lgv.py` dans le même dossier. Lancer la commande depuis ce dossier. Le script crée le répertoire de sortie au besoin et préserve tout fichier homonyme.

```sh
blender -b --factory-startup --disable-autoexec -t 2 --python-exit-code 1 \
  -P exporter_voie_lgv.py -- --sortie ligne_48m
```

Le script rouvre chaque fichier Blender, exporte le GLB puis le réimporte pour comparer les dimensions des objets, la topologie triangulée et les maillages partagés. Il vérifie également les PNG embarqués. Les fichiers `voie.blend` et `catenaire.blend` utilisent Z vers le haut. Les fichiers `voie.glb` et `catenaire.glb` utilisent Y vers le haut. Dans les deux formats, assembler les modules en les décalant uniquement de 48 m sur X. Les GLB ne contiennent ni caméra, ni lumière, ni animation.
