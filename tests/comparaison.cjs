// Exécution hors ligne, aucune dépendance externe.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=['draw','model','boards','solver','board-specs','rp1','pinmux','pin-jobs','trace','live-faults','net','rfid-lib','badge-memory','servo-lib','display-lib','files','files-arduino','files-python','sleep','sleep-python','touch-sense','power','avr-names','avr-registers','avr-sleep','tft-lib','net-socket','net-async','ble','ble-phone','ble-arduino','radio154','zigbee','thread','zigbee-arduino','thread-arduino','net-arduino','net-time','arduino-json','serial','net-python','cpp','kit-lib','sensor-lib','light-lib','debugger','engine','electric','programs','modules','plan','schema','workshop','versions','board-tools','ledc','extra','logic','editor-tools','bench','scenario','training','inspector','esp-family','python-translate','pymini','micro-async','micro-bus','ble-python','pi-python','linux-python','micropython','esp32-examples','starters','next-boards','pinouts','compat','peripherals','exchange','led-help','buses','scenarios','hardware-art','portable','devices','collection','analysis-tools','cross','fixtures','routing','oled-lib','display-bus','lcd-view']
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
 const lit=()=>Object.entries(io.lights()).filter(([,v])=>v>0).map(([k])=>+k.slice(1)).join('')
 const log=()=>vm.log.map(v=>v.text).join('').trim()
 assert.match(boardShape('pi5'),/BCM2712/)
 assert.match(boardShape('pi4'),/BCM2711/)
 assert.match(boardShape('uno'),/class="onboard"/)
 const analog=atelierProject('blink')
 analog.wires.push(['cpu:b4','cpu:b9',0,[]])
 analog.files['sketch.ino']='void setup(){} void loop(){Serial.println(analogRead(1));Serial.println(analogRead(A1));delay(100);}'
 load(analog);advance(30);assert.equal(log(),'1023\n1023')
 const results={}
 const tested=[]
 for(const t of Object.keys(pins).filter(t=>fixtureSupport(t)==='Simplifié')){
 const data=testProject(t)
 load(data);advance(40)
 const call=(op,...args)=>extraCall(op,args,vm)
 const unit=part('unit')
 if(screens.includes(t)){
 call('screenAt','unit','A','B','C','D')
 call('screenCell','unit',1,0,'Z')
 assert(vm.screens.get('unit')[0].startsWith('AZ'))
 if(t==='lcd20'||t==='lcdWide')assert.equal(vm.screens.get('unit')[3],'D')
 const type=['tm','tmDP'].includes(t)?'TM1637Display':['lcd','lcd20'].includes(t)?'LiquidCrystal_I2C':['lcdParallel','lcdWide'].includes(t)?'LiquidCrystal':null
 if(type){
 const pinsList=type==='LiquidCrystal_I2C'?'0x27,16,2':type==='LiquidCrystal'?'4,5,6,7,15,16':'4,5'
 data.files['sketch.ino']=type+' out('+pinsList+'); void setup(){out.begin();'+(type==='TM1637Display'?'out.setBrightness(7);':'')+'} void loop(){'+(type==='TM1637Display'?'out.showNumberDec(1234);':'out.setCursor(0,0);out.print("1234");')+'delay(50);}'
 // La vraie bibliothèque I²C attend une seconde au démarrage.
 load(data);advance(type==='LiquidCrystal_I2C'?1200:150);assert(vm.screens.get('unit')[0].startsWith('1234'))
 }
 }else if(pixelsPerDevice[t]){
 const last=pixelsPerDevice[t]-1
 call('pixelAt','unit',last,50,51,52)
 assert.equal(vm.frames.get('unit')[last],'rgb(50,51,52)')
 assert.throws(()=>call('pixelAt','unit',last+1,0,0,0),/Indice/)
 if(t!=='maxLed'){
 data.files['sketch.ino']='#include <Adafruit_NeoPixel.h>\nAdafruit_NeoPixel strip(1, 4, NEO_GRB + NEO_KHZ800); void setup(){ strip.begin(); } void loop(){strip.setPixelColor(0,strip.Color(16, 8, 24));strip.show();delay(100);}'
 load(data);advance(20);assert.equal(vm.frames.get('unit')[0],'rgb(16,8,24)')
 data.activeFile='main.py';data.files['main.py']='from machine import Pin\nimport neopixel\nnp = neopixel.NeoPixel(Pin(4), 1)\nnp[0] = (5, 6, 9)\nnp.write()'
 load(data);advance(20);assert.equal(vm.frames.get('unit')[0],'rgb(5,6,9)')
 }

 }else switch(t){
 case 'servo':call('pulseDuty',4,50,77,1023);assert(Math.abs(vm.servo[4]-90)<1);break
 case 'encoder':for(const [i,v] of ['11','01','00','10'].entries()){unit.position=i;assert.equal(['A','B'].map(k=>+(io.voltage('unit:'+k)>1)).join(''),v)}break
 case 'gas':unit.threshold=4.8;assert(io.voltage('unit:DOUT')>3);break
 case 'load5':case 'load50':assert.equal(call('readPart','unit',unit.value),0);break
 case 'keypad':unit.key='4';assert.equal(call('readPart','unit'),'4');break
 case 'rfid':unit.uid='B002';unit.badge=true;assert.equal(call('readPart','unit'),'B002');break
 case 'sd':for(let i=0;i<130;i++)call('cardWrite',i,'A');assert.equal(call('cardWrite',1,'B'),'B');break
 case 'rtc':advance(1010);assert.equal(call('readPart','unit'),1);break
 case 'imu':case 'baro':case 'ds':assert.equal(call('readPart','unit'),sensorLevels[t][4]);break
 case 'remote':unit.value=4;assert.equal(call('readPart','receiver','unit'),4);break
 case 'ir':part('remote').value=5;assert.equal(call('readPart','unit','remote'),5);break
 case 'twoAxis':advance(210);assert(unit.axes.every(p=>p.angle===1.8));break
 case 'driver':advance(1010);assert(!io.lights().D);break
 default:throw Error(t)
 }
 tested.push(t)
 }
 assert.equal(tested.length,35);console.log('OK',tested.length,'modèles')
 for(const t of ['caption','logoMark','wifi','customChip']){
 const data=testProject(t),unit=data.parts.find(p=>p.id==='unit')
 unit.note='Test local';unit.enabled=true
 if(t==='customChip')unit.logic='XOR'
 load(data);advance(40)
 if(t==='customChip')assert.equal(io.voltage('unit:P3'),3.3)
 else if(t==='wifi')assert.equal(extraCall('wifiConnected',['Test local'],vm),1)
 else assert.equal(part('unit').note,'Test local')
 }
 console.log('OK 4 objets locaux')
 let transfers=0
 for(const t of Object.keys(pins).filter(t=>fixtureSupport(t)==='Local'&&!onlyHere.includes(t))){
 const original=testProject(t),portable=portableProject(original,false)
 const rerun=fromDiagram(portable.diagram,{'sketch.ino':portable.files['sketch.ino']})
 assert.equal(rerun.wires.length,portable.data.wires.length)
 load(rerun);advance(40)
 if(models.includes(t)){assert(io.lights().D>0,t);advance(520);assert(!io.lights().D)}
 else assert(rerun.parts.some(p=>p.type===(t==='stepper'?'driver':'probe8')))
 load(JSON.parse(portable.files['opencircuit.json']));advance(40)
 assert(parts.some(p=>p.type===t))
 transfers++
 }
 assert.equal(transfers,16);console.log('OK',transfers,'adaptations')
 for(const key of Object.keys(ateliers)){
 const data=atelierProject(key)
 const py=key==='bus',sketch=py?'main.py':'sketch.ino'
 const diagram=diagramData(data,py)
 const back=fromDiagram(diagram,{[sketch]:data.files[sketch]})
 load(back);advance(40)
 const first=lit(),serial=log()
 load(data);advance(40)
 assert.equal(lit(),first,key);assert.equal(log(),serial,key)
 const equal=(x,y)=>assert.equal(x,y,key)
 if(key==='bus'){
 const list='[38, 39, 60, 104, 105, 119]'
 equal(log(),list+'\n1')
 advance(800);equal(log(),list+'\n1\n27.0');assert(Math.abs(vm.servo[7]-90)<1)
 results[key]=log()
 data.wires=data.wires.filter(w=>!w.includes('lcd4:SDA'))
 data.parts.find(p=>p.id==='ds').temperature=19.25
 load(data);advance(850);equal(log(),'[39, 60, 104, 105, 119]\n1\n19.25')
 data.files['main.py']=data.files['main.py'].replace('800','100')
 load(data);assert.throws(()=>advance(120),/750 ms/)
 }else if(key==='gpio'){
 equal(log(),'10 KY=111 GAS=0 PIR=0 ADC=2050');results[key]=log()
 pressed.add('btn');advance(510);assert(io.lights().led>0)
 assert(log().includes('01 KY=111'))
 pressed.clear();advance(510);equal(io.lights().led,0)
 }else if(key==='suite'){
 for(const v of ['10','9','8','10']){equal(lit(),v);advance(500)}
 }else if(key==='blink'||key==='rouge'){
 for(const v of [5,0,5]){
 equal(io.read(13),v);if(key==='rouge')equal(lit(),v?'13':'')
 advance(1000)
 }
 }else if(key==='bouton'||key==='inverse'){
 const on=key==='bouton'
 equal(lit(),on?'':'8');pressed.add('B');advance(40);equal(lit(),on?'8':'')
 pressed.clear();advance(40);equal(lit(),on?'':'8')
 }else{
 const faces=['','5',key==='de'?'46':'28','456','2468','24568','234678']
 const draws=[]
 for(let i=0;i<36;i++){
 const number=Number(vm.log.at(-1).text)
 draws.push(number)
 equal(lit(),faces[number]);advance(1990);equal(lit(),'');advance(1510)
 }
 equal(new Set(draws).size,6);results[key]=draws
 }
 console.log('OK',key)
 }
 return results
}
if(process.argv.includes('--rapport')){
 const fs=require('node:fs')
 const demos=runInNewContext(source+'\n;Object.keys(ateliers).map(k=>{const data=atelierProject(k);return [k,data,diagramData(data,k==="bus")]})',{console})
 for(const [key,data,diagram] of demos){
 const dir=join(__dirname,'..','exemples',key==='bus'||key==='gpio'?'comparaison':'uno',key)
 fs.mkdirSync(dir,{recursive:true})
 fs.writeFileSync(join(dir,'diagram.json'),JSON.stringify(diagram,null,2))
 fs.writeFileSync(join(dir,data.activeFile==='main.py'?'main.py':key+'.ino'),data.files[data.activeFile]+'\n')
 }
}
console.log('9 scénarios vérifiés, dont 2 sorties série comparées à Wokwi')
if(process.argv.includes('--rapport'))require('node:fs').writeFileSync(join(__dirname,'..','js','observations.js'),'const observations='+JSON.stringify(rows)+'\n')
