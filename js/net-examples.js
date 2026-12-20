// Exemples de réseau (points 75, 76 et 80) : service Web, MQTT, deux cartes. Réseau et clé inventés.
const netSketchHttp=`// Lit une température sur un service Web, et reprend seul après une coupure.
#include <WiFi.h>
#include <HTTPClient.h>

const char* RESEAU = "Atelier";
const char* CLE = "exemple9";  // Clé inventée, pour la simulation
const int LED = 4;

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  WiFi.begin(RESEAU, CLE);
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("Hors ligne, j'attends le réseau");
    delay(1000);
    return;
  }

  HTTPClient http;
  http.begin("http://atelier.test/temperature");
  int code = http.GET();

  if (code == 200) {
    String texte = http.getString();  // {"temperature":21.5}
    float temperature = texte.substring(texte.indexOf(':') + 1).toFloat();
    Serial.println("Température : " + String(temperature, 1));
    digitalWrite(LED, temperature > 20);
  } else {
    Serial.println("Erreur " + String(code) + " " + http.errorToString(code));
    digitalWrite(LED, LOW);
  }
  http.end();
  delay(3000);
}
`
const netPythonHttp=`# Lit une température sur un service Web, et reprend seul après une coupure.
import network
import urequests
from machine import Pin
from time import sleep

RESEAU = 'Atelier'
CLE = 'exemple9'   # Clé inventée, pour la simulation

led = Pin(4, Pin.OUT)
wlan = network.WLAN(network.STA_IF)
wlan.active(True)
wlan.connect(RESEAU, CLE)

while True:
    if not wlan.isconnected():
        print("Hors ligne, j'attends le réseau")
        sleep(1)
        continue
    try:
        reponse = urequests.get('http://atelier.test/temperature', timeout=5)
        temperature = reponse.json()['temperature']
        reponse.close()
        print('Température :', temperature)
        led.value(temperature > 20)
    except OSError as erreur:
        print('Erreur', erreur)
        led.off()
    sleep(3)
`
const netSketchMqtt=`// La LED suit le sujet « atelier/lampe ». Le bouton publie son état.
#include <WiFi.h>
#include <PubSubClient.h>

const int LED = 4;
const int BOUTON = 18;
WiFiClient liaison;
PubSubClient mqtt(liaison);
int avant = HIGH;

void recu(char* sujet, byte* contenu, unsigned int taille) {
  String texte;
  for (unsigned int i = 0; i < taille; i++) texte += (char)contenu[i];
  Serial.println(String(sujet) + " : " + texte);
  digitalWrite(LED, texte == "on");
}

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  pinMode(BOUTON, INPUT_PULLUP);
  WiFi.begin("Atelier", "exemple9");  // Clé inventée
  mqtt.setServer("broker.test", 1883);
  mqtt.setCallback(recu);
}

void loop() {
  if (WiFi.status() == WL_CONNECTED && !mqtt.connected()) {
    if (mqtt.connect("carte-1")) {
      Serial.println("Relié au serveur MQTT");
      mqtt.subscribe("atelier/lampe");
    } else {
      Serial.println("Serveur MQTT absent, état " + String(mqtt.state()));
      delay(1000);
    }
  }
  mqtt.loop();

  int etat = digitalRead(BOUTON);
  if (etat != avant) {
    avant = etat;
    mqtt.publish("atelier/bouton", etat == LOW ? "appuyé" : "relâché");
  }
  delay(10);
}
`
const netSketchClient=`// Carte A : son bouton allume la LED de la carte B, par une page Web.
#include <WiFi.h>
#include <HTTPClient.h>

const int LED = 4;       // Témoin : la carte B a répondu
const int BOUTON = 18;
int avant = HIGH;

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  pinMode(BOUTON, INPUT_PULLUP);
  WiFi.begin("Atelier", "exemple9");  // Clé inventée
}

void envoyer(int allume) {
  HTTPClient http;
  http.setConnectTimeout(1500);
  http.setTimeout(1500);
  http.begin("http://lampe.local/led?etat=" + String(allume));
  int code = http.GET();
  Serial.println("Réponse de B : " + String(code) + " " + http.getString());
  digitalWrite(LED, code == 200);
  http.end();
}

void loop() {
  int etat = digitalRead(BOUTON);
  if (etat != avant && WiFi.status() == WL_CONNECTED) {
    avant = etat;
    envoyer(etat == LOW);
  }
  delay(20);
}
`
const netSketchServer=`// Carte B : une page Web commande sa LED. Son nom sur le réseau : lampe.local
#include <WiFi.h>
#include <ESPmDNS.h>
#include <WebServer.h>

const int LED = 4;
WebServer serveur(80);
int allume = 0;

void accueil() {
  String page = "<h1>Lampe</h1><p>Elle est ";
  page += allume ? "allumée" : "éteinte";
  page += ".</p><a href='/led?etat=1'>Allumer</a> <a href='/led?etat=0'>Éteindre</a>";
  serveur.send(200, "text/html; charset=utf-8", page);
}

void changer() {
  allume = serveur.arg("etat").toInt();
  digitalWrite(LED, allume);
  serveur.send(200, "text/plain; charset=utf-8", allume ? "allumée" : "éteinte");
}

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  WiFi.begin("Atelier", "exemple9");  // Clé inventée
  while (WiFi.status() != WL_CONNECTED) delay(100);
  MDNS.begin("lampe");
  serveur.on("/", accueil);
  serveur.on("/led", changer);
  serveur.begin();
  Serial.println(WiFi.localIP());
}

void loop() {
  serveur.handleClient();
}
`
const netSketchNow=`// Deux cartes sans box : le bouton de l'une allume la LED de l'autre (ESP-NOW).
#include <WiFi.h>
#include <esp_now.h>

const int LED = 4;
const int BOUTON = 18;
uint8_t toutes[] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
struct Message {
  int numero;
  bool appui;
};
Message envoi, reception;
int avant = HIGH;

void recu(const esp_now_recv_info_t *info, const uint8_t *octets, int taille) {
  memcpy(&reception, octets, sizeof(reception));
  digitalWrite(LED, reception.appui);
  Serial.printf("Message %d : %s\\n", reception.numero, reception.appui ? "appuyé" : "relâché");
}

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  pinMode(BOUTON, INPUT_PULLUP);
  WiFi.mode(WIFI_STA);
  if (esp_now_init() != ESP_OK) {
    Serial.println("ESP-NOW indisponible");
    return;
  }
  esp_now_register_recv_cb(recu);
  esp_now_peer_info_t carte = {};
  memcpy(carte.peer_addr, toutes, 6);
  esp_now_add_peer(&carte);
}

void loop() {
  int etat = digitalRead(BOUTON);
  if (etat != avant) {
    avant = etat;
    envoi.numero++;
    envoi.appui = etat == LOW;
    esp_now_send(toutes, (uint8_t *)&envoi, sizeof(envoi));
  }
  delay(20);
}
`
const netSketchSerialA=`// Carte A : son bouton allume la LED de la carte B, par deux fils série croisés.
// TX2 (GPIO 17) de A va vers RX2 (GPIO 16) de B, et l'inverse. Les masses sont reliées.
const int LED = 4;       // Témoin : la carte B a répondu
const int BOUTON = 18;
int avant = HIGH;

void setup() {
  Serial.begin(115200);
  Serial2.begin(9600, SERIAL_8N1, 16, 17);  // RX, TX
  pinMode(LED, OUTPUT);
  pinMode(BOUTON, INPUT_PULLUP);
}

void loop() {
  int etat = digitalRead(BOUTON);
  if (etat != avant) {
    avant = etat;
    Serial2.println(etat == LOW ? "LED 1" : "LED 0");
  }
  if (Serial2.available()) {
    String reponse = Serial2.readStringUntil('\\n');
    reponse.trim();
    Serial.println("B répond : " + reponse);
    digitalWrite(LED, reponse == "allumée");
  }
  delay(20);
}
`
const netSketchSerialB=`// Carte B : lit un ordre par ligne, l'exécute et répond.
const int LED = 4;

void setup() {
  Serial.begin(115200);
  Serial2.begin(9600, SERIAL_8N1, 16, 17);  // RX, TX : même vitesse que la carte A
  pinMode(LED, OUTPUT);
}

void loop() {
  if (Serial2.available()) {
    String ordre = Serial2.readStringUntil('\\n');
    ordre.trim();
    Serial.println("Reçu : " + ordre);
    if (ordre.startsWith("LED ")) {
      int allume = ordre.substring(4).toInt();
      digitalWrite(LED, allume);
      Serial2.println(allume ? "allumée" : "éteinte");
    } else {
      Serial2.println("ordre inconnu");
    }
  }
}
`
const netSketchPage=`// Une page Web qui suit la lampe sans se recharger : serveur asynchrone, WebSocket et JSON.
#include <WiFi.h>
#include <ESPAsyncWebServer.h>
#include <ArduinoJson.h>

const int LED = 4;
const int BOUTON = 18;
AsyncWebServer serveur(80);
AsyncWebSocket ws("/ws");
bool allume = false;
int avant = HIGH;

const char page[] PROGMEM = R"rawliteral(<!DOCTYPE html>
<meta charset="utf-8">
<h1>Lampe</h1>
<p>Elle est <b id="etat">%ETAT%</b>.</p>
<a href="/bascule">Changer</a>
<script>
const ws = new WebSocket("ws://" + location.host + "/ws");
ws.onmessage = e => etat.textContent = JSON.parse(e.data).lampe ? "allumée" : "éteinte";
</script>
)rawliteral";

String remplir(const String& nom) {
  if (nom == "ETAT") return allume ? "allumée" : "éteinte";
  return "";
}

// Donne le nouvel état à toutes les pages ouvertes.
void regler(bool etat) {
  allume = etat;
  digitalWrite(LED, allume);
  JsonDocument doc;
  doc["lampe"] = allume;
  doc["depuis"] = millis();
  String texte;
  serializeJson(doc, texte);
  ws.textAll(texte);
  Serial.println(texte);
}

// Message reçu d'une page : {"lampe":true}
void recu(AsyncWebSocket *s, AsyncWebSocketClient *client, AwsEventType type, void *arg, uint8_t *data, size_t len) {
  if (type != WS_EVT_DATA) return;
  JsonDocument doc;
  if (deserializeJson(doc, data, len)) {
    client->text("{\\"erreur\\":\\"JSON illisible\\"}");
    return;
  }
  regler(doc["lampe"]);
}

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  pinMode(BOUTON, INPUT_PULLUP);
  WiFi.begin("Atelier", "exemple9");  // Clé inventée
  while (WiFi.status() != WL_CONNECTED) delay(100);

  serveur.on("/", HTTP_GET, [](AsyncWebServerRequest *demande) {
    demande->send_P(200, "text/html", page, remplir);
  });
  serveur.on("/bascule", HTTP_GET, [](AsyncWebServerRequest *demande) {
    regler(!allume);
    demande->redirect("/");
  });
  ws.onEvent(recu);
  serveur.addHandler(&ws);
  serveur.begin();
  Serial.println(WiFi.localIP());
}

void loop() {
  ws.cleanupClients();
  int etat = digitalRead(BOUTON);
  if (etat != avant) {
    avant = etat;
    if (etat == LOW) regler(!allume);
  }
  delay(20);
}
`
const netSketchClock=`// Horloge réglée par Internet (NTP), affichée sur un écran OLED.
#include <WiFi.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include "time.h"

Adafruit_SSD1306 ecran(128, 64, &Wire, -1);
// Heure de France : +1 h, et +2 h du dernier dimanche de mars au dernier dimanche d'octobre.
const char* FUSEAU = "CET-1CEST,M3.5.0,M10.5.0/3";

void setup() {
  Serial.begin(115200);
  ecran.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  ecran.setTextColor(SSD1306_WHITE);
  WiFi.begin("Atelier", "exemple9");  // Clé inventée
  while (WiFi.status() != WL_CONNECTED) delay(100);
  configTzTime(FUSEAU, "fr.pool.ntp.org");
}

void loop() {
  struct tm maintenant;
  ecran.clearDisplay();
  ecran.setCursor(0, 0);
  if (getLocalTime(&maintenant)) {
    char heure[9], jour[11];
    strftime(heure, sizeof(heure), "%H:%M:%S", &maintenant);
    strftime(jour, sizeof(jour), "%d/%m/%Y", &maintenant);
    ecran.setTextSize(2);
    ecran.println(heure);
    ecran.setTextSize(1);
    ecran.println(jour);
    Serial.println(heure);
  } else {
    ecran.println("Heure inconnue");
  }
  ecran.display();
  delay(1000);
}
`
const netPythonClock=`# Horloge réglée par Internet (NTP), affichée sur un écran OLED.
import network
import ntptime
import ssd1306
from machine import Pin, I2C
from time import localtime, mktime, sleep, sleep_ms, time

ecran = ssd1306.SSD1306_I2C(128, 64, I2C(0, scl=Pin(22), sda=Pin(21)))
wlan = network.WLAN(network.STA_IF)
wlan.active(True)
wlan.connect('Atelier', 'exemple9')   # Clé inventée
while not wlan.isconnected():
    sleep_ms(100)
ntptime.host = 'fr.pool.ntp.org'
ntptime.settime()   # La carte garde l'heure universelle (UTC)


def heure_de_france(t):
    # +2 h du dernier dimanche de mars au dernier dimanche d'octobre, à 1 h UTC.
    an = localtime(t)[0]
    def dernier_dimanche(mois):
        fin = mktime((an, mois, 31, 1, 0, 0, 0, 0))
        return fin - ((localtime(fin)[6] + 1) % 7) * 86400
    ete = dernier_dimanche(3) <= t < dernier_dimanche(10)
    return localtime(t + (7200 if ete else 3600))


while True:
    a, mois, j, h, m, s, _, _ = heure_de_france(time())
    ecran.fill(0)
    ecran.text('%02d:%02d:%02d' % (h, m, s), 0, 0)
    ecran.text('%02d/%02d/%d' % (j, mois, a), 0, 16)
    ecran.show()
    print('%02d:%02d:%02d' % (h, m, s))
    sleep(1)
`
// Montage LED et bouton, une ou deux fois, avec ou sans point d'accès.
function netExample(name,sketch,{python='',second='',ap=true}={}){
 const base=JSON.parse(exampleCircuit),shift=640,list=base.parts,links=base.wires
 list.find(p=>p.id==='cpu').active=true
 if(second){
  const move=ref=>ref.replace(/^\w+/,id=>id+'2')
  for(const p of JSON.parse(exampleCircuit).parts)list.push({...p,id:p.id+'2',x:p.x+shift,...(p.type==='esp'?{enabled:true,source:second}:{}),...(p.type==='led'?{color:'#13d4e5'}:{})})
  for(const w of JSON.parse(exampleCircuit).wires)links.push([move(w[0]),move(w[1]),w[2],w[3].map(([x,y])=>[x+shift,y])])
 }
 if(ap)list.push({id:'ap',type:'wifi',x:second?440:560,y:40,note:'Atelier',demoKey:'exemple9',channel:6,enabled:true})
 return {name,parts:list,wires:links,files:{'sketch.ino':sketch,'main.py':python||pyExample},activeFile:'sketch.ino'}
}
// Carte, écran OLED et point d'accès.
function netClockExample(){
 const at=n=>pins.esp.find(p=>p.num===n).id,by=l=>pins.esp.find(p=>p.label===l).id
 return {name:'Horloge Internet',parts:[{id:'cpu',type:'esp',x:0,y:0,rot:0,active:true},{id:'ecran',type:'oled',x:420,y:140,rot:0},{id:'ap',type:'wifi',x:420,y:-40,note:'Atelier',demoKey:'exemple9',channel:6,enabled:true}],
  wires:[['cpu:'+by('3V3'),'ecran:VCC',0,[]],['cpu:'+by('GND'),'ecran:GND',1,[]],['cpu:'+at(21),'ecran:SDA',2,[]],['cpu:'+at(22),'ecran:SCL',4,[]]],files:{'sketch.ino':netSketchClock,'main.py':netPythonClock},activeFile:'sketch.ino'}
}
const netExamples=[
 {id:'net-http',name:'ESP32 · Wi-Fi et service Web',level:1,lang:'C++ et MicroPython',make:()=>netExample('Wi-Fi et service Web',netSketchHttp,{python:netPythonHttp})},
 {id:'net-mqtt',name:'ESP32 · Lampe MQTT',level:1,lang:'C++',make:()=>{const d=netExample('Lampe MQTT',netSketchMqtt);d.lab={net:{mqtt:{host:'',user:'',pass:'',messages:[{topic:'atelier/lampe',payload:'on',at:4000,every:4000,retain:false},{topic:'atelier/lampe',payload:'off',at:6000,every:4000,retain:false}]}}};return d}},
 {id:'net-web',name:'Deux ESP32 · Page Web et bouton',level:1,lang:'C++',make:()=>netExample('Deux cartes, page Web',netSketchClient,{second:netSketchServer})},
 {id:'net-page',name:'ESP32 · Page Web instantanée',level:2,lang:'C++',make:()=>netExample('Page Web instantanée',netSketchPage)},
 {id:'net-heure',name:'ESP32 · Horloge Internet',level:1,lang:'C++ et MicroPython',make:netClockExample},
 {id:'net-serie',name:'Deux ESP32 · Liaison série',level:1,lang:'C++',make:()=>{const d=netExample('Deux cartes, liaison série',netSketchSerialA,{second:netSketchSerialB,ap:false}),at=n=>pins.esp.find(p=>p.num===n).id,gnd=pins.esp.find(p=>p.label==='GND').id
  d.wires.push(['cpu:'+at(17),'cpu2:'+at(16),4,[],'TX de A vers RX de B'],['cpu2:'+at(17),'cpu:'+at(16),5,[],'TX de B vers RX de A'],['cpu:'+gnd,'cpu2:'+gnd,1,[],'Masse commune']);return d}},
 {id:'net-now',name:'Deux ESP32 · Messages directs',level:1,lang:'C++',make:()=>netExample('Deux cartes, messages directs',netSketchNow,{second:netSketchNow,ap:false})}]
