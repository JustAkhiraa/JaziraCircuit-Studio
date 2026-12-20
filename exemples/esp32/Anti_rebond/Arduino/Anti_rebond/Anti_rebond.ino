const int LED = 15;
const int BOUTON = 4;
int candidat = HIGH;
int avant = HIGH;
int sortie = LOW;
unsigned long depuis = 0;
void setup() {
  pinMode(BOUTON, INPUT_PULLUP);
  pinMode(LED, OUTPUT);
}
void loop() {
  int etat = digitalRead(BOUTON);
  if (etat != candidat) {
    candidat = etat;
    depuis = millis();
  }
  if (millis() - depuis >= 35) {
    if (avant == HIGH && candidat == LOW) {
      sortie = !sortie;
      digitalWrite(LED, sortie);
    }
    avant = candidat;
  }
  delay(5);
}
