// Exécuter avec node tests/projets.cjs. Petits projets ESP32 de la galerie, joués de bout en bout, et bibliothèque MFRC522.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
files.push('library-index','libraries','esp32-projects','memory-examples','pi5-projects')
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>({getItem:()=>null,setItem(){},removeItem(){},key:()=>null,length:0})
runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{},traceTick=()=>{};("+checks.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast(){},setTimeout,clearTimeout,structuredClone,performance,TextEncoder})

function checks(){
 const load=(d,py)=>{({parts,wires,files}=validateProject(JSON.parse(JSON.stringify(d))));lab={};activeFile=py?'main.py':'sketch.ino';code.value=files[activeFile];vm=null;pressed=new Set();prepareRun()}
 const open=(id,py)=>load([...espProjects,...piProjects].find(e=>e.id===id).make(),py)
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(Math.min(end,vm.now+50),false)}
 const lit=(...ids)=>ids.map(id=>+((io.lights()[id]||0)>.05)).join(''),said=()=>vm.log.map(e=>e.text).join(''),lines=()=>said().trim().split(/\r?\n/)
 const press=(ms=100)=>{pressed.add('B');advance(ms);pressed.delete('B');advance(20)}
 // Toutes les pièces sont alimentées et câblées sans défaut signalé.
 for(const e of [...espProjects,...piProjects]){load(e.make());advance(200);assert(parts.length>3&&wires.every(w=>w.slice(0,2).every(k=>{const [id,p]=k.split(':');return pins[part(id).type].some(q=>q.id===p)})),e.id)}

 for(const py of [false,true]){
  open('projet-feu',py);const now=()=>lit('R','J','V','PR','PV')
  advance(5000);assert.equal(now(),'00110','sans demande, les voitures passent');press();advance(300);assert.equal(now(),'01010');advance(2000);assert.equal(now(),'10010');advance(1000);assert.equal(now(),'10001')
  const seen=new Set();advance(3600);for(let k=0;k<16;k++){advance(100);seen.add(now())}assert(seen.has('10001')&&seen.has('10010'),'le vert piéton clignote');advance(1200);assert.equal(now(),'10010');advance(2300);assert.equal(now(),'00110')
  // Une demande faite pendant le vert minimal est gardée.
  press();advance(1000);assert.equal(now(),'00110');advance(3200);assert.equal(now(),'01010')

  open('projet-variateur',py);const duty=()=>{let n=0;for(let k=0;k<200;k++){advance(1);n+=io.voltage('cpu:'+pins.esp.find(p=>p.num===25).id)>1}return n/200}
  part('P').value=0;advance(300);const low=duty();part('P').value=50;advance(300);const mid=duty();part('P').value=100;advance(300);const high=duty()
  assert(low<.03&&Math.abs(mid-.25)<.05&&high>.97,[low,mid,high].join());assert.match(said(),/Curseur (?:49|50) ?%/)

  open('projet-alarme',py);advance(200);assert.equal(lit('D'),'0');press();advance(3300);assert.match(lines().at(-1),/^Armée/);assert.equal(lit('D'),'1')
  part('PIR').value=1;advance(300);part('PIR').value=0;assert.match(lines().at(-1),/Mouvement/);press();advance(200);assert.match(lines().at(-1),/Désarmée/)
  press();advance(3300);part('PIR').value=1;advance(300);part('PIR').value=0;advance(5300);assert.match(lines().at(-1),/Sirène/);const heard=()=>!!(vm.tones?.has(26)||io.pwm[26]>.4);assert(heard(),'le buzzer sonne');assert([660,880].includes(vm.tones?.get(26)?.frequency||vm.pwmHz[26]));advance(15000);assert.match(lines().at(-1),/^Armée/);assert(!heard(),'il se tait')
 }

 // Raspberry Pi 5 : la lampe suit l'inclinaison, le bouton passe par une interruption du RP1.
 for(const py of [false,true]){
  open('pi5-lampe',py);advance(600);const force=()=>io.pwm[18]
  assert(Math.abs(force()-.5)<.01,'demi-lumière : '+force());assert.match(lines().at(-1),/Inclinaison 500 mg, lampe (?:127|49 ?%|50 ?%)/);assert(!/absent/.test(said()))
  part('M').value=-1;advance(600);assert(force()>.99);press();advance(400);assert.equal(force(),0);press();advance(400);assert(force()>.99)
  assert.equal(vm.rp1.pins[17].irqs,2);assert.equal(rp1Pin(vm,18).name,'PWM0[2]');assert(vm.rp1.i2c[1].frames>4&&!vm.rp1.i2c[1].missing)
 }

 open('projet-coffre');advance(500);assert.deepEqual(lines(),['Firmware Version: 0x92 = v2.0','Présente un badge']);assert.equal(lit('R','V'),'00')
 const badge=(uid,ms)=>{part('L').uid=uid;part('L').badge=true;advance(400);part('L').badge=false;advance(ms)}
 const angle=()=>Math.round(vm.servo[signalPin(part('S'),'SIG')])
 badge('A001',500);assert.equal(lines().at(-1),'41303031 : ouvert');assert.equal(lit('R','V'),'01');assert.equal(angle(),90);advance(5000);assert.equal(lines().at(-1),'Fermé');assert.equal(angle(),0)
 badge('C003',1200);badge('C003',1200);badge('DE AD BE EF',500);assert.match(lines().at(-2),/DEADBEEF : refusé, essai 3 sur 3/);assert.equal(lines().at(-1),'Bloqué dix secondes');badge('A001',500);assert.equal(lines().at(-1),'Bloqué dix secondes');advance(10000);badge('B002',300);assert.equal(lines().at(-1),'42303032 : ouvert')
 // Un badge laissé sur le lecteur après PICC_HaltA() ne se relit pas.
 open('projet-coffre');part('L').badge=true;advance(12000);assert.equal(said().match(/ouvert/g).length,1)
 // Fil MISO oublié : comme en vrai, le lecteur ne répond pas et le dit.
 const cut=espProjects.find(e=>e.id==='projet-coffre').make();cut.wires=cut.wires.filter(w=>w[0]!=='L:MISO');load(cut);part('L').badge=true;advance(500);assert.match(said(),/Communication failure/);assert(!/ouvert/.test(said()))
 assert.deepEqual([...badgeBytes('ADMIN')],[65,68,77,73,78,0,0]);assert.deepEqual([...badgeBytes('04:A2:2B')],[48,52,58,65,50,58,50,66,0,0]);assert.deepEqual([...badgeBytes('04 A2 2B 7C')],[4,162,43,124])

 open('projet-compteur');advance(300);const pass=(...ids)=>{for(const id of ids){part(id).value=1;advance(300);part(id).value=0;advance(100)}advance(200)}
 pass('DEHORS','DEDANS');pass('DEHORS','DEDANS');assert.match(lines().at(-1),/Présents 2, entrées 2/);pass('DEDANS','DEHORS');assert.match(lines().at(-1),/Présents 1, entrées 2/)
 pass('DEHORS');advance(3500);pass('DEDANS');advance(3500);assert.match(lines().at(-1),/Présents 1, entrées 2/);press();assert.match(lines().at(-1),/Présents 0, entrées 0/);pass('DEDANS','DEHORS');assert.match(lines().at(-1),/Présents 0/)
 // PWM matériel des ESP32 (cœur Arduino 3).
 const run=(body,type='esp')=>{({parts,wires,files}=validateProject({name:'PWM',parts:[{id:'cpu',type,x:0,y:0,rot:0,active:true}],wires:[],files:{'sketch.ino':'void setup(){Serial.begin(115200);'+body+'}\nvoid loop(){delay(10);}'},activeFile:'sketch.ino'}));lab={};activeFile='sketch.ino';code.value=files[activeFile];vm=null;prepareRun();advance(50)}
 run('Serial.println(ledcAttach(4,5000,10));ledcWrite(4,256);Serial.println(ledcRead(4));Serial.println(ledcReadFreq(4));');assert.deepEqual(lines(),['1','256','5000']);assert.equal(io.pwm[4],.25)
 run('ledcAttach(4,5000,8);ledcWrite(4,255);');assert.equal(io.pwm[4],1);run('ledcAttach(4,5000,8);ledcWrite(4,64);ledcOutputInvert(4,true);');assert.equal(io.pwm[4],.75)
 run('ledcAttach(4,5000,8);Serial.println(ledcWriteTone(4,440));Serial.println(ledcWriteNote(4,NOTE_A,4));');assert.deepEqual(lines(),['440','440']);assert.equal(vm.tones.get(4).frequency,440)
 run('analogWriteResolution(4,10);analogWrite(4,1023);');assert.equal(io.pwm[4],1)
 // Servomoteur piloté à la main : 1,5 ms sur 20 ms, soit 90 degrés.
 run('ledcAttach(4,50,14);ledcWrite(4,1229);');assert(Math.abs(vm.servo[4]-90)<.2)
 assert.throws(()=>run('ledcWrite(4,10);'),/Ajoute ledcAttach/);assert.throws(()=>run('ledcSetup(0,5000,8);'),/version 3/);assert.throws(()=>run('ledcAttach(4,40000000,8);'),/80 MHz/);assert.throws(()=>run('ledcAttach(4,50,16);','s3'),/14 bits/);assert.throws(()=>run('ledcAttach(9,5000,8);','uno'),/analogWrite/)
 // ESP32Servo : impulsions, bornes et arrondis de la vraie bibliothèque (version 6.0.0, pas de 19,5 µs).
 const servo=(text,board)=>{run(text,board);return said().trim().split(/\r?\n/)},near=(v,want)=>assert(Math.abs(v-want)<.6,v+' au lieu de '+want)
 assert.deepEqual(servo('Servo s;Serial.println(s.attached());ESP32PWM::allocateTimer(0);s.setPeriodHertz(50);s.attach(4);s.write(90);Serial.println(s.read());Serial.println(s.readMicroseconds());Serial.println(s.attached());'),['0','89','1464','1']);near(vm.servo[4],90)
 servo('Servo s;s.attach(4,1000,2000);s.write(0);');near(vm.servo[4],(1000-544)*180/1856);servo('Servo s;s.attach(4);s.write(1500);');near(vm.servo[4],92.7);servo('Servo s;s.attach(4);s.writeMicroseconds(9000);');near(vm.servo[4],180)
 // Tableau de servos, puis arrêt des impulsions : le bras garde sa place.
 servo('Servo s[2];s[0].attach(4);s[1].attach(5);s[0].write(30);s[1].write(150);s[0].detach();Serial.println(s[0].attached());');near(vm.servo[4],30);near(vm.servo[5],150);assert(!io.pwm[4]&&io.pwm[5]>0);assert.equal(said().trim(),'0')
 // Carte AVR : précision d'une microseconde, impulsions dès attach(). setPeriodHertz() n'y existe pas.
 assert.deepEqual(servo('Servo s;s.attach(4);Serial.println(s.readMicroseconds());s.write(90);Serial.println(s.readMicroseconds());Serial.println(s.read());','uno'),['1500','1472','90']);assert.throws(()=>servo('Servo s;s.setPeriodHertz(50);','uno'),/sur cette carte/)
 assert.throws(()=>servo('Servo s;s.attach(4);s.setPeriodHertz(50);'),/avant attach/)
 servo('ESP32PWM p;p.attachPin(4,1000,10);p.writeScaled(0.5);');assert(Math.abs(io.pwm[4]-.5)<.01)
 // Aide au stationnement : gpiozero et C++ donnent le même comportement.
  for(const py of [true,false]){
   open('pi5-distance',py);const on=n=>io.level[n]>0
   advance(900);assert(on(17)&&!on(27),'loin : vert');part('U').distance=40;advance(700);assert(!on(17)&&on(27),'près : rouge')
   let beeps=0,last=false;for(let k=0;k<100;k++){advance(10);if(on(18)&&!last)beeps++;last=on(18)}assert(beeps>=2&&beeps<=5,'bips : '+beeps)
   pressed.add('B');advance(100);pressed.delete('B');advance(400);let heard=false;for(let k=0;k<60;k++){advance(10);heard||=on(18)}assert(!heard,'son coupé')
  }
 // Raspberry Pi 4 : les deux boucles passent ; un fil retiré se voit, et la bonne liaison est nommée.
 for(const py of [true,false])for(const [cut,led,text] of [[null,'10',/bonjour|revient/],[':7',null,null]]){
  if(cut){
   for(const [pin,word] of [[9,/SPI.*(?:\[0, 0, 0, 0\]|regarde le fil 10)/],[15,/(?:Série b''|regarde le fil 14)/]]){
    const d=[...piProjects].find(e=>e.id==='pi4-liaisons').make(),key='cpu:'+pins.pi4.find(p=>p.num===pin).id
    d.wires=d.wires.filter(w=>w[1]!==key);load(d,py);advance(700);assert.equal(lit('V','J'),'01','fil de '+pin+' retiré');assert.match(said(),word)
   }
  }else{open('pi4-liaisons',py);advance(700);assert.equal(lit('V','J'),led);assert.match(said(),text)}
 }
 console.log('PWM matériel des ESP32, 8 projets joués en C++, 6 en Python, et lecteur de badges MFRC522 vérifiés.')
}
