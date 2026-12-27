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
 let groundCount=0
 for(const [t,list] of Object.entries(pins)){
 if(!exchangeTypes[t])continue
 for(const pin of list.filter(k=>/^(?:GND|AGND|VSS)(?:\.|$)/.test(exchangePin(t,k))))for(const rot of [0,90,180,270]){
 const project=testProject(t),target=project.parts.find(p=>p.type===t)
 target.rot=rot
 const ref=target.id+':'+pin.id
 project.parts.push({type:'ground',id:'testG',x:600,y:600})
 project.wires=[[ref,'testG:GND',1,[]]]
 const data=fromDiagram(diagramData(validateProject(project),false))
 assert(data.wires.some(w=>w.includes(ref)),t+' '+ref+' '+rot)
 groundCount++
 }
 }
 console.log(groundCount+' retours de masse testés après rotation et réimport')
 const setup=(source,options={})=>{const data=testProject('uno');data.lab=options;data.files['sketch.ino']=source;load(data)}
 setup('volatile int n=0;void tick(){n++;delay(2);} void setup(){attachInterrupt(digitalPinToInterrupt(3),tick,RISING);digitalWrite(3,HIGH);} void loop(){delay(10);}')
 advance(30);assert.equal(vm.vars.n,1);assert.equal(vm.stats.get('tick').ms,2);assert.match(vm.log[0].text,/longue/)
 setup('void setup(){EEPROM.write(5, 66);}void loop(){Serial.println(millis()); delay(1000);}',{wrap:1})
 advance(1010);assert.equal(lab.eeprom[5],66);assert.equal(vm.log.at(-1).text,'0\n')
 setup('void setup(){Serial.println(EEPROM.read(5));}void loop(){delay(10);}',lab)
 advance(10);assert.equal(vm.log[0].text,'66\n')
 setup('void setup(){wdt_enable(100);}void loop(){delay(300);}')
 advance(120);assert.match(vm.log[0].text,/garde/)
 const py=testProject('s3')
 py.activeFile='main.py';py.files['boot.py']='print("boot")'
 py.files['main.py']='print("main")'
 load(py);advance(20);assert.equal(vm.log.map(x=>x.text).join(''),'boot\nmain\n')
 py.files['main.py']='import uasyncio as asyncio\nasync def a():\n    while True:\n        print("A")\n        await asyncio.sleep_ms(50)\nasync def b():\n    while True:\n        print("B")\n        await asyncio.sleep_ms(100)\nasync def main():\n    asyncio.create_task(a())\n    asyncio.create_task(b())\n    await asyncio.sleep(1)\nasyncio.run(main())'
 load(py);advance(120);assert.equal(vm.log.map(x=>x.text).join(''),'boot\nA\nB\nA\nB\nA\n')
 // Comme sur la carte, run() rend la main quand main() finit : les tâches jamais lancées sont signalées.
 py.files['main.py']=py.files['main.py'].replace('    await asyncio.sleep(1)\n','')
 load(py);advance(120);assert.match(vm.log.map(x=>x.text).join(''),/^boot\nasyncio\.run\(\) est fini avant a\(\), b\(\)/)
 assert.match(resetVector(':0400000000C000003C\n:00000001FF'),/0x2/)
 assert.throws(()=>resetVector(':0400000000C000003B\n:00000001FF'))
 assert.match(firstDiff(normalizeLog('00:01.123 → 2'),normalizeLog('2')),/Identiques/)
 const wave=makeVCD([{t:0,values:{1:0}},{t:1,values:{1:5}}],[1])
 assert.equal(edgesVCD(wave).length,2)
 const d=crossTests().led.diagram,l=topology(JSON.stringify(d))
 d.connections.reverse();d.parts[0].left=300
 assert.match(firstDiff(l,topology(JSON.stringify(d))),/Identiques/)
 const alt=crossProject('mux16',true)
 load(alt);advance(230)
 assert.equal(vm.log.map(v=>v.text).join('').trim(),'01010101 COM_OK')
 console.log('COM numérique · 01010101 avec rappel sur Uno importée')
 const example=crossProject('led')
 example.lab.internalR=20
 load(example);advance(200);assert(io.physical.sag>.1);assert(vm.heat.get('r')>25)
 console.log('Interruption, profilage, mémoire, débordement, watchdog, boot, tâches, HEX, VCD, série, réseaux et charge vérifiés')
}
