#include <DHT.h>
DHT capteur(27, DHT22);
const int LED = 15;

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  capteur.begin();
}

void loop() {
  delay(2000);
  float t = capteur.readTemperature();
  float h = capteur.readHumidity();
  if (isnan(t) || isnan(h)) {
    Serial.println("Erreur DHT22");
  } else {
    Serial.print(t, 1);
    Serial.println(" °C");
    Serial.print(t * 1.8 + 32, 1);
    Serial.println(" °F");
    Serial.print(h, 1);
    Serial.println(" %");
    if (t > 26) {
      digitalWrite(LED, HIGH);
    } else if (t < 24) {
      digitalWrite(LED, LOW);
    }
  }
}
