// Signal attendu de chaque montage comparé (point 90), déduit du schéma et des fiches, sans regarder aucun simulateur.
// « value » : valeur que la théorie donne. Sans elle, la fiche ne permet pas de conclure et seul le relevé compte.
const wokwiReadingDate='2026-12-18',wokwiEdition='Wokwi Web, version gratuite. Le site ne publie pas de numéro de version.'
const truthPairs=[[0,0],[0,1],[1,0],[1,1]],truthTable=f=>truthPairs.map(([a,b])=>+f(a,b)).join('')
const truthSteps='D2 et D3 prennent les valeurs 00, 01, 10, 11.'
const expectedSignals={
 and2:[truthTable((a,b)=>a&b),'Sortie à 1 seulement si D2 et D3 valent 1. '+truthSteps],or2:[truthTable((a,b)=>a|b),'Sortie à 1 si D2 ou D3 vaut 1. '+truthSteps],xor2:[truthTable((a,b)=>a^b),'Sortie à 1 si D2 et D3 sont différents. '+truthSteps],
 nand2:[truthTable((a,b)=>!(a&b)),'Inverse de la porte ET. '+truthSteps],nor2:[truthTable((a,b)=>!(a|b)),'Inverse de la porte OU. '+truthSteps],xnor2:[truthTable((a,b)=>a===b),'Sortie à 1 si D2 et D3 sont égaux. '+truthSteps],
 inv:[truthTable(a=>!a),'Inverse de D2. '+truthSteps],mux:[truthTable((a,b)=>b?0:a),'D3 choisit l’entrée A (D2) ou l’entrée B (masse). '+truthSteps],
 dff:['0001','Q copie D2 à chaque front montant de D3 : 0, puis 1 au dernier front.'],dfr:['0001','Comme la bascule D, remise à zéro inactive.'],
 dfsr:['01010111','Après une remise à zéro, Q (D4) copie D2 au front montant de D3. D5 reste à 1 par son rappel.'],
 motion:['0000','Aucun mouvement : sortie à 0.'],sonar:['0000','Aucune mesure demandée au bon rythme : ECHO reste à 0.'],dht:['1111','Bus au repos : ligne tenue à 1.'],ds:['1111','Bus au repos : ligne tenue à 1.'],ir:['1111','Aucun signal reçu : sortie à 1.'],encoder:['1111','Axe immobile, contact ouvert : ligne à 1.'],
 toggle:['0000','Curseur côté masse : la borne 2 vaut 0.'],dip:['1111','Interrupteurs ouverts : le rappel tient D4 à 1.'],
 res:['0011','D4 suit D2 à travers 220 Ω. Avec le rappel interne d’environ 35 kΩ, une sortie à 0 V donne 5 × 220 / 35 220 = 0,03 V, donc 0.'],
 supply:['1111','D4 est relié au plus.'],ground:['0000','D4 est relié à la masse.'],junction:['0011','D4 suit D2 par la jonction.'],
 load5:[null,'DOUT descend quand une mesure est prête. L’instant dépend du modèle.'],load50:[null,'DOUT descend quand une mesure est prête. L’instant dépend du modèle.'],
 shiftIn:['01011010','D4 lit Q7 et D5 lit Q7 inversé : toujours opposés. Après deux coups d’horloge, l’entrée D7 est sortie.'],
 pot:['512','Curseur au milieu : 1023 / 2, arrondi à 512.'],slider:['512','Curseur au milieu : 1023 / 2, arrondi à 512.'],stick:['512','Manche au centre : 1023 / 2, arrondi à 512.'],ntc:['512','À 25 °C, la thermistance vaut 10 kΩ comme la résistance fixe : la moitié de la tension.'],
 ldr:['250','À 500 lux : 50 kΩ × (10 / 500)^0,7 = 3 233 Ω. Pont avec 10 kΩ : 1023 × 3 233 / 13 233 = 250.'],gas:[null,'À 400 ppm, la courbe du module n’est pas publiée. Le modèle suit le relevé.'],
 button:['01010101','Contact 1 relié à la masse : D4 vaut 0. Contact 2 ouvert : D5 vaut 1.'],smallButton:['01010101','Contact 1 relié à la masse : D4 vaut 0. Contact 2 ouvert : D5 vaut 1.'],
 relay:['01011010','Au repos, NC (D4) touche la masse. Bobine alimentée, c’est NO (D5).'],dualRelay:['01011010','Au repos, NC (D4) touche la masse. Bobine alimentée, c’est NO (D5).'],keypad:['11111111','Aucune touche : les colonnes restent à 1.'],
 full:['01011111','D4 est sur la même demi-rangée que D2 et le suit. D5 est de l’autre côté du canal et reste à 1.'],half:['01011111','D4 est sur la même demi-rangée que D2 et le suit. D5 est de l’autre côté du canal et reste à 1.'],miniBB:['01011111','D4 est sur la même demi-rangée que D2 et le suit. D5 est de l’autre côté du canal et reste à 1.'],
 shiftOut:[null,'Les sorties sont indéterminées avant le premier front : la fiche ne fixe pas la première lecture.'],nlsf:[null,'Les sorties sont indéterminées avant le premier front : la fiche ne fixe pas la première lecture.'],driver:[null,'L’ordre des bobines dépend de la position de départ de la table de pas.'],
 mux16:['0/0/1023/1023','D2 choisit la voie I0 (masse) ou I1 (5 V).'],
 lcd:['39','Adresse 0x27 du circuit PCF8574.'],lcd20:['39','Adresse 0x27 du circuit PCF8574.'],oled:['60','Adresse 0x3C du SSD1306.'],grove:['60','Adresse 0x3C du SH1107.'],imu:['104','Adresse 0x68 du MPU6050, AD0 à la masse.'],rtc:['104','Adresse 0x68 du DS1307.'],baro:['119','Adresse 0x77 du BMP180.'],touch:['56','Adresse 0x38 du contrôleur tactile FT6206.'],
 led:['rouge','Courant direct : la LED rouge s’allume.'],rgb:['rouge','Cathode commune : seul le canal rouge est commandé.'],seven:['A','Cathode commune : seul le segment A est commandé.'],quad:['A','Cathode commune : seul le segment A est commandé.'],bar:['1','Seule la première LED est commandée.'],
 rfid:['146','Registre de version 0x37 du MFRC522, version 2.0 : 0x92, soit 146.'],servo:['diagonale','Impulsion à 45 degrés.'],buzz:['actif puis inactif','tone() dure 600 ms, puis s’arrête.'],bipolar:[null,'20 cycles demandés. Le premier pas dépend de la position de départ.'],twoAxis:[null,'L’angle dépend de la position de départ de chaque axe.'],
 sd:['90','Le caractère Z écrit puis relu vaut 90.'],lcdParallel:['OPEN 42','Texte envoyé par le programme.'],lcdWide:['OPEN 42','Texte envoyé par le programme.'],tm:['1234','Nombre envoyé par le programme.'],tmDP:['1234','Nombre envoyé par le programme.'],
 nokia:['bas noir','Les 252 premiers octets sont noirs. Sur ce module, ils s’affichent en bas.'],paper:['gauche noire','La première moitié de la mémoire est noire.'],tft:['bande bleue en haut','12 000 pixels 0xF800. Les couleurs sont inversées au démarrage du contrôleur : bleu.'],
 maxLed:['4 coins','Les lignes 1 et 8 reçoivent 129 : première et dernière LED.'],pixel:['rouge','Premier pixel mis au rouge.'],strip:['rouge','Premier pixel mis au rouge.'],ring:['rouge','Premier pixel mis au rouge.'],gridLed:['64 rouges','Les 64 pixels reçoivent du rouge.'],matrix:['64 rouges','Les 64 pixels reçoivent du rouge.'],meter:[null,'La consommation d’un pixel dépend de sa fabrication.'],
 caption:['Atelier','Texte écrit dans le diagramme.'],logoMark:['visible','Le repère est dessiné.'],wifi:['LINK=1\nLINK=0','Connexion au point d’accès, puis coupure demandée par le programme.'],
 remote:['2 réceptions','Deux touches, deux trames reçues.'],osc:['001100','Horloge à 1 Hz lue toutes les 250 ms.'],probe8:['8 échantillons','Deux états de départ, puis six changements.'],
 s31:['10','Un fil relie GPIO2 à GPIO4 : la lecture suit la sortie, 1 puis 0.'],c61:['10','Un fil relie GPIO2 à GPIO4 : la lecture suit la sortie, 1 puis 0.']
}
for(const [mode,text] of [['Boucle','Un fil relie deux broches : la lecture suit la sortie, 1 puis 0.'],['Boucle LED','La LED verte ne s’allume que si la lecture suit la sortie, 1 puis 0.']])expectedSignals['mode '+mode]=[mode==='Boucle'?'10':'vert',text]
const expectedOf=(id,mode)=>{const e=expectedSignals[id]||expectedSignals['mode '+mode];return e?{value:e[0],text:e[1]}:null}
// Différences connues et expliquées. « who » : le simulateur qui s'écarte du signal attendu.
const knownGaps={
 res:{who:'Wokwi',why:'Le rappel interne de Wokwi l’emporte sur la résistance de 220 Ω : D4 reste à 1. Relevé refait le 21 décembre 2026. Le studio calcule le pont des deux résistances.'},
 wifi:{who:'Wokwi',why:'Ce point d’accès personnalisé demande une offre payante : aucune mesure possible. Le réseau ouvert, lui, est comparé ligne par ligne.'}
}
