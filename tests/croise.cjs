// Exécution hors ligne, aucune dépendance externe.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=['draw','model','boards','solver','board-specs','rp1','pinmux','pin-jobs','trace','live-faults','net','rfid-lib','badge-memory','servo-lib','display-lib','files','files-arduino','files-python','sleep','sleep-python','touch-sense','power','avr-names','avr-registers','avr-sleep','tft-lib','net-socket','net-async','ble','ble-phone','ble-arduino','radio154','zigbee','thread','zigbee-arduino','thread-arduino','net-arduino','net-time','arduino-json','serial','net-python','cpp','kit-lib','sensor-lib','light-lib','debugger','engine','electric','programs','modules','plan','schema','workshop','versions','board-tools','ledc','extra','logic','editor-tools','bench','scenario','training','inspector','esp-family','python-translate','pymini','micro-async','micro-bus','ble-python','pi-python','linux-python','micropython','esp32-examples','starters','next-boards','pinouts','compat','peripherals','exchange','led-help','buses','scenarios','hardware-art','portable','devices','collection','analysis-tools','cross','fixtures','routing','oled-lib','display-bus','lcd-view','expected']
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
 for(const [id,item] of Object.entries(crossTests())){
 const {mode,result}=item
 let local=''
 try{
 load(crossProject(id));advance(mode==='Boucle'?650:['twoAxis','bipolar'].includes(id)?500:230)
 const s=vm.log.map(v=>v.text).join('')
 if(id==='wifi'){advance(6000);local=vm.log.map(v=>v.text).join('').trim();assert.equal(local,'LINK=1\nLINK=0')}
 else if(mode==='Registre 0x37')local=s.match(/VERSION=(\d+)/)?.[1]
 else if(id==='sd')local=s.match(/SD=(\d+)/)?.[1]
 else if(id==='osc'){advance(1550);local=vm.log.map(v=>v.text).join('').match(/(\d+) CLK/)?.[1]}
 else if(id==='maxLed'){
 const r=io.memory.get('unit').reg
 local=r[12]===1&&r[11]===7&&r[15]===0&&Array.from(r.slice(1,9)).join()==='129,0,0,0,0,0,0,129'?'4 coins':'autre motif'
 }else if(id==='buzz'){
 const active=io.voltage('unit:SIG')===5&&vm.tones.get(8)?.frequency===440
 advance(610)
 local=active&&io.voltage('unit:SIG')===0?'actif puis inactif':'autre'
 }else if(id==='caption')local=part('unit').note
 else if(id==='logoMark')local=thumbnail('logoMark').includes('OC')?'visible':'absent'
 else if(id==='probe8'){
 const e=vm.channels.get('unit').events
 assert.equal(e.map(([,channel,value])=>channel+':'+value).join(','),'0:0,1:0,0:1,0:0,1:1,0:1,1:0,1:1')
 local=e.length+' échantillons'
 }else if(id==='remote'){
 advance(1550)
 for(const key of [1,2]){part('unit').value=key;advance(20);part('unit').value=0;advance(240)}
 local=vm.log.filter(v=>v.text.trim()==='IR').length+' réceptions'
 }else if(mode==='Écran SPI'){
 advance(450)
 const {pixels,w,h}=vm.rasters.get('unit')
 if(id==='nokia')local=pixels.every((x,i)=>x===(i<w*h/2?0xffffff:0))?'bas noir':'autre'
 if(id==='paper')local=pixels.every((x,i)=>x===(i%w<w/2?0:0xffffff))?'gauche noire':'autre'
 if(id==='tft')local=pixels.every((x,i)=>x===(i<12000?255:0))?'bande bleue en haut':'autre'
 }
 else if(mode==='Boucle'||mode==='Boucle GPIO · binaire')local=s.trim().split('=').at(-1)
 else if(mode==='Pas')local=String(Math.round(part('unit').angle/1.8))
 else if(mode==='Axe 1 visuel')local='≈ '+Math.round(part('unit').axes[0].angle)+'°'
 else if(mode==='LCD'||mode==='Chiffres')local=vm.screens.get('unit')[0].trim()
 else if(mode==='Pixel 0')local=vm.frames?.get('unit')?.[0]==='rgb(255,0,0)'?'rouge':'Éteint'
 else if(mode==='Puissance')local=pixelMeter(vm,'unit').watts.toFixed(2).replace('.',',')+' W'
 else if(mode==='Trame 8 × 8')local=vm.frames.get('unit').filter(v=>v==='rgb(255,0,0)').length+' rouges'
 else if(mode==='Position visuelle')local=Math.round(vm.servo?.[signalPin(part('unit'),'SIG')])===45?'diagonale':'autre'
 else if(mode==='Boucle LED')local=io.lights().led>0&&vm.vars.hi===1&&vm.vars.lo===0?'vert':'éteint'
 else if(mode==='COM → A0')local=s.split('/ COMADC')[0]
 else if(mode==='D4 D5 initialisés')local=s.trim().split(' ')[0]
 else if(mode==='I²C')local=s.split('\n')[0]
 else if(mode==='Visuel'){
 const get=k=>io.voltage('unit:'+k),unit=part('unit')
 local=id==='led'?io.lights().unit>0?'rouge':'off':id==='rgb'?displayLevel(unit,get,'R')>.5?'rouge':'off':id==='seven'?displayLevel(unit,get,'A')>.5?'A':'off':peripheralLight(unit,get,0)?id==='bar'?'1':'A':'off'
 }else if(mode==='D2 D3')local=s.match(/OCT0=(\d+)/)?.[1]
 else{
 const samples=[...s.matchAll(/OCT\d=(\d)(\d)\/(\d+)/g)]
 assert.equal(samples.length,4)
 local=mode==='ADC'?[...new Set(samples.map(m=>m[3]))].join(','):samples.map(m=>m[1]+(mode==='D4 D5'?m[2]:'')).join('')
 }
 }catch(e){local='Erreur '+e.message}
 if(local!==result)console.log(id,result,local)
 report.push({id,mode,result,local})
 }
 return report
}
assert.equal(rows.length,106)
assert.equal(rows.filter(r=>!r.local||r.local.startsWith('Erreur')).length,0)
// Seules différences admises : celles que js/expected.js explique (point 90).
const {signals,gaps}=runInNewContext(readFileSync(join(__dirname,'..','js','expected.js'),'utf8')+';({signals:crossRows.map(r=>expectedOf(r.id,r.mode)),gaps:knownGaps})',{crossRows:rows})
assert.deepEqual(Array.from(rows.filter(r=>r.local!==r.result),r=>r.id).sort(),Object.keys(gaps).sort())
let theory=0
rows.forEach((r,i)=>{
 const e=signals[i];assert.ok(e?.text,r.id+' : signal attendu absent');if(e.value==null)return
 theory++;assert.equal(r.local,e.value,r.id+' : le studio s’écarte du signal attendu');if(!gaps[r.id])assert.equal(r.result,e.value,r.id+' : relevé Wokwi')
})
const page='const crossResults='+JSON.stringify(rows)+'\n',file=join(__dirname,'..','js','cross-results.js')
if(process.argv.includes('--rapport'))require('node:fs').writeFileSync(file,page)
else assert.equal(readFileSync(file,'utf8'),page,'js/cross-results.js n’est plus à jour : node tests/croise.cjs --rapport')
console.log(theory+' signaux déduits du schéma retrouvés par le studio.')
console.log(rows.length+' circuits, '+rows.filter(r=>r.local===r.result&&r.mode!=='D2 D3').length+' résultats concordants, '+rows.filter(r=>r.local===r.result&&r.mode==='D2 D3').length+' commandes seules concordantes')
