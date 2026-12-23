// Exécuter avec node tests/serie.cjs. Liaisons série : Serial1, SoftwareSerial, machine.UART, deux cartes, vitesses fausses, fils croisés.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
const source=files.map(name=>readFileSync(join(root,'js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{};("+checks.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout,structuredClone,TextEncoder,TextDecoder,URL,performance}).catch(e=>{console.error(e);process.exitCode=1})

async function checks(){
 let count=0
 const group=async(name,fn)=>{await fn();count++;console.log('·',name)}
 const at=(id,num)=>{const p=parts.find(p=>p.id===id);return id+':'+pins[p.type].find(k=>k.num===num).id}
 // links : [carte, broche, carte, broche]. Les masses sont reliées.
 function start(sketch,{board='esp',other,otherBoard='esp',links=[],python=false,busTime=false}={}){
  parts=[{id:'A',type:board,x:0,y:0,rot:0,active:true},...(other?[{id:'B',type:otherBoard,x:500,y:0,rot:0,enabled:true,source:other}]:[])]
  wires=links.map(([a,n,b,m])=>[at(a,n),at(b,m),'#2563eb',[]])
  if(other){const g=id=>id+':'+pins[parts.find(p=>p.id===id).type].find(k=>k.label==='GND').id;wires.push([g('A'),g('B'),'#111111',[]])}
  lab=busTime?{busTime:true}:{}
  files=python?{'main.py':sketch,'sketch.ino':''}:{'sketch.ino':sketch,'main.py':''};activeFile=python?'main.py':'sketch.ino';code.value=sketch
  vm=null;pressed=new Set();prepareRun()
 }
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(end,false)}
 const said=(m=vm)=>m.log.map(e=>e.text).join('')
 const lines=(m=vm)=>said(m).trim().split('\n')
 const second=()=>io.boards?.find?.(b=>b.id==='B')?.vm||[...(io.boards?.values?.()||[])].find(b=>b.id==='B')?.vm
 const report=()=>serialReport(io.lan)

 await group('Serial2 en boucle : TX relié à RX sur la même carte',()=>{
  start('void setup(){Serial.begin(115200);Serial2.begin(9600,SERIAL_8N1,16,17);Serial2.println("bonjour é");}\nvoid loop(){if(Serial2.available()){Serial.println(Serial2.readStringUntil(10));Serial.println(millis());}}',{links:[['A',16,'A',17]]})
  advance(200)
  assert.equal(lines()[0].trim(),'bonjour é')
  // 12 octets de 10 bits à 9600 bauds : 12,5 ms.
  assert(+lines()[1]>=12&&+lines()[1]<=16,'durée '+lines()[1])
 })
 await group('Sans fil, rien n’arrive',()=>{
  start('void setup(){Serial.begin(115200);Serial2.begin(9600,SERIAL_8N1,16,17);Serial2.print("x");delay(50);Serial.println(Serial2.available());Serial.println(Serial2.read());}\nvoid loop(){}')
  advance(200);assert.deepEqual(lines(),['0','-1']);assert(report().some(e=>e.notes.some(n=>/ne vont nulle part/.test(n))))
 })
 await group('Deux cartes : question et réponse',()=>{
  start('void setup(){Serial.begin(115200);Serial2.begin(9600,SERIAL_8N1,16,17);}\nvoid loop(){Serial2.println("mesure");String r=Serial2.readStringUntil(\'\\n\');r.trim();Serial.println(r);delay(200);}',{
   other:'int n=0;void setup(){Serial2.begin(9600,SERIAL_8N1,16,17);}\nvoid loop(){if(Serial2.available()){String q=Serial2.readStringUntil(\'\\n\');q.trim();if(q=="mesure"){n++;Serial2.print("valeur ");Serial2.println(n);}}}',
   links:[['A',17,'B',16],['A',16,'B',17]]})
  advance(1500)
  assert.deepEqual(lines().slice(0,3),['valeur 1','valeur 2','valeur 3'])
  assert(report().every(e=>!e.notes.length),JSON.stringify(report().map(e=>e.notes)))
 })
 await group('Fils non croisés : expliqué, et rien ne passe',()=>{
  start('void setup(){Serial.begin(115200);Serial2.begin(9600,SERIAL_8N1,16,17);}\nvoid loop(){Serial2.print("a");delay(100);Serial.println(Serial2.available());}',{
   other:'void setup(){Serial2.begin(9600,SERIAL_8N1,16,17);}\nvoid loop(){Serial2.print("b");delay(100);}',links:[['A',17,'B',17],['A',16,'B',16]]})
  advance(500);assert.equal(lines()[0],'0');assert(report().some(e=>e.notes.some(n=>/Croise les fils/.test(n))))
 })
 await group('Vitesses différentes : octets faux, toujours les mêmes',()=>{
  const run=()=>{start('void setup(){Serial.begin(115200);Serial2.begin(4800,SERIAL_8N1,16,17);}\nvoid loop(){while(Serial2.available()){Serial.println(Serial2.read());}}',{
   other:'void setup(){Serial2.begin(9600,SERIAL_8N1,16,17);delay(50);Serial2.print("UUUU");}\nvoid loop(){delay(10);}',links:[['B',17,'A',16]]});advance(300);return lines()}
  const one=run();assert(one.length&&one[0]!=='');assert(!one.every(v=>v==='85'),'octets faux attendus');assert.deepEqual(run(),one)
  assert(report().some(e=>e.notes.some(n=>/bauds/.test(n))))
 })
 await group('SoftwareSerial sur Uno, vers une ESP32',()=>{
  start('#include <SoftwareSerial.h>\nSoftwareSerial lien(10,11);\nvoid setup(){Serial.begin(9600);lien.begin(9600);lien.println("ping");}\nvoid loop(){if(lien.available()){Serial.println(lien.readStringUntil(\'\\n\'));}}',{board:'uno',
   other:'void setup(){Serial2.begin(9600,SERIAL_8N1,16,17);}\nvoid loop(){if(Serial2.available()){String s=Serial2.readStringUntil(\'\\n\');s.trim();Serial2.print(s);Serial2.print("-pong\\n");}}',
   links:[['A',11,'B',16],['A',10,'B',17]]})
  advance(1500);assert.equal(lines()[0].trim(),'ping-pong')
 })
 await group('Uno : Serial1 n’existe pas',()=>{
  let said1='';try{start('void setup(){Serial1.begin(9600);}\nvoid loop(){}',{board:'uno'});advance(50)}catch(e){said1=e.message}
  assert.match(said1+(vm?.error||''),/pas de Serial1/)
 })
 await group('Mega : Serial1 sur 18 et 19',()=>{
  start('void setup(){Serial.begin(9600);Serial1.begin(9600);Serial1.write(200);Serial1.write(65);delay(20);while(Serial1.available())Serial.println(Serial1.read());}\nvoid loop(){}',{board:'mega',links:[['A',18,'A',19]]})
  advance(200);assert.deepEqual(lines(),['200','65'])
 })
 await group('Réserve pleine : octets perdus et signalés',()=>{
  start('void setup(){Serial.begin(9600);Serial1.begin(115200);for(int i=0;i<100;i++)Serial1.write(i);delay(100);Serial.println(Serial1.available());}\nvoid loop(){}',{board:'mega',links:[['A',18,'A',19]]})
  advance(400);assert.equal(lines()[0],'64');assert(report().some(e=>e.notes.some(n=>/36 octets perdus/.test(n))))
 })
 await group('Fonction qui reçoit Serial ou Serial2 (Stream&)',()=>{
  start('void dire(Stream &s,int n){s.print("n=");s.println(n);}\nvoid setup(){Serial.begin(115200);Serial2.begin(9600,SERIAL_8N1,16,17);dire(Serial,1);dire(Serial2,2);delay(50);Serial.print(Serial2.readString());}\nvoid loop(){}',{links:[['A',16,'A',17]]})
  advance(2000);assert.deepEqual(lines().map(l=>l.trim()),['n=1','n=2'])
 })
 await group('Objet HardwareSerial, pointeur et test de présence',()=>{
  start('HardwareSerial gps(1);\nHardwareSerial *lien=&Serial2;\nvoid dire(HardwareSerial *s){s->print("ok");}\nvoid setup(){Serial.begin(115200);while(!Serial){}gps.begin(9600,SERIAL_8N1,16,17);if(gps)Serial.println("prêt");gps.print("abc");delay(20);char t[8];int n=gps.readBytes(t,3);t[n]=0;Serial.println(t);gps.end();lien->begin(4800,SERIAL_8N1,16,17);dire(lien);dire(&Serial);delay(20);Serial.println(lien->available());}\nvoid loop(){}',{links:[['A',16,'A',17]]})
  advance(400);assert.deepEqual(lines(),['prêt','abc','ok2'])
 })
 await group('Serial principal sur TX0 et RX0, vers une autre carte',()=>{
  start('void setup(){Serial.begin(9600);}\nvoid loop(){Serial.println("tick");delay(200);}',{other:'int n=0;void setup(){Serial2.begin(9600,SERIAL_8N1,16,17);}\nvoid loop(){if(Serial2.available()){String s=Serial2.readStringUntil(\'\\n\');s.trim();if(s=="tick")n++;Serial2.print(n);}}',links:[['A',1,'B',16],['A',3,'B',17]]})
  advance(500);assert.equal(lines()[0],'tick');assert.match(vm.rx,/^12/)
 })
 await group('Serial principal : la lecture attend la ligne entière',()=>{
  start('void setup(){Serial.begin(9600);}\nvoid loop(){if(Serial.available()){String s=Serial.readStringUntil(\'\\n\');s.trim();Serial.println("<"+s+">");}}',{board:'uno',other:'void setup(){Serial2.begin(9600,SERIAL_8N1,16,17);delay(100);Serial2.println("allumer 1");Serial2.println("éteindre");}\nvoid loop(){delay(10);}',links:[['A',0,'B',17]]})
  advance(600);assert.deepEqual(lines(),['<allumer 1>','<éteindre>'])
 })
 await group('machine.UART : lecture, ligne et délai',()=>{
  start('from machine import UART, Pin\nimport time\nu = UART(2, baudrate=9600, tx=17, rx=16, timeout=100)\nu.write("un\\ndeux\\n")\ntime.sleep_ms(50)\nprint(u.any())\nprint(u.readline())\nprint(u.read(2))\nprint(u.read())\nprint(u.read())\n',{python:true,links:[['A',16,'A',17]]})
  advance(1500)
  const out=said();assert.match(out,/^8\r?\n/);assert.match(out,/un/);assert.match(out,/de/);assert.match(out,/ux/);assert.match(out,/None/)
 })
 await group('Une résistance de protection laisse passer les octets',()=>{
  const code='void setup(){Serial.begin(115200);Serial2.begin(9600,SERIAL_8N1,16,17);Serial2.print("abc");delay(50);Serial.println(Serial2.readString());}\nvoid loop(){delay(10);}'
  for(const [value,seen] of [[1000,'abc'],[1e6,'']]){
   start(code);parts.push({id:'R',type:'res',value,x:0,y:0,rot:0});wires=[[at('A',17),'R:1','#2563eb',[]],['R:2',at('A',16),'#2563eb',[]]];vm=null;prepareRun()
   advance(1500);assert.equal(lines()[0]?.trim()||'',seen,value+' Ω')
  }
 })
 await group('Python : une attente au milieu d’un calcul laisse vivre l’autre carte',()=>{
  const other='void setup(){Serial2.begin(9600,SERIAL_8N1,16,17);Serial2.setTimeout(50);}\nvoid loop(){if(Serial2.available()){int n=Serial2.parseInt();while(Serial2.available())Serial2.read();Serial2.println(n*2);}}'
  start('from machine import UART\nimport time\nu = UART(2, baudrate=9600, tx=17, rx=16, timeout=300)\ntime.sleep_ms(10)\ndef double(n):\n    u.write("%d\\n" % n)\n    return int(u.readline())\nx = 1\nprint(x, double(4) + 1, [double(5)][0], "ok" if double(6) == 12 else "non")\n',{python:true,other,links:[['A',17,'B',16],['A',16,'B',17]]})
  advance(1500);assert.equal(said().trim(),'1 9 10 ok')
 })
 console.log('Liaisons série : '+count+' groupes.')
}
