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
 const report=[]
 const log=()=>vm.log.map(v=>v.text).join('').trim()
 const status=(id,mode,local,result)=>{
  console.log(id,mode,local)
  assert.equal(local,result,id)
  report.push({id,mode,local,result})
 }
 assert.deepEqual(Object.keys(pins).filter(t=>!exchangeTypes[t]&&!onlyHere.includes(t)).sort(),adaptedIds8.slice().sort())
 for(const id of [...adaptedIds8,...fallback8]){
  if(adaptedIds8.includes(id)){
   const raw=testProject(id)
   const native=validateProject(raw)
   load(native);advance(40)
   const unit=part('unit')
   const state=()=>models.includes(id)||id==='customChip'?+(io.lights().D>0):
     id==='capacitor'?io.voltage('unit:1'):id==='stepper'?unit.angle:
     +(io.voltage('unit:'+(id==='motor'?'PWM':'RDY'))>2)
   const before=state()
   advance(520)
   const after=state()
   if(id==='capacitor'){assert(before>0);advance(400);assert(state()<before)}
   else if(id==='stepper'){assert.equal(before,1.8);advance(500);assert.equal(state(),3.6)}
   else assert.deepEqual([before,after],[1,0],id)
   const pack=portableProject(raw,false)
   const roundtrip=fromDiagram(pack.diagram,{'sketch.ino':pack.files['sketch.ino']})
   load(roundtrip);advance(40)
   if(models.includes(id)||id==='customChip'){assert(io.lights().D>0);advance(520);assert.equal(io.lights().D,0)}
   if(id==='e22')assert.equal(log(),'1')
   assert(JSON.parse(pack.files['opencircuit.json']).parts.some(p=>p.type===id))
  }
  if(id==='s31'||id==='c61'){
   const copy=portableProject(testProject(id),false,true)
   assert.equal(copy.data.parts[0].type,'s3')
   load(fromDiagram(copy.diagram,{'sketch.ino':copy.files['sketch.ino']}));advance(40)
   assert(io.lights().D>0);advance(520);assert(!io.lights().D)
   assert.equal(JSON.parse(copy.files['opencircuit.json']).parts[0].type,id)
  }
  const {mode}=adapterTrial8(id)
  load(adaptedProject8(id))
  if(id==='wifi'){advance(6100);status(id,mode,log(),'LINK=1\nLINK=0');continue}
  advance(600)
  if(part('D'))assert(io.lights().D>0,id)
  if(id==='motor')assert(io.voltage('unit:D2')>2)
  if(id==='capacitor')assert(io.voltage('unit:D0')>2)
  const angle=part('unitCoils')?.angle||0
  advance(600)
  if(part('D'))assert(!io.lights().D,id)
  if(id==='motor')assert.equal(io.voltage('unit:D2'),0)
  if(id==='capacitor')assert.equal(io.voltage('unit:D0'),0)
  status(id,mode,log(),'READ=10')
  if(id==='stepper'){advance(500);assert.equal(angle,-1.8);assert.equal(part('unitCoils').angle,-3.6)}
 }
 for(const id of ['matrix','gridLed']){
  const data=crossProject(id,false,true)
  load(data);advance(100)
  assert(!vm.frames.get('unit').length)
  data.parts.find(p=>p.id==='unit').sizeMissing=false
  load(fromDiagram(diagramData(data,false),{'sketch.ino':data.files['sketch.ino']}));advance(100)
  assert.equal(vm.frames.get('unit')[0],'rgb(255,0,0)')
 }
 for(const reverse of [false,true]){
  const trial=digitalMuxTrial()
  if(reverse)for(const w of trial.diagram.connections){
   if(w[0]==='unit:I0')w[1]='cpu:5V'
   if(w[0]==='unit:I1')w[1]='cpu:GND.1'
  }
  load(fromDiagram(trial.diagram,{'sketch.ino':trial.source}));advance(230)
  assert.equal(log(),'01010101 COM_OK')
 }
 // Contrôles négatifs. Un module débranché ne doit pas produire sa mesure de référence.
 for(const [id,pin] of [['rfid','MISO'],['sd','DO'],['tft','SCK'],['paper','CLK'],['nokia','DIN']]){
  const d=crossProject(id)
  const n=d.wires.length
  d.wires=d.wires.filter(w=>!w.slice(0,2).includes('unit:'+pin))
  assert.equal(d.wires.length,n-1)
  load(d);advance(700)
  if(id==='rfid')assert(!log().includes('VERSION=146'))
  else if(id==='sd')assert(!log().includes('SD=90'))
  else assert(!vm.rasters?.has('unit'))
 }
 const open=adaptedProject8('pi5')
 const end=open.parts.find(p=>p.id==='cpu')
 const input='cpu:'+pins[end.type].find(k=>k.num===5).id
 open.wires=open.wires.filter(w=>!w.slice(0,2).includes(input))
 load(open);advance(1200);assert.equal(log(),'READ=00')
 return report
}
assert.equal(rows.length,23)
if(process.argv.includes('--rapport'))require('node:fs').writeFileSync(join(__dirname,'..','js','adaptations-results.js'),'const adaptedResults8='+JSON.stringify(rows)+'\n')
console.log('20 adaptations, 3 solutions de secours et 3 régressions vérifiées')
