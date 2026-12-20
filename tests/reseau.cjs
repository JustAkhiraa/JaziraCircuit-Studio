// Exécuter avec node tests/reseau.cjs. Réseau simulé : Wi-Fi, adresse, paquets, HTTP, MQTT, deux cartes, partage sans clés.
// Le relevé Wokwi du Wi-Fi ouvert est rejoué par tests/references.cjs.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
files.push('net-examples')
const source=files.map(name=>readFileSync(join(root,'js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{};("+checks.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout,structuredClone,performance}).catch(e=>{console.error(e);process.exit(1)})

async function checks(){
 let count=0
 const group=async(name,fn)=>{await fn();count++;console.log('·',name)}
 // Une ou plusieurs cartes, un point d'accès « Atelier », et les réglages du réseau.
 function start(sketch,{net,others=[],ap=true,board='esp',python=false}={}){
  parts=[{id:'A',type:board,x:0,y:0,rot:0,active:true},...others.map((o,i)=>({id:'BCD'[i],type:'c3',x:400*(i+1),y:0,rot:0,enabled:true,...(typeof o==='string'?{source:o}:o)})),...(ap?[{id:'ap',type:'wifi',x:0,y:300,note:'Atelier',demoKey:'exemple9',channel:6,enabled:true}]:[])]
  wires=[];lab=net?{net:{...cleanNet({...net})}}:{}
  files=python?{'main.py':sketch,'sketch.ino':''}:{'sketch.ino':sketch,'main.py':''};activeFile=python?'main.py':'sketch.ino';code.value=sketch
  vm=null;pressed=new Set();prepareRun()
 }
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(end,false)}
 const lines=(m=vm)=>m.log.map(e=>e.text).join('').trim().split('\n')
 const said=(m=vm)=>m.log.map(e=>e.text).join('')
 const wifi='#include <WiFi.h>\n#include <HTTPClient.h>\nvoid link(){WiFi.begin("Atelier","exemple9",6);while(WiFi.status()!=WL_CONNECTED)delay(10);}\n'
 const st=id=>io.lan.stations.get(id)

 await group('Wi-Fi : clé fausse, réseau absent, sans clé (point 72)',()=>{
  start(wifi+'void setup(){WiFi.setAutoReconnect(false);WiFi.begin("Atelier","mauvaise-cle",6);delay(8000);Serial.println(WiFi.status());WiFi.begin("Atelier");delay(4000);Serial.println(WiFi.status());WiFi.begin("Absent","exemple9");delay(4000);Serial.println(WiFi.status());link();Serial.println(WiFi.localIP());Serial.println(WiFi.localIP()[3]);IPAddress ip=WiFi.gatewayIP();ip[3]=9;Serial.println(ip.toString()+"/"+String(WiFi.localIP()==IPAddress(192,0,2,2)));}void loop(){delay(10);}')
  advance(20000)
  assert.deepEqual(lines(),['6','6','1','192.0.2.2','2','192.0.2.9/1'])
  assert(io.lan.wifi.some(e=>/clé refusée \(15\)/.test(e.text)),'raison de l’échec notée')
 })
 await group('Panne du réseau puis reprise seule (point 72)',()=>{
  const sketch=wifi+'int seen=-1;void setup(){link();}void loop(){int s=WiFi.isConnected();if(s!=seen){seen=s;Serial.println(String(s)+"@"+String(millis()));}delay(20);}'
  start(sketch,{net:{events:[{do:'wifi',at:5000,for:20000}]}});advance(40000)
  const at=lines().map(l=>l.split('@').map(Number));assert.deepEqual(at.map(a=>a[0]),[1,0,1])
  // Six secondes sans balise avant de conclure, puis une nouvelle recherche dès le retour du réseau.
  assert(Math.abs(at[1][1]-11000)<60,'perte vue à '+at[1][1]);assert(at[2][1]>25000&&at[2][1]<28500,'reprise à '+at[2][1])
  const o=netOutages(st('A'),vm.now);assert.equal(o.length,1);assert(o[0].to>25000&&o[0].why===200)
  // Coupure plus courte que six secondes : la carte ne la remarque pas.
  start(sketch,{net:{events:[{do:'wifi',at:5000,for:3000}]}});advance(20000);assert.equal(lines().length,1)
  // Changement de canal : renvoyée, la carte retrouve le réseau sur son nouveau canal.
  start(sketch,{net:{events:[{do:'canal',at:5000,value:11}]}});advance(15000)
  assert.deepEqual(lines().map(l=>+l.split('@')[0]),[1,0,1]);assert.equal(st('A').ap.channel,11)
  // Nouvelle clé : plus jamais reliée, tant que l'ancienne clé ne revient pas.
  start(sketch,{net:{events:[{do:'cle',at:5000,for:20000,value:'autre-cle'}]}});advance(24000)
  assert.deepEqual(lines().map(l=>+l.split('@')[0]),[1,0]);advance(12000);assert.equal(lines().at(-1)[0],'1')
  // Bouton de l'utilisateur sur le point d'accès : même effet que le scénario.
  start(sketch);advance(4000);part('ap').enabled=false;advance(8000);assert.equal(lines().at(-1)[0],'0');part('ap').enabled=true;advance(6000);assert.equal(lines().at(-1)[0],'1')
 })
 await group('Adresse lente, refusée ou fixe (point 73)',()=>{
  const sketch=wifi+'void setup(){WiFi.begin("Atelier","exemple9",6);delay(500);Serial.println(String(WiFi.status())+" "+WiFi.localIP().toString());int n=0;while(WiFi.status()!=WL_CONNECTED&&n<100){delay(100);n++;}Serial.println(String(WiFi.status())+" "+WiFi.localIP().toString()+" "+String(millis()));}void loop(){delay(10);}'
  start(sketch,{net:{dhcp:{mode:'slow',wait:6000}}});advance(12000)
  assert.equal(lines()[0],'0 0.0.0.0','reliée, sans adresse');assert.match(lines()[1],/^3 192\.0\.2\.2 6[01]\d\d$/)
  start(sketch,{net:{dhcp:{mode:'fail'}}});advance(12000);assert.match(lines()[1],/^0 0\.0\.0\.0/)
  assert(io.lan.journal.some(e=>e.proto==='DHCP'&&/pas de réponse/.test(e.error)))
  // Le service revient pendant l'attente : la carte reçoit son adresse.
  start(sketch,{net:{events:[{do:'dhcp',at:0,for:4000,value:-1}]}});advance(12000);assert.match(lines()[1],/^3 192\.0\.2\.2/)
  start(sketch.replace('void setup(){','void setup(){WiFi.config(IPAddress(192,0,2,77),IPAddress(192,0,2,1),IPAddress(255,255,255,0));'),{net:{dhcp:{mode:'fail'}}});advance(12000)
  assert.equal(lines()[0],'3 192.0.2.77','une adresse fixe se passe du serveur DHCP')
 })
 const get=(path,extra='')=>wifi+'HTTPClient http;\nvoid ask(const char* m,String url,String body=""){'+extra+'http.begin(url);unsigned long t=millis();int c=m[0]==\'G\'?http.GET():http.POST(body);Serial.print(c);Serial.print("|");if(c>0)Serial.print(http.getString());else Serial.print(http.errorToString(c));Serial.print("|");Serial.println(millis()-t);http.end();}\nvoid setup(){link();'+path+'}void loop(){delay(10);}'
 const rows=()=>lines().map(l=>l.split('|'))
 await group('Service HTTP de test (point 75)',()=>{
  start(get('ask("GET","http://atelier.test/ok");ask("GET","http://atelier.test/temperature?unite=c");ask("POST","http://atelier.test/mesures","{\\"t\\":21}");ask("GET","http://atelier.test/erreur");ask("GET","http://atelier.test/absent");ask("GET","http://atelier.test/lent");ask("GET","http://inconnu.test/");ask("GET","http://192.0.2.200/");ask("GET","http://atelier.test:81/");'))
  advance(30000)
  const r=rows();assert.deepEqual(r.map(x=>x[0]),['200','200','201','500','404','-11','-1','-1','-1'])
  assert.equal(r[0][1],'OK');assert.equal(JSON.parse(r[1][1]).temperature,21.5);assert.equal(r[5][1],'read Timeout');assert.equal(r[6][1],'connection refused')
  assert(Math.abs(+r[5][2]-5000)<80,'délai de lecture : '+r[5][2]);assert(Math.abs(+r[7][2]-5000)<80,'personne à cette adresse : '+r[7][2]);assert(+r[8][2]<100,'port fermé : refus immédiat')
  const why=dest=>io.lan.journal.find(e=>e.dest===dest&&e.error)?.error
  assert.equal(why('inconnu.test:80'),'aucun service simulé pour ce nom');assert.equal(why('192.0.2.200:80'),'délai dépassé');assert.equal(why('atelier.test:81'),'connexion refusée')
  const all=netServices(io.lan).find(s=>s.dest==='atelier.test:80'&&s.proto==='HTTP');assert.equal(all.count,6);assert.equal(all.errors,1);assert(all.mean>=20)
  // Réponses choisies : corps renvoyé, compteur, redirection suivie seulement si on le demande.
  const net={http:{host:'atelier.test',routes:[{method:'POST',path:'/echo',status:200,type:'text/plain',body:'{n}:{corps}'},{method:'GET',path:'/ici',status:302,location:'/la'},{method:'GET',path:'/la',status:200,body:'arrivé'},{method:'GET',host:'meteo.test',path:'/v1',status:200,body:'pluie'}]}}
  start(get('ask("POST","http://atelier.test/echo","a=1");ask("POST","http://atelier.test/echo","b");ask("GET","http://atelier.test/ici");http.setFollowRedirects(HTTPC_STRICT_FOLLOW_REDIRECTS);ask("GET","http://atelier.test/ici");ask("GET","http://meteo.test/v1");ask("GET","http://atelier.test/echo");'),{net});advance(8000)
  assert.deepEqual(rows().map(x=>x.slice(0,2).join(' ')),['200 1:a=1','200 2:b','302 ','200 arrivé','200 pluie','405 Méthode non prévue pour /echo'])
 })
 await group('HTTP écrit à la main avec WiFiClient, https et sans Wi-Fi',()=>{
  start(wifi+'WiFiClient c;void setup(){link();if(c.connect("atelier.test",80)){c.println("GET /ok HTTP/1.1");c.println("Host: atelier.test");c.println("Connection: close");c.println();while(!c.available())delay(1);String l=c.readStringUntil(\'\\n\');l.trim();Serial.println(l);while(c.available()){char x=c.read();if(x==\'O\')Serial.print(x);}c.stop();}Serial.println();Serial.println(c?"ouvert":"fermé");if(!c.connected())Serial.println("fin");}void loop(){delay(10);}');advance(4000)
  assert.deepEqual(lines(),['HTTP/1.1 200 OK','O','fermé','fin'])
  start('#include <WiFi.h>\n#include <HTTPClient.h>\n#include <WiFiClientSecure.h>\nvoid setup(){HTTPClient h;h.begin("http://atelier.test/ok");Serial.println(h.GET());WiFi.begin("Atelier","exemple9");WiFi.waitForConnectResult();WiFiClientSecure s;h.begin(s,"https://atelier.test/ok");Serial.println(h.GET());s.setInsecure();h.begin(s,"https://atelier.test/ok");Serial.println(h.GET());h.end();}void loop(){delay(10);}');advance(6000)
  assert.deepEqual(lines(),['-1','-1','200']);assert(io.lan.journal.some(e=>/certificat/.test(e.error||'')))
 })
 await group('Délais et pertes rejoués à l’identique (point 74)',()=>{
  const sketch=get('for(int i=0;i<12;i++)ask("GET","http://atelier.test/ok");'),net={delay:80,jitter:60,loss:25,seed:7}
  start(sketch,{net});advance(60000);const first=rows(),packets=JSON.stringify(io.lan.packets)
  assert.equal(first.length,12);assert(io.lan.packets.some(p=>p.lost),'des paquets sont perdus');assert(first.some(r=>+r[2]>1500),'une perte coûte au moins 1,5 s')
  start(sketch,{net});advance(60000);assert.deepEqual(rows(),first);assert.equal(JSON.stringify(io.lan.packets),packets,'même graine, mêmes pertes')
  start(sketch,{net:{...net,seed:8}});advance(60000);assert.notDeepEqual(rows(),first)
  start(sketch,{net:{delay:200,jitter:0,loss:0}});advance(10000)
  // Nom, ouverture, question : trois allers-retours. Ensuite la liaison reste ouverte : un seul.
  const t=rows().map(r=>+r[2]);assert(Math.abs(t[0]-600)<=6&&Math.abs(t[1]-200)<=6,'durées '+t.slice(0,2))
  start(sketch,{net:{loss:100}});advance(20000);assert.equal(rows()[0][0],'-1')
 })
 const mqtt='#include <WiFi.h>\n#include <PubSubClient.h>\nWiFiClient w;PubSubClient q(w);\nvoid got(char* topic,byte* payload,unsigned int length){Serial.print("[");Serial.print(topic);Serial.print("] ");for(unsigned int i=0;i<length;i++)Serial.print((char)payload[i]);Serial.println();}\n'
 await group('Échange MQTT (point 76)',()=>{
  const net={mqtt:{host:'broker.test',user:'eleve',pass:'essai',messages:[{topic:'atelier/consigne',payload:'21',at:3000},{topic:'atelier/lampe/1',payload:'on',at:3500},{topic:'autre',payload:'non',at:3600},{topic:'atelier/garde',payload:'gardé',at:10,retain:true}]}}
  const body='q.setServer("broker.test",1883);q.setCallback(got);Serial.println(q.connect("carte","eleve","faux"));Serial.println(q.state());Serial.println(q.connect("carte","eleve","essai"));Serial.println(q.connected());q.subscribe("atelier/#");char m[8];snprintf(m,8,"%d",42);q.publish("atelier/mesure",m);'
  start(mqtt+'void setup(){WiFi.begin("Atelier","exemple9",6);while(WiFi.status()!=WL_CONNECTED)delay(10);'+body+'}void loop(){q.loop();delay(5);}',{net});advance(6000)
  assert.deepEqual(lines(),['0','4','1','1','[atelier/garde] gardé','[atelier/mesure] 42','[atelier/consigne] 21','[atelier/lampe/1] on'])
  // Trop long pour le tampon de 256 octets : la vraie bibliothèque refuse aussi.
  start(mqtt+'void setup(){WiFi.begin("Atelier","exemple9",6);while(WiFi.status()!=WL_CONNECTED)delay(10);q.setServer("nom.quelconque",1883);Serial.println(q.connect("c"));String s="";for(int i=0;i<300;i++)s+="x";Serial.println(q.publish("t",s.c_str()));q.setBufferSize(512);Serial.println(q.publish("t",s.c_str()));}void loop(){q.loop();delay(5);}');advance(3000)
  assert.deepEqual(lines(),['1','0','1'])
  // Serveur arrêté puis relancé : le programme se reconnecte, comme dans l'exemple de la bibliothèque.
  start(mqtt+'unsigned long last;void setup(){WiFi.begin("Atelier","exemple9",6);while(WiFi.status()!=WL_CONNECTED)delay(10);q.setServer("b.test",1883);q.setCallback(got);}void loop(){if(!q.connected()){Serial.println("état "+String(q.state()));if(q.connect("c")){Serial.println("relié");q.subscribe("t");}else delay(1000);}q.loop();delay(5);}',{net:{events:[{do:'mqtt',at:4000,for:3500}],mqtt:{messages:[{topic:'t',payload:'bonjour',at:9000}]}}});advance(10000)
  assert.deepEqual([...new Set(lines())],['état -1','relié','état -3','état -2','[t] bonjour'])
 })
 await group('Deux cartes : serveur Web sur l’une, demande de l’autre (point 80)',()=>{
  const server='#include <WiFi.h>\n#include <WebServer.h>\nWebServer server(80);int led=0;\nvoid root(){server.send(200,"text/plain","led="+String(led));}\nvoid setup(){Serial.begin(115200);WiFi.begin("Atelier","exemple9",6);while(WiFi.status()!=WL_CONNECTED)delay(10);server.on("/",root);server.on("/led",HTTP_POST,[](){led=server.arg("etat").toInt();server.send(200,"text/plain","fait "+String(led));});server.onNotFound([](){server.send(404,"text/plain","rien en "+server.uri());});server.begin();Serial.println(WiFi.localIP());}\nvoid loop(){server.handleClient();}'
  const client=wifi+'void setup(){link();delay(1000);HTTPClient h;String base="http://192.0.2.3";h.begin(base+"/");Serial.println(String(h.GET())+" "+h.getString());h.begin(base+"/led");h.addHeader("Content-Type","application/x-www-form-urlencoded");Serial.println(String(h.POST("etat=1"))+" "+h.getString());h.begin(base+"/");Serial.println(String(h.GET())+" "+h.getString());h.begin(base+"/x%20y");Serial.println(String(h.GET())+" "+h.getString());}void loop(){delay(10);}'
  start(client,{others:[server]});advance(8000)
  assert.deepEqual(lines(),['200 led=0','200 fait 1','200 led=1','404 rien en /x y'])
  assert.equal(said(others[0].run).trim(),'192.0.2.3')
  // Coupure de la carte B seule, puis reprise : la carte A reste reliée, ses demandes échouent puis reviennent.
  const poll=wifi+'HTTPClient h;void setup(){link();h.setTimeout(1000);h.setConnectTimeout(1000);}void loop(){h.begin("http://192.0.2.3/");int c=h.GET();Serial.println(String(millis())+" "+String(c)+" "+String(WiFi.isConnected()));h.end();delay(1000);}'
  start(poll,{others:[server],net:{events:[{do:'carte',at:6000,for:9000,target:'B'}]}});advance(30000)
  const log=lines().map(l=>l.split(' ').map(Number)),between=(a,b)=>log.filter(r=>r[0]>a&&r[0]<b).map(r=>r[1])
  assert(log.every(r=>r[2]===1),'la carte A garde son Wi-Fi');assert(between(3500,6000).every(c=>c===200)&&between(3500,6000).length>1);assert(between(7000,15000).every(c=>c<0));assert(between(20000,30000).every(c=>c===200)&&between(20000,30000).length>3,'reprise : '+between(15000,30000))
  assert.equal(netOutages(st('B'),vm.now).length,1);assert.equal(netOutages(st('A'),vm.now).length,0)
  // Redémarrage de la carte B par le scénario.
  start(poll,{others:[server],net:{events:[{do:'reset',at:6000,target:'B'}]}});advance(14000)
  assert(/Redémarrage · scénario réseau/.test(said(others[0].run)));assert.equal(lines().at(-1).split(' ')[1],'200')
 })
 await group('MQTT entre deux cartes, dernier message en cas de coupure',()=>{
  const b='#include <WiFi.h>\n#include <PubSubClient.h>\nWiFiClient w;PubSubClient q(w);unsigned long t;int n=0;\nvoid setup(){WiFi.begin("Atelier","exemple9",6);while(WiFi.status()!=WL_CONNECTED)delay(10);q.setServer("b.test",1883);q.connect("capteur","","","etat/capteur",0,true,"absent");q.publish("etat/capteur","présent",true);}\nvoid loop(){q.loop();if(millis()-t>=2000){t=millis();q.publish("mesure",String(++n).c_str());}delay(5);}'
  start(mqtt+'void setup(){WiFi.begin("Atelier","exemple9",6);while(WiFi.status()!=WL_CONNECTED)delay(10);q.setServer("b.test",1883);q.setCallback(got);q.connect("ecran");q.subscribe("#");}void loop(){q.loop();delay(5);}',{others:[b],net:{mqtt:{messages:[]},events:[{do:'carte',at:7000,target:'B'}]}});advance(40000)
  const l=lines();assert(l.includes('[etat/capteur] présent')&&l.includes('[mesure] 1')&&l.includes('[mesure] 2'));assert.equal(l.at(-1),'[etat/capteur] absent','le serveur publie le dernier message')
 })
 await group('Réseau créé par une carte, UDP et noms .local',()=>{
  const b='#include <WiFi.h>\n#include <ESPmDNS.h>\n#include <WebServer.h>\n#include <WiFiUdp.h>\nWebServer s(80);WiFiUDP u;\nvoid setup(){Serial.println(WiFi.softAP("MaCarte","motdepasse"));Serial.println(WiFi.softAPIP());MDNS.begin("lampe");s.on("/",[](){s.send(200,"text/plain","ici");});s.begin();u.begin(4210);}\nvoid loop(){s.handleClient();int n=u.parsePacket();if(n){char t[50];int k=u.read(t,49);t[k]=0;Serial.println(String("udp ")+t+" "+u.remoteIP().toString());u.beginPacket(u.remoteIP(),u.remotePort());u.print("bien reçu");u.endPacket();}}'
  start('#include <WiFi.h>\n#include <HTTPClient.h>\n#include <WiFiUdp.h>\nWiFiUDP u;void setup(){WiFi.begin("MaCarte","motdepasse");Serial.println(WiFi.waitForConnectResult());Serial.println(WiFi.localIP());HTTPClient h;h.begin("http://192.168.4.1/");Serial.println(String(h.GET())+h.getString());h.begin("http://lampe.local/");Serial.println(h.GET());h.begin("http://atelier.test/ok");Serial.println(h.GET());u.begin(4211);u.beginPacket("192.168.4.1",4210);u.print("coucou");u.endPacket();}void loop(){int n=u.parsePacket();if(n)Serial.println(u.readString());delay(5);}',{others:[b],ap:false});advance(12000)
  assert.deepEqual(lines(),['3','192.168.4.2','200ici','200','-1','bien reçu']);assert.deepEqual(lines(others[0].run),['1','192.168.4.1','udp coucou 192.168.4.2'])
 })
 await group('ESP-NOW : structure, confirmation, mauvais canal',()=>{
  const head='#include <esp_now.h>\n#include <WiFi.h>\ntypedef struct message{char a[32];int b;float c;bool d;}message;message m;\n'
  const rx=head+'void got(const esp_now_recv_info_t *info,const uint8_t *data,int len){memcpy(&m,data,sizeof(m));Serial.printf("%d %s %d %.2f %d %02X\\n",len,m.a,m.b,m.c,m.d,info->src_addr[5]);}\nvoid setup(){WiFi.mode(WIFI_STA);if(esp_now_init()!=ESP_OK){Serial.println("erreur");return;}esp_now_register_recv_cb(esp_now_recv_cb_t(got));Serial.println(WiFi.macAddress());}\nvoid loop(){delay(100);}'
  const tx=head+'uint8_t to[]={0x02,0x4A,0x5A,0x00,0x00,0x02};esp_now_peer_info_t peer;\nvoid sent(const uint8_t *mac,esp_now_send_status_t s){Serial.println(s==ESP_NOW_SEND_SUCCESS?"ok":"échec");}\nvoid setup(){Serial.println(esp_now_init()==ESP_OK);WiFi.mode(WIFI_STA);Serial.println(esp_now_init());esp_now_register_send_cb(sent);memcpy(peer.peer_addr,to,6);peer.channel=0;peer.encrypt=false;Serial.println(esp_now_add_peer(&peer));delay(500);}\nvoid loop(){strcpy(m.a,"BONJOUR");m.b=7;m.c=1.2;m.d=false;esp_err_t r=esp_now_send(to,(uint8_t *)&m,sizeof(m));if(r!=ESP_OK)Serial.println(r);delay(2000);}'
  start(tx,{others:[rx]});advance(3000)
  assert.deepEqual(lines(),['0','0','0','ok','ok']);assert.deepEqual(lines(others[0].run),['02:4A:5A:00:00:02','44 BONJOUR 7 1.20 0 01','44 BONJOUR 7 1.20 0 01'])
  start(tx,{others:[rx.replace('Serial.println(WiFi.macAddress())','esp_wifi_set_channel(11,WIFI_SECOND_CHAN_NONE)').replace('WIFI_SECOND_CHAN_NONE','0')]});advance(1500)
  assert.equal(lines().at(-1),'échec')
 })
 await group('Page demandée depuis le studio, sans clé ni liaison réelle',()=>{
  start('#include <WiFi.h>\n#include <WebServer.h>\nWebServer s(80);void setup(){WiFi.begin("Atelier","exemple9",6);while(!WiFi.isConnected())delay(10);s.on("/",[](){if(!s.authenticate("eleve","essai"))return s.requestAuthentication();s.send(200,"text/html","<h1>Bonjour "+s.arg("nom")+"</h1>");});s.begin();}void loop(){s.handleClient();}')
  advance(2000);const v=netVisit(io.lan,'A',{path:'/?nom=Zo%C3%A9'},vm.now),w=netVisit(io.lan,'A',{path:'/?nom=Zo%C3%A9',headers:[['Authorization','Basic '+base64('eleve:essai')]]},vm.now);advance(1500)
  assert.equal(v.status,401);assert.equal(w.status,200);assert.equal(w.body,'<h1>Bonjour Zoé</h1>');assert(w.ms>=20&&w.ms<400,'délai '+w.ms)
 })
 await group('Passerelle : seulement vers une destination autorisée (point 77)',async()=>{
  const calls=[],gate={on:true,allow:['http://localhost:9000'],busy:0,fetch:async r=>{calls.push(r);return {status:200,type:'text/plain',body:'réel'}}}
  start(get('ask("GET","http://localhost:9000/x");ask("GET","http://localhost:9001/x");ask("GET","http://machine.test:9000/x");'))
  io.lan.gate=gate
  for(let i=0;i<40&&lines().length<3;i++){advance(250);await new Promise(r=>setTimeout(r,0))}
  assert.equal(rows()[0][0]+rows()[0][1],'200réel');assert.equal(rows()[1][0],'-1','sans autorisation, localhost reste la carte');assert.equal(rows()[2][0],'-1');assert.equal(calls.length,1);assert.equal(calls[0].origin+calls[0].path,'http://localhost:9000/x')
  assert(!Object.keys(calls[0].headers).some(k=>/host|cookie|connection/i.test(k)));assert(io.lan.journal.find(e=>e.dest==='localhost:9000').real)
  assert.equal(gateOrigin('https://Exemple.test/'),'https://exemple.test');for(const bad of ['ftp://a','http://a/b','javascript:1','http://a@b','http://a:99999','*'])assert.equal(gateOrigin(bad),'',bad)
 })
 await group('MicroPython : network, urequests, json, socket et umqtt',()=>{
  const link="import network\nimport time\nwlan = network.WLAN(network.STA_IF)\nwlan.active(True)\nif not wlan.isconnected():\n    wlan.connect('Atelier', 'exemple9')\n    while not wlan.isconnected():\n        time.sleep_ms(50)\n"
  start(link+"print(wlan.ifconfig())\nimport urequests\nr = urequests.get('http://atelier.test/temperature')\nprint(r.status_code, r.json()['temperature'], r.headers['Content-Type'])\nr.close()\nr = urequests.post('http://atelier.test/mesures', json={'t': 21.5, 'ok': True})\nprint(r.status_code, r.text)\ntry:\n    urequests.get('http://inconnu.test/')\nexcept OSError as e:\n    print('erreur', e.args[0])\nprint(wlan.status(), network.STAT_GOT_IP)\nprint([n[0] for n in wlan.scan()])",{python:true});advance(8000)
  assert.deepEqual(lines(),["('192.0.2.2', '255.255.255.0', '192.0.2.1', '192.0.2.1')",'200 21.5 application/json','201 {"recu":true}','erreur -202','1010 1010',"[b'Atelier']"])
  start(link+"import socket\nadr = socket.getaddrinfo('atelier.test', 80)[0][-1]\ns = socket.socket()\ns.connect(adr)\ns.send(b'GET /ok HTTP/1.0\\r\\nHost: atelier.test\\r\\n\\r\\n')\nprint(s.recv(15).decode())\ns.close()\nfrom umqtt.simple import MQTTClient\ndef recu(topic, msg):\n    print(topic.decode(), msg)\nc = MQTTClient('py', 'broker.test')\nc.set_callback(recu)\nc.connect()\nc.subscribe(b'atelier/#')\nc.publish(b'atelier/a', 'moi')\nfor i in range(200):\n    c.check_msg()\n    time.sleep_ms(20)\nc.disconnect()\nprint('fin')",{python:true});advance(9000)
  assert.deepEqual(lines(),['HTTP/1.1 200 OK',"atelier/a b'moi'","atelier/consigne b'21'",'fin'])
  // Une carte en C++ demande une page à une carte en Python.
  const page="import network, socket, time\nw = network.WLAN(network.STA_IF)\nw.active(True)\nw.connect('Atelier', 'exemple9')\nwhile not w.isconnected():\n    time.sleep_ms(50)\ns = socket.socket()\ns.bind(('', 80))\ns.listen(1)\nwhile True:\n    c, a = s.accept()\n    ligne = c.readline()\n    while c.readline() != b'\\r\\n':\n        pass\n    c.send(b'HTTP/1.0 200 OK\\r\\n\\r\\n' + ligne.split(b' ')[1])\n    c.close()"
  start(wifi+'void setup(){link();delay(2500);HTTPClient h;h.begin("http://192.0.2.3/bonjour");Serial.println(String(h.GET())+" "+h.getString());}void loop(){delay(10);}',{others:[{source:page,python:true}]});advance(8000);assert.deepEqual(lines(),['200 /bonjour'])
 })
 await group('Les quatre exemples de la galerie',()=>{
  const open=(id,py)=>{const d=validateProject(JSON.parse(JSON.stringify(netExamples.find(e=>e.id===id).make())));({parts,wires,files}=d);lab=d.lab;activeFile=py?'main.py':'sketch.ino';code.value=files[activeFile];vm=null;pressed=new Set();prepareRun()},press=(id,ms)=>{pressed.add(id);advance(ms);pressed.delete(id);advance(ms)},lit=id=>io.lights()[id]>0
  open('net-http');advance(5000);assert.equal(lines()[0],"Hors ligne, j'attends le réseau");assert.equal(lines().at(-1),'Température : 21.5');assert(lit('D'));part('ap').enabled=false;advance(12000);assert.match(lines().at(-1),/Hors ligne|Erreur -/);assert(!lit('D')||/Hors ligne/.test(lines().at(-1)));part('ap').enabled=true;advance(8000);assert.equal(lines().at(-1),'Température : 21.5')
  open('net-http',true);advance(6000);assert.equal(lines().at(-1),'Température : 21.5');assert(lit('D'))
  open('net-mqtt');advance(4500);assert(lit('D'));advance(2000);assert(!lit('D'));press('B',300);assert(io.lan.broker.log.some(e=>e.topic==='atelier/bouton'&&e.payload==='appuyé'))
  open('net-web');advance(3000);press('B',500);assert(said().includes('Réponse de B : 200 allumée'));assert(said().includes('200 éteinte'));pressed.add('B');advance(500);assert(lit('D2')&&lit('D'));const v=netVisit(io.lan,'cpu2',{},vm.now);advance(500);assert.match(v.body,/Elle est allumée/)
  open('net-now');advance(300);pressed.add('B2');advance(200);assert(lit('D')&&!lit('D2'));pressed.add('B');advance(200);assert(lit('D2'));assert(said().includes('Message 1 : appuyé'))
 })
 await group('Carte sans Wi-Fi : message clair',()=>{
  assert.throws(()=>{start('#include <WiFi.h>\nvoid setup(){WiFi.begin("a");}void loop(){}',{board:'uno',ap:false});advance(100)},/pas de Wi-Fi/)
 })
 await group('Réglages importés : bornes et contenu nettoyés',()=>{
  const bad=cleanNet({delay:-5,loss:900,seed:'x',events:[{do:'rm',at:1},{do:'wifi',at:NaN},{do:'canal',at:10,value:5,target:'a"b'}],http:{host:'a b/<c>',routes:[{path:'x',status:9,body:7,location:'a\r\nSet-Cookie: b'}]},mqtt:{messages:[{topic:'a/#',payload:'x'},{topic:'ok',payload:'y',at:1}]},allow:['http://ok.test','file:///x']})
  assert.equal(bad.delay,1);assert.equal(bad.loss,100);assert.equal(bad.events.length,1);assert.equal(bad.events[0].target,'');assert.equal(bad.http.host,'abc');assert.equal(bad.http.routes[0].path,'/');assert(!/[\r\n]/.test(bad.http.routes[0].location));assert.equal(bad.mqtt.messages.length,1);assert.deepEqual([...bad.allow],['http://ok.test'])
 })
 console.log(count+' groupes vérifiés : Wi-Fi, adresse, paquets, HTTP, MQTT, deux cartes, UDP, ESP-NOW et passerelle.')
}
