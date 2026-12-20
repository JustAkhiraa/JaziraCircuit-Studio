// LED et bouton poussoir
const int LED = 15;
const int BOUTON = 4;

void setup() {
  pinMode(LED, OUTPUT);
  pinMode(BOUTON, INPUT_PULLUP);
  Serial.begin(115200);
}

void loop() {
  int etat = digitalRead(BOUTON);

  if (etat == LOW) {
    digitalWrite(LED, HIGH);
    Serial.println("LED allumée");
  } else {
    digitalWrite(LED, LOW);
  }

  delay(100);
}
