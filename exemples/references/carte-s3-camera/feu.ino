// Feu tricolore sur la LED RVB de la carte : même programme dans le studio et sur la vraie carte.
#define ROUGE 0x300000
struct Feu { const char* nom; uint32_t couleur; int duree; };
const Feu feux[] = {{"vert", 0x003000, 1500}, {"orange", 0x301000, 500}, {"rouge", ROUGE, 1500}};
int tour = 0;

void allume(const Feu &f) {
  rgbLedWrite(RGB_BUILTIN, (f.couleur >> 16) & 255, (f.couleur >> 8) & 255, f.couleur & 255);
  Serial.printf("%-7s %4d ms\n", f.nom, f.duree);
  delay(f.duree);
}

void setup() {
  Serial.begin(115200);
  pinMode(2, OUTPUT);
}

void loop() {
  tour++;
  Serial.println("Tour " + String(tour) + ", temps " + String(millis() / 1000.0, 1) + " s");
  for (const Feu &f : feux) { digitalWrite(2, !digitalRead(2)); allume(f); }
}
