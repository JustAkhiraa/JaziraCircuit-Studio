// Reference ESP32-P4 : ecran OLED SSD1306 sur I2C (SDA 7, SCL 8), motif fixe.
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
Adafruit_SSD1306 display(128, 64, &Wire, -1);
void setup() {
  Serial.begin(115200);
  Serial.println("P4 BOOT");
  Wire.begin(7, 8);
  Wire.beginTransmission(0x3C);
  Serial.print("ACK=");
  Serial.println(Wire.endTransmission());
  Serial.print("OLED=");
  Serial.println(display.begin(SSD1306_SWITCHCAPVCC, 0x3C));
  display.clearDisplay();
  display.drawRect(0, 0, 128, 64, SSD1306_WHITE);
  for (int i = 0; i < 8; i++) {
    for (int j = 0; j < 4; j++) {
      if ((i + j) % 2 == 0) display.fillRect(8 + i * 14, 4 + j * 14, 12, 12, SSD1306_WHITE);
    }
  }
  display.drawLine(0, 63, 127, 0, SSD1306_WHITE);
  display.display();
  Serial.println("MOTIF");
}
void loop() { delay(10); }
