const get=id=>document.getElementById(id)
const missing={
 'Wokwi · cartes et modules à distinguer':'Espressif ESP32-C3 Rust-1|Espressif ESP32-P4 Preview, distinct du Function EV Board|Espressif ESP32-S31 · valider la compilation Arduino distante|ESP Mosaico|Franzininho WiFi|Franzininho AVR|STMicroelectronics STM32F103C8 Blue Pill|Espressif ESP32-S3-BOX-3|M5Stack CoreS3|Sunton ESP32-2432S028R|Télévision à signal composite|Afficheur 7 segments à 2 chiffres|Afficheur 7 segments à 3 chiffres|HX711 en mode jauge',
 'Tinkercad · entrées et passifs':'Condensateur polarisé avec polarité contrôlée|Photorésistance nue|Photodiode|Phototransistor|Capteur de flexion|Capteur de force|Capteur infrarouge de proximité|Ultrasons à 3 broches|Humidité du sol|Capteur d’inclinaison|Analog Devices TMP36|Interrupteur bipolaire unidirectionnel|DIP à 4 voies|DIP à 6 voies',
 'Tinkercad · sorties et affichage':'Ampoule|NeoPixel en anneau de 16 LED|NeoPixel en anneau de 24 LED|NeoPixel en rubans de 4, 6, 10, 12, 16 et 20 LED|Vibreur|Moteur CC avec encodeur|Motoréducteur|Horloge I²C à 7 segments|LCD I²C avec convertisseur Microchip MCP23008',
 'Tinkercad · cartes, alimentation et instruments':'BBC micro:bit|BBC micro:bit avec carte de dérivation|Pile 9 V|Pile 1,5 V|Pile bouton 3 V|Cellule photovoltaïque|Pomme de terre|Citron|Crayon graphite|Gomme|Trombone|Banane|Multimètre à câbler|Alimentation de laboratoire à câbler|Générateur de fonctions à câbler|Oscilloscope à câbler|Embase à 8 contacts|Embase USB-A',
 'Tinkercad · analogique et puissance':'Minuterie simple 555|Minuterie double 556|Amplificateur opérationnel 741|Comparateur double|Comparateur quadruple|Optocoupleur|Transistor NPN|Transistor PNP|MOSFET N de signal|MOSFET P de signal|MOSFET N de puissance|MOSFET P de puissance|Darlington TIP120|Régulateur LM7805|Régulateur LD1117V33|Pont en H',
 'Tinkercad · logique en boîtier complet':'Quadruple NAND|Quadruple NOR|Quadruple AND|Quadruple OR|Quadruple XOR|Inverseur sextuple|Inverseur de Schmitt|Quadruple NAND de Schmitt|Triple NAND à trois entrées|Triple AND à trois entrées|Triple NOR à trois entrées|Double NAND à quatre entrées|Double AND à quatre entrées|Double bascule JK|Double bascule D|Verrou 4 bits|Compteur binaire 4 bits|Additionneur 4 bits|Registre de décalage 8 bits avec entrées parallèles et sorties parallèles|Compteur décimal Johnson|Décodeur 7 segments|Extension I²C de 8 ports',
 'Autres références proposées · familles déjà présentes':'Arduino Uno R4 Minima|Arduino Uno R4 WiFi|Arduino Leonardo|Arduino Due|Arduino Nano ESP32|Arduino Nano 33 BLE|Arduino GIGA R1 WiFi|Raspberry Pi Zero 2 W|Raspberry Pi 3 B+|Raspberry Pi Compute Module 5 avec carte IO|Orange Pi 5 Plus|Banana Pi BPI-M5|BeagleBoard PocketBeagle|BeagleBone AI-64|LattePanda Sigma|Seeed Studio XIAO RP2040|ST Nucleo F401RE',
 'Marques et gammes à ajouter':'Adafruit Feather RP2040|SparkFun Thing Plus ESP32|PJRC Teensy 4.1|BBC micro:bit V2 avec matrice et boutons|Nordic Semiconductor nRF52840 DK|NXP FRDM-KL25Z|Texas Instruments MSP-EXP430G2ET|Microchip Curiosity Nano AVR128DA48|Renesas EK-RA4M1|Waveshare RP2040-Zero|DFRobot FireBeetle 2 ESP32-E|M5Stack AtomS3|LILYGO T-Display-S3|Radxa ROCK 5B|PINE64 ROCKPro64|NVIDIA Jetson Orin Nano Developer Kit|Hardkernel ODROID-N2+'
}
const improvements={
 'En premier · vérifier la compatibilité':'Comparer deux sorties série en ignorant les horodatages de démarrage.|Charger un VCD de référence et marquer le premier front qui diffère.|Tester chaque alias de masse après rotation et réimport.|Comparer la connectivité de deux diagrammes même si leurs coordonnées diffèrent.|Prévenir si deux périphériques répondent à la même adresse I²C.|Afficher les trous occupés deux fois sur la plaque.|Distinguer 5 V, 3,3 V et broches non tolérantes sur le plan de câblage.|Proposer les versions de bibliothèques correspondant aux exemples importés.|Conserver les annotations de montage lors du passage en schéma.|Produire une archive minimale qui reproduit un essai en échec.',
 'Pour les cours · apprendre avec le circuit':'Générer des blocs visuels à partir des appels Arduino connus.|Relier chaque bloc à sa ligne de code pendant le pas à pas.|Proposer un exercice de correspondance des huit lignes du clignotement.|Permettre au professeur de verrouiller uniquement les valeurs des résistances.|Préparer des variantes d’exercice avec des broches tirées au sort.|Simuler un dé biaisé et comparer ses fréquences à un dé uniforme.|Afficher un histogramme qui évolue pendant les 36 tirages.|Comparer la moyenne et la dispersion de deux groupes de mesures.|Masquer le corrigé jusqu’à une première tentative locale.|Générer une feuille de notes anonymisée à partir des tests réussis.',
 'Pour les montages · affiner les modèles':'Simuler la chute de tension d’une pile sous charge.|Ajouter l’échauffement d’une résistance selon sa puissance nominale.|Différencier les seuils montants et descendants des entrées Schmitt.|Représenter la saturation et le courant de blocage du moteur CC.|Limiter la vitesse du servo selon la charge mécanique.|Simuler la dérive de l’horloge DS1307 en ppm.|Régler le temps de conversion du DS18B20 selon sa résolution.|Faire varier la réponse du MQ-2 avec le préchauffage.|Ajouter le bruit et la tare persistante des cellules de pesée.|Calculer la luminosité cumulée et la consommation d’un ruban complet.',
 'Pour le code · aller au-delà des exemples':'Charger un firmware AVR compilé localement et tester son vecteur de reset.|Émuler les interruptions sur fronts RISING et FALLING.|Détecter une routine d’interruption trop longue.|Tester le débordement de millis sans attendre 49 jours.|Exécuter des tâches coopératives MicroPython avec uasyncio.|Émuler les fichiers boot.py et main.py dans leur ordre de démarrage.|Sauvegarder et relire une image EEPROM par projet.|Simuler un redémarrage par chien de garde et en afficher la cause.|Comparer deux programmes sur les mêmes entrées horodatées.|Mesurer le temps passé dans chaque fonction du programme.',
 'Pour l’atelier · réduire les erreurs de manipulation':'Bloquer un coude pendant le déplacement d’une carte.|Espacer automatiquement les fils parallèles d’un bus.|Changer la face de la carte pour lire les marquages au verso.|Afficher une règle en millimètres avec un pas de 2,54 mm.|Aligner plusieurs LED sur une rangée de trous en une commande.|Permettre le déplacement fin au clavier par pas d’un dixième de grille.|Offrir une loupe qui suit la pointe de la sonde.|Proposer une lecture audio des étiquettes et valeurs des broches.|Imprimer les étiquettes des câbles à coller sur un montage réel.|Afficher les commandes du simulateur sur un deuxième écran.'
}
const follow={}
for(const [level,title] of [['Simplifié','modèles · vérifier les protocoles et bibliothèques'],['Local','profils locaux · étendre les tests des modules personnalisés'],['Structure','objets · vérifier les paramètres et le comportement']]){
 const own=results.filter(r=>r.level===level)
 follow[own.length+' '+title]=own.map(r=>r.name+' · '+r.result).join('|')
}
follow['Interfaces virtuelles · vérifier les futurs profils physiques']=results.filter(r=>['Virtuel','Interface'].includes(r.level)).map(r=>r.name+' · '+r.result).join('|')
const roadmapDetails=[
 "Atelier → Deux essais ou programmes → Série. Ignore les heures en début de ligne.",
 "Atelier → Deux essais ou programmes → VCD. Compare les transitions des voies de 1 bit.",
 "Tests → node tests/outils.cjs. Vérifie 588 retours de masse après rotation et réimport.",
 "Atelier → Deux essais ou programmes → diagrammes. Conserve les mêmes identifiants de pièces.",
 "Vérification du circuit. Recherche les conflits d’adresses I²C connues sur le bus.",
 "Vérification du circuit. Repère les connexions multiples sur un même trou.",
 "Survole une broche et vérifie le circuit. Les tolérances restent estimées par famille.",
 "Échange Wokwi. Suggestions de versions pour DHT, NeoPixel, LiquidCrystal I2C et Servo selon les inclusions. Compatibilité binaire non vérifiée.",
 "Ajoute une annotation, puis passe en vue Schéma pour la retrouver.",
 "Atelier → Archiver un échec. Exporte sources, montage et diagnostic dans un ZIP. Relis le contenu avant de le partager.",
 "Atelier → Blocs et temps par fonction. Les appels reconnus apparaissent sous forme de blocs en lecture seule.",
 "Dans les blocs, clique sur un appel ou utilise Pas à pas pour suivre la ligne.",
 "Exemples Uno → Quiz. Associe les huit lignes du clignotement.",
 "Atelier → Paramètres physiques avancés → Verrouiller les valeurs des résistances. Ce verrou local reste réversible.",
 "Atelier → Variante aléatoire du bouton Uno. Tire au sort les entrées et sorties de cet exemple.",
 "Exemples Uno → Statistiques des dés. Modifie le biais et compare aux tirages uniformes.",
 "Exemples Uno → Statistiques des dés. Observe les fréquences lors des 36 tirages.",
 "Exemples Uno → Statistiques des dés. Consulte la moyenne et l’écart type des deux séries.",
 "Exemples Uno → Quiz. La correction apparaît après une première tentative locale.",
 "Atelier → Exporter les notes anonymes des tests, ou CSV du quiz. Aucune identité requise.",
 "Paramètres physiques → Résistance interne de la pile. L’estimation porte sur une alimentation commune.",
 "Paramètres physiques → Puissance de la résistance. Consulte l’estimation de température et de surcharge.",
 "Paramètres physiques → Seuils Schmitt. Seuil haut à 68 % et seuil bas à 32 % de la tension logique.",
 "Paramètres physiques → Charge et courant de blocage. Le moteur CC utilise un modèle de courant simplifié.",
 "Paramètres physiques → Charge. La vitesse de rotation du servo varie selon cette valeur.",
 "Paramètres physiques → Dérive DS1307. Ajuste le décalage en parties par million.",
 "Paramètres physiques → Résolution DS18B20. Choisis de 9 à 12 bits pour le délai de conversion.",
 "Paramètres physiques → Préchauffage MQ-2. Règle la durée simulée en secondes.",
 "Paramètres physiques → Tare et bruit. Les réglages des cellules sont enregistrés avec le projet.",
 "Paramètres physiques → Mesures. La trame RVB sert à estimer le courant, à raison de 20 mA par canal à pleine intensité.",
 "Atelier → Exécuter un firmware AVR. Charge une image HEX pour l’Uno ou le Nano à ATmega328P. Le menu EEPROM permet aussi d’examiner un saut RJMP ou JMP. Jeu d’instructions et périphériques partiels.",
 "Code Arduino → attachInterrupt(digitalPinToInterrupt(4), tick, RISING). RISING, FALLING et CHANGE sont échantillonnés entre instructions.",
 "Code Arduino → Interruption. Le temps simulé signale les traitements longs incluant des délais. Aucun comptage des cycles CPU.",
 "Paramètres physiques → Débordement de millis. Le compteur passe par zéro après une seconde.",
 "MicroPython → uasyncio. Sous-ensemble de tâches sans arguments, boucle while True, create_task et attente sleep ou sleep_ms. Aucun ordonnanceur complet.",
 "MicroPython → Crée boot.py à côté de main.py. Le démarrage exécute les deux à la suite.",
 "Atelier → EEPROM et vecteur RESET. Lis et écris une image de 1 024 octets avec EEPROM.read, write ou update.",
 "Code Arduino → wdt_enable(100) fixe un délai en ms. Essaie wdt_reset et wdt_disable et consulte la série.",
 "Atelier → Deux essais ou programmes → Programmes. Rejoue des entrées horodatées sur deux programmes Arduino simples, sur 2 s par pas de 10 ms.",
 "Atelier → Blocs et temps par fonction. Le profilage cumule le temps simulé des fonctions utilisateur, essentiellement les attentes.",
 "Gérer les fils → Conserver les coudes. Fige les points intermédiaires du fil pendant le rangement.",
 "Atelier → Outils de précision → Espacer les faisceaux. Ajuste l’écart entre les trajets.",
 "Atelier → Outils de précision → Vue de dessous. Affiche le brochage en miroir pour repérer les soudures.",
 "Atelier → Outils de précision → Règle. L’échelle de 2,54 mm se rapporte à la plaque, les cartes ont des échelles graphiques différentes.",
 "Atelier → Outils de précision → Aligner les LED. Utilise les emplacements libres de la rangée J de la plaque.",
 "Sélectionne un composant, puis utilise Alt et une flèche pour avancer d’un dixième de grille.",
 "Atelier → Outils de précision → Loupe. Déplace la souris sur la zone à examiner.",
 "Atelier → Outils de précision → Lecture audio. Dépend des voix disponibles dans le navigateur.",
 "Atelier → Outils de précision → Étiquettes. Autorise la fenêtre d’impression pour les câbles.",
 "Atelier → Commandes sur un deuxième écran. Déplace la fenêtre de commande sur le moniteur choisi."
]
const sets=[missing,improvements,follow]
const storage='ocs-roadmap-5'
let done=new Set()
try{done=new Set(JSON.parse(localStorage.getItem(storage))||[])}catch{}
const clean=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
function render(){
 const list=get('todo'),which=get('group').selectedIndex
 list.replaceChildren()
 let n=0,visible=0,checked=0
 for(const [section,items] of Object.entries(sets[which])){
  const group=document.createElement('section'),h=document.createElement('h2')
  h.textContent=section;group.append(h)
  for(const label of items.split('|')){
   const id=which+'-'+(++n),row=document.createElement('label'),box=document.createElement('input')
   box.type='checkbox';box.checked=done.has(id)
   if(box.checked)checked++
   if(get('hide').checked&&box.checked||!clean(section+' '+label+' '+(which===1?roadmapDetails[n-1]:'')).includes(clean(get('filter').value)))continue
   visible++
   const text=document.createElement('span')
   text.textContent=(which===1?n+'. ':'')+label
   if(which===1){
    const hint=document.createElement('small')
    hint.textContent=roadmapDetails[n-1]
    text.append(hint)
   }
   row.append(box,text);group.append(row)
   box.onchange=()=>{
    if(box.checked)done.add(id);else done.delete(id)
    try{localStorage.setItem(storage,JSON.stringify([...done]))}catch{get('progress').textContent='Stockage indisponible. Exporte ta liste.';return}
    if(get('hide').checked)render()
    else{checked+=box.checked?1:-1;statusLine()}
   }
  }
  if(group.children.length>1)list.append(group)
 }
 function statusLine(){get('progress').textContent=visible+' éléments affichés · '+checked+' sur '+n+' cochés dans cette liste'}
 statusLine()
}
for(const key of ['group','filter','hide'])get(key).oninput=render
get('group').onchange=()=>{get('filter').value='';render()}
get('exportList').onclick=()=>{
 const link=document.createElement('a'),index=get('group').selectedIndex
 let n=0,doc='# '+get('group').selectedOptions[0].textContent+'\n'
 for(const [section,items] of Object.entries(sets[index])){
  doc+='\n## '+section+'\n\n'
  for(const label of items.split('|'))doc+='- ['+(done.has(index+'-'+(++n))?'x':' ')+'] '+label+'\n'
 }
 link.href=URL.createObjectURL(new Blob([doc],{type:'text/markdown'}));link.download='liste-jaziracircuit.md';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
if(location.hash==='#idees')get('group').selectedIndex=1
render()
