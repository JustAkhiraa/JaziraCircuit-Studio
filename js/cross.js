// Les relevés Wokwi sont des observations fixes. Les résultats locaux sont recalculés séparément.
function crossTests(){
 const g='GND.1',v='5V',power={GND:g,VCC:v},i2c={...power,SDA:'A4',SCL:'A5'},cases={}
 const input=`void setup(){
 Serial.begin(115200);
 pinMode(2,OUTPUT);pinMode(3,OUTPUT);
 pinMode(4,INPUT_PULLUP);pinMode(5,INPUT_PULLUP);
 for(int i=0;i<4;i++){
  digitalWrite(2,i/2);digitalWrite(3,i%2);delay(50);
  Serial.print("OCT");Serial.print(i);Serial.print("=");
  Serial.print(digitalRead(4));Serial.print(digitalRead(5));
  Serial.print("/");Serial.println(analogRead(A0));
 }
 Serial.println("END");
}
void loop(){delay(1000);}`
 const output=`void setup(){
 Serial.begin(115200);
 pinMode(2,OUTPUT);pinMode(3,OUTPUT);
 digitalWrite(2,HIGH);digitalWrite(3,LOW);delay(50);
 Serial.print("OCT0=");Serial.print(digitalRead(2));Serial.println(digitalRead(3));
 Serial.println("END");
}
void loop(){delay(1000);}`
 const scan=`#include <Wire.h>
void setup(){
 Serial.begin(115200);
 Wire.begin();
 delay(50);
 for(int i=8;i<120;i++){
  Wire.beginTransmission(i);
  if(Wire.endTransmission()==0) Serial.println(i);
 }
 Serial.println("STOPSCAN");
}
void loop(){delay(1000);}`
 function fixture(id,links,result,attrs={},mode='D4',extra=[]){
 const visual=mode==='Visuel'
 const diagram={version:1,editor:'wokwi',parts:[{type:'wokwi-arduino-uno',id:'cpu',top:0,left:0,attrs:{}},{type:exchangeTypes[id],id:'unit',top:visual?-78:0,left:visual?110:380,attrs},...extra],connections:Object.entries(links).map(([k,u])=>[k.includes(':')?k:'unit:'+k,String(u).includes(':')?u:'cpu:'+u,'green',[]]),dependencies:{}}
 cases[id]={diagram,mode,result,source:mode==='I²C'?scan:mode==='D2 D3'||visual?output:input}
 }
 for(const [id,y] of Object.entries({and2:'0001',or2:'0111',xor2:'0110',nand2:'1110',nor2:'1000',xnor2:'1001'}))fixture(id,{A:2,B:3,OUT:4},y)
 fixture('inv',{IN:2,OUT:4},'1100');fixture('mux',{A:2,B:g,SEL:3,OUT:4},'0010')
 for(const t of ['dff','dfr','dfsr'])fixture(t,{D:2,CLK:3,Q:4,...(t!=='dff'?{R:g}:{}),...(t==='dfsr'?{S:g}:{})},t==='dfsr'?'1001':'0001')
 for(const t of ['pot','slider'])fixture(t,{...power,SIG:'A0'},'512',{value:'512'},'ADC')
 fixture('ldr',{...power,AO:'A0',DO:4},'250',{lux:'500'},'ADC')
 fixture('ntc',{...power,OUT:'A0'},'512',{temperature:'25'},'ADC')
 fixture('gas',{...power,AOUT:'A0',DOUT:4},'907',{ppm:'400'},'ADC')
 fixture('stick',{...power,VERT:'A0',SEL:4},'512',{},'ADC')
 for(const [t,k,r] of [['motion','OUT','0000'],['sonar','ECHO','0000'],['dht','SDA','1111'],['ds','DQ','1111'],['ir','DAT','1111'],['encoder','CLK','1111']])fixture(t,{...power,[k]:4,...(t==='sonar'?{TRIG:2}:t==='encoder'?{DT:5}:{})},r)
 for(const t of ['button','smallButton'])fixture(t,{'1.l':g,'1.r':4,'2.r':5},'01010101',{},'D4 D5')
 fixture('toggle',{1:g,2:4,3:v},'0000');fixture('dip',{'1a':g,'1b':4},'1111')
 fixture('res',{1:2,2:4},'1111',{value:'220'})
 fixture('relay',{...power,IN:2,COM:g,NC:4,NO:5},'01011010',{},'D4 D5')
 fixture('dualRelay',{COIL1:2,COIL2:g,P1:g,NC1:4,NO1:5},'01011010',{},'D4 D5')
 fixture('keypad',{R1:g,C1:4,C2:5},'11111111',{},'D4 D5')
 for(const t of ['full','half','miniBB'])fixture(t,{'1t.a':2,'1t.e':4,'1b.f':5},'01011111',{},'D4 D5')
 fixture('supply',{VCC:4},'1111');fixture('ground',{GND:4},'0000');fixture('junction',{J:4,'cpu:2':'unit:J'},'0011')
 fixture('shiftOut',{...power,DS:2,SHCP:3,STCP:3,OE:g,MR:v,Q0:4,Q1:5},'11000010',{},'D4 D5')
 fixture('shiftIn',{...power,PL:g,CE:g,CP:3,D7:2,Q7:4,Q7_N:5},'11111010',{},'D4 D5')
 fixture('nlsf',{...power,SI:2,SCK:3,RCK:3,OE:g,SCLR:v,QA:4,QB:5},'11000010',{},'D4 D5')
 fixture('mux16',{...power,EN:g,S0:2,S1:g,S2:g,S3:g,I0:g,I1:v,SIG:4},'1111')
 for(const t of ['load5','load50'])fixture(t,{...power,SCK:2,DT:4},'1000',{type:t==='load5'?'5kg':'50kg'})
 fixture('driver',{VDD:v,VMOT:v,'GND.1':g,'GND.2':g,STEP:3,DIR:2,RESET:v,SLEEP:v,ENABLE:g,'1A':4,'2A':5},'10111110',{},'D4 D5')
 for(const [t,expected] of Object.entries({lcd:39,lcd20:39,oled:60,imu:104,baro:119,rtc:104,grove:60,touch:56})){
 fixture(t,t==='rtc'?{GND:g,'5V':v,SDA:'A4',SCL:'A5'}:t==='imu'?{...i2c,AD0:g}:i2c,String(expected),t.startsWith('lcd')?{pins:'i2c'}:{},'I²C')
 }
 fixture('led',{C:g,A:'r:2','r:1':2},'rouge',{color:'red'},'Visuel',[{type:'wokwi-resistor',id:'r',left:210,top:-50,attrs:{value:'220'}}])
 fixture('rgb',{COM:g,R:2,G:3},'rouge',{common:'cathode'},'Visuel')
 fixture('seven',{'COM.1':g,A:2,B:3},'A',{common:'cathode'},'Visuel')
 fixture('quad',{DIG1:g,A:2,B:3},'A',{digits:'4',common:'cathode'},'Visuel')
 fixture('bar',{A1:2,C1:g,A2:3,C2:g},'1',{},'Visuel')
 const parallel={VDD:v,VSS:g,RS:2,E:3,D4:6,D5:7,D6:8,D7:9,RW:g},px={...power,DIN:2},px2={VDD:v,VSS:g,DIN:2},tm={...power,CLK:2,DIO:3}
 const smoke={rfid:{'3.3V':'3.3V',GND:g,MOSI:2,SCK:3,MISO:6,SDA:7},servo:{GND:g,'V+':v,PWM:2},buzz:{1:g,2:2},bipolar:{'A+':2,'A-':g,'B+':3,'B-':g},twoAxis:{'A1+':2,'A1-':g,'B1+':3,'B1-':g},sd:{...power,DI:2,SCK:3,DO:7,CS:8},lcdParallel:parallel,lcdWide:parallel,tm,tmDP:tm,nokia:{...power,DIN:2,CLK:3,CE:8,DC:9},paper:{...power,DIN:2,CLK:3,CS:8,DC:9},tft:{...power,MOSI:2,SCK:3,CS:8,'D/C':9},maxLed:{...power,DIN:2,CLK:3,CS:8},pixel:px2,strip:px2,gridLed:px2,meter:px,ring:px,matrix:px,caption:{},logoMark:{},wifi:{},remote:{},osc:{CLK:4},probe8:{GND:g,D0:2,D1:3}}
 for(const [id,links] of Object.entries(smoke))fixture(id,links,id==='wifi'?'Offre payante':'10',({caption:{text:'Atelier'},tmDP:{type:'dp'},osc:{frequency:'1'}})[id]||{},'D2 D3')
 for(const id of models.filter(k=>exchangeTypes[k])){
 const type=exchangeTypes[id],pic=id.startsWith('pico'),st=id.startsWith('stm'),esp=id==='esp',x=id.startsWith('x')
 const prefix=pic?'GP':st||esp?'D':''
 const uart=pic||st||['uno','nano','mega','tiny'].includes(id)?null:esp||id==='s31'?'0':''
 const key=n=>id==='tiny'?'PB'+n:id==='xC6'?'D'+n:x?pins[id].find(p=>p.num===n)?.port:prefix+n
 const a=id==='tiny'?0:2,b=id==='tiny'?1:4
 const diagram={version:1,editor:'wokwi',parts:[{type,id:'esp',top:0,left:0,attrs:{}}],connections:[['esp:'+key(a),'esp:'+key(b),'green',[]],...(uart!==null?[['esp:TX'+uart,'$serialMonitor:RX','',[]],['esp:RX'+uart,'$serialMonitor:TX','',[]]]:[])],dependencies:{}}
 const source=`void setup(){
 Serial.begin(115200);
 delay(500);
 pinMode(${a},OUTPUT);pinMode(${b},INPUT);
 digitalWrite(${a}, HIGH); delay(50); Serial.print("${id}=");Serial.print(digitalRead(${b}));
 digitalWrite(${a}, LOW); delay(50); Serial.println(digitalRead(${b}));
}
void loop(){delay(1000);}`
 cases[id]={diagram,source,mode:'Boucle',result:['s3','esp38','esp','c3','c6','c5','uno','nano','mega','pico','pico2','pico2w','picow'].includes(id)?'10':id==='s31'?'Compilation FQBN':id==='tiny'?'Compilation échouée':'Sans mesure'}
 }
 for(const id of ['xC3','xC6','x3','tiny','stm32','stm64','s2m','h2','c61']){
 const first=cases[id],tiny=id==='tiny',pin=tiny?0:2,read=tiny?1:id==='xC6'?22:4
 const [a,b]=first.diagram.connections[0],g=id.startsWith('x')||tiny?'GND':'GND.1'
 const source=`void setup(){
 pinMode(${pin},OUTPUT);pinMode(${read},INPUT);
 digitalWrite(${pin},HIGH);delay(10);int hi=digitalRead(${read});
 digitalWrite(${pin},LOW);delay(10);int lo=digitalRead(${read});
 if(hi==1 && lo==0)digitalWrite(${pin},HIGH);
}
void loop(){delay(1000);}`
 const diagram={version:1,editor:'wokwi',parts:[{type:exchangeTypes[id],id:'cpu',top:0,left:0,attrs:{}},{type:'wokwi-led',id:'led',top:-70,left:150,attrs:{color:'green'}},{type:'wokwi-resistor',id:'r',left:140,top:15,attrs:{value:'330'}}],connections:[[a.replace('esp:','cpu:'),b.replace('esp:','cpu:'),'blue',[]],[a.replace('esp:','cpu:'),'r:2','green',[]],['led:A','r:1','green',[]],['led:C','cpu:'+g,'black',[]]],dependencies:{}}
 cases[id]={source,diagram,mode:'Boucle LED',result:id==='c61'?'Démarrage échoué':'vert',first}
 }
 for(const id of ['dfsr','shiftIn']){
 const first=cases[id],diagram=JSON.parse(JSON.stringify(first.diagram))
 diagram.connections.find(([a])=>a==='unit:'+(id==='dfsr'?'R':'PL'))[1]='cpu:6'
 const source=`void setup(){
 Serial.begin(115200);
 pinMode(2,OUTPUT);pinMode(3,OUTPUT);pinMode(6,OUTPUT);
 pinMode(4,INPUT_PULLUP);pinMode(5,INPUT_PULLUP);
 digitalWrite(6,HIGH);delay(5);digitalWrite(6,LOW);
 digitalWrite(2,HIGH);delay(5);digitalWrite(2,LOW);
 for(int i=0;i<4;i++){
  digitalWrite(2,i/2);digitalWrite(3,i%2);delay(50);
  Serial.print(digitalRead(4));Serial.print(digitalRead(5));
 }
 Serial.println(" FINISH");
}
void loop(){delay(1000);}`
 cases[id]={source,diagram,mode:'D4 D5 initialisés',result:id==='dfsr'?'01010111':'01011010',first}
 }
 const first=cases.mux16,diagram=JSON.parse(JSON.stringify(first.diagram))
 diagram.connections=diagram.connections.filter(([k])=>k!=='unit:SIG').concat([['unit:COM','cpu:A0','green',[]]])
 const source=cases.dfsr.source.replace('Serial.print(digitalRead(4));Serial.print(digitalRead(5));','Serial.print(analogRead(A0));Serial.print("/");').replace(' FINISH',' COMADC')
 cases.mux16={first,diagram,source,mode:'COM → A0',result:'0/0/1023/1023'}
 const lcdTest=`#include <LiquidCrystal.h>
LiquidCrystal lcd(2,3,6,7,8,9);
void setup(){
 lcd.begin(16,2);
 lcd.print("OPEN 42");
}
void loop(){delay(1000);}`
 const tmTest=`#include <TM1637Display.h>
#include <Servo.h>
TM1637Display tm(2,3);
void setup(){
 tm.setBrightness(5);
 tm.showNumberDec(1234);
}
void loop(){delay(1000);}`
 const servoTest=`#include <Servo.h>
Servo arm;
void setup(){
 arm.attach(2);
 arm.write(45);
}
void loop(){delay(1000);}`
 const pixelTest=`#include <Adafruit_NeoPixel.h>
Adafruit_NeoPixel px(1,2,NEO_GRB + NEO_KHZ800);
void setup(){
 px.begin();
 px.setPixelColor(0,255,0,0);
 px.show();
}
void loop(){delay(1000);}`
 const change=(id,mode,result,source,libs,left,top)=>{
 const q=cases[id];Object.assign(q,{mode,result,source,libs})
 Object.assign(q.diagram.parts[1],{left,top})
 }
 for(const id of ['lcdParallel','lcdWide']){
 change(id,'LCD','OPEN 42',lcdTest,'Adafruit NeoPixel\nLiquidCrystal\n',-67,-55)
 cases[id].diagram.connections.push(['unit:A','cpu:5V','green',[]],['unit:K','cpu:GND.1','green',[]])
 }
 const libs='Adafruit NeoPixel\nLiquidCrystal\nTM1637\nServo\n'
 for(const id of ['tm','tmDP'])change(id,'Chiffres','1234',tmTest,libs,-62,-58)
 change('servo','Position visuelle','diagonale',servoTest,libs,-62,-50)
 for(const id of ['pixel','strip','ring','gridLed','matrix','meter']){
 const matrix=['gridLed','matrix'].includes(id)
 change(id,id==='meter'?'Puissance':'Pixel 0',matrix?'Éteint':id==='meter'?'0,00 W':'rouge',pixelTest,libs,matrix?-49:-35,matrix?-58:-51)
 }
 for(const id of ['matrix','gridLed','meter']){
 const old=cases[id],isMeter=id==='meter',n=isMeter?1:64
 const diagram=JSON.parse(JSON.stringify(old.diagram))
 Object.assign(diagram.parts[0],{top:120,left:0})
 Object.assign(diagram.parts[1],{top:-90,left:60,attrs:isMeter?{}:{rows:'8',cols:'8'}})
 diagram.connections.forEach((w,i)=>w[2]=['red','black','green'][i])
 const source=`#include <Adafruit_NeoPixel.h>
Adafruit_NeoPixel px(${n},2,NEO_GRB + NEO_KHZ800);
void setup(){px.begin();}
void loop(){
 for(int i=0;i<${n};i++){px.setPixelColor(i,255,0,0);}
 px.show();delay(100);
}`
 cases[id]={first:old,diagram,source,mode:isMeter?'Puissance':'Trame 8 × 8',result:isMeter?'0,08 W':'64 rouges',libs:'Adafruit NeoPixel\n'}
 }
 const coil=`void setup(){
 for(int j=2;j<=5;j++)pinMode(j,OUTPUT);
 for(int i=0;i<20;i++){
  digitalWrite(2,i%4<2);digitalWrite(4,i%4>=2);
  digitalWrite(3,i%4==1 || i%4==2);digitalWrite(5,i%4==0 || i%4==3);
  delay(20);
 }
}
void loop(){delay(1000);}`
 for(const id of ['bipolar','twoAxis']){
 const n=id==='bipolar'?'':'1'
 fixture(id,{['A'+n+'+']:2,['A'+n+'-']:4,['B'+n+'+']:3,['B'+n+'-']:5},'')
 change(id,id==='bipolar'?'Pas':'Axe 1 visuel',id==='bipolar'?'19':'≈ 34°',coil,libs,-45,-58)
 }
 repeat8(cases)
 const networkTrial=adapterTrial8('wifi')
 networkTrial.diagram.parts.push({type:'wokwi-wifi-ap',id:'unit',left:155,top:-55,attrs:{ssid:'Atelier'}})
 cases.wifi={...networkTrial,source:networkTrial.source.replace('Wokwi-GUEST','Atelier'),mode:'Point d’accès Atelier',result:'Offre payante'}
 for(const id of ['s31','c61']){
 const diagram=JSON.parse(JSON.stringify(cases.c61.diagram)),suffix=id==='s31'?'0':''
 diagram.parts[0].type=exchangeTypes[id]
 diagram.connections.push(['cpu:TX'+suffix,'$serialMonitor:RX','',[]],['cpu:RX'+suffix,'$serialMonitor:TX','',[]])
 const source=`void setup(){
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
 Serial.print("OC ${id.toUpperCase()} GPIO2>4=");
 Serial.print(hi);Serial.println(lo);
 delay(900);
}`
 cases[id]={mode:'Boucle GPIO · binaire',source,diagram,result:'10',first:cases[id]}
 }
 return cases
}
function digitalMuxTrial(){
 const {diagram,source}=crossTests().mux16
 diagram.connections.find(w=>w[0]==='unit:COM')[1]='cpu:4'
 return {diagram,source:source.replace('Serial.print(analogRead(A0));Serial.print("/");','Serial.print(digitalRead(4));Serial.print(digitalRead(5));').replace(' COMADC',' COM_OK'),mode:'COM → D4',result:'01010101'}
}
function crossProject(id,digital=false,original=false){
 const sample=crossTests()[id]
 const q=original&&sample.first?sample.first:digital&&id==='mux16'?digitalMuxTrial():sample
 const p=fromDiagram(q.diagram,{'sketch.ino':q.source,...(q.libs?{'libraries.txt':q.libs}:{})})
 if(q.libs){
 const unit=p.parts.find(p=>p.id==='unit')
 const [x,y,w,h]=catalog[unit.type].box.split(' ').map(Number)
 unit.x=Math.round(162-x-w/2);unit.y=-90-y-h
 }
 if(q.mode==='Boucle LED'||q.mode==='Boucle GPIO · binaire'){
 const board=p.parts[0],r=p.parts.find(p=>p.id==='r'),d=p.parts.find(p=>p.id==='led')
 const [x,y,w]=catalog[id].box.split(' ').map(Number)
 d.x=board.x+x+w+120;d.y=board.y+y+55;r.x=d.x+16;r.y=d.y+120;r.rot=90
 }
 if(id==='led'){
 const r=p.parts.find(p=>p.id==='r'),d=p.parts.find(p=>p.id==='unit'),cpu=p.parts[0]
 d.x=cpu.x+150;d.y=cpu.y-140;r.x=cpu.x+300;r.y=cpu.y-78
 const link=p.wires.find(w=>w.includes('r:2'))
 if(link)link[3]=[[r.x+76,r.y],[r.x+76,d.y+44],[d.x+16,d.y+44]]
 }
 p.name='Comparaison · '+catalog[id].name+(original?' · premier essai':'')+(digital?' · COM numérique':'')
 return p
}

