// Reference ESP32-S2 : demarrage, minuterie materielle, lecture analogique.
hw_timer_t *timer = NULL;
volatile int ticks = 0;
void IRAM_ATTR onTimer() { ticks++; }
void setup() {
  Serial.begin(115200);
  Serial.println("S2 BOOT");
  Serial.print("A3=");
  Serial.println(analogRead(3));
  Serial.print("A4=");
  Serial.println(analogRead(4));
  analogReadResolution(10);
  Serial.print("A3/10=");
  Serial.println(analogRead(3));
  Serial.print("MV3=");
  Serial.println(analogReadMilliVolts(3));
  timer = timerBegin(1000000);
  timerAttachInterrupt(timer, &onTimer);
  timerAlarm(timer, 100000, true, 0);
  unsigned long t0 = millis();
  delay(1050);
  Serial.print("TICKS=");
  Serial.println(ticks);
  Serial.print("DT=");
  Serial.println(millis() - t0);
}
void loop() { delay(10); }
