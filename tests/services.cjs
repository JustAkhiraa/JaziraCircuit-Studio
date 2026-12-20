// Exécuter avec node tests/services.cjs. Heure par Internet, documents JSON, serveur web asynchrone et WebSocket.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
files.push('library-index','libraries','net-examples')
const source=files.map(name=>readFileSync(join(root,'js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{},traceTick=()=>{};("+checks.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout,structuredClone,performance,TextEncoder}).catch(e=>{console.error(e);process.exit(1)})

async function checks(){
 let count=0
 const group=async(name,fn)=>{await fn();count++;console.log('·',name)}
 function start(sketch,{net,others=[],board='esp',python=false}={}){
  parts=[{id:'A',type:board,x:0,y:0,rot:0,active:true},...others.map((source,i)=>({id:'BCD'[i],type:'c3',x:400*(i+1),y:0,rot:0,enabled:true,source}))]
  wires=[];lab=net?{net:{...cleanNet({...net})}}:{}
  files=python?{'main.py':sketch,'sketch.ino':''}:{'sketch.ino':sketch,'main.py':''};activeFile=python?'main.py':'sketch.ino';code.value=sketch
  vm=null;pressed=new Set();prepareRun()
 }
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(Math.min(end,vm.now+50),false)}
 const said=(m=vm)=>m.log.map(e=>e.text).join(''),lines=(m=vm)=>said(m).trim().split(/\r?\n/)
 const link='#include <WiFi.h>\nvoid link(){WiFi.begin("Wokwi-GUEST","",6);while(WiFi.status()!=WL_CONNECTED)delay(50);}\n'
 const visit=(path,more={},ms=1500)=>{const v=netVisit(io.lan,controller().id,{path,...more},vm.now);advance(ms);return v}

 await group('Heure par Internet en C++ : fuseau, heure d’été, champs',()=>{
  start(link+`#include "time.h"
void show(){struct tm t;if(!getLocalTime(&t)){Serial.println("sans heure");return;}Serial.println(&t,"%A %d %B %Y %H:%M");char b[40];strftime(b,sizeof(b),"%Z %z s%V j%j",&t);Serial.println(b);}
void setup(){Serial.println(time(nullptr));show();link();configTime(3600,3600,"pool.ntp.org");show();
configTzTime("CET-1CEST,M3.5.0,M10.5.0/3","absent.test","fr.pool.ntp.org");show();
struct tm e={0};e.tm_year=126;e.tm_mon=6;e.tm_mday=14;e.tm_hour=12;e.tm_isdst=-1;time_t x=mktime(&e);Serial.println(x);Serial.println(e.tm_isdst);Serial.print(ctime(&x));}
void loop(){}`,{net:{date:'2026-03-20T13:30'}})
  advance(20000)
  // Sans règle écrite, la carte passe à l'heure d'été aux dates des États-Unis : une heure d'écart le 20 mars.
  assert.deepEqual(lines(),['0','sans heure','Friday 20 March 2026 15:30','DST +0200 s12 j079','Friday 20 March 2026 14:30','CET +0100 s12 j079','1784023200','1','Tue Jul 14 12:00:00 2026'])
  const zone=zoneRead('CET-1CEST,M3.5.0,M10.5.0/3'),at=s=>zoneAt(zone,Date.parse(s)).dst
  assert.deepEqual([at('2026-03-29T00:59:59Z'),at('2026-03-29T01:00:00Z'),at('2026-10-25T00:59:59Z'),at('2026-10-25T01:00:00Z')],[0,1,1,0])
  const south=zoneRead('AEST-10AEDT,M10.1.0,M4.1.0/3');assert.deepEqual([zoneAt(south,Date.parse('2026-01-10T00:00Z')).name,zoneAt(south,Date.parse('2026-07-10T00:00Z')).name],['AEDT','AEST'])
  assert.equal(cleanNet({date:'2026-13-45T99:00'}).date,undefined);assert.equal(cleanNet({date:'2026-03-20T13:30'}).date,'2026-03-20T13:30')
 })
 await group('Heure perdue puis retrouvée, NTPClient et paquet UDP écrit à la main',()=>{
  start(link+'#include <esp_sntp.h>\nvoid vu(struct timeval *t){Serial.println("sync");}void setup(){sntp_set_time_sync_notification_cb(vu);link();delay(500);configTime(0,0,"pool.ntp.org");}void loop(){delay(1000);}',{net:{date:'2026-01-01T00:00',events:[{do:'perte',at:1300,for:20000,value:100}]}})
  advance(12000);assert(!said().includes('sync'));advance(40000);assert.equal(lines().filter(l=>l==='sync').length,1)
  start(link+'#include <WiFiUdp.h>\n#include <NTPClient.h>\nWiFiUDP u;NTPClient c(u,"europe.pool.ntp.org",3600,60000);void setup(){link();c.begin();}void loop(){c.update();Serial.println(c.getFormattedTime()+" "+String(c.getDay()));delay(1000);}',{net:{date:'2026-03-20T22:59'}})
  advance(4500);assert.match(said(),/23:59:0\d 5/)
  start(link+'#include <WiFiUdp.h>\nWiFiUDP u;byte p[48];void setup(){link();u.begin(2390);memset(p,0,48);p[0]=0b11100011;u.beginPacket("time.nist.gov",123);u.write(p,48);u.endPacket();delay(500);if(u.parsePacket()){u.read(p,48);unsigned long h=word(p[40],p[41]),l=word(p[42],p[43]);Serial.println((h<<16|l)-2208988800UL);}}void loop(){}',{net:{date:'2026-03-20T13:30'}})
  advance(3000);assert(Math.abs(+lines()[0]-Date.parse('2026-03-20T13:30Z')/1000)<4)
 })
 await group('Heure en MicroPython : ntptime, RTC, dates depuis 2000',()=>{
  start(`import network,time,ntptime,machine
print(time.localtime()[:3],time.time())
w=network.WLAN(network.STA_IF);w.active(True)
try:
    ntptime.settime()
except OSError as e:
    print(e)
w.connect('Wokwi-GUEST','')
while not w.isconnected(): time.sleep_ms(50)
ntptime.host='fr.pool.ntp.org'
ntptime.settime()
print(time.localtime()[:5],machine.RTC().datetime()[:5])
print(time.mktime((2026,7,14,12,0,0,0,0)))
machine.RTC().datetime((2027,1,1,0,8,30,0,0));time.sleep(2);print('%02d:%02d:%02d'%time.localtime()[3:6])
`,{python:true,net:{date:'2026-03-20T13:30'}})
  advance(9000);assert.deepEqual(lines(),['(2000, 1, 1) 0','-202','(2026, 3, 20, 13, 30) (2026, 3, 20, 4, 13)','837345600','08:30:02'])
 })
 await group('ArduinoJson : lire, valeurs absentes, types, erreurs',()=>{
  start(`#include <ArduinoJson.h>
void setup(){char json[]="{\\"sensor\\":\\"gps\\",\\"time\\":1351824120,\\"data\\":[48.75608,2.302038],\\"ok\\":false,\\"n\\":null,\\"num\\":\\"12\\"}";
JsonDocument doc;DeserializationError error=deserializeJson(doc,json);if(error)return;
const char* s=doc["sensor"];long t=doc["time"];double lat=doc["data"][0];Serial.println(s);Serial.println(t);Serial.println(lat,5);
Serial.println(doc["ok"]?"oui":"non");Serial.println(doc["n"].isNull());Serial.println(doc["absent"]["x"]|42);const char* d=doc["absent"]|"defaut";Serial.println(d);
const char* rien=doc["absent"];Serial.println(rien==nullptr);Serial.println(doc["num"].as<int>()+1);Serial.println(doc["sensor"]=="gps");Serial.println(doc["data"].size());
Serial.println(String(doc["time"].is<int>())+doc["time"].is<const char*>()+doc["ok"].is<bool>()+doc["data"].is<JsonArray>()+doc["data"][0].is<int>());
StaticJsonDocument<200> e;Serial.println(deserializeJson(e,"").c_str());Serial.println(deserializeJson(e,"{\\"a\\":").c_str());Serial.println(deserializeJson(e,"<html>").c_str());Serial.println(deserializeJson(e,"[[[[[[[[[[[1]]]]]]]]]]]").c_str());
if(deserializeJson(e,"[1,2")==DeserializationError::IncompleteInput)Serial.println("coupe");
JsonDocument f;f["list"][0]["t"]=true;deserializeJson(e,"{\\"cod\\":200,\\"list\\":[{\\"t\\":1,\\"h\\":2},{\\"t\\":3}]}",DeserializationOption::Filter(f));serializeJson(e,Serial);}
void loop(){}`)
  advance(200);assert.deepEqual(lines(),['gps','1351824120','48.75608','non','1','42','defaut','1','13','1','2','10110','EmptyInput','IncompleteInput','InvalidInput','TooDeep','coupe','{"list":[{"t":1},{"t":3}]}'])
 })
 await group('ArduinoJson : construire, parcourir, écrire',()=>{
  start(`#include <ArduinoJson.h>
void ajoute(JsonDocument& d){d["ajout"]=true;}
void show(JsonObject o){for(JsonPair p:o){Serial.print(p.key().c_str());Serial.print(':');Serial.println(p.value().as<String>());}}
void setup(){DynamicJsonDocument doc(1024);doc["t"]=21.1f;doc["entier"]=21.0;doc["cfg"]["nom"]="a\\"b";doc["cfg"]["l"][2]=7;JsonArray a=doc["liste"].to<JsonArray>();a.add(1);a.add("deux");JsonObject o=a.add<JsonObject>();o["id"]=3;JsonArray v=doc.createNestedArray("vieux");v.add(false);ajoute(doc);
serializeJson(doc,Serial);Serial.println();show(doc["cfg"]);int somme=0;for(JsonVariant x:a)somme+=x.as<int>();Serial.println(somme);
String s="vieux texte";size_t n=serializeJson(doc,s);Serial.println(n==s.length()&&n==measureJson(doc));char b[16];serializeJson(o,b);Serial.println(b);
JsonDocument copie=doc;copie["t"]=0;Serial.println(doc["t"].as<float>());doc.remove("cfg");doc["n"]=doc["entier"].as<int>()+1;Serial.println(doc["n"].as<int>());doc.clear();serializeJson(doc,Serial);Serial.println();
doc["g"]=123456789.123;doc["p"]=0.0000012;doc["neg"]=-0.5;doc["nul"]=nullptr;serializeJsonPretty(doc,Serial);}
void loop(){}`)
  advance(200);assert.deepEqual(lines(),['{"t":21.1,"entier":21,"cfg":{"nom":"a\\"b","l":[null,null,7]},"liste":[1,"deux",{"id":3}],"vieux":[false],"ajout":true}','nom:a"b','l:[null,null,7]','1','1','{"id":3}','21.10','22','null','{','  "g": 1.234567891e8,','  "p": 1.2e-6,','  "neg": -0.5,','  "nul": null','}'])
  assert.throws(()=>{start('#include <ArduinoJson.h>\nJsonDocument d;void setup(){d["n"]+=1;}void loop(){}');advance(50)},/as<int>\(\) \+ 1/)
 })
 await group('ArduinoJson sur une réponse HTTP et sur le port série',()=>{
  start(link+'#include <HTTPClient.h>\n#include <ArduinoJson.h>\nvoid setup(){link();HTTPClient h;h.begin("http://atelier.test/temperature");h.GET();JsonDocument d;deserializeJson(d,h.getStream());Serial.println(d["temperature"].as<float>());h.end();}void loop(){if(Serial.available()){JsonDocument d;if(!deserializeJson(d,Serial))Serial.println(d["cmd"].as<const char*>());}delay(10);}')
  advance(4000);assert.deepEqual(lines(),['21.50']);vm.rx+='{"cmd":"allume"}\n';advance(100);assert.equal(lines()[1],'allume')
 })
 const page=`#include <ESPAsyncWebServer.h>
AsyncWebServer server(80);AsyncWebSocket ws("/ws");AsyncEventSource events("/events");bool lampe=false;int n=0;
const char index_html[] PROGMEM = R"rawliteral(<!DOCTYPE html>
<style>
#lampe{color:red}
</style>
<p id="lampe">Lampe : %ETAT%</p>)rawliteral";
String processor(const String& var){if(var=="ETAT")return lampe?"allumée":"éteinte";return String();}
void onEvent(AsyncWebSocket *server,AsyncWebSocketClient *client,AwsEventType type,void *arg,uint8_t *data,size_t len){
 if(type==WS_EVT_CONNECT){Serial.printf("client %u de %s\\n",client->id(),client->remoteIP().toString().c_str());client->text("bonjour");}
 else if(type==WS_EVT_DISCONNECT)Serial.printf("parti %u\\n",client->id());
 else if(type==WS_EVT_DATA){AwsFrameInfo *info=(AwsFrameInfo*)arg;if(info->final&&info->index==0&&info->len==len&&info->opcode==WS_TEXT){data[len]=0;if(strcmp((char*)data,"bascule")==0){lampe=!lampe;ws.textAll(String(lampe));}}}
}
`
 await group('Serveur asynchrone : routes, page à trous, paramètres, corps, 404',()=>{
  start(link+page+`void toggle(AsyncWebServerRequest *request){lampe=!lampe;request->redirect("/");}
void setup(){link();
server.on("/",HTTP_GET,[](AsyncWebServerRequest *request){request->send_P(200,"text/html",index_html,processor);});
server.on("/bascule",HTTP_GET|HTTP_POST,toggle);
server.on("/regle",HTTP_GET,[](AsyncWebServerRequest *request){String v="rien";if(request->hasParam("v"))v=request->getParam("v")->value();AsyncWebServerResponse *r=request->beginResponse(200,"text/plain",v+" "+request->arg("w"));r->addHeader("X-Essai","1");request->send(r);});
server.on("/poste",HTTP_POST,[](AsyncWebServerRequest *request){request->send(200,"text/plain",request->getParam("nom",true)->value()+(request->method()==HTTP_POST));});
server.on("/json",HTTP_POST,[](AsyncWebServerRequest *request){request->send(200);},NULL,[](AsyncWebServerRequest *request,uint8_t *data,size_t len,size_t index,size_t total){Serial.write(data,len);Serial.println(total);});
server.on("/flux",HTTP_GET,[](AsyncWebServerRequest *request){AsyncResponseStream *r=request->beginResponseStream("text/plain");r->printf("n=%d",7);r->print(" fin");request->send(r);});
server.onNotFound([](AsyncWebServerRequest *request){request->send(404,"text/plain","Perdu : "+request->url());});
server.begin();}
void loop(){delay(1000);}`)
  advance(3000)
  let v=visit('/');assert.equal(v.status,200,v.error);assert.match(v.body,/<p id="lampe">Lampe : éteinte<\/p>/);assert.match(v.body,/\n#lampe\{color:red\}\n/)
  v=visit('/bascule');assert.equal(v.status,302);assert.match(visit('/').body,/allumée/);assert.equal(visit('/bascule',{method:'POST',body:'a=1'}).status,302)
  v=visit('/regle?v=12&w=a%20b');assert.equal(v.body,'12 a b');assert(v.headers.some(h=>h[0]==='X-Essai'))
  assert.equal(visit('/poste',{method:'POST',body:'nom=Lina'}).body,'Lina1')
  assert.equal(visit('/flux').body,'n=7 fin');v=visit('/rien');assert.deepEqual([v.status,v.body],[404,'Perdu : /rien'])
  // La demande est servie pendant delay(1000), sans attendre la fin de loop().
  assert(visit('/flux').ms<200)
 })
 await group('WebSocket du serveur asynchrone : une autre carte et le studio',()=>{
  const client='#include <WiFi.h>\n#include <WebSocketsClient.h>\nWebSocketsClient c;void vu(WStype_t type,uint8_t *payload,size_t length){switch(type){case WStype_CONNECTED:Serial.println("lie");c.sendTXT("bascule");break;case WStype_TEXT:Serial.printf("recu %s\\n",payload);break;case WStype_DISCONNECTED:Serial.println("coupe");break;}}void setup(){WiFi.begin("Wokwi-GUEST","",6);while(WiFi.status()!=WL_CONNECTED)delay(50);delay(3000);c.begin("salon.local",80,"/ws");c.onEvent(vu);c.setReconnectInterval(2000);}void loop(){c.loop();delay(5);}'
  start(link+'#include <ESPmDNS.h>\n'+page+'void setup(){link();MDNS.begin("salon");ws.onEvent(onEvent);server.addHandler(&ws);server.addHandler(&events);events.onConnect([](AsyncEventSourceClient *client){client->send("salut",NULL,millis(),1000);});server.begin();}void loop(){ws.cleanupClients();events.send(String(n++).c_str(),"compte",millis());delay(1000);}',{others:[client]})
  advance(9000);const other=others[0].run
  assert.deepEqual(lines(other),['lie','recu bonjour','recu 1']);assert.match(said(),/client 1 de (?:\d+\.){3}\d+/)
  const s=netSocket(io.lan,'A',80,'/ws',vm.now);advance(1000);assert.equal(s.state,'open');s.send('bascule');advance(1000)
  assert.deepEqual(s.log.map(m=>m.text),['bonjour','bascule','0']);assert.equal(lines(other).at(-1),'recu 0');s.close();advance(500);assert.match(said(),/parti 2/)
  const bad=netSocket(io.lan,'A',80,'/rien',vm.now);advance(1000);assert.match(bad.error,/404/)
  const flux=visit('/events',{},4000);assert.equal(flux.type,'text/event-stream');assert.match(flux.body,/retry: 1000\r\nid: \d+\r\ndata: salut\r\n\r\n/);assert.match(flux.body,/event: compte\r\ndata: \d+/)
 })
 await group('WebSocketsServer sur son port, et service d’écho',()=>{
  start(link+'#include <WebSocketsServer.h>\nWebSocketsServer s=WebSocketsServer(81);void vu(uint8_t num,WStype_t type,uint8_t *payload,size_t length){if(type==WStype_CONNECTED){Serial.println("client "+s.remoteIP(num).toString());s.sendTXT(num,"pret");}if(type==WStype_TEXT){Serial.printf("[%u] %s\\n",num,payload);s.broadcastTXT(payload,length);}if(type==WStype_DISCONNECTED)Serial.println("fin");}void setup(){link();s.begin();s.onEvent(vu);}void loop(){s.loop();}')
  advance(2500);const v=netSocket(io.lan,'A',81,'/',vm.now);advance(600);v.send('été');advance(600);v.close();advance(600)
  assert.deepEqual(v.log.filter(m=>!m.out).map(m=>m.text),['pret','été']);assert.match(said(),/\[0\] été[\s\S]*fin/)
  start(link+'#include <WebSocketsClient.h>\nWebSocketsClient c;void vu(WStype_t t,uint8_t *p,size_t n){if(t==WStype_CONNECTED)c.sendTXT("echo ?");if(t==WStype_TEXT)Serial.println((char*)p);}void setup(){link();c.begin("atelier.test",80,"/echo");c.onEvent(vu);}void loop(){c.loop();}')
  advance(4000);assert.deepEqual(lines(),['echo ?'])
 })
 await group('Texte brut R"( )" : lignes conservées, dièses et guillemets intacts',()=>{
  const text='const char p[]=R"x(a "b" \\n\n#define Z 1\n)x";\nint k=5;'
  const out=cppPreprocess(text);assert.equal(out.split('\n').length,text.split('\n').length);assert.equal(out.split('\n')[3],'int k=5;')
  assert.equal(cppPreprocess(text,{},true).length,text.length)
  start('const char p[] PROGMEM=R"(a "b" \\n\n#define Z 1)";void setup(){Serial.print(p);}void loop(){}');advance(50);assert.equal(said(),'a "b" \\n\n#define Z 1')
 })
 await group('Exemples de la galerie : liaison série, page instantanée, horloge',()=>{
  const open=(id,py,date)=>{const d=validateProject(JSON.parse(JSON.stringify(netExamples.find(e=>e.id===id).make())));({parts,wires,files}=d);lab=d.lab||{};if(date)lab.net={...cleanNet({date})};activeFile=py?'main.py':'sketch.ino';code.value=files[activeFile];vm=null;pressed=new Set();prepareRun()},lit=id=>(io.lights()[id]||0)>.05
  open('net-serie');advance(300);pressed.add('B');advance(400);assert(lit('D')&&lit('D2'),said());assert.match(said(),/B répond : allumée/);assert.match(said(others[0].run),/Reçu : LED 1/);pressed.clear();advance(400);assert(!lit('D')&&!lit('D2'))
  open('net-page');advance(3000);let v=visit('/');assert.match(v.body,/Elle est <b id="etat">éteinte<\/b>/);const s=netSocket(io.lan,'cpu',80,'/ws',vm.now);advance(600);s.send('{"lampe":true}');advance(600);assert(lit('D'));assert.match(s.log.at(-1).text,/^\{"lampe":true,"depuis":\d+\}$/);s.send('{lampe');advance(600);assert.match(s.log.at(-1).text,/illisible/)
  pressed.add('B');advance(300);assert(!lit('D'));assert.match(s.log.at(-1).text,/"lampe":false/);v=visit('/bascule');assert.equal(v.status,302);assert(lit('D'))
  open('net-heure',false,'2026-07-14T10:00');advance(6000);assert.match(said(),/12:00:0\d/);const shown=()=>JSON.stringify([vm.screenLines,vm.screen]);assert.match(shown(),/14\/07\/2026/)
  for(const [date,h] of [['2026-07-14T10:00',12],['2026-03-29T00:59',1],['2026-03-29T01:00',3],['2026-10-25T00:59',2],['2026-10-25T01:00',2],['2026-12-22T10:00',11]]){open('net-heure',true,date);advance(4000);assert.equal(+lines()[0].slice(0,2),h,date+' '+lines()[0])}
 })
 console.log(count+' groupes vérifiés')
}
