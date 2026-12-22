// Exécuter avec node tests/thread.cjs. Thread simulé : rôles, adresses IPv6, UDP, CoAP, recherche, accueil et ligne de commande.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
files.push('library-index','libraries','net-examples','air-examples')
const source=files.map(name=>readFileSync(join(root,'js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{},traceTick=()=>{};("+checks.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout,structuredClone,performance,TextEncoder}).catch(e=>{console.error(e);process.exit(1)})

async function checks(){
 let count=0
 const group=async(name,fn)=>{await fn();count++;console.log('·',name)}
 // La carte A est la carte active, puis B, C, D. « air » règle le voisinage : centrale, objets et places.
 function start(sketch,{others=[],board='c6',types=[],air}={}){
  parts=[{id:'A',type:board,x:0,y:0,rot:0,active:true},...others.map((source,i)=>({id:'BCD'[i],type:types[i]||'h2',x:400*(i+1),y:0,rot:0,enabled:true,source}))]
  wires=[];lab=air?{net:cleanNet({air})}:{}
  files={'sketch.ino':sketch,'main.py':''};activeFile='sketch.ino';code.value=sketch
  vm=null;pressed=new Set();prepareRun()
 }
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(Math.min(end,vm.now+50),false)}
 const said=(m=vm)=>m.log.map(e=>e.text).join(''),lines=(m=vm)=>said(m).trim().split(/\r?\n/)
 
 const reseau=(init,suite='')=>`#include "OThread.h"
#include "OThreadUDP.h"
#include "OThreadCoAP.h"
const uint8_t CLE[OT_NETWORK_KEY_SIZE]={0,0x11,0x22,0x33,0x44,0x55,0x66,0x77,0x88,0x99,0xaa,0xbb,0xcc,0xdd,0xee,0xff};
DataSet reglages;
void rejoindre(){
  OThread.begin(false);
  ${init?'reglages.initNew();reglages.setNetworkName("Atelier");':'reglages.clear();'}
  reglages.setChannel(15);reglages.setNetworkKey(CLE);
  OThread.commitDataSet(reglages);
  OThread.networkInterfaceUp();OThread.start();
  while(!OThread.waitForAttach(5000)){Serial.print(".");}
  Serial.printf("role %s\\n",OThread.otGetStringDeviceRole());
}
${suite}`
 const vide='void setup(){Serial.begin(115200);rejoindre();}void loop(){delay(1000);}'

 await group('une carte devient leader, une autre la rejoint puis devient routeur',async()=>{
  start(reseau(true,vide),{others:[reseau(false,vide)]});const b=others[0].run
  advance(5000);assert(!said().includes('role'));advance(4000);assert(said().includes('role Leader'),said()+JSON.stringify(io.lan.journal));advance(4000);assert(said(b).includes('role Child'),said(b))
  const n=io.lan.air.nodes;assert.equal(n.get('B').th.data.name,'Atelier');assert.equal(n.get('B').th.role,2);advance(120000);assert.equal(n.get('B').th.role,3)
 })
 await group('une clé différente donne deux réseaux séparés',async()=>{
  start(reseau(true,vide),{others:[reseau(true,vide).replace('0x11','0x12')]});advance(12000);assert.equal(io.lan.air.th.length,2)
 })
 await group('un message UDP voyage en unicast et en groupe',async()=>{
  start(reseau(true,`OThreadUDP udp;
void setup(){Serial.begin(115200);rejoindre();udp.begin(5050);IPAddress moi=OThread.getMeshLocalEid();Serial.println(moi);Serial.println(OThread.getLeaderRloc());Serial.println(moi==OThread.getUnicastAddress(2)?"meme":"autre");}
void loop(){int n=udp.parsePacket();if(n>0){char t[32];int k=udp.read(t,31);t[k]=0;Serial.printf("%d recus : %s\\n",n,t);udp.beginPacket(udp.remoteIP(),udp.remotePort());udp.print("bien");udp.endPacket();}delay(20);}`),
   {others:[reseau(false,`OThreadUDP udp;
void setup(){Serial.begin(115200);rejoindre();udp.begin(5051);IPAddress tous;tous.fromString("ff03::1");udp.beginPacket(tous,5050);udp.write((const uint8_t*)"salut",5);udp.endPacket();
 udp.beginPacket(OThread.getLeaderRloc(),5050);udp.printf("n=%d",7);udp.endPacket();}
void loop(){if(udp.parsePacket()){Serial.println(udp.readString());Serial.println(udp.remoteIP());}delay(20);}`)]});const b=others[0].run
  advance(16000);assert(/^fd[0-9a-f:]+$/m.test(said()),said());assert(said().includes(':ff:fe00:'),said());assert(said().includes('meme'),said())
  assert(said().includes('5 recus : salut')&&said().includes('3 recus : n=7'),said());assert(said(b).includes('bien'),said(b))
 })
 const serveur=reseau(true,`String etat="0";float temp=21.5;
void lampe(OThreadCoAPRequest &q,OThreadCoAPResponse &r,void *c){
  Serial.printf("%d %s [%s]\\n",q.method(),q.path(),q.payloadString().c_str());
  if(q.method()==OT_COAP_REQ_PUT){digitalWrite(4,q.payloadString()=="1");r.setCode(OT_COAP_RESP_CHANGED);}
  else r.setPayload(digitalRead(4)?"1":"0");
  r.send();
}
void setup(){Serial.begin(115200);pinMode(4,OUTPUT);rejoindre();OThreadCoAPServer.on("lampe",OT_COAP_METHOD_GET|OT_COAP_METHOD_PUT,lampe);OThreadCoAPServer.serve("etat",&etat);OThreadCoAPServer.begin();}
void loop(){delay(20);}`)
 const client=reseau(false,`OThreadCoAPClient coap;
void dire(const char *q,int code){Serial.printf("%s %d %s\\n",q,code,coap.getString().c_str());}
void setup(){Serial.begin(115200);rejoindre();IPAddress s=OThread.getLeaderRloc();
 dire("get",coap.GET(s,"lampe"));dire("put",coap.PUT(s,"lampe","1"));dire("get",coap.GET(s,"lampe"));
 dire("rien",coap.GET(s,"absent"));dire("post",coap.POST(s,"lampe","x"));
 dire("etat",coap.PUT(s,"etat","7"));dire("etat",coap.GET(s,"etat"));
 coap.setTimeout(1500);dire("perdu",coap.GET("fd00::1","lampe"));Serial.println(OThreadCoAP::errorToString(coap.responseCode()));}
void loop(){delay(100);}`)
 await group('CoAP : demandes, codes, ressource servie seule et délai dépassé',async()=>{
  start(serveur,{others:[client]});advance(20000);const t=said(others[0].run)
  for(const x of ['get 205 0','put 204','get 205 1','rien 404','post 405','etat 204 7','etat 205 7','perdu -11','timeout'])assert(t.includes(x),x+' : '+t+said())
  assert(said().includes('3 lampe [1]'),said())
 })
 await group('un relais agrandit le réseau, et le réseau se répare',async()=>{
  start(reseau(true,vide),{others:[reseau(false,vide)],air:{places:{B:2}}});advance(20000);assert(!said(others[0].run).includes('role'))
  start(reseau(true,vide),{others:[reseau(false,vide)],air:{near:['relaisT'],places:{B:2}}});advance(25000);assert(said(others[0].run).includes('role Child'),said(others[0].run)+JSON.stringify(io.lan.journal))
  // Le leader s'arrête : 120 s plus tard, les autres en choisissent un nouveau.
  powerOff(io.lan,'A',io.lan.now);advance(150000);const n=io.lan.air.nodes;assert([n.get('B'),n.get('thread-relaisT')].some(x=>x.th.role===4),JSON.stringify(io.lan.journal.slice(-6)))
 })
 await group('un appareil neuf entre avec un code, un mauvais code est refusé',async()=>{
  const accueil=reseau(true,`void setup(){Serial.begin(115200);rejoindre();Serial.println(OThread.startCommissioner());Serial.println(OThread.addJoiner("J01NME",120));}void loop(){delay(100);}`)
  const neuf=code=>`#include "OThread.h"
void setup(){Serial.begin(115200);OThread.begin(false);OThread.networkInterfaceUp();delay(9000);otError e=OThread.startJoiner("${code}",30000);Serial.printf("code %d\\n",e);if(e==OT_ERROR_NONE){OThread.start();if(OThread.waitForAttach(10000))Serial.println(OThread.getNetworkName());}}void loop(){delay(100);}`
  start(accueil,{others:[neuf('J01NME')]});advance(25000);assert(said(others[0].run).includes('code 0')&&said(others[0].run).includes('Atelier'),said(others[0].run)+said())
  start(accueil,{others:[neuf('ABCDEF')]});advance(25000);assert(said(others[0].run).includes('code 8'),said(others[0].run))
 })
 await group('la recherche rend les réseaux voisins',async()=>{
  start(`#include "OThread.h"
#include "OThreadScan.h"
void setup(){Serial.begin(115200);OThread.begin(false);OThread.networkInterfaceUp();delay(8000);int n=OThreadScan.discoverNetworks();Serial.printf("%d reseau\\n",n);for(int i=0;i<n;i++){const OThreadNetworkInfo &r=OThreadScan.getResult(i);Serial.printf("%s canal %u, %d\\n",r.networkName,r.channel,r.rssi<0);Serial.println(OThreadScan.networkName(i));}}void loop(){delay(100);}`,{others:[reseau(true,vide)]})
  advance(16000);assert(said().includes('1 reseau')&&said().includes('Atelier canal 15, 1'),said())
 })
 await group('la ligne de commande : réglages, état, CoAP',async()=>{
  start(`#include "OThreadCLI.h"
#include "OThreadCLI_Util.h"
void faire(const char *c,const char *a){ot_cmd_return_t r;if(!otExecCommand(c,a,&r))Serial.printf("%s : %d %s\\n",c,r.errorCode,r.errorMessage.c_str());}
void setup(){Serial.begin(115200);OThread.begin(false);OThreadCLI.begin();OThreadCLI.setTimeout(250);
 faire("dataset","init new");faire("dataset channel","24");faire("dataset networkkey","00112233445566778899aabbccddeeff");faire("dataset","commit active");faire("thread","start");faire("ifconfig","up");faire("thread","start");faire("banane",NULL);
 while(OThread.otGetDeviceRole()<OT_ROLE_CHILD)delay(500);
 char r[128];if(otGetRespCmd("state",r))Serial.print(r);otPrintRespCLI("channel",Serial,3000);
 delay(3000);OThreadCLI.println("coap put ff03::1 Lamp con 1");}
void loop(){if(OThreadCLI.available()){String l=OThreadCLI.readStringUntil('\\n');l.trim();if(l.length())Serial.println(l);}delay(10);}`,{air:{near:['lampeT']}})
  advance(20000);const t=said();assert(t.includes('thread : 13 InvalidState'),t);assert(t.includes('banane : 35 InvalidCommand'),t);assert(t.includes('leader')&&/^24$/m.test(t),t);assert(/coap response from fd/.test(t),t);assert.equal(io.lan.air.nodes.get('thread-lampeT').lamp,1)
 })
 await group('adresses IPv6 et erreurs claires',async()=>{
  assert.equal(ip6Clean('FDDE:ad00:beef:0:0:ff:fe00:fc00'),'fdde:ad00:beef::ff:fe00:fc00');assert.equal(ip6Clean('ff03::1'),'ff03::1');assert.equal(ip6Clean('::'),'::');assert.equal(ip6Clean('1::2::3'),null);assert.equal(ip6Clean('12.3.4.5'),null)
  let text='';try{start(reseau(true,vide),{board:'s3'});advance(3000)}catch(e){text=e.message}assert(/pas la radio de Thread/.test(text),text)
  start(`void setup(){Serial.begin(115200);IPAddress a(192,168,1,20);Serial.println(a[3]);IPAddress b;Serial.println(b.fromString("ff05::abcd"));Serial.println(b[15],HEX);Serial.println(b.type()==IPv6);const uint8_t o[16]={0xff,3,0,0,0,0,0,0,0,0,0,0,0,0,0,1};Serial.println(IPAddress(IPv6,o));Serial.println(IPAddress(0xff,3,0,0,0,0,0,0,0,0,0,0,0,0,0,1)==IPAddress("ff03::1"));std::vector<int> z(2,7);Serial.println(z[1]);std::vector<int> v;v.push_back(4);v.push_back(9);for(auto x : v)Serial.println(x);Serial.println(v.size());}void loop(){}`);advance(50)
  assert.deepEqual([...lines()],['20','1','CD','1','ff03::1','1','7','4','9','2'])
 })
 const open=id=>{const d=validateProject(JSON.parse(JSON.stringify(airExamples.find(e=>e.id===id).make())));({parts,wires,files}=d);lab=d.lab||{};activeFile='sketch.ino';code.value=files[activeFile];vm=null;pressed=new Set();prepareRun()},lit=id=>(io.lights()[id]||0)>.05
 await group('les exemples de la galerie tournent',async()=>{
  open('th-deux');assert(!diagnoseNodes(network(pressed),files['sketch.ino']).some(e=>/Anode non alimentée/.test(e.issue)),'LED de la deuxième carte signalée à tort');advance(16000);assert(/Lampe trouvée : fd/.test(said()),said()+said(others[0].run)+JSON.stringify(io.lan.journal))
  pressed.add('B');advance(300);assert(lit('D2'),said());pressed.delete('B');advance(200);pressed.add('B');advance(300);assert(!lit('D2'));assert(said().includes('Éteinte'))
  open('th-sonde');advance(30000);assert(/temp=2\d\.\d de fd|temp=1\d\.\d de fd/.test(said()),said()+JSON.stringify(io.lan.journal))
 })
 console.log(count+' groupes : Thread OK')
}
