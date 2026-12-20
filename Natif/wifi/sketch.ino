#include <WiFi.h>
void setup(){
 Serial.begin(115200);WiFi.begin("Atelier", "", 6);delay(5000);
 Serial.print("LINK=");Serial.println(WiFi.status()==WL_CONNECTED);
 WiFi.disconnect();delay(1000);Serial.print("LINK=");Serial.println(WiFi.status()==WL_CONNECTED);
}
void loop(){delay(1000);}