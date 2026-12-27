// Exécution hors ligne, aucune dépendance externe.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=['avr','draw','model','boards','solver','board-specs','rp1','pinmux','pin-jobs','trace','live-faults','net','rfid-lib','badge-memory','servo-lib','display-lib','files','files-arduino','files-python','sleep','sleep-python','touch-sense','power','avr-names','avr-registers','avr-sleep','tft-lib','net-socket','net-async','ble','ble-phone','ble-arduino','radio154','zigbee','thread','zigbee-arduino','thread-arduino','net-arduino','net-time','arduino-json','serial','net-python','cpp','kit-lib','sensor-lib','light-lib','debugger','engine','electric','programs','modules','plan','schema','workshop','versions','board-tools','ledc','extra','logic','editor-tools','bench','scenario','training','inspector','esp-family','python-translate','esp32-examples','starters','next-boards','pinouts','compat','peripherals','exchange','led-help','buses','scenarios','hardware-art','portable','devices','collection','analysis-tools','cross','fixtures','routing','oled-lib','display-bus','lcd-view']
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n')
const binaries={}
const target=process.argv[2]
if(target)for(const id of ['blink','bouton','de','diagonale','inverse','rouge','suite']){
 binaries[id]=readFileSync(join(target,id,id+'.ino.hex'),'utf8')
}
const demo=readFileSync(join(__dirname,'..','exemples','avr','Diode.hex'),'utf8')
runInNewContext(source+`
let code={},vm,io,lastSample,lastLog,samples,lastPress
const pressed=new Set(),toast=()=>{},testButton=()=>part('B')
(${verify.toString()})()
`.replace('\n(function','\n;(function'),{assert,console,binaries,demo})
function verify(){
 const rows=[]
 function load(data){
 vm=null;pressed.clear()
 ;({parts,wires,files,activeFile,lab}=validateProject(data))
 code.value=files[activeFile]
 prepareRun()
 }
 function advance(ms){const end=vm.now+ms;while(vm.now<end)runTo(end,false)}

 assert.throws(()=>avrImage(demo.replace('259A','059A')),/contrôle/)
 assert.throws(()=>avrImage(':00000001FF'),/incomplète/)
 assert.equal(avrImage(demo).count,20)
 function boot(key,text){
 firmware7={text,id:'cpu'}
 const data=atelierProject(key)
 data.files['sketch.ino']='texte volontairement invalide'
 load(data)
 assert(vm.avr)
 }
 boot('rouge',demo)
 advance(50);assert(io.lights().L13>0)
 advance(650);assert.equal(io.lights().L13,0)
 console.log('HEX autonome · 20 octets, D13 au travers de la plaque, allumage puis extinction')
 for(const [id,text] of Object.entries(binaries)){
 boot(id,text)
 advance(30)
 if(id==='blink'||id==='rouge'){
 assert.equal(io.level[13],5);advance(950);assert.equal(io.level[13],5)
 advance(40);assert.equal(io.level[13],0)
 }else if(id==='bouton'||id==='inverse'){
 assert.equal(!!io.lights().L8,id==='inverse')
 pressed.add('B');advance(50);assert.equal(!!io.lights().L8,id==='bouton')
 pressed.clear();advance(40);assert.equal(!!io.lights().L8,id==='inverse')
 }else if(id==='suite'){
 assert(io.lights().L10>0);advance(500);assert(io.lights().L9>0);advance(500);assert(io.lights().L8>0)
 }else{
 assert.equal(vm.log[0].text.trim(),'2')
 assert.equal(vm.baud,9600)
 const lit=Object.keys(io.lights()).filter(k=>io.lights()[k]>0).sort().join(',')
 assert.equal(lit,id==='de'?'L4,L6':'L2,L8')
 advance(2010);assert(Object.values(io.lights()).every(x=>!x))
 advance(1510);assert.equal(vm.log.length,2);assert.equal(vm.log[1].text.trim(),'2')
 }
 console.log(id+' · firmware vérifié')
 }
 if(Object.keys(binaries).length)console.log('Sept exemples Uno compilés sur Arduino AVR et exécutés dans le simulateur')
}
