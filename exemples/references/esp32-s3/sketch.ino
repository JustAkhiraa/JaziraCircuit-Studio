// Référence ESP32-S3 : noms des broches, LED intégrée et entrée analogique.
void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.print("A0="); Serial.println(A0);
  Serial.print("A19="); Serial.println(A19);
  Serial.print("LED="); Serial.println(LED_BUILTIN);
  Serial.print("RVB="); Serial.println(RGB_BUILTIN);
  Serial.print("LUM="); Serial.println(RGB_BRIGHTNESS);
  Serial.print("MI="); Serial.println(analogRead(4));
  Serial.print("MAX="); Serial.println(analogRead(5));
  Serial.print("MV="); Serial.println(analogReadMilliVolts(4));
  analogSetAttenuation(ADC_6db);
  Serial.print("ATT="); Serial.println(analogRead(4));
  digitalWrite(LED_BUILTIN, HIGH);
  rgbLedWrite(RGB_BUILTIN, 0, 40, 0);
}
void loop() {
  delay(100);
}
