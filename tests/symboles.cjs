// Exécuter avec node tests/symboles.cjs. Symboles d'un programme compilé (52) et compilateur local (54, 55).
// tests/symboles-uno/ : essai.ino et sa compilation par avr-g++ 7.3 (-g -Os), sans code Arduino. Ne pas modifier le .elf ni le .hex.
const { readFileSync,existsSync,mkdtempSync,rmSync }=require('node:fs')
const { join }=require('node:path')
const { tmpdir }=require('node:os')
const { runInNewContext }=require('node:vm')
const { spawn,spawnSync }=require('node:child_process')
const { request }=require('node:http')
const assert=require('node:assert/strict')
const root=join(__dirname,'..'),page=[...readFileSync(join(root,'index.html'),'utf8').matchAll(/js\/([\w-]+)\.js/g)].map(m=>m[1])
const wanted=new Set(readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',').concat('symbols','avr','builder','libraries','library-index','formats'))
const source=page.filter(n=>wanted.has(n)).map(n=>readFileSync(join(root,'js',n+'.js'),'utf8')).join('\n;\n')
const elf=readFileSync(join(__dirname,'symboles-uno','essai.elf')),hex=readFileSync(join(__dirname,'symboles-uno','essai.hex'),'utf8'),ino=readFileSync(join(__dirname,'symboles-uno','essai.ino'),'utf8')
const sandbox={assert,console,elf,hex,ino,structuredClone,TextEncoder,TextDecoder,atob,localStorage:{getItem:()=>null,setItem(){},removeItem(){}}}
runInNewContext(source+`
;var code={value:''},vm,io,lastSample,lastLog,samples,lastPress,pressed=new Set(),toast=()=>{},testButton=()=>null
;(${verify.toString()})()`,sandbox)
function verify(){
 const line=text=>ino.split('\n').findIndex(l=>l.includes(text))+1
 const s=avrSymbols(elf)
 assert(s.matches(avrImage(hex).flash),'le .elf et le .hex portent le même programme');assert.equal(s.count,avrImage(hex).count)
 assert.equal(s.warnings.length,0);assert.equal(s.sketch,'essai.ino')
 const names=s.functions.map(f=>f.name)
 for(const n of ['main','allumer','attendre','Compteur::ajouter','Interruption TIMER0_OVF','Interruption non prévue'])assert(names.includes(n),n+' dans '+names.join(', '))
 assert(!s.matches(avrImage(':10000000259A1D9A29E29FEF8FEF0197F1F72A9524\n:04001000D1F7F7CF5E\n:00000001FF').flash),'un autre programme est reconnu comme différent')
 // Valeurs des variables, avant et pendant le programme.
 const boot=(data={symbols:s})=>{firmware7={...data,id:'cpu'};const p=atelierProject('rouge');({parts,wires,files,activeFile,lab}=validateProject(p));code.value=files[activeFile];vm=null;pressed.clear();prepareRun()}
 const plain=v=>JSON.parse(JSON.stringify(v)),advance=ms=>{const end=vm.now+ms;while(vm.now<end&&!vm.halted){runTo(end,false);if(vm.stopped)break}}
 boot();advance(5)
 let v=plain(vm.vars)
 assert.deepEqual([v.signe,v.nom,v.mesures,v.reglage],[-3,'essai',[10,-20,30],{duree:7,ecart:-250,gain:1.5}]);assert(['REPOS','MARCHE'].includes(v.etat),'une énumération se lit par son nom')
 assert(v.tours>0&&v.fronts>0,JSON.stringify(v))
 const at=vm.stack();assert.equal(at.at(-1).fn,'main');assert(['attendre','allumer','main','Interruption TIMER0_OVF','Compteur::ajouter'].includes(at[0].fn),at[0].fn)
 // Temps par fonction : attendre() remplit presque tout, et ses appels sont comptés deux par tour.
 const st=vm.stats.get('attendre');assert(Math.abs(st.calls-2*v.tours)<=2,st.calls+' appels, '+v.tours+' tours');assert(st.ms>.8*vm.now&&st.ms<=vm.now)
 assert(vm.calls.some(c=>c.name==='attendre'&&c.up?.name==='allumer'&&c.to>c.from),'l’analyseur reçoit les appels emboîtés')
 assert(vm.calls.some(c=>c.kind==='irq'&&c.name==='Interruption TIMER0_OVF'))
 // Avec ou sans symboles, le programme se déroule au même cycle près.
 const with_=vm.cycles,regs=[...vm.registers].join();boot({text:hex});while(vm.cycles<with_)vm.instruction();assert.equal(vm.cycles,with_);assert.equal([...vm.registers].join(),regs)
 // Points d'arrêt : la bonne ligne, à chaque passage, et une ligne vide renvoie à la suivante.
 const stopLine=line('compteur.ajouter(mesures');breakpoints.add(stopLine);boot()
 const hits=[];for(let i=0;i<3;i++){vm.paused=false;const before=vm.now;for(let n=0;n<50&&vm.now-before<20;n++){vm=vm.advance(vm.now+1)??vm;if(vm.paused)break}assert(vm.paused,'arrêt '+i);hits.push([vm.line,plain(vm.vars).tours])}
 assert.deepEqual(hits,[[stopLine,0],[stopLine,0],[stopLine,1]],'le compilateur sort une partie de la ligne avant la boucle, puis un arrêt par tour');assert.equal(vm.pauseText,'Arrêt ligne '+stopLine);breakpoints.clear()
 assert.equal(s.stops(line('// Programme')).line,s.linesWithCode()[0]);assert.deepEqual(plain(s.stops(9999)),{line:0,at:[]})
 // Pas à pas : une ligne du croquis à la fois, en entrant dans les fonctions.
 boot();const path=[];for(let i=0;i<9;i++){vm.step();path.push(vm.line)}
 assert(path.every((n,i)=>!i||n!==path[i-1]),path.join());assert(path.includes(line('if (oui)')),path.join());assert.equal(path[0],line('DDRB |='),path.join())
 // Une erreur dit où elle arrive.
 const bad=avrSymbols(elf),target=bad.functions.find(f=>f.name==='Compteur::ajouter').from;bad.flash[target]=0x88;bad.flash[target+1]=0x95
 boot({symbols:bad});assert.throws(()=>advance(20),e=>/non prise en charge.*fonction Compteur::ajouter \(essai\.ino, ligne \d+\)/.test(e.message)&&e.line===line('void ajouter'))
 // Fichiers abîmés : une erreur, jamais une boucle.
 assert.throws(()=>avrSymbols(new Uint8Array(200)),/pas un programme ELF/)
 for(let cut=60;cut<elf.length;cut+=397)try{avrSymbols(elf.slice(0,cut))}catch(e){assert(e instanceof Error,cut)}
 let seed=7;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return seed%n}
 for(let i=0;i<150;i++){const b=new Uint8Array(elf);for(let k=0;k<12;k++)b[52+rnd(b.length-52)]=rnd(256);try{const t=avrSymbols(b);t.values(new Uint8Array(2304));t.at(rnd(16384));t.stops(rnd(60))}catch(e){assert(/^[A-ZÉ]/.test(e.message),e.stack)}}
 const other=new Uint8Array(elf);other[18]=243;assert.throws(()=>avrSymbols(other),/RISC-V/)
 // Noms C++ décodés sans informations de mise au point.
 assert.deepEqual(['_ZN14HardwareSerial5writeEh','_Z7allumerb','_ZN5Print5printEli.part.3','main','__vector_18','_ZN8CompteurC1Ev','_ZNK6String6lengthEv','_ZL4aidev'].map(plainName),['HardwareSerial::write','allumer','Print::print','main','Interruption USART_RX','Compteur::Compteur','String::length','aide'])
 // Fiche de compilation : gardée par le projet, nettoyée, comparée.
 const record={target:'arduino:avr:uno',core:'arduino:avr',version:'1.8.6',tool:'1.4.1',hash:'0123456789abcdef01234567',libs:[{name:'DHT sensor library',version:'1.4.6'}],size:1640}
 const kept=validateProject({...exportable({name:'x',parts,wires,files,activeFile}),lab:{build:record}}).lab.build;assert.deepEqual(plain(kept),record)
 assert.equal(cleanBuild({...record,target:'x"><img onerror=1>'}),null);assert.equal(cleanBuild({...record,hash:'<b>'}).hash,'')
 assert.deepEqual(plain(buildDrift(record,{...record,version:'1.8.8',libs:[{name:'Servo',version:'1.2.2'}]})),['Cœur arduino:avr : 1.8.6 avant, 1.8.8 maintenant.','Bibliothèque DHT sensor library : absente cette fois.','Bibliothèque Servo : nouvelle.']);assert.deepEqual(plain(buildDrift(record,record)),[])
 assert.deepEqual(plain(buildRestore(record)),['arduino-cli core install arduino:avr@1.8.6','arduino-cli lib install --no-deps "DHT sensor library@1.4.6"'])
 const r=buildRequest({'sketch.ino':'#include <DHT.h>','main.py':'','outil.h':''},'s3');assert.equal(r.cible,'esp32:esp32:esp32s3');assert.deepEqual(Object.keys(r.fichiers),['sketch.ino','outil.h']);assert(r.bibliotheques.includes('DHT sensor library'));assert.equal(buildRequest({},'pi5'),null)
 firmware7=null
 console.log('Symboles : fonctions, lignes, variables, appels, points d’arrêt, pas à pas, fichiers abîmés et fiche de compilation vérifiés.')
}
// Le compilateur local, avec le vrai Arduino CLI quand il est là. Sinon seuls les contrôles d'accès sont essayés.
const cli=['arduino-cli',process.env.ARDUINO_CLI].find(c=>c&&!spawnSync(c,['version']).error)
if(!cli)console.log('Arduino CLI absent : compilateur local non testé.')
else{
 const reserve=mkdtempSync(join(tmpdir(),'jazira-essai-')),child=spawn('python3',[join(root,'scripts','compilateur.py'),'--port','0','--reserve',reserve],{env:{...process.env,PYTHONUNBUFFERED:'1'}})
 let out='',started=false
 const end=(code,text)=>{clearTimeout(limit);child.kill();rmSync(reserve,{recursive:true,force:true});console[code?'error':'log'](text);process.exitCode=code}
 const limit=setTimeout(()=>end(1,'Compilateur trop long.\n'+out),150000)
 child.on('error',e=>end(e.code==='ENOENT'?0:1,'python3 absent : compilateur local non testé.'));child.stderr.on('data',d=>out+=d)
 const ask=(port,path,body,token)=>new Promise((ok,no)=>{const q=request({host:'127.0.0.1',port,path,method:'POST',headers:{Origin:'null','X-Jazira-Jeton':token}},r=>{let b='';r.on('data',c=>b+=c);r.on('end',()=>ok({status:r.statusCode,data:JSON.parse(b||'{}')}))});q.on('error',no);q.end(JSON.stringify(body))})
 child.stdout.on('data',async d=>{
  out+=d;const m=out.match(/127\.0\.0\.1:(\d+)\n[\s\S]*studio : ([\da-f]{32})\n/);if(!m||started)return;started=true
  const port=+m[1],go=(fichiers,plus={})=>ask(port,'/compiler',{cible:'arduino:avr:uno',fichiers,...plus},m[2])
  try{
   assert.equal((await ask(port,'/etat',{},'0'.repeat(32))).status,401)
   const etat=(await ask(port,'/etat',{},m[2])).data;assert.equal(etat.service,'compilateur')
   const sketch='int compteur = 0;\nvoid setup() {\n  Serial.begin(9600);\n}\nvoid loop() {\n  compteur++;\n  Serial.println(compteur);\n  delay(100);\n}\n'
   assert.equal((await go({'sketch.ino':sketch},{cible:'arduino:avr:uno; ls'})).status,400);assert.equal((await go({'../x.h':'','sketch.ino':sketch})).status,400);assert.equal((await go({'sketch.ino':'#include "/etc/passwd"'})).status,400);assert.equal((await go({'sketch.ino':'asm(".incbin \\"x\\"");'})).status,400)
   assert.deepEqual([(await go({'sketch.ino':sketch},{cible:'inconnu:avr:uno'})).data.commande],['arduino-cli core install inconnu:avr'])
   const lack=await go({'sketch.ino':sketch},{bibliotheques:['Bibliotheque Imaginaire@1.0.0']});assert.equal(lack.status,409);assert(lack.data.commande.includes('"Bibliotheque Imaginaire@1.0.0"'))
   if(!etat.coeurs.some(c=>c.id==='arduino:avr'))return end(0,'Cœur arduino:avr absent : accès au compilateur vérifié, compilation non testée.')
   const bad=await go({'sketch.ino':sketch.replace('compteur++','inconnue++'),'aide.h':''});assert.equal(bad.status,422);assert.deepEqual([bad.data.problemes[0].fichier,bad.data.problemes[0].ligne,bad.data.problemes[0].projet],['sketch.ino',6,true]);assert(!JSON.stringify(bad.data).includes(reserve),'aucun chemin de l’ordinateur dans la réponse')
   const good=await go({'sketch.ino':sketch});assert.equal(good.status,200,JSON.stringify(good.data));assert.equal(good.data.construction.coeur,'arduino:avr');assert(!good.data.repris);assert(good.data.taille.find(t=>t.nom==='text').octets>1000)
   const t0=Date.now(),again=await go({'sketch.ino':sketch});assert.equal(again.data.repris,true);assert.equal(again.data.construction.empreinte,good.data.construction.empreinte);const fast=Date.now()-t0
   runInNewContext(source+`;var code={value:''},vm,io,lastSample,lastLog,samples,lastPress,running=false,stopped=false,pressed=new Set(),toast=()=>{},testButton=()=>null,state=()=>{stopped=true},controls=()=>{},markStep=()=>{}
   ;{const s=avrSymbols(bytesFrom64(data));assert.equal(s.sketch,'croquis.ino');assert.equal(s.lines,8)
   firmware7={symbols:s,id:'cpu'};({parts,wires,files,activeFile,lab}=validateProject(atelierProject('rouge')));code.value='';prepareRun();while(vm.now<950)runTo(950,false)
   assert.equal(vm.vars.compteur,10);assert.equal(vm.log.map(x=>x.text).join('').trim().split(/\\s+/).slice(0,3).join(),'1,2,3');assert.deepEqual([...s.linesWithCode()],[3,6,7,8]);assert.equal(vm.line,8);assert(vm.stack().some(p=>/delay|micros/.test(p.fn)),JSON.stringify(vm.stack()));assert.equal(s.variables.find(v=>v.name==='compteur').file,'croquis.ino')
   breakpoints.add(7);vm=null;prepareRun();const stops=[];while(stops.length<3){runTo(vm.now+20,false);if(stopped){stops.push([vm.line,vm.vars.compteur]);stopped=false}}assert(stops.every(([l,v],i)=>l===7&&v===stops[0][1]+i),'un arrêt par tour : '+JSON.stringify(stops))}`,{...sandbox,data:good.data.elf})
   end(0,'Compilateur local : accès, refus, erreur à la bonne ligne, programme lancé avec ses symboles, reprise en '+fast+' ms.')
  }catch(e){end(1,e.stack+'\n'+out)}
 })
}
