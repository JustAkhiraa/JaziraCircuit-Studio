// Exécution hors ligne, aucune dépendance externe.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=['draw','model','boards','solver','board-specs','rp1','pinmux','pin-jobs','trace','live-faults','net','rfid-lib','badge-memory','servo-lib','display-lib','files','files-arduino','files-python','sleep','sleep-python','touch-sense','power','avr-names','avr-registers','avr-sleep','tft-lib','net-socket','net-async','ble','ble-phone','ble-arduino','radio154','zigbee','thread','zigbee-arduino','thread-arduino','net-arduino','net-time','arduino-json','serial','net-python','cpp','kit-lib','sensor-lib','light-lib','debugger','engine','electric','programs','modules','plan','schema','workshop','versions','board-tools','ledc','extra','logic','editor-tools','bench','scenario','training','inspector','esp-family','python-translate','pymini','micro-async','micro-bus','ble-python','pi-python','linux-python','micropython','esp32-examples','starters','next-boards','pinouts','compat','peripherals','exchange','led-help','buses','scenarios','hardware-art','portable','devices','collection','oled-lib','display-bus','lcd-view','analysis-tools']
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n')
runInNewContext(source+`
let code={},vm,io,lastSample,lastLog,samples,lastPress
const pressed=new Set(),toast=()=>{},testButton=()=>part('B')
(${verify.toString()})()
`.replace('\n(function','\n;(function'),{assert,console})
function verify(){
 const load=(data,lang)=>{
 vm=null;pressed.clear()
 ;({parts,wires,files,lab}=validateProject(data))
 activeFile=lang
 code.value=files[lang]
 prepareRun()
 }
 const time=ms=>{const end=vm.now+ms;while(vm.now<end)runTo(end,false)}
 const lit=()=>io.currents.D>0
 assert.equal(pins.s3.length,44)
 assert.equal(pins.s3.find(p=>p.id==='l7').num,15)
 assert.equal(pins.s3.find(p=>p.id==='l3').num,4)
 assert.equal(new Set(families.flatMap(([, ...ids])=>ids)).size,models.length)
 for(const lang of ['main.py','sketch.ino']){
 for(const t of models){
 const data=starterData(t,lang==='main.py'?'py':'ino',t,true)
 load(data,lang)
 time(25);assert.equal(lit(),true,t+' '+lang)
 time(510);assert.equal(lit(),false,t+' '+lang)
 }
 for(const i of [0,1,2,3]){
 const data=exampleProject(i)
 const rebuilt=fromDiagram(diagramData(data,lang==='main.py'),data.files)
 assert.deepEqual(rebuilt.wires.map(w=>w.slice(0,3)),data.wires.map(w=>w.slice(0,3)))
 load(data,lang)
 time(150)
 assert.equal(lit(),false)
 if(i===0||i===3){
 for(const [active,expected] of [[true,true],[false,i===3],[true,i===0],[false,false]]){
 if(active)pressed.add('B');else pressed.clear()
 time(160)
 assert.equal(lit(),expected,'Bouton '+i+' '+lang+' '+active)
 }
 }else{
 const sensor=part('sensor')
 const steps=i===1?[[20,false],[25,false],[30,true]]:[[23,false],[25,false],[26,false],[27,true],[25,true],[24,true],[23,false]]
 for(const [v,on] of steps){
 sensor.temperature=v;time(2050)
 assert.equal(lit(),on,lang+' '+v)
 assert.equal(vm.measurement.temp,v)
 assert.ok(vm.log.slice(-6).map(x=>x.text).join('').includes((v*1.8+32).toFixed(1)+' °F'))
 }
 sensor.unplugged=true;time(2050)
 assert.match(vm.log.at(-1).text,/Erreur DHT22/)
 sensor.unplugged=false;sensor.humidity=63.5;time(2050)
 assert.equal(vm.measurement.hum,63.5)
 }
 }
 }
 for(const [type,[name,ins,op]] of Object.entries(logicTable)){
 const n=ins?ins.split(' ').length:0
 for(let i=0;i<2**n;i++){
 const levels=new Map(ins.split(' ').map((k,j)=>['g:'+k,(i>>j&1)*3.3]))
 applyLogic([{id:'g',type}],levels,k=>k,(k,v)=>levels.set(k,v),0,new Map(),3.3)
 assert.ok(levels.has('g:Q'))
 if(op)assert.equal(levels.get('g:Q')>1,op(...ins.split(' ').map((_,j)=>!!(i>>j&1))))
 }
 }
 assert.match(makeVCD([{t:1,values:{4:3.3}},{t:2,values:{4:0}}],['4']),/1A\n#2000\n0A/)
 const shot=redExample()
 shot.parts=shot.parts.filter(p=>p.type!=='res')
 const lamp=shot.parts.find(p=>p.type==='led')
 lamp.anodeRight=false
 shot.wires=[['cpu:r0','B:1',2,[]],['B:4','cpu:l3',2,[]],['D:K','cpu:l7',2,[]],['D:A','cpu:l21',2,[]]]
 load(shot,'main.py')
 pressed.add('B');time(220)
 assert.equal(io.read(4),0);assert.equal(io.read(15),3.3)
 assert.equal(io.lights().D,0)
 const prev=endpoint('D:A')
 assert.equal(ledPlan().reverse,true)
 flipLed(part('D'))
 assert.deepEqual(endpoint('D:K'),prev)
 const direct={...shot,parts,wires}
 load(direct,'main.py');pressed.add('B');time(210)
 assert.equal(io.lights().D,1)
 assert.equal(io.currents.D,null)
 pressed.clear();time(180);assert.equal(io.lights().D,0)
 load(shot,'main.py')
 repairLed(ledPlan(),'NewR')
 load({...shot,parts,wires},'main.py')
 pressed.add('B');time(210)
 assert.ok(Math.abs(io.currents.D-.006363636)<1e-6)
 assert.equal(ledPlan(),undefined)
 const exported=diagramData({...shot,parts,wires},true)
 assert.ok(exported.connections.some(w=>w.includes('D:C')))
 const bad=exampleProject(1);bad.wires.shift()
 load(bad,'main.py');time(2200);assert.match(vm.log.at(-1).text,/Erreur DHT22/)
 assert.throws(()=>load(exampleProject(0,'fill'),'main.py'),/blancs/)
 assert.throws(()=>validateProject({...exampleProject(0),wires:[['cpu:xyz','D:K',2,[]]]}))
 console.log(models.length+' profils × 2 langages, 4 activités × 2 langages, échange JSON, panne et reprise DHT22 vérifiés.')
}
