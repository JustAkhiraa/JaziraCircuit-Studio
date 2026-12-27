// Exécution hors ligne, aucune dépendance externe.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=['draw','model','boards','solver','board-specs','rp1','pinmux','pin-jobs','trace','live-faults','net','rfid-lib','badge-memory','servo-lib','display-lib','files','files-arduino','files-python','sleep','sleep-python','touch-sense','power','avr-names','avr-registers','avr-sleep','tft-lib','net-socket','net-async','ble','ble-phone','ble-arduino','radio154','zigbee','thread','zigbee-arduino','thread-arduino','net-arduino','net-time','arduino-json','serial','net-python','cpp','kit-lib','sensor-lib','light-lib','debugger','engine','electric','programs','modules','plan','schema','workshop','versions','board-tools','ledc','extra','logic','editor-tools','bench','scenario','training','inspector','esp-family','python-translate','esp32-examples','starters','next-boards','pinouts','compat','peripherals','exchange','led-help','buses','scenarios','hardware-art','portable','devices','collection','analysis-tools','cross','fixtures','routing','oled-lib','display-bus','lcd-view']
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n')
const rows=runInNewContext(source+`
let code={},vm,io,lastSample,lastLog,samples,lastPress
const pressed=new Set(),toast=()=>{},testButton=()=>part('B')
(${verify.toString()})()
`.replace('\n(function','\n;(function'),{assert,console})
function verify(){
 const rows=[]
 function load(data){
 vm=null;pressed.clear()
 ;({parts,wires,files,activeFile,lab}=validateProject(data))
 code.value=files[activeFile]
 prepareRun()
 }
 function advance(ms){const end=vm.now+ms;while(vm.now<end)runTo(end,false)}

 for(const id of Object.keys(lessons7)){
 load(lesson7(id));advance(170)
 if(id==='maxLed')assert.deepEqual(Array.from(io.memory.get('unit').reg.slice(1,9)),[128,64,32,16,8,4,2,1])
 if(id==='chain'){assert.equal(vm.frames.get('extra').length,10);assert.equal(vm.frames.get('unit').length,6)}
 if(id==='imu')assert.equal(vm.log[0].text.trim(),'-8192')
 if(id==='rtc')assert.equal(vm.log[0].text.trim(),'58')
 // La carte affiche « Hors ligne » tant que l'adresse n'est pas arrivée.
 if(id==='wifi'){assert.equal(vm.log[0].text.trim(),'Hors ligne');advance(3000);assert.equal(vm.log.at(-1).text.trim(),'192.0.2.2')}
 }
 const output=()=>vm.log.map(v=>v.text).join('').trim()
 const run=(d,source,ms=120)=>{
 d.files['sketch.ino']=source;load(d);advance(ms)
 }
 for(const [color,expected] of [['255,0,0',.08],['255,255,255',.21],['0,0,0',0]]){
 const d=crossProject('meter')
 run(d,d.files['sketch.ino'].replace('255,0,0',color),410)
 assert.equal(pixelMeter(vm,'unit').watts,expected)
 assert(pixelMeter(vm,'unit').hz>9)
 }
 for(const t of ['matrix','gridLed','meter']){
 load(crossProject(t,false,true));advance(250)
 if(t==='meter')assert.equal(pixelMeter(vm,'unit').watts,0)
 else{
 assert.equal(vm.frames.get('unit').length,0)
 const d=crossProject(t,false,true)
 d.parts.find(p=>p.id==='unit').sizeMissing=false
 const diag=diagramData(d,false)
 assert.equal(diag.parts.find(p=>p.id==='unit').attrs.rows,'8')
 load(fromDiagram(diag,{'sketch.ino':d.files['sketch.ino']}));advance(250)
 assert.equal(vm.frames.get('unit')[0],'rgb(255,0,0)')
 }
 }
 const chain=crossTests().gridLed.diagram
 Object.assign(chain.parts[1].attrs,{layout:'serpentine',rows:'2',cols:'3'})
 chain.parts.push({id:'extra',type:'wokwi-led-ring',attrs:{pixels:'10'},left:180,top:0})
 for(const [k,to] of [['DIN','unit:DOUT'],['VCC','cpu:5V'],['GND','cpu:GND.1']])chain.connections.push(['extra:'+k,to,'green',[]])
 const chained=fromDiagram(chain)
 const src='#define LEDS (6 * 2)\nAdafruit_NeoPixel px(LEDS,2);void setup(){px.begin();px.setBrightness(128);for(int i=0;i<LEDS;i++){px.setPixelColor(i,2*i,0,0);}px.show();}void loop(){delay(100);}'
 run(chained,src)
 assert.equal(pixelCount(part('extra')),10);assert.equal(pixelOrder(part('unit'),3),5)
 assert.equal(vm.frames.get('unit').length,6);assert.equal(vm.frames.get('extra')[0],'rgb(6,0,0)')
 assert.equal(diagramData(chained,false).parts.find(p=>p.id==='unit').attrs.layout,'serpentine')
 chained.wires.push(['extra:DOUT','unit:DIN',2,[]])
 assert.throws(()=>run(chained,src),/Boucle/)
 const imu=crossProject('imu')
 imu.parts.find(p=>p.id==='unit').value=-.5
 // Le MPU6050 démarre en veille (registre 0x6B à 0x40) : il rend 0 tant que le programme ne l'a pas réveillé.
 const readImu=wake=>run(imu,'void setup(){Wire.begin();'+wake+'Wire.beginTransmission(104);Wire.write(0x3b);Wire.endTransmission(false);Wire.requestFrom(104,2);Serial.println(Wire.available());Serial.println(int16_t(Wire.read()<<8 | Wire.read()));Serial.println(Wire.read());}void loop(){delay(100);}')
 readImu('');assert.equal(output(),'2\n0\n-1')
 readImu('Wire.beginTransmission(104);Wire.write(0x6b);Wire.write(0);Wire.endTransmission();');assert.equal(output(),'2\n-8192\n-1')
 const rtc=crossProject('rtc')
 run(rtc,'void setup(){Wire.begin();Wire.beginTransmission(104);Wire.write(0);Wire.write(0x59);Wire.write(0x09);Wire.endTransmission();delay(1020);Wire.beginTransmission(104);Wire.write(0);Wire.endTransmission();Wire.requestFrom(104,2);Serial.println(Wire.read());Serial.println(Wire.read());}void loop(){delay(100);}',1120)
 assert.equal(output(),'0\n16')
 const max=testProject('maxLed')
 run(max,'void setup(){SPI.begin(5,7,4,6);pinMode(6,OUTPUT);digitalWrite(6,LOW);SPI.transfer(12);SPI.transfer(1);digitalWrite(6,HIGH);digitalWrite(6,LOW);shiftOut(4,5,MSBFIRST,1);shiftOut(4,5,MSBFIRST,0xA5);digitalWrite(6,HIGH);}void loop(){delay(100);}')
 assert.equal(io.memory.get('unit').reg[12],1);assert.equal(io.memory.get('unit').reg[1],165)
 const wifi=testProject('wifi')
 run(wifi,'void setup(){WiFi.begin("Atelier");delay(2000);Serial.println(WiFi.status()==WL_CONNECTED);WiFi.disconnect();Serial.println(WiFi.status()==WL_CONNECTED);}void loop(){delay(100);}',2200)
 assert.equal(output(),'1\n0')
 for(const t of ['h21','h4','e22']){
 const d=testProject(t),transfer=portableProject(d,false)
 const back=fromDiagram(transfer.diagram,{'sketch.ino':transfer.files['sketch.ino']})
 load(back);advance(100)
 if(t==='e22')assert.equal(output(),'1')
 else assert(io.lights().D>0)
 load(JSON.parse(transfer.files['opencircuit.json']))
 assert(parts.some(p=>p.type===t))
 }
 console.log('Trames et chaînage, MPU6050, DS1307, MAX7219, réseau local et 3 transferts virtuels vérifiés')
}
