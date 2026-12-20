void setup(){
 Serial.begin(115200);
 pinMode(2,OUTPUT);
 pinMode(4,INPUT_PULLUP);
}
void loop(){
 digitalWrite(2,HIGH);delay(50);
 int hi=digitalRead(4);
 digitalWrite(2,LOW);delay(50);
 int lo=digitalRead(4);
 if(hi&&!lo)digitalWrite(2,HIGH);
 Serial.print("OC S31 GPIO2>4=");
 Serial.print(hi);Serial.println(lo);
 delay(900);
}