void setup(){
 Serial.begin(115200);
 pinMode(4,INPUT_PULLUP);
 pinMode(15,OUTPUT);
 pinMode(5,INPUT);
 pinMode(6,INPUT);
 pinMode(8,INPUT);
 pinMode(9,INPUT);
 pinMode(7,INPUT_PULLUP);
}
void loop(){
 digitalWrite(15,!digitalRead(4));
 Serial.print(digitalRead(4));
 Serial.print(digitalRead(15));
 Serial.print(" KY=");
 Serial.print(digitalRead(5));
 Serial.print(digitalRead(6));
 Serial.print(digitalRead(7));
 Serial.print(" GAS=");
 Serial.print(digitalRead(8));
 Serial.print(" PIR=");
 Serial.print(digitalRead(9));
 Serial.print(" ADC=");
 Serial.println(analogRead(2));
 delay(500);
}
