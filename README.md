# JaziraCircuit Studio

[Ouvrir le simulateur](https://justakhiraa.github.io/JaziraCircuit-Studio/) · [Essais et diagnostics](https://justakhiraa.github.io/JaziraCircuit-Studio/Natif.html) · [Travail restant](docs/AMELIORATIONS.md)

Dessine un circuit, programme une carte et observe les signaux dans ton navigateur. Au premier accès, le canevas est vide. Pour un premier essai, choisis Exemples puis « ESP32 · LED et bouton ». Lance la simulation, puis appuie sur le bouton du circuit.

Atelier de circuits pour navigateur. Version 0.14.1, licence MIT.
Fonctionne hors ligne en HTML, CSS et JavaScript.
Aucune installation ni compilation.

## Vérification de la version 0.9

Ouvre le [studio](index.html), les [modules et firmwares](Natif.html) ou le [comparatif des scénarios](Comparaisons.html). Les anciens identifiants de stockage du navigateur sont conservés. Si le navigateur isole les fichiers locaux par chemin, importe la sauvegarde JSON.

**Résultat du banc** · 127 essais locaux. Sur 106 références communes, 104 mesures concordent pour le critère indiqué. Deux différences sont expliquées dans la page des [écarts](Comparaisons.html#ecarts) : une résistance derrière un rappel interne, et un accès Wi-Fi personnalisé qui demande une offre payante sur Wokwi. Dix-huit autres profils ont fait l’objet d’essais fonctionnels dans Wokwi Web avec des puces personnalisées. Ces résultats ne garantissent pas l’équivalence d’un périphérique entier.

### Corrections vérifiées

- Deux matrices importées sans les attributs rows et cols restent éteintes, comme dans le test Wokwi. Sélectionne la matrice, ouvre les options et clique sur « Activer la matrice 8 × 8 ». L’export inscrit alors les deux attributs. La même trame courte allume le premier pixel sur les deux plateformes.
- Le CD74HC4067 sur Uno importée reproduit la lecture numérique de COM avec INPUT_PULLUP. Le test D4 D5 donne 01010101 avec les deux polarités de I0 et I1. La lecture analogique sur A0 conserve 0/0/1023/1023. Cette règle de compatibilité décrit les essais du simulateur et ne prédit pas le comportement du composant physique.

### Sorties vérifiées

| Essai | Observation retenue |
| --- | --- |
| RC522 | Lecture du registre de version 0x37, réponse 146 |
| microSD | Écriture de Z, relecture du code 90 |
| Nokia 5110 | Moitié inférieure noire |
| ILI9341 | Bande bleue en haut pour le réglage de couleur testé |
| E-paper 2,9″ | Moitié gauche noire après rafraîchissement |
| MAX7219 | Quatre coins rouges |
| Buzzer | Indicateur actif puis inactif, sans mesure acoustique |
| Horloge à 1 Hz | Six lectures espacées de 250 ms, résultat 001100 |
| Analyseur logique | Huit échantillons sur D0 et D1, initialisations comprises |
| Télécommande | Deux messages IR après deux appuis espacés de plus de 200 ms |
| Texte | Libellé Atelier |
| Repère | Présence du repère graphique propre à chaque application |

Le mode source interprète un sous-ensemble des commandes SPI de ces écrans et de la carte SD. La carte virtuelle est temporaire, les fichiers de test sont ASCII et la capacité par fichier est limitée à 64 Kio. Les essais ne couvrent pas les pilotes complets, le décodage du protocole IR ni les transactions RFID avec une carte réelle.

### Deux démarrages résolus et un accès conditionnel

Le S31 et le C61 utilisent leurs propres binaires RISC-V pour le diagnostic. La [procédure](Natif/README.md) utilise le chargement direct de firmware dans Wokwi. Le studio exécute la version source du même scénario. Les problèmes de compilation Arduino en ligne peuvent subsister pour d’autres programmes.

Le point d’accès Atelier conserve son SSID, son canal et sa clé de démonstration. La connexion, la déconnexion et la recherche des réseaux sont simulées localement. Les clés figurent en clair dans les fichiers. Utilise des valeurs fictives. Wokwi demande Hobby+ ou Pro pour le point d’accès personnalisé.

## Mode AVR et montages guidés

- La page [Exemples Uno](Exemples-Uno.html) propose un mode « Programme compilé (.hex) ». Les sept montages Uno ouvrent le bon circuit. Dans la copie locale préparée, clique directement sur « Démarrer HEX ». Dans une archive de sources, charge le fichier du même nom ou prépare les sept programmes comme expliqué ci-dessous. L’[essai D13 de 20 octets](index.html#avr-rouge) fonctionne aussi sans ces fichiers.
- Dans Atelier → Montages guidés, essaie les pixels en série, le MAX7219, les capteurs I²C et le point d’accès simulé. Le mode source reconnaît une partie des appels Wire, SPI et WiFi. Les registres de la DS1307 et du MPU6050 sont partiellement modélisés. Le réseau reste local et fictif.
- Les rubans et anneaux NeoPixel acceptent de 1 à 192 pixels. Relie DOUT à DIN pour chaîner les modules. Sur les matrices, le sens de parcours et la taille comptent. La jauge estime la puissance du premier pixel après deux envois. Le vert et le bleu sont approximatifs.

### Exécuter un programme AVR

Atelier, « Programme compilé et symboles ». Le fichier `.elf` donne en plus les noms : fonction en cours, ligne du croquis, variables et temps passé par fonction. Les points d’arrêt marchent aussi sur ce programme. Le compilateur peut fondre plusieurs lignes en une : une ligne sans code s’arrête à la suivante.

Sur une Uno R3 ou une Nano classique, ouvre Atelier → Exécuter un firmware AVR et choisis un fichier Intel HEX sans chargeur de démarrage, pour ATmega328P à 16 MHz. Le badge HEX permet de revenir au code source. Le pas à pas avance d’une instruction machine. Le fichier reste en mémoire pour la session. Modifier le code ou recharger la page quitte ce mode.

Le cœur AVR émule le processeur, les ports, les trois compteurs et leurs sorties PWM, les interruptions de broche, le chien de garde, la veille, la liaison série, le convertisseur analogique et l’EEPROM. Un même programme donne les mêmes valeurs une fois compilé et comme croquis (`tests/registres.cjs`). Les bus SPI et I²C de la puce sont absents : un message le dit. Les essais ne couvrent pas tous les opcodes ni toutes les bibliothèques. La vitesse dépend du navigateur.

Pour reconstruire les programmes, installe au besoin Node.js et Arduino CLI avec le cœur arduino:avr. La commande `node scripts/compiler.mjs` compile les sept dossiers de exemples/uno pour Uno et exécute leurs tests avant de remplacer js/firmwares-locaux.js. Elle cherche Arduino CLI dans l’application Arduino IDE sur Mac ou dans le PATH. La variable ARDUINO_CLI peut désigner un autre exécutable. Les modifications de l’éditeur web ne sont pas lues par cet outil.

### Compiler avec le vrai compilateur

Atelier, « Compiler sur cet ordinateur ». Il faut python3 et Arduino CLI.

1. Lance `python3 scripts/compilateur.py` dans le dossier du studio.
2. Copie le jeton affiché dans l’écran du studio.
3. Clique sur « Compiler sketch.ino ».

Le studio montre les erreurs à leur ligne, la place prise dans la carte et les versions utilisées. Les versions restent dans le projet, pour refaire la même compilation plus tard. Un programme inchangé n’est pas recompilé. Pour Uno et Nano, le résultat se lance tout de suite dans le simulateur, avec ses symboles. Le programme reste sur ton ordinateur. Rien n’est installé ni envoyé dans une carte.

### Cartes et comparaison

Ouvre [le studio](index.html), puis Composants → Cartes → ESP32. Cherche S31, P4, C5, C6, C61, S3, H21 ou H4. Les profils de cartes simulent les GPIO. Le S31 utilise le connecteur J2. Les H21 et H4 sont des adaptateurs virtuels. Le Wi-Fi, le Bluetooth LE, Zigbee et Thread sont simulés sur les puces qui ont la radio voulue. Le système d’exploitation et les firmwares de ces puces ne sont pas exécutés. L’ESP32-E22 est mis de côté : Espressif n’a pas publié sa documentation. Un ancien projet qui l’emploie s’ouvre toujours.

Consulte aussi les [50 outils et leurs limites](docs/Guide-0.6.md).

Pour refaire les contrôles avec Node.js, lance chaque fichier de tests avec Node depuis ce dossier. La commande `node tests/croise.cjs --rapport` recalcule la partie locale en utilisant les relevés fixes de Wokwi. Elle ne contacte aucun serveur. Les essais principaux et les scénarios complémentaires sont distingués.

## Commencer par les exemples Uno

Ouvre [Exemples Uno](Exemples-Uno.html). Choisis un exemple complet, un programme à écrire ou les fils à brancher. Chaque essai crée un projet indépendant. Dans l’éditeur, le bouton « Exemples » ouvre la galerie de tous les exemples.

Les montages vont du clignotement D13 au dé électronique : bouton sur D12 avec sortie D8, trois LED de D10 à D8, dé de D2 à D8. Deux variantes inversent le bouton ou changent la diagonale du 2.

Le dé affiche chaque résultat dans Série. Copie les valeurs dans la grille, ou charge le relevé de test. L’entrée analogique 1 non raccordée vaut zéro dans le modèle actuel. Le générateur pseudo-aléatoire donne donc une suite reproductible. Les durées sont simulées, avec un pas minimum de 1 ms entre deux itérations. Les fichiers Arduino sont dans exemples/uno. Le mode alternatif MicroPython du studio ne correspond pas à un firmware Uno.

Les [comparaisons](Exemples-Uno.html#comparaison) couvrent le clignotement intégré sur Tinkercad et deux montages sur Wokwi. Les dossiers exemples/comparaison/gpio et exemples/comparaison/bus contiennent le diagramme et le code des essais ESP32-S3. La [feuille de route](Feuille-de-route.html) sépare les modèles recherchés, les 50 améliorations et 57 profils à suivre.

## Essai immédiat sur le S3

Ouvre [LED-ESP32-S3.html](LED-ESP32-S3.html). L’exemple maintient le bouton pendant trois secondes au démarrage. Maintiens ensuite B ou clique sur « Tester le bouton ». Hors appui, le programme éteint la LED. Sur une LED verticale nouvellement ajoutée, le + est à droite et le − à gauche. Les anciens dessins gardent leur brochage, indiqué par les signes.

Sur un ancien montage avec une LED directement inversée entre un GPIO et GND, « Corriger et tester » échange les deux bornes et ajoute 220 Ω. Le code est conservé. Annule avec Ctrl ou Cmd + Z. La commande ± du composant inverse aussi la polarité. Sans résistance, le mode logique affiche l’état de la LED et ne fournit pas de courant calculé. Ajoute une résistance pour la mesure. Sur le canevas, les clics de moins de 100 ms sur le premier bouton sont prolongés de 350 ms pour faciliter l’essai, sauf dans l’activité anti-rebond.

## ESP32-S3 avec caméra

Le profil « ESP32-S3 WROOM · caméra » reprend une vraie carte, lue par
sa prise USB le 21 décembre 2026. Voir le
[relevé](exemples/references/carte-s3-camera/README.md).

- LED RVB de la broche 48 : `digitalWrite(LED_BUILTIN, HIGH)`,
  `rgbLedWrite()` ou Adafruit_NeoPixel. Petite LED sur la broche 2.
- Broches 35 à 37 : prises par la PSRAM. Le contrôle du câblage prévient.
- Entrée analogique réelle : Atelier, « Paramètres physiques ». La
  lecture suit alors la calibration de la vraie puce : 1 990 au lieu de
  2 048 pour 1,65 V, et un plafond à 3,12 V.
- L'image de la caméra n'est pas simulée.
- Le C++ du studio a été comparé à cette carte : mêmes textes, mêmes
  calculs, mêmes durées. La vitesse réelle des instructions n'est pas
  imitée : un tour de `loop()` dure au moins 1 ms dans le studio.

`A0`, `A1`… et `LED_BUILTIN` suivent maintenant les définitions du cœur
Arduino de chaque carte. Atelier, « Fiche de la carte » résume les
broches, ce qui est simulé et ce qui ne l'est pas.

## Choisir une carte et un langage

Ouvre [Nouveau projet](Nouveau-projet.html) ou clique sur « Nouveau projet » dans Composants. Sélectionne la famille puis le modèle. Choisis une carte seule, une LED clignotante ou l’exemple proposé. Clique sur Arduino ou MicroPython. Le projet est sauvegardé localement.

Le bouton fléché au-dessus du code passe d’un programme à l’autre. Changer de langage arrête la simulation. Les sources restent indépendantes. Les exemples ESP32 fournissent les deux programmes.

Sur l’écran principal, clique sur une famille pour **ajouter une carte au circuit actuel**. Dans ce sélecteur, l’option « Nouveau projet » ouvre aussi le choix du langage.

## Exemples ESP32

Quatre exemples, en MicroPython et en Arduino. Les deux premiers utilisent un ESP32-S3, les deux suivants un DevKitC V4 avec un capteur DHT22. Dans Atelier, « Exemples à compléter ou câbler » ouvre aussi chaque exemple avec un programme à trous ou sans les fils. Le bouton « Aide » de l’exemple affiche le programme complet. Les fichiers sont dans exemples/esp32.

La galerie « Exemples » contient aussi cinq petits projets ESP32 complets :

- **Feu piéton** : une demande au bouton, gardée jusqu’au bon moment. C++ et MicroPython.
- **Variateur de lumière** : un potentiomètre règle une LED par PWM. C++ et MicroPython.
- **Alarme de porte** : armement, délai pour désarmer, puis sirène. C++ et MicroPython.
- **Coffre à badge** : lecteur RC522, servomoteur et blocage après trois refus. C++.
- **Compteur de passages** : deux détecteurs donnent le sens, un écran OLED affiche le total. C++.

Trois exemples montrent ce qu'une carte garde en mémoire :

- **Porte-monnaie sur badge** : le crédit est écrit dans le badge. C++.
- **Site rangé dans la carte** : la page, le style et l'image sont des fichiers de la carte. C++.
- **Capteur qui dort** : une mesure toutes les 5 secondes, puis la carte dort. C++ et MicroPython.

Trois exemples emploient le Bluetooth :

- **Lampe Bluetooth** : le téléphone virtuel l'allume et l'éteint. C++ et MicroPython.
- **Deux cartes** : le bouton de l'une allume la LED de l'autre. C++.
- **Ceinture cardio** : le pouls s'affiche sur un écran OLED. C++.

Trois exemples emploient l'écran couleur : une station météo, un compteur à aiguille et un dessin au doigt. C++.

Trois exemples emploient Zigbee, et deux emploient Thread. Tous sont en C++, sur ESP32-C6 :

- **Interrupteur et lampe Zigbee** : une carte crée le réseau, l'autre le rejoint et obéit.
- **Lampe d'une maison Zigbee** : la centrale virtuelle l'allume, en passant par une prise.
- **Thermomètre Zigbee** : la centrale reçoit la température et l'humidité.
- **Bouton et lampe Thread** : le bouton trouve la lampe, puis la commande en CoAP.
- **Sonde Thread et écran** : la température d'une sonde voisine s'affiche sur un écran OLED.

Deux exemples emploient le Raspberry Pi 5 : une lampe inclinée et une aide au stationnement écrite avec `gpiozero`.

Un exemple emploie le Raspberry Pi 4 : l'essai des liaisons SPI et série, avec `spidev` et `serial`.

- [Bouton et LED](index.html#exemple-bouton)
- [Front et rebonds](index.html#exemple-rebonds)
- [DHT22 et LED](index.html#exemple-temperature)
- [Hystérésis DHT22](index.html#exemple-hysteresis)

## Lire le montage

- [Brochage des composants](Brochages.html) affiche une fiche par pièce. Dans un projet, sélectionne une pièce, puis « Options du composant » et « Voir le brochage ». Survole une borne pour retrouver son nom et les contacts reliés. La vue de référence est à 0°.
- Sur la LED verticale, l’anode A (+) est coudée et la cathode C (−) est droite. K est son ancien nom interne. Les nouveaux boutons ont deux contacts par rangée. Relie une borne 1 et une borne 2, par exemple 1.l et 2.r. Les anciens boutons conservent leurs contacts par colonne. Le survol montre les liaisons.
- Clique sur la résistance. Les pastilles expliquent les anneaux. Les valeurs à deux chiffres significatifs utilisent quatre anneaux, celles à trois chiffres en utilisent cinq. Les autres sont inscrites en chiffres. L’or indique une tolérance nominale de ±5 %. Le calcul utilise la valeur nominale tant que la variation aléatoire reste désactivée dans les réglages électriques.
- Dans [l’exemple DHT22](index.html#exemple-temperature), compare deux résistances. Sélectionne 220 Ω ou 1 kΩ, lance la simulation, choisis 30 °C et attends deux secondes. Avec ce modèle de LED rouge, le courant passe de 6,36 à 1,40 mA. Les exemples de cette version ont un emplacement distinct des anciens projets.
- Les fils suivent des angles droits, avec des coudes arrondis. Clique sur le premier bouton à côté de la grille ou choisis « Ranger les fils » dans Atelier pour recalculer tous les trajets. La commande « Redresser » traite le fil sélectionné. Les deux commandes remplacent les points de passage manuels et peuvent être annulées. Les croisements restent possibles. Deux fils qui se croisent ne sont pas reliés. Le tracé libre se règle dans Confort ou dans Modifier sur un fil.

## Premier essai

1. Ouvre index.html dans un navigateur moderne.
2. Clique sur « Tester le bouton » ou maintiens B.
3. Observe la LED et le courant. Essaie aussi « Instruments ».

Sur téléphone, utilise « Tester » en bas de l'écran.
L'exemple utilise GPIO 4 en sortie et GPIO 18 en entrée.
Le bouton relie cette entrée à la masse pendant l'appui.
Avec une chute de tension supposée de 1,9 V dans la LED,
le courant vaut (3,3 − 1,9) / 220, soit environ 6,36 mA.

## Exercices guidés

Atelier, « Exercices et pannes ». Six exercices, du premier montage au diagnostic de carte. Chacun s'ouvre dans un nouveau projet.

- **Une étape à la fois.** Le studio vérifie chaque étape sur le montage : une pièce posée, deux bornes reliées, une tension, une LED allumée, une valeur lue. L'étape suivante n'apparaît qu'après. Sur ordinateur, la consigne est au-dessus du code ; sur téléphone et tablette, sur le montage.
- **Des indices qui suivent l'erreur réelle.** Une masse oubliée, une LED à l'envers, une mauvaise broche, une résistance absente ou un bouton branché d'un seul côté donnent des indices différents. Trois niveaux : où regarder, ce qui ne va pas, quoi faire. Dès le deuxième, la pièce brille.
- **La progression reste.** Elle est enregistrée avec le projet. Ferme la page : tu reprends à la même étape. La galerie indique où tu en es.
- **Diagnostic de carte.** Une panne tirée au sort parmi six. Multimètre à deux pointes : tension simulation lancée, résistance et continuité simulation arrêtée. Compare chaque mesure au montage de référence, conclus, répare (« Refaire » un fil, « Remplacer » une pièce), puis vérifie.
- **Points de contrôle.** « Écrire des points de contrôle » vérifie ton propre montage : liaison, tension, LED, programme, message, mesure, question. « Essayer dans une copie » ou « Exporter l'exercice ».
- **Bilan.** Temps actif, vérifications ratées, indices et erreurs rencontrées par étape. Téléchargement en CSV. Aucun nom n'est enregistré, rien ne quitte l'ordinateur.

## Accessibilité et confort

- **Lecteur d'écran.** Chaque pièce et chaque borne a un nom, une fonction et un état, par exemple « D1, LED, allumée, 6,4 mA ». Touche L : liste des pièces, flèches pour passer de l'une à l'autre, Entrée pour la fiche (bornes, liaisons, tensions). Atelier, « Décrire le montage » : tout le montage en phrases.
- **Au doigt.** Glisser déplace une pièce, même en partant d'une broche. Toucher la sélectionne. Toucher encore une broche commence un fil. Si deux broches sont trop proches, une loupe les agrandit et chacune devient une cible de 44 pixels. « Relier » donne la liste des bornes, sans zoom. Un doigt sur le vide fait défiler le montage, deux doigts l'agrandissent.
- **Animations réduites.** Dans « Confort et accessibilité », ou selon le réglage de l'appareil. Aucun mouvement décoratif. Une LED qui clignote plus de trois fois par seconde garde un éclairage fixe. Le moteur affiche sa vitesse sans tourner.
- **Disposition retrouvée.** Zoom, position du montage, panneaux, onglet, fichier et ligne du code reviennent en rouvrant un projet. Sur un autre format d'écran, le montage est recentré.
- **Fluidité.** Atelier, « Fluidité du montage » : temps de dessin, de déplacement, de contrôle, vitesse réelle de la simulation et mémoire, comparés à un montage de référence de 50 LED. La vitesse s'affiche près de l'horloge ; sous 70 % pendant trois secondes, un message en donne la raison. Au-delà de 60 pièces, l'affichage passe sans ombres.

## Projets et sauvegarde

Ces fonctions sont dans la source depuis la publication 0.9.

- Un canevas vide propose « Ajouter un composant », « Carte et langage », « Exemples », « Importer un fichier » et les trois derniers projets.
- Après « Ajouter un composant », choisis une pièce, puis clique sur le canevas pour la poser.
- Exemples : 13 montages ESP32, ESP32-S3 et Arduino Uno. Filtre par niveau et langage. Chaque exemple s'ouvre dans un projet séparé.
- La barre d'état indique l'heure du dernier enregistrement. Si le navigateur refuse l'enregistrement, une alerte propose d'exporter le JSON.
- Les changements non enregistrés restent en brouillon. À la réouverture, « Voir » montre leur date et leur aperçu. La restauration crée une copie.
- Corbeille : un projet supprimé y reste 30 jours, avec son code et son câblage. La suppression définitive demande deux clics.
- Si le même projet change dans un autre onglet, cet onglet suspend ses enregistrements. Il propose de reprendre la version récente ou d'enregistrer une copie.
- Mes projets : étiquettes libres (cours, groupe) et statut. Filtres par étiquette, carte, langage et statut. Recherche par nom.
  Les projets encore vides sont cachés, pas effacés. Le bouton « Montrer les projets vides » les affiche.
- Renommer un fichier met à jour les `#include` et les `import` reconnus. Les autres mentions sont listées, avec un lien vers chaque ligne.

## Sélection de groupe

- Rectangle ou Maj + clic pour choisir plusieurs pièces et fils.
- R tourne la pièce choisie de 90°. Ctrl ou Cmd + D copie la sélection juste à côté.
- Flèches : la sélection avance d'un pas de grille. Maj : quatre pas. Alt : une unité. Le déplacement total s'affiche.
- « Aligner et répartir » : à gauche, au centre, à droite, en haut, au milieu, en bas, ou espaces égaux. Les fils restent branchés.
- « Tourner le groupe » : aperçu d'abord, puis Appliquer ou Annuler (Échap).
- Ctrl ou Cmd + Z annule l'action entière et sélectionne à nouveau le groupe.

## Lecture du circuit

- Survole un trou de la plaque : les trous reliés s'allument, rails compris.
- Grande plaque : « Rails coupés » sépare les deux moitiés des rails. « Relier » montre d'abord les quatre cavaliers, puis les pose.
- Pendant la pose d'un fil, avec un zoom éloigné, une loupe montre les bornes autour du pointeur.
- Deux fils qui se croisent ne sont pas reliés. Atelier, « Ajouter une jonction », puis touche le croisement : les deux fils forment un réseau. Sur la jonction, « Sans contact » la retire.
- Sur une pièce, « Isoler les fils de cette pièce » estompe le reste. « Circuit entier » réaffiche tout.
- Atelier, « Longueur des fils » : longueur à couper par fil et total par couleur, en millimètres.
- Atelier, « Continuité entre deux bornes » : touche deux bornes, sans lancer la simulation. Le réseau commun s'allume.
- Groupe de résistances ou de LED : « Valeur commune » applique une valeur ou une couleur à toutes. Un seul Ctrl + Z l'annule.
- Atelier, « Comparer au schéma de référence » : garde un câblage juste, puis compare. La liste donne les liaisons manquantes et en trop.
- Plusieurs fils sous le pointeur : une liste propose de choisir celui à modifier.

## Simulation électrique

Atelier, groupe « Électricité ». Hors simulation, le calcul se fait au repos : seules les alimentations fournissent une tension. Pendant la simulation, il part de l'état des sorties.

- **Point de repos** : tension de chaque point avant le programme, courant et puissance de chaque pièce. Touche un point pour le voir sur le montage.
- **Charge RC** : résistance vue par le condensateur, constante de temps, tension attendue et simulée à τ, courbe de charge.
- **Décharge et broche relâchée** : pendant la simulation, la tension du condensateur suit la vraie courbe, même quand elle change en moins d'une milliseconde. Une broche passée en entrée ne tire plus sur le montage. Avec une bobine dans le montage, le calcul garde un pas d'une milliseconde.
- **Pont diviseur avec une charge** : sortie à vide et avec la charge, résistance de sortie, courbe selon la charge. « Toucher une borne » choisit le point sur le montage.
- **Mauvais contacts** : sélectionne un fil, puis règle « Contact » en ohms. Le fil devient pointillé avec une pastille Ω. Les tensions et les courants en tiennent compte. Un bus (I²C, SPI, série) le voit comme coupé.
- **Diode et bobine** : pièces du catalogue. Diode au silicium, Schottky ou Zener (3,3 V et 5,1 V). La bobine garde son courant : sans diode de roue libre, sa coupure provoque une surtension et le studio prévient. L'étincelle est limitée à 40 V dans le calcul. Wokwi n'a pas ces deux pièces : l'export le dit.
- **Coupure d'une bobine** : tension sur le transistor sans diode (jusqu'au claquage) et avec diode de roue libre, durée de décroissance, énergie.
- **Creux au démarrage** : moteur ou condensateur sur une source résistante. Tension la plus basse, temps sous le seuil de redémarrage, conseils.
- **Effet de l'instrument** : lecture d'un multimètre, d'un oscilloscope ou d'un voltmètre à aiguille sur un point, et erreur due à sa résistance d'entrée.
- **Balayer la valeur d'un composant** : résistance, potentiomètre ou photorésistance. Courbe de la tension d'un point ou du courant d'une pièce.
- **Seuils logiques** : lecture d'une même tension par l'ESP32, l'ATmega328P, le RP2040, le 74HC et le 74HCT. Une case fait lire les entrées de la simulation avec ces seuils ; la zone indéterminée garde alors la lecture précédente.
- **Moteurs sous charge** : le moteur CC prend sa vitesse peu à peu et se bloque si la charge dépasse la commande. Le courant baisse quand il tourne. Le pas à pas perd les pas trop rapprochés ; une rampe d'accélération les évite. Le banc trace la vitesse, le courant et les pas effectués. Charge, mise en vitesse et vitesse maximale se règlent dans Atelier, Paramètres physiques.
- **Impulsions STEP** : le pilote A4988 demande au moins une microseconde à 1, puis une à 0. En C++, sur une carte rapide, un pas plus court est perdu et la pièce le dit. Ajoute `delayMicroseconds(2)`. Sur une Uno, `digitalWrite()` dure déjà assez.
- **Calcul instable** : si le calcul ne se stabilise pas, la simulation garde la dernière mesure valable, signale son heure et entoure les pièces en cause.

Correction : deux LED en série conduisent maintenant quand la tension suffit. Avant, elles restaient éteintes.

## Téléphone, tablette et écran pliable

L'écran s'adapte à la place réelle, pas au nom de l'appareil.

- Téléphone en portrait : quatre onglets en bas (Composants, Câblage, Schéma, Code). La barre d'une pièce tient sur une ligne ; ses réglages passent au-dessus. Sur un exemple, « Réglages » ouvre les curseurs de température.
- iPhone réglé sur un affichage agrandi : tout tient à partir de 320 pixels de large.
- Paysage ou fenêtre basse : les onglets passent en rail à gauche. Les outils du canevas longent les bords et le montage garde toute la hauteur.
- Tablette en portrait et écran pliable ouvert : le catalogue ou le code s'ouvre à côté du montage. Toucher à nouveau l'onglet le referme.
- Écran pliable qui annonce son pli : le montage d'un côté de la charnière, le code de l'autre. Posé sur la table, le montage passe en haut.
- Sur l'écran d'accueil : l'appli s'ouvre en plein écran, sans barre d'adresse. Un message l'explique au premier démarrage, sur téléphone et tablette. Une fois fermé, il ne revient pas. Pour le revoir : Atelier, « Mettre le studio sur l'écran d'accueil ». Sur iPhone et iPad, les projets du navigateur n'y sont pas : exporte-les avant.
- Ordinateur : le bouton « Schéma », à côté du zoom, montre le schéma. Il devient « Câblage » pour revenir. Le code reste à droite ; « Agrandir le code » lui donne tout l'écran.
- Atelier, « Écran et zones sûres » : taille de la fenêtre, zones sûres et pli, tels que le navigateur les annonce.

Limite : Safari n'annonce pas encore le pli de l'iPhone Duo. Ouvert, il reçoit l'affichage tablette.

## Créer un montage

- Le logo ouvre les projets enregistrés dans ce navigateur.
- Crée un projet vide ou ouvre un exemple dans un projet séparé.
- Choisis une famille, puis un modèle. La carte active exécute le programme de l’éditeur. Pour les autres, ouvre Atelier puis « Programmer plusieurs cartes » et renseigne les programmes C++ simplifiés.
- Cherche un composant avec /, puis flèche bas et Entrée.
- Clique sur une broche, ajoute des angles par clics, puis
  clique sur la broche d'arrivée. Échap annule le fil.
- Les touches 1 à 9 changent la couleur du fil.
- Clique sur une pièce pour la régler, la tourner ou la déplacer.
  Les flèches déplacent la sélection. Maj affine le déplacement.
- Glisse depuis le fond du canevas pour tracer un rectangle de sélection.
  Le bouton sous « Rétablir » choisit le mode. Inclusion : l'élément doit
  être entouré. Recouvrement : il suffit de le toucher.
- Maj et clic ajoute ou retire une pièce ou un fil du groupe.
- Glisse une pièce du groupe pour tout déplacer. Les fils internes suivent.
  Les fils externes restent branchés à leur borne.
- Suppr ou Retour arrière retire le groupe et ses fils. Dans l'éditeur de
  code, ces touches agissent sur le texte. Ctrl ou Cmd et Z annule.
- Dans l'éditeur de code, Tab ajoute un retrait. Pour en sortir au clavier :
  Échap puis Tab, ou Maj et Tab.
- Atelier (Cmd K ou Ctrl K) : les huit commandes les plus utiles sont en haut, les autres sont rangées en onze groupes.
  La recherche accepte « wifi » pour « Wi-Fi » et les mots dans n’importe quel ordre.
- Utilise la molette pour zoomer, le bouton central ou la main
  pour déplacer la vue. Les commandes du bas recentrent le dessin.
- Dépose une résistance, une diode ou un condensateur sur un fil : la pièce
  s'insère au milieu. Une pièce qui a un sens se place dans le sens du courant.
- Atelier, « Broches par fonction » pose une étiquette sur chaque broche :
  I²C, SPI, PWM, analogique, démarrage… Les broches se nomment aussi par
  leur position ou par leur nom dans le programme.
- « Gérer les fils » reconnaît les bus et les alimentations, puis les
  rassemble en faisceaux. Un clic sur un faisceau montre ses lignes.
- L'historique du montage est temporaire. Utilise Cmd ou Ctrl
  avec Z pour annuler et avec Maj et Z pour rétablir.

## Schéma

Le bouton « Schéma » dessine le montage avec des symboles. Le schéma et
le câblage partagent les mêmes pièces et les mêmes fils.

- Déplace ou tourne un symbole : sa place est gardée dans le projet.
- Relie deux bornes : un vrai fil apparaît aussi sur le montage.
- Retire une pièce ou une liaison : elle disparaît des deux côtés.
- Répartis les pièces sur plusieurs feuilles. Une liaison qui change de
  feuille porte une étiquette avec le nom de l'autre feuille.

## Débogueur

Clique sur un numéro de ligne pour poser un arrêt. Le programme s'arrête
juste avant cette ligne, dans tous les fichiers et sur toutes les cartes.

- Un arrêt peut attendre une condition ou un nombre de passages.
- Il peut aussi écrire un message au lieu d'arrêter.
- Une surveillance suit une variable ou un calcul. Elle peut arrêter le
  programme quand la valeur change.
- Le suivi montre les fonctions en cours et leurs variables.
- C++ et MicroPython. Les réglages restent dans le projet.

## Scénarios et tests

Atelier, « Scénarios et tests » enregistre tes gestes : appuis, réglages
des capteurs, messages série. Il les rejoue ensuite au même instant.

- Ajoute des vérifications : LED allumée, tension, message attendu…
- « Essai rapide » donne le résultat sans attendre. Chaque ligne dit
  « Réussi » ou « Raté », avec la valeur mesurée.

## Code

Le nom du fichier ouvre la liste. Le signe + crée un fichier.
Le sélecteur du bas change de langage et conserve les deux sources.
Les suggestions apparaissent pendant la frappe. Valide avec Tab.
Les projets restent dans le stockage local du navigateur.
Changer de navigateur ou déplacer le dossier peut changer l'accès
à ce stockage. Exporte régulièrement le JSON pour garder une copie.

- C++ avec un interpréteur écrit pour ce projet (`js/cpp.js`). Point
  d'entrée sketch.ino, autres .ino ajoutés à la suite. Inclure un
  fichier avec #include "capteur.h".
  - Types : entiers de 8 à 64 bits avec leurs débordements, `float`,
    `bool`, `char`, `String`, tableaux à plusieurs dimensions. `int`
    fait 16 bits sur Uno, Nano et Mega, 32 bits sur les autres cartes.
  - Écriture : `if`, `switch`, `for`, `while`, `do`, `break`,
    `continue`, fonctions, références `&`, pointeurs simples,
    `struct`, `class`, héritage, fonctions virtuelles, opérateurs,
    `template`, `enum`, `typedef`, `static`, fonctions anonymes, macros
    `#define` et `#ifdef`. Les fichiers `.cpp` et `.c` du projet comptent.
  - Textes : méthodes de `String`, `sprintf`, `Serial.printf`,
    `strcpy`, `strcmp`, `strtok`, `atoi`… Un pointeur `char*` avance,
    recule et modifie le texte d'origine.
  - Temps : `delay()` dans une fonction laisse vivre le montage.
    Une boucle qui attend sans pause avance de 10 µs par tour. Elle
    ne bloque plus la page.
  - Erreurs : signalées pendant la frappe, avec leur ligne et leur
    origine (Programme, Bibliothèque ou Carte).
- MicroPython avec PyMini, un interprète Python écrit pour ce
  projet et ses outils de cours. Point d'entrée main.py, précédé de
  boot.py s'il existe. Le langage est complet pour un exercice :
  fonctions, classes, listes, dictionnaires, f-chaînes, try et
  except, générateurs (yield, yield from, next), nombres complexes,
  input() lu dans le moniteur série.
- Modules de la carte : machine (Pin, irq, PWM, ADC, I2C.scan,
  time_pulse_us), time et utime, dht, neopixel, onewire, ds18x20,
  random, math, sys.exit, gc et micropython.const. Un autre fichier
  .py du projet s'importe avec import ou from … import.
- Le pas à pas avance d'une instruction Python et entre dans les fonctions,
  même appelées au milieu d'un calcul. Dans une compréhension ou une
  `lambda`, l'appel se fait d'un seul coup. Un tour de boucle while sans
  pause compte 1 ms, comme loop() en C++.
- Aussi : machine.Timer, WDT, UART, SPI et I2C octet par octet, asyncio
  (uasyncio), struct, binascii, framebuf et ssd1306.
- Un programme qui importe un autre module, ou qui contient encore les
  blancs `____` d'un exemple, passe par l'ancienne traduction vers le C++.
- Fonctions anonymes avec leurs captures (`[x]`, `[&x]`, `[=]`, `[this]`),
  `std::function`, `std::vector` et `std::list`, `static_cast`.
- Absents en C++ : une fonction `template` à l'intérieur d'une classe, une
  partie de la bibliothèque standard, les tâches de FreeRTOS et les
  bibliothèques Arduino que le studio ne connaît pas. Un message le dit.
- Registres des Uno, Nano, Mega, ATmega32U4 et ATtiny85 : `PORTB`, `DDRD`,
  `TCCR1A`, `OCR1A`, `PCMSK2`, `ADMUX`, `WDTCSR`… et `ISR(TIMER1_COMPA_vect)`.
  Compteurs, sorties PWM, interruptions, ADC et chien de garde suivent la
  fiche de la puce. L'ATtiny85 n'a pas ses compteurs. `UDR0`, `SPDR` et
  `TWCR` ne sont pas imités : utilise Serial, SPI et Wire.
- Bibliothèques imitées : Keypad, Bounce2, Stepper, AccelStepper, Encoder,
  Ticker, OneWire, DallasTemperature, HX711, RTClib, Adafruit_MPU6050,
  Adafruit_BMP085, IRremote (réception NEC), FastLED, LedControl,
  MD_MAX72XX, LowPower, Wire, SPI, SD, WiFi et services réseau (simulés), Servo, DHT
  (DHT11 et DHT22), LiquidCrystal, TM1637, Adafruit_NeoPixel, Adafruit_SSD1306,
  MFRC522, ArduinoJson, SoftwareSerial, LittleFS, SPIFFS, EEPROM
  (`read`, `write`, `put`, `get`) et Preferences. Preferences garde ses valeurs après un
  redémarrage : Atelier, « Mémoire du projet » les montre et les efface.
- PWM des ESP32 : `ledcAttach`, `ledcWrite`, `ledcWriteTone`,
  `ledcChangeFrequency` et `analogWriteResolution`, comme dans le cœur
  Arduino 3. `ledcSetup` et `ledcAttachPin` ont disparu de ce cœur : un
  message donne l'écriture actuelle. Le rapport cyclique est exact ; la
  courbe garde la fréquence d'affichage des paramètres physiques.
- Série. Choisis le débit du programme. Lire les commandes avec
  Serial.available(), Serial.read() ou Serial.readString().
  Comme en vrai, readString() attend une seconde sans nouveau caractère.
  L'exemple imprime un message toutes les 50 ms pendant l'appui.
- Instruments. Mesure d'une broche par rapport à la masse ou
  du courant d'une LED. Deux canaux analogiques ou logiques.
  Les valeurs sont échantillonnées par le navigateur. Les signaux
  plus rapides que l'affichage peuvent échapper au tracé.

## Blocs reliés au texte

Atelier, « Blocs reliés au texte » montre le programme C++ sous forme de
blocs : broches, temps, messages, décisions, boucles et variables.

- Change une valeur, ajoute, copie, monte, descends ou retire un bloc :
  le texte change au même endroit. Commentaires et mise en page restent.
- Une instruction que les blocs ne savent pas montrer (`switch`, tableau
  complexe…) reste en texte. Son numéro de ligne est signalé.
- Le bloc en cours s'entoure de vert pendant la simulation. Le bouton
  Annuler reprend les gestes faits dans ce panneau.
- Les blocs lisent le C++. MicroPython reste en texte.

## Bibliothèques du projet

Atelier, « Bibliothèques du projet » lit les `#include` et montre ce
qu'il faut installer pour une vraie carte : la version, qui demande
chaque bibliothèque, et ce que le studio imite déjà.

- Choisis une version : un conflit entre deux bibliothèques est signalé.
- Le studio n'installe rien. Il donne `libraries.txt` et la commande
  pour Arduino CLI.
- L'index est local et daté : 43 bibliothèques courantes. Une version
  plus récente peut exister.

## Analyseur logique

Onglet Instruments, « Analyseur logique ». Chaque changement de broche
est noté à son heure exacte, même entre deux mesures.

- **Déclenchement** : front, motif sur plusieurs voies, adresse ou octet
  I²C, octet SPI, octet ou erreur UART, message série, panne ou arrêt.
- **Avant et après** : tu choisis la durée gardée, et la part gardée avant
  le déclenchement. Une seule capture, ou jusqu'à vingt.
- **Trames** : UART (débit, parité, bit d'arrêt), I²C (adresse, sens,
  réponse) et SPI. Un mauvais débit est signalé, avec le débit probable.
- **Recherche** : front, niveau trop court ou trop long, octet, erreur,
  message ou appel de fonction.
- **Durée des fonctions** : temps de chaque fonction, et liste des appels
  qui ont retardé un signal. C++ et MicroPython.
- **Relevé de référence** : garde un essai qui marche, puis compare le
  suivant. L'heure de démarrage ne compte pas.
- **Exports** : CSV et VCD avec l'heure exacte des fronts.

« Nommer une mesure » donne un nom à une borne. Ce nom apparaît sur le
schéma, le câblage, les courbes et dans les fichiers.

« Courbe attendue et tolérance » compare une tension à une valeur fixe, à
des points, à des créneaux, à une charge de condensateur ou à un relevé.
Les zones hors de la plage sont en rouge, avec leur durée.

Limites :

- Les signaux UART, I²C et SPI sont redessinés à partir des octets
  échangés, à la vitesse réglée dans le programme.
- Les écrans OLED, LCD I²C, TM1637 et les pixels sont dessinés aussi. Les
  écrans couleur montrent le début de chaque dessin seulement (64 octets).
- Par défaut, un échange sur un bus ne fait pas attendre le programme.
  Coche « Compter la durée des bus » pour l'imiter.
- Le calcul du processeur ne prend pas de temps simulé.
- Une entrée qui dépend d'un circuit extérieur est relevée toutes les 1 à
  10 ms.

## Réseau Wi-Fi et services

Atelier, « Réseau Wi-Fi et services ». Le réseau est simulé dans la page :
aucun paquet ne sort de ton ordinateur.

**Ce que le programme peut faire**

- C++ : `WiFi`, `HTTPClient`, `WebServer`, `WiFiClient`, `WiFiServer`,
  `WiFiUDP`, `PubSubClient` (MQTT), `ESPmDNS` et ESP-NOW.
- C++ aussi : `ESPAsyncWebServer` avec `AsyncWebSocket` et
  `AsyncEventSource`, `WebSocketsClient`, `WebSocketsServer`, `ArduinoJson` 7,
  l'heure par `configTime()`, `configTzTime()` et `NTPClient`.
- MicroPython : `network`, `urequests`, `socket`, `umqtt.simple`, `json` et
  `ntptime`.
- Cartes : ESP32 et Raspberry Pi Pico W. Une carte sans Wi-Fi l'annonce.

**Ce que l'écran montre**

- **Cartes** : adresse et état de chaque carte. Tu peux couper son Wi-Fi,
  la redémarrer, lire son moniteur série et ouvrir la page qu'elle sert.
- **Conditions** : délai, pertes, adresse lente ou refusée, et un scénario
  d'actions à heures fixes. Le même tirage donne les mêmes pertes. Un
  scénario s'enregistre avec le projet et se rejoue.
- **Services** : réponses HTTP de test (`http://atelier.test/ok`), serveur
  MQTT et messages de démonstration.
- **Échanges** : chaque destination appelée, son délai, ses erreurs et
  leur cause. Export en CSV.

Sans point d'accès dans le montage, le réseau ouvert `Wokwi-GUEST` répond,
comme sur Wokwi. Les durées de connexion et les codes d'erreur suivent un
relevé de ce simulateur (`exemples/references/wifi-ouvert`).

**Plusieurs cartes.** Atelier, « Programmer plusieurs cartes » : chaque
carte a son programme, en C++ ou en MicroPython. Les exemples de réseau de
la galerie montrent une page Web instantanée, une horloge Internet et deux
cartes qui se parlent par radio ou par fil.

**Liaisons série.** Atelier, « Liaisons série » montre qui parle à qui, à
quelle vitesse, et ce qui empêche les octets de passer : TX sur TX, fil
qui ne mène nulle part, vitesses différentes. `Serial1`, `Serial2`, `SoftwareSerial`,
`machine.UART` et les puces WebAssembly passent par les vrais fils.

**Heure par Internet.** Dans « Conditions », choisis l'heure de ton
ordinateur ou une date fixe, par exemple un jour de changement d'heure.
Pour la France, écris `configTzTime("CET-1CEST,M3.5.0,M10.5.0/3", …)`.
`configTime(3600, 3600, …)` suit le calendrier américain : il change
d'heure deux ou trois semaines trop tôt au printemps et une semaine trop
tard en automne.

**Essayer un WebSocket.** Une page servie par une carte s'affiche sans ses
scripts, par sécurité. Dans « Cartes », tu envoies et tu lis les messages
à sa place.

**Partager sans les clés.** Atelier, « Partager sans les clés » remplace
les clés, les jetons et les noms de réseau par des noms entre `<<` et `>>`,
dans une copie. La personne qui ouvre la copie saisit ses valeurs. Relis la
copie avant de l'envoyer : une valeur peut porter un nom inattendu.

**Passerelle locale, facultative.** Pour joindre un vrai service HTTP, MQTT
ou WebSocket :

1. Autorise son adresse dans Atelier, « Passerelle locale ».
2. Lance la commande affichée, par exemple
   `python3 scripts/passerelle.py http://localhost:3000 mqtt://localhost:1883`.
3. Copie le jeton affiché, puis ouvre la passerelle.

Elle n'écoute que sur ton ordinateur et refuse toute autre destination. Un
témoin s'affiche dans la barre d'état quand un échange réel a lieu. Elle se
ferme quand tu recharges la page.

Limites :

- HTTPS est simulé sans chiffrement. Le studio vérifie seulement que le
  programme règle un certificat, ou appelle `setInsecure()`.
- MQTT : qualité de service 0.
- Les fichiers servis viennent de la mémoire de la carte : voir « Fichiers de la carte ».
- La passerelle garde huit liaisons ouvertes au plus.
- Le refus d'une clé est annoncé après trois secondes : cette durée est
  une estimation, elle n'a pas été mesurée.
- Le signal ne dépend pas de la distance. Il se règle sur le point d'accès.

## Bluetooth LE

Deux cartes, ou une carte et un téléphone virtuel, se trouvent, se relient et échangent des valeurs. Rien ne sort du navigateur : ton vrai Bluetooth n'est jamais employé.

- **En C++** : `BLEDevice`, `BLEServer`, `BLEClient`, `BLEScan` et leurs classes, comme dans le cœur ESP32.
- **En MicroPython** : le module `bluetooth`, sur ESP32 et Raspberry Pi Pico W. `aioble` n'est pas imité.
- **Téléphone virtuel** : Atelier, « Bluetooth et téléphone virtuel ». Il cherche les cartes, lit, écrit et s'abonne.

Limites :

- Du Bluetooth classique, seule la liaison texte `BluetoothSerial` est simulée, en C++.
- Les ESP32-S2, ESP32-P4 et Pico sans W n'ont pas cette radio. Le studio le dit.
- Les durées sont calculées. Elles n'ont pas été comparées à une vraie carte.

## Zigbee et Thread

Deux réseaux maillés pour la maison : un message passe d'appareil en appareil. Ils emploient la même radio, que possèdent les ESP32-C6, H2 et C5. Rien ne sort du navigateur.

- **Écran** : Atelier, « Zigbee et Thread ». Il montre les appareils, les réseaux et chaque échange.
- **Pièces** : salon, couloir et jardin. La radio va d'une pièce à la voisine. Pour aller plus loin, il faut un relais.
- **Centrale virtuelle** : elle accueille ta carte Zigbee, montre ses valeurs et lui envoie des ordres.
- **Objets voisins** : ampoule, prise, thermomètre, bouton, lampe, relais et sonde. Ils sont fictifs.
- **Zigbee en C++** : la bibliothèque `Zigbee.h` du cœur ESP32. Lampes, prise, interrupteurs, thermostat, capteurs courants, répéteur et passerelle.
- **Thread en C++** : `OThread.h`, `OThreadUDP.h`, `OThreadCoAP.h`, `OThreadScan.h` et les commandes courantes de `OThreadCLI.h`.

Sur une vraie carte, Zigbee demande deux réglages dans le menu Outils de l'IDE Arduino. L'écran du studio et les exemples donnent lesquels.

Limites :

- Zigbee : pas de groupes, d'effets de lumière, de mise à jour à distance, de volets, de ventilateurs ni de compteurs électriques.
- Thread : pas de routeur de bordure vers Internet, de Matter, de DTLS ni de DNS-SD. Parmi les fonctions brutes `ot…()`, seules celles du mode de liaison et de la veille sont imitées.
- Zigbee et Thread ne peuvent pas marcher ensemble sur la même carte.
- Un objet en veille répond à sa prochaine question à son relais : `keep_alive` en Zigbee (3 s au départ), `otLinkSetPollPeriod()` en Thread. Voir « Veille et consommation ».
- Aucun module MicroPython n'est imité pour ces deux réseaux.
- Les ESP32-H21, H4 et S31 les simulent aussi. Le cœur Arduino ne propose pas encore ces puces, et le studio le dit.
- Les durées viennent des normes. Elles n'ont pas été comparées à une vraie carte.

## Fichiers de la carte

Une ESP32 garde des fichiers dans sa mémoire, et une carte microSD aussi. Ils restent après un redémarrage et font partie du projet.

- **En C++** : `LittleFS`, `SPIFFS` et `SD`, avec la classe `File` : ouvrir, lire, écrire, ajouter, renommer, effacer, parcourir un dossier.
- **En MicroPython** : `open()`, `os.listdir()`, `os.remove()`, `os.stat()`…
- **Sites Web** : `serveStatic()` et `streamFile()` envoient ces fichiers, avec le serveur simple ou asynchrone.
- **Écran** : Atelier, « Fichiers de la carte ». Tu peux les lire, les modifier, en ajouter et les télécharger.

Limites :

- 400 Ko en tout par mémoire. Une vraie carte en garde souvent plus.
- Sur une vraie ESP32, les fichiers s'envoient à part du programme, avec un outil de l'IDE Arduino.
- Un lien de partage cherche aussi des clés dans ces fichiers. Relis-les quand même avant d'envoyer.

## Mémoire des badges

Un badge MIFARE Classic de 1 Ko contient 16 secteurs, protégés par deux clés. Le lecteur RC522 du studio les lit et les écrit avec la bibliothèque MFRC522 : clés, droits d'accès, blocs de valeur.

Atelier, « Mémoire du badge » montre les blocs, permet de les modifier et remet un badge à neuf. Les autres types de badges ne sont pas simulés.

## Veille et consommation

Une carte sur pile dort presque tout le temps. Le studio simule la veille des ESP32, des cartes AVR et du Pico.

Sur ESP32 :

- **Veille profonde** : la carte s'éteint, puis relance `setup()`. Seules les variables `RTC_DATA_ATTR` et `RTC_NOINIT_ATTR` restent.
- **Veille légère** : le programme reprend à la ligne suivante, avec toutes ses variables.
- **Réveils** : la minuterie, une ou plusieurs broches (`ext0`, `ext1`, `gpio`), une touche tactile et la liaison série. En veille légère, aussi un message Wi-Fi ou un échange Bluetooth, sur les puces qui le permettent.
- **Broches** : la veille profonde les relâche, sauf avec `gpio_hold_en()`. Le studio prévient quand un rappel ne tient pas pendant la veille.
- **Radios** : le Wi-Fi et le Bluetooth se coupent. Un objet Zigbee retrouve vite son réseau au réveil.
- **En MicroPython** : `machine.deepsleep()`, `machine.lightsleep()`, `machine.wake_reason()`, `esp32.wake_on_ext0()`, `esp32.wake_on_touch()`, `RTC().memory()`…

Sur Uno, Nano et Mega :

- `set_sleep_mode()`, `sleep_mode()`, `sleep_cpu()`, et la bibliothèque LowPower.
- Le chien de garde, une broche ou un changement réveillent la carte. Pendant une veille « power-down », `millis()` s'arrête.
- Le studio prévient quand la carte ne peut plus se réveiller, ou quand l'ADC reste allumé.

Sur Pico, en MicroPython : `machine.lightsleep(ms)` réveille par le temps. Sans durée, seule une broche surveillée réveille.

Atelier, « Veille et consommation » montre les réveils choisis, la mémoire gardée et les dernières veilles. « Passer au réveil » évite d'attendre.

Le même écran estime la consommation : temps passé dans chaque état, courant moyen et durée de la batterie. Les courants viennent des fiches des fabricants, pour la puce seule. Ajoute le reste de ta carte, ou le courant que tu as mesuré.

### Touche tactile

La pièce « Touche tactile » se relie par un seul fil à une broche tactile d'un ESP32, S2, S3 ou P4. `touchRead()`, `touchAttachInterrupt()` et `TouchPad` de MicroPython la lisent. Garde le doigt dessus pendant la simulation.

### Limites

- Le petit processeur ULP et les réveils par l'USB ou la voix ne sont pas imités.
- Les valeurs du tactile sont rondes, pas mesurées. Le sens de variation est celui de la puce.
- Radio allumée : le studio compte une écoute sans pause. C'est une estimation haute.
- Certains courants ne sont pas publiés, dont celui du Pico en marche. Le studio l'écrit au lieu d'inventer.
- Après une veille profonde, le studio compte 250 ms avant `setup()`. C'est une valeur ronde, pas une mesure.
- Aucune vraie carte n'a servi à comparer.

## Écrans couleur

L'écran ILI9341 se programme avec `Adafruit_ILI9341` ou `TFT_eSPI`. La dalle tactile se lit avec `Adafruit_FT6206`.

- **Écran en grand** : Atelier, « Écran en grand ». L'image s'affiche droite, on peut la toucher et l'enregistrer en PNG.
- **Broches de `TFT_eSPI`** : elles viennent d'un onglet `User_Setup.h` du projet. « Écran en grand » peut l'écrire d'après tes fils. Garde cet onglet avec ton croquis sur une vraie carte : sans lui, la bibliothèque prend d'autres broches et l'écran reste noir.
- **Rien ne s'affiche ?** Le studio compare les broches du programme aux fils et dit lequel ne va pas.

Limites :

- Les grandes polices de `TFT_eSPI` sont remplacées par celle du studio, agrandie.
- Les images JPEG, les polices personnalisées et les autres contrôleurs ne sont pas imités.

## Raspberry Pi 5 et contrôleur RP1

Sur cette carte, une puce à part, le RP1, commande les broches. Atelier, « Contrôleur RP1 » montre la fonction choisie par chaque broche, ses registres, ses interruptions et ses bus. Le studio refuse les mêmes broches que le RP1 pour l'I²C, le SPI, l'UART et la PWM.

En Python, sur les Raspberry Pi 4 et 5 :

- **`gpiozero`** : LED, LED progressive, LED RGB, feu tricolore, buzzer, bouton, servomoteur, moteur, capteur de distance et de présence.
- **`RPi.GPIO`** : entrées, sorties, interruptions et PWM, avec les deux numérotations.
- **`signal.pause()`** garde le programme en vie. Sans lui, les broches se relâchent à la fin, comme sur la vraie carte.

Linux, les fichiers du système et les périphériques USB ne sont pas simulés. Un programme sans fin reste possible, comme `while True`.

## Cartes Linux : une broche, plusieurs fonctions

Sur un Raspberry Pi 4, un Orange Pi, un Banana Pi ou une BeagleBone, chaque broche a plusieurs fonctions, mais une seule à la fois. Atelier, « Fonctions des broches » montre celle du moment, les liaisons ouvertes et les autres brochages possibles.

- **Liaison refusée** : le studio dit quelles broches conviennent.
- **Broche reprise** : si le programme change la fonction d'une broche, la liaison qui l'employait s'arrête.
- **PWM partagée** : deux broches de la même voie donnent le même signal. Sur la BeagleBone, les deux voies d'un même bloc ont la même période.

Trois modules Python passent par les fils du montage :

- **`spidev`** : échanges SPI, avec les noms `/dev/spidevX.Y` de chaque carte. Comme le vrai module, `xfer2()` remplace la liste envoyée par la réponse.
- **`smbus` et `smbus2`** : lecture et écriture I²C. Une adresse muette donne la même erreur que Linux.
- **`serial`** (pyserial) : ports série, délais, lignes, parité.

L'exemple « Raspberry Pi 4 · Essai des liaisons » relie chaque sortie à sa propre entrée. Retire un fil pour voir l'erreur.

Le studio ne demande pas d'activer une liaison dans Linux. L'écran rappelle comment le faire sur la vraie carte.

## Pannes pendant la simulation

Atelier, « Pannes pendant la simulation » débranche un fil ou une pièce
pendant que le programme tourne. Le montage enregistré ne change pas.

- Fil coupé, tiré à la masse, tiré au plus, ou faux contact.
- Tout de suite, ou à un instant prévu. Une fois, ou à répétition.
- Un tableau donne les mesures avant, pendant et après.

## Rapport de diagnostic

Atelier, « Rapport de diagnostic » prépare un fichier ZIP : une page
lisible, le projet, les programmes, les signaux et le moniteur série. Les
étapes pour refaire le problème sont proposées, et tu peux les corriger.
Rien n'est envoyé. Les clés repérées par le studio sont remplacées par
des noms entre `<<` et `>>`. Relis quand même avant de partager.

## Puces WebAssembly

Atelier, « Puces WebAssembly et leurs limites » ajoute au montage une
puce écrite pour Wokwi, avec ses fichiers `.chip.wasm` et `.chip.json`.

- Imités : contacts, surveillance des fronts, entrée et sortie
  analogiques, minuteries, I²C, SPI, liaison série (UART), réglages, écran
  et messages.
- Pas imitée : la lecture de la mémoire du processeur. Une puce qui
  l'utilise est refusée avec un message.
- Chaque puce a un budget d'instructions par milliseconde simulée et une
  mémoire plafonnée. Celle qui dépasse est arrêtée, avec son nom.
- Une puce ne voit que ses contacts. Le pas de temps est de 1 ms, plus
  une réponse immédiate quand le programme change une sortie.

## Atelier

Ouvre Atelier avec Ctrl + K ou Cmd + K. Les commandes sont recherchables. Pour régler les tailles de texte ou activer la loupe, cherche « Confort ». Les séparateurs des panneaux se déplacent à la souris. F recentre le circuit, G alterne la grille, Ctrl ou Cmd + Entrée lance ou suspend l’exécution.

- Projet conserve les versions, compare les changements et permet de dupliquer ou d’importer. Une restauration crée une nouvelle copie.
- Montage compare les profils, vérifie les fils, propose des faisceaux, regroupe les pièces et produit une nomenclature et un tableau des liaisons. En vue Schéma, l’icône de fil ouvre le câblage par liste.
- Simulation donne accès aux réglages, aux mesures, aux curseurs, aux fichiers CSV et à un export logique VCD de huit GPIO au maximum. Le décodage I²C et SPI en mode 0 lit uniquement les transitions capturées. Aucun bus physique complet n’est émulé.
- Programme permet d’importer, renommer et archiver des sources, de gérer les arrêts et de lire les variables. Clique sur un numéro de ligne pour poser un arrêt. Exporter → Sources ZIP conserve tous les fichiers.
- Apprentissage regroupe les exercices guidés, les pannes à réparer, les points de contrôle, les scénarios, les tests LED et les bilans. Les gestes enregistrés concernent les boutons et certains réglages de capteurs.

## Échanges avec Wokwi

Atelier, « Échange Wokwi · diagram.json ». Le même écran ouvre un montage Wokwi et prépare un export.

### Voir avant d'ouvrir

Choisis `diagram.json` et les autres fichiers du projet, décompressés. Le studio affiche un aperçu avant de créer quoi que ce soit.

- **Pièces reconnues, modèles partiels, pièces inconnues :** chaque pièce est classée. Pour un modèle partiel, l'aperçu dit ce qui a été comparé à Wokwi.
- **Champs gardés, sans effet ici :** les attributs que le studio ne lit pas, par exemple l'étiquette ou la luminosité d'une LED. Ils repartent tels quels à l'export.
- **Connexions :** le nombre de fils, et les liaisons laissées de côté avec leur raison.
- **Fichiers :** programme, bibliothèques, et fichiers gardés pour l'export (`wokwi.toml`, puces en C).

Une borne inconnue ne bloque plus l'import. La liaison est mise de côté et revient à l'export. Un nom de pièce avec un espace ou un accent est simplifié dans le studio, puis rendu.

### Connexions contrôlées à l'aller-retour

Le studio refait l'export en entier, le relit, puis compare les bornes, les polarités, les jonctions et les réseaux. Le résultat s'affiche sous l'aperçu et sous l'export. Les points de jonction et les rails coupés survivent au passage par Wokwi.

### Limites

- Les 23 cartes convertibles partagent un modèle GPIO. Avec plusieurs cartes, la première exécute le programme.
- Les coordonnées sont adaptées au dessin local. Une pièce importée posée sur une plaque reste câblée après déplacement.
- Une puce inconnue garde au plus 32 bornes câblées, sans simulation.
- Les bibliothèques externes et les programmes de puces importés ne sont pas exécutés. Le résultat d'un essai local n'atteste aucune équivalence matérielle.
- Une pièce dupliquée dans le studio ne reprend pas les attributs inconnus de l'original.
- Un export Wokwi contient les noms et les clés de ton projet. Pour partager, utilise « Partager sans les clés » ou la lecture seule.

### Transfert des profils locaux

Dans Atelier, choisis Échange Wokwi. Le ZIP contient le diagramme, les sources C, les descriptions JSON, les modules WebAssembly et le projet original jaziracircuit.json. Les modèles conservent leurs GPIO. Les 5 périphériques utilisent le contrôleur du montage initial. Les [instructions de lecture](Natif/README.md) décrivent les plages prises en charge.

## Modules

Le bouton des livres active les fonctions locales. Les fonctions
de lecture des capteurs prennent le premier module de chaque type.

| Module | Utilisation dans le simulateur |
| --- | --- |
| Potentiomètre | VCC et GND alimentés, lire SIG avec analogRead. Tourner à la souris en marche. |
| DHT11 ou DHT22 | Relier SDA (DATA) à un GPIO, alimenter VCC et GND. Choisir le modèle et régler les curseurs. Lire avec la bibliothèque DHT, ou temperature() et humidity(). Le DHT11 donne des nombres entiers. |
| HC-SR04 | Alimenter le module, câbler TRIG et ECHO. Lire distance() en cm ou pulseIn(echo, HIGH) après l’impulsion TRIG. ECHO sort 5 V : sur une carte en 3,3 V, passe par deux résistances (330 et 470 Ω). Le studio lit ce pont. |
| RC522 | Relier 3.3V, GND et les quatre signaux SPI à des GPIO distincts. Cliquer sur Passer un badge. Lire badge() pendant le passage, ou utiliser la bibliothèque MFRC522. Le numéro choisi donne ses octets : A001 devient 41 30 30 31. Un numéro de 4, 7 ou 10 octets s’écrit aussi en hexadécimal. Sa mémoire se lit et s’écrit : voir « Mémoire des badges ». |
| Servo | Alimenter V+ et GND. Relier PWM à un GPIO. Utiliser `Servo` ou `ESP32Servo` : `attach`, `write`, `writeMicroseconds`, `read`, `detach`. Le bras suit la durée de l’impulsion. Sur ESP32, `read()` rend parfois un degré de moins, comme la vraie bibliothèque. |
| Buzzer actif | Relier 2 (+) à une sortie et 1 (−) à la masse. tone et noTone sont disponibles. |
| LED RGB | COM au positif par défaut. Un niveau bas allume R, G ou B. Choisir Cathode pour un commun à la masse. |
| Sept segments | COM.1 et COM.2 partagent le même potentiel. Commun positif par défaut, sélection possible de la cathode commune. A à G et DP commandent les segments et le point. |
| OLED | Alimenter VCC et GND. Câbler SDA et SCL sur deux GPIO distincts. Utiliser display("Bonjour"), drawPixel(10,20,1) et clearDisplay(). |

Pour le DHT22 de l’exemple, le modèle vérifie l’alimentation et la connexion de données. Le code Arduino reconnaît un sous-ensemble de DHT.h. Les raccourcis temperature(), humidity(), distance() et badge() lisent une valeur virtuelle.

Les autres modules comprennent LCD 16 × 2, matrice LED, clavier, joystick, photorésistance, encodeur, relais et moteurs. Cherche « Exemples de code » dans Atelier pour les fonctions locales. Les portes logiques idéales sont alimentées implicitement. Relie leurs entrées à des sources numériques directes. Les bascules mémorisent le front montant. Elles utilisent R et S actifs à l’état haut.

Ces fonctions de module sont propres au simulateur.
Les lectures DHT22, distance et badge sont virtuelles.
Pour ces raccourcis, le bus n’est pas émulé bit à bit.

## Partager en lecture seule

Atelier, « Partager en lecture seule ou par un lien ». La personne ouvre le montage, le lance et regarde le programme. Pour le modifier, elle crée sa propre copie.

- **Le montage est dans le lien.** Il est écrit après le signe `#`. Le navigateur n'envoie cette partie à aucun serveur. Un lien envoyé ne peut pas être repris.
- **Tes clés sont remplacées** par des noms, comme dans « Partager sans les clés ». Relis quand même la copie avant de l'envoyer.
- **Lien trop long ?** Certaines messageries coupent au-delà de 2 000 caractères. Télécharge l'instantané : il s'ouvre par « Importer un projet JSON ».
- **Rien n'est enregistré** chez la personne qui regarde. Les capteurs et les boutons marchent. Les pièces, les fils et les programmes reviennent à leur état d'origine.

### Lien de démonstration

Le même écran règle ce que le lien montre. Ces réglages marchent aussi avec un exemple de la galerie.

| Réglage | Dans le lien | Exemple |
| --- | --- | --- |
| Exemple de la galerie | `exemple` | `exemple=s3-bouton` |
| Vue | `vue` | `montage`, `schema`, `code`, `serie`, `instruments` |
| Fichier | `fichier` | `fichier=main.py` |
| Lignes surlignées | `ligne` | `ligne=12-18` |
| Pièce mise en avant | `piece` | `piece=D` |
| Lancer tout de suite | `marche` | `marche=1` |
| Arrêt à un instant précis | `temps` | `temps=4.5` (secondes simulées) |
| Écran ouvert en plus | `outil` | `reseau`, `analyseur`, `brochage`, `blocs`, `fiche`, `verification`, `broches`, `mesures`, `rapport` |
| Consigne | `texte` | 200 caractères au plus |

Exemple : `index.html#voir&exemple=dht-hysteresis&vue=serie&temps=4.5`.

## Anciens projets et champs inconnus

Un projet enregistré porte maintenant un numéro de format (6). Un ancien fichier est mis à niveau à l'ouverture. L'import montre l'inventaire : champs déplacés, champs gardés sans être lus, valeurs corrigées. Tu peux télécharger cet inventaire.

| Format | Date | Ce qui change |
| --- | --- | --- |
| 1 | 15 décembre 2026 | Un seul programme, dans `code` |
| 2 | 15 décembre 2026 | Plusieurs fichiers |
| 3 | 17 décembre 2026 | Réglages et cartes ajoutées |
| 4 | 17 décembre 2026 | Échange Wokwi, sens des LED et des boutons |
| 5 | 20 décembre 2026 | Étiquettes et date d'enregistrement |
| 6 | 21 décembre 2026 | Numéro de format, révisions des modèles, champs gardés |

Un projet venu d'une version plus récente s'ouvre aussi. Une pièce inconnue reste visible, sans simulation. Ce que le studio ne comprend pas revient à sa place à l'export.

## Catalogue des modèles

Atelier, « Catalogue des modèles ». Chaque pièce a un numéro de révision, une licence, ses sources et un journal des changements. Un projet garde les révisions qu'il utilise. Si un modèle change entre deux ouvertures, le studio te prévient et dit pourquoi.

## Mode hors ligne

L'archive `JaziraCircuit-Studio-<version>.zip` contient tout le studio et ses exemples. Décompresse-la, puis ouvre `index.html`. `EMPREINTES.txt` donne la somme SHA-256 de chaque fichier. « Version et mode hors ligne », dans Atelier, affiche le numéro de version.

## Portée de la simulation

Le moteur relie les conducteurs et les rangées de la plaque.
Il reconnaît les conflits entre sources idéales, les entrées
avec rappel interne, la sortie numérique et une PWM échantillonnée. Le solveur nodal calcule des réseaux de résistances, des condensateurs par étapes et une chute de tension de LED selon la couleur. La limitation de courant est globale et approximative. Ce modèle ne reproduit ni tous les transitoires ni les protections matérielles. Les mesures servent à explorer un circuit virtuel.

Les cartes partagent un interpréteur de broches en mode source.
Seul le mode HEX des Uno et Nano dispose d’un cœur AVR, sans les bus SPI et I²C de la puce.
Le navigateur ne compile pas le code et n’exécute pas Linux. Le réseau est simulé, sauf par la passerelle locale si tu l’ouvres.
Les profils matériels sont schématiques. Pour Orange Pi les
numéros sont les identifiants GPIO du profil. Pour Raspberry Pi 4
et 5, ils suivent BCM. Banana Pi utilise les positions physiques.
BeagleBone expose uniquement P8. LattePanda expose une sélection
de sorties logiques. Voir les limites dans [docs/REFERENCES.md](docs/REFERENCES.md).

## Développement

Le code est réparti par rôle dans js et css. L'ordre des scripts
est défini dans index.html pour conserver l'ouverture par fichier.
Les tests du moteur sont facultatifs. Depuis le dossier du projet,
exécuter la commande suivante si Node est déjà installé.

    node tests/simulation.cjs
    node tests/accueil.cjs
    node tests/micropython.cjs
    node tests/electrique.cjs
    node tests/atelier.cjs
    node tests/echange.cjs
    node tests/formats.cjs
    node tests/lecture.cjs
    node tests/exercices.cjs
    node tests/confort.cjs
    node tests/projets.cjs
    node tests/symboles.cjs
    node tests/serie.cjs
    node tests/ecrans.cjs
    node tests/micro.cjs
    node tests/services.cjs
    node tests/liaisons.cjs
    node tests/bluetooth.cjs
    node tests/zigbee.cjs
    node tests/thread.cjs
    node tests/couleur.cjs
    node tests/rp1.cjs
    node tests/raspberry.cjs
    node tests/bibliotheques.cjs
    node tests/badges.cjs
    node tests/fichiers.cjs
    node tests/veille.cjs
    node tests/tactile.cjs
    node tests/consommation.cjs
    node tests/registres.cjs
    node tests/linux.cjs
    node tests/kit.cjs
    node tests/schema.cjs
    node tests/debogueur.cjs
    node tests/scenarios.cjs
    node tests/cablage.cjs
    node tests/brochages.cjs
    node tests/outils.cjs
    node tests/avr.cjs
    node tests/peripheriques.cjs
    node tests/references.cjs --rapport
    node tests/croise.cjs --rapport
    node tests/adaptations.cjs --rapport
    node tests/natif.cjs
    node tests/catalogue.cjs --rapport
    node tests/comparaison.cjs --rapport

Quand un modèle change, `node scripts/modeles.mjs --note "ce qui change"` ajoute une révision à son journal. `tests/formats.cjs` échoue tant que ce n'est pas fait.

Les commandes avec `--rapport` régénèrent les comparaisons, le banc et les exemples Uno après validation. Les mesures Wokwi sont des relevés fixes. Les tests ne relancent pas le site distant. Chaque essai est aussi exécuté après conversion si une référence existe. La vérification inclut un circuit S3 saisi au format externe, des fils masqués, un court-circuit, une puce inconnue et deux cartes.

## Commandes pédagogiques supplémentaires

Les fiches du banc d’essai fournissent le code et le câblage. Les exemples suivants sont propres à JaziraCircuit.

- `screenPrint("Ligne 1", "Ligne 2")` et `setPixel(0, 0, 255, 64)` utilisent les tampons locaux des afficheurs et pixels. La sortie est partagée entre les récepteurs compatibles correctement câblés. Le balayage physique complet n’est pas simulé.
- `sensorValue("ds")` renvoie une température. Les autres clés sont `imu` pour X, `baro` pour la pression en hPa, `load5` et `load50` pour les grammes, `rtc` pour les secondes simulées.
- `irRead()` lit la touche de la télécommande. `cardWrite("ESSAI", "OK")` et `cardRead("ESSAI")` utilisent une mémoire temporaire, sans système de fichiers.
- Les registres et l’analyseur sont des modèles logiques. La capture par échantillonnage peut manquer des impulsions courtes. L’A4988 illustre une séquence de phases, sans calcul du courant moteur.

## Commandes de la version 0.5

Les commandes suivantes utilisent l’identifiant du composant dans le JSON du projet. Les essais du banc nomment le composant principal `unit`.

- `screenAt("unit","A","B","C","D")` remplit un écran. `screenCell("unit",0,1,"B")` écrit à une position. Les afficheurs 20 × 4 gèrent quatre lignes. Ces commandes utilisent un mode texte réduit. Les exemples SPI du comparatif écrivent directement dans les tampons graphiques. LiquidCrystal, LiquidCrystal_I2C et TM1637Display reconnaissent un sous-ensemble des commandes d’initialisation, de position et d’affichage. Le rétroéclairage Arduino est accepté sans variation d’intensité.
- `pixelAt("unit",0,0,255,64)` cible un seul afficheur. Les appels simples Adafruit_NeoPixel et neopixel.NeoPixel enregistrent les couleurs jusqu’à show ou write. Les matrices configurables, les rubans et les anneaux acceptent une taille variable.
- `readPart("unit")` lit un capteur, une touche ou un identifiant. Un second argument donne la tare en grammes pour HX711. Sur le tactile, `readPart("unit","x")` et la variante avec y nécessitent les fils SDA et SCL en plus du bus d’affichage. Le MQ-2 utilise une courbe d’illustration en ppm, sans étalonnage.
- Les exemples MicroPython emploient I2C.scan, OneWire, DS18X20 et PWM. Les sondes DS18B20 ont un délai de 750 ms et une précision de 1/16 °C. Leurs identifiants locaux remplacent les ROM physiques. Une adresse I²C peut se régler dans les options du module.
- Les options du texte et du repère modifient leur libellé et le cadre. Le point d’accès répond à `wifiConnected("Atelier")` si le nom correspond et si la case est cochée. Pour tout le reste, voir « Réseau Wi-Fi et services ». Une puce personnalisée accepte au choix NOT, AND, OR ou XOR sur P1 et P2 vers P3. Une puce externe reste inactive par défaut. Pour une puce `.wasm`, voir « Puces WebAssembly ».
