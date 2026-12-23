// Exécuter avec node tests/ecrans.cjs. Écrans sur leur bus : police, SSD1306, HD44780 par I²C, TM1637, WS2812, trames dessinées.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
const source=files.map(name=>readFileSync(join(root,'js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{},traceTick=()=>{};("+checks.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout,structuredClone,TextEncoder,TextDecoder,URL,performance}).catch(e=>{console.error(e);process.exitCode=1})

async function checks(){
 let count=0
 const group=async(name,fn)=>{await fn();count++;console.log('·',name)}
 const at=num=>'A:'+pins[parts[0].type].find(k=>k.num===num).id,power=label=>'A:'+pins[parts[0].type].find(k=>k.label===label).id
 // module : [type, {borne: broche}, réglages]. L'alimentation est ajoutée.
 function start(sketch,module,{board='esp',python=false,extra='',busTime=true}={}){
  const [type,map,more]=module
  parts=[{id:'A',type:board,x:0,y:0,rot:0,active:true},{id:'M',type,x:400,y:0,rot:0,enabled:true,...more}]
  wires=Object.entries(map).map(([k,n])=>['M:'+k,typeof n==='number'?at(n):power(n),'#2563eb',[]])
  lab={busTime,...(extra?{}:{})}
  files=python?{'main.py':sketch,'sketch.ino':''}:{'sketch.ino':sketch,'main.py':''};activeFile=python?'main.py':'sketch.ino';code.value=sketch
  enabledLibs=['OLED','DHT','Servo','RFID','Sonar'];vm=null;pressed=new Set();prepareRun();startTrace(io)
 }
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(end,false)}
 const lines=()=>vm.log.map(e=>e.text).join('').trim().split('\n')
 const picture=(x0,y0,w,h)=>Array.from({length:h},(_,y)=>Array.from({length:w},(_,x)=>vm.pixels?.[(y0+y)*128+x0+x]?'#':'.').join(''))
 const oled=['oled',{SDA:21,SCL:22,VCC:'3V3',GND:'GND'}]
 const head='#include <Wire.h>\n#include <Adafruit_GFX.h>\n#include <Adafruit_SSD1306.h>\nAdafruit_SSD1306 display(128,64,&Wire,-1);\n'
 const traceFrames=tr=>decodeI2C(tr,{sda:21,scl:22}).frames.filter(f=>f.ack&&!f.read).map(f=>f.bytes.map(b=>b.value))

 await group('Police : chaque signe tient dans 5 × 7 points et diffère des autres',()=>{
  assert.equal(glyphs5.length,95*7)
  const seen=new Map();for(let c=32;c<127;c++){const k=glyph5(c).join();assert(glyph5(c).every(r=>r>=0&&r<32));assert(!seen.has(k),String.fromCharCode(c)+' et '+seen.get(k));seen.set(k,String.fromCharCode(c))}
  assert.deepEqual([...glyphBytes('é÷')],[0xC3,0xA9,247])
 })
 await group('OLED : texte aux tailles 1 et 2, fond, retour à la ligne, décimales',()=>{
  start(head+'void setup(){display.begin(SSD1306_SWITCHCAPVCC,0x3C);display.clearDisplay();display.setTextColor(SSD1306_WHITE);display.setCursor(0,0);display.print("T");display.setTextSize(2);display.setCursor(10,10);display.print("L");display.setTextSize(1);display.setCursor(0,40);display.setTextColor(BLACK,WHITE);display.print("I");display.setTextColor(WHITE);display.setCursor(120,48);display.print("AB");display.setCursor(40,0);display.print(21.5);display.display();}\nvoid loop(){}',oled)
  advance(100)
  assert.deepEqual(picture(0,0,6,8),['#####.','..#...','..#...','..#...','..#...','..#...','..#...','......'])
  assert.deepEqual(picture(10,10,4,4),['##..','##..','##..','##..'])
  assert.deepEqual(picture(0,40,6,2),['#...##','##.###'])
  assert(picture(120,48,8,8).join('').includes('#'));assert.equal(picture(0,56,5,1)[0],'####.','B passe à la ligne')
  assert.match(vm.screen,/21\.50/)
 })
 await group('OLED : écran tourné, triangle plein, image en octets',()=>{
  start(head+'const unsigned char logo[] PROGMEM={0xF0,0x90,0x90,0xF0};\nvoid setup(){display.begin(SSD1306_SWITCHCAPVCC,0x3C);display.clearDisplay();display.drawBitmap(100,20,logo,8,4,WHITE);display.fillTriangle(20,20,24,24,16,24,WHITE);display.setRotation(1);Serial.print(display.width());display.drawPixel(0,0,WHITE);display.display();}\nvoid loop(){}',oled)
  advance(100);assert.equal(lines()[0],'64')
  assert.deepEqual(picture(100,20,8,4),['####....','#..#....','#..#....','####....'])
  assert.deepEqual(picture(16,20,9,5),['....#....','...###...','..#####..','.#######.','#########'])
  assert.equal(vm.pixels[127],1)
 })
 await group('OLED : les octets de display() redonnent la même image dans le contrôleur',()=>{
  start(head+'void setup(){display.begin(SSD1306_SWITCHCAPVCC,0x3C);display.clearDisplay();display.setTextColor(WHITE);display.setCursor(3,5);display.print("Bus 42");display.drawCircle(80,30,12,WHITE);long t=micros();display.display();Serial.println(micros()-t);}\nvoid loop(){}',oled)
  advance(200)
  const want=[...vm.pixels],frames=traceFrames(io.trace,'i2c')
  const copy={};for(const f of frames)oledReceive(copy,{id:'copie'},f)
  assert.deepEqual([...copy.pixels],want)
  // 1024 points par paquets de 127, à 400 kHz : 23 à 27 ms.
  const ms=+lines()[0]/1000;assert(ms>22&&ms<28,'durée '+ms)
 })
 await group('SSD1306 piloté octet par octet avec Wire',()=>{
  start('#include <Wire.h>\nvoid cmd(byte c){Wire.beginTransmission(0x3C);Wire.write(0x00);Wire.write(c);Wire.endTransmission();}\nvoid setup(){Wire.begin();byte init[]={0xAE,0x8D,0x14,0x20,0x00,0xA1,0xC8,0xAF,0x21,0,127,0x22,0,7};for(byte c:init)cmd(c);Wire.beginTransmission(0x3C);Wire.write(0x40);Wire.write(0x81);Wire.write(0xFF);Wire.endTransmission();cmd(0xA7);cmd(0xA6);}\nvoid loop(){}',oled)
  advance(50);assert.deepEqual(picture(0,0,3,8),['##.','.#.','.#.','.#.','.#.','.#.','.#.','##.'])
 })
 const lcd=['lcd',{SDA:21,SCL:22,VCC:'VIN',GND:'GND'}]
 await group('LCD : les octets de la bibliothèque redonnent le même texte',()=>{
  start('#include <Wire.h>\n#include <LiquidCrystal_I2C.h>\nLiquidCrystal_I2C lcd(0x27,16,2);\nvoid setup(){lcd.init();lcd.backlight();lcd.setCursor(0,0);lcd.print("Temp");lcd.setCursor(3,1);lcd.print(21.5);}\nvoid loop(){}',lcd)
  advance(1500);const shown=vm.screens.get('M');assert.equal(shown[0].trimEnd(),'Temp');assert.equal(shown[1].trimEnd(),'   21.50')
  const copy={};for(const f of traceFrames(io.trace,'i2c'))lcdReceive(copy,{id:'copie',type:'lcd'},f)
  assert.deepEqual([...copy.screens.get('copie')],['Temp','   21.50'])
 })
 await group('TM1637 et ruban WS2812 : fronts dessinés',()=>{
  start('#include <TM1637Display.h>\nTM1637Display ecran(18,19);\nvoid setup(){ecran.setBrightness(7);ecran.showNumberDec(42);}\nvoid loop(){}',['tm',{CLK:18,DIO:19,VCC:'VIN',GND:'GND'}])
  advance(50);assert(io.trace.ch.get('18').t.length>80);assert.equal(io.trace.ch.get('18').owner,'tm1637')
  start('#include <Adafruit_NeoPixel.h>\nAdafruit_NeoPixel r(3,5,NEO_GRB+NEO_KHZ800);\nvoid setup(){r.begin();r.setPixelColor(0,r.Color(255,0,1));r.show();}\nvoid loop(){}',['ring',{DIN:5,VCC:'VIN',GND:'GND'},{pixels:3}])
  advance(50);const c=io.trace.ch.get('5'),wide=[];for(let i=0;i<c.t.length-1;i++)if(c.v[i])wide.push(+(c.t[i+1]-c.t[i]>.0006))
  assert.equal(wide.length,72);assert.equal(wide.slice(0,24).join(''),'000000001111111100000001')
 })
 console.log('Écrans sur leur bus : '+count+' groupes.')
}
