// Exécuter avec node tests/instruments.cjs. Points 61 à 70 : captures, trames, mesures, pannes et rapport.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=eval(readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=(\[.*?\])/)[1]).concat('wiring','electric-lab','chip-run','trace-panel','faults-panel','share','net-panel','report')
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
const real=JSON.parse(readFileSync(join(__dirname,'signaux-uno.json'),'utf8')).voies
runInNewContext(source+`\n;let code={value:''},io,vm,samples=[],lastSample,lastLog,lastPress,running=false,firmware7=null;const escapeText=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),pressed=new Set(),testButton=()=>part('B'),testLED=()=>part('D'),storageKey='essai',$=id=>id==='title'?{value:'Essai'}:null,project=()=>({lab,profiles,name:'Essai',parts,wires,files,activeFile,code:code.value}),save=()=>{};saveFile=()=>{files[activeFile]=code.value};(${verify.toString()})(real)`,{real,assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout,TextEncoder,structuredClone,navigator:{userAgent:'Essai Chrome/1.0'}})
console.log('Signaux d’un vrai binaire Uno relus, déclenchements, recherche, noms, durées, référence, tolérance, pannes et rapport vérifiés.')

function verify(real){
 const plain=x=>JSON.parse(JSON.stringify(x)),near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,(msg||'')+' : '+a+' au lieu de '+b)
 const pinId=(t,n)=>pins[t].find(p=>typeof n==='number'?p.num===n:p.label===n).id
 function load(src,{board='uno',lab:config={},build,py=false}={}){
  vm=null;pressed.clear();clearFaults()
  const d=starterData(board,py?'py':'ino','Essai',false)
  d.files[d.activeFile]=src;d.lab=config
  build?.(d,n=>d.parts[0].id+':'+pinId(board,n))
  ;({parts,wires,files,activeFile,lab}=validateProject(d))
  code.value=files[activeFile]
  prepareRun()
 }
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(end,false)}
 const run=(src,ms,o)=>{load(src,o);advance(ms)}
 const text=f=>f.map(x=>String.fromCharCode(x.value)).join('')

 // ── Signaux d'un binaire compilé par Arduino : SoftwareSerial, shiftOut et port série matériel ──
 const uno=newTrace();for(const [k,c] of Object.entries(real))c.t.forEach((t,i)=>traceSet(uno,k,t,c.v[i]));uno.last=200
 let r=decodeUART(uno,{key:'7',baud:9600});assert.equal(text(r.frames),'Bonjour 42\r\n');assert.ok(r.frames.every(f=>!f.error))
 r=decodeUART(uno,{key:'6',baud:38400});assert.deepEqual(plain(r.frames.map(f=>f.value)),[0x55,0x6E,0x6F,0xE9])
 r=decodeUART(uno,{key:'1',baud:9600,bits:7,parity:'E'});assert.equal(text(r.frames),'pair');assert.ok(r.frames.every(f=>!f.error),'parité paire')
 assert.ok(decodeUART(uno,{key:'1',baud:9600,bits:7,parity:'O'}).frames.every(f=>f.error==='parite'),'parité impaire refusée')
 assert.equal(guessBaud(uno,'7').baud,9600);assert.equal(guessBaud(uno,'6').baud,38400)
 assert.ok(decodeUART(uno,{key:'7',baud:19200}).frames.some(f=>f.error),'débit double : erreurs')
 assert.ok(decodeUART(uno,{key:'6',baud:9600}).frames.some(f=>f.error||f.value!==0x55),'débit quatre fois trop lent')
 assert.deepEqual(plain(decodeSPI(uno,{mosi:'8',sck:'9'}).frames.map(f=>f.value)),[0xA5,0x3C,0x80],'shiftOut, dont un octet poids faible en tête')

 // ── Les signaux dessinés par le studio pour les mêmes octets ──
 run('void setup(){Serial.begin(9600,SERIAL_7E1);Serial.print("pair");}void loop(){}',20)
 const own=io.trace.ch.get('1');assert.equal(text(decodeUART(io.trace,{key:'1',baud:9600,bits:7,parity:'E'}).frames),'pair')
 assert.deepEqual(plain(own.v.slice(1)),plain(real['1'].v.slice(real['1'].v.length-own.v.length+1)),'mêmes niveaux que le port série compilé')
 for(let i=2;i<own.t.length;i++)near(own.t[i]-own.t[i-1],real['1'].t[real['1'].t.length-own.t.length+i]-real['1'].t[real['1'].t.length-own.t.length+i-1],.004,'durée du front '+i)
 for(const [name,f] of [['SERIAL_8N1',[8,'N',1]],['SERIAL_8O2',[8,'O',2]],['SERIAL_5E1',[5,'E',1]]])assert.deepEqual(plain(Object.values(serialFormat(serialCodes[name]))),f)
 assert.deepEqual([0x06,0x26,0x34,0x0E].map(c=>plain(Object.values(serialFormat(c))).join('')),['8N1','8E1','7O1','8N2'])
 // Un accent part en deux octets, Serial.write() en un seul, println() ajoute \r\n.
 run('void setup(){Serial.begin(115200);Serial.println("é");Serial.write(233);}void loop(){}',20)
 assert.deepEqual(plain(decodeUART(io.trace,{key:'1',baud:115200}).frames.map(f=>f.value)),[0xC3,0xA9,13,10,233])

 // ── Fronts à l'heure exacte, y compris entre deux mesures ──
 run('void setup(){pinMode(8,OUTPUT);pinMode(9,OUTPUT);digitalWrite(8,HIGH);delayMicroseconds(50);digitalWrite(8,LOW);delay(3);digitalWrite(9,HIGH);}void loop(){delay(10);}',30)
 assert.deepEqual(plain(io.trace.ch.get('8').t.map(t=>+t.toFixed(4)).slice(-2)),[0,.05]);near(io.trace.ch.get('9').t.at(-1),3.05,1e-6,'front de D9')
 // PWM : 50 Hz, rapport 64/255.
 run('void setup(){analogWrite(9,64);}void loop(){delay(10);}',100)
 const wave=traceEvents(io.trace,['9'],20,59.9);assert.deepEqual(plain(wave.map(e=>[+e.t.toFixed(3),e.v])),[[25.02,0],[40,1],[45.02,0]].map(x=>x))
 run('void setup(){tone(8,500,20);}void loop(){delay(5);}',40)
 assert.equal(traceEvents(io.trace,['8'],-1,19.9).filter(e=>e.v===1).length,10,'500 Hz pendant 20 ms');assert.equal(traceLevel(io.trace,'8',35),0)

 // ── I²C : adresse, sens, réponses, départ répété ──
 const rtc=(d,pin)=>{d.parts.push({id:'rtc',type:'rtc',x:300,y:0});d.wires.push([pin('GND'),'rtc:GND',1,[]],[pin('5V'),'rtc:'+(pins.rtc.find(p=>['5V','VCC'].includes(p.id)).id),0,[]],[pin(18),'rtc:SDA',2,[]],[pin(19),'rtc:SCL',3,[]])}
 const clock='#include <Wire.h>\nvoid setup(){Wire.begin();Wire.beginTransmission(0x68);Wire.write(0);Wire.write(0x45);Wire.endTransmission();delay(20);Wire.beginTransmission(0x50);int e=Wire.endTransmission();Serial.begin(9600);Serial.println(e);delay(20);Wire.beginTransmission(0x68);Wire.write(0);Wire.endTransmission(false);Wire.requestFrom(0x68,2);}void loop(){delay(5);}'
 run(clock,80,{build:rtc})
 const i2c=decodeI2C(io.trace,{sda:'18',scl:'19'}).frames
 assert.deepEqual(plain(i2c.map(p=>[p.address,p.read,p.ack,p.bytes.map(b=>b.value)])),[[0x68,false,true,[0,0x45]],[0x50,false,false,[]],[0x68,false,true,[0]],[0x68,true,true,[0x45,0]]])
 assert.ok(i2c[3].again&&!i2c[2].stop,'départ répété');assert.equal(i2c[3].bytes[1].ack,false,'dernier octet lu : refusé par la carte')
 near(i2c[0].to-i2c[0].from,.285,.03,'trois octets à 100 kHz')
 assert.match(decodeBus(io.trace,{kind:'i2c',sda:'18',scl:'19'}).map(f=>f.text).join('|'),/0x50 · écriture · pas de réponse/)
 // Durée des bus comptée : l'écriture de 32 octets à 100 kHz bloque environ 3 ms.
 const block='#include <Wire.h>\nlong d=0;void setup(){Wire.begin();long t=micros();Wire.beginTransmission(0x68);for(int i=0;i<32;i++)Wire.write(i);Wire.endTransmission();d=micros()-t;}void loop(){delay(5);}'
 run(block,20,{build:rtc});assert.equal(vm.vars.d,0)
 run(block,20,{build:rtc,lab:{busTime:1}});near(vm.vars.d,2995,60,'durée comptée')

 // ── SPI ──
 run('#include <SPI.h>\nvoid setup(){pinMode(10,OUTPUT);digitalWrite(10,HIGH);SPI.begin();digitalWrite(10,LOW);SPI.transfer(0xA5);SPI.transfer(0x3C);digitalWrite(10,HIGH);SPI.transfer(0xFF);}void loop(){delay(5);}',10)
 assert.deepEqual(plain(decodeSPI(io.trace,{mosi:'11',sck:'13',miso:'12',cs:'10'}).frames.map(f=>f.value)),[0xA5,0x3C],'CS borne la lecture')

 // ── Déclenchement ──
 const shoot=(src,trig,ms,o={},cfg={})=>{
  analyser.armed=false;load(src,o);lab.scope={...structuredClone(scopeDefault),span:20,pre:25,...cfg,trig:{bits:{},...trig}}
  Object.assign(analyser,{armed:true,hit:null,segments:[],scanned:-1e-9});advance(ms);return analyser.segments
 }
 const count='void setup(){for(int p=2;p<6;p++)pinMode(p,OUTPUT);}int n=0;void loop(){for(int k=0;k<4;k++)digitalWrite(2+k,(n>>k)&1);n++;delay(10);}'
 let s=shoot(count,{kind:'pattern',bits:{2:'1',3:'0',4:'1',5:'0'}},200)
 assert.equal(s.length,1);near(s[0].hit,50,1e-6,'motif 0101 au sixième pas');near(s[0].from,45,1e-6,'quart gardé avant');near(s[0].to,65,1e-6)
 assert.equal(analyser.armed,false);assert.equal(traceLevel(s[0].trace,'4',46),1,'état d’avant gardé')
 assert.ok(s[0].samples.every(p=>p.t>=45&&p.t<=65)&&s[0].samples.length>10)
 s=shoot(count,{kind:'pattern',bits:{2:'1',3:'0',4:'1',5:'0'}},420,{},{mode:'each'});assert.deepEqual(plain(s.map(c=>Math.round(c.hit))),[50,210,370],'à chaque passage')
 // Un motif tenu : une combinaison de passage ne suffit pas.
 s=shoot('void setup(){pinMode(4,OUTPUT);digitalWrite(4,1);delay(2);digitalWrite(4,0);delay(20);digitalWrite(4,1);delay(30);digitalWrite(4,0);}void loop(){delay(5);}',{kind:'pattern',bits:{4:'1'},hold:10},90);assert.equal(s.length,1);near(s[0].hit,32,1e-6,'tenu 10 ms')
 s=shoot(clock,{kind:'i2c',sda:'18',scl:'19',address:0x50,way:'nack',value:null},120,{build:rtc});assert.equal(s.length,1);near(s[0].hit,20,.5,'adresse sans réponse')
 s=shoot(clock,{kind:'i2c',sda:'18',scl:'19',address:0x68,way:'read',value:0x45},120,{build:rtc});assert.equal(s.length,1);near(s[0].hit,40,1,'lecture qui contient 0x45');assert.match(s[0].why,/0x68 en lecture/)
 const talk='int n=0;void setup(){Serial.begin(9600);}void loop(){Serial.print("t=");Serial.println(n++);delay(30);}'
 s=shoot(talk,{kind:'uart',key:'1',baud:9600,bits:8,parity:'N',stop:1,text:'3\\r',bytes:parseBytes('3\\r')},200);assert.equal(s.length,1);near(s[0].hit,90+2*10/9.6,1.2,'suite d’octets')
 s=shoot(talk,{kind:'uart',key:'1',baud:19200,bits:8,parity:'N',stop:1,error:true},100);assert.equal(s.length,1);assert.match(s[0].why,/débit/)
 s=shoot(talk,{kind:'serial',text:'2'},200);assert.equal(s.length,1);near(s[0].hit,60,1,'message série')
 s=shoot('void setup(){wdt_enable(100);}void loop(){delay(300);}',{kind:'error'},140);assert.equal(s.length,1);assert.match(s[0].why,/chien de garde/);near(s[0].from,95,1,'avant la panne')
 s=shoot(count,{kind:'edge',key:'5',dir:'up'},200);near(s[0].hit,80,1e-6)
 // Une interruption qui écrit à l'instant même d'une mesure n'échappe pas à la recherche.
 s=shoot('void f(){digitalWrite(6,HIGH);}void setup(){pinMode(6,OUTPUT);attachInterrupt(digitalPinToInterrupt(3),f,RISING);digitalWrite(3,HIGH);}void loop(){delay(10);}',{kind:'edge',key:'6',dir:'up'},60);assert.equal(s.length,1)
 assert.deepEqual(plain(['0x3C','60','OK','"A"','0x41 13','']).map(t=>plain(parseBytes(t))),[[0x3C],[60],[79,75],[65],[0x41,13],null])

 // ── Recherche ──
 run(count,200);let src=traceSource(-1)
 assert.equal(searchTrace(src,{kind:'up',key:'5'})[0].t,80);assert.equal(searchTrace(src,{kind:'both',key:'2'}).length,20,'un front par pas')
 assert.ok(searchTrace(src,{kind:'long',key:'5',ms:79}).length>=1)
 run(talk,200);src=traceSource(-1);const bus={kind:'uart',key:'1',baud:9600,bits:8,parity:'N',stop:1}
 assert.equal(searchTrace(src,{kind:'byte',text:'0x33',bus}).length,1);assert.equal(searchTrace(src,{kind:'serial',text:'4'})[0].t,120);assert.equal(searchTrace(src,{kind:'error',bus}).length,0)

 // ── Noms : un point de la carte et un point après la résistance ──
 const lamp=(d,pin)=>{d.parts.push({id:'R',type:'res',x:300,y:0,value:330},{id:'D',type:'led',x:300,y:100,color:'#f3262c'});d.wires.push([pin(8),'R:1',2,[]],['R:2','D:A',2,[]],['D:K',pin('GND'),1,[]])}
 const flash='void setup(){pinMode(8,OUTPUT);}void loop(){digitalWrite(8,HIGH);delay(50);digitalWrite(8,LOW);delay(50);}'
 run(flash,220,{build:lamp,lab:{names:{'R:1':'Commande LED','D:A':'Anode','X:9':'Perdu'}}})
 assert.deepEqual(plain(traceLabels),{8:'Commande LED','D:A':'Anode'})
 assert.match(traceVCD(io.trace,['8','D:A'],0,200),/\$var wire 1 ! Commande_LED \$end\n\$var wire 1 " Anode \$end/);assert.match(traceCSV(io.trace,['8','D:A'],0,200),/^ms;Commande LED;Anode\n/)
 const vcd=edgesVCD(traceVCD(io.trace,['8'],0,200));assert.deepEqual(plain(vcd.slice(1)),['Commande_LED à 50000 µs → 0','Commande_LED à 100000 µs → 1','Commande_LED à 150000 µs → 0','Commande_LED à 200000 µs → 1'])
 near(signals.find(s=>s.t>10&&s.t<50).values['D:A'],1.9,.3,'tension de l’anode');assert.equal(planNets().of('R:1').given,'Commande LED');assert.match(makeVCD(signals,['8']),/Commande_LED/)
 assert.deepEqual(plain(vcdNames(['8','8'])),['Commande_LED','Commande_LED_2'])

 // ── Durée des fonctions et retards ──
 const slowly='void mesurer(){delay(12);}void afficher(int n){for(int i=0;i<n;i++)delay(4);mesurer();}void vite(){digitalWrite(7,LOW);}void setup(){pinMode(8,OUTPUT);pinMode(7,OUTPUT);}void loop(){digitalWrite(8,HIGH);afficher(3);vite();digitalWrite(8,LOW);delay(20);}'
 run(slowly,200);src=traceSource(-1)
 assert.equal(vm.stats.get('afficher').max,24);assert.equal(vm.stats.get('vite').ms,0)
 const gap=edgeGaps(src,'8').filter(g=>traceLevel(src.trace,'8',g.from)===1)[0];assert.equal(gap.ms,24)
 const why=delayCauses(src.calls,gap.from,gap.to);assert.deepEqual(plain(why.map(c=>[c.name,c.ms,c.line,c.where])),[['delay',12,1,'loop → afficher'],['delay',12,1,'loop → afficher → mesurer']]);near(why.reduce((n,c)=>n+c.ms,0),gap.ms,1e-9,'tout le retard est expliqué')
 const link='int n=0;void setup(){pinMode(2,INPUT);pinMode(3,OUTPUT);pinMode(8,OUTPUT);}void attendre(){delay(7);}void loop(){digitalWrite(3,HIGH);attendre();digitalWrite(8,HIGH);delay(3);digitalWrite(3,LOW);digitalWrite(8,LOW);delay(10);}'
 run(link,100);const lat=latencies(io.trace,'3','8','up',0,100);assert.ok(lat.length>=4&&lat.every(l=>Math.abs(l.ms-7)<1e-9))
 // MicroPython : mêmes mesures.
 run('from machine import Pin\nimport time\nled = Pin(2, Pin.OUT)\ndef pause(n):\n    time.sleep_ms(n)\nwhile True:\n    led.value(1)\n    pause(30)\n    led.value(0)\n    time.sleep_ms(10)\n',200,{board:'esp',py:true})
 assert.equal(vm.stats.get('pause').max,30);src=traceSource(-1);const py=edgeGaps(src,'2')[0];assert.equal(py.ms,30);assert.deepEqual(plain(delayCauses(src.calls,py.from,py.to).map(c=>[c.name,Math.round(c.ms),c.where])),[['sleep',30,'pause']])

 run('from machine import Pin, I2C\nbus = I2C(0, scl=Pin(22), sda=Pin(21))\nprint(len(bus.scan()), "é")\n',200,{board:'esp',py:true})
 assert.equal(decodeI2C(io.trace,{sda:'21',scl:'22'}).frames.length,112,'recherche : 112 adresses appelées');assert.deepEqual(plain(decodeUART(io.trace,{key:'1',baud:115200}).frames.map(f=>f.value)),[48,32,0xC3,0xA9,13,10])

 // ── Relevé de référence, quel que soit l'instant de départ ──
 const beat=(wait,a,b,msg='tic')=>`void setup(){Serial.begin(9600);pinMode(8,OUTPUT);pinMode(9,OUTPUT);delay(${wait});}void loop(){digitalWrite(8,HIGH);Serial.println("${msg}");delay(${a});digitalWrite(9,HIGH);digitalWrite(8,LOW);delay(${b});digitalWrite(9,LOW);}`
 run(beat(5,20,30),400);const ref=cleanReference(JSON.parse(JSON.stringify(makeReference(traceSource(-1),['8','9'],'Bon'))));assert.ok(ref)
 assert.equal(referenceGap({ch:{a:{t:[0,1,1.01,1.03],v:[0,1,0,1]}}}),.0025);assert.equal(referenceGap({ch:{a:{t:[0,90],v:[0,1]}}}),.5)
 run(beat(142,20,30),400);let cmp=compareReference(ref,traceSource(-1),{tol:.1});assert.equal(cmp.shift,137);assert.ok(cmp.ok,JSON.stringify(cmp.diffs));assert.ok(cmp.rows.every(x=>x.same>=8)&&cmp.lines>=5)
 run(beat(5,20.4,29.6),400);assert.ok(compareReference(ref,traceSource(-1),{tol:.5}).ok,'écart de 0,4 ms accepté');cmp=compareReference(ref,traceSource(-1),{tol:.2});assert.ok(!cmp.ok&&cmp.diffs.length>4);near(cmp.diffs[0].t,cmp.begin+20.2,25,'première différence')
 run(beat(5,20,30,'tac'),400);cmp=compareReference(ref,traceSource(-1));assert.ok(!cmp.ok&&!cmp.diffs.length&&cmp.log.want==='tic'&&cmp.log.got==='tac')
 run('void setup(){pinMode(8,OUTPUT);}void loop(){delay(5);}',100);assert.match(compareReference(ref,traceSource(-1)).error,/ne bouge pas/)
 assert.equal(cleanReference({v:1,dur:5,ch:{'8':{t:[0,'x'],v:[0,1]}}}).ch['8'],undefined);assert.equal(cleanReference({v:2}),null)

 // ── Courbe attendue ──
 const rc=Array.from({length:101},(_,i)=>[i,5*(1-Math.exp(-i/20))])
 let t=checkTolerance(rc,{kind:'rc',v0:0,v:5,tau:20,start:0},{dv:.01});assert.equal(t.zones.length,0);assert.equal(t.share,100)
 t=checkTolerance(rc,{kind:'rc',v0:0,v:5,tau:25,start:0},{dv:.3});assert.equal(t.zones.length,1);near(t.worst.v-t.worst.hi,t.worst.gap,1e-9);assert.ok(t.first>2&&t.first<10&&t.zones[0].to<60)
 const sq=Array.from({length:200},(_,i)=>[i,(i%100)<50?5:0])
 assert.equal(checkTolerance(sq,{kind:'square',high:5,low:0,period:100,duty:50,start:0},{dv:.1}).zones.length,0)
 assert.ok(checkTolerance(sq,{kind:'square',high:5,low:0,period:100,duty:50,start:3},{dv:.1}).zones.length>=3);assert.equal(checkTolerance(sq,{kind:'square',high:5,low:0,period:100,duty:50,start:3},{dv:.1,dt:4}).zones.length,0,'décalage accepté')
 assert.deepEqual(plain(parseCurve('0 0\n100 3,3; 200:1.5')),[[0,0],[100,3.3],[200,1.5]]);assert.equal(parseCurve('0 a'),null);near(curveValue({pts:[[0,0],[100,3]]},50),1.5,1e-9)
 assert.equal(checkTolerance([[0,5],[1,null],[2,5]],{kind:'flat',v:5},{dv:.1}).zones.length,1,'entrée en l’air : hors plage')

 // ── Pannes ──
 const wire=d=>d[0]+'|'+d[1]
 run('void setup(){pinMode(8,OUTPUT);digitalWrite(8,HIGH);}void loop(){delay(5);}',400,{build:lamp,lab:{faults:[{id:'f1',at:100,for:150,every:0,kind:'cut',wires:['R:2|D:A'],part:undefined}]}})
 src=traceSource(-1);const lit=ms=>signals.findLast(s=>s.t<=ms).lit.D>0;assert.deepEqual([50,120,240,300].map(lit),[true,false,false,true]);assert.deepEqual(plain(io.trace.marks.map(m=>[m.t,m.kind])),[[100,'fault'],[250,'back']])
 assert.deepEqual(plain(faultLights(lab.faults[0],src)[0].cells.map(c=>Math.round(c.share*100))),[100,0,100])
 assert.equal(wires.length,3,'le montage enregistré ne change pas')
 // Capteur débranché : l'I²C ne répond plus, puis répond de nouveau.
 const poll='#include <Wire.h>\nvoid setup(){Wire.begin();}void loop(){Wire.beginTransmission(0x68);Wire.endTransmission();delay(10);}'
 for(const target of [{wires:['cpu:'+pinId('uno',18)+'|rtc:SDA']},{wires:[],part:'rtc'}]){
  run(poll,300,{build:rtc,lab:{faults:[{id:'f1',at:95,for:100,every:0,kind:'cut',...target}]}})
  const seen=decodeI2C(io.trace,{sda:'18',scl:'19'}).frames,ok=(a,b)=>seen.filter(p=>p.from>a&&p.from<b).every(p=>p.ack);assert.ok(ok(0,94)&&ok(200,300)&&seen.filter(p=>p.from>97&&p.from<194).every(p=>!p.ack)&&seen.length>25,JSON.stringify(target))
 }
 // Entrée tirée à la masse, puis au plus.
 const loop=(d,pin)=>d.wires.push([pin(8),pin(4),2,[]])
 for(const [kind,level] of [['low',0],['high',1]]){
  run('int v=0;void setup(){pinMode(8,OUTPUT);digitalWrite(8,'+(1-level)+');pinMode(4,INPUT);}void loop(){v=digitalRead(4);delay(1);}',120,{build:loop,lab:{faults:[{id:'f1',at:50,for:0,every:0,kind,wires:['cpu:'+pinId('uno',8)+'|cpu:'+pinId('uno',4)],end:'cpu:'+pinId('uno',4)}]}})
  assert.equal(vm.vars.v,level,kind);assert.equal(traceLevel(io.trace,'4',40),1-level);assert.equal(traceLevel(io.trace,'8',110),1-level,'la sortie garde son niveau')
 }
 // Faux contact et répétition : toujours pareils d'un essai à l'autre.
 const flick={id:'f1',at:10,for:60,every:0,kind:'flicker',wires:['R:2|D:A']},shape=()=>signals.filter(s=>s.t>10&&s.t<70).map(s=>+(s.lit.D>0)).join('')
 const go=()=>{run('void setup(){pinMode(8,OUTPUT);digitalWrite(8,HIGH);}void loop(){delay(5);}',100,{build:lamp,lab:{faults:[flick]}});return shape()};const first=go();assert.ok(first.includes('0')&&first.includes('1'));assert.equal(go(),first);assert.equal(io.trace.marks.length,2,'une panne, un rétablissement')
 run('void setup(){}void loop(){delay(5);}',500,{build:lamp,lab:{faults:[{...flick,kind:'cut',for:20,every:100}]}});assert.equal(io.trace.marks.filter(m=>m.kind==='fault').length,5)
 assert.ok(!faultAlive({wires:['a:1|b:2']})&&faultAlive(lab.faults[0]));assert.equal(cleanFaults([{kind:'cut',wires:['<b>|x'],at:1},{kind:'autre'},{kind:'cut',at:-5,wires:['R:2|D:A']}]).length,1)

 // ── Le projet garde noms, pannes et réglages ; un fichier douteux est nettoyé ──
 const kept=validateProject({...structuredClone(project()),lab:{...lab,names:{'R:1':'Commande <b>','../x':'non'},scope:{keys:['8','<i>'],span:1e9,pre:200,trig:{kind:'i2c',sda:'18',address:999},bus:{kind:'uart',key:'1',baud:9600,parity:'E'}},curve:{kind:'rc',tau:-4,dv:'x'}}}).lab
 assert.deepEqual(plain([kept.names,kept.scope.keys,kept.scope.span,kept.scope.pre,kept.scope.trig.address,kept.scope.bus.parity,kept.curve.tau,kept.curve.dv,kept.faults.length]),[{'R:1':'Commande b'},['8'],60000,95,null,'E',.001,.1,1])

 // ── Rapport : montage, réglages, événements, étapes, sans clé Wi-Fi ──
 run('#include <Wire.h>\nvoid setup(){Serial.begin(9600);Serial.println("prêt");pinMode(8,OUTPUT);digitalWrite(8,HIGH);}void loop(){delay(5);}',300,{build:(d,pin)=>{lamp(d,pin);d.parts.push({id:'ap',type:'wifi',x:0,y:300,note:'Essai',demoKey:'secret-fictif'})},lab:{names:{'R:1':'Commande'},pwmHz:500,faults:[{id:'f1',at:100,for:50,every:0,kind:'cut',wires:['R:2|D:A']}]}})
 failTrace(Error('essai d’arrêt'))
 Object.assign(reportDraft,{title:'LED <qui s’éteint>',seen:'Elle s’éteint.',steps:reportSteps().join('\n')});const page=reportPage(),zip=reportFiles()
 for(const re of [/LED &lt;qui s’éteint&gt;/,/Arduino Uno|Uno/,/100 ms<\/td><td>Panne · débranché : R1/,/Série · prêt/,/Fréquence PWM/,/Avant<\/th><th>Pendant<\/th><th>Après/,/Commande/,/<svg/,/s’arrête à 300 ms\. essai d’arrêt/])assert.match(page,re)
 assert.ok(!JSON.stringify(zip).includes('secret-fictif'));assert.equal(parts.find(p=>p.id==='ap').demoKey,'secret-fictif','le projet ouvert garde sa clé')
 assert.deepEqual(Object.keys(zip).slice(0,3).join(),'rapport.html,montage.json,moniteur-serie.txt');assert.ok(zip['signaux.vcd']&&zip['tensions.csv']&&zip['programmes/sketch.ino']);assert.equal(validateProject(JSON.parse(zip['montage.json'])).lab.faults.length,1)
 assert.ok(!page.includes('undefined')&&!page.includes('NaN'))
}
