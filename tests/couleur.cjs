// Exécuter avec node tests/couleur.cjs. Écrans couleur ILI9341 : Adafruit_ILI9341, TFT_eSPI, images en mémoire, dalle tactile FT6206.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
files.push('exercises','describe','esp32-projects','memory-examples','tft-examples')
const source=files.map(name=>readFileSync(join(root,'js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{},traceTick=()=>{};("+checks.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout,structuredClone,performance,TextEncoder}).catch(e=>{console.error(e);process.exit(1)})

async function checks(){
 let count=0
 const group=async(name,fn)=>{await fn();count++;console.log('·',name)}
 const links={VCC:'3V3',GND:'GND',CS:15,RST:4,'D/C':2,MOSI:23,SCK:18,MISO:19,LED:'3V3'}
 const at=(type,k)=>'A:'+pins[type].find(p=>typeof k==='number'?p.num===k:p.label===k).id
 function start(sketch,{board='esp',type='tft',set={},extra={},lab:own={}}={}){
  parts=[{id:'A',type:board,x:0,y:0,rot:0,active:true},{id:'E',type,x:300,y:0,rot:0}]
  wires=Object.entries({...links,...set}).filter(([,b])=>b!=null).map(([a,b])=>['E:'+a,at(board,b),0,[]])
  lab=own;files={'sketch.ino':sketch,'main.py':'',...extra};activeFile='sketch.ino';code.value=sketch;vm=null;pressed=new Set();prepareRun()
 }
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(Math.min(end,vm.now+50),false)}
 const said=()=>vm.log.map(e=>e.text).join(''),lines=()=>said().trim().split(/\r?\n/)
 const raster=()=>vm.rasters?.get('E'),px=(x,y)=>{const f=raster();return f?rasterShown(f)[y*240+x]:null}
 const ada=(body,loop='')=>'#include <Adafruit_GFX.h>\n#include <Adafruit_ILI9341.h>\nAdafruit_ILI9341 tft(15, 2, 4);\nvoid setup(){Serial.begin(115200);tft.begin();'+body+'}\nvoid loop(){'+loop+'delay(20);}'
 const espi=(body,top='')=>'#include <TFT_eSPI.h>\n'+top+'\nTFT_eSPI tft = TFT_eSPI();\nvoid setup(){Serial.begin(115200);tft.init();'+body+'}\nvoid loop(){delay(20);}'
 const RED=0xff0000,GREEN=0x00ff00,BLUE=0x0000ff,WHITE=0xffffff

 await group('Quatre rotations : le coin haut gauche du programme tombe au bon endroit de la dalle',()=>{
  for(const [turn,x,y,size] of [[0,0,0,'240 320'],[1,239,0,'320 240'],[2,239,319,'240 320'],[3,0,319,'320 240']]){
   start(ada(`tft.setRotation(${turn});tft.fillScreen(ILI9341_BLUE);tft.fillRect(0,0,3,3,ILI9341_RED);tft.drawPixel(tft.width()-1,tft.height()-1,ILI9341_GREEN);Serial.printf("%d %d",tft.width(),tft.height());`));advance(1000)
   assert.equal(said(),size);assert.equal(px(x,y),RED,'rotation '+turn);assert.equal(px(239-x,319-y),GREEN);assert.equal(px(120,160),BLUE)
  }
 })
 await group('Formes : bords exacts, hors de l’écran sans erreur',()=>{
  start(ada('tft.fillScreen(0);tft.drawRect(10,10,20,10,ILI9341_RED);tft.fillCircle(100,100,10,ILI9341_GREEN);tft.drawCircle(100,150,10,ILI9341_WHITE);tft.fillRoundRect(150,10,40,20,6,ILI9341_BLUE);tft.fillTriangle(10,200,50,200,30,240,ILI9341_RED);tft.drawLine(0,300,239,310,ILI9341_WHITE);tft.fillRect(-10,-10,12,12,ILI9341_WHITE);tft.fillRect(230,312,50,50,ILI9341_GREEN);'));advance(1000)
  assert.equal(px(10,10),RED);assert.equal(px(29,19),RED);assert.equal(px(30,19),0);assert.equal(px(15,15),0)
  assert.equal(px(90,100),GREEN);assert.equal(px(110,100),GREEN);assert.equal(px(111,100),0);assert.equal(px(100,90),GREEN);assert.equal(px(93,93),GREEN);assert.equal(px(92,92),0)
  assert.equal(px(90,150),WHITE);assert.equal(px(100,150),0);assert.equal(px(107,157),WHITE)
  assert.equal(px(150,10),0);assert.equal(px(156,10),BLUE);assert.equal(px(150,20),BLUE);assert.equal(px(189,20),BLUE);assert.equal(px(190,20),0)
  assert.equal(px(30,239),RED);assert.equal(px(10,200),RED);assert.equal(px(10,220),0);assert.equal(px(0,300),WHITE);assert.equal(px(239,310),WHITE)
  assert.equal(px(1,1),WHITE);assert.equal(px(2,2),0);assert.equal(px(239,319),GREEN)
 })
 await group('Texte : police 5 × 7, taille, fond, retour à la ligne et mesure',()=>{
  start(ada('tft.fillScreen(0);tft.setTextColor(ILI9341_WHITE,ILI9341_BLUE);tft.setTextSize(2);tft.setCursor(20,30);tft.print("I");Serial.println(tft.getCursorX());tft.println();Serial.println(tft.getCursorY());int16_t x,y;uint16_t w,h;tft.getTextBounds("Bonjour",5,6,&x,&y,&w,&h);Serial.printf("%d %d %d %d\\n",x,y,w,h);tft.setCursor(230,100);tft.print("A");Serial.println(tft.getCursorX());tft.setCursor(0,0);tft.print(3.14159,2);'));advance(1000)
  assert.deepEqual(lines(),['32','46','5 6 84 16','12'])
  assert.equal(px(20,30),BLUE);assert.equal(px(24,34),WHITE);assert.equal(px(31,45),BLUE);assert.equal(px(32,45),0);assert.match(raster().said,/3\.14/)
 })
 await group('Couleurs, images, inversion et défilement',()=>{
  start(ada('tft.fillScreen(0);Serial.println(tft.color565(255,128,0),HEX);tft.drawBitmap(0,0,forme,8,2,ILI9341_RED);tft.drawRGBBitmap(20,0,image,2,2);tft.setAddrWindow(50,50,2,2);for(int i=0;i<4;i++)tft.pushColor(i==3?ILI9341_GREEN:ILI9341_BLUE);tft.drawPixel(0,319,ILI9341_WHITE);','').replace('Adafruit_ILI9341 tft','const uint8_t forme[] PROGMEM = {0b10000001,0b01111110};\nconst uint16_t image[] = {0xF800,0x07E0,0x001F,0xFFFF};\nAdafruit_ILI9341 tft'));advance(1000)
  assert.equal(said().trim(),'FC00');assert.equal(px(0,0),RED);assert.equal(px(1,0),0);assert.equal(px(1,1),RED)
  assert.deepEqual([px(20,0),px(21,0),px(20,1),px(21,1)],[RED,GREEN,BLUE,WHITE]);assert.deepEqual([px(50,50),px(51,51)],[BLUE,GREEN])
  start(ada('tft.fillScreen(0);tft.fillRect(0,10,240,1,ILI9341_WHITE);tft.invertDisplay(true);tft.scrollTo(10);'));advance(1000)
  assert.equal(px(5,0),0);assert.equal(px(5,1),WHITE)
 })
 await group('Câblage : rien n’arrive sur de mauvaises broches, et le studio dit pourquoi',()=>{
  start(ada('tft.fillScreen(ILI9341_RED);'),{set:{CS:5}});advance(1000);assert.equal(raster(),undefined);assert.match(tftWhy(vm,[...vm.tfts][0],part('E')),/^CS est relié à la broche 5, mais le programme utilise la broche 15/)
  start(ada('tft.fillScreen(ILI9341_RED);').replace('tft(15, 2, 4)','tft(15, 2)'),{set:{RST:null}});advance(1000);assert.equal(px(0,0),RED);assert.equal(tftWhy(vm,[...vm.tfts][0],part('E')),'')
  // Bus logiciel : MOSI et SCK choisis par le programme.
  start(ada('tft.fillScreen(ILI9341_RED);').replace('tft(15, 2, 4)','tft(15, 2, 13, 14, 4)'),{set:{MOSI:13,SCK:14}});advance(1000);assert.equal(px(0,0),RED)
  start(ada('tft.fillScreen(ILI9341_RED);').replace('tft(15, 2, 4)','tft(10, 9)'),{board:'uno',set:{VCC:'5V',LED:'5V',CS:10,'D/C':9,RST:null,MOSI:11,SCK:13,MISO:12}});advance(1000);assert.equal(px(0,0),RED)
  parts=parts.filter(p=>p.id!=='E');wires=[];vm=null;prepareRun();assert.throws(()=>advance(100),/Ajoute l’écran couleur/)
 })
 await group('Commandes brutes sur le bus : même image que la bibliothèque',()=>{
  start(`#include <SPI.h>
void cmd(int c){digitalWrite(2,LOW);SPI.transfer(c);digitalWrite(2,HIGH);}
void fenetre(int c,int a,int b){cmd(c);SPI.transfer(a>>8);SPI.transfer(a&255);SPI.transfer(b>>8);SPI.transfer(b&255);}
void setup(){pinMode(15,OUTPUT);pinMode(2,OUTPUT);pinMode(4,OUTPUT);digitalWrite(4,HIGH);SPI.begin();digitalWrite(15,LOW);cmd(0x36);SPI.transfer(0x28);fenetre(0x2A,300,319);fenetre(0x2B,0,1);cmd(0x2C);for(int i=0;i<40;i++){SPI.transfer(0xF8);SPI.transfer(0);}cmd(0x28);}
void loop(){delay(10);}`);advance(200)
  assert.equal(raster().pixels[300*240+239],RED);assert.equal(raster().pixels[319*240+238],RED);assert.equal(raster().pixels[299*240+239],0);assert.equal(px(239,300),0,'écran éteint')
 })
 await group('TFT_eSPI : broches du câblage ou de User_Setup.h, textes alignés, nombres',()=>{
  start(espi('tft.fillScreen(TFT_BLACK);tft.setTextColor(TFT_WHITE,TFT_BLUE);tft.setTextDatum(MC_DATUM);Serial.println(tft.drawString("II",120,100));Serial.println(tft.textWidth("abc",2));Serial.println(tft.fontHeight(4));Serial.println(tft.drawFloat(3.14159,2,120,200,4));tft.drawNumber(42,120,250,7);tft.setTextDatum(TL_DATUM);tft.setTextPadding(60);tft.drawString("1",0,0,1);'));advance(600)
  assert.deepEqual(lines(),['12','24','26','56']);assert([...vm.tfts][0].guess);assert.equal(px(114,96),BLUE);assert.equal(px(113,96),0);assert.equal(px(125,103),BLUE);assert.equal(px(59,7),BLUE);assert.equal(px(60,7),0)
  start(espi('tft.fillScreen(TFT_RED);'),{extra:{'User_Setup.h':'#define ILI9341_DRIVER\n// #define TFT_CS 99\n#define TFT_CS   5\n#define TFT_DC   2\n'}});advance(600);assert.equal(raster(),undefined);assert.match(tftWhy(vm,[...vm.tfts][0],part('E')),/CS est relié à la broche 15, mais le programme utilise la broche 5/)
  start(espi('tft.fillScreen(TFT_RED);','#define TFT_CS 15\n#define TFT_DC 2\n#define TFT_RST 4\n#define TFT_MOSI 23\n#define TFT_SCLK 18'));advance(600);assert.equal(px(0,0),RED);assert(![...vm.tfts][0].guess)
 })
 await group('Images en mémoire : TFT_eSprite et GFXcanvas16',()=>{
  start(espi('tft.fillScreen(TFT_BLUE);Serial.println(image.created());Serial.println(image.createSprite(20,10)!=0);image.fillSprite(TFT_BLACK);image.fillRect(0,0,5,5,TFT_RED);image.pushSprite(100,100);image.pushSprite(100,200,TFT_BLACK);TFT_eSprite grand=TFT_eSprite(&tft);Serial.println(grand.createSprite(240,320)!=0);grand.setColorDepth(8);Serial.println(grand.createSprite(240,320)!=0);').replace('\nvoid setup','\nTFT_eSprite image = TFT_eSprite(&tft);\nvoid setup'));advance(600)
  assert.deepEqual(lines(),['0','1','0','1']);assert.equal(px(100,100),RED);assert.equal(px(110,105),0);assert.equal(px(100,200),RED);assert.equal(px(110,205),BLUE)
  start(ada('GFXcanvas16 toile(16,8);toile.fillScreen(ILI9341_GREEN);toile.drawPixel(3,2,ILI9341_RED);tft.fillScreen(0);tft.drawRGBBitmap(40,40,toile.getBuffer(),16,8);'));advance(1000);assert.equal(px(40,40),GREEN);assert.equal(px(43,42),RED);assert.equal(px(56,40),0)
  // Sans setSwapBytes(true), une image ordinaire a ses octets inversés, comme sur la carte.
  const photo='const uint16_t photo[] = {0xF800,0xF800,0xF800,0xF800};'
  for(const [swap,want] of [['true',RED],['false',0x001ff8]]){start(espi('tft.fillScreen(0);tft.setSwapBytes('+swap+');tft.pushImage(0,0,2,2,photo);',photo));advance(600);const got=px(1,1);if(want===RED)assert.equal(got,RED);else assert.notEqual(got,RED)}
 })
 await group('Rétroéclairage, temps du bus et analyseur',()=>{
  start(ada('ledcAttach(27,5000,8);ledcWrite(27,64);tft.fillScreen(ILI9341_WHITE);'),{set:{LED:27}});advance(1000)
  if(typeof screenLight==='function')assert(Math.abs(screenLight(part('E'))-.25)<.02,String(screenLight(part('E'))))
  const time=bus=>{start(ada('unsigned long t=micros();tft.fillScreen(0);Serial.println(micros()-t);'),{lab:{busTime:bus}});advance(1500);return +said()}
  assert.equal(time(0),0);const us=time(1);assert(us>30000&&us<32000,'un écran plein à 40 MHz : '+us)
 })
 await group('Dalle FT6206 : bibliothèque et lecture directe du bus',()=>{
  const touch='#include <Adafruit_FT6206.h>\nAdafruit_FT6206 dalle;\nvoid setup(){Serial.begin(115200);Serial.println(dalle.begin(40));}\nvoid loop(){if(dalle.touched()){TS_Point p=dalle.getPoint();Serial.printf("%d %d\\n",(int)map(p.x,0,240,240,0),(int)map(p.y,0,320,320,0));}delay(50);}'
  start(touch,{type:'touch',set:{SDA:21,SCL:22}});advance(200);assert.deepEqual(lines(),['1']);Object.assign(part('E'),{xAxis:30,yAxis:200});advance(60);assert.equal(lines().at(-1),'30 200');Object.assign(part('E'),{xAxis:-1,yAxis:-1});const n=lines().length;advance(200);assert(lines().length<=n+1)
  start(touch,{type:'touch'});advance(100);assert.equal(said().trim(),'0')
  start('#include <Wire.h>\nvoid setup(){Serial.begin(115200);Wire.begin();}\nvoid loop(){Wire.beginTransmission(0x38);Wire.write(2);Wire.endTransmission();Wire.requestFrom(0x38,1);Serial.print(Wire.read());delay(50);}',{type:'touch',set:{SDA:21,SCL:22}});Object.assign(part('E'),{xAxis:-1,yAxis:-1});advance(60);assert.match(said(),/^0+$/);Object.assign(part('E'),{xAxis:3,yAxis:3});advance(100);assert.match(said(),/1$/)
 })
 await group('Erreurs expliquées',()=>{
  const fails=(sketch,re,o)=>assert.throws(()=>{start(sketch,o);advance(1000)},re)
  fails(ada('tft.setFont(&FreeSans9pt7b);').replace('Adafruit_ILI9341 tft','int FreeSans9pt7b=0;\nAdafruit_ILI9341 tft'),/polices ajoutées/)
  fails(espi('uint16_t x,y;tft.getTouch(&x,&y);'),/FT6206/);fails(espi('tft.drawString("a",0,0,3);'),/police 3/);fails(ada('tft.dessine(1);'),/dessine/)
 })
 await group('Exemples de la galerie : ils dessinent, et l’éditeur connaît leurs fonctions',()=>{
  const open=id=>{const d=validateProject(JSON.parse(JSON.stringify(tftExamples.find(e=>e.id===id).make())));({parts,wires,files}=d);lab=d.lab||{};activeFile='sketch.ino';code.value=files[activeFile];vm=null;pressed=new Set();prepareRun()}
  const colors=()=>new Set(raster().pixels).size
  open('tft-meteo');advance(5000);assert.match(said(),/22\.5 C, 48\.0 %/);assert(colors()>=6);assert.match(raster().said,/22\.5/)
  open('tft-compteur');advance(1000);assert.deepEqual([...vm.tftPins],[15,2,4,23,18],'User_Setup.h accompagne le croquis');assert(![...vm.tfts].some(s=>s.guess));assert.equal(said().includes('mémoire'),false);assert(Math.abs(+lines()[0]-70)<2,said());assert(colors()>=5);const old=raster().version;part('P').value=90;advance(200);assert(raster().version>old);assert(+lines().at(-1)>175)
  open('tft-dessin');advance(1000);assert.equal(said(),'');Object.assign(part('E'),{xAxis:20,yAxis:20});advance(60);Object.assign(part('E'),{xAxis:120,yAxis:200});advance(60);assert.equal(px(120,200),RED);Object.assign(part('E'),{xAxis:220,yAxis:20});advance(60);assert.equal(px(120,200),0)
 })
 await group('TFT_eSPI : le studio prévient quand la vraie bibliothèque n’aurait pas ses réglages',()=>{
  const ino='#include <TFT_eSPI.h>\n#define TFT_CS 15\n#define TFT_DC 2',good='#define ILI9341_DRIVER\n#define TFT_CS 15\n#define TFT_DC 2'
  assert.match(tftSetupIssue({'sketch.ino':ino}),/User_Setup\.h/);assert.match(tftSetupIssue({'sketch.ino':ino,'Setup_perso.h':good}),/User_Setup\.h/)
  assert.match(tftSetupIssue({'sketch.ino':ino,'User_Setup.h':good.replace('#define I','// #define I')}),/ILI9341_DRIVER/)
  for(const n of ['User_Setup.h','tft_setup.h'])assert.equal(tftSetupIssue({'sketch.ino':ino,[n]:good}),'')
  assert.equal(tftSetupIssue({'sketch.ino':'#include <Adafruit_ILI9341.h>'}),'')
  assert.equal(tftSetupIssue(tftExamples.find(e=>e.id==='tft-compteur').make().files),'')
 })
 await group('Le texte affiché est lu à voix haute avec la pièce',()=>{
  const tft=[...espProjects,...tftExamples].find(e=>e.id==='tft-meteo').make();({parts,wires,files}=validateProject(JSON.parse(JSON.stringify(tft))));lab={};activeFile='sketch.ino';code.value=files[activeFile];vm=null;prepareRun();advance(1500)
  assert.match(describePart(parts.find(p=>p.type==='tft'),{}),/affiche : .*\d/)
 })
 console.log(count+' groupes : écrans couleur OK')
}
