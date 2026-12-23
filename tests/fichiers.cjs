// Exécuter avec node tests/fichiers.cjs. Fichiers de la carte : LittleFS, SPIFFS, microSD, EEPROM, serveurs Web, Python, projet et partage.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
files.push('library-index','libraries','esp32-projects','memory-examples','share')
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>({getItem:()=>null,setItem(){},removeItem(){},key:()=>null,length:0})
runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{},traceTick=()=>{};("+checks.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast(){},setTimeout,clearTimeout,structuredClone,performance,TextEncoder})


 const load=d=>{({parts,wires,files}=validateProject(JSON.parse(JSON.stringify(d))));lab={};activeFile='sketch.ino';code.value=files[activeFile];vm=null;pressed=new Set();prepareRun()}
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(Math.min(end,vm.now+50),false)}
function checks(){
 const load=(d,keep)=>{({parts,wires,files}=validateProject(JSON.parse(JSON.stringify(d))));lab=d.lab?JSON.parse(JSON.stringify(d.lab)):{};activeFile=d.activeFile||'sketch.ino';code.value=files[activeFile];vm=null;pressed=new Set();prepareRun()}
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(Math.min(end,vm.now+50),false);if(vm.error)throw vm.error}
 const said=()=>vm.log.map(e=>e.text).join(''),lines=()=>said().trim().split(/\r?\n/),tips=()=>JSON.stringify([...vm.tips||[]])
 const same=(a,b,why)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b,why)
 // Une carte seule, avec ou sans fichiers déjà rangés.
 const board=(body,disk,{type='esp',head='#include <LittleFS.h>\n',ms=1500}={})=>{load({parts:[{id:'A',type,x:0,y:0,rot:0,active:true,...disk?{disk}:{}}],wires:[],files:{'sketch.ino':head+(/void setup/.test(body)?body:'void setup(){Serial.begin(115200);'+body+'}\nvoid loop(){}')}});advance(ms);return lines()}
 const disk=()=>part('A').disk

 // Une mémoire vierge ne se monte qu'après un formatage, comme sur une vraie carte.
 same(board('Serial.println(LittleFS.begin());Serial.println(LittleFS.exists("/a"));'),['0','0']);assert.match(tips(),/begin\(true\)/);assert.equal(disk(),undefined)
 same(board('Serial.println(LittleFS.begin(true));File f=LittleFS.open("/a.txt","w");Serial.println(f.print("été"));f.close();Serial.println(LittleFS.usedBytes());Serial.println(LittleFS.totalBytes());'),['1','5','8192','1441792'])
 same(disk(),{kind:'littlefs',files:{'/a.txt':'été'}})
 // Le fichier reste au démarrage suivant. Ajouter, relire, se déplacer.
 const kept={kind:'littlefs',files:{'/a.txt':'un;deux\n12 -3.5\nfin'}}
 same(board('LittleFS.begin();File f=LittleFS.open("/a.txt");Serial.println(f.readStringUntil(\';\'));Serial.println(f.position());Serial.println(f.readStringUntil(\'\\n\'));Serial.println(f.parseInt());Serial.println(f.parseFloat());Serial.println(f.available());f.seek(3);Serial.println((char)f.peek());char b[5]={0};Serial.println(f.readBytes(b,4));Serial.println(b);Serial.println(f.size());Serial.println(f.name());f.close();Serial.println(f?1:0);',kept),['un','3','deux','12','-3.50','4','d','4','deux','19','a.txt','0'])
 board('LittleFS.begin();File f=LittleFS.open("/a.txt","a");f.println();f.print(42);f.write(65);',kept);same(disk().files['/a.txt'],'un;deux\n12 -3.5\nfin\r\n42A','le destructeur enregistre')
 // Refus : dossier absent, lecture seule, fichier absent.
 same(board('LittleFS.begin();File f=LittleFS.open("/x/a.txt","w");Serial.println(f?1:0);f=LittleFS.open("/a.txt");Serial.println(f.print("z"));f=LittleFS.open("/rien");Serial.println(f?1:0);Serial.println(f.read());',kept),['0','0','0','-1']);assert.match(tips(),/ouvert en lecture/)
 // Dossiers, renommage, effacement.
 same(board('LittleFS.begin();LittleFS.mkdir("/d");File f=LittleFS.open("/d/b.txt","w");f.print("b");f.close();LittleFS.rename("/a.txt","/z.txt");File r=LittleFS.open("/");while(File e=r.openNextFile()){Serial.print(e.name());Serial.println(e.isDirectory()?"/":"");}Serial.println(LittleFS.rmdir("/d"));LittleFS.remove("/d/b.txt");',kept),['d/','z.txt','0'])
 // Un format n'en lit pas un autre ; SPIFFS n'a pas de dossiers.
 same(board('Serial.println(SPIFFS.begin());',kept,{head:'#include <SPIFFS.h>\n'}),['0']);same(disk().files,kept.files)
 board('SPIFFS.begin(true);File f=SPIFFS.open("/d/c.txt",FILE_WRITE);f.print("c");f.close();',null,{head:'#include <SPIFFS.h>\n'});same(disk(),{kind:'spiffs',files:{'/d/c.txt':'c'}})
 // Octets qui ne sont pas du texte, et mémoire pleine.
 board('LittleFS.begin(true);File f=LittleFS.open("/i.bin","w");uint8_t t[4]={0,255,16,200};f.write(t,4);f.close();');same(disk().files,{'/i.bin':{b:'AP8QyA=='}});assert.deepEqual([...diskVolume(part('A')).files.get('/i.bin').data].map(c=>c.charCodeAt(0)),[0,255,16,200])
 assert.throws(()=>board('LittleFS.begin(true);File f=LittleFS.open("/g","w");String s="";for(int i=0;i<1024;i++)s+="0123456789";for(int i=0;i<60;i++)f.print(s);',null,{ms:4000}),/400 Ko/)

 // microSD : noms courts des cartes AVR, et carte débranchée.
 const sd=(body,cut)=>{const at=n=>'A:'+pins.uno.find(p=>p.num===n).id,w=[['S:CS',at(10)],['S:DI',at(11)],['S:DO',at(12)],['S:SCK',at(13)],['S:VCC','A:'+pins.uno.find(p=>p.label==='5V').id],['S:GND','A:'+pins.uno.find(p=>p.label.startsWith('GND')).id]].filter(x=>x[0]!==cut).map(x=>[...x,2,[]]);load({parts:[{id:'A',type:'uno',x:0,y:0,rot:0,active:true},{id:'S',type:'sd',x:400,y:0,rot:0}],wires:w,files:{'sketch.ino':'#include <SPI.h>\n#include <SD.h>\nvoid setup(){Serial.begin(9600);'+body+'}\nvoid loop(){}'}});advance(1500);return lines()}
 same(sd('Serial.println(SD.begin(10));File f=SD.open("test.txt",FILE_WRITE);f.println("un");f.close();f=SD.open("TEST.TXT",FILE_WRITE);f.print("deux");f.close();f=SD.open("test.txt");Serial.println(f.name());while(f.available())Serial.write(f.read());Serial.println();Serial.println(SD.open("nom-trop-long.txt",FILE_WRITE)?1:0);'),['1','TEST.TXT','un','deux','0'])
 same(part('S').disk.kind,'fat');same(Object.values(part('S').disk.files),['un\r\ndeux']);same(sd('Serial.println(SD.begin(10));','S:DO'),['0'])

 // EEPROM.put et get : structure rangée octet par octet.
 same(board('struct R{float s;uint8_t m;char n[6];};R a={21.5,3,"salle"},b;EEPROM.put(8,a);EEPROM.get(8,b);Serial.println(b.s);Serial.println(b.m);Serial.println(b.n);Serial.println(EEPROM.read(12));Serial.println(sizeof(a));',null,{type:'uno',head:'#include <EEPROM.h>\n'}),['21.50','3','salle','3','11'])
 assert.throws(()=>board('String s="a";EEPROM.put(0,s);',null,{type:'uno',head:'#include <EEPROM.h>\n'}),/taille fixe/)
 // Un accent écrit octet par octet reste un accent.
 same(board('Serial.write(0xC3);Serial.write(0xA9);Serial.println();'),['é'])
 // ArduinoJson lit et écrit un fichier.
 same(board('LittleFS.begin(true);JsonDocument d;d["nom"]="été";d["n"]=7;File f=LittleFS.open("/c.json","w");serializeJson(d,f);f.close();f=LittleFS.open("/c.json");JsonDocument e;Serial.println(deserializeJson(e,f).c_str());Serial.println(e["nom"].as<const char*>());',null,{head:'#include <LittleFS.h>\n#include <ArduinoJson.h>\n'}),['Ok','été'])

 // Serveur Web : l'exemple de la galerie, visité comme par un navigateur.
 const visit=(path,opts={})=>{const v=netVisit(vm.port.lan,controller().id,{path,...opts},vm.now);for(let k=0;k<400&&v.state==='opening';k++)runTo(vm.now+20,false);if(vm.error)throw vm.error;return v},head=(v,k)=>v.headers.find(h=>h[0].toLowerCase()===k)?.[1]
 const site=espProjects.find(e=>e.id==='projet-site').make()
 load(site);advance(6000);assert.match(said(),/Site prêt/)
 let v=visit('/');assert.equal(v.status,200);assert.equal(v.type,'text/html');assert.match(v.body,/Éteindre/);assert.equal(visit('/style.css').type,'text/css');assert.equal(visit('/lampe.svg').type,'image/svg+xml')
 v=visit('/allumer');assert.equal(v.status,303);assert.equal(head(v,'location'),'/');assert((io.lights().L||0)>.05,'la lampe s’allume')
 assert.match(visit('/journal.csv').body,/^secondes;lampe\r\n\d+;allumée\n$/);assert.equal(visit('/absent.png').status,404);assert.equal(visit('/style.css',{method:'POST'}).status,404)
 // Le serveur asynchrone : page à trous, téléchargement, page par défaut, fichier absent.
 const web='#include <WiFi.h>\n#include <ESPAsyncWebServer.h>\n#include <LittleFS.h>\nAsyncWebServer s(80);String trou(const String& n){return n=="T"?String(21):String();}\nvoid setup(){Serial.begin(115200);LittleFS.begin();WiFi.begin("Atelier","exemple9");while(WiFi.status()!=WL_CONNECTED)delay(100);s.on("/t",HTTP_GET,[](AsyncWebServerRequest*r){r->send(LittleFS,"/w/index.html","text/html",false,trou);});s.on("/d",HTTP_GET,[](AsyncWebServerRequest*r){r->send(LittleFS,"/w/a.css",String(),true);});s.on("/n",HTTP_GET,[](AsyncWebServerRequest*r){r->send(LittleFS,"/rien.css","text/css");});s.serveStatic("/",LittleFS,"/w/").setDefaultFile("index.html").setCacheControl("max-age=60");s.begin();}\nvoid loop(){delay(5);}'
 const d=JSON.parse(JSON.stringify(site));d.files['sketch.ino']=web;d.parts[0].disk={kind:'littlefs',files:{'/w/index.html':'<p>%T% degrés</p>','/w/a.css':'p{}'}};load(d);advance(6000)
 assert.equal(visit('/t').body,'<p>21 degrés</p>');v=visit('/d');assert.equal(v.type,'text/css');assert.match(head(v,'content-disposition'),/^attachment; filename="a\.css"$/);assert.equal(visit('/n').status,404)
 v=visit('/');assert.equal(v.body,'<p>%T% degrés</p>');assert.equal(head(v,'cache-control'),'max-age=60');assert.equal(visit('/a.css').status,200);assert.equal(visit('/zut').status,404);assert.match(tips(),/Aucun fichier pour/)

 // MicroPython : open(), with, octets, dossiers, os et json, sur la même mémoire que le C++.
 const py=(text,disk)=>{load({parts:[{id:'A',type:'esp',x:0,y:0,rot:0,active:true,...disk?{disk}:{}}],wires:[],files:{'sketch.ino':'','main.py':text},activeFile:'main.py'});advance(1500);return lines()}
 same(py("import os, json\nwith open('m.csv','w') as f:\n    f.write('a;1\\n')\nwith open('m.csv','a') as f:\n    f.write('é;2\\n')\nwith open('m.csv') as f:\n    print(f.read(3))\n    print(len(f.readlines()))\nos.mkdir('d')\nwith open('/d/b','wb') as f:\n    f.write(bytes([0,255]))\nprint(open('/d/b','rb').read()[1])\nwith open('c.json','w') as f:\n    json.dump({'n': 1}, f)\nprint(json.load(open('c.json'))['n'])\nprint(sorted(os.listdir()))\nprint(os.stat('m.csv')[6])\nos.remove('c.json')\ntry:\n    open('non')\nexcept OSError:\n    print('absent')"),['a;1','2','255','1',"['c.json', 'd', 'm.csv', 'main.py']",'9','absent'])
 same(part('A').disk,{kind:'littlefs',files:{'/m.csv':'a;1\né;2\n','/d/b':{b:'AP8='}}});same(py("print(open('a.txt').read())",{kind:'littlefs',files:{'/a.txt':'depuis le C++'}}),['depuis le C++'])

 // Projet : seuls des fichiers bien écrits reviennent, et rien n'est rangé dans une autre pièce.
 const bad=cleanDisk({kind:'__proto__',files:{'/ok':'a','/../x':'b','sans':'c','/b':{b:'!!'},'/c':5,'/d<i>':'d'},dirs:['/v','/..',7]});same(bad,{kind:'littlefs',files:{'/ok':'a','/d<i>':'d'},dirs:['/v']});assert.equal(cleanDisk([]),null)
 const back=validateProject(JSON.parse(JSON.stringify(exportable(validateProject(site)))));same(back.parts[0].disk,JSON.parse(JSON.stringify(site.parts[0].disk)));assert.equal(validateProject({parts:[{id:'R',type:'res',x:0,y:0,disk:kept}],wires:[],files:{}}).parts[0].disk,undefined)
 // Partage : une clé écrite dans un fichier se cache aussi, et se remet.
 const secret={parts:[{id:'A',type:'esp',x:0,y:0,active:true,disk:{kind:'littlefs',files:{'/reseau.json':'{"cle":"motfictif-77"}'}}}],wires:[],files:{'sketch.ino':'#include <WiFi.h>\nvoid setup(){WiFi.begin("MaisonFictive","motfictif-77");}\nvoid loop(){}'}},copy=shareCopy(secret)
 assert(!JSON.stringify(copy).includes('motfictif-77'));assert.match(JSON.stringify(copy.parts[0].disk.files),/<<[A-Z0-9_]+>>/)
 console.log('Fichiers LittleFS, SPIFFS et microSD, EEPROM, serveurs Web, MicroPython, projet et partage vérifiés.')
}
