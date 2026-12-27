// Exécuter avec node tests/kit.cjs. Bibliothèques Arduino courantes, chacune avec sa pièce branchée :
// Keypad, Bounce2, Stepper, AccelStepper, Encoder, Ticker, OneWire, DallasTemperature, HX711, RTClib, MPU6050, BMP180, IRremote, FastLED, LedControl, MD_MAX72XX.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
const fastled=JSON.parse(readFileSync(join(__dirname,'fastled-cas.json'),'utf8')) // Produit par outils/fastled-cas.py.
const source=files.map(name=>readFileSync(join(root,'js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{};("+checks.toString()+')()',{assert,fastled,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast(){},setTimeout,clearTimeout,structuredClone,performance,TextEncoder,TextDecoder})

function checks(){
 let count=0
 const group=(name,fn)=>{fn();count++;console.log('·',name)}
 const part=id=>parts.find(p=>p.id===id)
 // pieces : [identifiant, type, réglages]. links : [broche de la carte ou « + » ou « - », pièce:borne].
 function start(sketch,{board='uno',pieces=[],links=[]}={}){
  const at=n=>{const l=pins[board],k=n==='+'?l.find(k=>/^(?:5V|VIN|3V3|3\.3V)$/.test(k.label)):n==='-'?l.find(k=>k.label.startsWith('GND')):l.find(k=>k.num===n);if(!k)throw Error('broche '+n);return 'A:'+k.id}
  parts=[{id:'A',type:board,x:0,y:0,rot:0,active:true},...pieces.map(([id,type,more],k)=>({id,type,x:400+k*200,y:0,rot:0,...more}))]
  wires=links.map(([a,b])=>[typeof a==='string'&&a.includes(':')?a:at(a),b,'#2563eb',[]]);lab={}
  files={'sketch.ino':sketch,'main.py':''};activeFile='sketch.ino';code.value=sketch;vm=null;pressed=new Set();prepareRun()
 }
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(end,false)}
 const said=()=>vm.log.map(e=>e.text).join(''),lines=()=>said().trim().split('\n')
 const power=(id,v='VCC',g='GND')=>[['+',id+':'+v],['-',id+':'+g]]
 const near=(a,b,e)=>assert.ok(Math.abs(a-b)<=e,a+' au lieu de '+b)
 const run=(sketch,o,ms=1000)=>{start(sketch,o);advance(ms);return lines()}

 group('Keypad : clavier balayé, touche tenue, attente',()=>{
  const sketch=`#include <Keypad.h>
const byte ROWS=4,COLS=4;
char keys[ROWS][COLS]={{'1','2','3','A'},{'4','5','6','B'},{'7','8','9','C'},{'*','0','#','D'}};
byte r[ROWS]={9,8,7,6};byte c[COLS]={5,4,3,2};
Keypad pave=Keypad(makeKeymap(keys),r,c,ROWS,COLS);
void etat(KeypadEvent k){if(pave.getState()==HOLD){Serial.print("tenu ");Serial.println(k);}}
void setup(){Serial.begin(9600);pave.addEventListener(etat);pave.setHoldTime(300);}
void loop(){char k=pave.getKey();if(k!=NO_KEY){Serial.print("touche ");Serial.println(k);}}`
  start(sketch,{pieces:[['K','keypad',{}]],links:[9,8,7,6].map((n,k)=>[n,'K:R'+(k+1)]).concat([5,4,3,2].map((n,k)=>[n,'K:C'+(k+1)]))})
  advance(100);assert.equal(said(),'')
  part('K').key='6';advance(120);assert.deepEqual(lines(),['touche 6'])
  advance(500);assert.deepEqual(lines(),['touche 6','tenu 6'])
  part('K').key='';advance(100);part('K').key='#';advance(100);assert.deepEqual(lines().slice(2),['touche #'])
 })

 group('Bounce2 et Encoder : fronts propres, quatre pas par cran',()=>{
  start(`#include <Bounce2.h>
#include <Encoder.h>
Bounce2::Button b;Encoder molette(2,3);long avant=0;
void setup(){Serial.begin(9600);b.attach(4,INPUT_PULLUP);b.interval(5);b.setPressedState(LOW);}
void loop(){b.update();if(b.pressed())Serial.println("appui");if(b.released())Serial.println("fin");long p=molette.read();if(p!=avant){avant=p;Serial.println(p);}}`,
   {pieces:[['E','encoder',{position:0}]],links:[...power('E'),[2,'E:A'],[3,'E:B'],[4,'E:SW']]})
  advance(50);assert.equal(said(),'')
  part('E').down=true;advance(50);part('E').down=false;advance(50);assert.deepEqual(lines(),['appui','fin'])
  for(let k=1;k<=4;k++){part('E').position=k;advance(20)}
  assert.equal(Math.abs(+lines().at(-1)),4)
 })

 group('Stepper et AccelStepper : durées et positions',()=>{
  const l=run(`#include <Stepper.h>
#include <AccelStepper.h>
Stepper m(200,8,9,10,11);AccelStepper s(AccelStepper::DRIVER,2,3);
void setup(){Serial.begin(9600);m.setSpeed(60);unsigned long t=millis();m.step(100);Serial.println(millis()-t);
s.setMaxSpeed(1000);s.setAcceleration(2000);s.moveTo(500);t=millis();while(s.distanceToGo()!=0)s.run();Serial.println(millis()-t);Serial.println(s.currentPosition());
s.setSpeed(200);t=millis();while(s.currentPosition()<600)s.runSpeed();Serial.println(millis()-t);
int a[2]={500,8000};for(int i=0;i<2;i++){AccelStepper q(AccelStepper::DRIVER,2,3);q.setMaxSpeed(400);q.setAcceleration(a[i]);q.moveTo(300);t=millis();while(q.distanceToGo()!=0)q.run();Serial.println(millis()-t);}}
void loop(){}`,{},4500)
  // Durées de la vraie bibliothèque 1.64, compilée par clang avec une horloge de 10 µs : 939,2 puis 1424,7 et 779,8 ms.
  near(+l[0],500,6);near(+l[1],939,4);near(+l[4],1425,6);near(+l[5],780,4);assert.equal(l[2],'500');near(+l[3],500,8)
 })

 group('Ticker : actions répétées et action unique',()=>{
  const l=run(`#include <Ticker.h>
Ticker a,b,c;int n=0;
void bip(){n++;}void dire(int v){Serial.println(v);}
void setup(){Serial.begin(115200);a.attach(0.1,bip);b.once_ms(250,dire,42);}
void loop(){delay(1050);a.detach();Serial.println(n);delay(5000);}`,{board:'esp'},1200)
  assert.deepEqual(l,['42','10'])
 })

 const probe=[...power('D'),[4,'D:DQ']]
 group('OneWire et DallasTemperature : adresse, résolution, durée, sonde absente',()=>{
  const sketch=`#include <OneWire.h>
#include <DallasTemperature.h>
OneWire fil(4);DallasTemperature sondes(&fil);DeviceAddress a;
void setup(){Serial.begin(9600);sondes.begin();Serial.println(sondes.getDeviceCount());Serial.println(sondes.getAddress(a,0));Serial.println(a[0],HEX);Serial.println(OneWire::crc8(a,7)==a[7]);
sondes.setResolution(12);unsigned long t=millis();sondes.requestTemperatures();Serial.println(millis()-t);Serial.println(sondes.getTempCByIndex(0));Serial.println(sondes.getTempFByIndex(0));
sondes.setResolution(a,9);t=millis();sondes.requestTemperaturesByAddress(a);Serial.println(millis()-t);Serial.println(sondes.getTempC(a),4);Serial.println(sondes.getTempCByIndex(1));}
void loop(){}`
  let l=run(sketch,{pieces:[['D','ds',{temperature:23.4}]],links:probe},2500)
  assert.deepEqual(l.slice(0,4),['1','1','28','1']);near(+l[4],755,15);assert.deepEqual(l.slice(5,7),['23.37','74.07'])
  near(+l[7],105,14);assert.equal(l[8],'23.0000');assert.equal(l[9],'-127.00')
  l=run(sketch,{pieces:[['D','ds',{temperature:23.4}]],links:probe.slice(0,2)},2500);assert.equal(l[0],'0');assert.equal(l[5],'-127.00')
  // À la main : 85 °C tant qu'aucune mesure n'est demandée, puis la vraie valeur, même négative.
  l=run(`#include <OneWire.h>
OneWire ds(4);byte d[9],a[8];
int lire(){ds.reset();ds.select(a);ds.write(0xBE);for(int i=0;i<9;i++)d[i]=ds.read();return (d[1]<<8)|d[0];}
void setup(){Serial.begin(9600);while(ds.search(a)){Serial.println(a[7]==OneWire::crc8(a,7));}ds.reset_search();ds.search(a);Serial.println(lire()/16.0);ds.reset();ds.select(a);ds.write(0x44,1);delay(800);Serial.println(lire()/16.0,4);Serial.println(ds.crc8(d,8)==d[8]);}
void loop(){}`,{pieces:[['D','ds',{temperature:-10.13}]],links:probe},1500)
  assert.deepEqual(l,['1','85.00','-10.1250','1'])
 })

 group('HX711 : tare, échelle, dix mesures par seconde',()=>{
  start(`#include "HX711.h"
HX711 balance;
void setup(){Serial.begin(9600);balance.begin(2,3);balance.set_scale(1677.7214);balance.tare();Serial.println("ok");}
void loop(){if(balance.wait_ready_timeout(1000))Serial.println(balance.get_units(3),1);}`,{pieces:[['C','load5',{value:0}]],links:[...power('C'),[2,'C:DT'],[3,'C:SCK']]})
  advance(1500);assert.equal(lines()[0],'ok');near(+lines().at(-1),0,.2)
  part('C').value=1250;advance(1000);near(+lines().at(-1),1250,.6)
 })

 group('RTClib : dates, durées, horloge DS1307 et mémoire',()=>{
  const l=run(`#include <RTClib.h>
RTC_DS1307 rtc;
void setup(){Serial.begin(9600);if(!rtc.begin()){Serial.println("absente");while(1);}
rtc.adjust(DateTime(2028,2,28,23,59,58));delay(3000);DateTime n=rtc.now();Serial.println(n.timestamp());Serial.println(n.dayOfTheWeek());Serial.println(n.unixtime());
DateTime plus=n+TimeSpan(1,2,3,4);char t[]="DDD DD MMM YYYY hh:mm AP";Serial.println(plus.toString(t));TimeSpan e=plus-n;Serial.println(e.totalseconds());Serial.println(plus>n);
DateTime d(F("Dec  5 2026"),F("07:08:09"));Serial.println(d.timestamp(DateTime::TIMESTAMP_DATE));Serial.println(DateTime(2027,2,29).isValid());Serial.println(DateTime("2026-01-31T12:00:00").minute());
rtc.writenvram(3,77);Serial.println(rtc.readnvram(3));Serial.println(DateTime(F(__DATE__),F(__TIME__)).year()>=2026);}
void loop(){}`,{pieces:[['H','rtc',{}]],links:[...power('H','5V'),[18,'H:SDA'],[19,'H:SCL']]},3500)
  assert.deepEqual(l,['2028-02-29T00:00:01','2','1835395201','Wed 01 Mar 2028 02:03 AM','93784','1','2026-12-05','0','0','77','1'])
  assert.deepEqual(run(`#include <RTClib.h>
RTC_DS1307 rtc;void setup(){Serial.begin(9600);Serial.println(rtc.begin()?"oui":"non");}void loop(){}`,{},100),['non'])
 })

 const i2c=(id,...p)=>[...p,[18,id+':SDA'],[19,id+':SCL']]
 group('MPU6050 : réveil, échelles, unités du SI',()=>{
  const l=run(`#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <Wire.h>
Adafruit_MPU6050 mpu;
void setup(){Serial.begin(9600);if(!mpu.begin()){Serial.println("absent");while(1);}
Serial.println(mpu.getAccelerometerRange()==MPU6050_RANGE_2_G);mpu.setAccelerometerRange(MPU6050_RANGE_8_G);mpu.setGyroRange(MPU6050_RANGE_500_DEG);mpu.setFilterBandwidth(MPU6050_BAND_21_HZ);
Serial.println(mpu.getAccelerometerRange()==MPU6050_RANGE_8_G);sensors_event_t a,g,t;mpu.getEvent(&a,&g,&t);Serial.println(a.acceleration.x);Serial.println(a.acceleration.z);Serial.println(g.gyro.y);Serial.println(t.temperature,1);
Adafruit_Sensor *s=mpu.getAccelerometerSensor();sensors_event_t e;s->getEvent(&e);Serial.println(e.acceleration.z);}
void loop(){}`,{pieces:[['M','imu',{value:.5,temperature:31}]],links:i2c('M',...power('M'))},500)
  assert.deepEqual(l,['1','1','4.90','9.81','0.00','31.0','9.81'])
 })

 group('BMP180 : réglages d’usine et calcul de la fiche technique',()=>{
  assert.equal(baroTemp(27898),15);assert.equal(baroPa(27898,23843,0),69964) // Exemple chiffré de la fiche Bosch.
  const o={pieces:[['P','baro',{value:987.65,temperature:18.4}]],links:i2c('P',...power('P'))}
  const l=run(`#include <Adafruit_BMP085.h>
Adafruit_BMP085 b;void setup(){Serial.begin(9600);if(!b.begin()){Serial.println("absent");while(1);}Serial.println(b.readTemperature(),1);Serial.println(b.readPressure());Serial.println(b.readAltitude());Serial.println(b.readAltitude(98765));}void loop(){}`,o,800)
  assert.equal(l[0],'18.4');near(+l[1],98765,4);near(+l[2],215.4,1);near(+l[3],0,.6)
  const raw=run(`#include <Wire.h>
int lire(byte r){Wire.beginTransmission(0x77);Wire.write(r);Wire.endTransmission();Wire.requestFrom(0x77,2);int v=Wire.read()<<8;return v|Wire.read();}
void setup(){Serial.begin(9600);Wire.begin();Serial.println(lire(0xAA));Serial.println(lire(0xAC));Serial.println(lire(0xBE));}void loop(){}`,o,200)
  assert.deepEqual(raw,['408','-72','2868'])
 })

 group('IRremote : code NEC, répétitions, pièce absente',()=>{
  start(`#include <IRremote.hpp>
void setup(){Serial.begin(9600);IrReceiver.begin(2,ENABLE_LED_FEEDBACK);}
void loop(){if(IrReceiver.decode()){Serial.print(IrReceiver.decodedIRData.command,HEX);Serial.print(' ');Serial.print(IrReceiver.decodedIRData.protocol==NEC);Serial.print(' ');Serial.println(IrReceiver.decodedIRData.flags&IRDATA_FLAGS_IS_REPEAT?"encore":"neuf");IrReceiver.resume();}}`,
   {pieces:[['R','ir',{}],['T','remote',{value:0}]],links:[...power('R'),[2,'R:DAT']]})
  advance(100);assert.equal(said(),'')
  part('T').value=10;advance(100);assert.deepEqual(lines(),['45 1 neuf']);advance(120);assert.deepEqual(lines(),['45 1 neuf','45 1 encore'])
  part('T').value=0;advance(300);const n=lines().length;advance(300);assert.equal(lines().length,n)
  part('T').value=1;advance(100);assert.equal(lines().at(-1),'C 1 neuf')
  // Ancienne écriture, encore courante : IRrecv et decode_results.
  start(`#include <IRremote.h>
IRrecv recepteur(2);decode_results r;void setup(){Serial.begin(9600);recepteur.enableIRIn();}void loop(){if(recepteur.decode(&r)){Serial.println(r.value,HEX);recepteur.resume();}}`,{pieces:[['R','ir',{}],['T','remote',{value:0}]],links:[...power('R'),[2,'R:DAT']]})
  advance(50);part('T').value=10;advance(100);assert.deepEqual(lines(),['FFA25D'])
 })

 const strip={pieces:[['L','strip',{}]],links:[['+','L:VDD'],['-','L:VSS'],[6,'L:DIN']]}
 const shown=()=>vm.frames.get('L').map(c=>c.slice(4,-1))
 group('FastLED : mêmes calculs que la vraie bibliothèque ('+fastled.source+')',()=>{
  start('#include <FastLED.h>\n'+fastled.palette+'\nvoid couleur(CRGB c){Serial.printf("%d,%d,%d\\n",c.r,c.g,c.b);}\nvoid setup(){Serial.begin(115200);'+fastled.corps.replaceAll('ecrire(','Serial.printf(')+'}\nvoid loop(){delay(10);}',{board:'esp'})
  advance(200);const l=lines();fastled.sorties.forEach((v,k)=>assert.equal(l[k],v,'ligne '+k));assert.equal(l.length,fastled.sorties.length)
 })
 group('FastLED : ruban branché, ordre des couleurs, minuterie',()=>{
  const sketch=(type,more='')=>`#include <FastLED.h>
#define NUM 8
CRGB leds[NUM];int n=0;
void setup(){Serial.begin(115200);FastLED.addLeds<${type}>(leds,NUM).setCorrection(TypicalLEDStrip);leds[0]=CRGB::Red;leds[1].green=200;leds[2]=CHSV(160,255,255);${more}FastLED.show();}
void loop(){EVERY_N_MILLISECONDS(100){n++;}EVERY_N_SECONDS(1){Serial.println(n);}}`
  run(sketch('WS2812B,6,GRB'),strip,1100);assert.deepEqual(shown().slice(0,4),['255,0,0','0,200,0','0,0,255','0,0,0']);near(+said(),10,1)
  run(sketch('NEOPIXEL,6','FastLED.setBrightness(127);'),strip,50);assert.deepEqual(shown().slice(0,3),['127,0,0','0,100,0','0,0,127'])
  // Le ruban lit vert, rouge, bleu : avec RGB, le rouge et le vert s'échangent.
  run(sketch('WS2812B,6,RGB'),strip,50);assert.deepEqual(shown().slice(0,3),['0,255,0','200,0,0','0,0,255'])
  assert.throws(()=>run('#include <FastLED.h>\nCRGB l[8];void setup(){FastLED.addLeds<APA102,6,7,BGR>(l,8);}void loop(){}',strip,50),/horloge/)
 })

 const max=['VCC','GND'].map((k,i)=>[i?'-':'+','X:'+k]).concat([[12,'X:DIN'],[11,'X:CLK'],[10,'X:CS']])
 const reg=(id='X')=>[...(io.memory||partMemory).get(id).reg].slice(1,9)
 group('LedControl et MD_MAX72XX : registres du MAX7219',()=>{
  run(`#include <LedControl.h>
LedControl lc=LedControl(12,11,10,1);void setup(){lc.shutdown(0,false);lc.setIntensity(0,8);lc.clearDisplay(0);lc.setLed(0,1,2,true);lc.setRow(0,3,B10101010);lc.setChar(0,7,'5',true);}void loop(){}`,{pieces:[['X','maxLed',{}]],links:max},300)
  assert.deepEqual(reg(),[0,32,0,170,0,0,0,219])
  const l=run(`#include <MD_MAX72xx.h>
MD_MAX72XX mx=MD_MAX72XX(MD_MAX72XX::FC16_HW,12,11,10,1);
void setup(){Serial.begin(9600);mx.begin();mx.control(MD_MAX72XX::INTENSITY,3);mx.clear();mx.setPoint(0,0,true);mx.setPoint(7,7,true);Serial.println(mx.getPoint(7,7));mx.setRow(2,0x0F);Serial.println(mx.getColumn(0));mx.transform(MD_MAX72XX::TSD);Serial.println(mx.getRow(0,3));Serial.println(mx.getColumnCount());}
void loop(){}`,{pieces:[['X','maxLed',{}]],links:max},400)
  assert.deepEqual(l,['1','5','15','8']);assert.deepEqual(reg(),[0,1,0,15,0,0,0,0])
 })

 group('Un croquis peut avoir sa propre classe Encoder',()=>{
  assert.deepEqual(run(`class Encoder{public:int n;Encoder(int a):n(a){}int read(){return n*2;}};Encoder e(21);void setup(){Serial.begin(9600);Serial.println(e.read());}void loop(){}`,{},50),['42'])
  assert.throws(()=>run('#include <Keypad.h>\nchar k[1][1]={{1}};byte r[1]={2},c[1]={3};Keypad p(makeKeymap(k),r,c,1,1);void setup(){p.danse();}void loop(){}',{},50),/danse/)
 })
 group('Plusieurs fichiers : lignes d’origine, .cpp, fichier absent, macros',()=>{
  const files2={'sketch.ino':`#include "oeil.h"
#define TEXTE_(x) #x
#define TEXTE(x) TEXTE_(x)
#define COLLE(a,b) a##b
#define BROCHE 12
typedef enum:uint8_t { A, B, C } etat_t;
Oeil o;int xy=5;
void setup(){Serial.begin(9600);Serial.println(o.lit(1));
 for(int i=0;i<3;i++){static enum { UN, DEUX, TROIS } s=UN;Serial.print(s);s=s==UN?DEUX:TROIS;}Serial.println();
 for(int c:{'3','x','a'})switch(c){case '0'...'9':Serial.print("chiffre ");break;case 'a' ... 'f':Serial.print("lettre ");break;default:Serial.print("autre ");}
 Serial.println();Serial.println(__LINE__);Serial.println(F("de " __FILE__ " broche " TEXTE(BROCHE)));Serial.println(COLLE(x,y));
#if defined(__AVR_ATtiny25__)
#include "absent.hpp"
#endif
}
void loop(){}`,'oeil.h':'#pragma once\nclass Oeil{public:int lit(int n);private:static uint8_t t[];};','oeil.cpp':'#include "oeil.h"\nuint8_t Oeil::t[]={7,8,9};\nint Oeil::lit(int n){return t[n];}'}
  const go=set=>{files=set;code.value=set['sketch.ino'];activeFile='sketch.ino';parts=[{id:'cpu',type:'uno',x:0,y:0,rot:0,active:true}];wires=[];lab={};io=network(new Set());const src=executable();vm=machine(src,io);vm.advance(20);return src}
  const src=go(files2);assert.deepEqual(vm.log.map(x=>x.text).join('').trim().split(/\s*\n/),['8','012','chiffre autre lettre','11','de sketch.ino broche 12','5'])
  const row=src.split('\n').findIndex(l=>l.includes('return t[n]'))+1;assert.deepEqual({...placeOf(src,row)},{file:'oeil.cpp',line:3})
  // Une faute dans un fichier inclus est située dans ce fichier.
  files={'sketch.ino':'#include "a.h"\nvoid setup(){f();}\nvoid loop(){}','a.h':'int q;\nvoid f(){\n q=4+;\n}'};code.value=files['sketch.ino']
  assert.deepEqual((({file,line})=>({file,line}))(cppProblem()||{}),{file:'a.h',line:3})
  files={'sketch.ino':'int z;\n#include "rien.h"\nvoid setup(){}\nvoid loop(){}'};code.value=files['sketch.ino']
  assert.throws(()=>executable(),e=>/introuvable : rien\.h/.test(e.message)&&e.place.line===2)
 })
 group('Suites de LED, police du croquis, étape à intervalle',()=>{
  const l=run(`#include <FastLED.h>
#include <MD_MAX72xx.h>
CRGBArray<8> leds;CRGB t[4];
const uint8_t police[]={'F',1,'A','B',8, 2,3,5, 1,9};
MD_MAX72XX mx=MD_MAX72XX(MD_MAX72XX::FC16_HW,11,13,10,1);
int somme(CRGBSet& s){int n=0;for(int i=0;i<s.size();i++)n+=s[i].r;return n;}
void setup(){Serial.begin(9600);leds(0,3).fill_solid(CRGB(100,0,0));leds(4,7)=CRGB(0,8,0);leds[0].r=40;leds(4,7)=leds(3,0);
 for(int i=0;i<8;i++){Serial.print(leds[i].r);Serial.print(' ');}Serial.println();
 leds.fadeToBlackBy(128);Serial.println(leds[0].r);Serial.println(leds.size());Serial.println(somme(leds));
 uint8_t b[8];mx.setFont((uint8_t*)police);int n=mx.getChar('A',8,b);Serial.println(n*100+b[0]*10+b[1]);Serial.println(mx.getChar('Z',8,b));Serial.println(mx.getMaxFontWidth());}
void loop(){}`,{},50)
  assert.deepEqual(l,['40 100 100 100 100 100 100 40 ','20','8','340','235','0','2'])
 })
 console.log(count+' groupes : bibliothèques courantes OK')
}
