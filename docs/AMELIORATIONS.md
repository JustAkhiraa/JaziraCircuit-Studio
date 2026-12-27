# JaziraCircuit Studio — améliorations et travail restant

Cette feuille de route décrit les prochaines étapes. La version 0.12 est documentée dans le [banc d’essai](https://justakhiraa.github.io/JaziraCircuit-Studio/Comparaisons.html) et le [journal des mesures](../Natif/README.md).

**Point de départ** — 104 mesures concordantes sur 106 références communes. Une différence vient de Wokwi (rappel interne derrière une résistance), l’autre d’un point d’accès sans mesure distante. Dix-huit autres profils ont été essayés comme puces personnalisées, avec des modèles de comportement limités. Aucun pourcentage global ne décrit la fidélité des processeurs, des radios ou des systèmes d’exploitation.

## P0 — Wi-Fi sans abonnement

- [~] **Rejouer le test gratuit de bout en bout.** Fait le 21 décembre 2026 en Arduino : connexion, déconnexion, reconnexion, réseau absent, mauvais canal, dans `exemples/references/wifi-ouvert`. Restent la demande HTTP distante et MicroPython. Partir d’un ESP32 sans point d’accès ajouté, utiliser le réseau ouvert `Wokwi-GUEST` sur le canal 6. Reprendre le test de connexion et déconnexion existant. Ajouter une reconnexion, une résolution DNS et une requête HTTP vers un service de test maîtrisé. Conserver les sorties série, les erreurs, le temps simulé et la version du firmware. Valider séparément Arduino et MicroPython. [Wi-Fi Wokwi](https://docs.wokwi.com/guides/esp32-wifi)
- [x] **Rendre Atelier utilisable hors ligne.** Fait : écran « Réseau Wi-Fi et services », `js/net.js`. Étendre la simulation locale du SSID, du canal et de la clé fictive avec plusieurs réseaux, signal variable, DHCP, panne DNS et perte de liaison. Vérifier refus de mauvaise clé, reconnexion après coupure et déconnexion explicite. Rejouer sans Internet.
- [ ] **Séparer les résultats.** Wokwi réserve le [point d’accès personnalisé](https://docs.wokwi.com/parts/wokwi-wifi-ap) à Hobby+ ou Pro. Garder la case Atelier distante ouverte. Comparer gratuitement le même programme à un ESP32 de référence sur un réseau de laboratoire si disponible, avec une colonne distincte pour le matériel.
- [x] **Passerelle IoT libre et facultative.** Fait le 22 décembre 2026 pour HTTP, MQTT et WebSocket : `scripts/passerelle.py`. Prévoir un service local indépendant de GitHub Pages pour HTTP, MQTT et WebSocket. Exiger un choix explicite des destinations, limiter les accès, masquer les clés et permettre de couper le réseau en un clic. Conserver une simulation déterministe sans passerelle.

## P0 — 18 profils à faire fonctionner au-delà du clignotement

Pour chaque carte, identifier la révision, le processeur, le brochage documenté et les périphériques supportés. Faire tourner un programme modifiable de la cible d’origine, sans réaffectation sur S3 ou Mega. Distinguer « GPIO simulés », « périphériques modélisés », « binaire cible exécuté » et « système démarré ». Pour une carte Linux, documenter séparément l’exécution des applications et celle du noyau. Pour les composants, comparer les signaux et les états physiques. L’hôte de commande d’un module reste une pièce du montage.

| Suivi | Profil | Premier contrôle à obtenir |
|---|---|---|
| ☑ 01 | Raspberry Pi 5 | Valider le connecteur 40 broches et le contrôleur RP1, une interruption de bouton et la lecture I²C. Fait le 22 décembre 2026 : fonctions des 28 broches, registres, interruptions, I²C, SPI, UART et PWM d’après le document officiel, `gpiozero` et `RPi.GPIO`. Reste à comparer à une vraie carte. |
| ☑ 02 | Raspberry Pi 4 B | Tester la numérotation BCM et physique, une boucle SPI et la sortie PWM. Fait le 22 décembre 2026 : les deux numérotations et la PWM, avec `RPi.GPIO`. Fait le 23 décembre : boucle SPI, en C++ et avec `spidev`, avec et sans fil (`tests/linux.cjs`). |
| ◐ 03 | Orange Pi Zero 3 | Fait le 24 décembre 2026 : fonctions de toutes les broches relues dans le pilote Linux du H616. Reste une vraie carte. Vérifier le dessin et l’orientation du connecteur 26 broches sur la révision réelle. Lire un capteur sur le bus de la carte. |
| ☑ 04 | Orange Pi 5 | Vérifier le multiplexage des broches et un échange UART bidirectionnel avec erreurs de débit. Fait le 23 décembre 2026 : fonctions des broches relues dans le pilote Linux, échange dans les deux sens à 9600 et 115200 bauds, vitesses et formats différents, fils inversés (`tests/linux.cjs`). Aucune vraie carte essayée. |
| ☑ 05 | Banana Pi M2 Berry | Tester l’adressage I²C et le retrait du capteur pendant l’exécution. Fait le 23 décembre 2026 : adresses 0x68 et 0x69, capteur débranché puis rebranché, fil de données coupé (`tests/linux.cjs`). Aucune vraie carte essayée. |
| ☑ 06 | Banana Pi M2 Zero | Valider le brochage propre à la carte, le rappel d’entrée et les interruptions sur fronts. Fait : interruptions sur les deux fronts. |
| ☑ 07 | BeagleBone Green | Distinguer P8 et P9, tester l’acquisition analogique et une sortie PWM. Fait : P8, P9, entrées analogiques et PWM. |
| ☑ 08 | BeagleBone Black | Contrôler les lignes réservées, le multiplexage et la chronologie des entrées rapides. Fait : P8, P9 et broches fixes. Fait le 23 décembre : modes 0 à 7 des broches, bus qui perdent une broche, voies et périodes PWM partagées (`tests/linux.cjs`). |
| ☑ 09 | LattePanda V1 | Séparer l’hôte et le microcontrôleur embarqué. Vérifier le dialogue série et le redémarrage indépendant. Fait : dialogue série et redémarrages séparés. |
| ☑ 10 | LattePanda 3 Delta | Vérifier le schéma de cette révision et tester l’échange de commandes entre hôte et coprocesseur. Fait : dialogue série et redémarrages séparés. |
| ◐ 11 | ESP32-S2-DevKitC-1 | Exécuter un firmware S2 compilé pour cette carte. Vérifier ADC, minuterie et console. Fait : même résultat que Wokwi avec le croquis interprété. Reste le binaire. |
| ◐ 12 | ESP32-P4 Function EV Board | Amorcer un binaire P4, tester un affichage et distinguer le coprocesseur radio du processeur principal. Fait : écran OLED identique à Wokwi, rôle du coprocesseur documenté. Reste le binaire. |
| ◐ 13 | ESP32-H21 | Confirmer les documents publics et la chaîne de compilation. Tester réveil et trames radio prises en charge. Fait : Bluetooth LE, Zigbee, Thread et veille simulés, communs aux ESP32. Reste une vraie carte. |
| ◐ 14 | ESP32-H4 | Identifier la révision disponible, démarrer son firmware et tester les événements BLE documentés. Fait : événements BLE, Zigbee et Thread simulés, communs aux ESP32. Reste le firmware. |
| ☑ 15 | Puce personnalisée | Exécuter du WASM isolé avec limites de temps et mémoire. Vérifier interruptions, temporisateurs et affichage. Fait : exécution isolée, limites, minuteries, I²C, SPI, écran et liaison série. |
| — 16 | ESP32-E22 | Mis de côté le 22 décembre 2026 : aucune fiche technique publique. À reprendre si Espressif publie le protocole hôte. |
| ☑ 17 | Moteur CC | Fait le 21 décembre : vitesse, mise en vitesse, courant de démarrage et blocage selon la charge et le PWM. Reste à comparer à un moteur réel. |
| ☑ 18 | Pilote STEP/DIR | Fait le 21 décembre : pas perdus et déplacement sous charge, rampe d’accélération. Fait le 23 décembre : impulsions STEP sous une microseconde, d’après la fiche de l’A4988. Le délai entre DIR et STEP n’est pas contrôlé. |
| ☑ 19 | Condensateur | Fait le 21 décembre : sur 1 kΩ et 100 µF, 63,2 % de la tension finale à 100 ms (écart sous 0,5 %). Fait le 23 décembre : décharge à 2 mV près, de 1 ms à 100 ms de constante de temps, et broche relâchée (`tests/electrique.cjs`). |

**Pour fermer chaque ligne**, conserver le code, le schéma, la version de référence, une mesure nominale, un défaut provoqué et un test de reprise. Rejouer après modification du programme. Noter les écarts et tolérances, puis relancer les tests de régression. Quand une cible n’est pas disponible dans Wokwi, utiliser une référence constructeur ou matérielle clairement identifiée.

## P1 — Fonctions à reprendre dans une implémentation libre

Les [offres Wokwi](https://wokwi.com/pricing) guident les usages ci-dessous. Les choix d’architecture et les objectifs de qualité sont propres à JaziraCircuit.

| Usage | Travail à faire | Critère de réussite |
|---|---|---|
| Community | Garder les simulations locales gratuites, proposer des exemples publics à dupliquer et un accès réseau facultatif. | Ouvrir un exemple sans compte et en exporter une copie complète. |
| Compilation rapide | Fait en local le 22 décembre 2026 : `scripts/compilateur.py`, avec cache par cible, versions gardées et erreurs à leur ligne. Restent l'annulation et la mesure. | Mesurer le délai à froid puis à chaud pour dix exemples. |
| Projets non répertoriés | Séparer publication, lien révocable et espace privé authentifié. | Un lien révoqué ne donne plus accès aux données hébergées. |
| Bibliothèques personnalisées | Import ZIP, choix de version, licences, dépendances transitives et diagnostic de conflit. | Reconstruire le même firmware depuis un projet exporté. |
| Carte microSD | Charger des fichiers binaires et images, suivre les écritures et exporter le contenu modifié. | Vérifier une lecture après redémarrage et un défaut de capacité. |
| Passerelle privée et points d’accès | Déployer la passerelle locale et les réseaux décrits en P0. | Faire converser un ESP32 simulé et un service local autorisé. |
| VS Code et mode hors ligne | Extension libre, tâches de compilation, points d’arrêt, variables et terminal synchronisés avec le schéma. | Après installation des outils, compiler et déboguer sans réseau. |
| Tests automatisés | CLI sans interface, scénarios horodatés, assertions série, traces VCD, rapports JUnit et intégration GitHub Actions. | Une panne introduite volontairement échoue avec la broche et l’instant exacts. |
| Équipes et usages professionnels | Rôles, revue des modifications, historique restaurable, sauvegarde et déploiement autonome. | Deux auteurs peuvent comparer et restaurer une version du schéma et du code. |
| Classes | Groupes, distribution d’exercices, indices graduels, correction automatique et export des résultats. | Un professeur distribue un montage incomplet sans exposer le corrigé. |

## P1 — Accueil et sélection multiple

### Commencer avec un projet vide

- [x] **Première visite.** Ouvrir un canevas sans carte, sans composant, sans fil et sans code de démonstration préchargé. Afficher une aide courte avec deux actions visibles, « Ajouter un composant » et « Ouvrir un exemple ».
- [x] **Remplir le projet à son rythme.** « Ajouter un composant » ouvre la bibliothèque. La pièce n’apparaît sur le canevas qu’une fois choisie et placée. L’exemple LED et bouton reste disponible dans la galerie. L’ouvrir depuis un projet en cours crée une copie séparée.
- [x] **Reprendre ou repartir de zéro.** Une visite suivante peut rouvrir le dernier projet sauvegardé. « Nouveau projet » crée un canevas vide dans un projet séparé et préserve le montage précédent.

**Exemple.** Une personne arrive sur le site, ajoute une carte Arduino depuis la bibliothèque, puis choisit une résistance et une LED. Chaque élément apparaît au fur et à mesure. Si elle veut apprendre à les relier, elle peut ouvrir le montage d’exemple à part.

**À vérifier.** Tester la première visite dans un navigateur sans projet sauvegardé, la création d’un projet vide depuis un montage existant, la reprise après rechargement et l’ouverture de l’exemple en copie.

### Sélectionner plusieurs objets à la souris

- [x] **Tracer une zone de sélection.** Avec l’outil de sélection, maintenir le bouton gauche sur une zone vide du canevas et faire glisser la souris. Afficher le rectangle pendant le geste, puis surligner les composants qu’il recouvre et les fils qu’il traverse. Maj permet d’ajouter des éléments à la sélection. Un clic sur une zone vide désélectionne tout. Le déplacement de la vue reste disponible avec l’outil Pan.
- [x] **Déplacer le groupe.** Faire glisser un élément sélectionné pour déplacer les composants du groupe en conservant leur disposition relative. Les fils entre deux composants du groupe suivent le déplacement. Un fil relié à un composant hors du groupe garde son extrémité fixe et adapte son trajet.
- [x] **Agir sur le groupe.** Proposer « Supprimer la sélection » dans la barre d’outils et via la touche Suppr lorsque le canevas a le focus. Retirer aussi les fils attachés aux composants supprimés. Permettre d’annuler ou de rétablir tout le déplacement ou toute la suppression en une seule fois.

**Exemple.** Entourer une LED et sa résistance, puis les déplacer ensemble. Le fil entre les deux les suit. Le fil vers la carte reste connecté à la même broche. Supprimer ensuite le groupe et utiliser Annuler pour retrouver les pièces et leurs branchements.

**À vérifier.** Tester la sélection dans les deux sens, à différents niveaux de zoom et après avoir déplacé la vue. Vérifier les fils entre éléments sélectionnés, les fils qui sortent de la sélection, la suppression d’un fil seul et la restauration du câblage après Annuler.

## P2 — Conception, simulation et apprentissage

Objectif inspiré de [Tinkercad Circuits](https://www.tinkercad.com/circuits) et de la [documentation Wokwi](https://docs.wokwi.com/). Mesurer les progrès avec des utilisateurs débutants et expérimentés.

- [ ] **Câblage** — Proposer un trajet orthogonal qui évite les composants, déplacer un segment, différencier le croisement et la jonction, suivre un réseau au clavier.
- [ ] **Lisibilité** — Vérifier chaque SVG face aux vues constructeur. Distinguer polarité, patte coudée, bagues et tolérance. Tester zoom, rotation et contrastes sans dépendre de la couleur.
- [ ] **Électronique** — Détecter entrée flottante, LED inversée, surintensité, incompatibilité de tension et court-circuit. Montrer le trajet du courant, la cause et une correction réversible.
- [x] **Instruments** — Déclenchement sur front, curseurs, mesures de fréquence et rapport cyclique, décodage UART, SPI et I²C, export CSV et VCD synchronisé avec le code. Fait le 21 décembre 2026 : analyseur logique, tolérance, durée des fonctions, relevé de référence, pannes en marche et rapport. Reste : les échanges faits par les bibliothèques d’écran.
- [~] **Programmation** — Fait : blocs reliés au texte, suggestions, erreurs avec leur origine, asyncio, bibliothèques réseau. Reste ESP-IDF. Ajouter des blocs accessibles reliés au code source, l’autocomplétion par carte et un diagnostic des fonctions non prises en charge. Étendre les moteurs Arduino, MicroPython et ESP-IDF.
- [ ] **Prototypage** — Ajouter micro:bit, exemples de départ, schéma électrique synchronisé, nomenclature et transfert vers un outil de conception de PCB. Évaluer une vue 3D à l’échelle réelle.
- [x] **Exercices guidés** — Fournir les variantes à câbler, à coder et corrigées pour chaque exercice, puis des pannes aléatoires reproductibles. Conserver le travail après une erreur. Fait le 22 décembre 2026 : six exercices vérifiés étape par étape, indices selon l’erreur réelle, progression gardée avec le projet, diagnostic de carte au multimètre, points de contrôle écrits à la main, bilan.
- [ ] **Dépannage** — Enregistrer les entrées, remonter avant la panne et comparer deux exécutions. Associer chaque erreur à la broche, au fil et à la ligne concernés.
- [x] **Interopérabilité** — Fait le 21 décembre 2026. Tester import et réexport de diagrammes, bibliothèques et sources avec contrôle de toutes les connexions. Prévenir avant toute perte de données.
- [ ] **Qualité** — Comparer sur les trois outils le temps jusqu’au premier montage réussi, les erreurs de branchement, le temps de reprise et la fidélité des mesures. Publier les scénarios, versions et résultats, y compris les échecs. Commencé le 22 décembre 2026 : le parcours du premier montage se mesure dans le studio (temps, erreurs, indices) et un essai automatique le refait à chaque version ([protocole](PARCOURS.md)). Reste : des séances avec de vraies personnes.

### Ordre de reprise

1. Définir les références de mesure des 18 profils.
2. Commencer par le condensateur, le moteur, le pilote STEP/DIR, l’ESP32-S2 et l’Orange Pi Zero 3. Conserver un rapport par modèle.
3. Intégrer les scénarios aux tests automatisés avant d’élargir aux autres cibles et aux services collaboratifs.

La [liste des modèles manquants et des 50 pistes existantes](https://justakhiraa.github.io/JaziraCircuit-Studio/Feuille-de-route.html) complète ce suivi.
