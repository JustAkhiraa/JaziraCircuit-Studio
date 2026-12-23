// Projet de la galerie pour le Raspberry Pi 5 : interruption, I²C et PWM matérielle, trois rôles du contrôleur RP1.
const projectTilt=`// Lampe inclinée : plus le capteur penche, plus la LED éclaire. Le bouton allume et éteint.
// GPIO 17 : interruption. GPIO 2 et 3 : I2C1. GPIO 18 : PWM0, voie 2.
#include <Wire.h>

const int BOUTON = 17, LAMPE = 18, CAPTEUR = 0x68;
volatile bool allumee = true;
volatile unsigned long dernier = 0;

void basculer() {                      // Appelée par le RP1 à chaque appui
  if (millis() - dernier < 200) return;  // Ignore les rebonds
  dernier = millis();
  allumee = !allumee;
}

void setup() {
  Serial.begin(115200);
  pinMode(LAMPE, OUTPUT);
  pinMode(BOUTON, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(BOUTON), basculer, FALLING);
  Wire.begin();                        // SDA 2, SCL 3
  Wire.beginTransmission(CAPTEUR);
  Wire.write(0x6B);                    // Réveille le capteur
  Wire.write(0);
  if (Wire.endTransmission() != 0) Serial.println("Capteur absent : vérifie SDA et SCL");
}

int inclinaison() {                    // Accélération sur X, en millièmes de g
  Wire.beginTransmission(CAPTEUR);
  Wire.write(0x3B);
  Wire.endTransmission(false);
  Wire.requestFrom(CAPTEUR, 2);
  int haut = Wire.read(), bas = Wire.read();
  int brut = (haut << 8) | bas;
  if (brut > 32767) brut -= 65536;
  return brut * 1000L / 16384;
}

void loop() {
  int mg = inclinaison();
  int force = allumee ? map(constrain(abs(mg), 0, 1000), 0, 1000, 0, 255) : 0;
  analogWrite(LAMPE, force);
  Serial.print("Inclinaison ");
  Serial.print(mg);
  Serial.print(" mg, lampe ");
  Serial.println(force);
  delay(250);
}
`
const projectTiltPy=`# Lampe inclinée : plus le capteur penche, plus la LED éclaire. Le bouton allume et éteint.
# GPIO 17 : interruption. GPIO 2 et 3 : I2C1. GPIO 18 : PWM0, voie 2.
from machine import Pin, I2C, PWM
import time

CAPTEUR = 0x68
allumee = True
dernier = 0

def basculer(broche):
    global allumee, dernier
    if time.ticks_diff(time.ticks_ms(), dernier) < 200:
        return                    # Ignore les rebonds
    dernier = time.ticks_ms()
    allumee = not allumee

bouton = Pin(17, Pin.IN, Pin.PULL_UP)
bouton.irq(trigger=Pin.IRQ_FALLING, handler=basculer)
lampe = PWM(Pin(18), freq=1000)
bus = I2C(1, scl=Pin(3), sda=Pin(2))
bus.writeto_mem(CAPTEUR, 0x6B, b'\\x00')   # Réveille le capteur

def inclinaison():
    haut, bas = bus.readfrom_mem(CAPTEUR, 0x3B, 2)
    brut = haut << 8 | bas
    if brut > 32767:
        brut -= 65536
    return brut * 1000 // 16384   # Millièmes de g

while True:
    mg = inclinaison()
    force = min(abs(mg), 1000) * 65535 // 1000 if allumee else 0
    lampe.duty_u16(force)
    print('Inclinaison', mg, 'mg, lampe', force * 100 // 65535, '%')
    time.sleep_ms(250)
`
const projectParkingPy=`# Aide au stationnement avec gpiozero, la bibliothèque du Raspberry Pi.
# Change la distance du capteur pendant la simulation. Le bouton coupe le son.
# Le capteur répond en 5 V. Les deux résistances (330 et 470 ohms) ramènent ce signal
# à 2,9 V, car une broche du Raspberry Pi ne supporte que 3,3 V.
from gpiozero import LED, Buzzer, Button, DistanceSensor
from time import sleep

capteur = DistanceSensor(echo=24, trigger=23, max_distance=2)
verte = LED(17)
rouge = LED(27)
buzzer = Buzzer(18)
bouton = Button(22)
son = True

def couper():
    global son
    son = not son
    print('Son activé' if son else 'Son coupé')

bouton.when_pressed = couper

while True:
    cm = capteur.distance * 100
    print('Distance', round(cm), 'cm')
    if cm > 100:                 # Rien de proche
        verte.on()
        rouge.off()
        buzzer.off()
        sleep(0.5)
    else:
        verte.off()
        rouge.on()
        if son:
            buzzer.beep(0.05, 0.05, n=1)
        sleep(0.1 + cm / 200)    # Plus l'obstacle est près, plus ça sonne vite.
`
const projectParking=`// Aide au stationnement. Change la distance du capteur pendant la simulation. Le bouton coupe le son.
// Le capteur répond en 5 V. Les deux résistances (330 et 470 ohms) ramènent ce signal à 2,9 V,
// car une broche du Raspberry Pi ne supporte que 3,3 V.
const int DECLENCHE = 23, ECHO = 24, VERTE = 17, ROUGE = 27, BUZZER = 18, BOUTON = 22;
volatile bool son = true;
volatile unsigned long dernier = 0;

void couper() {
  if (millis() - dernier < 200) return;
  dernier = millis();
  son = !son;
}

void setup() {
  Serial.begin(115200);
  pinMode(DECLENCHE, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(VERTE, OUTPUT);
  pinMode(ROUGE, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  pinMode(BOUTON, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(BOUTON), couper, FALLING);
}

float mesurer() {
  digitalWrite(DECLENCHE, HIGH);
  delayMicroseconds(10);
  digitalWrite(DECLENCHE, LOW);
  long duree = pulseIn(ECHO, HIGH, 30000);
  return duree == 0 ? 200 : duree * 0.01716;  // Aller et retour du son, en cm
}

void loop() {
  float cm = mesurer();
  bool proche = cm <= 100;
  Serial.print("Distance ");
  Serial.print(cm, 0);
  Serial.println(" cm");
  digitalWrite(VERTE, !proche);
  digitalWrite(ROUGE, proche);
  if (!proche) {
    delay(500);
    return;
  }
  if (son) {
    digitalWrite(BUZZER, HIGH);
    delay(50);
    digitalWrite(BUZZER, LOW);
  }
  delay(100 + cm * 5);
}
`
// Raspberry Pi 4 : un fil relie la sortie d'une liaison à sa propre entrée. Les octets doivent revenir pareils.
const projectLoopPy=`# Essai des liaisons SPI et série. Chaque sortie est reliée à sa propre entrée.
# SPI : MOSI (10) vers MISO (9). Série : TX (14) vers RX (15).
# LED verte : tout revient. LED rouge : un fil manque. Retire un fil pour voir.
import spidev
import serial
import time
from gpiozero import LED

verte = LED(17)
rouge = LED(27)
spi = spidev.SpiDev()
spi.open(0, 0)                      # /dev/spidev0.0
spi.max_speed_hz = 500000
port = serial.Serial("/dev/serial0", 9600, timeout=0.2)

def essai_spi():
    envoi = [0x00, 0xFF, 0xA5, 0x3C]
    recu = spi.xfer2(list(envoi))   # list() : xfer2 remplace la liste par la réponse
    print("SPI  ", envoi, "->", recu)
    return recu == envoi

def essai_serie():
    port.reset_input_buffer()
    port.write(b"bonjour\\n")
    recu = port.readline()
    print("Série", recu)
    return recu == b"bonjour\\n"

while True:
    bon_spi = essai_spi()
    bon_serie = essai_serie()
    if bon_spi and bon_serie:
        verte.on()
        rouge.off()
    else:
        verte.off()
        rouge.on()
    time.sleep(1)
`
const projectLoop=`// Essai des liaisons SPI et série. Chaque sortie est reliée à sa propre entrée.
// SPI : MOSI (10) vers MISO (9). Série : TX (14) vers RX (15).
// LED verte : tout revient. LED rouge : un fil manque. Retire un fil pour voir.
#include <SPI.h>

const int VERTE = 17, ROUGE = 27;

void setup() {
  Serial.begin(115200);
  Serial1.begin(9600);
  Serial1.setTimeout(200);
  SPI.begin();
  pinMode(VERTE, OUTPUT);
  pinMode(ROUGE, OUTPUT);
}

bool essaiSpi() {
  const byte envoi[4] = {0x00, 0xFF, 0xA5, 0x3C};
  bool bon = true;
  for (int i = 0; i < 4; i++) {
    byte recu = SPI.transfer(envoi[i]);
    if (recu != envoi[i]) bon = false;
  }
  Serial.println(bon ? "SPI : les octets reviennent" : "SPI : rien ne revient, regarde le fil 10 vers 9");
  return bon;
}

bool essaiSerie() {
  while (Serial1.available()) Serial1.read();
  Serial1.println("bonjour");
  String recu = Serial1.readStringUntil('\\n');
  recu.trim();
  bool bon = recu == "bonjour";
  Serial.println(bon ? "Serie : le texte revient" : "Serie : rien ne revient, regarde le fil 14 vers 15");
  return bon;
}

void loop() {
  bool bonSpi = essaiSpi();
  bool bonSerie = essaiSerie();
  digitalWrite(VERTE, bonSpi && bonSerie);
  digitalWrite(ROUGE, !(bonSpi && bonSerie));
  delay(1000);
}
`
const piProjects=[
 {id:'pi4-liaisons',name:'Raspberry Pi 4 · Essai des liaisons',level:1,lang:'Python (spidev, serial) et C++',make:()=>{
  const l=[mountLed('V',-30,17,'#4ade80'),mountLed('J',70,27,'#f3262c')]
  const d=boardMount('Essai des liaisons',projectLoop,projectLoopPy,l.flatMap(x=>x.parts),[...l.flatMap(x=>x.links),['J:K','V:K',1],['V:K','GND',1],[10,9,3],[14,15,4]],'pi4')
  return {...d,activeFile:'main.py'}}},
 {id:'pi5-distance',name:'Raspberry Pi 5 · Aide au stationnement',level:1,lang:'Python (gpiozero) et C++',make:()=>{
  const l=[mountLed('V',-30,17,'#4ade80'),mountLed('J',70,27,'#f3262c')]
  const d=boardMount('Aide au stationnement',projectParking,projectParkingPy,[...l.flatMap(x=>x.parts),{id:'U',type:'sonar',x:230,y:-330,distance:150},{id:'E1',type:'res',x:330,y:-130,value:330},{id:'E2',type:'res',x:470,y:-130,value:470},{id:'Z',type:'buzz',x:-190,y:-150},{id:'B',type:'button',rowContacts:true,x:150,y:380}],
   [...l.flatMap(x=>x.links),['J:K','V:K',1],['V:K','GND',1],['B:1','GND',1],['B:4',22,4],['U:TRIG',23,2],['U:ECHO','E1:1',3],['E1:2',24,3],['E2:1','E1:2',3],['E2:2','GND',1],['U:VCC','5V',0],['U:GND','GND',1],['Z:SIG',18,5],['Z:GND','GND',1]],'pi5')
  return {...d,activeFile:'main.py'}}},
 {id:'pi5-lampe',name:'Raspberry Pi 5 · Lampe inclinée',level:1,lang:'C++ et MicroPython',make:()=>{
  const l=mountLed('D',70,18,'#facc15')
  return boardMount('Lampe inclinée',projectTilt,projectTiltPy,[...l.parts,{id:'M',type:'imu',x:260,y:-230,value:.5},{id:'B',type:'button',rowContacts:true,x:-120,y:-150}],
   [...l.links,['D:K','GND',1],['B:1','GND',1],['B:4',17,4],['M:SDA',2,2],['M:SCL',3,3],['M:VCC','3V3',0],['M:GND','GND',1]],'pi5')}}
]
