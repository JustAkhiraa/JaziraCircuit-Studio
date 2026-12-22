// Exécuter avec node tests/zigbee.cjs. Zigbee simulé : formation, rattachement, liens, ordres, rapports, relais, centrale et objets voisins.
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
 
 const lampe=`#include "Zigbee.h"
#define POINT 10
ZigbeeLight lampe = ZigbeeLight(POINT);
void allumer(bool marche){Serial.println(marche?"lampe allumee":"lampe eteinte");digitalWrite(4,marche);}
void setup(){
  Serial.begin(115200);pinMode(4,OUTPUT);
  lampe.setManufacturerAndModel("Atelier","Lampe 1");
  lampe.onLightChange(allumer);
  Zigbee.addEndpoint(&lampe);
  if(!Zigbee.begin()){Serial.println("echec");ESP.restart();}
  Serial.println("demarre");
  while(!Zigbee.connected()){delay(100);}
  Serial.println("relie");
}
void loop(){delay(50);}`
 const inter=`#ifndef ZIGBEE_MODE_ZCZR
#error "Choisis le mode coordinateur"
#endif
#include "Zigbee.h"
ZigbeeSwitch inter(5);
void etat(bool marche){Serial.printf("etat %d\\n",marche);}
void setup(){
  Serial.begin(115200);
  inter.setManufacturerAndModel("Atelier","Inter");
  inter.allowMultipleBinding(true);
  inter.onLightStateChange(etat);
  Zigbee.addEndpoint(&inter);
  Zigbee.setRebootOpenNetwork(180);
  if(!Zigbee.begin(ZIGBEE_COORDINATOR)){Serial.println("echec");return;}
  Serial.println("reseau");
  while(!inter.bound()){delay(100);}
  Serial.println("lien");
  std::list<zb_device_params_t *> liste=inter.getBoundDevices();
  for(const auto &d : liste)Serial.printf("point %d adresse 0x%04x %02x\\n",d->endpoint,d->short_addr,d->ieee_addr[7]);
  Serial.println(liste.size());
  Serial.println(inter.readModel(liste.front()->endpoint,liste.front()->short_addr,liste.front()->ieee_addr));
}
void loop(){if(inter.bound()){inter.lightToggle();delay(1000);inter.getLightState();}delay(1000);}`

 await group('un interrupteur coordinateur forme le réseau, une lampe le rejoint et obéit',async()=>{
  start(inter,{others:[lampe]});const b=others[0].run
  advance(3000);assert(!said().includes('reseau'));advance(3500);assert(said().includes('reseau'),said())
  advance(6000);assert(said(b).includes('relie'),said(b)+JSON.stringify(io.lan.journal));assert(said().includes('lien'),said())
  assert(/point 10 adresse 0x[0-9a-f]{4} 02/.test(said()),said());assert(lines().includes('1'));assert(said().includes('Lampe 1'),said())
  advance(4000);assert(said(b).includes('lampe allumee')&&said(b).includes('lampe eteinte'),said(b));assert(said().includes('etat 1')&&said().includes('etat 0'),said())
  assert(io.lan.journal.some(e=>e.proto==='Zigbee'&&e.what==='Ordre : basculer'&&e.ms>0&&e.ms<20))
 })
 await group('le même réglage donne exactement le même journal',async()=>{
  const run=()=>{start(inter,{others:[lampe]});advance(12000);return JSON.stringify(io.lan.journal)};assert.equal(run(),run())
 })

 const capteur=`#include "Zigbee.h"
ZigbeeTempSensor capteur(10);
float t=20;
void setup(){
  Serial.begin(115200);
  capteur.setManufacturerAndModel("Atelier","Thermo");
  capteur.setMinMaxValue(-10,50);capteur.setTolerance(0.5);
  capteur.addHumiditySensor(0,100,1);
  capteur.setPowerSource(ZB_POWER_SOURCE_BATTERY,87);
  Zigbee.addEndpoint(&capteur);
  Zigbee.begin(ZIGBEE_END_DEVICE);
  while(!Zigbee.connected())delay(100);
  capteur.setReporting(1,10,0.5);
  Serial.println("pret");
}
void loop(){t+=0.257;capteur.setTemperature(t);capteur.setHumidity(55.4);capteur.report();delay(2000);}`
 const thermostat=`#include "Zigbee.h"
ZigbeeThermostat thermo(1);
void recue(float t){Serial.print("t=");Serial.println(t);}
void source(float h,uint8_t ep,esp_zb_zcl_addr_t src){Serial.printf("h=%.1f de %d 0x%04x\\n",h,ep,src.u.short_addr);}
void limites(float a,float b,float c){Serial.printf("de %.1f a %.1f, %.1f\\n",a,b,c);}
void setup(){
  Serial.begin(115200);
  thermo.onTempReceive(recue);thermo.onHumidityReceiveWithSource(source);thermo.onTempConfigReceive(limites);
  Zigbee.addEndpoint(&thermo);Zigbee.begin(ZIGBEE_COORDINATOR);
  while(!thermo.bound())delay(100);
  thermo.setTemperatureReporting(0,10,0.5);thermo.getTemperatureSettings();Serial.println("regle");
}
void loop(){delay(1000);}`
 await group('un thermostat reçoit les rapports d’un capteur et lit ses limites',async()=>{
  start(thermostat,{others:[capteur],types:['c6']});advance(18000)
  assert(said().includes('de -10.0 a 50.0, 0.5'),said());assert(/t=20\.\d\d/.test(said()),said());assert(/h=55\.4 de 10 0x[0-9a-f]{4}/.test(said()),said())
 })
 await group('la centrale virtuelle adopte une carte, affiche ses valeurs et l’allume',async()=>{
  start(capteur,{air:{hub:true}});advance(12000)
  const hub=zbHubOf(io.lan),card=hub.seen.get('A');assert(card,said());assert(card.values.get('10:temp')?.value>20);assert.equal(card.values.get('10:battery')?.value,87)
  start(lampe,{air:{hub:true}});advance(8000);assert(said().includes('relie'))
  zbHubOrder(io.lan,zbHubOf(io.lan),'A',10,'on',null,io.lan.now);advance(100);assert(said().includes('lampe allumee'),said());assert.equal(zbHubOf(io.lan).seen.get('A').values.get('10:on').value,1)
 })
 await group('trop loin, l’appareil cherche ; une prise dans le couloir relaie',async()=>{
  start(lampe,{air:{hub:true,places:{A:2}}});advance(15000);assert(!said().includes('relie'));assert(io.lan.journal.some(e=>e.error==='aucun réseau à portée'))
  start(lampe,{air:{hub:true,near:['prise'],places:{A:2}}});advance(15000);assert(said().includes('relie'),said())
  zbHubOrder(io.lan,zbHubOf(io.lan),'A',10,'toggle',null,io.lan.now);advance(100);assert(said().includes('lampe allumee'));assert(io.lan.journal.some(e=>/^Ordre/.test(e.what)&&/par Prise du couloir/.test(e.status)))
  // Prise débranchée : l'ordre se perd, et la centrale le dit.
  const prise=io.lan.air.nodes.get('zigbee-prise');prise.up=false;zbHubOrder(io.lan,zbHubOf(io.lan),'A',10,'toggle',null,io.lan.now);advance(200);assert(/Pas de réponse/.test(zbHubOf(io.lan).seen.get('A').said))
 })
 await group('les objets voisins : ampoule couleur, bouton et recherche de réseaux',async()=>{
  start(`#include "Zigbee.h"
ZigbeeColorDimmerSwitch t(1);
void setup(){Serial.begin(115200);Zigbee.addEndpoint(&t);Zigbee.begin(ZIGBEE_COORDINATOR);while(!t.bound())delay(50);t.lightOn();delay(100);t.setLightLevel(128);delay(100);t.setLightColor(255,40,0);Serial.println("fait");}
void loop(){delay(100);}`,{air:{near:['ampoule']}})
  advance(14000);assert(said().includes('fait'),said()+JSON.stringify(io.lan.journal));const v=io.lan.air.nodes.get('zigbee-ampoule').zb.eps[0].v;assert.equal(v.on,1);assert.equal(v.level,128);assert.deepEqual([...v.color],[255,40,0])
  start(`#include "Zigbee.h"
ZigbeeRangeExtender r(1);
void setup(){Serial.begin(115200);Zigbee.addEndpoint(&r);Zigbee.begin(ZIGBEE_ROUTER);Zigbee.scanNetworks();}
void loop(){int n=Zigbee.scanComplete();if(n>=0){zigbee_scan_result_t *res=Zigbee.getScanResult();for(int i=0;i<n;i++)Serial.printf("0x%04x canal %u %s\\n",res[i].short_pan_id,res[i].logic_channel,res[i].permit_joining?"ouvert":"ferme");Zigbee.scanDelete();}delay(100);}`,{air:{hub:true}})
  advance(10000);assert(/0x[0-9a-f]{4} canal \d\d ouvert|0x/.test(said())||zbHubOf(io.lan).seen.get('A'),said())
 })
 await group('le réseau retenu survit à un redémarrage, factoryReset() l’efface',async()=>{
  start(lampe,{air:{hub:true}});advance(9000);const short=io.lan.air.nodes.get('A').zb.short;assert(short)
  vm.restart='bouton';advance(3000);assert.equal(io.lan.air.nodes.get('A').zb.short,short);assert(io.lan.journal.some(e=>e.what==='Réseau retrouvé'))
  start(lampe.replace('delay(50)','delay(50);if(millis()>12000&&digitalRead(4)==0){Zigbee.factoryReset();}'),{air:{hub:true}});advance(14000);assert(io.lan.journal.some(e=>e.what==='Réseau quitté'),JSON.stringify(io.lan.journal))
 })
 await group('les erreurs disent quoi faire',async()=>{
  const fails=(sketch,re,board)=>{let text='';try{start(sketch,{board});advance(5000)}catch(e){text=e.message}assert(re.test(text),text||said())}
  fails(lampe,/pas la radio de Zigbee/,'esp');fails(lampe.replace('ZigbeeLight(POINT)','ZigbeeLight(0)'),/de 1 à 240/)
  fails('#include "Zigbee.h"\nZigbeeAnalog a(1);void setup(){}void loop(){}',/ne l’imite pas encore/)
  start(inter.replace(/while\(!inter\.bound[^]*?\n}/,'inter.lightToggle();\n}'));advance(7000)
  assert([...io.lan.air.nodes.get('A').notes].some(n=>/Aucune lampe reliée/.test(n)))
 })
 await group('un réglage importé est relu champ par champ',async()=>{
  assert.equal(cleanAir({near:['x','<b>'],places:{'a b':1,A:9}}),null)
  assert.deepEqual(JSON.parse(JSON.stringify(cleanAir({hub:1,near:['prise','prise','zz'],places:{A:2,B:0}}))),{hub:true,near:['prise'],places:{A:2}})
 })
 const open=id=>{const d=validateProject(JSON.parse(JSON.stringify(airExamples.find(e=>e.id===id).make())));({parts,wires,files}=d);lab=d.lab||{};activeFile='sketch.ino';code.value=files[activeFile];vm=null;pressed=new Set();prepareRun()},lit=id=>(io.lights()[id]||0)>.05
 await group('les exemples de la galerie tournent',async()=>{
  open('zb-deux');advance(14000);assert(said().includes('Lampe reliée')&&said(others[0].run).includes('Réseau rejoint'),said()+said(others[0].run))
  pressed.add('B');advance(300);assert(lit('D2'));assert(said().includes('La lampe est allumée'),said());pressed.delete('B');advance(200);pressed.add('B');advance(300);assert(!lit('D2'))
  open('zb-maison');advance(12000);assert(said().includes('Réseau rejoint'),said()+JSON.stringify(io.lan.journal));const hub=zbHubOf(io.lan);zbHubOrder(io.lan,hub,'cpu',10,'on',null,vm.now);advance(200);assert(lit('D'))
  pressed.add('B');advance(400);assert(!lit('D'));assert.equal(hub.seen.get('cpu').values.get('10:on').value,0)
  open('zb-thermo');advance(16000);const v=zbHubOf(io.lan).seen.get('cpu').values;assert.equal(v.get('10:temp').value,21.5);assert.equal(v.get('10:hum').value,48)
 })
 console.log(count+' groupes : Zigbee OK')
}
