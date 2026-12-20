# Relevé d’une vraie carte ESP32-S3 avec caméra

Lecture faite le 21 décembre 2026 par la liaison USB, avant tout essai.
L’adresse réseau de la puce, les réglages Wi-Fi et le programme d’origine ne sont pas copiés ici.

## Puce et mémoire

| Élément | Valeur lue |
| --- | --- |
| Puce | ESP32-S3, révision 0.2 |
| Flash | 8 Mo |
| PSRAM | 8 Mo, bus octal |
| Protection | Ni chiffrement de la Flash, ni démarrage sécurisé |
| Pont USB série | Identifiant 1A86:55D3 (puce CH343) |
| Message de démarrage | `rst:0x1 (POWERON),boot:0x8 (SPI_FAST_FLASH_BOOT)` |

## Partitions

| Nom | Début | Taille |
| --- | --- | --- |
| nvs | 0x009000 | 20 Ko |
| otadata | 0x00E000 | 8 Ko |
| app0 | 0x010000 | 3264 Ko |
| app1 | 0x340000 | 3264 Ko |
| spiffs | 0x670000 | 1536 Ko |
| coredump | 0x7F0000 | 64 Ko |

## Broches de la caméra

Trouvées dans le programme de démonstration d’usine. Elles correspondent au brochage publié de la carte.

| Signal | GPIO |
| --- | --- |
| XCLK | 15 |
| SDA, SCL de commande | 4, 5 |
| D7 à D0 | 16, 17, 18, 12, 10, 8, 9, 11 |
| VSYNC, HREF, PCLK | 6, 7, 13 |
| PWDN, RESET | non reliées |

## Entrée analogique

Calibration d’usine : valeur brute lue pour 850 mV, pour chaque atténuation.

| Unité | 0 dB | 2,5 dB | 6 dB | 12 dB |
| --- | --- | --- | --- | --- |
| ADC1 (GPIO 1 à 10) | 3621 | 2714 | 1903 | 1007 |
| ADC2 (GPIO 11 à 20) | 3538 | 2665 | 1860 | 992 |

Avec la correction publiée par Espressif, la lecture plafonne à 3,12 V pour 12 dB.
La documentation de la puce annonce 0 à 3,1 V : les deux concordent.

Ces chiffres viennent d’une seule puce. Une autre carte aura des valeurs proches, pas identiques.

## Essais exécutés par la carte

Le même jour, trois programmes ont été compilés avec le cœur Arduino 3.3.12, puis lancés sur la carte.
Leurs réponses sont dans `tests/carte-s3.json`. `node tests/cpp.cjs` les rejoue dans le studio.

| Essai | Résultat |
| --- | --- |
| Courbe analogique | 128 points, 0 écart |
| 800 calculs au hasard sur les entiers | 0 écart (160 gardés dans le test) |
| 133 lignes de textes et de nombres | 0 écart, après correction de 11 détails |
| Deux interruptions au même instant | La broche 14 passe avant la 21, dans les deux |
| [feu.ino](feu.ino), feu tricolore sur la LED RVB | Mêmes lignes, mêmes durées |

Mesures de vitesse, que le studio n’imite pas :

| Action | Vraie carte | Studio |
| --- | --- | --- |
| Tour de `loop()` vide | 1,5 µs environ | 1 ms |
| `digitalWrite()` | 0,3 µs | 0 |
| `analogRead()` | 47 µs | 0 |

Aucune tension extérieure n’a été appliquée aux entrées. La caméra et le Wi-Fi n’ont pas été essayés.
