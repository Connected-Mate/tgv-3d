# Contrôle visuel des USDZ sur Mac

Il faut les outils de développement Apple avec Swift et une session qui donne accès à Metal. Les lots `salon`, `comparaison` et `tout` demandent aussi `usdrecord` avec Storm.

Depuis la racine du dépôt, lancer le contrôle complet ou seulement celui des portes.

```zsh
zsh -f tests/apple/controle.zsh usdz "${TMPDIR:-/tmp}/tgv-apple-$$" tout
zsh -f tests/apple/controle.zsh usdz "${TMPDIR:-/tmp}/tgv-portes-$$" portes
```

Les arguments indiquent le répertoire des modèles, le dossier de sortie à créer et le lot. Pour relancer dans le même terminal, choisir un autre nom de sortie. Le script affiche le chemin des images et supprime ses fichiers de travail à la sortie. Un échec peut laisser des planches partielles.

| Lot | Images à examiner |
| --- | --- |
| `nez` | `nez.png` présente les faces avant de l’Atlantique 361 et du M 1005. Vérifier les contours et les marquages. |
| `salon` | `salon.png` montre la première classe Atlantique. Comparer les motifs et le relief du fauteuil dans `assise.png`. |
| `portes` | `portes.png` montre la première plateforme de l’Atlantique et du M, à gauche (+Z) puis à droite (−Z) pour chaque rame. Lire de haut en bas et contrôler le dégagement de la baie et la sortie du marchepied. |
| `comparaison` | `comparaison.png` présente la porte fermée de l’Atlantique avec Storm et SceneKit. Comparer le vitrage et les joints. |
| `tout` | Les quatre lots. |

À 25 images par seconde, les cinq lignes correspondent aux images 0, 75, 150, 225 et 300 du fichier. Les deux côtés doivent être fermés à 0, 6 et 12 s. À 3 s, seule la gauche doit être ouverte. À 9 s, seule la droite doit être ouverte.

Pour chaque caméra, le test compare la vue de 800 × 608 pixels à celle de 0 s. Un écart strictement supérieur à 8 niveaux sur au moins un canal RVB compte comme une modification. Quand les deux côtés sont fermés, moins de 0,1 % des pixels de la vue doivent changer. Lors d’une ouverture, le test examine aussi le bas du vantail, sous les vitres, pour éviter de détecter le mouvement derrière la vitre opposée. Dans ce rectangle de 400 × 70 pixels situé à 200 pixels du bord gauche et 380 du haut, moins de 0,1 % des pixels doivent changer du côté fermé. Du côté ouvert, plus de 2 % des pixels doivent changer dans le rectangle et sur la vue entière. Tout échec est signalé par rame, côté et instant. Ce contrôle par sondage ne valide pas chaque ouvrant ni les instants intermédiaires.

SceneKit lit les modèles en mètres, axe Y vertical, avec un éclairage fixe. Storm utilise une caméra USDA superposée sans modifier le modèle. L’éclairage des deux moteurs diffère. L’appréciation des matériaux reste visuelle et ces essais ne couvrent ni Coup d’œil ni RealityKit.
