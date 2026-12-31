# Contribuer à TGV 3D

Les retours sur une forme, une teinte ou une disposition intérieure sont les bienvenus. Ouvrez la rame dans la [visionneuse](https://connected-mate.github.io/tgv-3d/), choisissez **Scène**, puis **Copier le lien**. Ce lien aide à retrouver exactement la zone concernée.

## Signaler un écart

Ouvrez une [issue](https://github.com/Connected-Mate/tgv-3d/issues/new) avec le numéro de rame, la voiture, le côté et le détail à corriger. Une photo datée ou un plan public permet de distinguer deux états de rénovation. Ajoutez un lien vers la source. Pour joindre une image, vérifiez que vous avez le droit de la diffuser et retirez les données personnelles.

## Proposer une modification

1. Créez une branche pour une seule modification. Pour le code, les maquettes déjà distribuées peuvent être réutilisées telles quelles.
2. Exécutez `node servir.mjs` et contrôlez l’affichage sur un écran large puis en format téléphone. Vérifiez que le lien d’une autre rame s’ouvre et que le retour arrière fonctionne.
3. Pour une modification de modèle, indiquez les unités, les points de repère, les matériaux et les formats vérifiés. Conservez les positions des portes, les origines et les noms de nœuds dont dépendent les animations.
4. Décrivez le résultat et les contrôles effectués dans la demande de fusion. Signalez les limites restantes.

Seules les contributions dont vous détenez les droits peuvent être proposées sous les [licences du projet](LICENCES.md). Pour une ressource tierce, précisez sa provenance, son auteur et sa licence.

La [feuille de route](FEUILLE-DE-ROUTE.md) présente les prochaines rames et les travaux sur les intérieurs.
