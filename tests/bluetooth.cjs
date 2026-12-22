// Exécuter avec node tests/bluetooth.cjs. Bluetooth LE simulé : annonces, recherche, services, notifications, téléphone et MicroPython.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
files.push('library-index','libraries','net-examples','ble-examples')
const source=files.map(name=>readFileSync(join(root,'js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{},traceTick=()=>{};("+checks.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout,structuredClone,performance,TextEncoder}).catch(e=>{console.error(e);process.exit(1)})

async function checks(){
 let count=0
 const group=async(name,fn)=>{await fn();count++;console.log('·',name)}
 function start(sketch,{others=[],board='esp',python=false,types=[],ble}={}){
  parts=[{id:'A',type:board,x:0,y:0,rot:0,active:true},...others.map((source,i)=>({id:'BCD'[i],type:types[i]||'c3',x:400*(i+1),y:0,rot:0,enabled:true,source,...(python?{python:true}:{})}))]
  wires=[];lab=ble?{net:cleanNet({ble})}:{}
  files=python?{'main.py':sketch,'sketch.ino':''}:{'sketch.ino':sketch,'main.py':''};activeFile=python?'main.py':'sketch.ino';code.value=sketch
  vm=null;pressed=new Set();prepareRun()
 }
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(Math.min(end,vm.now+50),false)}
 const lit=id=>(io.lights()[id]||0)>.05
 const said=(m=vm)=>m.log.map(e=>e.text).join(''),lines=(m=vm)=>said(m).trim().split(/\r?\n/)

 const server=`#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#define SERVICE "7b1c0001-5a3e-4c1d-9f20-8d5a0c1e0001"
#define MESURE  "7b1c0002-5a3e-4c1d-9f20-8d5a0c1e0001"
#define ORDRE   "7b1c0003-5a3e-4c1d-9f20-8d5a0c1e0001"
BLEServer *serveur=nullptr;BLECharacteristic *mesure=nullptr,*ordre=nullptr;bool relie=false;
class Liaison: public BLEServerCallbacks{
  void onConnect(BLEServer *s){relie=true;Serial.println("relie");}
  void onDisconnect(BLEServer *s){relie=false;Serial.println("parti");BLEDevice::startAdvertising();}
};
class Ordres: public BLECharacteristicCallbacks{
  void onWrite(BLECharacteristic *c){String v=c->getValue();Serial.print("ordre ");Serial.println(v);}
};
int n=0;
void setup(){
  Serial.begin(115200);
  BLEDevice::init("Station");
  serveur=BLEDevice::createServer();serveur->setCallbacks(new Liaison());
  BLEService *service=serveur->createService(SERVICE);
  mesure=service->createCharacteristic(MESURE,BLECharacteristic::PROPERTY_READ|BLECharacteristic::PROPERTY_NOTIFY);
  mesure->addDescriptor(new BLE2902());mesure->setValue("0");
  ordre=service->createCharacteristic(ORDRE,BLECharacteristic::PROPERTY_WRITE);
  ordre->setCallbacks(new Ordres());
  service->start();
  BLEAdvertising *annonce=BLEDevice::getAdvertising();
  annonce->addServiceUUID(SERVICE);annonce->setScanResponse(true);
  BLEDevice::startAdvertising();
  Serial.println("pret");
}
void loop(){
  if(relie){n++;char texte[8];snprintf(texte,sizeof(texte),"%d",n);mesure->setValue(texte);mesure->notify();}
  delay(500);
}`
 const client=`#include "BLEDevice.h"
static BLEUUID serviceUUID("7b1c0001-5a3e-4c1d-9f20-8d5a0c1e0001");
static BLEUUID mesureUUID("7b1c0002-5a3e-4c1d-9f20-8d5a0c1e0001");
static BLEUUID ordreUUID("7b1c0003-5a3e-4c1d-9f20-8d5a0c1e0001");
static bool aRelier=false,relie=false;static BLEAdvertisedDevice *trouve;static BLERemoteCharacteristic *mesure;
static void recu(BLERemoteCharacteristic *c,uint8_t *d,size_t n,bool notif){Serial.print("recu ");Serial.write(d,n);Serial.println();}
class Client: public BLEClientCallbacks{void onConnect(BLEClient *c){Serial.println("client relie");}void onDisconnect(BLEClient *c){relie=false;Serial.println("client parti");}};
class Vus: public BLEAdvertisedDeviceCallbacks{
  void onResult(BLEAdvertisedDevice d){
    Serial.println(d.toString().c_str());
    if(d.haveServiceUUID()&&d.isAdvertisingService(serviceUUID)){BLEDevice::getScan()->stop();trouve=new BLEAdvertisedDevice(d);aRelier=true;}
  }
};
BLEClient *client;
bool relier(){
  client=BLEDevice::createClient();client->setClientCallbacks(new Client());
  if(!client->connect(trouve))return false;
  client->setMTU(517);
  BLERemoteService *s=client->getService(serviceUUID);if(s==nullptr){client->disconnect();return false;}
  mesure=s->getCharacteristic(mesureUUID);if(mesure==nullptr)return false;
  if(mesure->canRead())Serial.println("lu "+mesure->readValue());
  if(mesure->canNotify())mesure->registerForNotify(recu);
  BLERemoteCharacteristic *o=s->getCharacteristic(ordreUUID);String t="allume";o->writeValue(t.c_str(),t.length());
  return true;
}
void setup(){
  Serial.begin(115200);BLEDevice::init("");
  BLEScan *r=BLEDevice::getScan();r->setAdvertisedDeviceCallbacks(new Vus());r->setInterval(1349);r->setWindow(449);r->setActiveScan(true);r->start(5,false);
  Serial.println("fin de recherche");
}
void loop(){
  if(aRelier){relie=relier();aRelier=false;Serial.println(relie?"ok":"echec");}
  delay(200);
}`

 await group('Serveur et client sur deux ESP32 : recherche, liaison, lecture, écriture, notifications',()=>{
  start(server,{others:[client]});advance(9000)
  const a=lines(),b=lines(others[0].run)
  assert.deepEqual(a.slice(0,3),['pret','relie','ordre allume'])
  assert(b[0].startsWith('Name: Station, Address: 02:4a:5a:00:00:'),b[0]);assert(b[0].includes(', serviceUUID: 7b1c0001-5a3e-4c1d-9f20-8d5a0c1e0001, rssi: -'),b[0])
  assert.equal(b[1],'fin de recherche');assert.equal(b[2],'client relie');assert(/^lu \d+$/.test(b[3]),b[3]);assert.equal(b[4],'ok')
  const got=b.filter(x=>x.startsWith('recu ')).map(x=>+x.slice(5));assert(got.length>8,b.join('|'));assert(got.every((v,k)=>!k||v===got[k-1]+1),got.join(' '))
  const log=io.lan.journal.filter(e=>e.proto==='Bluetooth').map(e=>e.what);assert(log.includes('Annonce « Station »')&&log.includes('Connexion')&&log.some(w=>w.startsWith('Abonnement')))
 })
 await group('Deuxième connexion : après une coupure, le serveur doit reprendre son annonce',()=>{
  const cut=client.replace('delay(200);\n}','delay(200);if(relie&&millis()>5000&&millis()<5300)client->disconnect();if(!relie&&millis()>7000&&millis()<7300){relie=relier();Serial.println(relie?"de retour":"perdu");}}')
  start(server,{others:[cut]});advance(16000)
  assert(said(others[0].run).includes('de retour'),said(others[0].run));assert.equal(lines().filter(x=>x==='relie').length,2);assert(lines().includes('parti'))
  start(server.replace('BLEDevice::startAdvertising();}\n};','}\n};'),{others:[cut]});advance(45000)
  assert(said(others[0].run).includes('perdu'),said(others[0].run))
 })
 await group('Types : nombres, structures, UUID courts, valeurs en octets',()=>{
  start(`#include <BLEDevice.h>
struct Mesures{uint8_t etat;float temperature;uint16_t lux;};
class Lire: public BLECharacteristicCallbacks{void onRead(BLECharacteristic *c){Serial.println("on me lit");c->setValue("frais");}
 void onNotify(BLECharacteristic *c){Serial.println("avertir");}void onStatus(BLECharacteristic *c,Status s,uint32_t code){Serial.printf("etat %d %d\\n",s,s==BLECharacteristicCallbacks::Status::ERROR_NO_CLIENT);}};
void show(BLECharacteristic *c){uint8_t *d=c->getData();for(size_t i=0;i<c->getLength();i++)Serial.printf("%02X ",d[i]);Serial.println();}
void setup(){
 Serial.println(BLEDevice::init("Une carte au nom bien trop long pour tenir"));
 BLEServer *s=BLEDevice::createServer();BLEService *v=s->createService(BLEUUID((uint16_t)0x181A));
 BLECharacteristic *c=v->createCharacteristic(BLEUUID("2A6E"),BLECharacteristic::PROPERTY_READ|BLECharacteristic::PROPERTY_NOTIFY);
 c->setCallbacks(new Lire());
 int16_t t=-1234;c->setValue((uint8_t*)&t,2);show(c);
 uint32_t big=305419896;c->setValue(big);show(c);
 float f=21.5;c->setValue(f);show(c);
 Mesures m={1,-2.5,1000};c->setValue((uint8_t*)&m,sizeof(m));show(c);
 Mesures r;memcpy(&r,c->getData(),sizeof(r));Serial.printf("%d %.1f %d\\n",r.etat,r.temperature,r.lux);
 float g;c->setValue(f);memcpy(&g,c->getData(),4);Serial.println(g);Serial.println(*(float*)c->getData());
 uint8_t paquet[4]={0x10,0x27,0,0};c->setValue(paquet,2);Serial.println(*(uint16_t*)c->getData());
 std::string texte="ok";c->setValue(texte);show(c);
 v->start();
 Serial.println(BLEUUID("180F").toString());Serial.println(BLEUUID((uint16_t)0x180F)==BLEUUID("0000180f-0000-1000-8000-00805f9b34fb"));Serial.println(BLEUUID("180F").equals(BLEUUID("180A")));
 Serial.println(c->getUUID().toString().c_str());
 c->notify();
 s->getAdvertising()->start();
 Serial.println(BLEDevice::getAddress().toString());
}
void loop(){delay(1000);}`)
  advance(2000);assert.deepEqual(lines().map(x=>x.trim()),['1','2E FB','78 56 34 12','00 00 AC 41','01 00 00 00 00 00 20 C0 E8 03 00 00','1 -2.5 1000','21.50','21.50','10000','6F 6B','0000180f-0000-1000-8000-00805f9b34fb','1','0','00002a6e-0000-1000-8000-00805f9b34fb','avertir','etat 5 1','02:4a:5a:00:00:03'])
  const notes=[...io.lan.ble.nodes.get('A').notes].join(' ');assert(/BLE2902/.test(notes));assert(/coupé/.test(notes),notes)
 })
 await group('MicroPython : capteur sur ESP32, lecteur sur Pico W',()=>{
  const capteur=`import bluetooth, struct, time
from micropython import const
_CONNECTE = const(1)
_PARTI = const(2)
_ECRIT = const(3)
SERVICE = bluetooth.UUID(0x181A)
TEMPERATURE = (bluetooth.UUID(0x2A6E), bluetooth.FLAG_READ | bluetooth.FLAG_NOTIFY)
ORDRE = (bluetooth.UUID("7b1c0003-5a3e-4c1d-9f20-8d5a0c1e0001"), bluetooth.FLAG_WRITE)
ble = bluetooth.BLE()
ble.active(True)
liens = set()
def annoncer():
    nom = b"Serre"
    ble.gap_advertise(100000, adv_data=b"\\x02\\x01\\x06" + bytes((len(nom) + 1, 9)) + nom + b"\\x03\\x03" + bytes(SERVICE))
def evenement(numero, donnees):
    if numero == _CONNECTE:
        lien, genre, adresse = donnees
        liens.add(lien)
        print("relie", len(bytes(adresse)))
    elif numero == _PARTI:
        liens.discard(donnees[0])
        print("parti")
        annoncer()
    elif numero == _ECRIT:
        print("ordre", ble.gatts_read(donnees[1]))
ble.irq(evenement)
((mesure, ordre),) = ble.gatts_register_services(((SERVICE, (TEMPERATURE, ORDRE)),))
ble.gatts_write(mesure, struct.pack("<h", 2150))
annoncer()
print(SERVICE, ble.config("mac")[0])
t = 2150
while True:
    time.sleep_ms(500)
    t += 10
    ble.gatts_write(mesure, struct.pack("<h", t))
    for lien in liens:
        ble.gatts_notify(lien, mesure)
`
  const lecteur=`import bluetooth, struct, time
ble = bluetooth.BLE()
ble.active(True)
cible = None
etat = {}
def evenement(n, d):
    global cible
    if n == 5:
        genre, adresse, sorte, force, annonce = d
        if b"Serre" in bytes(annonce) and cible is None:
            cible = (genre, bytes(adresse))
            ble.gap_scan(None)
    elif n == 6:
        print("fin")
        if cible:
            ble.gap_connect(*cible)
    elif n == 7:
        etat["lien"] = d[0]
        ble.gattc_discover_services(d[0], bluetooth.UUID(0x181A))
    elif n == 9:
        etat["zone"] = (d[1], d[2])
        print("service", d[3])
    elif n == 10:
        ble.gattc_discover_characteristics(d[0], *etat["zone"])
    elif n == 11:
        if d[4] == bluetooth.UUID(0x2A6E):
            etat["mesure"] = d[2]
        else:
            etat["ordre"] = d[2]
    elif n == 12:
        ble.gattc_read(d[0], etat["mesure"])
    elif n == 15:
        print("lu", struct.unpack("<h", d[2])[0] / 100)
        ble.gattc_write(d[0], etat["ordre"], b"arrose la serre du fond", 1)
    elif n == 17:
        print("ecrit", d[2])
    elif n == 18:
        etat["dernier"] = struct.unpack("<h", d[2])[0]
        print("recu", etat["dernier"])
    elif n == 8:
        print("perdu")
ble.irq(evenement)
ble.gap_scan(5000, 30000, 30000)
while True:
    time.sleep_ms(100)
    if etat.get("dernier", 0) > 2300:
        ble.gap_disconnect(etat["lien"])
        etat["dernier"] = 0
`
  start(capteur,{python:true,others:[lecteur],types:['picow']});advance(12000)
  assert.deepEqual(lines(),['UUID(0x181a) 0','relie 6',"ordre b'arrose la serre du f'",'parti'])
  const b=lines(others[0].run);assert.deepEqual(b.slice(0,3),['fin','service UUID(0x181a)','lu 21.5']);assert(b.includes('ecrit 0'));assert.equal(b.at(-2),'recu 2310');assert.equal(b.at(-1),'perdu')
  assert([...io.lan.ble.nodes.get('A').notes].some(n=>/20 octets/.test(n)))
 })
 await group('Téléphone virtuel : recherche, lecture, écriture, abonnement, éloignement',()=>{
  start(server);advance(300)
  const lan=io.lan,p=phoneOf(lan);phoneScan(lan,vm.now);advance(400)
  const seen=[...p.found.values()];assert.equal(seen.length,1);assert.equal(seen[0].name,'Station');assert(seen[0].count>4&&seen[0].rssi<-40)
  phoneConnect(lan,seen[0].mac,vm.now);advance(800);assert(p.link?.up);assert.equal(p.node.scan,null)
  assert.equal(p.services.length,1);const [m,o]=p.services[0].chars
  phoneRead(lan,m.handle,vm.now);advance(200);assert(/^\d$/.test(bleText(m.value)))
  phoneRead(lan,o.handle,vm.now);advance(200);assert(/lecture interdite/.test(o.error))
  phoneWrite(lan,o.handle,phoneBytes('été'),vm.now);advance(200);assert(lines().includes('ordre été'),said());assert.equal(o.sent,'Reçu par la carte.')
  phoneFollow(lan,m.handle,vm.now);advance(2200);assert(m.count>=3);assert.equal(m.follow,1)
  // Trois secondes loin : la liaison tient. Six secondes : elle est perdue des deux côtés.
  bleFar(lan,p.node,true,vm.now);advance(3000);bleFar(lan,p.node,false,vm.now);advance(500);assert(p.link?.up)
  bleFar(lan,p.node,true,vm.now);advance(6000);assert.equal(p.link,null);assert(/4 s/.test(p.said));assert.equal(lines().at(-1),'parti')
  bleFar(lan,p.node,false,vm.now);phoneScan(lan,vm.now);advance(300);assert.equal(p.found.size,1)
  assert.throws(()=>phoneBytes('1G',true),/hexadécimal/);assert.equal(phoneBytes('01 0xFF',true).join(),'1,255')
 })
 await group('Objets voisins : un programme client seul trouve à qui parler',()=>{
  const seek=`#include <BLEDevice.h>
void notif(BLERemoteCharacteristic *c,uint8_t *d,size_t n,bool k){Serial.printf("coeur %d\\n",d[1]);}
void setup(){
 BLEDevice::init("");BLEScan *r=BLEDevice::getScan();r->setActiveScan(true);
 BLEScanResults *vus=r->start(2);Serial.println(vus->getCount());
 for(int i=0;i<vus->getCount();i++){
  BLEAdvertisedDevice d=vus->getDevice(i);Serial.println(d.getName());
  if(d.haveManufacturerData()){String m=d.getManufacturerData();Serial.printf("fabricant %d octets, compteur %d\\n",m.length(),(uint8_t)m[2]);}
  if(d.isAdvertisingService(BLEUUID((uint16_t)0x180D))){
   BLEClient *c=BLEDevice::createClient();Serial.println(c->connect(&d));Serial.println(c->getMTU());
   BLERemoteCharacteristic *b=c->getService("180F")->getCharacteristic("2A19");Serial.printf("batterie %d\\n",b->readUInt8());
   Serial.println(c->getService("1234")==nullptr);
   c->getService("180D")->getCharacteristic("2A37")->registerForNotify(notif);
  }
 }
 r->clearResults();
}
void loop(){delay(100);}`
  start(seek,{board:'s3',ble:['coeur','thermo','lampe','balise','inconnu']});assert.equal(lab.net.ble.length,4);advance(8000)
  const a=lines();assert.deepEqual(a.slice(0,9),['4','Ceinture cardio','1','64','batterie 88','1','Thermo salon','Lampe bureau','Balise porte']);assert.equal(a[9],'fabricant 4 octets, compteur 1');assert(a.filter(x=>/^coeur \d\d$/.test(x)).length>=4,said())
 })
 await group('Erreurs expliquées : carte sans Bluetooth, oublis, attente au mauvais endroit, anciennes écritures',()=>{
  const fails=(sketch,re,more={},ms=1500)=>{let e;try{start(sketch,more);advance(ms)}catch(x){e=x}assert(e,'aucune erreur pour '+re);assert(re.test(e.message),e.message);return e}
  const empty='void loop(){delay(10);}'
  fails('#include <BLEDevice.h>\nvoid setup(){BLEDevice::init("x");}'+empty,/n’a pas de Bluetooth LE/,{board:'s2'})
  fails('#include <BLEDevice.h>\nvoid setup(){BLEDevice::init("x");}'+empty,/MicroPython/,{board:'picow'})
  fails('#include <BLEDevice.h>\nvoid setup(){BLEDevice::createServer();}'+empty,/BLEDevice::init/)
  fails(client.replace('trouve=new BLEAdvertisedDevice(d);aRelier=true;','trouve=new BLEAdvertisedDevice(d);relier();').replace('bool relier(){','bool relier();BLEClient *autre;\nbool relier(){').replace('static bool aRelier','bool relier();static bool aRelier'),/bloque la vraie carte/,{others:[server]},4000)
  const old=fails('#include <BLEDevice.h>\nBLECharacteristic *c;\nvoid setup(){BLEDevice::init("x");\n std::string v = c->getValue();}'+empty,/String/);assert.equal(old.line,4)
  fails('#include <BLEDevice.h>\nvoid setup(){BLEDevice::init("x");\n BLEScanResults r = BLEDevice::getScan()->start(2,false);}'+empty,/BLEScanResults \*/)
  fails('#include <BLEDevice.h>\nvoid setup(){BLEDevice::init("x");BLEUUID u("18Z");}'+empty,/UUID/)
  fails('#include <BluetoothSerial.h>\nBluetoothSerial bt;void setup(){bt.begin("x");}'+empty,/BLEDevice\.h/,{board:'s3'})
  fails('import bluetooth\nble = bluetooth.BLE()\nble.gap_advertise(100000)\n',/active\(True\)/,{python:true})
  fails('import bluetooth\nble = bluetooth.BLE()\nble.active(True)\nble.gap_advertise(100000, b"x" * 40)\n',/31 octets/,{python:true})
  fails('import bluetooth\nble = bluetooth.BLE()\nble.active(True)\n',/n’a pas de Bluetooth/,{python:true,board:'pico'})
 })
 await group('Recherche sans attendre, annonce longue, réponse demandée ou non',()=>{
  const seek=mode=>`#include <BLEDevice.h>
class Vus: public BLEAdvertisedDeviceCallbacks{void onResult(BLEAdvertisedDevice d){Serial.printf("[%s]\\n",d.getName().c_str());}};
void fini(BLEScanResults r){Serial.printf("fini %d\\n",r.getCount());}
void setup(){BLEDevice::init("");BLEScan *s=BLEDevice::getScan();s->setAdvertisedDeviceCallbacks(new Vus());s->setActiveScan(${mode});s->start(1,fini,false);Serial.println("la suite");}
void loop(){delay(100);}`
  const far=server.replace('"Station"','"Station du jardin"') // Ce nom ne tient plus à côté d'un UUID de 128 bits.
  start(seek('true'),{others:[far]});advance(2500);assert.deepEqual(lines(),['la suite','[Station du jardin]','fini 1'])
  start(seek('false'),{others:[far]});advance(2500);assert.deepEqual(lines(),['la suite','[]','fini 1'])
 })
 await group('Bluetooth classique : BluetoothSerial et le téléphone',()=>{
  start(`#include "BluetoothSerial.h"
BluetoothSerial SerialBT;
void etat(esp_spp_cb_event_t e,esp_spp_cb_param_t *p){if(e==ESP_SPP_SRV_OPEN_EVT)Serial.println("ouvert");if(e==ESP_SPP_CLOSE_EVT)Serial.println("ferme");}
void setup(){Serial.begin(115200);SerialBT.register_callback(etat);Serial.println(SerialBT.begin("Robot"));}
void loop(){if(SerialBT.available()){String s=SerialBT.readStringUntil('\\n');Serial.println("> "+s);SerialBT.println("vu "+s);SerialBT.write(65);}delay(20);}`)
  advance(500);const lan=io.lan;assert.equal(phoneCards(lan).length,1);assert.equal(phoneCards(lan)[0].name,'Robot')
  phonePair(lan,'A',vm.now);advance(100);phoneSay(lan,'avance\n',vm.now);advance(300)
  assert(lines().includes('ouvert')&&lines().includes('> avance'),said());assert.equal(phoneOf(lan).serial.lines.filter(x=>!x.mine).map(x=>x.text).join(''),'vu avance\r\nA')
  phoneUnpair(lan,vm.now);advance(100);assert.equal(lines().at(-1),'ferme')
 })
 await group('Exemples de la galerie : ils tournent en C++ et en MicroPython',()=>{
  const open=(id,py)=>{const d=validateProject(JSON.parse(JSON.stringify(bleExamples.find(e=>e.id===id).make())));({parts,wires,files}=d);lab=d.lab||{};activeFile=py?'main.py':'sketch.ino';code.value=files[activeFile];vm=null;pressed=new Set();prepareRun()}
  for(const py of [false,true]){
   open('ble-lampe',py);advance(600);const lan=io.lan,p=phoneOf(lan)
   phoneScan(lan,vm.now);advance(300);const f=[...p.found.values()][0];assert.equal(f.name,'Lampe atelier');phoneConnect(lan,f.mac,vm.now);advance(800)
   const [c]=p.services[0].chars;phoneFollow(lan,c.handle,vm.now);advance(200);assert.equal(c.follow,1,c.error)
   phoneWrite(lan,c.handle,utf8('1'),vm.now);advance(300);assert(said().includes('Lampe allumée'),said());assert(lit('D'));assert.equal(bleText(c.value),'1')
   pressed.add('B');advance(200);pressed.delete('B');advance(200);assert(said().includes('Lampe éteinte'));assert.equal(bleText(c.value),'0')
   phoneLeave(lan,vm.now);advance(300);assert(said().includes('Téléphone parti'));phoneScan(lan,vm.now);advance(300);assert.equal(p.found.size,1)
  }
  open('ble-deux');advance(5000);assert(said(others[0].run).includes('Reliée'),said(others[0].run))
  pressed.add('B');advance(300);assert(lit('D2'));pressed.delete('B');advance(300);assert(!lit('D2'));assert(said(others[0].run).includes('Bouton relâché'))
  open('ble-coeur');advance(7000);assert(lines().includes('Ceinture cardio'),said());assert(/^\d\d$/.test(lines().at(-1)),said())
 })
 console.log(count+' groupes : Bluetooth LE OK')
}
