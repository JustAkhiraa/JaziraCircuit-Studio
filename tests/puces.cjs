// Exécuter avec node tests/puces.cjs. Puces .wasm dans le montage (js/chip-run.js) et limites (js/wasm-guard.js).
// Les puces d'essai sont assemblées ici, instruction par instruction : aucun fichier extérieur.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=eval(readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=(\[.*?\])/)[1]).concat('module-wasm','native','wasm-guard','bench-native','fixtures','cross','chip-run').filter((n,i,a)=>a.indexOf(n)===i)
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}

// Petit assembleur WebAssembly. types : signatures ; imports : [nom, type] ; funcs : [type, locales, code].
const leb=n=>{const o=[];do{let b=n&127;n>>>=7;if(n)b|=128;o.push(b)}while(n);return o}
const sleb=n=>{const o=[];while(true){const b=n&127;n>>=7;if(n===0&&!(b&64)||n===-1&&b&64){o.push(b);return o}o.push(b|128)}}
const str=s=>[...leb(Buffer.byteLength(s)),...Buffer.from(s)],vec=a=>[...leb(a.length),...a.flat()],sec=(id,b)=>[id,...leb(b.length),...b]
const I=0x7f,F=0x7d,num=n=>[0x41,...sleb(n)],call=n=>[0x10,...leb(n)],get=n=>[0x20,n],load=at=>[...num(at),0x28,2,0],save=(at,v)=>[...num(at),...v,0x36,2,0]
const T=[[[I,I],[I]],[[I],[I]],[[I,I],[]],[[I],[]],[[],[]],[[I,I,I],[]],[[I,I,I],[I]],[[I,I,I,I],[I]],[[],[I]],[[I,I,I,I],[]]]
function build({imports=[],funcs,data=[],pages=[1],env='env',exportsInit=true}){
 const types=T.map(([a,r])=>[0x60,...vec(a.map(x=>[x])),...vec(r.map(x=>[x]))]),base=imports.length,first=base+funcs.length
 const all=[...funcs,[8,0,num(1)]]
 return Buffer.from([0,97,115,109,1,0,0,0,...sec(1,vec(types)),...(imports.length?sec(2,vec(imports.map(([n,t,m=env])=>[...str(m),...str(n),0,t]))):[]),...sec(3,vec(all.map(f=>[f[0]]))),
  ...sec(4,vec([[0x70,0,...leb(all.length+1)]])),...sec(5,vec([pages.length>1?[1,...leb(pages[0]),...leb(pages[1])]:[0,...leb(pages[0])]])),
  ...sec(7,vec([[...str('memory'),2,0],[...str('__indirect_function_table'),1,0],...(exportsInit?[[...str('chipInit'),0,...leb(base)]]:[]),[...str('__wokwi_api_version_1'),0,...leb(first)]])),
  ...sec(9,vec([[0,...num(1),0x0b,...vec(funcs.map((_,i)=>leb(base+i)))]])),
  ...sec(10,vec(all.map(([,n,code])=>{const b=[...(n?[1,...leb(n),I]:[0]),...code.flat(),0x0b];return [...leb(b.length),...b]}))),
  ...sec(11,vec(data.map(([at,b])=>[0,...num(at),0x0b,...vec([...(typeof b==='string'?Buffer.from(b+'\0'):b)].map(x=>[x]))])))])
}
const word=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24&255]
// Table : la fonction n° k du module porte l'indice k+1. Mémoire : 0 noms, 200 configurations, 300 variables.
const chips={
 inverseur:build({imports:[['pinInit',0],['pinWrite',2],['pinWatch',0]],data:[[0,'IN'],[8,'OUT'],[200,[...word(0),...word(3),...word(2)]]],
  funcs:[[4,0,[...save(300,[...num(0),...num(0),...call(0)]),...save(304,[...num(8),...num(17),...call(0)]),...load(300),...num(200),...call(2),0x1a]],
   [5,0,[...load(304),...get(2),0x45,...call(1)]]]}),
 clignoteur:build({imports:[['pinInit',0],['pinWrite',2],['timerInit',1],['timerStart',5]],data:[[8,'OUT'],[200,[...word(0),...word(2)]]],
  funcs:[[4,0,[...save(304,[...num(8),...num(16),...call(0)]),...num(200),...call(2),...num(5000),...num(1),...call(3)]],
   [3,0,[...save(308,[...load(308),0x45]),...load(304),...load(308),...call(1)]]]}),
 memoire:build({imports:[['pinInit',0],['i2cInit',1]],data:[[0,'SCL'],[8,'SDA'],[200,[...word(0),...word(0x42),...word(0),...word(1),...word(2),...word(3),...word(4),...word(5)]]],
  funcs:[[4,0,[...num(0),...num(2),...call(0),0x1a,...num(8),...num(2),...call(0),0x1a,...num(200),...call(1),0x1a]],
   [6,0,num(1)],[1,0,[...save(300,[...load(300),...num(1),0x6a]),...load(300)]],[0,0,[...save(300,get(1)),...num(1)]],[3,0,save(320,[...load(320),...num(1),0x6a])]]}),
 miroir:build({imports:[['pinInit',0],['spiInit',1],['spiStart',5]],data:[[0,'SCK'],[8,'MOSI'],[16,'MISO'],[200,[...word(0),...word(0),...word(1),...word(2),...word(0),...word(2)]],[400,[0xA5]]],
  funcs:[[4,0,[...num(0),...num(0),...call(0),0x1a,...num(8),...num(0),...call(0),0x1a,...num(16),...num(1),...call(0),0x1a,...num(200),...call(1),...num(400),...num(1),...call(2)]],
   [5,0,[...num(400),...num(400),0x2d,0,0,...num(255),0x73,0x3a,0,0,...num(0),...num(400),...num(1),...call(2)]]]}),
 bavard:build({imports:[['pinInit',0],['attrInit',0],['attrRead',1],['fd_write',7,'wasi_snapshot_preview1']],data:[[0,'OUT'],[8,'gain'],[100,'bonjour\n'],[200,[...word(100),...word(8)]]],
  funcs:[[4,0,[...num(1),...num(200),...num(1),...num(240),...call(3),0x1a,...num(0),...num(8),...num(7),...call(1),...call(2),...num(3),0x4a,0x04,I,...num(17),0x05,...num(16),0x0b,...call(0),0x1a]]]}),
 boucle:build({funcs:[[4,0,[0x03,0x40,0x0c,0,0x0b]]]}),
 boucleTardive:build({imports:[['pinInit',0],['pinWatch',0]],data:[[0,'IN'],[200,[...word(0),...word(3),...word(2)]]],funcs:[[4,0,[...num(0),...num(0),...call(0),...num(200),...call(1),0x1a]],[5,1,[0x03,0x40,...get(3),...num(1),0x6a,0x21,3,0x0c,0,0x0b]]]}),
 recursion:build({funcs:[[4,0,call(0)]]}),
 minuteries:build({imports:[['timerInit',1],['timerStart',5]],data:[[200,[...word(0),...word(2)]]],funcs:[[4,0,[...num(200),...call(0),...num(0),...num(1),...call(1)]],[3,0,[]]]}),
 grosse:build({pages:[40],funcs:[[4,0,[]]]}),
 gourmande:build({pages:[1,1000],funcs:[[4,0,[...save(300,[...num(900),0x40,0]),...load(300),...num(-1),0x46,0x45,0x04,0x40,0x00,0x0b]]]}),
 plantee:build({funcs:[[4,0,[0x00]]]}),
 curieuse:build({imports:[['fetch',4]],funcs:[[4,0,call(0)]]}),
 etrangere:build({imports:[['open',4,'fs']],funcs:[[4,0,call(0)]]}),
 // Rend chaque octet reçu, plus un. Compte ses envois terminés en 320.
 liaison:build({imports:[['pinInit',0],['uartInit',1],['uartWrite',6]],data:[[0,'RX'],[8,'TX'],[200,[...word(0),...word(0),...word(1),...word(9600),...word(2),...word(3)]]],
  funcs:[[4,0,[...num(0),...num(0),...call(0),0x1a,...num(8),...num(0),...call(0),0x1a,...save(300,[...num(200),...call(1)])]],
   [2,0,[...num(400),...get(1),...num(1),0x6a,0x3a,0,0,...load(300),...num(400),...num(1),...call(2),0x1a]],[3,0,save(320,[...load(320),...num(1),0x6a])]]}),
 ecran:build({imports:[['framebufferInit',0],['bufferWrite',9]],data:[[400,Array.from({length:16},()=>[255,40,40,255]).flat()]],funcs:[[4,0,[...num(300),...num(304),...call(0),0x1a,...num(1),...num(0),...num(400),...num(64),...call(1)]]]}),
 vide:build({funcs:[[4,0,[]]],exportsInit:false})
}
if(process.argv.includes('--base64'))console.log(JSON.stringify(Object.fromEntries(['boucle','ecran','memoire'].map(k=>[k,chips[k].toString('base64')]))))
runInNewContext(source+`\n;let code={value:''},io,vm,samples=[],lastSample,lastLog,lastPress,running=false;const pressed=new Set(),testButton=()=>null;(${verify.toString()})(chips)`,{chips:Object.fromEntries(Object.entries(chips).map(([k,b])=>[k,b.toString('base64')])),assert,console,atob,btoa,WebAssembly,TextDecoder,TextEncoder,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout})

