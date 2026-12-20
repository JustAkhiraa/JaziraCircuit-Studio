# Références Wokwi

Chaque dossier contient un programme de référence, son montage Wokwi (`diagram.json`),
le relevé série obtenu sur Wokwi (`wokwi.txt`) et les réglages du rejeu local (`local.json`).
`node tests/references.cjs` rejoue chaque programme dans le studio et compare ligne par ligne.

Un relevé Wokwi décrit le simulateur Wokwi, pas la carte physique.
Le dossier `carte-s3-camera` contient, lui, ce qui a été lu sur une vraie carte.

| Dossier | Cible Wokwi | Date | Contrôles | Écarts connus |
| --- | --- | --- | --- | --- |
| esp32-s2 | board-esp32-s2-devkitm-1 | 21 décembre 2026 | Démarrage, ADC 13 bits, `analogReadResolution`, minuterie matérielle (API 3.x) | `analogReadMilliVolts` : 678 mV sur Wokwi, 826 mV dans le studio. Durée : 1 ms près. |
| esp32-s3 | board-esp32-s3-devkitc-1 | 21 décembre 2026 | Noms `A0` à `A19`, `LED_BUILTIN`, ADC 12 bits | `analogReadMilliVolts` : 1898 mV sur Wokwi, 1652 mV dans le studio (tension exacte de l’entrée). Wokwi ignore `analogSetAttenuation`. |
| esp32-p4 | board-esp32-p4-function-ev | 21 décembre 2026 | I²C par défaut (7 et 8), écran OLED avec `Adafruit_SSD1306` : image identique, point par point | Aucun |
| wifi-ouvert | board-esp32-devkit-c-v4 | 21 décembre 2026 | Réseau ouvert : connexion, déconnexion, reconnexion, événements et raisons, réseau absent, mauvais canal, clé en trop, port fermé | Durées : 30 ms près. Un mauvais canal n'empêche pas la connexion : il la retarde de 770 ms. |
| rappel-resistance | wokwi-arduino-uno | 21 décembre 2026 | Sortie reliée à une entrée par 220 Ω, avec puis sans rappel interne | Avec rappel : 1111 sur Wokwi, 0011 dans le studio et par le calcul. |

Pour refaire un relevé : ouvrir un projet neuf sur Wokwi pour la carte, coller `diagram.json`
et `sketch.ino`, lancer la simulation, puis copier les lignes du moniteur série après le démarrage.
