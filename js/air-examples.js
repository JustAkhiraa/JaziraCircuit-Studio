// Exemples Zigbee et Thread (point 48) : deux cartes, une maison avec centrale, un thermomètre, une lampe et une sonde Thread.
const airHintEnd='// Sur une vraie carte, IDE Arduino, menu Outils : Zigbee mode « Zigbee ED (end device) »\n// et Partition Scheme « Zigbee 4MB with spiffs ».'
const airHintHub='// Sur une vraie carte, IDE Arduino, menu Outils : Zigbee mode « Zigbee ZCZR (coordinator/router) »\n// et Partition Scheme « Zigbee ZCZR 4MB with spiffs ».'
const airSketchSwitch=`// Interrupteur Zigbee. Cette carte crée le réseau : elle est le coordinateur.
// Appuie sur le bouton : l'ordre part vers la lampe reliée.
${airHintHub}
#include "Zigbee.h"

const int BOUTON = 18;
ZigbeeSwitch inter(5);  // 5 : numéro du point d'accès, au choix de 1 à 240.
int avant = HIGH;

void etatRecu(bool marche) {
  Serial.println(marche ? "La lampe est allumée" : "La lampe est éteinte");
}

void setup() {
  Serial.begin(115200);
  pinMode(BOUTON, INPUT_PULLUP);

  inter.setManufacturerAndModel("Atelier", "Interrupteur");
  inter.onLightStateChange(etatRecu);
  Zigbee.addEndpoint(&inter);

  Serial.println("Je crée le réseau...");
  Zigbee.setRebootOpenNetwork(180);  // Ouvert 180 s : la lampe peut entrer.
  if (!Zigbee.begin(ZIGBEE_COORDINATOR)) {
    Serial.println("Échec, je redémarre");
    ESP.restart();
  }
  Serial.println("J'attends une lampe...");
  while (!inter.bound()) {
    delay(100);
  }
  Serial.println("Lampe reliée");
}

void loop() {
  int bouton = digitalRead(BOUTON);
  if (bouton != avant) {
    avant = bouton;
    if (bouton == LOW) {
      inter.lightToggle();    // Allumée devient éteinte, et l'inverse.
      delay(50);
      inter.getLightState();  // La réponse arrive dans etatRecu().
    }
  }
  delay(20);
}
`
const airSketchLight=`// Lampe Zigbee. Elle cherche un réseau ouvert, puis obéit.
${airHintEnd}
#include "Zigbee.h"

const int LED = 22;
ZigbeeLight lampe(10);

void regler(bool marche) {  // Appelée à chaque ordre reçu.
  digitalWrite(LED, marche);
  Serial.println(marche ? "Lampe allumée" : "Lampe éteinte");
}

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);

  lampe.setManufacturerAndModel("Atelier", "Lampe");
  lampe.onLightChange(regler);
  Zigbee.addEndpoint(&lampe);

  if (!Zigbee.begin()) {  // Sans précision : simple objet du réseau.
    Serial.println("Échec, je redémarre");
    ESP.restart();
  }
  Serial.println("Je cherche un réseau...");
  while (!Zigbee.connected()) {
    delay(100);
  }
  Serial.println("Réseau rejoint");
}

void loop() {
  delay(50);
}
`
const airSketchHome=`// Lampe d'une maison Zigbee. Ouvre Atelier, « Zigbee et Thread » : la centrale peut l'allumer.
// Le bouton la change aussi, et la centrale voit le changement.
${airHintEnd}
#include "Zigbee.h"

const int LED = 22;
const int BOUTON = 18;
ZigbeeLight lampe(10);
int avant = HIGH;

void regler(bool marche) {
  digitalWrite(LED, marche);
  Serial.println(marche ? "Lampe allumée" : "Lampe éteinte");
}

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  pinMode(BOUTON, INPUT_PULLUP);

  lampe.setManufacturerAndModel("Atelier", "Lampe du jardin");
  lampe.onLightChange(regler);
  Zigbee.addEndpoint(&lampe);
  if (!Zigbee.begin()) ESP.restart();

  Serial.println("Je cherche la centrale...");
  while (!Zigbee.connected()) {
    delay(100);
  }
  Serial.println("Réseau rejoint");
}

void loop() {
  int bouton = digitalRead(BOUTON);
  if (bouton != avant) {
    avant = bouton;
    if (bouton == LOW) lampe.setLight(!lampe.getLightState());  // Appelle aussi regler().
  }
  delay(20);
}
`
const airSketchTemp=`// Thermomètre Zigbee : la centrale reçoit la température et l'humidité.
// Change la température du capteur, puis regarde Atelier, « Zigbee et Thread ».
${airHintEnd}
#include "Zigbee.h"
#include <DHT.h>

DHT capteur(22, DHT22);
ZigbeeTempSensor mesure(10);

void setup() {
  Serial.begin(115200);
  capteur.begin();

  mesure.setManufacturerAndModel("Atelier", "Thermomètre");
  mesure.setMinMaxValue(-40, 80);
  mesure.addHumiditySensor(0, 100, 1);
  Zigbee.addEndpoint(&mesure);
  if (!Zigbee.begin()) ESP.restart();

  while (!Zigbee.connected()) {
    delay(100);
  }
  // Un rapport si la valeur bouge de 0,5 °C, ou au plus tard après 10 s.
  mesure.setReporting(1, 10, 0.5);
  Serial.println("Réseau rejoint");
}

void loop() {
  float t = capteur.readTemperature();
  float h = capteur.readHumidity();
  if (isnan(t) || isnan(h)) {
    Serial.println("Capteur muet : vérifie les fils");
  } else {
    mesure.setTemperature(t);
    mesure.setHumidity(h);
    Serial.printf("%.1f °C, %.0f %%\\n", t, h);
  }
  delay(2000);
}
`
const airKey='{0x4a, 0x61, 0x7a, 0x69, 0x72, 0x61, 0x10, 0x32, 0x54, 0x76, 0x98, 0xba, 0xdc, 0xfe, 0x21, 0x43}'
const airSketchThreadLamp=`// Lampe Thread. Elle crée le réseau et répond aux demandes CoAP sur « lampe ».
// CoAP ressemble à HTTP : GET lit une valeur, PUT la change.
#include "OThread.h"
#include "OThreadCoAP.h"

const int LED = 22;
const uint8_t CLE[OT_NETWORK_KEY_SIZE] = ${airKey};
DataSet reglages;

void demande(OThreadCoAPRequest &q, OThreadCoAPResponse &r, void *contexte) {
  if (q.method() == OT_COAP_REQ_PUT) {
    bool marche = q.payloadString() == "1";
    digitalWrite(LED, marche);
    Serial.println(marche ? "Lampe allumée" : "Lampe éteinte");
    r.setCode(OT_COAP_RESP_CHANGED);
  } else {
    r.setPayload(digitalRead(LED) ? "1" : "0");
  }
  r.send();
}

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);

  OThread.begin(false);   // false : je donne mes réglages.
  reglages.initNew();     // Nouveau réseau.
  reglages.setNetworkName("Atelier");
  reglages.setChannel(15);
  reglages.setNetworkKey(CLE);
  OThread.commitDataSet(reglages);
  OThread.networkInterfaceUp();
  OThread.start();
  while (!OThread.waitForAttach(5000)) {
    Serial.println("J'attends...");
  }
  Serial.printf("Rôle : %s\\n", OThread.otGetStringDeviceRole());

  OThreadCoAPServer.on("lampe", OT_COAP_METHOD_GET | OT_COAP_METHOD_PUT, demande);
  OThreadCoAPServer.begin();
  Serial.println("Lampe prête");
}

void loop() {
  delay(50);
}
`
const airSketchThreadButton=`// Bouton Thread. Il trouve la lampe tout seul, puis l'allume et l'éteint.
#include "OThread.h"
#include "OThreadCoAP.h"

const int BOUTON = 18;
const uint8_t CLE[OT_NETWORK_KEY_SIZE] = ${airKey};
const IPAddress TOUS("ff03::1");  // Adresse de groupe : tout le réseau.
DataSet reglages;
OThreadCoAPClient coap;
IPAddress lampe;
bool trouvee = false;
bool allumee = false;
int avant = HIGH;

void setup() {
  Serial.begin(115200);
  pinMode(BOUTON, INPUT_PULLUP);

  OThread.begin(false);
  reglages.clear();             // Réseau déjà créé par la lampe :
  reglages.setChannel(15);      // le même canal
  reglages.setNetworkKey(CLE);  // et la même clé suffisent.
  OThread.commitDataSet(reglages);
  OThread.networkInterfaceUp();
  OThread.start();
  while (!OThread.waitForAttach(5000)) {
    Serial.println("Je cherche le réseau...");
  }
  Serial.println("Réseau rejoint");
}

void loop() {
  if (!trouvee) {
    // Question posée à tous. Seule la lampe répond, et sa réponse porte son adresse.
    if (coap.GET(TOUS, "lampe") == OT_COAP_RESP_OK) {
      lampe = coap.remoteIP();
      allumee = coap.getString() == "1";
      trouvee = true;
      Serial.print("Lampe trouvée : ");
      Serial.println(lampe);
    } else {
      delay(1000);
      return;
    }
  }
  int bouton = digitalRead(BOUTON);
  if (bouton != avant) {
    avant = bouton;
    if (bouton == LOW) {
      int code = coap.PUT(lampe, "lampe", allumee ? "0" : "1");
      if (code == OT_COAP_RESP_CHANGED) {
        allumee = !allumee;
        Serial.println(allumee ? "Allumée" : "Éteinte");
      } else {
        Serial.printf("Pas de réponse (%d)\\n", code);
        trouvee = false;  // Je la cherche de nouveau.
      }
    }
  }
  delay(20);
}
`
const airSketchThreadProbe=`// Affiche la température d'une sonde Thread. La sonde est un objet voisin fictif du studio.
// Elle écrit « temp=… » à tout le réseau, en UDP, sur le port 5050.
#include "OThread.h"
#include "OThreadUDP.h"
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

const int PORT = 5050;
Adafruit_SSD1306 ecran(128, 64, &Wire, -1);
OThreadUDP udp;

void montrer(const char *titre, const char *valeur) {
  ecran.clearDisplay();
  ecran.setTextSize(1);
  ecran.setCursor(0, 0);
  ecran.println(titre);
  ecran.setTextSize(3);
  ecran.setCursor(0, 24);
  ecran.println(valeur);
  ecran.display();
}

void setup() {
  Serial.begin(115200);
  ecran.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  ecran.setTextColor(SSD1306_WHITE);
  montrer("Thread", "...");

  OThread.begin();  // Réglages d'origine de la puce.
  while (!OThread.waitForAttach(10000)) {
    Serial.println("Je cherche le réseau...");
  }
  Serial.printf("Rôle : %s\\n", OThread.otGetStringDeviceRole());
  udp.begin(PORT);
}

void loop() {
  if (udp.parsePacket() > 0) {
    char texte[32];
    int n = udp.read(texte, sizeof(texte) - 1);
    texte[n] = 0;
    if (strncmp(texte, "temp=", 5) == 0) {
      montrer("Sonde Thread, en C", texte + 5);
      Serial.printf("%s de ", texte);
      Serial.println(udp.remoteIP());
    }
  }
  delay(20);
}
`
// Carte ESP32-C6, avec une LED (GPIO 22) et un bouton (GPIO 18) au choix. « shift » place la deuxième carte à droite.
function airBoard(n,shift,{led=true,button=true,...more}={}){
 const id=n||'',pin=num=>'cpu'+id+':'+pins.c6.find(p=>p.num===num).id,x=dx=>shift+dx
 const list=[{id:'cpu'+id,type:'c6',x:x(0),y:0,rot:0,...more}],links=[]
 if(led){
  list.push({id:'R'+id,type:'res',x:x(290),y:140,value:220},{id:'D'+id,type:'led',x:x(400),y:124,color:n?'#13d4e5':'#f3262c'})
  links.push([pin(22),'R'+id+':1',2,[]],['R'+id+':2','D'+id+':A',2,[]],['D'+id+':K','cpu'+id+':r0',1,[[x(450),140],[x(450),24],[x(206),24],[x(206),50]]])
 }
 if(button){
  list.push({id:'B'+id,type:'button',x:x(320),y:260})
  links.push([pin(18),'B'+id+':1',3,[]],['B'+id+':4','cpu'+id+':r14',1,[]])
 }
 return {list,links}
}
function airExample(name,sketch,{second='',first,other,air}={}){
 const a=airBoard(0,0,{...first,active:true}),b=second?airBoard(2,first?.led===false?460:560,{...other,enabled:true,source:second}):{list:[],links:[]}
 return {name,parts:[...a.list,...b.list],wires:[...a.links,...b.links],files:{'sketch.ino':sketch,'main.py':pyExample},activeFile:'sketch.ino',...air?{lab:{net:{air}}}:{}}
}
const airExamples=[
 {id:'zb-deux',name:'Deux ESP32-C6 · Interrupteur et lampe Zigbee',level:1,lang:'C++',make:()=>airExample('Interrupteur et lampe Zigbee',airSketchSwitch,{second:airSketchLight,first:{led:false},other:{button:false}})},
 {id:'zb-maison',name:'ESP32-C6 · Lampe d’une maison Zigbee',level:1,lang:'C++',make:()=>airExample('Lampe d’une maison Zigbee',airSketchHome,{air:{hub:true,near:['prise'],places:{cpu:2}}})},
 {id:'zb-thermo',name:'ESP32-C6 · Thermomètre Zigbee',level:1,lang:'C++',make:()=>{const d=airExample('Thermomètre Zigbee',airSketchTemp,{first:{led:false,button:false},air:{hub:true}});d.parts.push({id:'capteur',type:'dht',x:250,y:-20,rot:0,temperature:21.5,humidity:48});d.wires.push(['cpu:l0','capteur:VCC',0,[]],['cpu:'+pins.c6.find(p=>p.num===22).id,'capteur:DATA',2,[]],['cpu:r11','capteur:GND',1,[]]);return d}},
 {id:'th-deux',name:'Deux ESP32-C6 · Bouton et lampe Thread',level:1,lang:'C++',make:()=>airExample('Bouton et lampe Thread',airSketchThreadButton,{second:airSketchThreadLamp,first:{led:false},other:{button:false}})},
 {id:'th-sonde',name:'ESP32-C6 · Sonde Thread et écran',level:1,lang:'C++',make:()=>{const d=airExample('Sonde Thread et écran',airSketchThreadProbe,{first:{led:false,button:false},air:{near:['sondeT']}});const at=n=>'cpu:'+pins.c6.find(p=>p.num===n).id;d.parts.push({id:'ecran',type:'oled',x:270,y:170,rot:0});d.wires.push(['cpu:l0','ecran:VCC',0,[]],['cpu:r0','ecran:GND',1,[]],[at(23),'ecran:SDA',2,[]],[at(22),'ecran:SCL',4,[]]);return d}}]