// Reprises avec mesure de la sortie du périphérique, au lieu de la seule commande D2 D3.
function repeat8(cases){
 const probe=`#include <SPI.h>
void putreg(int reg,int val){digitalWrite(10,LOW);SPI.transfer(reg);SPI.transfer(val);digitalWrite(10,HIGH);}
void setup(){
 Serial.begin(115200);pinMode(2,OUTPUT);pinMode(3,OUTPUT);pinMode(6,OUTPUT);
 pinMode(4,INPUT_PULLUP);pinMode(5,INPUT_PULLUP);
 digitalWrite(6,HIGH);delay(5);digitalWrite(6,LOW);
 digitalWrite(2,HIGH);delay(5);digitalWrite(2,LOW);
 for(int i=0;i<4;i++){digitalWrite(2,i/2);digitalWrite(3,i%2);delay(50);Serial.print(digitalRead(4));Serial.print(digitalRead(5));}
 Serial.println(" COM_OK");
 pinMode(7,INPUT);pinMode(6,INPUT_PULLUP);pinMode(10,OUTPUT);
 SPI.begin();putreg(15,0);putreg(9,0);putreg(11,7);putreg(12,1);putreg(1,129);putreg(8,129);
 tone(8,440,600);
 for(int i=0;i<6;i++){Serial.print(digitalRead(7));delay(250);}
 Serial.println(" CLK");
}
void loop(){if(digitalRead(6)==0){Serial.println("IR");delay(200);}}`
 const storage=`#include <SPI.h>
#include <SD.h>
void setup(){
 Serial.begin(115200);pinMode(7,OUTPUT);digitalWrite(7,HIGH);
 pinMode(10,OUTPUT);digitalWrite(10,HIGH);SPI.begin();delay(100);
 digitalWrite(10,LOW);SPI.transfer(0xEE);int v=SPI.transfer(0);
 digitalWrite(10,HIGH);Serial.print("VERSION=");Serial.println(v);
 if(SD.begin(10)){
  File f=SD.open("test.txt",FILE_WRITE);f.print("Z");f.close();
  File r=SD.open("test.txt");Serial.print("SD=");Serial.println(r.read());r.close();
 }
}
void loop(){delay(1000);}`
 const header=`#include <SPI.h>
void sendByte(int m,int b){digitalWrite(9,m);digitalWrite(10,LOW);SPI.transfer(b);digitalWrite(10,HIGH);}
void setup(){
 pinMode(10,OUTPUT);pinMode(9,OUTPUT);pinMode(7,OUTPUT);SPI.begin();
 digitalWrite(7,LOW);delay(50);digitalWrite(7,HIGH);delay(200);
`
 const display=header+` if(digitalRead(2)){
  sendByte(0,0x21);sendByte(0,0xB1);sendByte(0,0x04);sendByte(0,0x14);sendByte(0,0x20);sendByte(0,0x0C);
  sendByte(0,0x80);sendByte(0,0x40);for(int i=0;i<504;i++){sendByte(1,i<252?255:0);}
 }else if(digitalRead(3)){
  sendByte(0,0x11);delay(120);sendByte(0,0x3A);sendByte(1,0x55);sendByte(0,0x29);sendByte(0,0x2C);
  for(int i=0;i<12000;i++){sendByte(1,248);sendByte(1,0);}
 }else{
  sendByte(0,0x12);delay(200);sendByte(0,0x24);
  for(int i=0;i<4736;i++){sendByte(1,i<2368?0:255);}
  sendByte(0,0x22);sendByte(1,247);sendByte(0,0x20);
 }
}
void loop(){delay(1000);}`
 const paper=header+` sendByte(0,0x12);delay(200);sendByte(0,1);sendByte(1,39);sendByte(1,1);sendByte(1,0);
 sendByte(0,17);sendByte(1,3);sendByte(0,68);sendByte(1,0);sendByte(1,15);
 sendByte(0,69);sendByte(1,0);sendByte(1,0);sendByte(1,39);sendByte(1,1);
 sendByte(0,78);sendByte(1,0);sendByte(0,79);sendByte(1,0);sendByte(1,0);
 sendByte(0,36);for(int i=0;i<2368;i++){sendByte(1,0);}for(int i=0;i<2368;i++){sendByte(1,255);}
 sendByte(0,34);sendByte(1,247);sendByte(0,32);
}
void loop(){delay(1000);}`
 const g='GND.1',v='5V',power={VCC:v,GND:g}
 function use(id,mode,result,wires,source=probe,extra=[]){
  const first=cases[id],diagram=JSON.parse(JSON.stringify(first.diagram))
  diagram.parts[0].top=170
  Object.assign(diagram.parts[1],{left:60,top:-42})
  diagram.parts.push(...extra)
  diagram.connections=Object.entries(wires).map(([k,b])=>[k.includes(':')?k:'unit:'+k,'cpu:'+b,b===v?'red':b===g?'black':'green',[]])
  cases[id]={first,mode,result,source,diagram,libs:source===storage?'SD\n':''}
 }
 use('rfid','Registre 0x37','146',{'3.3V':'3.3V',GND:g,MISO:12,MOSI:11,SCK:13,SDA:10,RST:7},storage)
 use('sd','Écrire Z puis lire','90',{...power,DO:12,DI:11,SCK:13,CS:10},storage)
 use('nokia','Écran SPI','bas noir',{...power,DIN:11,CLK:13,CE:10,DC:9,RST:7,'cpu:2':v,'cpu:3':g},display)
 use('tft','Écran SPI','bande bleue en haut',{...power,MOSI:11,SCK:13,CS:10,'D/C':9,RST:7,LED:v,'cpu:2':g,'cpu:3':v},display)
 use('paper','Écran SPI','gauche noire',{...power,DIN:11,CLK:13,CS:10,DC:9,RST:7},paper)
 use('maxLed','Motif 8 × 8','4 coins',{...power,DIN:11,CLK:13,CS:10})
 cases.maxLed.diagram.parts[1].attrs.chain='1'
 use('buzz','Indicateur sonore','actif puis inactif',{1:g,2:8})
 use('osc','6 lectures D7','001100',{CLK:7})
 use('caption','Libellé','Atelier',{})
 use('logoMark','Repère graphique','visible',{})
 use('remote','Touches 1 puis 2','2 réceptions',{'ir:DAT':6,'ir:VCC':v,'ir:GND':g},'void setup(){Serial.begin(115200);pinMode(6,INPUT_PULLUP);} void loop(){if(digitalRead(6)==0){Serial.println("IR");delay(200);}}',[{type:'wokwi-ir-receiver',id:'ir',top:60,left:-110,attrs:{}}])
 use('probe8','Capture D0 et D1','8 échantillons',{GND:g,D0:2,D1:3})
}

