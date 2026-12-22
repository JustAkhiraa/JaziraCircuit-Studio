// Petits projets ESP32 complets : feu piéton, variateur, alarme, coffre à badge, compteur de passages. Créations du studio.
const projectCrossing=`// Feu piéton : la demande au bouton est gardée, puis le feu change sans jamais bloquer le programme.
const int ROUGE = 25, JAUNE = 26, VERT = 27;        // Voitures
const int PIETON_ROUGE = 32, PIETON_VERT = 33;
const int BOUTON = 18;

enum Etat { VOITURES, ATTENTION, SECURITE, PIETONS, DEGAGEMENT };
Etat etat = VOITURES;
unsigned long depuis = 0;
bool demande = false;

void afficher(bool r, bool j, bool v, bool pietonVert) {
  digitalWrite(ROUGE, r);
  digitalWrite(JAUNE, j);
  digitalWrite(VERT, v);
  digitalWrite(PIETON_VERT, pietonVert);
  digitalWrite(PIETON_ROUGE, !pietonVert);
}

void passer(Etat suivant, const char* nom) {
  etat = suivant;
  depuis = millis();
  Serial.println(nom);
}

void setup() {
  Serial.begin(115200);
  for (int broche : {ROUGE, JAUNE, VERT, PIETON_ROUGE, PIETON_VERT}) pinMode(broche, OUTPUT);
  pinMode(BOUTON, INPUT_PULLUP);
  afficher(0, 0, 1, 0);
}

void loop() {
  unsigned long duree = millis() - depuis;
  if (digitalRead(BOUTON) == LOW) demande = true;

  switch (etat) {
    case VOITURES:                       // Vert au moins 4 s, puis attend une demande
      afficher(0, 0, 1, 0);
      if (demande && duree >= 4000) passer(ATTENTION, "Jaune");
      break;
    case ATTENTION:
      afficher(0, 1, 0, 0);
      if (duree >= 2000) passer(SECURITE, "Rouge partout");
      break;
    case SECURITE:                       // Une seconde de marge avant les piétons
      afficher(1, 0, 0, 0);
      if (duree >= 1000) { demande = false; passer(PIETONS, "Piétons"); }
      break;
    case PIETONS:                        // Le vert clignote les deux dernières secondes
      afficher(1, 0, 0, duree < 4000 || (duree / 250) % 2 == 0);
      if (duree >= 6000) passer(DEGAGEMENT, "Fin du passage");
      break;
    case DEGAGEMENT:
      afficher(1, 0, 0, 0);
      if (duree >= 2000) passer(VOITURES, "Voitures");
      break;
  }
  delay(10);
}
`
const projectCrossingPy=`# Feu piéton : la demande au bouton est gardée, puis le feu change sans jamais bloquer le programme.
from machine import Pin
from time import sleep_ms, ticks_diff, ticks_ms

rouge, jaune, vert = [Pin(n, Pin.OUT) for n in (25, 26, 27)]   # Voitures
pieton_rouge, pieton_vert = Pin(32, Pin.OUT), Pin(33, Pin.OUT)
bouton = Pin(18, Pin.IN, Pin.PULL_UP)

# Nom : rouge, jaune, vert, piéton vert, durée minimale en ms, étape suivante
ETAPES = {
    'Voitures': (0, 0, 1, 0, 4000, 'Jaune'),
    'Jaune': (0, 1, 0, 0, 2000, 'Rouge partout'),
    'Rouge partout': (1, 0, 0, 0, 1000, 'Piétons'),
    'Piétons': (1, 0, 0, 1, 6000, 'Fin du passage'),
    'Fin du passage': (1, 0, 0, 0, 2000, 'Voitures'),
}
etape, depuis, demande = 'Voitures', ticks_ms(), False

while True:
    duree = ticks_diff(ticks_ms(), depuis)
    if bouton.value() == 0:
        demande = True
    r, j, v, p, attente, suivante = ETAPES[etape]
    if etape == 'Piétons' and duree >= 4000:
        p = (duree // 250) % 2 == 0      # Clignote les deux dernières secondes
    rouge.value(r)
    jaune.value(j)
    vert.value(v)
    pieton_vert.value(p)
    pieton_rouge.value(not p)
    if duree >= attente and (etape != 'Voitures' or demande):
        if suivante == 'Piétons':
            demande = False
        etape, depuis = suivante, ticks_ms()
        print(etape)
    sleep_ms(10)
`
const projectDimmer=`// Variateur : le potentiomètre règle la lumière de la LED par largeur d'impulsion (PWM).
const int CURSEUR = 34;    // Entrée analogique, 0 à 4095
const int LED = 25;
int avant = -1;

void setup() {
  Serial.begin(115200);
  ledcAttach(LED, 5000, 8);  // 5 kHz, 256 niveaux
}

void loop() {
  int mesure = analogRead(CURSEUR);
  int niveau = map(mesure, 0, 4095, 0, 255);
  // L'œil voit surtout les faibles lumières : au carré, la montée paraît régulière.
  ledcWrite(LED, niveau * niveau / 255);

  int pourcent = map(mesure, 0, 4095, 0, 100);
  if (abs(pourcent - avant) >= 2) {
    avant = pourcent;
    Serial.printf("Curseur %d %%, tension %.2f V\\n", pourcent, mesure * 3.3 / 4095);
  }
  delay(20);
}
`
const projectDimmerPy=`# Variateur : le potentiomètre règle la lumière de la LED par largeur d'impulsion (PWM).
from machine import ADC, PWM, Pin
from time import sleep_ms

curseur = ADC(Pin(34), atten=ADC.ATTN_11DB)   # 0 à 65535
led = PWM(Pin(25), freq=5000)
avant = -10

while True:
    mesure = curseur.read_u16()
    # L'œil voit surtout les faibles lumières : au carré, la montée paraît régulière.
    led.duty_u16(mesure * mesure // 65535)
    pourcent = mesure * 100 // 65535
    if abs(pourcent - avant) >= 2:
        avant = pourcent
        print('Curseur', pourcent, '%')
    sleep_ms(20)
`
const projectAlarm=`// Alarme : le bouton arme et désarme. Un mouvement laisse cinq secondes pour désarmer, puis elle sonne.
const int DETECTEUR = 27;
const int BUZZER = 26;
const int LED = 25;
const int BOUTON = 18;

enum Etat { REPOS, SORTIE, VEILLE, ALERTE, SIRENE };
const char* noms[] = {"Désarmée", "Sors, elle s'arme", "Armée", "Mouvement !", "Sirène"};
Etat etat = REPOS;
unsigned long depuis = 0;
int avant = HIGH;

void passer(Etat suivant) {
  etat = suivant;
  depuis = millis();
  if (etat == REPOS || etat == VEILLE) noTone(BUZZER);
  Serial.println(noms[etat]);
}

void setup() {
  Serial.begin(115200);
  pinMode(DETECTEUR, INPUT);
  pinMode(BUZZER, OUTPUT);
  pinMode(LED, OUTPUT);
  pinMode(BOUTON, INPUT_PULLUP);
  passer(REPOS);
}

void loop() {
  unsigned long duree = millis() - depuis;
  int bouton = digitalRead(BOUTON);
  if (bouton == LOW && avant == HIGH) passer(etat == REPOS ? SORTIE : REPOS);
  avant = bouton;

  bool clignote = (millis() / 200) % 2;
  if (etat == SORTIE && duree >= 3000) passer(VEILLE);
  if (etat == VEILLE && digitalRead(DETECTEUR) == HIGH) passer(ALERTE);
  if (etat == ALERTE && duree >= 5000) passer(SIRENE);
  if (etat == SIRENE) tone(BUZZER, clignote ? 880 : 660);
  if (etat == SIRENE && duree >= 15000) passer(VEILLE);  // Se tait, mais reste armée

  digitalWrite(LED, etat == VEILLE || (etat != REPOS && clignote));
  delay(20);
}
`
const projectAlarmPy=`# Alarme : le bouton arme et désarme. Un mouvement laisse cinq secondes pour désarmer, puis elle sonne.
from machine import PWM, Pin
from time import sleep_ms, ticks_diff, ticks_ms

detecteur = Pin(27, Pin.IN)
buzzer = PWM(Pin(26), freq=880, duty_u16=0)
led = Pin(25, Pin.OUT)
bouton = Pin(18, Pin.IN, Pin.PULL_UP)
etat, depuis, avant = 'Désarmée', ticks_ms(), 1


def passer(suivant):
    global etat, depuis
    etat, depuis = suivant, ticks_ms()
    if etat != 'Sirène':
        buzzer.duty_u16(0)
    print(etat)


passer('Désarmée')
while True:
    duree = ticks_diff(ticks_ms(), depuis)
    appui = bouton.value()
    if appui == 0 and avant == 1:
        passer('Sortie' if etat == 'Désarmée' else 'Désarmée')
    avant = appui

    clignote = (ticks_ms() // 200) % 2
    if etat == 'Sortie' and duree >= 3000:
        passer('Armée')
    elif etat == 'Armée' and detecteur.value():
        passer('Mouvement !')
    elif etat == 'Mouvement !' and duree >= 5000:
        passer('Sirène')
    elif etat == 'Sirène':
        buzzer.freq(880 if clignote else 660)
        buzzer.duty_u16(32768)
        if duree >= 15000:
            passer('Armée')              # Se tait, mais reste armée
    led.value(etat == 'Armée' or (etat != 'Désarmée' and clignote))
    sleep_ms(20)
`
const projectSafe=`// Coffre à badge : un badge connu ouvre le verrou cinq secondes. Trois refus bloquent le lecteur dix secondes.
#include <SPI.h>
#include <MFRC522.h>
#include <ESP32Servo.h>

const int LECTEUR_SS = 5, LECTEUR_RST = 17;
const int VERROU = 13, ROUGE = 25, VERTE = 26;
const int FERME = 0, OUVERT = 90;

MFRC522 lecteur(LECTEUR_SS, LECTEUR_RST);
Servo verrou;

// Numéros inventés. Dans le studio, le badge A001 a le numéro 41 30 30 31.
const String autorises[] = {"41303031", "42303032"};
int refus = 0;

String numero() {
  String texte;
  for (byte i = 0; i < lecteur.uid.size; i++) {
    if (lecteur.uid.uidByte[i] < 0x10) texte += "0";
    texte += String(lecteur.uid.uidByte[i], HEX);
  }
  texte.toUpperCase();
  return texte;
}

bool connu(const String& badge) {
  for (const String& a : autorises) if (a == badge) return true;
  return false;
}

void setup() {
  Serial.begin(115200);
  pinMode(ROUGE, OUTPUT);
  pinMode(VERTE, OUTPUT);
  verrou.attach(VERROU);
  verrou.write(FERME);
  SPI.begin();
  lecteur.PCD_Init();
  lecteur.PCD_DumpVersionToSerial();
  Serial.println("Présente un badge");
}

void loop() {
  if (!lecteur.PICC_IsNewCardPresent() || !lecteur.PICC_ReadCardSerial()) return;
  String badge = numero();
  lecteur.PICC_HaltA();

  if (connu(badge)) {
    refus = 0;
    Serial.println(badge + " : ouvert");
    digitalWrite(VERTE, HIGH);
    verrou.write(OUVERT);
    delay(5000);
    verrou.write(FERME);
    digitalWrite(VERTE, LOW);
    Serial.println("Fermé");
    return;
  }

  refus++;
  Serial.println(badge + " : refusé, essai " + String(refus) + " sur 3");
  digitalWrite(ROUGE, HIGH);
  if (refus >= 3) {
    Serial.println("Bloqué dix secondes");
    delay(10000);
    refus = 0;
  } else {
    delay(1000);
  }
  digitalWrite(ROUGE, LOW);
}
`
const projectCounter=`// Compteur de passages : deux détecteurs à la suite donnent le sens. Dehors puis dedans : une entrée.
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

const int DEHORS = 26, DEDANS = 27;
const int BOUTON = 18;                 // Remise à zéro
const unsigned long LIMITE = 3000;     // Temps laissé entre les deux détecteurs
Adafruit_SSD1306 ecran(128, 64, &Wire, -1);

int presents = 0, entrees = 0;
int premier = 0;                       // Détecteur touché en premier, 0 si aucun
unsigned long depuis = 0;

void afficher() {
  ecran.clearDisplay();
  ecran.setTextColor(SSD1306_WHITE);
  ecran.setCursor(0, 0);
  ecran.setTextSize(1);
  ecran.println("Dans la salle");
  ecran.setTextSize(3);
  ecran.println(presents);
  ecran.setTextSize(1);
  ecran.print("Entrees : ");
  ecran.println(entrees);
  ecran.display();
  Serial.printf("Présents %d, entrées %d\\n", presents, entrees);
}

void setup() {
  Serial.begin(115200);
  pinMode(DEHORS, INPUT);
  pinMode(DEDANS, INPUT);
  pinMode(BOUTON, INPUT_PULLUP);
  ecran.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  afficher();
}

void loop() {
  bool a = digitalRead(DEHORS), b = digitalRead(DEDANS);

  if (premier == 0 && a != b) {        // Un seul détecteur voit quelqu'un
    premier = a ? DEHORS : DEDANS;
    depuis = millis();
  } else if (premier == DEHORS && b) { // Dehors, puis dedans
    presents++;
    entrees++;
    afficher();
    premier = -1;
  } else if (premier == DEDANS && a) { // Dedans, puis dehors
    if (presents > 0) presents--;
    afficher();
    premier = -1;
  }
  if (premier > 0 && millis() - depuis > LIMITE) premier = -1;  // Demi-tour
  if (premier == -1 && !a && !b) premier = 0;                  // Passage libre

  if (digitalRead(BOUTON) == LOW && (presents || entrees)) {
    presents = entrees = 0;
    afficher();
  }
  delay(20);
}
`
// Montage autour d'une carte, ESP32 par défaut. Une borne s'écrit par son numéro de GPIO ou par son nom : 25, '3V3', 'GND'.
function boardMount(name,sketch,python,list,links,type='esp'){
 const at=k=>'cpu:'+pins[type].find(p=>typeof k==='number'?p.num===k:p.label===k).id
 return {name,parts:[{id:'cpu',type,x:0,y:0,rot:0,active:true},...list.map(p=>({rot:0,...(p.type==='res'?{value:220}:p.type==='motion'?{value:0}:{}),...p}))],wires:links.map(([a,b,c=2])=>[typeof a==='number'||!String(a).includes(':')?at(a):a,typeof b==='number'||!String(b).includes(':')?at(b):b,c,[]]),files:{'sketch.ino':sketch,'main.py':python||'# Cet exemple est écrit en C++ : ouvre sketch.ino.\n'},activeFile:'sketch.ino'}
}
// LED au-dessus de la carte, avec sa résistance debout. Sa cathode est à gauche.
const mountLed=(id,x,gpio,color)=>({parts:[{id,type:'led',color,anodeRight:true,x,y:-170},{id:'R'+id,type:'res',x:x+16,y:-76,rot:90}],links:[[id+':A','R'+id+':1',0],['R'+id+':2',gpio,2]]})
const mountButton={part:{id:'B',type:'button',rowContacts:true,x:150,y:290},links:[['B:1','GND',1],['B:4',18,4]]}
const espProjects=[
 {id:'projet-feu',name:'ESP32 · Feu piéton',level:0,lang:'C++ et MicroPython',make:()=>{
  const l=[mountLed('V',-30,27,'#4ade80'),mountLed('J',70,26,'#facc15'),mountLed('R',170,25,'#f3262c'),mountLed('PV',300,33,'#4ade80'),mountLed('PR',400,32,'#f3262c')]
  return boardMount('Feu piéton',projectCrossing,projectCrossingPy,[...l.flatMap(x=>x.parts),mountButton.part],[...l.flatMap(x=>x.links),['PR:K','PV:K',1],['PV:K','R:K',1],['R:K','J:K',1],['J:K','V:K',1],['V:K','GND',1],...mountButton.links])}},
 {id:'projet-variateur',name:'ESP32 · Variateur de lumière',level:0,lang:'C++ et MicroPython',make:()=>{
  const l=mountLed('D',110,25,'#facc15')
  return boardMount('Variateur de lumière',projectDimmer,projectDimmerPy,[...l.parts,{id:'P',type:'pot',x:250,y:-190,value:50}],[...l.links,['D:K','GND',1],['P:SIG',34,2],['P:GND','GND',1],['P:VCC','3V3',0]])}},
 {id:'projet-alarme',name:'ESP32 · Alarme de porte',level:1,lang:'C++ et MicroPython',make:()=>{
  const l=mountLed('D',250,25,'#f3262c')
  return boardMount('Alarme de porte',projectAlarm,projectAlarmPy,[{id:'PIR',type:'motion',x:-150,y:-190},{id:'Z',type:'buzz',x:30,y:-190},...l.parts,mountButton.part],[...l.links,['D:K','GND',1],['PIR:OUT',27,2],['PIR:VCC','3V3',0],['PIR:GND','GND',1],['Z:SIG',26,4],['Z:GND','GND',1],...mountButton.links])}},
 {id:'projet-coffre',name:'ESP32 · Coffre à badge',level:1,lang:'C++',make:()=>{
  const l=[mountLed('V',60,26,'#4ade80'),mountLed('R',170,25,'#f3262c')]
  return boardMount('Coffre à badge',projectSafe,'',[...l.flatMap(x=>x.parts),{id:'S',type:'servo',x:-150,y:-190},{id:'L',type:'rfid',x:210,y:260,uid:'A001'}],[...l.flatMap(x=>x.links),['R:K','V:K',1],['V:K','GND',1],['S:SIG',13,2],['S:VCC','VIN',0],['S:GND','GND',1],['L:SDA',5,2],['L:SCK',18,4],['L:MOSI',23,5],['L:MISO',19,3],['L:RST',17,6],['L:GND','GND',1],['L:3V3','3V3',0]])}},
 {id:'projet-compteur',name:'ESP32 · Compteur de passages',level:1,lang:'C++',make:()=>
  boardMount('Compteur de passages',projectCounter,'',[{id:'DEHORS',type:'motion',note:'Dehors',x:150,y:-190},{id:'DEDANS',type:'motion',note:'Dedans',x:-30,y:-190},{id:'E',type:'oled',x:240,y:240},{...mountButton.part,x:60}],[['DEHORS:OUT',26,2],['DEDANS:OUT',27,4],['DEHORS:VCC','3V3',0],['DEDANS:VCC','3V3',0],['DEHORS:GND','GND',1],['DEDANS:GND','GND',1],['E:VCC','3V3',0],['E:GND','GND',1],['E:SDA',21,2],['E:SCL',22,4],...mountButton.links])}]
