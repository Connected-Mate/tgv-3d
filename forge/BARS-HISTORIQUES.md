# Les voitures-bars de 1981 et de 1989

Projet et dépôt indépendants, sans affiliation avec le groupe SNCF.

Dans le studio, choisissez **Historique**, sélectionnez **1981** ou **1989**, puis cliquez sur **Voiture-bar**. Chaque visite ouvre une scène de détail de la quatrième voiture (R4), indépendante de la rame complète. Les [bars des cinq rames INOUI](BARS-ET-CABINES.md) restent dans la collection actuelle.

| Visite | Repères sur les photographies de Michel Henri | Fichiers dans [historique/](../historique/) |
| --- | --- | --- |
| [Patrick, Sud-Est orange](https://connected-mate.github.io/tgv-3d/histoire/patrick/bar/) | [Août 1981, Archives SNCF](https://www.archives.sncf.com/interieur-de-la-voiture-bar-du-tgv-sud-est/) · Le comptoir arrondi fait face aux tablettes sous les cinq petites fenêtres. Le bar partage la voiture avec une salle de seconde classe. | `patrick-bar` |
| [Atlantique gris et bleu](https://connected-mate.github.io/tgv-3d/histoire/atlantique/bar/) | [1989, photo publiée par Time Out](https://www.timeout.fr/paris/actualites/une-geniale-expo-photo-sur-la-food-ferroviaire-est-a-decouvrir-en-ce-moment-a-ground-control-080425) · Sous le plafond jaune, les deux rangées de baies éclairent les îlots en mosaïque. La visite évoque le lancement de la série. La [rame 361](HISTOIRE.md) date de 1990. | `argent-bar` |

Dans **Visite 3D**, faites glisser la vue pour regarder autour de vous. Utilisez **Avancer dans l’allée** pour changer de place ou **Photos 4K** pour examiner les tirages Cycles.

Les cotes, les teintes et les parties hors champ restent estimées. La presse, les emballages, les plats et les tarifs en francs sont des évocations. L’enseigne de l’Atlantique reprend le [tracé vectoriel du sigle TGV de 1990](https://commons.wikimedia.org/wiki/File:Logo_du_TGV_en_1990.svg) réalisé par Oscar Barral. Les images d’archives restent chez leurs éditeurs. Voir les [licences et crédits](../LICENCES.md).

## Quel fichier ouvrir ?

- **Blender** (`.blend`) conserve le mobilier, les accessoires, les lumières et les images incorporées. Dans **Prises de vue**, sélectionnez une caméra, puis appuyez sur **Ctrl + 0 du pavé numérique** et sur **F12**. L’axe X va vers la voiture 5 et Z pointe vers le haut. L’unité est le mètre.
- **GLB** regroupe les pièces par collection et conserve les textures. Vous pouvez l’éclairer dans votre scène. La visite web lui ajoute la carte de lumière diffuse, le panorama des reflets et le paysage visible depuis les fenêtres.
- **USDZ** intègre l’éclairage d’ambiance dans les matières. Le métal et le verre restent sensibles à l’environnement du lecteur. Dans les fichiers GLB et USDZ, l’axe Y est vertical.

Les scripts [sud_est.py](bar/sud_est.py) et [atlantique.py](bar/atlantique.py) construisent les intérieurs. Pour modifier les cinq cadrages ou le trajet dans l’allée, éditez [prises.py](bar/prises.py). Le générateur repart des scripts à chaque exécution. Conservez vos retouches manuelles dans une copie du fichier Blender.

## Refaire les deux intérieurs

Prévoyez Blender 5.2 avec Cycles et son exporteur glTF, Python 3.11 ou ultérieur avec NumPy, Pillow et OpenCV, ainsi que `curl`, `cwebp` et `zstd`. Le script cherche le Python de Blender avec OpenUSD et OpenImageIO, puis la bibliothèque dynamique Open Image Denoise 2. Pour une installation différente, indiquez les exécutables dans `BLENDER` et `PY_USD` et le fichier de la bibliothèque dans `OIDN`.

Exécutez ce bloc depuis la racine du dépôt. Il crée un dossier neuf à côté du dépôt et traite les deux bars successivement sur le processeur. Il télécharge uniquement [Steinbach Field](https://polyhaven.com/a/steinbach_field), le panorama HDR d’Adrian Kubasa diffusé par Poly Haven sous [CC0](https://polyhaven.com/license). Ce paysage sert à l’éclairage et au décor.

```sh
(
  set -eu
  umask 077
  r4_blender() {
    "${BLENDER:-blender}" -b --factory-startup --disable-autoexec --offline-mode \
      -t 2 --python-exit-code 1 "$@"
  }
  r4_studio() {
    r4_blender -P forge/bar/studio.py -- "$@" --hdr "$hdr"
  }

  base=$(r4_blender --python-expr 'import bpy; print("R4=" + bpy.utils.resource_path("LOCAL"))' |
    sed -n 's/^R4=//p')
  py=${PY_USD:-"$base/python/bin/python3.13"}
  lib="$base/../lib/libOpenImageDenoise"
  ext=so
  if [ -f "$lib.dylib" ]
  then
    ext=dylib
  fi
  oidn=${OIDN:-"$lib.$ext"}
  if [ ! -r "$oidn" ]
  then
    printf 'Définissez OIDN avec le chemin de la bibliothèque Open Image Denoise 2.\n' >&2
    exit 1
  fi
  "$py" -B -c 'import numpy, OpenImageIO, pxr'
  python3 -B -c 'import cv2, numpy, PIL'
  command -v curl
  command -v cwebp
  command -v zstd

  lot=$(mktemp -d ../tgv-r4.XXXXXXXX)
  printf 'Dossier de sortie %s\n' "$lot"
  h="$lot/historique"
  mkdir -p "$h/lumiere" "$h/photos" "$lot/vitrine/memoire"
  hdr="$lot/steinbach_field_4k.hdr"
  curl -fsSL https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/steinbach_field_4k.hdr -o "$hdr"
  python3 -B - "$hdr" <<'PY'
import hashlib, sys
with open(sys.argv[1], 'rb') as f:
    somme = hashlib.file_digest(f, 'sha256').hexdigest()
if somme != '2b5e8f98826490d8df42a33fdc629dacf2acf7669ccbae47971d7da4524d2a93':
    raise SystemExit('Panorama différent de la référence')
PY
  python3 -B forge/bar/finition.py prairie "$hdr" "$h/lumiere/prairie.webp"

  for rame in patrick argent
  do
    d="$lot/$rame"
    mkdir "$d"
    r4_studio "$rame" "$d/scene" --sauver --sans-rendu --largeur 3840 --samples 384
    mv "$d/scene/$rame-bar.blend" "$h/"
    r4_studio "$rame" "$d/glb" --version lecture --glb --atlas 4096 --sans-rendu
    mv "$d/glb/$rame-bar.glb" "$h/"

    r4_studio "$rame" "$d/diffus" --empreinte "$d/glb/empreinte.npz" --sans-rendu --samples 1280
    carte="$h/lumiere/$rame-carte.webp"
    python3 -B forge/bar/finition.py carte "$d/diffus/eclairement.npy" "$carte" --oidn "$oidn"
    r4_studio "$rame" "$d/reflet" --reflet --sans-rendu --largeur 2048 --samples 192
    mv "$d/reflet/reflet.hdr" "$h/lumiere/$rame-reflet.hdr"

    "$py" -B forge/bar/pomme.py "$h/$rame-bar.glb" --carte "$carte" --out "$h/$rame-bar.usdz"
    if command -v usdcat >/dev/null && command -v usdchecker >/dev/null
    then
      "$py" -B forge/controle_usdz.py "$h/$rame-bar.usdz"
    fi

    r4_studio "$rame" "$d/prises" --prise toutes --largeur 3840 --samples 384
    python3 -B forge/bar/finition.py tirages "$rame" "$d/prises" "$d/web"
    mv "$d/web/photos" "$h/photos/$rame"
    mv "$d/web/miniatures" "$lot/vitrine/memoire/$rame"
  done

  r4_blender -P forge/bar/controle.py -- "$h/patrick-bar.blend" "$h/argent-bar.blend" \
    --apercus "$lot/controle"
)
```

Pour un essai rapide, remplacez la boucle par `r4_studio patrick "$lot/essai" --prise ensemble --largeur 960 --samples 12` et omettez la relecture finale. Sur un Mac compatible Metal, l’option `--gpu` accélère les calculs de lumière, de reflets et de tirages.

## Vérifier et intégrer

Ouvrez les aperçus de `controle/`, produits après relecture des deux scènes sans exécuter leurs scripts. Si les outils Apple `usdcat` et `usdchecker` sont disponibles, le script vérifie aussi la géométrie des USDZ, la présence de leurs textures et leur conformité au profil ARKit. Pour chaque prise, la finition compare le WebP au PNG ou à sa réduction. Les tirages font 3 840 pixels de large et les miniatures 1 024. La hauteur dépend du format de chaque prise.

**Gardez ensemble le GLB et sa carte.** Chaque export crée une empreinte UV propre à la géométrie. Le lissage traite les grandes faces en lumière linéaire et préserve les échantillons des petits reliefs. Une ancienne carte peut placer les ombres sur les mauvaises surfaces.

Seuls `historique/` et `vitrine/memoire/` du nouveau dossier suivent l’arborescence à publier. Après intégration des fichiers retenus, régénérez l’inventaire et les fiches avec `python3 -B forge/inventaire.py --historique` puis `python3 -B forge/fiches.py`. Les contrôles suivants lisent la collection du dépôt.

```sh
python3 -B forge/inventaire.py --historique --verifier
python3 -B forge/fiches.py --verifier
python3 -B tests/test_bars_anciens.py
python3 -B tests/test_pomme_bar.py
node --test tests/parcours-bar.test.mjs
```

Sur macOS avec Swift, `python3 -B tests/apple/interieurs.py --historique --toutes-les-vues ../apercus-bars` produit les dix vues SceneKit dans un dossier qui doit être neuf.

Pour tester la navigation avec Playwright et Chrome sous WebGL 2, lancez `node servir.mjs`, puis `node tests/visite-bar.mjs http://127.0.0.1:8000/` dans un autre terminal. Le scénario vérifie aussi le retour aux photos lorsque la 3D est indisponible.
