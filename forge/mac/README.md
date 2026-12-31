# Collection TGV sur Mac

Il faut macOS 13 ou plus récent, les outils de développement Apple et une version LTS récente de Node.js installée avec Homebrew, MacPorts ou le paquet officiel. La compilation cible le processeur du Mac utilisé et signe l’application localement.

Depuis la racine du dépôt, ces commandes créent l’application puis vérifient son fonctionnement sans ouvrir le navigateur ni le Finder.

```zsh
zsh forge/mac/build.zsh
"./Collection TGV.app/Contents/MacOS/Collection" --controle
```

Le contrôle démarre une seule instance de `servir.mjs`, compare la réponse HTTP à la page d’accueil, vérifie les trois dossiers de maquettes et confirme l’arrêt du serveur. Les ancres de navigation sont interprétées par le navigateur lors de l’utilisation normale.

Double-cliquez sur **Collection TGV**. Le navigateur par défaut affiche la collection. Le train dans la barre des menus donne accès aux photos, aux fichiers et au film, ainsi qu’aux dossiers Blender, USDZ et GLB dans le Finder. Choisissez **Arrêter le serveur et quitter** pour libérer le port local.

Le serveur écoute uniquement sur `127.0.0.1`, sur un port attribué par macOS. L’application recherche la collection à côté d’elle, dans le dossier voisin `tgv-3d` ou `Collection 3D`, puis jusqu’à deux niveaux au-dessus.

Le script de construction accepte un dossier de destination en argument et ne remplace jamais une application existante. Si `servir.mjs` change, vérifiez le nouveau script et reconstruisez l’application. Le lanceur compare ce fichier à la copie incluse lors de la signature.
