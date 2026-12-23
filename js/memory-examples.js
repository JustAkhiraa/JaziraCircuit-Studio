// Exemples autour de la mémoire et de l'énergie : solde écrit dans un badge, site rangé dans la carte, capteur qui dort. Créations du studio.
const projectPurse=`// Porte-monnaie sur badge : le solde est écrit dans le badge, pas dans la carte.
// Passe le badge : un crédit part. Garde le bouton enfoncé pendant le passage : cinq crédits arrivent.
#include <SPI.h>
#include <MFRC522.h>

const int LECTEUR_SS = 5, LECTEUR_RST = 17;
const int VERTE = 26, ROUGE = 25, BOUTON = 27;
const byte BLOC = 4;  // Premier bloc du secteur 1. Le secteur 0 garde le numéro du badge.

MFRC522 lecteur(LECTEUR_SS, LECTEUR_RST);
MFRC522::MIFARE_Key cle;

bool reussi(MFRC522::StatusCode code, const char* action) {
  if (code == MFRC522::STATUS_OK) return true;
  Serial.print(action);
  Serial.print(" : ");
  Serial.println(MFRC522::GetStatusCodeName(code));
  return false;
}

// Ouvre le secteur, lit le solde, puis écrit le nouveau. Rend -1 si le badge est parti trop tôt.
int32_t payer(int32_t ajout) {
  int32_t solde = 0;
  if (!reussi(lecteur.PCD_Authenticate(MFRC522::PICC_CMD_MF_AUTH_KEY_A, BLOC, &cle, &(lecteur.uid)), "Clé")) return -1;
  if (!reussi(lecteur.MIFARE_GetValue(BLOC, &solde), "Lecture")) return -1;
  if (solde + ajout < 0) return -2;
  if (!reussi(lecteur.MIFARE_SetValue(BLOC, solde + ajout), "Écriture")) return -1;
  return solde + ajout;
}

void eclair(int led) {
  digitalWrite(led, HIGH);
  delay(400);
  digitalWrite(led, LOW);
}

void setup() {
  Serial.begin(115200);
  pinMode(VERTE, OUTPUT);
  pinMode(ROUGE, OUTPUT);
  pinMode(BOUTON, INPUT_PULLUP);
  SPI.begin();
  lecteur.PCD_Init();
  for (byte i = 0; i < 6; i++) cle.keyByte[i] = 0xFF;  // Clé d'un badge neuf
  Serial.println("Passe un badge");
}

void loop() {
  if (!lecteur.PICC_IsNewCardPresent() || !lecteur.PICC_ReadCardSerial()) return;

  bool recharge = digitalRead(BOUTON) == LOW;
  int32_t solde = payer(recharge ? 5 : -1);

  if (solde >= 0) {
    Serial.printf("%s Solde : %ld\\n", recharge ? "Recharge." : "Merci.", (long)solde);
  } else if (solde == -2) {
    Serial.println("Solde vide. Garde le bouton enfoncé pour recharger.");
  }
  lecteur.PICC_HaltA();
  lecteur.PCD_StopCrypto1();  // Sans cette ligne, le lecteur n'entend plus aucun badge.
  eclair(solde >= 0 ? VERTE : ROUGE);
}
`
// Les fichiers du site : une page, son style, son image.
const projectSiteFiles={
 '/www/index.htm':`<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width">
  <title>Ma lampe</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <img src="lampe.svg" alt="" width="72" height="72">
  <h1>Ma lampe</h1>
  <p><a href="/allumer">Allumer</a> <a href="/eteindre">Éteindre</a></p>
  <p><a href="/journal.csv">Voir le journal</a></p>
</body>
</html>
`,
 '/www/style.css':`body { font-family: sans-serif; text-align: center; background: #fff8e6; color: #3b2f12; }
a { display: inline-block; margin: 6px; padding: 12px 18px; border-radius: 10px; background: #ffd666; color: inherit; }
`,
 '/www/lampe.svg':`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#b7791f" stroke-width="1.6" stroke-linecap="round">
  <path d="M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-.8.8-1 1.4-1 2H9c0-.6-.2-1.2-1-2z"/>
</svg>
`}
const projectSite=`// Site rangé dans la carte : la page, son style et son image sont des fichiers de sa mémoire LittleFS.
// Pour les voir ou les changer : Atelier, « Fichiers de la carte ».
// Sur une vraie carte, envoie d'abord ces fichiers avec l'outil d'envoi LittleFS de ton éditeur.
#include <WiFi.h>
#include <WebServer.h>
#include <LittleFS.h>

const int LAMPE = 26;
WebServer serveur(80);

// Ajoute une ligne au journal. Il reste après une coupure de courant.
void noter(const char* action) {
  File journal = LittleFS.open("/journal.csv", FILE_APPEND);
  if (!journal) {
    Serial.println("Journal impossible à ouvrir");
    return;
  }
  journal.printf("%lu;%s\\n", millis() / 1000, action);
  journal.close();
}

// Change la lampe, puis renvoie le visiteur à l'accueil.
void commander(bool allumee) {
  digitalWrite(LAMPE, allumee ? HIGH : LOW);
  noter(allumee ? "allumée" : "éteinte");
  serveur.sendHeader("Location", "/");
  serveur.send(303);
}

void setup() {
  Serial.begin(115200);
  pinMode(LAMPE, OUTPUT);

  if (!LittleFS.begin()) {
    Serial.println("Aucun fichier dans la carte");
    return;
  }
  if (!LittleFS.exists("/journal.csv")) {
    File journal = LittleFS.open("/journal.csv", FILE_WRITE);
    journal.println("secondes;lampe");
    journal.close();
  }

  WiFi.begin("Atelier", "exemple9");  // Clé inventée
  while (WiFi.status() != WL_CONNECTED) delay(200);

  serveur.on("/allumer", []() { commander(true); });
  serveur.on("/eteindre", []() { commander(false); });
  serveur.serveStatic("/journal.csv", LittleFS, "/journal.csv");
  serveur.serveStatic("/", LittleFS, "/www/");  // « / » ouvre /www/index.htm
  serveur.begin();
  Serial.println("Site prêt : http://" + WiFi.localIP().toString());
}

void loop() {
  serveur.handleClient();
  delay(2);
}
`
// ── Capteur qui dort ───────────────────────────────────────────────────
const projectSleep=`// Relevé de lumière qui dort entre deux mesures.
// La carte se réveille toutes les 5 secondes, ou dès que le bouton est appuyé.
#include "esp_sleep.h"
#include "driver/rtc_io.h"

const int CAPTEUR = 34;
const int VOYANT = 26;
const gpio_num_t BOUTON = GPIO_NUM_33;
const uint64_t PAUSE_S = 5;
const int TAILLE = 5;

// Ces variables survivent à la veille profonde. Les autres repartent de zéro.
RTC_DATA_ATTR int tours = 0;
RTC_DATA_ATTR int mesures[TAILLE];

void setup() {
  Serial.begin(115200);
  pinMode(VOYANT, OUTPUT);
  digitalWrite(VOYANT, HIGH);

  bool appui = esp_sleep_get_wakeup_cause() == ESP_SLEEP_WAKEUP_EXT0;
  mesures[tours % TAILLE] = analogRead(CAPTEUR);
  Serial.printf("Mesure %d : %d%s\\n", tours + 1, mesures[tours % TAILLE], appui ? " (bouton)" : "");
  tours++;

  if (tours % TAILLE == 0) {
    long somme = 0;
    for (int i = 0; i < TAILLE; i++) somme += mesures[i];
    Serial.printf("Moyenne des %d mesures : %ld\\n", TAILLE, somme / TAILLE);
  }

  delay(300);  // Le voyant reste visible
  digitalWrite(VOYANT, LOW);

  pinMode(BOUTON, INPUT_PULLUP);
  while (digitalRead(BOUTON) == LOW) delay(10);  // Attend que le bouton soit relâché

  // Le rappel de pinMode() ne tient pas toujours pendant la veille : celui-ci, oui.
  rtc_gpio_pullup_en(BOUTON);
  rtc_gpio_pulldown_dis(BOUTON);
  esp_sleep_enable_ext0_wakeup(BOUTON, 0);
  esp_sleep_enable_timer_wakeup(PAUSE_S * 1000000ULL);
  Serial.flush();
  esp_deep_sleep_start();
}

void loop() {
  // Jamais atteint : la carte dort, puis recommence setup().
}
`
const projectSleepPy=`# Relevé de lumière qui dort entre deux mesures.
# La carte se réveille toutes les 5 secondes, ou dès que le bouton est appuyé.
import esp32
import machine
import time
from machine import ADC, Pin, RTC

PAUSE_MS = 5000

capteur = ADC(Pin(34), atten=ADC.ATTN_11DB)
voyant = Pin(26, Pin.OUT, value=1)
bouton = Pin(33, Pin.IN, Pin.PULL_UP)

# La mémoire de l'horloge survit à la veille profonde : on y garde le numéro du tour.
memoire = RTC()
tour = int(memoire.memory() or b'0') + 1
memoire.memory(str(tour))

appui = machine.wake_reason() == machine.PIN_WAKE
print('Mesure', tour, ':', capteur.read(), '(bouton)' if appui else '')

time.sleep_ms(300)  # Le voyant reste visible
voyant.off()

while bouton.value() == 0:  # Attend que le bouton soit relâché
    time.sleep_ms(10)
esp32.wake_on_ext0(pin=bouton, level=esp32.WAKEUP_ALL_LOW)
machine.deepsleep(PAUSE_MS)
`
espProjects.push(
 {id:'projet-veille',name:'ESP32 · Capteur qui dort',level:1,lang:'C++ et MicroPython',make:()=>{
  const l=mountLed('L',110,26,'#4ade80')
  return boardMount('Capteur qui dort',projectSleep,projectSleepPy,[...l.parts,mountButton.part,{id:'S',type:'ldr',x:-300,y:20,lux:300}],[...l.links,['L:K','GND',1],['B:1','GND',1],['B:4',33,4],['S:VCC','3V3',0],['S:GND','GND',1],['S:SIG',34,2]])
 }},
 {id:'projet-site',name:'ESP32 · Site rangé dans la carte',level:1,lang:'C++',make:()=>{
  const l=mountLed('L',110,26,'#facc15'),d=boardMount('Site rangé dans la carte',projectSite,'',[...l.parts,{id:'ap',type:'wifi',x:560,y:40,note:'Atelier',demoKey:'exemple9',channel:6,enabled:true}],[...l.links,['L:K','GND',1]])
  d.parts[0].disk={kind:'littlefs',files:{...projectSiteFiles}};return d
 }},
 {id:'projet-porte-monnaie',name:'ESP32 · Porte-monnaie sur badge',level:1,lang:'C++',make:()=>{
  const l=[mountLed('V',60,26,'#4ade80'),mountLed('R',170,25,'#f3262c')]
  return boardMount('Porte-monnaie sur badge',projectPurse,'',[...l.flatMap(x=>x.parts),{id:'L',type:'rfid',x:240,y:260,uid:'A001'},{...mountButton.part,x:20}],[...l.flatMap(x=>x.links),['R:K','V:K',1],['V:K','GND',1],['B:1','GND',1],['B:4',27,4],['L:SDA',5,2],['L:SCK',18,4],['L:MOSI',23,5],['L:MISO',19,3],['L:RST',17,6],['L:GND','GND',1],['L:3V3','3V3',0]])}},
)
