// Fiches des cartes (points 41 à 49) : rôle des composants, fonctions simulées, limites et source.
// Faits tirés des documentations citées ; formulation du studio.
const boardNotes={
 s3cam:{title:'ESP32-S3 WROOM avec caméra (40 broches)',cpu:'Deux cœurs Xtensa LX7 à 240 MHz, Wi-Fi et Bluetooth LE. Module N8R8 : 8 Mo de Flash et 8 Mo de PSRAM.',
  roles:[['4 et 5','Commande de la caméra (SDA et SCL)'],['6, 7, 13 et 15','Caméra : VSYNC, HREF, PCLK et XCLK'],['8 à 12, 16 à 18','Caméra : huit bits de données'],['38, 39 et 40','Carte microSD : CMD, CLK et D0'],['48','LED RVB de la carte (LED_BUILTIN)'],['2','Petite LED de la carte'],['35, 36 et 37','PSRAM : à ne pas utiliser'],['19 et 20','USB de la puce'],['43 et 44','Port série vers l’ordinateur'],['0, 3, 45 et 46','Lues au démarrage : éviter de les forcer']],
  sim:['GPIO, interruptions, PWM et minuteries','LED RVB : digitalWrite(LED_BUILTIN, HIGH), rgbLedWrite() ou Adafruit_NeoPixel sur la broche 48','LED de la broche 2','Vraie courbe de l’entrée analogique : Paramètres physiques','I²C : SDA 8, SCL 9 par défaut'],
  not:['L’image de la caméra','Le Wi-Fi réel','Le lecteur microSD soudé : ajoute le module microSD'],
  check:'Mémoire, brochage de la caméra et calibration lus sur une vraie carte le 21 décembre 2026 : exemples/references/carte-s3-camera. Quand la caméra est branchée, ses broches sont déjà prises.',url:'https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/index.html'},
 s3:{title:'ESP32-S3-DevKitC-1',cpu:'Deux cœurs Xtensa LX7 à 240 MHz, Wi-Fi et Bluetooth LE.',
  roles:[['48 (38 sur certaines révisions)','LED RVB de la carte'],['19 et 20','USB de la puce'],['43 et 44','Port série'],['0, 3, 45 et 46','Lues au démarrage : éviter de les forcer'],['35, 36 et 37','Occupées sur les modules avec PSRAM octale (R8)']],
  sim:['GPIO, interruptions, PWM et minuteries','LED RVB : LED_BUILTIN vaut 97, comme sur Wokwi','ADC sur 12 bits, GPIO 1 à 20. Vraie courbe : Paramètres physiques','I²C : SDA 8, SCL 9 par défaut'],
  not:['Le binaire compilé : le studio interprète le croquis','Le Wi-Fi réel'],
  check:'Courbe analogique relevée sur une vraie puce le 21 décembre 2026.',url:'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html'},
 s2:{title:'ESP32-S2',cpu:'Un cœur Xtensa LX7, Wi-Fi, pas de Bluetooth.',
  sim:['GPIO et interruptions','ADC sur 13 bits (0 à 8191), réglable avec analogReadResolution()','Minuteries matérielles timerBegin(), timerAlarm()','I²C : SDA 8, SCL 9 par défaut'],
  not:['Le binaire compilé : le studio interprète le croquis','Le Wi-Fi réel'],
  check:'Comparé à Wokwi le 21 décembre 2026 : exemples/references/esp32-s2.',url:'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s2/index.html'},
 p4:{title:'ESP32-P4 Function EV Board',cpu:'Deux cœurs RISC-V, jusqu’à 32 Mo de PSRAM. La puce P4 n’a pas de radio.',
  roles:[['ESP32-C6-MINI-1','Coprocesseur radio : Wi-Fi 6 et Bluetooth 5 (LE)'],['MIPI DSI','Écran tactile de 7 pouces, 1024 × 600'],['MIPI CSI','Caméra de 2 Mpx'],['ES8311 et NS4150B','Codec audio et amplificateur pour haut-parleur'],['Ethernet','Port RJ45 10/100 Mbit/s'],['USB 2.0 haut débit','Rôle hôte (Type-A) ou périphérique (Type-C), pas les deux à la fois'],['microSD','Carte mémoire en mode 4 bits']],
  sim:['GPIO du connecteur J1','I²C : SDA 7, SCL 8 par défaut','Écran OLED SSD1306 avec la bibliothèque Adafruit_SSD1306','ADC et minuteries'],
  not:['Écran MIPI, caméra, audio, Ethernet et USB','La radio du module C6'],
  check:'Motif sur OLED identique, point par point, à celui de Wokwi le 21 décembre 2026 : exemples/references/esp32-p4.',url:'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32p4/esp32-p4-function-ev-board/user_guide.html'},
 pi5:{title:'Raspberry Pi 5',cpu:'Processeur Broadcom BCM2712 et contrôleur d’entrées-sorties RP1, relié en PCI Express. Le RP1 gère les broches du connecteur 40 points.',
  sim:['Contrôleur RP1 : neuf fonctions par broche, registres CTRL, STATUS et PADS (Atelier, « Contrôleur RP1 »)','Interruptions : front gardé, masque, appel et effacement','I²C sur les neuf paires de broches du RP1, GPIO 2 (SDA) et 3 (SCL) par défaut','SPI0, SPI1, SPI2, SPI3 et SPI5, liaisons série UART0 à UART4','PWM matérielle sur GPIO 12 à 15, 18 et 19 ; ailleurs, PWM par logiciel'],
  not:['Linux et ses pilotes : le programme s’exécute dans l’interpréteur du studio','Le filtre anti-rebond, le DMA, les blocs PIO, DPI, I²S et SDIO du RP1','Une entrée analogique : la carte n’en a pas. Ajoute un MCP3008 en SPI'],
  check:'Table des broches relue dans « RP1 Peripherals » et recoupée avec le pilote Linux. Vérifié par tests/rp1.cjs. Aucune vraie carte essayée.',url:'https://www.raspberrypi.com/documentation/computers/raspberry-pi-5.html'},
 pi4:{title:'Raspberry Pi 4 B',cpu:'Processeur Broadcom BCM2711, quatre cœurs Cortex-A72.',
  sim:['GPIO en numérotation BCM','Fonctions des 28 broches : I²C, SPI, série et PWM de la puce','Python : gpiozero, RPi.GPIO, spidev, smbus2 et serial'],
  not:['Linux et ses pilotes','Une entrée analogique : la carte n’en a pas'],
  check:'Table des broches relue dans « BCM2711 ARM Peripherals ». Vérifié par tests/linux.cjs et tests/raspberry.cjs. Aucune vraie carte essayée.',url:'https://www.raspberrypi.com/documentation/computers/raspberry-pi.html'},
 orange3:{title:'Orange Pi Zero 3',cpu:'Processeur Allwinner H618, quatre cœurs Cortex-A53.',
  roles:[['Broches 3 et 5','I²C (TWI3) : PH5 et PH4, GPIO 229 et 228'],['Broches 8 et 10','Port série UART5 : PH2 et PH3'],['Broches 19, 21, 23, 24','SPI1 : PH7, PH8, PH6, PH9']],
  sim:['GPIO, avec les numéros du système Linux','I²C sur les broches 3 et 5'],
  not:['Linux, le réglage des fonctions par device tree','Une entrée analogique : la carte n’en a pas'],
  check:'Fonctions à vérifier dans le manuel de ta révision : certaines pages reprennent le tableau d’une autre carte.',url:'http://www.orangepi.org/html/hardWare/computerAndMicrocontrollers/details/Orange-Pi-Zero-3.html'},
 orange5:{title:'Orange Pi 5',cpu:'Processeur Rockchip RK3588S, huit cœurs.',
  roles:[['Broches 3 et 5','I²C5 : GPIO1_B7 (47) et GPIO1_B6 (46)'],['Broches 8 et 10','Port série UART0 : GPIO4_A3 (131) et GPIO4_A4 (132)'],['Broches 19, 21, 23, 24','SPI4 : GPIO1_C1, C0, C2 et C4']],
  sim:['GPIO, avec les numéros du système Linux','Fonctions des broches : I²C, SPI, série','Python : spidev, smbus2 et serial'],
  not:['Linux, le réglage des fonctions par device tree','Une entrée analogique : la carte n’en a pas'],
  check:'Table des broches relue dans le pilote Linux (rk3588s-pinctrl.dtsi). Vérifié par tests/linux.cjs. Aucune vraie carte essayée.',url:'http://www.orangepi.org/html/hardWare/computerAndMicrocontrollers/details/Orange-Pi-5.html'},
 berry:{title:'Banana Pi M2 Berry',cpu:'Processeur Allwinner V40, quatre cœurs. Connecteur de 40 points, comme un Raspberry Pi.',
  sim:['Broches par position sur le connecteur','Fonctions des broches : I²C, SPI, série','Python : spidev, smbus2 et serial','Interruptions'],not:['Linux','Une entrée analogique : la carte n’en a pas'],
  check:'Vérifié par tests/references.cjs et tests/linux.cjs : dialogue I²C avec un MPU6050, capteur débranché en marche.',url:'https://docs.banana-pi.org/en/BPI-M2_Berry/BananaPi_BPI-M2_Berry'},
 banana0:{title:'Banana Pi M2 Zero',cpu:'Processeur Allwinner H2+, quatre cœurs. Connecteur de 40 points.',
  sim:['Broches par position sur le connecteur','Interruptions sur front montant et descendant'],not:['Linux','Une entrée analogique : la carte n’en a pas'],
  check:'Vérifié par tests/references.cjs : appui et relâchement d’un bouton sur la broche 11.',url:'https://docs.banana-pi.org/en/BPI-M2_Zero/BananaPi_BPI-M2_Zero'},
 bone:{title:'BeagleBone Black',cpu:'Processeur Texas Instruments AM335x (Cortex-A8) et deux coprocesseurs PRU.',
  roles:[['P9_33, 35 à 40','Entrées analogiques AIN0 à AIN6 : 1,8 V au plus, 12 bits'],['P9_32 et P9_34','Référence 1,8 V et masse de l’ADC'],['P9_19 et P9_20','I²C2 : SCL et SDA'],['P9_14, P9_16, P8_13, P8_19…','Sorties PWM (EHRPWM)']],
  sim:['Connecteurs P8 et P9 : P8_13 vaut 13, P9_14 vaut 914','analogRead(AIN0), PWM sur les seules broches PWM','Fonctions des broches, modes 0 à 7 : I²C, SPI, série, PWM','Python : spidev, smbus2 et serial'],
  not:['Linux, les coprocesseurs PRU'],
  check:'Vérifié par tests/references.cjs et tests/linux.cjs. Jamais plus de 1,8 V sur une entrée AIN : la carte serait détruite.',url:'https://docs.beagleboard.org/boards/beaglebone/black/ch07.html'},
 latte:{title:'LattePanda V1',cpu:'Un ordinateur Intel Atom et un microcontrôleur ATmega32U4 (compatible Arduino Leonardo) reliés par USB série.',
  roles:[['Hôte','Lance un programme (Python, C#…) qui parle au port série'],['ATmega32U4','Exécute le croquis Arduino et pilote les broches']],
  sim:['Le croquis de l’ATmega32U4 et ses broches','Dialogue avec l’hôte : Atelier, « Ordinateur hôte et microcontrôleur »','Redémarrage séparé de chaque côté'],
  not:['Windows ou Linux sur l’hôte'],check:'Vérifié par tests/references.cjs.',url:'https://docs.lattepanda.com/content/1st_edition/hardware_introduction/'},
 h21:{title:'ESP32-H21',cpu:'Puce Espressif à très basse consommation, annoncée en 2026. Bluetooth LE et IEEE 802.15.4 (Thread, Zigbee).',
  sim:['GPIO','Bluetooth LE, avec la radio commune aux ESP32 : annonce, connexion, lecture, écriture, notification','Zigbee et Thread, avec la radio commune aux ESP32-C6, H2 et C5'],not:['Les nouveautés Bluetooth propres à cette puce','Le mode veille'],check:'Le cœur Arduino pour ESP32 ne propose pas encore cette puce (vérifié le 21 décembre 2026). Précise les broches I²C : Wire.begin(SDA, SCL).',url:'https://www.espressif.com/en/products/socs/esp32-h21'},
 h4:{title:'ESP32-H4',cpu:'Deux cœurs RISC-V, Bluetooth 5.4 (LE) et IEEE 802.15.4.',
  sim:['GPIO','Bluetooth LE, avec la radio commune aux ESP32 : annonce, connexion, lecture, écriture, notification','Zigbee et Thread, avec la radio commune aux ESP32-C6, H2 et C5'],not:['Les nouveautés Bluetooth propres à cette puce','Le mode veille'],check:'Le cœur Arduino pour ESP32 ne propose pas encore cette puce (vérifié le 21 décembre 2026). Précise les broches I²C : Wire.begin(SDA, SCL).',url:'https://www.espressif.com/en/products/socs/esp32-h4'},
 e22:{title:'ESP32-E22',cpu:'Coprocesseur radio Wi-Fi 6E (2,4, 5 et 6 GHz) et Bluetooth, annoncé en janvier 2026. Il se relie à un processeur hôte par PCIe 2.1 ou SDIO 3.0.',
  sim:['La liaison EN et RDY'],not:['Les échanges avec l’hôte et la radio'],check:'Aucune documentation publique du protocole hôte trouvée le 21 décembre 2026.',url:'https://www.espressif.com/en/news/ESP32_E22_Announcement'}
}
boardNotes.s2m={...boardNotes.s2,title:'ESP32-S2-DevKitM-1'}
boardNotes.green={...boardNotes.bone,title:'BeagleBone Green'}
boardNotes.delta={...boardNotes.latte,title:'LattePanda 3 Delta',cpu:'Un ordinateur Intel (Celeron) et un microcontrôleur ATmega32U4 (compatible Arduino Leonardo) reliés par USB série.',url:'https://docs.lattepanda.com/content/3rd_delta_edition/io_playability_Internal/'}
// Variante représentée : ce qui distingue ce modèle des autres versions de la même carte (point 18).
const boardVariants={
 esp:'Module WROOM-32 sur une carte à 30 broches. Les versions à 38 broches ajoutent GPIO 0 et les broches 6 à 11 de la mémoire.',
 esp38:'Carte DevKitC V4 à 38 broches, module WROOM-32. Les GPIO 6 à 11 sont prises par la mémoire.',
 uno:'Révision R3, puce ATmega328P. Les R4 ont une autre puce : leurs programmes et leurs broches ne sont pas repris ici.',
 nano:'Nano classique, puce ATmega328P, 5 V. Les Nano Every, 33 et ESP32 sont d’autres cartes.',
 mega:'Mega 2560 Rev3, puce ATmega2560.',tiny:'Puce ATtiny85 seule, boîtier à huit pattes.',
 pico:'Raspberry Pi Pico, puce RP2040.',picow:'Pico W : comme la Pico, avec une puce radio. La LED passe par cette puce, pas par GP25.',
 pico2:'Pico 2, puce RP2350.',pico2w:'Pico 2 W : comme la Pico 2, avec une puce radio.',
 stm64:'NUCLEO-C031C6 (64 broches). Les autres Nucleo-64 ont d’autres fonctions sur les mêmes places.',
 stm32:'NUCLEO-L031K6 (32 broches). Les autres Nucleo-32 ont d’autres fonctions sur les mêmes places.',
 s3:'DevKitC-1 v1.0 : LED RVB sur GPIO 48. Sur la v1.1, elle est sur GPIO 38.',c6:'DevKitC-1 : LED RVB sur GPIO 8.'
}
const boardLink=t=>modelLinks[t]||(espModels[t]?'https://docs.espressif.com/projects/esp-dev-kits/en/latest/'+espModels[t][4]:({esp:sourceLinks[0],esp38:sourceLinks[0],uno:sourceLinks[1],nano:'https://docs.arduino.cc/hardware/nano/'})[t]||'')
function boardVariant(t){
 if(!pins[t])return ''
 const count=k=>new Set(pins[t].filter(p=>pinCan(t,p,k)).map(p=>p.num??p.id)).size,rev=typeof modelVersions!=='undefined'&&modelVersions[t]?.r
 const rows=[['Variante',boardVariants[t]||aliases[t]||catalog[t].name],['Niveau des broches',String(boardVoltage({type:t})).replace('.',',')+' V'],['Broches',pins[t].length+', dont '+count('adc')+' analogiques et '+count('pwm')+' avec PWM'],...(rev?[['Modèle du studio','révision '+rev.length]]:[])]
 return elTable(['Carte représentée',''],rows.map(r=>r.map(esc)))+action('noteFns','Voir les fonctions des broches','chip')
}
const boardNoteFor=t=>({title:catalog[t].name,cpu:'Compare cette fiche à la carte que tu tiens : la variante change parfois la place d’une broche.',sim:['Le programme et les entrées et sorties','Les fonctions des broches du tableau ci-dessus'],not:['Le système et les logiciels du fabricant'],check:'Les autres limites sont dans la documentation du projet.',url:boardLink(t)})
let noteBoard=''
function boardNotePanel(){
 const mine=controller()?.type
 if(!boardNotes[noteBoard]&&!models.includes(noteBoard))noteBoard=mine||'s2'
 const n=boardNotes[noteBoard]||boardNoteFor(noteBoard),list=a=>'<ul>'+a.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>'
 let body=pick('noteBoard','Carte',[...models.map(k=>[k,boardNotes[k]?.title||catalog[k].name]),...Object.entries(boardNotes).filter(([k])=>!models.includes(k)).map(([k,v])=>[k,v.title])],noteBoard)+note(n.cpu)+boardVariant(noteBoard)
 if(n.roles)body+='<h3>Rôle des composants</h3>'+elTable(['Élément','Rôle'],n.roles.map(r=>r.map(esc)))
 body+='<h3>Reproduit par le simulateur</h3>'+list(n.sim)+'<h3>Pas reproduit</h3>'+list(n.not)+note(n.check)+
  (n.url?'<p>Source : <a href="'+esc(n.url)+'" target="_blank" rel="noopener noreferrer">documentation du fabricant</a></p>':'')
 panel('Fiche de la carte',body,true)
 if($('noteFns'))$('noteFns').onclick=()=>{const p=parts.find(p=>p.type===noteBoard);if(p){pinBoard=p.id;pinViewPanel()}else boardBrowser(noteBoard)}
 $('noteBoard').onchange=()=>{noteBoard=val('noteBoard');boardNotePanel()}
}
register('Montage','Fiche de la carte',boardNotePanel,'chip','carte périphériques rôle documentation limites source');
