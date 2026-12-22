# JaziraCircuit Studio · essais Wokwi

Essais du 18 décembre 2026 dans des projets temporaires. Les relevés décrivent les signaux observés sur ces montages. Ils ne certifient ni les autres programmes ni le matériel physique.

## ESP32-S31 et ESP32-C61

Utilise le diagram.json du dossier de la carte. Dans [Wokwi Web](https://wokwi.com/projects/new/arduino-uno), remplace le diagramme, clique dans l’éditeur de code, presse F1 puis choisis **Upload Firmware and Start Simulation**. Charge le fichier **firmware.bin** du même dossier. Les deux images sont exclusivement destinées au simulateur. Ne les écris pas sur une carte physique.

| Cible | Avec cavalier GPIO2 → GPIO4 | Sans cavalier | Démarrage Wokwi |
| --- | --- | --- | --- |
| ESP32-S31 | OC S31 GPIO2>4=10 | OC S31 GPIO2>4=11 | application à 0x10000 |
| ESP32-C61 | OC C61 GPIO2>4=10 | OC C61 GPIO2>4=11 | application à 0x10000 |

Le code écrit deux niveaux successifs sur GPIO2 et relit GPIO4, avec rappel haut. La LED verte est reliée par 330 Ω. Le critère comparé est la paire de bits série. Les versions locales sketch.ino reproduisent ces deux lectures avec des temporisations distinctes du binaire. Les binaires proviennent de boucle.c et contournent les erreurs de compilation et de placement de l’application observées sur ces deux exemples. Modifier le sketch ne reconstruit pas firmware.bin.

Pour reconstruire les images, définir RISCV_BIN sur le dossier contenant riscv32-esp-elf-gcc et riscv32-esp-elf-objcopy, puis lancer `python3 construire.py`. Le constructeur réutilise le préfixe de démarrage de chaque puce. Empreintes SHA-256 des fichiers testés :

- esp32c61/firmware.bin · ca22873be44ba3fef2a276f01da972c15c85b0c894cd49f1cfdc63f338d28b14
- esp32s31/firmware.bin · 18a18d89a021588ac3e2fc7940d416c95d8f52946af755d78dd1dceda334773e

## 19 puces personnalisées

Chaque dossier sous profils contient un montage autonome. Dans le menu des fichiers de Wokwi Web, choisir **Upload file(s)**, sélectionner ensemble le .chip.c et le .chip.json puis coller le diagram.json du dossier. Les fichiers .wasm sont destinés aux outils externes. Le code de la puce est compilé depuis le C dans la version web.

- Pour une carte GPIO, laisser `void setup(){} void loop(){}` dans sketch.ino sur Wokwi. Le programme GPIO est intégré au .chip.c. Pour le changer, modifier le projet dans le studio puis exporter de nouveau. La compilation du module prend en charge les constantes numériques, les modes de broche, digitalWrite, digitalRead, les conditions simples sur une entrée et les délais fixes. Limite de 256 instructions. Un programme non transposable est signalé.
- Pour les cinq périphériques, charger aussi le sketch.ino du dossier sur le contrôleur S3 déjà présent. Son rôle est de piloter le composant. L’E22 ne reproduit que la liaison EN/RDY. Il n’est plus proposé dans le studio. Les moteurs ont un indicateur graphique. Le condensateur mesure une commande logique de 3,3 V et estime la charge à partir de R et C. Le modèle exporté ne réinjecte pas sa tension dans le réseau.
- Dans JaziraCircuit, importer jaziracircuit.json pour restaurer le projet. Le studio ne charge pas de code C ou WASM tiers. Le bouton de contrôle local exécute les modules produits par le studio dans un banc qui reproduit les appels de l’API Chips.

Les quatorze cartes ont été testées dans Wokwi sur des branches séparées, sans microcontrôleur de substitution. Une LED verte avec 330 Ω par branche a été observée allumée puis éteinte. Les exemples individuels peuvent employer une autre couleur. La compilation commune a utilisé un sketch vide. Le Raspberry Pi 5 a aussi été testé seul. Chaque programme local a été rejoué séparément en Arduino et MicroPython. Les puces exportées représentent des GPIO de manière logique. Linux, les radios, les instructions CPU et les fonctions multimédias ne sont pas émulés.

| Carte | GPIO piloté | Contact de masse |
| --- | --- | --- |
| Raspberry Pi 5 et 4 B | h7 / 4 | h6 |
| Orange Pi Zero 3 | h3 / 229 | h25 |
| Orange Pi 5 | h3 / 47 | h6 |
| Banana Pi M2 Berry et Zero | h3 / 3 | h6 |
| BeagleBone Green et Black | h4 / 4 | h1 |
| LattePanda V1 et 3 Delta | h7 / 4 | h1 |
| ESP32-S2-DevKitC-1 | l3 / 4 | l21 |
| ESP32-P4 Function EV Board | h18 / 4 | h6 |
| ESP32-H21 et H4 | t5 / 4 | b0 |

| Périphérique testé seul avec son hôte | Observation Wokwi Web |
| --- | --- |
| Puce personnalisée XOR | P2 à la masse, la LED sur P3 suit P1 |
| E22 | H=1 puis L=0 sur GPIO5, EN commandé par GPIO4 |
| Moteur CC | Indicateur actif puis inactif avec PWM à 1 puis 0 |
| Pilote STEP/DIR | Progression de l’indicateur avec DIR haut |
| Condensateur | Barre variable après correction de la lecture ADC en entrée logique. Mesure visuelle uniquement |

## Réseau Atelier

Le dossier wifi contient le montage d’origine. Wokwi Web demande une [offre Hobby+ ou Pro](https://docs.wokwi.com/parts/wokwi-wifi-ap) avant de démarrer. Aucune mesure distante effectuée sur le réseau personnalisé. Le test local donne LINK=1 puis LINK=0, sans trafic réel. N’utiliser que des clés fictives.

## Sources et licences

- [Chargement des firmwares ESP32](https://docs.wokwi.com/guides/esp32) et [API des puces personnalisées](https://docs.wokwi.com/chips-api/getting-started). Le module WASM fourni a été construit avec Clang pour wasm32 et l’en-tête wokwi-api.h, puis lié avec wasm-ld, options --no-entry --export-table --allow-undefined --export-memory. Les données de configuration sont remplies par js/native.js.
- Les préfixes boot-partitions.bin viennent des 65 536 premiers octets de flash des exemples hello_world du [dépôt de tests Wokwi](https://github.com/wokwi/esp32-test-binaries/tree/0eadecf7021ff554daf5cf74449b67904be9222b/bin), extraits des UF2 respectifs sous esp32c61 et esp32s31, idf/latest/examples/get-started/hello_world. Chargeurs et partitions issus d’[ESP-IDF](https://github.com/espressif/esp-idf/tree/2ef4b3a9efb42740056f535aa2ff3312f8434c38), Espressif Systems et contributeurs, licence Apache 2.0 incluse dans LICENSE-ESP-IDF.txt. Les applications de diagnostic sont propres à JaziraCircuit Studio.