function verify(chips){
 const at=n=>'U:'+pins.s3.find(p=>p.num===n).id
 // Montage : une ESP32-S3 et une puce, reliées contact par contact.
 function load(name,ports,links,sketch,more={}){
  const p={id:'C',type:'customChip',x:300,y:0,rot:0,rawType:'chip-'+name,chipLabel:name,ports,wasm:chips[name],...more}
  ;({parts,wires,files,activeFile,lab}=validateProject({name:'Essai',parts:[{id:'U',type:'s3',x:0,y:0,rot:0},p],wires:links.map(([k,n])=>['C:P'+(ports.indexOf(k)+1),at(n),0,[]]),files:{'sketch.ino':sketch||'void setup(){}\nvoid loop(){delay(10);}'},activeFile:'sketch.ino',lab:more.lab||{}}))
  code.value=files[activeFile];vm=null;prepareRun()
 }
 const run=ms=>{const end=vm.now+ms;while(vm.now<end)runTo(end,false)},out=()=>vm.log.map(x=>x.text).join('')
 const fails=(name,pattern,ports=['IN'],links=[],more)=>{let e=null;try{load(name,ports,links,undefined,more);run(20)}catch(x){e=x}assert.ok(e,name+' : arrêt attendu');assert.match(e.message,pattern,name);assert.ok(e.message.startsWith('Puce « '+name+' »'),e.message);return e}
 // Inverseur : la réponse arrive avant l'instruction suivante du croquis.
 load('inverseur',['IN','OUT'],[['IN',4],['OUT',5]],'void setup(){pinMode(4,OUTPUT);pinMode(5,INPUT);for(int i=0;i<4;i++){digitalWrite(4,i%2);Serial.print(digitalRead(5));}}\nvoid loop(){delay(10);}')
 run(20);assert.equal(out(),'1010');assert.ok(!diagnoseNodes(network(pressed)).some(i=>/flottant/.test(i.issue)))
 assert.ok(chipState(chipRuns.get('C')).worst>0);assert.equal(chipState(chipRuns.get('C')).memory,65536)
 // Minuterie de 5 ms : front lu par une interruption de la carte.
 load('clignoteur',['OUT'],[['OUT',6]],'int n=0;\nvoid top(){n++;}\nvoid setup(){pinMode(6,INPUT);attachInterrupt(6,top,RISING);}\nvoid loop(){delay(1);}')
 run(101);assert.equal(vm.vars.n,10)
 // Capteur I²C écrit par l'utilisateur : adresse 0x42, lecture qui compte à partir de la valeur écrite.
 load('memoire',['SCL','SDA'],[['SCL',9],['SDA',8]],'void setup(){Wire.begin();Wire.beginTransmission(0x42);Wire.write(20);Serial.print(Wire.endTransmission());Wire.beginTransmission(0x43);Serial.print(Wire.endTransmission());Wire.requestFrom(0x42,3);while(Wire.available()){Serial.print(" ");Serial.print(Wire.read());}}\nvoid loop(){delay(10);}')
 run(10);assert.equal(out(),'02 21 22 23')
 // SPI : la puce rend l'octet précédent, inversé.
 load('miroir',['SCK','MOSI','MISO'],[['SCK',12],['MOSI',11],['MISO',13]],'void setup(){SPI.begin();for(int i=1;i<4;i++){Serial.print(SPI.transfer(i),HEX);Serial.print(" ");}}\nvoid loop(){delay(10);}')
 run(10);assert.equal(out(),'A5 FE FD ')
 // Réglage, message et sortie analogique de départ.
 load('bavard',['OUT'],[['OUT',4]]);run(5);assert.equal(io.read(4),3.3);assert.equal(chipRuns.get('C').logs[0].text,'bonjour')
 load('bavard',['OUT'],[['OUT',4]],undefined,{attrs:{gain:1}});run(5);assert.equal(io.read(4),0)
 // Écran dessiné par la puce.
 load('ecran',['OUT'],[],undefined,{display:{width:8,height:4}});run(2);const shot=chipRuns.get('C').frame;assert.deepEqual([shot.width,shot.data[0],shot.data[63],shot.data[64]],[8,255,255,0])
 // Liaison série : la puce répond sur son propre fil, octet par octet, à 9 600 bauds.
 load('liaison',['RX','TX'],[['RX',17],['TX',16]],'void setup(){Serial2.begin(9600,SERIAL_8N1,16,17);Serial2.print("HAL");delay(30);Serial.print(Serial2.readString());}\nvoid loop(){delay(10);}')
 run(1500);assert.equal(out(),'IBM');assert.deepEqual([...io.lan.serial.ends.values()].filter(e=>e.owner==='C').map(e=>[e.got,e.sent,e.baud]),[[3,3,9600]])
 // Limites : chaque arrêt nomme la puce et la limite dépassée.
 assert.equal(fails('boucle',/plus de 1.000.000 instructions/).kind,'steps')
 fails('boucle',/plus de 5.000 instructions/,['IN'],[],{lab:{chipSteps:5000}})
 load('boucleTardive',['IN'],[['IN',4]],'void setup(){pinMode(4,OUTPUT);delay(30);digitalWrite(4,HIGH);}\nvoid loop(){delay(10);}');run(20);assert.throws(()=>run(30),/boucleTardive.*instructions/)
 assert.match(fails('recursion',/instructions|imbriqués/).kind,/steps|stack/)
 assert.equal(fails('minuteries',/5.000 minuteries/).kind,'timers')
 assert.equal(fails('grosse',/2560 Ko.*1024 Ko/).kind,'memory')
 load('gourmande',['IN'],[]);run(5);assert.equal(chipState(chipRuns.get('C')).memory,65536)
 load('gourmande',['IN'],[],undefined,{lab:{chipPages:256}});run(5)
 fails('plantee',/erreur interne/);fails('curieuse',/fetch, pas encore imité/);fails('etrangere',/fs\.open/);fails('vide',/chipInit/)
 // Fichiers abîmés : jamais de plantage du studio, toujours un message.
 const good=Uint8Array.from(atob(chips.inverseur),c=>c.charCodeAt(0));let refused=0
 for(let n=0;n<good.length;n+=3){try{guardWasm(good.slice(0,n),'coupée');}catch(e){assert.ok(e instanceof ChipLimit||e?.name==='RangeError',e.stack);refused++}}
 assert.ok(refused>40)
 // Le module livré par le studio, relu comme une puce de l'utilisateur, garde son comportement.
 const xor=testProject('customChip'),made=buildChip9(xor.parts.find(p=>p.type==='customChip'),xor,false);chips.xor=chipEncode(made.bytes)
 load('xor',made.spec.pins,[['P1',4],['P2',5],['P3',6]],'void setup(){pinMode(4,OUTPUT);pinMode(5,OUTPUT);pinMode(6,INPUT);for(int i=0;i<4;i++){digitalWrite(4,i&1);digitalWrite(5,i>>1);Serial.print(digitalRead(6));}}\nvoid loop(){delay(10);}')
 run(10);assert.equal(out(),'0110')
 // Description .chip.json et sauvegarde du projet.
 const spec=chipSpec('{"name":"Essai","pins":["VCC","","GND","OUT"],"controls":[{"id":"gain","label":"Gain","type":"range","min":0,"max":10,"step":1}],"display":{"width":64,"height":32}}')
 assert.deepEqual([spec.ports.join(),spec.controls[0].max,spec.display.width],['VCC,GND,OUT',10,64])
 assert.throws(()=>chipSpec('{'),/illisible/);assert.throws(()=>chipSpec('{"pins":["A","A"]}'),/même nom/)
 const saved=validateProject(JSON.parse(JSON.stringify({name:'x',parts,wires,files,activeFile,lab}))).parts.find(p=>p.id==='C');assert.equal(saved.wasm,chips.xor)
 assert.equal(validateProject({name:'x',parts:[{...parts[1],wasm:'<script>'}],wires:[],files,activeFile,lab}).parts[0].wasm,undefined)
 console.log('Puces .wasm : 8 fonctions, 10 arrêts par une limite et '+refused+' fichiers abîmés vérifiés.')
}
