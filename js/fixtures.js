// Montages indépendants, communs à la page d'essais et aux vérifications.
function testProject(t){
 const name='Essai · '+catalog[t].name
 if(models.includes(t))return starterData(t,'ino',name,true)
 if(t==='dht')return {...exampleProject(1),name}
 if(['led','res','button','smallButton'].includes(t)){
  const d=redExample()
  if(t==='smallButton')d.parts.find(p=>p.id==='B').type=t
  return {...d,name}
 }
 const d=starterData('s3','ino',name,false)
 const cpu=d.parts[0]
 cpu.x=475;cpu.y=72
 function put(type,id,x,y,options={}){
  const q={id,type,x,y,anodeRight:true,rowContacts:true,value:220,color:'#f3262c',common:'cathode',...options}
  initializeExtra(q)
  d.parts.push(q)
  return q
 }
 const unit=put(t,'unit',65,238)
 const wire=(a,b,c=2)=>d.wires.push([a,b,c,[]])
 const gpio=n=>'cpu:'+pins.s3.find(k=>k.num===n).id
 const hi='cpu:l0',lo='cpu:r0'
 const connect=(pin,ref)=>wire('unit:'+pin,typeof ref==='number'?gpio(ref):ref,ref===hi?0:ref===lo?1:2)
 const ledAt=(s,g=lo)=>{
  put('res','R',238,463,{value:330})
  put('led','D',85,448)
  wire(s,'R:2');wire('R:1','D:A',0);wire('D:K',g,1)
 }
 let body='Serial.println(digitalRead(4));',setup='pinMode(4, INPUT);'
 const output=(n=4)=>{
  setup='pinMode('+n+', OUTPUT);'
  body='digitalWrite('+n+', HIGH);\n  delay(500);\n  digitalWrite('+n+', LOW);'
 }
 if(['miniBB','full','half'].includes(t)){
  cpu.x=120;cpu.y=-275
  unit.y=210
  connect('j1',hi);connect('a1',lo)
  ledAt('unit:f1','unit:e1')
  for(const p of d.parts)if(['led','res'].includes(p.type))p.y+=180
  body='Serial.println("LED sur deux groupes de cinq");'
 }else if(['supply','ground','junction','toggle','dip'].includes(t)){
  d.parts.shift()
  if(t!=='supply')put('supply','power',16,0)
  if(t!=='ground')put('ground','earth',360,0)
  if(t==='supply')unit.y=0
  if(t==='ground'){unit.x=360;unit.y=0}
  const src=(t==='supply'?'unit':'power')+':VCC'
  let out=src
  if(t==='junction'){connect('J',src);out='unit:J'}
  if(t==='toggle'){connect('2',src);out='unit:3'}
  if(t==='dip'){connect('1a',src);out='unit:1b'}
  ledAt(out,(t==='ground'?'unit':'earth')+':GND')
 }else if(logicTable[t]){
  const ins=logicTable[t][1]
  if(ins)ins.split(' ').forEach((k,i)=>connect(k,k==='CLK'||(!i&&!t.startsWith('df'))?4:k==='D'||k==='B'&&['and2','nand2'].includes(t)?hi:lo))
  ledAt('unit:Q');output()
  if(t==='osc')unit.frequency=1
 }else{
  const supply=key=>pins[t].some(k=>k.id===key)
  for(const k of ['GND','GND.1','VSS'])if(supply(k))connect(k,lo)
  for(const k of ['VCC','3V3','VDD','5V','VMOT'])if(supply(k))connect(k,['5V','VMOT'].includes(k)?'cpu:l20':hi)
  const bus=requiredBus[t]||({rfid:'SDA SCK MOSI MISO',lcd:'SDA SCL',oled:'SDA SCL',matrix:'DIN',encoder:'A B',sonar:'TRIG ECHO'})[t]
  if(bus)bus.split(' ').forEach((k,i)=>connect(k,[4,5,6,7,15,16,17,18][i]))
  if(requiredBus[t]){
   if(sensorLevels[t]||t==='rtc')body='Serial.println(sensorValue("'+t+'"));'
   else if(t==='sd')body='cardWrite("ESSAI", "OK");\n  Serial.println(cardRead("ESSAI"));'
   else if(t==='ir'){put('remote','remote',80,30);body='Serial.println(irRead());'}
   else if(['pixels','ring'].includes(moduleTypes[t].style))body='setPixel(0, 0, 255, 64);'
   else body='screenPrint("Bonjour", "JaziraCircuit");'
  }
  switch(t){
   case 'rgb':case 'seven':case 'quad':case 'bar':
   connect(({bar:'C1',quad:'DIG1'})[t]||'COM',lo)
   connect(({bar:'A1',rgb:'R'})[t]||'A',4);output();break
   case 'probe8':connect('D0',4);connect('D1',hi);connect('D2',lo);output();break
   case 'pot':case 'slider':case 'ntc':case 'ldr':case 'gas':case 'stick':
   connect(({ntc:'OUT',gas:'AOUT',stick:'X'})[t]||'SIG',4);body='Serial.println(analogRead(4));';break
   case 'e22':connect('EN',4);connect('RDY',5);output();body='digitalWrite(4,HIGH);\n  delay(40);\n  Serial.println(digitalRead(5));\n  delay(460);\n  digitalWrite(4,LOW);';break
   case 'motion':connect('OUT',4);break
   case 'oled':body='display("Bonjour");';break
   case 'matrix':body='pixel(0, 0, 255, 64);';break
   case 'lcd':body='lcdPrint("Bonjour");';break
   case 'rfid':body='Serial.println(badgeId());';break
   case 'encoder':body='Serial.println(encoder());';break
   case 'keypad':'R1 R2 R3 R4 C1 C2 C3 C4'.split(' ').forEach((k,i)=>connect(k,[4,5,6,7,15,16,17,18][i]));body='Serial.println(keypad());';break
   case 'sonar':setup='pinMode(4, OUTPUT);';body='digitalWrite(4, HIGH);\n  delayMicroseconds(10);\n  digitalWrite(4, LOW);\n  Serial.println(pulseIn(5, HIGH));';break
   case 'servo':connect('SIG',4);body='servoWrite(4, 45);\n  delay(500);\n  servoWrite(4, 135);';break
   case 'buzz':connect('SIG',4);output();break
   case 'relay':connect('SIG',4);connect('COM',hi);ledAt('unit:NO');output();break
   case 'dualRelay':connect('COIL1',4);connect('COIL2',lo);connect('P1',hi);ledAt('unit:NO1');output();break
   case 'mux16':
   connect('I0',lo);connect('I1',hi);connect('EN',lo);connect('S0',4)
   for(const k of ['S1','S2','S3'])connect(k,lo)
   ledAt('unit:SIG');output();break
   case 'shiftOut':case 'nlsf':{
    const alt=t==='nlsf'
    connect(alt?'SI':'DS',6);connect(alt?'SCLR':'MR',hi);connect('OE',lo);connect(alt?'SCK':'SHCP',4);connect(alt?'RCK':'STCP',5)
    ledAt(alt?'unit:QA':'unit:Q0')
    setup='pinMode(4, OUTPUT);\n  pinMode(5, OUTPUT);\n  pinMode(6, OUTPUT);'
    body='digitalWrite(5, LOW);\n  shiftOut(6, 4, MSBFIRST, 0xA5);\n  digitalWrite(5, HIGH);';break
   }
   case 'shiftIn':connect('PL',lo);connect('D7',hi);connect('CE',lo);ledAt('unit:Q7');body='Serial.println("D7 vers Q7");';break
   case 'motor':connect('IN1',hi);connect('IN2',lo);connect('PWM',4);output();break
   case 'driver':connect('SLEEP',hi);connect('RESET',hi);connect('ENABLE',lo);ledAt('unit:2B')
   case 'stepper':connect('STEP',4);connect('DIR',hi);output();break
   case 'bipolar':case 'twoAxis':
   for(const axis of t==='bipolar'?['']:['1','2']){
    connect('A'+axis+'+',4);connect('A'+axis+'-',lo);connect('B'+axis+'+',5);connect('B'+axis+'-',lo)
   }
   setup='pinMode(4, OUTPUT);\n  pinMode(5, OUTPUT);'
   body='digitalWrite(4, HIGH);\n  delay(100);\n  digitalWrite(5, HIGH);\n  delay(100);\n  digitalWrite(4, LOW);\n  delay(100);\n  digitalWrite(5, LOW);';break
   case 'capacitor':put('res','R',255,178,{value:1000});connect('1','R:1');wire('R:2',gpio(4));connect('2',lo);output();break
   // 15 mA dans la bobine, avec sa diode de roue libre.
   // Touche sur une broche tactile : la mesure est comparée au repos, la LED suit le doigt.
   case 'touchPad':connect('1',7);setup='pinMode(4, OUTPUT);';body='int mesure = touchRead(7);\n  Serial.println(mesure);\n  digitalWrite(4, mesure > 45000);';ledAt(gpio(4));break
   case 'inductor':unit.ohms=220;put('diode','DR',255,178);connect('1',4);connect('2',lo);wire('DR:K','unit:1',0);wire('DR:A','unit:2',1);output();break
   case 'diode':connect('A',4);ledAt('unit:K');output();break
   case 'remote':put('ir','receiver',92,38);wire('receiver:VCC',hi,0);wire('receiver:GND',lo,1);wire('receiver:DAT',gpio(4));unit.value=0;body='Serial.println(irRead());';break
   case 'caption':unit.note='Montage A';body='Serial.println("Texte modifiable dans les options");';break
   case 'logoMark':unit.note='Repère 01';unit.color='#8d72ff';body='Serial.println("Repère 01");';break
   case 'wifi':unit.note='Atelier';unit.enabled=true;body='Serial.println(wifiConnected("Atelier"));';break
   case 'customChip':unit.logic='XOR';connect('P1',4);connect('P2',lo);ledAt('unit:P3');output();break
  }
 }
 if(!d.parts.includes(cpu))d.files['sketch.ino']='// Circuit autonome. Lance la simulation sans carte.'
 else d.files['sketch.ino']='// Essai local · '+catalog[t].name+'\nvoid setup() {\n  Serial.begin(115200);\n  '+setup+'\n}\n\nvoid loop() {\n  '+body+'\n  delay(500);\n}'
 return d
}