// Les tests adaptés mesurent le retour GPIO, séparément des mesures natives.
const adaptedIds8=['s3cam','pi5','pi4','orange3','orange5','berry','banana0','green','bone','latte','delta','s2','p4','h21','h4','customChip','e22','motor','capacitor','stepper']
const fallback8=['s31','c61','wifi']
const repeated8=['rfid','sd','nokia','tft','paper','maxLed','buzz','osc','caption','logoMark','remote','probe8']
function adapterTrial8(id){
 const mega=['latte','delta'].includes(id),pin=id==='orange5'?47:['berry','banana0'].includes(id)?3:4
 const parts=[],connections=[]
 const add=(type,id,left,top,attrs={})=>parts.push({type,id,left,top,attrs})
 const wire=(a,b,color='green')=>connections.push([a,b,color,[]])
 const g='cpu:GND.2',v='cpu:3V3.1'
 add(mega?'wokwi-arduino-mega':'board-esp32-s3-devkitc-1','cpu',0,60)
 if(!mega){wire('cpu:TX','$serialMonitor:RX','');wire('cpu:RX','$serialMonitor:TX','')}
 const diagram={version:1,editor:'wokwi',parts,connections,dependencies:{}}
 if(id==='wifi')return {diagram,mode:'Réseau par défaut',source:`#include <WiFi.h>
void setup(){
 Serial.begin(115200);WiFi.begin("Wokwi-GUEST", "", 6);delay(5000);
 Serial.print("LINK=");Serial.println(WiFi.status()==WL_CONNECTED);
 WiFi.disconnect();delay(1000);Serial.print("LINK=");Serial.println(WiFi.status()==WL_CONNECTED);
}
void loop(){delay(1000);}`}
 add('wokwi-text','name',-50,-70,{text:id})
 const led=(src,ret,x,y)=>{
  add('wokwi-led','D',x,y,{color:'red'})
  add('wokwi-resistor','R',x-45,y+90,{value:'330'})
  wire(src,'R:2');wire('R:1','D:A');wire('D:C',ret,'black')
 }
 let mode=(mega?'Mega':'S3')+' · GPIO '+pin+' → 5'
 if(id==='e22'||id==='customChip'){
  add(id==='e22'?'wokwi-gate-and-2':'wokwi-gate-xor-2','unit',105,-90)
  wire('unit:A','cpu:4');wire('unit:B',id==='e22'?v:g);wire('unit:OUT','cpu:5')
  if(id==='customChip')led('unit:OUT',g,236,-110)
  mode=id==='e22'?'S3 · EN et alimentation → RDY':'S3 · XOR avec B à 0'
 }else if(id==='motor'||id==='capacitor'){
  add('wokwi-logic-analyzer','unit',95,-120)
  wire('unit:GND',g);wire('unit:D1',g)
  if(id==='motor'){
   wire('unit:D3',v);wire('unit:D0',v);wire('unit:D2','cpu:4');wire('cpu:4','cpu:5')
   mode='S3 · commande PWM, sans rotation'
  }else{
   add('wokwi-resistor','R',10,0,{value:'1000'})
   wire('unit:D0','R:1');wire('R:2','cpu:4');wire('R:1','cpu:5')
   mode='S3 · tension logique après 1 kΩ, sans charge RC'
  }
 }else if(id==='stepper'){
  add('wokwi-a4988','unit',-35,3);add('wokwi-stepper-motor','unitCoils',145,-125)
  for(const [k,u] of Object.entries({'GND.1':g,VDD:v,STEP:'cpu:4',DIR:v,SLEEP:v,RESET:v,VMOT:v,'GND.2':g,ENABLE:g,'1A':'unitCoils:A+','1B':'unitCoils:A-','2A':'unitCoils:B+','2B':'unitCoils:B-'}))wire('unit:'+k,u)
  wire('unit:STEP','cpu:5')
  mode='S3 · STEP sur A4988'
 }else{
  led('cpu:'+pin,'cpu:GND.1',165,-85);wire('cpu:'+pin,'cpu:5')
 }
 return {diagram,mode,source:`void setup(){
 Serial.begin(115200);pinMode(4,OUTPUT);pinMode(3,OUTPUT);pinMode(47,OUTPUT);pinMode(5,INPUT);delay(500);
}
void loop(){
 digitalWrite(4,HIGH);digitalWrite(3,HIGH);digitalWrite(47,HIGH);delay(40);
 Serial.print("READ=");Serial.print(digitalRead(5));delay(460);
 digitalWrite(4,LOW);digitalWrite(3,LOW);digitalWrite(47,LOW);delay(40);
 Serial.println(digitalRead(5));delay(460);
}`}
}
function adaptedProject8(id){
 const test=adapterTrial8(id),d=fromDiagram(test.diagram,{'sketch.ino':test.source})
 d.name='Adaptation · '+catalog[id].name
 return d
}
