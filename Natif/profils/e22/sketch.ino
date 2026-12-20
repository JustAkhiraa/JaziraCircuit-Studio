// Essai local · ESP32-E22-M2-1
void setup() {
  Serial.begin(115200);
  pinMode(4, OUTPUT);
}

void loop() {
  digitalWrite(4,HIGH);
  delay(40);
  Serial.println(digitalRead(5));
  delay(460);
  digitalWrite(4,LOW);
  delay(500);
}