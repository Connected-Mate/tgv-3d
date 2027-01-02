# Collection TGV sur Mac

Il faut macOS 13 ou plus récent, les outils de développement Apple et une version LTS récente de Node.js installée avec Homebrew, MacPorts ou le paquet officiel. La compilation cible le processeur du Mac utilisé et signe l’application localement.

Depuis la racine du dépôt, ces commandes créent l’application puis vérifient son fonctionnement sans ouvrir le navigateur ni le Finder.

```zsh
zsh forge/mac/build.zsh
"./Collection TGV.app/Contents/MacOS/Collection" --controle
```

Le contrôle démarre une seule instance de `servir.mjs`. Il vérifie les quatre dossiers de modèles et compare chaque réponse HTTP au fichier local attendu, y compris pour la chronologie, l’index historique et les fiches de Patrick et de l’Atlantique. Il confirme ensuite l’arrêt du serveur. Le navigateur interprète les réglages du studio et les ancres de navigation lors de l’utilisation normale.

Double-cliquez sur **Collection TGV**. Le navigateur par défaut affiche le studio INOUI. Cliquez sur le train dans la barre des menus pour changer de vue.

- **Explorer les cinq TGV INOUI** ouvre la visite des rames actuelles.
- **Historique · de Patrick au TGV M** démarre sur la rame orange 01. La frise suit sept étapes, dont l’Atlantique gris et bleu, jusqu’au TGV M.
- **Fiches de Patrick et de l’Atlantique** donne accès aux photos et aux fichiers des deux modèles d’époque, même sans affichage 3D.
- Dans le Finder, **Modèles historiques** ouvre le dossier `historique` qui regroupe les deux rames en Blender, GLB et USDZ. Les entrées **Blender**, **USDZ** et **GLB** ouvrent les dossiers de la collection INOUI.

La visite en 3D, les albums et les deux formats de la boucle de 15 secondes restent disponibles hors ligne. Les téléchargements depuis GitHub nécessitent une connexion. Choisissez **Arrêter le serveur et quitter** pour libérer le port local.

Le serveur écoute uniquement sur `127.0.0.1`, sur un port attribué par macOS. L’application recherche la collection à côté d’elle, dans le dossier voisin `tgv-3d` ou `Collection 3D`, puis jusqu’à deux niveaux au-dessus.

Le script de construction accepte un dossier de destination en argument et ne remplace jamais une application existante. Si `servir.mjs` change, vérifiez le nouveau script et reconstruisez l’application. Le lanceur compare ce fichier à la copie incluse lors de la signature.
