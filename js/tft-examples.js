// Exemples d'écran couleur : station météo (Adafruit_ILI9341), compteur sans clignotement (TFT_eSPI), dessin au doigt (FT6206).
const tftSketchWeather=`// Station météo sur un écran couleur, avec une courbe de température.
#include <SPI.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ILI9341.h>
#include <DHT.h>

#define TFT_CS   15
#define TFT_DC    2
#define TFT_RST   4
#define CAPTEUR  27

Adafruit_ILI9341 tft(TFT_CS, TFT_DC, TFT_RST);
DHT dht(CAPTEUR, DHT22);

const int GAUCHE = 20, BAS = 220, HAUTEUR = 90, LARGEUR = 280;
int colonne = 0;
int avant = -1;

void cadre() {
  tft.fillScreen(ILI9341_BLACK);
  tft.setTextColor(ILI9341_CYAN);
  tft.setTextSize(2);
  tft.setCursor(20, 10);
  tft.print("Station meteo");
  tft.drawFastHLine(20, 32, 280, ILI9341_NAVY);
  tft.drawRect(GAUCHE - 1, BAS - HAUTEUR - 1, LARGEUR + 2, HAUTEUR + 2, ILI9341_DARKGREY);
}

// Le fond est redessiné avec le texte : l'ancienne valeur disparaît.
void valeur(int x, const char *nom, float mesure, const char *unite, uint16_t couleur) {
  tft.setTextSize(1);
  tft.setTextColor(ILI9341_LIGHTGREY, ILI9341_BLACK);
  tft.setCursor(x, 42);
  tft.print(nom);
  tft.setTextSize(3);
  tft.setTextColor(couleur, ILI9341_BLACK);
  tft.setCursor(x, 56);
  tft.print(mesure, 1);
  tft.setTextSize(2);
  tft.print(unite);
  tft.print(" ");
}

void setup() {
  Serial.begin(115200);
  dht.begin();
  tft.begin();
  tft.setRotation(1);  // Écran en largeur : 320 sur 240.
  cadre();
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (isnan(t) || isnan(h)) {
    tft.setCursor(20, 90);
    tft.setTextSize(2);
    tft.setTextColor(ILI9341_RED, ILI9341_BLACK);
    tft.print("Capteur absent");
    delay(2000);
    return;
  }
  valeur(20, "Temperature", t, " C", t > 28 ? ILI9341_ORANGE : ILI9341_GREEN);
  valeur(180, "Humidite", h, " %", ILI9341_CYAN);
  Serial.printf("%.1f C, %.1f %%\\n", t, h);

  // Courbe de 0 à 50 degrés.
  int y = BAS - constrain((int)(t * HAUTEUR / 50), 0, HAUTEUR - 1) - 1;
  tft.drawFastVLine(GAUCHE + colonne, BAS - HAUTEUR, HAUTEUR, ILI9341_BLACK);
  if (avant >= 0 && colonne > 0) tft.drawLine(GAUCHE + colonne - 1, avant, GAUCHE + colonne, y, ILI9341_YELLOW);
  avant = y;
  colonne = (colonne + 1) % LARGEUR;
  delay(2000);
}
`
const tftSketchGauge=`// Compteur à aiguille sur un écran couleur. Tourne le potentiomètre.
// Le dessin se fait d'abord en mémoire (TFT_eSprite), puis arrive d'un coup : rien ne clignote.
// Les broches de l'écran sont dans l'onglet User_Setup.h. Sur une vraie carte, garde les deux onglets.
#include <SPI.h>
#include <TFT_eSPI.h>

const int POTAR = 34;
TFT_eSPI tft = TFT_eSPI();
TFT_eSprite cadran = TFT_eSprite(&tft);
int montre = -1;

void setup() {
  Serial.begin(115200);
  tft.init();
  tft.fillScreen(TFT_BLACK);
  tft.setTextDatum(MC_DATUM);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.drawString("Compteur", 120, 30, 4);
  tft.drawString("Potentiometre sur 34", 120, 300, 2);
  cadran.setColorDepth(8);  // Un octet par point : l'image tient dans la mémoire.
  if (cadran.createSprite(200, 200) == nullptr) Serial.println("Pas assez de mémoire");
}

void dessiner(int vitesse) {
  cadran.fillSprite(TFT_BLACK);
  // 0 degré est en bas : l'arc va de 45 à 315 degrés.
  int angle = map(vitesse, 0, 200, 45, 315);
  cadran.drawArc(100, 100, 98, 84, 45, 315, TFT_DARKGREY, TFT_BLACK);
  if (angle > 45) cadran.drawArc(100, 100, 98, 84, 45, angle, vitesse > 150 ? TFT_RED : TFT_GREEN, TFT_BLACK);
  float a = angle * DEG_TO_RAD;
  cadran.drawWideLine(100, 100, 100 - sin(a) * 74, 100 + cos(a) * 74, 5, TFT_ORANGE);
  cadran.fillCircle(100, 100, 9, TFT_ORANGE);
  cadran.setTextDatum(MC_DATUM);
  cadran.setTextColor(TFT_WHITE);
  cadran.drawNumber(vitesse, 100, 150, 4);
  cadran.drawString("km/h", 100, 176, 2);
  cadran.pushSprite(20, 60);
}

void loop() {
  int vitesse = map(analogRead(POTAR), 0, 4095, 0, 200);
  if (vitesse != montre) {
    montre = vitesse;
    dessiner(vitesse);
    Serial.println(vitesse);
  }
  delay(40);
}
`
// Sans cet onglet, la vraie bibliothèque prend d'autres broches et l'écran reste noir.
const tftGaugeSetup=`// Réglages de TFT_eSPI pour cet écran. La bibliothèque lit cet onglet toute seule.
#define ILI9341_DRIVER

#define TFT_MISO 19
#define TFT_MOSI 23
#define TFT_SCLK 18
#define TFT_CS   15
#define TFT_DC    2
#define TFT_RST   4

// Polices employées par le croquis.
#define LOAD_GLCD
#define LOAD_FONT2
#define LOAD_FONT4

#define SPI_FREQUENCY 27000000
`
const tftSketchPaint=`// Dessin au doigt. Ouvre Atelier, « Écran en grand », puis dessine sur l'image.
// Touche une couleur en haut pour la choisir, ou EFF pour tout effacer.
#include <SPI.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ILI9341.h>
#include <Adafruit_FT6206.h>

Adafruit_ILI9341 tft(15, 2, 4);
Adafruit_FT6206 dalle;

const uint16_t couleurs[] = {ILI9341_RED, ILI9341_YELLOW, ILI9341_GREEN, ILI9341_CYAN, ILI9341_WHITE};
const int CASE = 40;
uint16_t couleur = ILI9341_YELLOW;

void palette() {
  for (int i = 0; i < 5; i++) {
    tft.fillRect(i * CASE, 0, CASE, CASE, couleurs[i]);
    if (couleurs[i] == couleur) tft.fillCircle(i * CASE + CASE / 2, CASE / 2, 6, ILI9341_BLACK);
  }
  tft.fillRect(5 * CASE, 0, CASE, CASE, ILI9341_DARKGREY);
  tft.setCursor(5 * CASE + 3, 13);
  tft.setTextSize(2);
  tft.setTextColor(ILI9341_WHITE);
  tft.print("EFF");
}

void setup() {
  Serial.begin(115200);
  tft.begin();
  tft.fillScreen(ILI9341_BLACK);
  if (!dalle.begin(40)) Serial.println("Dalle tactile absente");
  palette();
}

void loop() {
  if (!dalle.touched()) {
    delay(10);
    return;
  }
  TS_Point p = dalle.getPoint();
  // La dalle est montée tête-bêche : on retourne ses coordonnées.
  int x = map(p.x, 0, 240, 240, 0);
  int y = map(p.y, 0, 320, 320, 0);
  if (y >= CASE + 4) {
    tft.fillCircle(x, y, 3, couleur);
  } else if (y < CASE) {
    if (x / CASE < 5) couleur = couleurs[x / CASE];
    else tft.fillRect(0, CASE, 240, 320 - CASE, ILI9341_BLACK);
    palette();
  }
}
`
const tftLinks=[['E:VCC','3V3',0],['E:GND','GND',1],['E:CS',15,2],['E:RST',4,6],['E:D/C',2,3],['E:MOSI',23,5],['E:SCK',18,4],['E:MISO',19,3],['E:LED','3V3',0]]
const tftExamples=[
 {id:'tft-meteo',name:'ESP32 · Station météo sur écran couleur',level:2,lang:'C++',make:()=>boardMount('Station météo couleur',tftSketchWeather,'',[{id:'E',type:'tft',x:150,y:260},{id:'M',type:'dht',x:210,y:-150,temperature:22.5,humidity:48}],[...tftLinks,['M:VCC','3V3',0],['M:DATA',27,2],['M:GND','GND',1]])},
 {id:'tft-compteur',name:'ESP32 · Compteur à aiguille sur écran couleur',level:2,lang:'C++',make:()=>{const d=boardMount('Compteur à aiguille',tftSketchGauge,'',[{id:'E',type:'tft',x:150,y:260},{id:'P',type:'pot',x:-190,y:-150,value:35}],[...tftLinks,['P:VCC','3V3',0],['P:SIG',34,2],['P:GND','GND',1]]);d.files['User_Setup.h']=tftGaugeSetup;return d}},
 {id:'tft-dessin',name:'ESP32 · Dessin sur écran tactile',level:2,lang:'C++',make:()=>boardMount('Dessin sur écran tactile',tftSketchPaint,'',[{id:'E',type:'touch',x:150,y:260}],[...tftLinks,['E:SDA',21,2],['E:SCL',22,4]])}]
