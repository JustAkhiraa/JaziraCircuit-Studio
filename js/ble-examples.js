// Exemples de Bluetooth LE (point 48) : lampe commandée au téléphone, deux cartes, capteur cardiaque.
const bleSketchLamp=`// Lampe commandée en Bluetooth. Ouvre Atelier, « Bluetooth et téléphone virtuel ».
// Écris 1 ou 0 dans « Lampe » pour l'allumer ou l'éteindre. Le bouton la change aussi.
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2901.h>
#include <BLE2902.h>

#define SERVICE_LAMPE "7b1c2000-5a3e-4c1d-9f20-8d5a0c1e0001"
#define ETAT_LAMPE    "7b1c2001-5a3e-4c1d-9f20-8d5a0c1e0001"

const int LED = 4;
const int BOUTON = 18;
BLECharacteristic *etat = nullptr;
bool allumee = false;
int avant = HIGH;

void regler(bool marche) {
  allumee = marche;
  digitalWrite(LED, allumee);
  etat->setValue(allumee ? "1" : "0");
  etat->notify();  // Le téléphone abonné voit le changement.
  Serial.println(allumee ? "Lampe allumée" : "Lampe éteinte");
}

class Liaison : public BLEServerCallbacks {
  void onConnect(BLEServer *serveur) {
    Serial.println("Téléphone relié");
  }
  void onDisconnect(BLEServer *serveur) {
    Serial.println("Téléphone parti");
    BLEDevice::startAdvertising();  // Sans cette ligne, plus personne ne trouve la carte.
  }
};

class Ordre : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *c) {
    String recu = c->getValue();
    regler(recu == "1");
  }
};

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  pinMode(BOUTON, INPUT_PULLUP);

  BLEDevice::init("Lampe atelier");
  BLEServer *serveur = BLEDevice::createServer();
  serveur->setCallbacks(new Liaison());

  BLEService *service = serveur->createService(SERVICE_LAMPE);
  etat = service->createCharacteristic(ETAT_LAMPE,
    BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_NOTIFY);
  etat->addDescriptor(new BLE2902());  // Permet au téléphone de s'abonner.
  BLE2901 *nom = new BLE2901();        // Nom affiché par le téléphone.
  nom->setDescription("Lampe");
  etat->addDescriptor(nom);
  etat->setCallbacks(new Ordre());
  etat->setValue("0");
  service->start();

  BLEDevice::getAdvertising()->addServiceUUID(SERVICE_LAMPE);
  BLEDevice::startAdvertising();
  Serial.println("La lampe s'annonce");
}

void loop() {
  int bouton = digitalRead(BOUTON);
  if (bouton != avant) {
    avant = bouton;
    if (bouton == LOW) regler(!allumee);
  }
  delay(20);
}
`
const blePythonLamp=`# Lampe commandée en Bluetooth, en MicroPython.
# Écris 1 ou 0 depuis le téléphone virtuel. Le bouton change aussi la lampe.
import bluetooth
from machine import Pin
from time import sleep_ms

SERVICE = bluetooth.UUID("7b1c2000-5a3e-4c1d-9f20-8d5a0c1e0001")
ETAT = bluetooth.UUID("7b1c2001-5a3e-4c1d-9f20-8d5a0c1e0001")
NOM = b"Lampe atelier"

led = Pin(4, Pin.OUT)
bouton = Pin(18, Pin.IN, Pin.PULL_UP)
ble = bluetooth.BLE()
ble.active(True)

droits = bluetooth.FLAG_READ | bluetooth.FLAG_WRITE | bluetooth.FLAG_NOTIFY
((etat,),) = ble.gatts_register_services(((SERVICE, ((ETAT, droits),)),))

def annoncer():
    donnees = b"\\x02\\x01\\x06" + bytes([len(NOM) + 1, 9]) + NOM
    ble.gap_advertise(100000, adv_data=donnees)

def regler(marche):
    led.value(marche)
    ble.gatts_write(etat, b"1" if marche else b"0", True)  # True : prévient les abonnés.
    print("Lampe allumée" if marche else "Lampe éteinte")

def evenement(numero, donnees):
    if numero == 1:
        print("Téléphone relié")
    elif numero == 2:
        print("Téléphone parti")
        annoncer()
    elif numero == 3:
        regler(ble.gatts_read(etat) == b"1")

ble.irq(evenement)
ble.gatts_write(etat, b"0")
annoncer()
print("La lampe s'annonce")

avant = 1
while True:
    b = bouton.value()
    if b != avant:
        avant = b
        if b == 0:
            regler(not led.value())
    sleep_ms(20)
`
const bleSketchButton=`// Carte 1 : elle s'annonce et envoie l'état de son bouton.
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLE2902.h>

#define SERVICE_BOUTON "7b1c3000-5a3e-4c1d-9f20-8d5a0c1e0001"
#define ETAT_BOUTON    "7b1c3001-5a3e-4c1d-9f20-8d5a0c1e0001"

const int LED = 4;
const int BOUTON = 18;
BLECharacteristic *etat;
int avant = HIGH;

class Liaison : public BLEServerCallbacks {
  void onConnect(BLEServer *serveur) { digitalWrite(LED, HIGH); }  // La LED montre la liaison.
  void onDisconnect(BLEServer *serveur) {
    digitalWrite(LED, LOW);
    BLEDevice::startAdvertising();
  }
};

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  pinMode(BOUTON, INPUT_PULLUP);
  BLEDevice::init("Bouton");
  BLEServer *serveur = BLEDevice::createServer();
  serveur->setCallbacks(new Liaison());
  BLEService *service = serveur->createService(SERVICE_BOUTON);
  etat = service->createCharacteristic(ETAT_BOUTON, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  etat->addDescriptor(new BLE2902());
  etat->setValue("0");
  service->start();
  BLEDevice::getAdvertising()->addServiceUUID(SERVICE_BOUTON);
  BLEDevice::startAdvertising();
}

void loop() {
  int bouton = digitalRead(BOUTON);
  if (bouton != avant) {
    avant = bouton;
    etat->setValue(bouton == LOW ? "1" : "0");
    etat->notify();
    Serial.println(bouton == LOW ? "Appuyé" : "Relâché");
  }
  delay(20);
}
`
const bleSketchFollow=`// Carte 2 : elle cherche la carte « Bouton », s'y relie et allume sa LED.
#include <BLEDevice.h>

BLEUUID SERVICE_BOUTON("7b1c3000-5a3e-4c1d-9f20-8d5a0c1e0001");
BLEUUID ETAT_BOUTON("7b1c3001-5a3e-4c1d-9f20-8d5a0c1e0001");

const int LED = 4;
BLEAdvertisedDevice *trouvee = nullptr;
BLEClient *client;

// Appelée à chaque notification de la carte 1.
void recu(BLERemoteCharacteristic *c, uint8_t *octets, size_t taille, bool notification) {
  digitalWrite(LED, octets[0] == '1');
  Serial.println(octets[0] == '1' ? "Bouton appuyé" : "Bouton relâché");
}

class Annonces : public BLEAdvertisedDeviceCallbacks {
  void onResult(BLEAdvertisedDevice appareil) {
    if (appareil.isAdvertisingService(SERVICE_BOUTON)) {
      BLEDevice::getScan()->stop();
      trouvee = new BLEAdvertisedDevice(appareil);  // La connexion se fait dans loop().
    }
  }
};

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  BLEDevice::init("");
  client = BLEDevice::createClient();
  BLEDevice::getScan()->setAdvertisedDeviceCallbacks(new Annonces());
}

void loop() {
  if (client->isConnected()) {
    delay(100);
    return;
  }
  digitalWrite(LED, LOW);
  trouvee = nullptr;
  Serial.println("Je cherche la carte Bouton");
  BLEDevice::getScan()->start(3);
  if (trouvee == nullptr || !client->connect(trouvee)) return;
  BLERemoteService *service = client->getService(SERVICE_BOUTON);
  if (service == nullptr) return;
  service->getCharacteristic(ETAT_BOUTON)->registerForNotify(recu);
  Serial.println("Reliée");
}
`
const bleSketchHeart=`// Lit une ceinture cardio Bluetooth et affiche le pouls. La ceinture est un objet voisin fictif du studio.
#include <BLEDevice.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

Adafruit_SSD1306 ecran(128, 64, &Wire, -1);
BLEUUID CARDIO((uint16_t)0x180D);  // Identifiants publics, les mêmes sur toutes les ceintures.
BLEUUID MESURE((uint16_t)0x2A37);
volatile int pouls = 0;
int montre = -1;
BLEClient *client;

void recu(BLERemoteCharacteristic *c, uint8_t *octets, size_t taille, bool notification) {
  // Premier octet : réglages. Son bit 0 dit si le pouls tient sur un ou deux octets.
  pouls = (octets[0] & 1) ? octets[1] | (octets[2] << 8) : octets[1];
}

void message(const char *texte) {
  ecran.clearDisplay();
  ecran.setTextSize(1);
  ecran.setCursor(0, 0);
  ecran.println(texte);
  ecran.display();
  Serial.println(texte);
}

void setup() {
  Serial.begin(115200);
  ecran.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  ecran.setTextColor(SSD1306_WHITE);
  BLEDevice::init("");
  client = BLEDevice::createClient();
}

bool relier() {
  message("Je cherche...");
  BLEScan *recherche = BLEDevice::getScan();
  recherche->setActiveScan(true);  // Demande aussi le nom.
  BLEScanResults *vus = recherche->start(2);
  for (int i = 0; i < vus->getCount(); i++) {
    BLEAdvertisedDevice appareil = vus->getDevice(i);
    if (!appareil.isAdvertisingService(CARDIO)) continue;
    message(appareil.getName().c_str());
    if (!client->connect(&appareil)) return false;
    client->getService(CARDIO)->getCharacteristic(MESURE)->registerForNotify(recu);
    return true;
  }
  return false;
}

void loop() {
  if (!client->isConnected() && !relier()) {
    message("Aucune ceinture");
    delay(1000);
    return;
  }
  if (pouls != montre && pouls > 0) {
    montre = pouls;
    ecran.clearDisplay();
    ecran.setTextSize(1);
    ecran.setCursor(0, 0);
    ecran.println("Pouls par minute");
    ecran.setTextSize(3);
    ecran.setCursor(0, 24);
    ecran.println(montre);
    ecran.display();
    Serial.println(montre);
  }
  delay(100);
}
`
const bleExamples=[
 {id:'ble-lampe',name:'ESP32 · Lampe Bluetooth et téléphone',level:1,lang:'C++ et MicroPython',make:()=>netExample('Lampe Bluetooth',bleSketchLamp,{python:blePythonLamp,ap:false})},
 {id:'ble-deux',name:'Deux ESP32 · Bouton et lampe en Bluetooth',level:2,lang:'C++',make:()=>netExample('Deux cartes en Bluetooth',bleSketchButton,{second:bleSketchFollow,ap:false})},
 {id:'ble-coeur',name:'ESP32 · Ceinture cardio Bluetooth',level:2,lang:'C++',make:()=>{const d=netClockExample();return {...d,name:'Ceinture cardio Bluetooth',parts:d.parts.filter(p=>p.type!=='wifi'),files:{'sketch.ino':bleSketchHeart,'main.py':pyExample},lab:{net:{ble:['coeur']}}}}}]
