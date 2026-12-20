// Sortie D2 reliée à l'entrée D4 par une résistance de 220 Ω.
// Avec le rappel interne (environ 35 kΩ), une sortie à 0 V doit donner 0 : 5 V × 220 / 35 220 = 0,03 V.
void setup(){
 Serial.begin(115200);
 pinMode(2,OUTPUT);
 pinMode(4,INPUT_PULLUP);
 Serial.print("RAPPEL=");
 for(int i=0;i<4;i++){digitalWrite(2,i/2);delay(50);Serial.print(digitalRead(4));}
 Serial.println();
 pinMode(4,INPUT);
 Serial.print("SANS=");
 for(int i=0;i<4;i++){digitalWrite(2,i/2);delay(50);Serial.print(digitalRead(4));}
 Serial.println();
 Serial.println("END");
}
void loop(){delay(1000);}
