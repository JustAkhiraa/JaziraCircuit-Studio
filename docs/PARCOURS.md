# Parcours du premier montage

Point 100 de la liste du 19 décembre. Ce document dit comment observer une
personne qui découvre le studio, et ce que l'essai automatique mesure déjà.

## Ce que le studio mesure

Atelier, « Exercices et pannes », « Premier montage ». Huit étapes :

1. poser une carte ;
2. poser une LED ;
3. poser une résistance ;
4. relier GPIO 4 à la LED, à travers la résistance ;
5. relier la LED à la masse ;
6. donner le programme ;
7. lancer la simulation : la LED s'allume ;
8. entourer la LED et la résistance, puis les déplacer ensemble.

Pour chaque étape, le bilan donne :

- le temps actif (page visible seulement) ;
- les vérifications ratées ;
- les indices demandés ;
- les erreurs rencontrées (masse oubliée, LED inversée, mauvaise broche…).

Il compte aussi les annulations et les ouvertures de l'Atelier.
Téléchargement en CSV. Aucun nom, aucune adresse, rien n'est envoyé.

## Séance avec une personne

1. Ouvrir le studio sur un projet vide. Ne rien expliquer.
2. Dire seulement : « Fais allumer une LED, puis déplace-la avec sa résistance. »
3. Ouvrir « Exercices et pannes », puis « Premier montage ».
4. Observer sans aider. Noter à la main ce que le bilan ne voit pas :
   hésitations, endroits où la personne cherche, phrases qu'elle dit.
5. À la fin, télécharger le bilan. Le ranger avec les notes, sous un numéro,
   jamais sous un nom.

Questions à poser après :

- Quelle étape a été la plus difficile ?
- Un indice a-t-il aidé ? Lequel ?
- Qu'aurais-tu voulu trouver plus vite ?

## Essai automatique

`node outils/browser.mjs apprentissage premier` refait le parcours dans Chrome,
à la souris, à 1280 × 800 : pièces posées, fils tirés broche par broche,
programme, simulation, rectangle de sélection, glissement du groupe.

Le 22 décembre 2026 : 13 gestes, environ 5 secondes en automatique, un
indice demandé exprès, aucune vérification ratée. L'essai a trouvé et fait
corriger trois gênes :

- pendant la pose d'un fil, le message d'aide cachait la barre d'exercice,
  et le montage sautait de 200 pixels à chaque fois ;
- sur ordinateur, la barre couvrait le bas du montage et cachait le
  jugement d'une mesure : elle est maintenant au-dessus du code ;
- un bouton « bloqué appuyé » le restait à l'étape suivante, sans commande
  visible pour le relâcher.

Ce que l'essai ne remplace pas : le temps d'une vraie personne, ses erreurs
et ses demandes d'aide. Aucune séance n'a encore eu lieu.
