# Licences et crédits

**Alexandre Cormeraie · TGV 3D**

Projet et dépôt indépendants, sans affiliation avec le groupe SNCF. Les licences du projet couvrent uniquement les contributions originales d’Alexandre Cormeraie.

## Code et documentation technique

Le code original de la vitrine, les scripts de fabrication, les tests et leur documentation sont sous [licence MIT](LICENSE). Conservez la mention de copyright et le texte de la licence dans les copies ou les extraits substantiels du logiciel.

## Maquettes et rendus

Les maquettes originales au format Blender, GLB ou USDZ, leurs animations, les textures créées pour le projet et les rendus de synthèse sont sous [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/deed.fr) ([texte intégral](https://creativecommons.org/licenses/by/4.0/legalcode.fr)). Vous pouvez les partager et les adapter, y compris à des fins commerciales. Lors de la diffusion, créditez l’auteur, conservez les liens vers la source et la licence et indiquez les modifications éventuelles.

Pour une adaptation de la voie, vous pouvez par exemple reprendre ce crédit en précisant vos propres modifications.

> [Alexandre Cormeraie · TGV 3D](https://github.com/Connected-Mate/tgv-3d), © 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modification du ballast et de la longueur de voie.

Les sept aperçus du studio dans `vitrine/studio/modeles/` reprennent les deux motrices et toutes les remorques des maquettes originales sous CC BY 4.0. Le script de fabrication fusionne et simplifie les maillages et remplace le grain de peinture par sa couleur moyenne.

### Du studio aux Alpes

Les deux versions du film de 15 secondes, [paysage](https://github.com/Connected-Mate/tgv-3d/releases/download/v1.6/TGV-3D-paysage.mp4) et [verticale](https://github.com/Connected-Mate/tgv-3d/releases/download/v1.6/TGV-3D-vertical.mp4), sont des rendus de synthèse de la collection, diffusés séparément du ZIP. Les copies de lecture dans `vitrine/studio/boucles/` sont sous la même licence. Pour les partager sans modification, vous pouvez reprendre ce crédit.

> Du studio aux Alpes · [Alexandre Cormeraie · TGV 3D](https://github.com/Connected-Mate/tgv-3d), © 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Décors et crédits](https://github.com/Connected-Mate/tgv-3d/blob/v1.6/LICENCES.md#ressources-tierces).

En cas de recadrage ou de remontage, indiquez vos modifications. Les conditions relatives aux marques restent applicables.

## Ressources tierces

Les livrées historiques s’appuient sur trois tracés de Wikimedia Commons. Les fichiers sources sont signalés sous [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Leurs contours ont été adaptés à la géométrie des flancs et du cache d’attelage. Les droits de marque sont réservés.

- [Sigle TGV de 1980](https://commons.wikimedia.org/wiki/File:Logo_du_TGV_en_1980.svg) et [sigle TGV de 1990](https://commons.wikimedia.org/wiki/File:Logo_du_TGV_en_1990.svg), SNCF, tracés vectoriels par Oscar Barral.
- [Lettres SNCF du sigle de 1967](https://commons.wikimedia.org/wiki/File:Logo_SNCF_(1967).svg), tracé vectoriel par Davidbt2000. Seules les lettres ont été adaptées. Le sigle de l’Atlantique des années 1990 est une restitution dessinée pour la maquette.

Les archives photographiques citées dans le [dossier historique](forge/HISTOIRE.md) ont servi de références. Les images des deux albums historiques et les vues des [voitures-bars](forge/BARS-HISTORIQUES.md) sont des rendus de synthèse du projet. Les photos de Michel Henri utilisées pour étudier les aménagements restent chez leurs éditeurs. Les éléments imprimés des maquettes sont des interprétations, y compris les prix, les titres de presse et les marques fictives des boissons et des biscuits.

- Le paysage [Steinbach Field](https://polyhaven.com/a/steinbach_field) d’Adrian Kubasa, publié par [Poly Haven sous CC0](https://polyhaven.com/license), éclaire les deux bars historiques. Les fichiers Blender contiennent le panorama HDR. L’application Web utilise une version WebP et deux panoramas de réflexion calculés dans les scènes.
- Les **37 photographies de comparaison** de Wikimedia Commons et leurs miniatures conservent leurs conditions respectives. Le [tableau des crédits](forge/PHOTOGRAPHIES.md) indique pour chaque cliché son auteur, l’original, la licence et les transformations effectuées. Dans `vitrine/etudes/`, les fichiers dont le nom contient `-etude-` sont les rendus 3D.
- Les panoramas et textures de [Poly Haven](https://polyhaven.com/license) sont sous [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Les ciels utilisent [Kloppenheim 03](https://polyhaven.com/a/kloppenheim_03) de Greg Zaal, [Sunset in the Chalk Quarry](https://polyhaven.com/a/sunset_in_the_chalk_quarry) de Sergej Majboroda et un extrait de [Farm Field](https://polyhaven.com/a/farm_field) de Dimitrios Savva et Jarod Guest. Les matériaux intérieurs comprennent [Ash Veneer](https://polyhaven.com/a/ash_veneer) de Jenelle van Heerden et [Poly Wool Herringbone](https://polyhaven.com/a/poly_wool_herringbone) de colormass et Rico Cilliers.
- Les décors **Forêt** et **Alpes** utilisent deux panoramas de Poly Haven sous CC0 1.0, [Lush Dirt Path](https://polyhaven.com/a/lush_dirt_path) d’Alexander Scholten et [Alps Field](https://polyhaven.com/a/alps_field) d’Andreas Mischok. Les images WebP servent de fonds et les versions HDR fournissent les reflets.
- Le feuillu du studio est une adaptation allégée de [Tree Small 02](https://polyhaven.com/a/tree_small_02) de Rico Cilliers. Les quatre silhouettes des arbres visibles depuis les salles proviennent du même modèle. [Le script de rendu](forge/futaie.py) permet de refaire la planche `vitrine/dehors/futaie.webp`. Les couleurs et les reliefs du chemin et du pré proviennent de [Grass Path 2](https://polyhaven.com/a/grass_path_2) et [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock) de Rob Tuytel. Poly Haven diffuse ces trois ressources sous CC0 1.0. La planche d’herbes `herbier.webp` est une création originale du projet sous CC BY 4.0.
- [Three.js](https://github.com/mrdoob/three.js/tree/r180) et ses modules conservent leur [licence MIT](vitrine/three/LICENSE), © 2010–2025 Three.js Authors.
- [meshoptimizer 0.23.0](https://github.com/zeux/meshoptimizer/tree/v0.23) d’Arseny Kapoulkine, sous [licence MIT](#licence-de-meshoptimizer), sert à fabriquer les sept aperçus avec `forge/apercus.mjs`. Le studio utilise son décodeur local pour les maillages compressés sans perte.
- [DM Sans](vitrine/dm-OFL.txt), © 2014 The DM Sans Project Authors, et [Manrope](vitrine/manrope-OFL.txt), © 2019 The Manrope Project Authors, sont distribuées sous SIL Open Font License 1.1.

## Marques et dessins industriels

Les licences du projet n’accordent aucun droit sur les marques, logos, livrées, dessins et modèles industriels des tiers, y compris lorsqu’ils apparaissent dans les maquettes ou les rendus. Les marquages s’appuient notamment sur le [logotype SNCF](https://www.sncf-voyageurs.com/medias-publics/2023-07/logo-sncv.svg) et sur une adaptation monochrome du [logotype TGV INOUI de la SNCF, mis en ligne sur Wikimedia Commons par Jackdude101](https://commons.wikimedia.org/wiki/File:TGV_inOui_logo_RDT.svg). Vérifiez les autorisations nécessaires à votre usage auprès des titulaires concernés.

## Licence de meshoptimizer

MIT License

Copyright (c) 2016-2025 Arseny Kapoulkine

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
