# JaziraCircuit Studio 0.6 · 50 améliorations à essayer

Ouvre [le studio](../index.html), puis le menu Atelier. Les paramètres physiques se trouvent sous « Paramètres physiques avancés ». Ces outils fonctionnent dans le navigateur avec le simulateur pédagogique. Utilise la [liste interactive](../Feuille-de-route.html#idees) pour noter tes propres essais.

## Vérifier la compatibilité

1. **Comparer deux sorties série en ignorant les horodatages de démarrage.** Atelier → Deux essais ou programmes → Série. Ignore les heures en début de ligne.
2. **Charger un VCD de référence et marquer le premier front qui diffère.** Atelier → Deux essais ou programmes → VCD. Compare les transitions des voies de 1 bit.
3. **Tester chaque alias de masse après rotation et réimport.** Tests → node tests/outils.cjs. Vérifie 588 retours de masse après rotation et réimport.
4. **Comparer la connectivité de deux diagrammes même si leurs coordonnées diffèrent.** Atelier → Deux essais ou programmes → diagrammes. Conserve les mêmes identifiants de pièces.
5. **Prévenir si deux périphériques répondent à la même adresse I²C.** Vérification du circuit. Recherche les conflits d’adresses I²C connues sur le bus.
6. **Afficher les trous occupés deux fois sur la plaque.** Vérification du circuit. Repère les connexions multiples sur un même trou.
7. **Distinguer 5 V, 3,3 V et broches non tolérantes sur le plan de câblage.** Survole une broche et vérifie le circuit. Les tolérances restent estimées par famille.
8. **Proposer les versions de bibliothèques correspondant aux exemples importés.** Échange Wokwi. Suggestions de versions pour DHT, NeoPixel, LiquidCrystal I2C et Servo selon les inclusions. Compatibilité binaire non vérifiée.
9. **Conserver les annotations de montage lors du passage en schéma.** Ajoute une annotation, puis passe en vue Schéma pour la retrouver.
10. **Produire une archive minimale qui reproduit un essai en échec.** Atelier → Archiver un échec. Exporte sources, montage et diagnostic dans un ZIP. Relis le contenu avant de le partager.

## Apprendre avec le circuit

11. **Générer des blocs visuels à partir des appels Arduino connus.** Atelier → Blocs et temps par fonction. Les appels reconnus apparaissent sous forme de blocs en lecture seule.
12. **Relier chaque bloc à sa ligne de code pendant le pas à pas.** Dans les blocs, clique sur un appel ou utilise Pas à pas pour suivre la ligne.
13. **Proposer un exercice de correspondance des huit lignes du clignotement.** Exemples Uno → Quiz. Associe les huit lignes du clignotement.
14. **Permettre au professeur de verrouiller uniquement les valeurs des résistances.** Atelier → Paramètres physiques avancés → Verrouiller les valeurs des résistances. Ce verrou local reste réversible.
15. **Préparer des variantes d’exercice avec des broches tirées au sort.** Atelier → Variante aléatoire du bouton Uno. Tire au sort les entrées et sorties de cet exemple.
16. **Simuler un dé biaisé et comparer ses fréquences à un dé uniforme.** Exemples Uno → Statistiques des dés. Modifie le biais et compare aux tirages uniformes.
17. **Afficher un histogramme qui évolue pendant les 36 tirages.** Exemples Uno → Statistiques des dés. Observe les fréquences lors des 36 tirages.
18. **Comparer la moyenne et la dispersion de deux groupes de mesures.** Exemples Uno → Statistiques des dés. Consulte la moyenne et l’écart type des deux séries.
19. **Masquer le corrigé jusqu’à une première tentative locale.** Exemples Uno → Quiz. La correction apparaît après une première tentative locale.
20. **Générer une feuille de notes anonymisée à partir des tests réussis.** Atelier → Exporter les notes anonymes des tests, ou CSV du quiz. Aucune identité requise.

## Affiner les modèles

21. **Simuler la chute de tension d’une pile sous charge.** Paramètres physiques → Résistance interne de la pile. L’estimation porte sur une alimentation commune.
22. **Ajouter l’échauffement d’une résistance selon sa puissance nominale.** Paramètres physiques → Puissance de la résistance. Consulte l’estimation de température et de surcharge.
23. **Différencier les seuils montants et descendants des entrées Schmitt.** Paramètres physiques → Seuils Schmitt. Seuil haut à 68 % et seuil bas à 32 % de la tension logique.
24. **Représenter la saturation et le courant de blocage du moteur CC.** Paramètres physiques → Charge et courant de blocage. Le moteur CC utilise un modèle de courant simplifié.
25. **Limiter la vitesse du servo selon la charge mécanique.** Paramètres physiques → Charge. La vitesse de rotation du servo varie selon cette valeur.
26. **Simuler la dérive de l’horloge DS1307 en ppm.** Paramètres physiques → Dérive DS1307. Ajuste le décalage en parties par million.
27. **Régler le temps de conversion du DS18B20 selon sa résolution.** Paramètres physiques → Résolution DS18B20. Choisis de 9 à 12 bits pour le délai de conversion.
28. **Faire varier la réponse du MQ-2 avec le préchauffage.** Paramètres physiques → Préchauffage MQ-2. Règle la durée simulée en secondes.
29. **Ajouter le bruit et la tare persistante des cellules de pesée.** Paramètres physiques → Tare et bruit. Les réglages des cellules sont enregistrés avec le projet.
30. **Calculer la luminosité cumulée et la consommation d’un ruban complet.** Paramètres physiques → Mesures. La trame RVB sert à estimer le courant, à raison de 20 mA par canal à pleine intensité.

## Aller au-delà des exemples

31. **Charger un firmware AVR compilé localement et tester son vecteur de reset.** Atelier → Exécuter un firmware AVR. Charge une image HEX pour l’Uno ou le Nano à ATmega328P. Le menu EEPROM permet aussi d’examiner un saut RJMP ou JMP. Jeu d’instructions et périphériques partiels.
32. **Émuler les interruptions sur fronts RISING et FALLING.** Code Arduino → attachInterrupt(digitalPinToInterrupt(4), tick, RISING). RISING, FALLING et CHANGE sont échantillonnés entre instructions.
33. **Détecter une routine d’interruption trop longue.** Code Arduino → Interruption. Le temps simulé signale les traitements longs incluant des délais. Aucun comptage des cycles CPU.
34. **Tester le débordement de millis sans attendre 49 jours.** Paramètres physiques → Débordement de millis. Le compteur passe par zéro après une seconde.
35. **Exécuter des tâches coopératives MicroPython avec uasyncio.** MicroPython → uasyncio. Sous-ensemble de tâches sans arguments, boucle while True, create_task et attente sleep ou sleep_ms. Aucun ordonnanceur complet.
36. **Émuler les fichiers boot.py et main.py dans leur ordre de démarrage.** MicroPython → Crée boot.py à côté de main.py. Le démarrage exécute les deux à la suite.
37. **Sauvegarder et relire une image EEPROM par projet.** Atelier → EEPROM et vecteur RESET. Lis et écris une image de 1 024 octets avec EEPROM.read, write ou update.
38. **Simuler un redémarrage par chien de garde et en afficher la cause.** Code Arduino → wdt_enable(100) fixe un délai en ms. Essaie wdt_reset et wdt_disable et consulte la série.
39. **Comparer deux programmes sur les mêmes entrées horodatées.** Atelier → Deux essais ou programmes → Programmes. Rejoue des entrées horodatées sur deux programmes Arduino simples, sur 2 s par pas de 10 ms.
40. **Mesurer le temps passé dans chaque fonction du programme.** Atelier → Blocs et temps par fonction. Le profilage cumule le temps simulé des fonctions utilisateur, essentiellement les attentes.

## Réduire les erreurs de manipulation

41. **Bloquer un coude pendant le déplacement d’une carte.** Gérer les fils → Conserver les coudes. Fige les points intermédiaires du fil pendant le rangement.
42. **Espacer automatiquement les fils parallèles d’un bus.** Atelier → Outils de précision → Espacer les faisceaux. Ajuste l’écart entre les trajets.
43. **Changer la face de la carte pour lire les marquages au verso.** Atelier → Outils de précision → Vue de dessous. Affiche le brochage en miroir pour repérer les soudures.
44. **Afficher une règle en millimètres avec un pas de 2,54 mm.** Atelier → Outils de précision → Règle. L’échelle de 2,54 mm se rapporte à la plaque, les cartes ont des échelles graphiques différentes.
45. **Aligner plusieurs LED sur une rangée de trous en une commande.** Atelier → Outils de précision → Aligner les LED. Utilise les emplacements libres de la rangée J de la plaque.
46. **Permettre le déplacement fin au clavier par pas d’un dixième de grille.** Sélectionne un composant, puis utilise Alt et une flèche pour avancer d’un dixième de grille.
47. **Offrir une loupe qui suit la pointe de la sonde.** Atelier → Outils de précision → Loupe. Déplace la souris sur la zone à examiner.
48. **Proposer une lecture audio des étiquettes et valeurs des broches.** Atelier → Outils de précision → Lecture audio. Dépend des voix disponibles dans le navigateur.
49. **Imprimer les étiquettes des câbles à coller sur un montage réel.** Atelier → Outils de précision → Étiquettes. Autorise la fenêtre d’impression pour les câbles.
50. **Afficher les commandes du simulateur sur un deuxième écran.** Atelier → Commandes sur un deuxième écran. Déplace la fenêtre de commande sur le moniteur choisi.
