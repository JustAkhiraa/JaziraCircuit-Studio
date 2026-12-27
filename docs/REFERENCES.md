# Choix de conception et références

## Ergonomie

- Un essai en un clic donne une réponse visible et chiffrée.
  L'aide au raccordement apparaît au départ du fil.
  [Wire Your Way, CHI 2026](https://hcirxiv.org/2026.chi.1084/)
  a étudié le guidage contextualisé sur une plaque instrumentée.
- Le diagnostic relie une erreur à une ligne ou à un fil.
  Le retrait proposé reste réversible.
  [Kurniawan et al., 2025](https://doi.org/10.1145/3769994.3769997)
  ont étudié la localisation des erreurs chez les débutants.
- La commande Déplacer permet deux clics sans glisser.
  Le résultat de la LED est aussi donné en texte.
  Voir les [critères du W3C](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/).

Ces études orientent le prototype. Il reste à l'essayer avec des
utilisateurs. Aucune certification d'accessibilité n'est revendiquée.

## Brochages consultés

Les profils sont conçus pour les exercices du simulateur.
Les numéros et les dessins ne constituent pas un plan de câblage
pour une carte physique. Les variantes commerciales peuvent différer.

- [ESP32 DevKitC V4](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html).
- [Uno R3](https://docs.arduino.cc/hardware/uno-rev3/).
- [Pico](https://www.raspberrypi.com/documentation/microcontrollers/pico-series.html)
  et [GPIO Raspberry Pi](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html).
- [Orange Pi Zero 3](https://uelectronics.com/wp-content/uploads/2026/01/OrangePi_Zero3_H618_user-manual_v1.3.pdf#page=134)
  et [Orange Pi 5](https://deepbluembedded.com/orange-pi-5-pinout-datasheet-schematic/).
- [Banana Pi M2 Berry](https://docs.banana-pi.org/en/BPI-M2_Berry/BananaPi_BPI-M2_Berry).
- [BeagleBone Black](https://docs.beagleboard.org/boards/beaglebone/black/ch07.html).
- [LattePanda 3 Delta](https://docs.lattepanda.com/content/IO_Playability/Blink/).

Les cartes d'une même famille peuvent partager un profil logique.
Le dessin de la carte, le connecteur P8 et les sorties virtuelles
illustrent ce qui est disponible dans cette version.

## Profils ajoutés en décembre

- Guides Espressif pour les connecteurs [S3](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html), [S2 C](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s2/esp32-s2-devkitc-1/user_guide.html), [S2 M](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s2/esp32-s2-devkitm-1/user_guide.html), [C3](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c3/esp32-c3-devkitm-1/user_guide.html), [C5](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c5/esp32-c5-devkitc-1/user_guide.html), [C6](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c6/esp32-c6-devkitc-1/user_guide.html), [C61](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c61/esp32-c61-devkitc-1/user_guide.html), [H2](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32h2/esp32-h2-devkitm-1/user_guide.html) et [P4 J1](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32p4/esp32-p4-function-ev-board/user_guide.html).
- Guides Seeed pour XIAO [S3](https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/), [C3](https://wiki.seeedstudio.com/XIAO_ESP32C3_Getting_Started/) et [C6](https://wiki.seeedstudio.com/xiao_esp32c6_getting_started/).
- Connecteurs Arduino des [Nucleo-64](https://www.st.com/resource/en/user_manual/dm00834035-.pdf) et [Nucleo-32](https://www.st.com/resource/en/user_manual/dm00231744.pdf). [Mega 2560](https://docs.arduino.cc/hardware/mega-2560/), [ATtiny85](https://docs.wokwi.com/parts/wokwi-attiny85) et [Pico](https://www.raspberrypi.com/documentation/microcontrollers/pico-series.html).
- [Relevé de Wokwi](../Comparatif-Wokwi.html). Pour les échanges, voir les broches [DHT22](https://docs.wokwi.com/parts/wokwi-dht22), [bouton](https://docs.wokwi.com/parts/wokwi-pushbutton), [LED A et C](https://docs.wokwi.com/parts/wokwi-led) et [le sens de la LED par défaut](https://github.com/wokwi/wokwi-elements/blob/main/src/led-element.ts#L22-L28). Les références sont informatives. L’application fonctionne sans les charger.


## Brochages et anneaux

- La [table des couleurs](https://www.tomshardware.com/how-to/resistor-color-codes) et le [calculateur Vishay](https://www.vishay.com/en/resistors/color-code-calculator/) servent à distinguer chiffres, multiplicateur et tolérance.
- Les positions, noms et groupes ont été comparés aux [connecteurs publics Wokwi Elements](https://github.com/wokwi/wokwi-elements/tree/main/src), en particulier [bouton](https://github.com/wokwi/wokwi-elements/blob/main/src/pushbutton-element.ts), [Nano](https://github.com/wokwi/wokwi-elements/blob/main/src/arduino-nano-element.ts), [Mega](https://github.com/wokwi/wokwi-elements/blob/main/src/arduino-mega-element.ts) et [DevKit v1](https://github.com/wokwi/wokwi-elements/blob/main/src/esp32-devkit-v1-element.ts).
- Les fiches [RGB](https://docs.wokwi.com/parts/wokwi-rgb-led), [7 segments](https://docs.wokwi.com/parts/wokwi-7segment), [buzzer](https://docs.wokwi.com/parts/wokwi-buzzer) et [servo](https://docs.wokwi.com/parts/wokwi-servo) précisent les polarités et le rôle des fils.
- Pour les capteurs, consulter [joystick](https://docs.wokwi.com/parts/wokwi-analog-joystick), [LDR](https://docs.wokwi.com/parts/wokwi-photoresistor-sensor), [KY-040](https://docs.wokwi.com/parts/wokwi-ky-040), [MFRC522](https://docs.wokwi.com/parts/board-mfrc522), [HC-SR04](https://docs.wokwi.com/parts/wokwi-hc-sr04) et [clavier](https://docs.wokwi.com/parts/wokwi-membrane-keypad).
- Autres références pour les noms des broches et des variantes [OLED I²C](https://docs.wokwi.com/parts/board-ssd1306), [LCD I²C](https://docs.wokwi.com/parts/wokwi-lcd1602), [Pico](https://docs.wokwi.com/parts/wokwi-pi-pico) et [relais](https://docs.wokwi.com/parts/wokwi-relay-module). Le texte du relais et sa table d’attributs divergent sur le niveau actif. JaziraCircuit propose HIGH et LOW et retient HIGH pour NPN.
- Les exemples publics [plaque](https://wokwi.com/projects/441233076423844865) et [portes](https://wokwi.com/projects/344328880453059156) illustrent les noms de connexion. Les schémas graphiques et la simulation d’JaziraCircuit restent des implémentations locales indépendantes.

## Échanges et banc d’essai de la version 0.4

Sources consultées pour les identifiants, les variantes et les fonctions des broches.

- [Format diagram.json](https://docs.wokwi.com/diagram-format) et [catalogue public du matériel](https://docs.wokwi.com/getting-started/supported-hardware).
- [Interrupteur](https://docs.wokwi.com/parts/wokwi-slide-switch), [DIP 8](https://docs.wokwi.com/parts/wokwi-dip-switch-8), [relais à deux pôles](https://docs.wokwi.com/parts/wokwi-ks2e-m-dc5), [thermistance NTC](https://docs.wokwi.com/parts/wokwi-ntc-temperature-sensor) et [HX711](https://docs.wokwi.com/parts/wokwi-hx711).
- [74HC595](https://docs.wokwi.com/parts/wokwi-74hc595), [74HC165](https://docs.wokwi.com/parts/wokwi-74hc165), [NLSF595](https://docs.wokwi.com/parts/wokwi-nlsf595), [A4988](https://docs.wokwi.com/parts/wokwi-a4988) et [analyseur](https://docs.wokwi.com/parts/wokwi-logic-analyzer).
- [LCD](https://docs.wokwi.com/parts/wokwi-lcd1602), [TFT](https://docs.wokwi.com/parts/wokwi-ili9341), [matrice](https://docs.wokwi.com/parts/wokwi-led-matrix), [anneau](https://docs.wokwi.com/parts/wokwi-led-ring) et [ruban](https://docs.wokwi.com/parts/wokwi-led-strip).

Les essais de placement dans l’éditeur Wokwi, les vérifications de brochage et les tests électriques locaux ont des portées différentes. Le [rapport par profil](../Banc-essai.html) indique le contrôle effectué.

## Essais de la version 0.5

- La [liste officielle du matériel Wokwi](https://docs.wokwi.com/getting-started/supported-hardware) sert à délimiter le rapprochement. Les variantes physiques et les ordinateurs monocartes ne se déduisent pas du seul nom d’un processeur.
- Les attributs du [MQ-2](https://docs.wokwi.com/parts/wokwi-gas-sensor) décrivent la concentration initiale et le seuil numérique. La réponse analogique locale est approximative.
- La [fiche Raspberry Pi 5](https://www.raspberrypi.com/products/raspberry-pi-5/) a servi pour les repères visuels. Les SVG sont dessinés localement. Les dimensions ne sont pas des empreintes de fabrication.
- L’éditeur [Tinkercad Circuits](https://www.tinkercad.com/circuits) a été exploré dans le projet fourni. Le lien du compte, les identifiants et les instructions de connexion sont exclus des fichiers.
- Les mesures et exemples sont réunis dans [Exemples Uno](../Exemples-Uno.html#comparaison).

- Le [cœur AVR Arduino](https://raw.githubusercontent.com/arduino/ArduinoCore-avr/master/cores/arduino/wiring_analog.c) accepte un numéro de canal ou son alias analogique. Le test Uno vérifie analogRead(1) et analogRead(A1) sur la même entrée alimentée.

## Version 0.6 · dessins et essais du 18 décembre

- [Manuel Orange Pi Zero 3, vue et connectique](https://uelectronics.com/wp-content/uploads/2026/01/OrangePi_Zero3_H618_user-manual_v1.3.pdf#page=10). Les 26 positions GPIO sont accessibles. Les prises réseau et USB ainsi que les deux connecteurs auxiliaires sont dessinés pour le repérage.
- [ESP32-S31 Function CoreBoard-1, J2](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s31/esp32-s31-function-coreboard-1/user_guide.html). Les [GPIO H21](https://docs.espressif.com/projects/esp-idf/en/stable/esp32h21/api-reference/peripherals/gpio.html) et [GPIO H4](https://docs.espressif.com/projects/esp-idf/en/stable/esp32h4/api-reference/peripherals/gpio.html) sont regroupés sur deux adaptateurs virtuels. [Espressif E22](https://www.espressif.com/en/products/socs/esp32-e22) et [catalogue des modules](https://www.espressif.com/en/products/modules/esp32/datasheet). L’E22 est mis de côté depuis la version 0.11, faute de fiche technique publique.
- [ST Nucleo-64 MB1717](https://www.st.com/resource/en/user_manual/um2953-stm32-nucleo64-board-mb1717-stmicroelectronics.pdf) et [Nucleo-32](https://www.st.com/resource/en/user_manual/dm00231744.pdf). Seuls les connecteurs Arduino de ces illustrations sont câblables. [Raspberry Pi Pico](https://datasheets.raspberrypi.com/pico/pico-datasheet.pdf) et [Arduino Mega](https://docs.arduino.cc/resources/pinouts/A000067-full-pinout.pdf). Les dessins sont des repères graphiques originaux à des échelles différentes.
- [XIAO C6](https://wiki.seeedstudio.com/xiao_esp32c6_getting_started/) pour D4 / GPIO22. [Format Wokwi](https://docs.wokwi.com/diagram-format) et [montage avec COM](https://wokwi.com/projects/400067427865566209) pour le multiplexeur. [74HC165](https://docs.wokwi.com/parts/wokwi-74hc165), [anneau](https://docs.wokwi.com/parts/wokwi-led-ring) et [matrice](https://docs.wokwi.com/parts/wokwi-led-matrix).
- [Relevés du comparatif](../Comparaisons.html). Les observations distantes sont inscrites dans js/cross.js. Les mesures locales sont produites par tests/croise.cjs. Une commande seule ne valide pas la réponse du périphérique. Les deux matrices, la jauge et le test numérique complémentaire de COM restent à examiner.


## Version 0.7 · exécution AVR et périphériques

- [Carte Uno R3](https://docs.arduino.cc/hardware/uno-rev3/), [registres ATmega328P](https://ww1.microchip.com/downloads/aemDocuments/documents/MCU08/ProductDocuments/DataSheets/ATmega48A-PA-88A-PA-168A-PA-328-P-DS-DS40002061B.pdf) et [compilation Arduino CLI](https://docs.arduino.cc/arduino-cli/commands-reference/arduino-cli_compile). Les sept croquis ont été compilés localement pour arduino:avr:uno et testés dans le cœur AVR du studio.
- [Matrice LED](https://docs.wokwi.com/parts/wokwi-led-matrix) et [anneau NeoPixel](https://docs.wokwi.com/parts/wokwi-led-ring). Les mesures de la jauge et les comparaisons des matrices proviennent des essais interactifs, disponibles dans [Comparaisons](../Comparaisons.html).
- [MAX7219](https://www.analog.com/media/en/technical-documentation/data-sheets/MAX7219-MAX7221.pdf), [DS1307](https://www.analog.com/media/en/technical-documentation/data-sheets/DS1307.pdf) et [MPU6050](https://docs.wokwi.com/parts/wokwi-mpu6050). Seules les commandes couvertes par le modèle local sont interprétées.


## Version 0.8 · essais croisés du 18 décembre 2026

Les résultats affichés dans [Comparaisons](../Comparaisons.html) ont été observés dans des projets temporaires sur [Wokwi](https://wokwi.com/projects/new/arduino-uno). Les essais directs sont définis dans js/cross.js et recalculés localement par tests/croise.cjs. Les substitutions et solutions de secours sont rejouées par tests/adaptations.cjs. Les essais de substitution emploient des sorties communes sur 3, 4 et 47. Seule la sortie du montage concerné est ramenée sur 5.

- Dans les essais de matrice, l’ajout de rows et cols a été vérifié en conservant la trame d’un pixel. Voir la [fiche de la matrice LED](https://docs.wokwi.com/parts/wokwi-led-matrix).
- [Analyseur logique](https://docs.wokwi.com/parts/wokwi-logic-analyzer), [lecteur RFID](https://docs.wokwi.com/parts/board-mfrc522) et [générateur d’horloge](https://docs.wokwi.com/parts/wokwi-clock-generator). Les valeurs viennent du moniteur série ou de l’affichage du composant pendant l’essai. Les comptes d’échantillons du test logique et les couleurs ne garantissent pas la précision temporelle ou colorimétrique de tous les programmes.
- Les limites du S31 et du C61 décrivent la compilation et le démarrage observés pendant ces essais. Le point d’accès personnalisé a fait apparaître une proposition de changement d’offre. Le résultat du réseau invité est conservé séparément.


## Analyseur logique · 21 décembre 2026

- Broches de `Serial` et réglages `SERIAL_8N1` à `SERIAL_8O2` : fichiers `pins_arduino.h` et `HardwareSerial.h` du cœur Arduino pour ESP32 3.3.12, et `HardwareSerial.h` du cœur AVR 1.8.8.
- `tests/signaux-uno.json` : fronts produits par un croquis Uno compilé (SoftwareSerial, `shiftOut`, port série en 7E1) et exécuté cycle par cycle par le moteur AVR. Ce n'est pas une mesure sur une vraie Uno.

## Réseau simulé · 21 décembre 2026

- Durées et codes du Wi-Fi : relevé `exemples/references/wifi-ouvert`, obtenu sur Wokwi avec un ESP32 et le réseau ouvert. Le studio donne les mêmes 48 lignes, à 30 ms près pour les durées.
- États, raisons de déconnexion et reprise automatique : `STA.cpp` du cœur Arduino pour ESP32 3.3.12. Codes et délais HTTP : `HTTPClient.cpp`, `HTTPClient.h` et `WebServer.cpp` du même cœur.
- Les croquis C++ des exemples de réseau (sauf MQTT, dont la bibliothèque n'est pas installée) ont été compilés sans erreur avec ce cœur.
- [Paramètres du réseau ouvert de Wokwi](https://docs.wokwi.com/guides/esp32-wifi).
- Sans mesure : le délai de refus d'une mauvaise clé (3 s), les six secondes avant de conclure à une perte de signal (valeur par défaut documentée par Espressif) et la première attente avant de renvoyer un paquet (1,5 s).
- [API de MicroPython pour le réseau](https://docs.micropython.org/en/latest/library/network.WLAN.html), [bibliothèque PubSubClient](https://pubsubclient.knolleary.net/api).

## Version 0.9 · essais sans changement de carte

Le [journal de vérification](../Natif/README.md) distingue les deux diagnostics RISC-V, les 19 modèles de l’API Chips et l’accès conditionnel au réseau Atelier. Les relevés Wokwi Web correspondent à l’affichage et au terminal des projets éphémères. Les sources C sont incluses. Le code WebAssembly a été exécuté dans le banc local avec les mêmes commandes et des contrôles complémentaires. Les anciens scénarios adaptés restent dans les tests de régression.

- [Chargement des firmwares ESP32](https://docs.wokwi.com/guides/esp32)
- [Descripteur de puce](https://docs.wokwi.com/chips-api/chip-json) et [compilation WASM](https://docs.wokwi.com/guides/custom-chips-to-wasm)
- [Accès Wi-Fi personnalisé](https://docs.wokwi.com/parts/wokwi-wifi-ap)

## Échanges, liens et écarts · 21 décembre 2026

- [Format diagram.json](https://docs.wokwi.com/diagram-format), et [format DEFLATE, RFC 1951](https://www.rfc-editor.org/rfc/rfc1951) pour lire les liens sans dépendance.
- Signal attendu de chaque montage : `js/expected.js`, déduit du schéma et des fiches. Neuf montages n'ont pas de valeur théorique : seul le relevé compte.
- `exemples/references/rappel-resistance` : relevé Wokwi du 21 décembre 2026, Uno, 220 Ω entre D2 et D4. Avec rappel interne : 1111. Sans rappel : 0011. Rappel de l'ATmega328P : 20 à 50 kΩ d'après sa fiche. Le studio prend 35 kΩ.
- Historique des modèles : versions du studio archivées du 15 au 21 décembre 2026.

## Derniers points · 22 décembre 2026

- Symboles : formats [ELF](https://refspecs.linuxfoundation.org/elf/elf.pdf) et [DWARF 5](https://dwarfstd.org/dwarf5std.html). Le programme d'essai `tests/symboles-uno/` est écrit pour le studio et compilé avec le cœur AVR 1.8.8 ; il ne contient pas de code Arduino.
- Broches série par défaut : `HardwareSerial.h` du cœur ESP32 3.3.12, cœur AVR 1.8.8 et `pins_arduino.h` du cœur RP2040.
- PWM des ESP32 : [LEDC du cœur Arduino 3](https://docs.espressif.com/projects/arduino-esp32/en/latest/api/ledc.html). Horloge de 80 MHz, 14 ou 20 bits selon la puce.
- Lecteur de badges : interface publique de la bibliothèque MFRC522. Le numéro du badge, puis sa mémoire depuis la version 0.12.1.
- Écrans : fiches du SSD1306 et du HD44780. La police de 5 × 7 points est dessinée pour le studio.
- MQTT : [version 3.1.1](https://docs.oasis-open.org/mqtt/mqtt/v3.1.1/mqtt-v3.1.1.html). WebSocket : [RFC 6455](https://www.rfc-editor.org/rfc/rfc6455). Heure : [RFC 5905](https://www.rfc-editor.org/rfc/rfc5905).
- MicroPython : [asyncio](https://docs.micropython.org/en/latest/library/asyncio.html), [machine](https://docs.micropython.org/en/latest/library/machine.html). Les attentes de `tests/micro-cas.json` viennent de python3 (`outils/micropython-cas.py`).
- Diodes : tension fixe selon le type (0,7 V, 0,3 V, 3,3 V ou 5,1 V en inverse). Bobine : calcul pas à pas, étincelle limitée à 40 V. Ni échauffement ni saturation.

## Version 0.11 · 22 décembre 2026

- Raspberry Pi 5 : [RP1 Peripherals](https://datasheets.raspberrypi.com/rp1/rp1-peripherals.pdf). Fonctions des 28 broches, registres CTRL, STATUS et PADS, interruptions, voies PWM. Aucune vraie carte n'a servi à comparer.
- Python du Raspberry Pi : interfaces publiques de [gpiozero](https://gpiozero.readthedocs.io/) et de [RPi.GPIO](https://pypi.org/project/RPi.GPIO/). Le code du studio est écrit à part. La moyenne de plusieurs mesures (`queue_len`) n'est pas imitée.
- Bluetooth LE : interface publique de la [bibliothèque BLE du cœur ESP32](https://github.com/espressif/arduino-esp32/tree/master/libraries/BLE) et du module [bluetooth de MicroPython](https://docs.micropython.org/en/latest/library/bluetooth.html). Les quatre croquis C++ des exemples se compilent avec le cœur ESP32 3.3.12. Pour la ceinture cardio, l'écran OLED était remplacé par une bibliothèque vide. Les durées sont calculées, pas mesurées.
- Écrans couleur : commandes du contrôleur ILI9341, interfaces publiques d'[Adafruit_ILI9341](https://github.com/adafruit/Adafruit_ILI9341), de [TFT_eSPI](https://github.com/Bodmer/TFT_eSPI) et d'[Adafruit_FT6206](https://github.com/adafruit/Adafruit_FT6206_Library). La police est celle du studio. Ces exemples n'ont pas été compilés : les bibliothèques ne sont pas installées.

## Version 0.12 · 22 décembre 2026

- Zigbee : interface publique de la [bibliothèque Zigbee du cœur ESP32](https://github.com/espressif/arduino-esp32/tree/master/libraries/Zigbee), numéros d'appareils et de groupes de la norme.
- Thread : interface publique de la [bibliothèque OpenThread du cœur ESP32](https://github.com/espressif/arduino-esp32/tree/master/libraries/OpenThread) et règles d'[OpenThread](https://openthread.io/guides/thread-primer) : rôles, adresses, partitions, accueil par code.
- Le code du studio est écrit à part. Les sept croquis des exemples se compilent avec le cœur ESP32 3.3.12 pour ESP32-C6. L'écran OLED et le DHT22 étaient remplacés par des bibliothèques vides.
- Durées calculées : 250 kbit/s, écoute de chaque canal, attente avant d'émettre, quatre essais. Aucune vraie carte n'a servi à comparer.
- La portée entre pièces est une règle du studio, pas une mesure.
- Écrans couleur : les trois exemples se compilent pour ESP32 avec Adafruit_ILI9341 1.7.1, Adafruit_FT6206 1.1.1 et TFT_eSPI 2.5.43. Le DHT22 était remplacé par une bibliothèque vide. Aucun vrai écran n'a servi à comparer.

## Version 0.12.1 · 23 décembre 2026

- Afficheurs et capteurs : comportements relevés dans le code public d'Adafruit_NeoPixel, Adafruit_SSD1306, DHT sensor library, LiquidCrystal, LiquidCrystal_I2C et TM1637. Le code du studio est écrit à part.
- Badges : secteurs, droits et blocs de valeur de la norme MIFARE Classic 1K, avec l'interface publique de [MFRC522](https://github.com/miguelbalboa/rfid).
- Fichiers : interfaces publiques de [LittleFS, SPIFFS et FS du cœur ESP32](https://github.com/espressif/arduino-esp32/tree/master/libraries) et de la bibliothèque [SD d'Arduino](https://github.com/arduino-libraries/SD).
- Veille : [modes de veille de l'ESP32](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/sleep_modes.html), fichiers d'en-tête du cœur ESP32 3.3.12, et code de [MicroPython pour ESP32](https://github.com/micropython/micropython/tree/master/ports/esp32). Broches de réveil de chaque puce : `soc_caps.h` et `rtc_io_channel.h`.
- Objets Thread qui dorment : rythme par défaut repris de [data_poll_sender.cpp](https://github.com/openthread/openthread/blob/main/src/core/mac/data_poll_sender.cpp).
- Pointeurs de texte, `strtok` et fonctions anonymes : sorties comparées à clang.
- Les trois exemples ajoutés se compilent pour ESP32. Aucune vraie carte, aucun vrai badge et aucune vraie carte microSD n'ont servi à comparer.

## Version 0.13.0 · 23 décembre 2026

- Raspberry Pi 4 : tableau des fonctions du document [BCM2711 ARM Peripherals](https://datasheets.raspberrypi.com/bcm2711/bcm2711-peripherals.pdf), noms des réglages dans la [liste des overlays](https://github.com/raspberrypi/linux/blob/rpi-6.12.y/arch/arm/boot/dts/overlays/README).
- Orange Pi 5 : [rk3588s-pinctrl.dtsi](https://github.com/torvalds/linux/blob/master/arch/arm64/boot/dts/rockchip/) du noyau Linux.
- BeagleBone : [chapitre 7 du manuel](https://docs.beagleboard.org/boards/beaglebone/black/ch07.html), et pilote Linux `pwm-tiehrpwm.c` pour la période partagée.
- Banana Pi M2 Berry et M2 Zero : tableaux du connecteur sur [docs.banana-pi.org](https://docs.banana-pi.org/en/BPI-M2_Berry/BananaPi_BPI-M2_Berry).
- Modules Python : comportements relus dans le code public de [py-spidev](https://github.com/doceme/py-spidev), [smbus2](https://github.com/kplindegaard/smbus2) et [pyserial](https://github.com/pyserial/pyserial). Le code du studio est écrit à part.
- Erreurs d'une adresse I²C muette : pilotes Linux `i2c-bcm2835`, `i2c-omap`, `i2c-rk3x` et `i2c-mv64xxx`.
- MPU6050 : il démarre en veille, registre 0x6B à 0x40. Il rend 0 tant que le programme ne l'a pas réveillé.
- Pilote pas à pas : durées minimales de la [fiche de l'A4988](https://www.allegromicro.com/en/products/motor-drivers/brush-dc-motor-drivers/a4988). Sur une Uno, l'impulsion de deux `digitalWrite()` dure 3,2 µs, mesurée sur un croquis compilé avec le cœur AVR 1.8.8.
- Aucune vraie carte Linux, aucun vrai moteur et aucun vrai condensateur n'ont servi à comparer.

## Version 0.14.0 · 24 décembre 2026

- Consommation des ESP32 : fiches techniques d'Espressif, [ESP32](https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf) v5.3, S2 v1.9, S3 v2.2, C3 v2.5, C5 v1.5, C6 v1.6 et H2 v1.3. Courants typiques de la puce seule, à 25 °C.
- Consommation et registres des cartes AVR : fiches Microchip DS40002061B (ATmega328P) et DS40002211A (ATmega2560), fichiers d'en-tête d'avr-libc, et `pins_arduino.h` du cœur arduino:avr 1.8.8.
- Pico et Pico 2 : fiches de Raspberry Pi, mesures prises sur l'entrée VBUS. Veille en MicroPython : [ports/rp2/modmachine.c](https://github.com/micropython/micropython/blob/master/ports/rp2/modmachine.c).
- Registres AVR : douze valeurs identiques entre un croquis interprété et le même programme compilé avec avr-g++ (`tests/registres-uno/`).
- Touches tactiles : `esp32-hal-touch-ng.c` et `touch_sensor_channel.h` du cœur ESP32 3.3.12, `machine_touchpad.c` de MicroPython. Les valeurs lues sont rondes, pas mesurées.
- Entrées ADC2 de l'ESP32 indisponibles avec le Wi-Fi : `esp32-hal-adc.c` 3.3.12.
- Fonctions des broches : tableaux des GPIO du guide [ESP-IDF](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/gpio.html), « Boot Mode Selection » d'esptool, `pins_arduino.h` des cœurs Arduino.
- Orange Pi Zero 3 : [pilote Linux du H616](https://github.com/torvalds/linux/blob/master/drivers/pinctrl/sunxi/pinctrl-sun50i-h616.c).
- Bibliothèques Arduino : comportements relevés dans le code public de Keypad 3.1.1, Bounce2 2.71.0, Stepper 1.1.3, AccelStepper 1.64.0, Encoder 1.4.4, OneWire 2.3.8, DallasTemperature 4.1.0, HX711 0.7.5, RTClib 2.1.4, Adafruit MPU6050 2.2.9, Adafruit BMP085 1.2.4, IRremote 4.7.1, FastLED 3.10.10, LedControl 1.0.6, MD_MAX72XX 3.5.1 et LowPower_LowPowerLab 2.2.0. Le code du studio est écrit à part.
- Couleurs de FastLED : résultats du vrai code, compilé sur l'ordinateur (`tests/fastled-cas.json`). Classes, héritage, opérateurs et `template` : sorties comparées à clang (`tests/cpp-classes.json`).
- Aucune vraie carte n'a servi à comparer la veille, la consommation et les touches tactiles.