// Projets d'étude autonomes, également exécutés dans tests/peripheriques.cjs
const lessonList={
 maxLed:['MAX7219 · LED par registre','Observe une diagonale pilotée par SPI, puis déplace-la en modifiant le décalage.'],
 imu:['MPU6050 · Accélération X','Dans Série, une accélération de −0,5 g donne −8192. Ajuste le curseur du module.'],
 rtc:['DS1307 · Horloge','Les secondes démarrent à 58 puis passent par zéro. Le programme convertit les chiffres BCD.'],
 wifi:['ESP32 · Point d’accès local','Vérifie le nom, puis désactive le point d’accès pour voir la déconnexion dans Série. Aucun trafic réseau.'],
 chain:['NeoPixel · Deux modules en série','Les six premières LED s’allument en rouge. Le signal de DOUT alimente les dix LED bleues de l’anneau.'],
 meter:['Jauge · Puissance et cadence','Un pixel rouge est rafraîchi toutes les 100 ms. Essaie ensuite (255,255,255).'],
 gridLed:['WS2812 · Matrice 8 × 8','Les 64 points utilisent la trame complète du comparatif Wokwi.']
}
function lessonProject(t){
 let d
 if(t==='chain'){
  const layout=crossTests().gridLed.diagram
  Object.assign(layout.parts[1].attrs,{layout:'serpentine',rows:'2',cols:'3'})
  layout.parts.push({id:'extra',type:'wokwi-led-ring',attrs:{pixels:'10'},left:205,top:-90})
  for(const [k,to,color] of [['DIN','unit:DOUT','green'],['VCC','cpu:5V','red'],['GND','cpu:GND.1','black']])layout.connections.push(['extra:'+k,to,color,[]])
  d=fromDiagram(layout,{'sketch.ino':`#include <Adafruit_NeoPixel.h>
Adafruit_NeoPixel px(16, 2, NEO_GRB + NEO_KHZ800);
void setup(){
  px.begin();
  px.setBrightness(160);
}
void loop(){
  for(int i=0;i<16;i++){
    if(i<6) px.setPixelColor(i,255,0,0);
    else px.setPixelColor(i,0,40,255);
  }
  px.show();
  delay(100);
}`,'libraries.txt':'Adafruit NeoPixel\n'})
 }else if(['meter','gridLed'].includes(t))d=crossProject(t)
 else if(t==='wifi'){
  d=testProject(t)
  d.files['sketch.ino']=`#include <WiFi.h>
void setup(){
  Serial.begin(115200);
  WiFi.begin("Atelier");
}
void loop(){
  if(WiFi.status()==WL_CONNECTED){
    Serial.println(WiFi.SSID());
    Serial.println(WiFi.localIP());
  }else Serial.println("Hors ligne");
  delay(1000);
}`
 }else if(t==='maxLed'){
  d=testProject(t)
  d.files['sketch.ino']=`#include <SPI.h>
void reg(int address,int value){
  digitalWrite(6, LOW);
  SPI.transfer(address);
  SPI.transfer(value);
  digitalWrite(6, HIGH);
}
void setup(){
  pinMode(6, OUTPUT);
  SPI.begin(5, -1, 4, 6);
  reg(12,1);
  reg(11,7);
  reg(10,12);
}
void loop(){
  for(int i=0;i<8;i++){
    reg(i+1, 128 >> i);
  }
  delay(500);
}`
 }else{
  d=crossProject(t)
  if(t==='imu')d.parts.find(p=>p.id==='unit').value=-.5
  const imu=t==='imu'
  d.files['sketch.ino']=`#include <Wire.h>
void setup(){
  Serial.begin(115200);
  Wire.begin();
  Wire.beginTransmission(0x68);
  Wire.write(${imu?'0x6B':'0'});
  Wire.write(${imu?'0':'0x58'});
  Wire.endTransmission();
}
void loop(){
  Wire.beginTransmission(0x68);
  Wire.write(${imu?'0x3B':'0'});
  Wire.endTransmission(false);
  Wire.requestFrom(0x68, ${imu?2:1});
  if(Wire.available()){
    ${imu?'int hi = Wire.read();\n    int lo = Wire.read();\n    Serial.println(int16_t((hi << 8) | lo));':'int s = Wire.read() & 127;\n    Serial.println((s >> 4)*10 + (s & 15));'}
  }
  delay(500);
}`
 }
 d.name=lessonList[t][0]
 return d
}
