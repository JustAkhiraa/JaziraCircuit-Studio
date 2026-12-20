// Réseau Wi-Fi ouvert : connexion, déconnexion, reconnexion, réseau absent, mauvais canal.
#include <WiFi.h>
#include <HTTPClient.h>
unsigned long start;
void onEvent(WiFiEvent_t event, WiFiEventInfo_t info) {
  Serial.printf("EVENT=%d\n", (int)event);
  if (event == ARDUINO_EVENT_WIFI_STA_DISCONNECTED) Serial.printf("REASON=%d\n", info.wifi_sta_disconnected.reason);
}
void show(const char *name) {
  Serial.printf("%s=%d\n", name, (int)WiFi.status());
}
void waitLink(const char *name, unsigned long limit) {
  start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < limit) delay(10);
  Serial.printf("%s=%lu\n", name, millis() - start);
}
void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println("BEGIN");
  show("BEFORE");
  WiFi.onEvent(onEvent);
  WiFi.mode(WIFI_STA);
  delay(100);
  show("MODE");
  int n = WiFi.scanNetworks();
  Serial.printf("NETWORKS=%d\n", n);
  for (int i = 0; i < n; i++) Serial.printf("NET=%s/%d/%d\n", WiFi.SSID(i).c_str(), (int)WiFi.channel(i), (int)WiFi.encryptionType(i));
  Serial.printf("BEGIN_RETURNS=%d\n", (int)WiFi.begin("Wokwi-GUEST", "", 6));
  waitLink("CONNECT_MS", 10000);
  show("CONNECTED");
  Serial.println("IP=" + WiFi.localIP().toString());
  Serial.println("GATEWAY=" + WiFi.gatewayIP().toString());
  Serial.println("MASK=" + WiFi.subnetMask().toString());
  Serial.println("DNS=" + WiFi.dnsIP().toString());
  Serial.printf("CHANNEL=%d\n", (int)WiFi.channel());
  Serial.printf("RSSI=%d\n", (int)WiFi.RSSI());
  Serial.println("SSID=" + WiFi.SSID());
  HTTPClient http;
  http.begin("http://" + WiFi.localIP().toString() + ":81/");
  Serial.printf("REFUSED=%d\n", http.GET());
  http.end();
  Serial.printf("DISCONNECT_RETURNS=%d\n", (int)WiFi.disconnect());
  delay(1000);
  show("DISCONNECTED");
  Serial.println("IP=" + WiFi.localIP().toString());
  http.begin("http://192.0.2.10/");
  Serial.printf("OFFLINE=%d\n", http.GET());
  http.end();
  Serial.printf("RECONNECT_RETURNS=%d\n", (int)WiFi.reconnect());
  waitLink("RECONNECT_MS", 10000);
  show("RECONNECTED");
  Serial.println("IP=" + WiFi.localIP().toString());
  WiFi.disconnect();
  delay(500);
  WiFi.setAutoReconnect(false);
  WiFi.begin("Reseau-absent", "");
  waitLink("ABSENT_MS", 6000);
  show("ABSENT");
  WiFi.disconnect();
  delay(500);
  WiFi.begin("Wokwi-GUEST", "", 11);
  waitLink("CHANNEL_MS", 6000);
  show("WRONG_CHANNEL");
  WiFi.disconnect();
  delay(500);
  WiFi.begin("Wokwi-GUEST", "cle-de-trop");
  waitLink("KEY_MS", 6000);
  show("KEY_ON_OPEN");
  Serial.println("FINISH");
}
void loop() {
  delay(1000);
}
