const int TEMPO1=1500;
const int TEMPO2=2000;
void setup(){
  Serial.begin(9600);
  randomSeed(analogRead(1));
  for(int i=2;i<=8;i++){
    pinMode(i,OUTPUT);
  }
}
void loop(){
  afficheDe(random(1,7));
  delay(TEMPO2);
  eteintDe();
  delay(TEMPO1);
}
void afficheDe(int nombre){
  Serial.println(nombre);
  if(nombre==1){
    digitalWrite(5,HIGH);
  }
  if(nombre==2){
    digitalWrite(4,HIGH);
    digitalWrite(6,HIGH);
  }
  if(nombre==3){
    digitalWrite(4,HIGH);
    digitalWrite(5,HIGH);
    digitalWrite(6,HIGH);
  }
  if(nombre==4){
    digitalWrite(2,HIGH);
    digitalWrite(4,HIGH);
    digitalWrite(6,HIGH);
    digitalWrite(8,HIGH);
  }
  if(nombre==5){
    digitalWrite(2,HIGH);
    digitalWrite(4,HIGH);
    digitalWrite(5,HIGH);
    digitalWrite(6,HIGH);
    digitalWrite(8,HIGH);
  }
  if(nombre==6){
    digitalWrite(2,HIGH);
    digitalWrite(3,HIGH);
    digitalWrite(4,HIGH);
    digitalWrite(6,HIGH);
    digitalWrite(7,HIGH);
    digitalWrite(8,HIGH);
  }
}
void eteintDe(){
  for(int i=2;i<=8;i++){
    digitalWrite(i,LOW);
  }
}
