// Exécuter avec node tests/references.cjs. Rejoue les programmes de exemples/references et compare aux relevés Wokwi.
const { readFileSync, readdirSync, existsSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..'),base=join(root,'exemples','references')
const files=['draw','model','boards','solver','board-specs','rp1','pinmux','pin-jobs','trace','live-faults','net','rfid-lib','badge-memory','servo-lib','display-lib','files','files-arduino','files-python','sleep','sleep-python','touch-sense','power','avr-names','avr-registers','avr-sleep','tft-lib','net-socket','net-async','ble','ble-phone','ble-arduino','radio154','zigbee','thread','zigbee-arduino','thread-arduino','net-arduino','net-time','arduino-json','serial','net-python','cpp','kit-lib','sensor-lib','light-lib','debugger','engine','electric','programs','modules','plan','schema','workshop','versions','board-tools','ledc','extra','logic','editor-tools','bench','scenario','training','inspector','esp-family','python-translate','pymini','micro-async','micro-bus','ble-python','pi-python','linux-python','micropython','esp32-examples','starters','next-boards','pinouts','compat','peripherals','exchange','led-help','buses','scenarios','hardware-art','portable','devices','collection','analysis-tools','routing','oled-lib','display-bus','lcd-view','host-link']
const source=files.map(name=>readFileSync(join(root,'js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
const cases=readdirSync(base,{withFileTypes:true}).filter(d=>d.isDirectory()&&existsSync(join(base,d.name,'local.json'))).map(d=>{
 const dir=join(base,d.name)
 return {name:d.name,sketch:readFileSync(join(dir,'sketch.ino'),'utf8'),expected:readFileSync(join(dir,'wokwi.txt'),'utf8').trim().split('\n'),cfg:JSON.parse(readFileSync(join(dir,'local.json'),'utf8')),diagram:JSON.parse(readFileSync(join(dir,'diagram.json'),'utf8'))}
})
const results=runInNewContext(source+"\n;let code={value:''},io;("+replay.toString()+')(cases)',{cases,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout})
let gaps=0
for(const {name,lines,expected,cfg,pixels} of results){
 if(cfg.pixels)assert.deepEqual(JSON.parse(JSON.stringify(pixels)),cfg.pixels,name+' : image de l’écran')
 assert.equal(lines.length,expected.length,name+' : nombre de lignes\n'+lines.join('\n'))
 lines.forEach((line,i)=>{
  const want=expected[i],[k,v]=line.split('='),[,w]=want.split('=')
  if(cfg.gaps?.[k]){gaps++;return}
  const tol=cfg.tolerance?.[k]
  if(tol!=null)assert.ok(Math.abs(+v-+w)<=tol,name+' · '+k+' : '+v+' au lieu de '+w+' ± '+tol)
  else assert.equal(line,want,name+' · ligne '+(i+1))
 })
}
// Avec --rapport : les lignes des deux simulateurs, l'écart et sa raison, pour la page des écarts (point 90).
{
 const rows=results.map(({name,lines,expected,cfg})=>({id:name,title:cfg.title,date:cfg.date,board:cfg.board,ref:cases.find(c=>c.name===name).diagram.parts.find(p=>/^(board-(?!ssd)|wokwi-(arduino|pi|esp|attiny))/.test(p.type))?.type||'',
  rows:lines.map((local,i)=>{const [k]=local.split('='),tol=cfg.tolerance?.[k];return {wokwi:expected[i],local,...(tol!=null&&local!==expected[i]?{tol}:{}),...(cfg.expected?.[k]?{want:k+'='+cfg.expected[k]}:{}),...(cfg.gaps?.[k]&&local!==expected[i]?{why:cfg.gaps[k]}:{})}}),...(cfg.pixels?{image:cfg.pixels.lit+' points allumés, image identique'}:{})}))
 const page='// Généré par node tests/references.cjs --rapport. Ne pas modifier à la main.\nconst referenceResults='+JSON.stringify(rows)+'\n',file=join(root,'js','references-results.js')
 if(process.argv.includes('--rapport'))require('node:fs').writeFileSync(file,page)
 else assert.equal(readFileSync(file,'utf8'),page,'js/references-results.js n’est plus à jour : node tests/references.cjs --rapport')
}
runInNewContext(source+"\n;let code={value:''},io;("+boards.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout})
console.log(results.length+' référence'+(results.length>1?'s':'')+' Wokwi rejouée'+(results.length>1?'s':'')+', '+gaps+' écart'+(gaps>1?'s':'')+' connu'+(gaps>1?'s':'')+' documenté'+(gaps>1?'s':'')+'.')

function replay(cases){
 return cases.map(({name,sketch,expected,cfg,diagram})=>{
  const B=cfg.board,pin=n=>pins[B].find(p=>p.num===n)
  const power='U:'+pins[B].find(p=>p.label==='3V3').id,ground='U:'+pins[B].find(p=>p.label==='GND').id
  parts=[{id:'U',type:B,x:0,y:0,rot:0}];wires=[];lab={}
  for(const [n,value] of Object.entries(cfg.pots||{})){
   const id='P'+n
   parts.push({id,type:'pot',value:value/1023*100,x:0,y:0})
   wires.push([id+':VCC',power,0,[]],[id+':GND',ground,0,[]],[id+':SIG','U:'+pin(+n).id,0,[]])
  }
  if(cfg.oled){
   parts.push({id:'O',type:'oled',x:0,y:0})
   wires.push(['O:VCC',power,0,[]],['O:GND',ground,0,[]])
   for(const k of ['SDA','SCL'])wires.push(['O:'+k,'U:'+pin(cfg.oled[k]).id,0,[]])
  }
  // Montage complet : les pièces et les fils viennent du diagramme Wokwi lui-même.
  if(cfg.diagram){const d=fromDiagram(diagram);parts=d.parts;wires=d.wires}
  files={'sketch.ino':sketch};activeFile='sketch.ino';code.value=sketch
  io=network(new Set())
  const m=machine(executable(),io)
  m.advance(cfg.run||1000)
  // Empreinte des points allumés de l'écran, calculée comme pour le relevé Wokwi.
  let lit=0,hash=0
  if(cfg.pixels)for(let i=0;i<8192;i++){const on=m.pixels?.[i]?1:0;lit+=on;hash=(hash*31+on)>>>0}
  return {name,lines:m.log.map(x=>x.text).join('').trim().split('\n'),expected,cfg,pixels:{lit,hash}}
 })
}

// Cartes : broches I²C par défaut, absence d'ADC, minuteries 2.x, interruption et bus sur les cartes Linux.
function boards(){
 const gpio=(B,n)=>'U:'+pins[B].find(p=>p.num===n).id,label=(B,l)=>'U:'+pins[B].find(p=>p.label===l).id
 const setup=(B,extra,links)=>{
  parts=[{id:'U',type:B,x:0,y:0,rot:0},...extra.map(p=>({x:0,y:0,...p}))]
  const V=label(B,pins[B].some(p=>p.label==='3V3')?'3V3':'5V'),G=label(B,'GND')
  wires=[...extra.flatMap(p=>[[p.id+':VCC',V,0,[]],[p.id+':GND',G,0,[]]].filter(w=>(pins[p.type]||[]).some(q=>p.id+':'+q.id===w[0]))),...links.map(([a,b])=>[a,typeof b==='number'?gpio(B,b):b==='GND'?G:b,0,[]])]
  lab={}
  io=network(new Set())
 }
 const run=(sketch,ms=50)=>{files={'sketch.ino':sketch};activeFile='sketch.ino';code.value=sketch;const m=machine(executable(),io);m.advance(ms);return m.log.map(x=>x.text).join('').trim()}
 const ack="void setup(){Wire.begin();Wire.beginTransmission(0x3C);Serial.println(Wire.endTransmission());}\nvoid loop(){delay(10);}"
 // Wire.begin() sans broches : l'ESP32-S3 parle sur 8 et 9, plus sur 21 et 22 comme avant.
 setup('s3',[{id:'O',type:'oled'}],[['O:SDA',8],['O:SCL',9]]);assert.equal(run(ack),'0')
 setup('s3',[{id:'O',type:'oled'}],[['O:SDA',21],['O:SCL',22]].filter(([,n])=>pins.s3.some(p=>p.num===n)));assert.notEqual(run(ack),'0')
 setup('c6',[{id:'O',type:'oled'}],[['O:SDA',23],['O:SCL',22]]);assert.equal(run(ack),'0')
 setup('pico',[{id:'O',type:'oled'}],[['O:SDA',4],['O:SCL',5]]);assert.equal(run(ack),'0')
 setup('h4',[{id:'O',type:'oled'}],[]);assert.throws(()=>run(ack),/Précise les broches/)
 // Noms des broches analogiques et LED intégrée, valeurs du cœur Arduino.
 const names=B=>{setup(B,[],[]);return run('void setup(){Serial.print(A0);Serial.print(" ");Serial.println(LED_BUILTIN);}\nvoid loop(){delay(10);}')}
 assert.equal(names('s3cam'),'1 97');assert.equal(names('esp'),'36 2');assert.equal(names('c3'),'0 30');assert.equal(names('pico'),'26 25');assert.equal(names('uno'),'14 13')
 // LED RVB soudée sur la carte : digitalWrite, rgbLedWrite et bibliothèque NeoPixel, sans module ajouté.
 const light=body=>{files={'sketch.ino':body};activeFile='sketch.ino';code.value=body;const m=machine(executable(),io);m.advance(30);return Array.from(m.onboard||[])}
 setup('s3cam',[],[])
 assert.deepEqual(light('void setup(){pinMode(LED_BUILTIN,OUTPUT);digitalWrite(LED_BUILTIN,HIGH);}\nvoid loop(){delay(10);}'),[64,64,64])
 assert.deepEqual(light('void setup(){rgbLedWrite(RGB_BUILTIN,0,40,300);}\nvoid loop(){delay(10);}'),[0,40,255])
 assert.deepEqual(light('#include <Adafruit_NeoPixel.h>\nAdafruit_NeoPixel led(1,48,NEO_GRB+NEO_KHZ800);\nvoid setup(){led.begin();led.setPixelColor(0,led.Color(10,20,30));led.show();}\nvoid loop(){delay(10);}'),[10,20,30])
 // Écrire sur la LED RVB ne change aucune broche du connecteur.
 assert.equal(io.level[48]||0,0)
 // Entrée analogique : GPIO 1 à 20 seulement, puis vraie courbe d'une puce lue le 21 décembre 2026.
 assert.throws(()=>run('void setup(){Serial.println(analogRead(38));}\nvoid loop(){delay(10);}'),/GPIO 1 à 20/)
 for(const u of [0,1])for(const a of [0,1,2,3])for(let r=1;r<4096;r++)assert.ok(s3Millivolts(r,u,a)>=s3Millivolts(r-1,u,a)-2)
 assert.deepEqual([0,1,2,3].map(a=>Math.round(s3Millivolts(4095,0,a))),[958,1274,1789,3121])
 const real=(ratio,on)=>{
  parts=[{id:'U',type:'s3cam',x:0,y:0,rot:0},{id:'P',type:'pot',value:ratio,x:0,y:0}]
  wires=[['P:VCC',label('s3cam','3V3'),0,[]],['P:GND',label('s3cam','GND'),0,[]],['P:SIG',gpio('s3cam',4),0,[]]]
  lab={adcReal:on};io=network(new Set())
  return run('void setup(){Serial.print(analogRead(4));Serial.print(" ");Serial.print(analogReadMilliVolts(4));analogSetAttenuation(ADC_6db);Serial.print(" ");Serial.println(analogRead(4));}\nvoid loop(){delay(10);}').split(' ').map(Number)
 }
 assert.deepEqual(real(50,0),[2048,1650,2048])
 const measured=real(50,1)
 assert.ok(Math.abs(measured[0]-1990)<=2&&Math.abs(measured[1]-1650)<=1&&Math.abs(measured[2]-3766)<=3,measured.join())
 assert.equal(real(100,1)[0],4095)
 lab={}
 // Broche occupée par la PSRAM : avertissement au contrôle du câblage.
 setup('s3cam',[{id:'B',type:'button'}],[['B:1',36],['B:2','GND']])
 const notes=[];checkWiring(io,(p,text)=>notes.push(text));assert.ok(notes.some(n=>/GPIO 36 .*PSRAM/.test(n)))
 // Raspberry Pi 5 : interruption sur un bouton et lecture I²C d'un capteur, sans entrée analogique.
 setup('pi5',[{id:'M',type:'imu'},{id:'B',type:'button'}],[['M:SDA',2],['M:SCL',3],['B:1',17],['B:2','GND']])
 const pi="int n=0;\nvoid press(){n++;}\nvoid setup(){pinMode(17,INPUT_PULLUP);attachInterrupt(digitalPinToInterrupt(17),press,FALLING);Wire.begin();Wire.beginTransmission(0x68);Wire.write(0x75);Serial.print(\"ACK=\");Serial.println(Wire.endTransmission(false));Wire.requestFrom(0x68,1);Serial.print(\"WHO=\");Serial.println(Wire.read());}\nvoid loop(){delay(10);}"
 files={'sketch.ino':pi};activeFile='sketch.ino';code.value=pi
 let m=machine(executable(),io);m.advance(20)
 assert.deepEqual(m.log.map(x=>x.text).join('').trim().split('\n'),['ACK=0','WHO=104'])
 Object.assign(io,network(new Set(['B']),-1,io));m.advance(40);assert.equal(m.vars.n,1,'interruption du bouton sur le Pi 5')
 setup('pi5',[],[]);assert.throws(()=>run('void setup(){Serial.println(analogRead(2));}\nvoid loop(){delay(10);}'),/pas d’entrée analogique/)
 // Banana Pi : I²C sur M2 Berry (broches 3 et 5), interruption sur M2 Zero (broche 11).
 setup('berry',[{id:'M',type:'imu'}],[['M:SDA',3],['M:SCL',5]])
 assert.equal(run("void setup(){Wire.begin();Wire.beginTransmission(0x68);Serial.println(Wire.endTransmission());}\nvoid loop(){delay(10);}"),'0')
 setup('banana0',[{id:'B',type:'button'}],[['B:1',11],['B:2','GND']])
 const edge='int n=0;\nvoid press(){n++;}\nvoid setup(){pinMode(11,INPUT_PULLUP);attachInterrupt(digitalPinToInterrupt(11),press,CHANGE);}\nvoid loop(){delay(10);}'
 files={'sketch.ino':edge};code.value=edge;m=machine(executable(),io);m.advance(20)
 Object.assign(io,network(new Set(['B']),-1,io));m.advance(40);Object.assign(io,network(new Set(),-1,io));m.advance(60)
 assert.equal(m.vars.n,2,'appui et relâchement sur le Banana Pi M2 Zero')
 // BeagleBone Black : connecteurs P8 et P9, AIN0 sur 1,8 V (12 bits), PWM sur P9_14, règles des broches.
 assert.equal(pins.bone.length,92);assert.equal(pins.green.length,92)
 setup('bone',[{id:'P',type:'pot',value:50},{id:'R',type:'res',value:220},{id:'D',type:'led',color:'#f3262c'}],[])
 wires=[['P:VCC','U:p9_32',0,[]],['P:GND','U:p9_34',0,[]],['P:SIG','U:p9_39',0,[]],['U:p9_14','R:1',0,[]],['R:2','D:A',0,[]],['D:K','U:p9_1',0,[]]]
 io=network(new Set())
 assert.deepEqual(run("void setup(){pinMode(P9_14,OUTPUT);analogWrite(P9_14,128);Serial.println(analogRead(AIN0));Serial.println(P9_14);Serial.println(P8_13);}\nvoid loop(){delay(10);}").split('\n'),['2048','914','13'])
 assert.throws(()=>run('void setup(){analogWrite(P9_12,128);}\nvoid loop(){delay(10);}'),/pas de sortie PWM/)
 assert.throws(()=>run('void setup(){Serial.println(analogRead(P8_3));}\nvoid loop(){delay(10);}'),/AIN0 à AIN6/)
 setup('bone',[{id:'M',type:'imu'}],[]);wires=[['M:VCC','U:p9_3',0,[]],['M:GND','U:p9_1',0,[]],['M:SDA','U:p9_20',0,[]],['M:SCL','U:p9_19',0,[]]];io=network(new Set())
 assert.equal(run("void setup(){Wire.begin();Wire.beginTransmission(0x68);Serial.println(Wire.endTransmission());}\nvoid loop(){delay(10);}"),'0','I2C2 sur P9_19 et P9_20')
 // LattePanda V1 et 3 Delta : l'hôte envoie des commandes, le 32U4 répond ; chaque côté redémarre seul.
 assert.throws(()=>parseHost('LED 1'),/Ligne non comprise/)
 assert.deepEqual(parseHost('200 N\n100 LED 1').map(c=>c.cmd),['LED 1','N'])
 for(const B of ['latte','delta']){
  setup(B,[],[])
  const sk='int n=0;\nString line="";\nvoid setup(){Serial.begin(9600);pinMode(13,OUTPUT);Serial.println("PRET");}\nvoid loop(){if(Serial.available()){line=Serial.readStringUntil(\'\\n\');n=n+1;if(line=="LED 1"){digitalWrite(13,HIGH);Serial.println("OK 1");}if(line=="N")Serial.println(n);}delay(5);}'
  files={'sketch.ino':sk};activeFile='sketch.ino';code.value=sk
  let m=machine(executable(),io),s=hostSession('100 LED 1\n200 N',0)
  for(let t=0;t<=400;t+=5){m=m.advance(t)??m;hostTick(s,m)}
  assert.deepEqual(JSON.parse(JSON.stringify(s.items.map(i=>[i.state,i.reply]))),[['reçue','OK 1'],['reçue','2']],B)
  assert.ok(s.items.every(i=>i.delay<=10),B+' : délai')
  assert.equal(s.events[0].text,'PRET');assert.ok(io.level[13]>0)
  m=m.reboot();assert.equal(m.now,400);assert.equal(io.level[13],undefined,'broches relâchées au redémarrage')
  const again=hostSession('100 N\n300 SANS',m.now,150)
  for(let t=405;t<=1000;t+=5){m=m.advance(t)??m;hostTick(again,m)}
  assert.equal(again.items[0].reply,'1','le compteur du microcontrôleur repart de zéro')
  assert.equal(again.items[1].state,'sans réponse')
  assert.equal(s.items[1].reply,'2','le relevé de l’hôte reste intact')
  assert.ok(m.log.some(e=>e.text.includes('Redémarrage · bouton de la carte')))
 }
 // Minuterie avec l'ancienne API 2.x : horloge de 80 MHz divisée par 80, alarme à 100 ms.
 setup('esp',[],[])
 const old='hw_timer_t * t = NULL;\nint n=0;\nvoid IRAM_ATTR tick(){n++;}\nvoid setup(){t=timerBegin(0,80,true);timerAttachInterrupt(t,&tick,true);timerAlarmWrite(t,100000,true);timerAlarmEnable(t);}\nvoid loop(){delay(10);}'
 files={'sketch.ino':old};code.value=old;m=machine(executable(),io);m.advance(550)
 assert.equal(m.vars.n,5,'alarmes de 100 ms en 550 ms')
 console.log('Cartes : broches I²C, interruptions, ADC et minuteries vérifiés.')
}
