// Bibliothèques d'écrans, de rubans et de capteurs : mêmes résultats que le vrai code (tests/ecrans-cas.json,
// fabriqué par outils/ecrans-cas.py), et mêmes octets reçus par les pièces.
const { readFileSync }=require('node:fs'),{ join }=require('node:path'),{ runInNewContext }=require('node:vm'),assert=require('node:assert/strict')
const list=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
const source=[...list,'library-index','libraries'].map(n=>readFileSync(join(__dirname,'..','js',n+'.js'),'utf8')).join('\n;\n')
const store=()=>({getItem:()=>null,setItem(){},removeItem(){},key:()=>null,length:0}),cas=JSON.parse(readFileSync(join(__dirname,'ecrans-cas.json'),'utf8'))
const done=runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{},traceTick=()=>{};("+checks.toString()+')()',{assert,cas,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast(){},setTimeout,clearTimeout,TextEncoder,TextDecoder,performance,matchMedia:()=>({matches:false}),structuredClone,URL,Blob})
done.catch(e=>{console.error(e);process.exit(1)})
async function checks(){
 let count=0;const same=(a,b,why)=>assert.equal(JSON.stringify(a),JSON.stringify(b),why)
 const group=async(name,run)=>{await run();count++;console.log('· '+name)}
 const wire=(id,map,board)=>Object.entries(map).map(([k,v])=>[id+':'+k,'A:'+(typeof v==='number'?pins[board].find(p=>p.num===v):pins[board].find(p=>p.label===v)).id,2,[]])
 function start(text,pieces=[],board='esp',more={}){
  parts=[{id:'A',type:board,x:0,y:0,rot:0,active:true},...pieces.map(([type,,extra],i)=>({id:'M'+(i||''),type,x:400,y:i*200,rot:0,enabled:true,...extra}))]
  wires=pieces.flatMap(([,map],i)=>wire('M'+(i||''),map,board));files={'sketch.ino':text};lab=more;activeFile='sketch.ino';code.value=text;enabledLibs=['OLED','DHT','Servo','RFID','Sonar'];vm=null;pressed=new Set();prepareRun()
 }
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end&&!vm.error)runTo(Math.min(end,vm.now+20),false);if(vm.error)throw Error(vm.error)}
 const log=()=>vm.log.map(e=>e.text).join('').replace(/\r/g,'').trim()
 const P3={VCC:'3V3',GND:'GND'},P5={VCC:'5V',GND:'GND'},lcdPins={RS:12,E:11,D4:5,D5:4,D6:3,D7:2,VSS:'GND',VDD:'5V',V0:'GND',RW:'GND',A:'5V',K:'GND'}

 await group('NeoPixel : ColorHSV et gamma32',()=>{
  let i=0;for(let h=0;h<65536;h+=1327)for(const v of [255,100,7])assert.equal(neoHSV(h,v===100?180:255,v),cas.ruban.hsv[i++])
  for(let k=0;k<40;k++)assert.equal(neoGamma32(Math.imul(k*104729,977)>>>0),cas.ruban.gamma[k])
 })
 await group('NeoPixel : octets gardés, luminosité, ordre des couleurs, arc-en-ciel',()=>{
  const c=cas.ruban.etats,check=(s,name)=>{const e=c.find(x=>x.nom===name);same(s.px.map(v=>v&255),e.octets,name);same(Array.from({length:s.n},(_,i)=>neoMethod(null,s,'getPixelColor',[i])),e.lus,name+' relu')}
  const strip=(n,t)=>panelNew('Adafruit_NeoPixel',[n,6,t]),on=s=>(op,...a)=>neoMethod(null,s,op,a)
  const a=strip(4,82),f=on(a);f('setPixelColor',0,255,100,3);f('setPixelColor',1,0x102030);check(a,'grb');f('setBrightness',50);check(a,'baisse');f('setPixelColor',2,200,200,1);f('setPixelColor',9,1,1,1);check(a,'pose');f('setBrightness',255);check(a,'remonte');f('setBrightness',0);check(a,'zero')
  const b=strip(3,6);on(b)('setPixelColor',0,255,100,3);on(b)('fill',0x00FF00,1,5);check(b,'rgb')
  const w=strip(3,210);on(w)('setPixelColor',0,1,2,3,4);on(w)('setPixelColor',1,0xAA112233);on(w)('setPixelColor',2,9,8,7);check(w,'grbw')
  const d=strip(8,82),g=on(d);g('rainbow',5000);check(d,'arc');g('setBrightness',80);g('rainbow',40000,-2,200,150,0);check(d,'arc2');g('updateLength',2);check(d,'court');g('updateType',210);check(d,'type')
 })
 await group('NeoPixel dans un croquis : objet créé par new, couleur passée à une fonction, mauvais ordre visible',()=>{
  start('#include "Adafruit_NeoPixel.h"\nAdafruit_NeoPixel *r;\nvoid peint(uint32_t c){for(uint16_t i=0;i<r->numPixels();i++){r->setPixelColor(i,c);}r->show();}\nvoid setup(){r=new Adafruit_NeoPixel(3,5,NEO_GRB+NEO_KHZ800);r->begin();peint(r->Color(16,8,24));delay(100);peint(Adafruit_NeoPixel::Color(1,2,3));}\nvoid loop(){}',[['ring',{DIN:5,...P3},{pixels:3}]])
  advance(20);same(vm.frames.get('M').slice(0,3),['rgb(16,8,24)','rgb(16,8,24)','rgb(16,8,24)']);advance(120);assert.equal(vm.frames.get('M')[2],'rgb(1,2,3)')
  start('#include <Adafruit_NeoPixel.h>\nAdafruit_NeoPixel r(3,5,NEO_RGB);\nvoid setup(){r.begin();r.setPixelColor(0,200,0,0);r.show();}\nvoid loop(){}',[['ring',{DIN:5,...P3},{pixels:3}]])
  advance(20);assert.equal(vm.frames.get('M')[0],'rgb(0,200,0)','un ruban GRB montre du vert quand le programme annonce RGB')
 })
 await group('TM1637 : octets de chaque appel, luminosité',()=>{
  for(const c of cas.chiffres){
   const m=c.appel.match(/^d\.(\w+)\((.*)\)$/),args=m[2]?m[2].split(',').map(v=>JSON.parse(String(/true|false/.test(v)?+/true/.test(v):Number(v)))):[]
   if(m[1]!=='clear'){let at=[...cas.chiffres].indexOf(c);if(at>=cas.chiffres.length-3)continue}
   const seen=[],s={b:13,clk:2,dio:3,net:1,part:{id:'M',type:'tm'}},fake={port:{root:1}},keep=tmSend
   tmSend=(vm,p,list,pos,control)=>seen.push(0x40,0xC0|pos,...list,0x80|control);try{tmMethod(fake,s,m[1],args)}finally{tmSend=keep}
   same(seen,c.octets,c.appel)
  }
  start('#include <TM1637Display.h>\nTM1637Display d(2,3);\nconst uint8_t mot[]={SEG_B|SEG_C|SEG_D|SEG_E|SEG_G,SEG_C|SEG_D|SEG_E|SEG_G};\nvoid setup(){d.showNumberDec(12);delay(50);d.setBrightness(3);d.showNumberDecEx(1234,0b01000000);delay(50);d.setSegments(mot,2,1);}\nvoid loop(){}',[['tm',{CLK:2,DIO:3,...P5}]],'uno')
  advance(30);assert.equal(vm.brightness.get('M'),0);assert(vm.tips.has('M'));advance(50);assert.equal(vm.brightness.get('M'),.5);assert(!vm.tips.has('M'));same(vm.segments.get('M'),[6,219,79,102]);advance(60);same(vm.screens.get('M'),['1do4'])
 })
 await group('DHT : indice de chaleur, types DHT11 et DHT22, deux secondes entre deux mesures',()=>{
  for(const [t,h,c,f] of cas.capteur){assert(Math.abs(dhtHeat(t,h,0)-c)<1e-4,t+' °C '+h+' %');assert(Math.abs(dhtHeat(dhtCtoF(t),h,1)-f)<1e-4)}
  const sketch=type=>'#include "DHT.h"\nDHT d(4,'+type+');\nvoid setup(){Serial.begin(115200);d.begin();Serial.println(d.readTemperature());Serial.println(d.readHumidity());Serial.println(d.readTemperature(true));}\nvoid loop(){}'
  start(sketch('DHT22'),[['dht',{DATA:4,...P3},{temperature:-7.3,humidity:61.4}]]);advance(100);assert.equal(log(),'-7.30\n61.40\n18.86')
  start(sketch('DHT11'),[['dht',{DATA:4,...P3},{temperature:23.6,humidity:61.4,kind:'DHT11'}]]);advance(100);assert.equal(log(),'24.00\n61.00\n75.20');assert(!vm.tips)
  start(sketch('DHT22'),[['dht',{DATA:4,...P3},{temperature:23.6,humidity:61.4,kind:'DHT11'}]]);advance(100);assert.notEqual(log().split('\n')[0],'23.60');assert.match(vm.tips.get('M'),/DHT11/)
  start(sketch('DHT22'));advance(100);assert.equal(log(),'nan\nnan\nnan')
  start('#include <DHT.h>\nDHT d(4,DHT22);\nvoid setup(){Serial.begin(115200);d.begin();}\nvoid loop(){Serial.println(d.readTemperature());delay(500);}',[['dht',{DATA:4,...P3},{temperature:20}]])
  advance(600);parts[1].temperature=30;advance(1000);assert.equal(log().split('\n').at(-1),'20.00');advance(1200);assert.equal(log().split('\n').at(-1),'30.00')
 })
 await group('DHT_Unified : mesures et fiche du capteur',()=>{
  start('#include <Adafruit_Sensor.h>\n#include <DHT.h>\n#include <DHT_U.h>\nDHT_Unified d(4,DHT22);\nvoid setup(){Serial.begin(115200);d.begin();sensor_t s;d.humidity().getSensor(&s);Serial.println(s.name);Serial.println(s.max_value);Serial.println(s.min_delay/1000);sensors_event_t e;d.temperature().getEvent(&e);if(isnan(e.temperature))Serial.println("rien");else Serial.println(e.temperature);d.humidity().getEvent(&e);Serial.println(e.relative_humidity);}\nvoid loop(){}',[['dht',{DATA:4,...P3},{temperature:21.5,humidity:48}]])
  advance(100);assert.equal(log(),'DHT22\n100.00\n2000\n21.50\n48.00')
 })
 await group('LCD I²C : signes créés, degré, curseur, rétroéclairage, défilement',()=>{
  const lcd=[['lcd',{SDA:21,SCL:22,...P3}]],text=body=>'#include <LiquidCrystal_I2C.h>\nLiquidCrystal_I2C lcd(0x27,16,2);\nbyte c[8]={0,10,31,31,14,4,0,0};\nvoid setup(){lcd.init();'+body+'}\nvoid loop(){}'
  start(text('lcd.print("sans lumiere");'),lcd);advance(1300);assert.equal(vm.lcdViews.get('M').light,false);assert.equal(vm.screens.get('M')[0],'sans lumiere')
  start(text('lcd.backlight();lcd.createChar(2,c);lcd.home();lcd.write(2);lcd.print(21.5,1);lcd.print((char)223);lcd.print("C");lcd.setCursor(0,1);lcd.print("é");lcd.printf("%03d",7);lcd.cursor();lcd.blink();'),lcd);advance(1300)
  const v=vm.lcdViews.get('M');assert.equal(v.light,true);same([...v.cg.slice(16,24)],[0,10,31,31,14,4,0,0]);same(v.rows[0].slice(0,7),[2,50,49,46,53,223,67]);assert.equal(vm.screens.get('M')[0].slice(1),'21.5°C')
  assert.equal(v.rows[1][0],0xC3,'une lettre accentuée part en deux octets, comme sur le vrai');same(v.cursor,{at:[1,5],line:true,blink:true})
  start(text('lcd.backlight();lcd.print("ABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOP");lcd.scrollDisplayLeft();'),lcd);advance(1300);same(vm.screens.get('M'),['BCDEFGHIJKLMNOPQ','P'])
  start(text('lcd.backlight();lcd.rightToLeft();lcd.setCursor(4,0);lcd.print("abc");lcd.noDisplay();delay(100);lcd.display();'),lcd);advance(1150);same(vm.screens.get('M'),['','']);advance(200);assert.equal(vm.screens.get('M')[0],'  cba')
 })
 await group('LCD parallèle et quatre lignes',()=>{
  start('#include <LiquidCrystal.h>\nLiquidCrystal lcd(12,11,5,4,3,2);\nvoid setup(){lcd.begin(16,2);lcd.print("hello, world!");lcd.setCursor(0,1);lcd.print(3.14159,3);lcd.print(255,HEX);lcd.print(\'A\');lcd.print(F(" ok"));}\nvoid loop(){}',[['lcdParallel',lcdPins]],'uno')
  advance(150);same(vm.screens.get('M'),['hello, world!','3.142FFA ok'])
  start('#include <LiquidCrystal_I2C.h>\nLiquidCrystal_I2C lcd(0x27,20,4);\nvoid setup(){lcd.init();for(int i=0;i<4;i++){lcd.setCursor(i,i);lcd.print("L");lcd.print(i);}}\nvoid loop(){}',[['lcd20',{SDA:21,SCL:22,...P3}]])
  advance(1300);same(vm.screens.get('M'),['L0',' L1','  L2','   L3'])
 })
 await group('OLED : mêmes points que la bibliothèque, texte mesuré',()=>{
  const gauge=code=>{const m={};let h=0;const e=new Proxy({},{get:(_,op)=>(...a)=>oledOp([h,op,...a],m)});h=oledOp([0,'new',128,64],m);e.setTextColor(1);code(e);const o=m.oleds[0];let hex='';for(let y=0;y<64;y++)for(let x=0;x<128;x+=8){let b=0;for(let k=0;k<8;k++)b=b*2+o.buf[y*128+x+k];hex+=b.toString(16).padStart(2,'0')}return hex}
  // Le studio a sa propre police : un texte doit occuper la même place, à trois points près. Une forme, les mêmes points.
  const box=hex=>{const b=[128,64,-1,-1];for(let i=0;i<1024;i++){const v=parseInt(hex.slice(i*2,i*2+2),16);for(let k=0;k<8;k++)if(v>>7-k&1){const x=i%16*8+k,y=i>>4;b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y)}}return b}
  for(const c of cas.ecran.dessins){const seen=gauge(e=>Function('e','with(e){'+c.appel.replace(/\be\./g,'e.').replace(/'Q'/,'81')+'}').call(null,e));if(/print|drawChar/.test(c.appel)){const a=box(seen),b=box(c.octets);assert(a.every((v,i)=>Math.abs(v-b[i])<=3),c.appel+' '+a+' / '+b)}else assert.equal(seen,c.octets,c.appel)}
 })
 await group('OLED : getTextBounds',()=>{
  const m={},h=oledOp([0,'new',128,64],m);for(const [t,s,x,...out] of cas.ecran.places){oledOp([h,'setTextSize',t],m);same(oledBounds(m,h,s,x,10),out,t+' '+JSON.stringify(s)+' '+x)}
 })
 await group('Bus passés à une fonction, second bus I²C',()=>{
  start('#include <Wire.h>\nint cherche(TwoWire &b){int n=0;for(byte a=8;a<120;a++){b.beginTransmission(a);if(b.endTransmission()==0)n+=a;}return n;}\nint par(TwoWire *b){return cherche(*b);}\nTwoWire autre=TwoWire(1);\nvoid setup(){Serial.begin(115200);Wire.begin();Serial.println(cherche(Wire));Serial.println(par(&Wire));autre.begin(25,26,100000);Serial.println(cherche(autre));Wire1.begin(21,22);Serial.println(par(&Wire1));}\nvoid loop(){}',[['oled',{SDA:21,SCL:22,...P3}]])
  advance(400);assert.equal(log(),'60\n60\n0\n60')
 })
 await group('WiFiMulti : le réseau connu le plus fort',()=>{
  start('#include <WiFi.h>\n#include <WiFiMulti.h>\nWiFiMulti w;\nvoid setup(){Serial.begin(115200);w.addAP("inconnu","x");w.addAP("loin","");w.addAP("pres","");while(w.run()!=WL_CONNECTED){delay(200);}Serial.println(WiFi.SSID());}\nvoid loop(){}',[['wifi',{},{note:'loin',rssi:-80}],['wifi',{},{note:'pres',rssi:-40}]])
  advance(9000);assert.equal(log(),'pres')
 })
 await group('C++ : fins de ligne Windows, pointeurs qui avancent, adresses',()=>{
  start('#define BROCHE 4\r\n// commentaire\r\nint t[]={5,6,7};\r\nvoid setup(){\r\n Serial.begin(115200);\r\n while(!Serial)\r\n  continue;\r\n const int *p=t;\r\n p++;\r\n Serial.println(*p+BROCHE);\r\n Serial.println(p[1]);\r\n Serial.println((int)(p-t));\r\n Serial.println((uint32_t)p-(uint32_t)t);\r\n}\r\nvoid loop(){}\r\n')
  advance(20);assert.equal(log(),'10\n7\n1\n4')
 })
 console.log('Bibliothèques : '+count+' groupes.')
}
