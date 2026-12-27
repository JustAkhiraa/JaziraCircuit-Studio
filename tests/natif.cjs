// Exécution hors ligne, aucune dépendance externe.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=['draw','model','boards','solver','board-specs','rp1','pinmux','pin-jobs','trace','live-faults','net','rfid-lib','badge-memory','servo-lib','display-lib','files','files-arduino','files-python','sleep','sleep-python','touch-sense','power','avr-names','avr-registers','avr-sleep','tft-lib','net-socket','net-async','ble','ble-phone','ble-arduino','radio154','zigbee','thread','zigbee-arduino','thread-arduino','net-arduino','net-time','arduino-json','serial','net-python','cpp','kit-lib','sensor-lib','light-lib','debugger','engine','electric','programs','modules','plan','schema','workshop','versions','board-tools','ledc','extra','logic','editor-tools','bench','scenario','training','inspector','esp-family','python-translate','esp32-examples','starters','next-boards','pinouts','compat','peripherals','exchange','led-help','buses','scenarios','hardware-art','portable','devices','collection','analysis-tools','cross','fixtures','routing','native','module-wasm','wasm-guard','oled-lib','display-bus','lcd-view','bench-native']
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n')
const rows=runInNewContext(source+`
let code={},vm,io,lastSample,lastLog,samples,lastPress
const pressed=new Set(),toast=()=>{},testButton=()=>part('B')
(${verify.toString()})()
`.replace('\n(function','\n;(function'),{assert,console,TextEncoder,TextDecoder,atob})
function verify(){
 const rows=[]
 function load(data){
 vm=null;pressed.clear()
 ;({parts,wires,files,activeFile,lab}=validateProject(data))
 code.value=files[activeFile]
 prepareRun()
 }
 function advance(ms){const end=vm.now+ms;while(vm.now<end)runTo(end,false)}
 const output=()=>vm.log.map(v=>v.text).join('').trim()
 for(const id of profiles9){
 const d=testProject(id),p=d.parts.find(p=>p.type===id)
 rows.push([id,verifyChip9(id)])
 if(isBoard(p)){
 assert.equal(verifyChip9(id,true),rows.at(-1)[1])
 const targets=layoutPins(p).filter(k=>k.num!=null)
 const [a,b]=targets
 d.files['sketch.ino']='void setup(){pinMode('+a.num+',OUTPUT);pinMode('+b.num+',INPUT_PULLUP);}void loop(){if(digitalRead('+b.num+')==0){digitalWrite('+a.num+',HIGH);}else{digitalWrite('+a.num+',LOW);}delay(23);}'
 const check=runChip9(buildChip9(p,d,false).bytes)
 assert.equal(check.delay(),23000)
 assert.equal(check.get(nativePort9(a)),0)
 check.set(nativePort9(b),0);check.tick()
 assert.equal(check.get(nativePort9(a)),1)
 check.set(nativePort9(b),1);check.tick()
 assert.equal(check.get(nativePort9(a)),0)
 d.files['sketch.ino']='void setup(){}void loop(){digitalWrite(999,HIGH);}'
 assert.throws(()=>nativeBundle9(d),/GPIO 999/)
 }
 }
 for(const id of ['s31','c61']){
 for(const attached of [true,false]){
 const d=crossProject(id)
 if(!attached)d.wires.shift()
 load(d);advance(200)
 assert.equal(parts[0].type,id)
 assert.equal(output(),'OC '+id.toUpperCase()+' GPIO2>4='+(attached?'10':'11'))
 assert.equal(!!io.lights().led,attached)
 }
 }
 const d=crossProject('wifi'),ap=d.parts.find(p=>p.type==='wifi')
 ap.demoKey='exemple9';ap.channel=11
 const diagram=diagramData(d,false)
 const restored=fromDiagram(diagram)
 const restoredAP=restored.parts.find(p=>p.type==='wifi')
 assert.equal(restoredAP.demoKey,'exemple9');assert.equal(restoredAP.channel,11)
 restored.files['sketch.ino']=`void setup(){
 Serial.println(WiFi.scanNetworks());Serial.println(WiFi.SSID(0));Serial.println(WiFi.channel(0));
 // Relevé exemples/references/wifi-ouvert : la connexion prend une seconde, et un mauvais canal la ralentit sans l'empêcher.
 WiFi.begin("Atelier","incorrect",11);delay(4000);Serial.println(WiFi.isConnected());
 WiFi.begin("Wokwi-GUEST","",6);delay(4000);Serial.println(WiFi.isConnected());
 WiFi.begin("Atelier","exemple9",6);delay(4000);Serial.println(WiFi.isConnected());
 WiFi.disconnect();Serial.println(WiFi.isConnected());
 WiFi.begin("Atelier","exemple9",11);Serial.println(WiFi.isConnected());delay(1200);Serial.println(WiFi.isConnected());
 WiFi.disconnect();Serial.println(WiFi.isConnected());
 }
 void loop(){delay(100);}`
 load(restored);advance(20000)
 assert.equal(output(),'1\nAtelier\n11\n0\n0\n1\n0\n0\n1\n0')
 return rows
}
for(const [id,reading] of rows)console.log(id,reading)
assert.equal(rows.length,19)
console.log('19 modules, 14 programmes modifiés, 2 boucles ESP32 avec et sans fil, Wi-Fi local vérifiés')
