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
 function check(t){
 const unit=part('unit')
 const voltage=k=>io.voltage('unit:'+k)
 const lit=()=>!!io.lights().D
 const print=()=>vm.log.at(-1)?.text.trim()
 const matches=(a,b)=>assert.equal(a,b,t+' '+a+' ≠ '+b)
 const litThenOff=()=>{assert(lit());advance(510);assert(!lit())}
 if(models.includes(t)){litThenOff();return 'LED allumée puis éteinte sur GPIO avec 330 Ω'}
 if(logicTable[t]){
 if(t==='osc'){assert(!lit());advance(510);assert(lit());return 'Transition à 500 ms, horloge à 1 Hz'}
 const first=!['inv','nand2','nor2','xnor2'].includes(t)
 matches(lit(),first);advance(510);matches(lit(),t.startsWith('df')||!first)
 return t.startsWith('df')?'Front montant et maintien de Q':'Réponse de la sortie à deux niveaux en entrée'
 }
 if(requiredBus[t]){
 assert(peripheralReady(unit,io))
 const wireIndex=wires.findIndex(w=>w[0]==='unit:'+requiredBus[t].split(' ')[0])
 assert(wireIndex>=0)
 assert(!peripheralReady(unit,network(pressed,wireIndex)))
 if(t==='sd'){matches(print(),'OK');return 'Écriture puis lecture en mémoire et coupure du bus'}
 if(t==='ir'){matches(print(),'0');part('remote').value=1;advance(510);matches(print(),'1');return 'Réception du code local et coupure de DAT'}
 if(t==='rtc'){matches(print(),'0');advance(1020);matches(print(),'1');return 'Secondes simulées et coupure du bus'}
 if(sensorLevels[t]){matches(Number(print()),sensorLevels[t][4]);return 'Valeur initiale sur le bus et coupure du signal'}
 if(['pixels','ring'].includes(modulesV4[t].style)){matches(vm.matrix[0],'rgb(0,255,64)');return 'Premier pixel en mémoire et coupure de DIN'}
 matches(vm.screenLines[0],'Bonjour');return 'Texte dans le tampon et coupure du bus'
 }
 switch(t){
 case 'led':case 'res':case 'smallButton':case 'button':
 assert(!lit());pressed.add('B');advance(160);assert(lit())
 assert(Math.abs(io.currents.D-.00636)<.00001)
 pressed.clear();advance(160);assert(!lit());return 'Appui puis relâchement, 6,36 mA à 220 Ω'
 case 'dht':
 assert(!lit());part('sensor').temperature=30;advance(2100);assert(lit());matches(vm.measurement.temp,30)
 return 'Température à 30 °C sur GPIO27 et alerte LED'
 case 'half':case 'full':case 'miniBB':
 assert(lit());matches(io.root('unit:j1'),io.root('unit:f1'));assert.notEqual(io.root('unit:j1'),io.root('unit:e1'))
 return 'Continuité sur cinq trous et séparation centrale'
 case 'supply':case 'ground':case 'junction':
 assert(lit());assert(io.currents.D>.009);return 'Circuit sans carte, 5 V à travers 330 Ω'
 case 'toggle':case 'dip':
 assert(!lit());unit.value=1;advance(40);assert(lit());unit.value=0;advance(40);assert(!lit())
 return 'Ouverture, fermeture et réouverture du circuit'
 case 'relay':case 'dualRelay':case 'mux16':
 litThenOff();return 'Commutation du contact et contrôle par LED'
 case 'probe8':matches(signals.at(-1).values.unit_D0,3.3);advance(510);matches(signals.at(-1).values.unit_D0,0)
 assert.match(makeVCD(signals,['unit_D0']),/1A\n#\d+\n0A/);return 'Front descendant capturé sur D0 et export VCD'
 case 'pot':case 'slider':case 'stick':case 'ntc':
 matches(Number(print()),unit.explicitOnly&&['slider','pot'].includes(t)?2050:2048)
 if(t==='ntc')unit.temperature=40
 else if(t==='stick')unit.xAxis=100
 else unit.value=0
 advance(510);assert(Number(print())<2048);return 'Mi-échelle ADC puis baisse de tension'
 case 'e22':matches(voltage('RDY'),3.3);advance(500);matches(voltage('RDY'),0);return 'Réponse virtuelle EN et RDY, sans radio'
 case 'gas':matches(voltage('DOUT'),0);unit.value=10;matches(voltage('DOUT'),3.3);unit.value=950;matches(voltage('DOUT'),0);assert(voltage('AOUT')>3);return 'Seuil logique et tension analogique'
 case 'motion':matches(print(),'0');unit.value=1;advance(510);matches(print(),'1');return 'Présence puis lecture HIGH sur GPIO4'
 case 'ldr':unit.lux=1;matches(voltage('DO'),3.3);unit.lux=990;matches(voltage('DO'),0);return 'Seuil numérique entre 1 et 990 lux'
 case 'encoder':unit.position=2;advance(510);matches(print(),'2');matches(voltage('B'),0);return 'Décalage des phases et lecture de position'
 case 'keypad':unit.key='5';advance(510);matches(print(),'5');matches(io.root('unit:R2'),io.root('unit:C2'));return 'Touche 5, continuité entre R2 et C2'
 case 'sonar':matches(print(),'2320');return 'Impulsion de 2 320 µs pour 40 cm'
 case 'rfid':unit.uid='CAFE';unit.badge=true;advance(510);matches(print(),'CAFE');return 'Identifiant local sur lecteur alimenté et câblé'
 case 'quad':case 'bar':
 assert(peripheralLight(unit,voltage,0));advance(510);assert(!peripheralLight(unit,voltage,0));return 'Premier segment actif puis inactif'
 case 'rgb':case 'seven':{
 const key=t==='rgb'?'R':'A'
 matches(displayLevel(unit,voltage,key),1);advance(510);matches(displayLevel(unit,voltage,key),0);return 'Canal commandé à cathode commune'
 }
 case 'servo':matches(voltage('SIG'),.825);advance(510);assert(voltage('SIG')>2.4);return 'Commande locale de 45° puis 135°'
 case 'buzz':case 'motor':{
 const pin=t==='buzz'?'SIG':'PWM'
 matches(voltage(pin),3.3);advance(510);matches(voltage(pin),0);return 'Commande HIGH puis LOW sur '+pin
 }
 case 'bipolar':case 'twoAxis':
 advance(200);for(const axis of unit.axes||[unit])matches(axis.angle,1.8);return 'Séquence de phases, rotation de 1,8°'
 case 'driver':assert(lit());advance(1000);assert(!lit());return 'Deux fronts STEP, changement de phase sur 2B'
 case 'stepper':matches(unit.angle,1.8);return 'Front STEP et sens DIR'
 case 'shiftOut':case 'nlsf':assert(lit());matches(io.memory.get('unit').held,165);return 'Envoi de 0xA5 avec shiftOut puis verrouillage des huit bits'
 case 'shiftIn':assert(lit());matches(voltage('Q7_N'),0);return 'Chargement de D7, contrôle de Q7 et Q7_N'
 case 'capacitor':{const v=voltage('1');advance(100);assert(v>0&&voltage('1')>v);return 'Charge RC à deux instants'}
 case 'diode':assert(lit());assert(Math.abs(io.currents.D-(3.3-.7-1.9)/330)<1e-5);advance(510);assert(!lit());return 'Chute de 0,7 V en série avec une LED'
 case 'touchPad':matches(print(),'30000');assert(!lit());pressed.add('unit');advance(600);matches(print(),'90000');assert(lit());pressed.clear();advance(600);assert(!lit());return 'Doigt posé puis retiré, lu par touchRead()'
 case 'inductor':assert(Math.abs(io.currents.unit-3.3/220)<1e-4);advance(465);assert(Math.abs(io.currents.unit)<1e-3);assert(io.capState.unit.peak<5);return 'Courant établi, puis coupure amortie par la diode'
 case 'remote':matches(print(),'0');unit.value=8;advance(510);matches(print(),'8');return 'Deux touches reçues par le récepteur local'
 case 'matrix':matches(vm.matrix[0],'rgb(0,255,64)');matches(signalPin(unit,'DIN'),4);return 'Couleur du pixel 0 et raccordement de DIN'
 case 'lcd':case 'oled':assert(busReady(unit));matches((vm.lcd||vm.screen).trim(),'Bonjour');return 'Texte et séparation de SDA et SCL'
 case 'caption':matches(unit.note,'Montage A');return 'Texte conservé dans le projet'
 case 'wifi':matches(print(),'1');unit.enabled=false;advance(510);matches(print(),'0');return 'Détection puis arrêt du réseau virtuel local'
 case 'logoMark':assert.equal(pins[t].length,0);return 'Repère graphique local sans borne électrique'
 case 'customChip':matches(pins[t].length,32);litThenOff();return 'XOR local entre P1 et P2 vers P3, sans code externe'
 default:throw Error('Essai manquant pour '+t)
 }
 }
 let failures=0
 for(const t of Object.keys(pins)){
 try{
 const fixture=testProject(t)
 load(fixture);advance(40)
 const result=check(t)
 if(exchangeTypes[t]){
 const diagram=diagramData(fixture,fixture.activeFile==='main.py')
 const data=fromDiagram(diagram,fixture.files)
 assert.deepEqual(data.wires.map(w=>w.slice(0,3)),fixture.wires.map(w=>w.slice(0,3)))
 assert(data.parts.some(p=>p.type===t))
 data.activeFile=fixture.activeFile
 load(data);advance(40);check(t)
 }
 rows.push({t,level:fixtureSupport(t),name:catalog[t].name,id:exchangeTypes[t]||'',n:pins[t].length,result})
 console.log('OK',t,result)
 }catch(e){failures++;console.error('ÉCHEC',t,e.stack?.slice(0,270))}
 }
 assert.equal(failures,0)
 const chip=testProject('shiftIn')
 chip.wires=chip.wires.filter(w=>w[0]!=='unit:PL')
 chip.wires.push(['unit:Q7','cpu:l3',2,[]],['unit:PL','cpu:l5',2,[]],['unit:CP','cpu:l4',2,[]],['unit:D6','cpu:l0',2,[]])
 chip.files['sketch.ino']='void setup(){digitalWrite(6,LOW);digitalWrite(6,HIGH);} void loop(){Serial.println(shiftIn(4,5,MSBFIRST));delay(100);}'
 load(chip);advance(20);assert.equal(vm.log[0].text.trim(),'128')
 // Exemples saisis directement dans le vocabulaire du format externe.
 const real={version:1,editor:'wokwi',author:'Essai',serialMonitor:{display:'always'},parts:[
 {id:'mcu',type:'board-esp32-s3-devkitc-1',attrs:{env:'micropython'}},
 {id:'btn',type:'wokwi-pushbutton',attrs:{bounce:'0',color:'blue'}},
 {id:'led',type:'wokwi-led',attrs:{color:'red'}},
 {id:'r',type:'wokwi-resistor',rotate:90,attrs:{value:'220'}},
 {id:'bb',type:'wokwi-breadboard-half'},
 {id:'u',type:'chip-demo',attrs:{param:'A'}}
 ],connections:[
 ['btn:1.l','mcu:GND.1','green',['v-10','h20','*','h-5']],
 ['btn:2.r','mcu:4','green',[]],
 ['mcu:15','r:1','red',[]],['r:2','bb:12t.d','',['$bb']],['bb:12t.a','led:A','red',[]],
 ['led:C','mcu:GND.2','black',[]],['mcu:TX','$serialMonitor:RX','',[]],['u:ENABLE','mcu:5','violet',[]]]}
 const imported=fromDiagram(real,{'main.py':redExample().files['main.py'],'libraries.txt':'test\n'})
 assert.deepEqual(diagramData(imported,true),real)
 assert.equal(imported.wires[0][3].length,3)
 assert(imported.wires[3][8])
 load(imported);pressed.add('btn');advance(140)
 assert(io.lights().led>0)
 pressed.clear();advance(140);assert.equal(io.lights().led,0)
 imported.parts[3].value=1000
 const edited=diagramData(validateProject(imported),true)
 assert.equal(edited.parts[3].attrs.value,'1000')
 for(const w of real.connections)assert(edited.connections.some(a=>JSON.stringify(a)===JSON.stringify(w)))
 assert.equal(edited.parts[1].attrs.bounce,'0')
 assert.throws(()=>fromDiagram({...real,connections:[['mcu:666','led:A','red',[]]]}),/Broche/)
 const two=fromDiagram({version:1,parts:[{type:'wokwi-arduino-uno',id:'a'},{type:'wokwi-arduino-nano',id:'b'}],connections:[['a:4','b:4','green',[]]]})
 assert.equal(two.parts.length,2)
 const short=fromDiagram({version:1,parts:[{type:'wokwi-vcc',id:'v'},{type:'wokwi-gnd',id:'g'}],connections:[['v:VCC','g:GND','red',[]]]})
 ;({parts,wires}=short)
 assert.throws(()=>network(new Set()).lights(),/Court-circuit/)
 rows.aside=[...asideModels]
 return rows
}
const mapped=rows.filter(r=>r.id)
console.log(rows.length+' essais · '+mapped.length+' conversions locales · '+new Set(mapped.map(r=>r.id)).size+' identifiants distincts · '+mapped.filter(r=>r.level==='GPIO').length+' cartes')
if(process.argv.includes('--rapport')){
 const {writeFileSync}=require('node:fs')
 writeFileSync(join(__dirname,'..','js','results.js'),'const results='+JSON.stringify(rows.filter(r=>!rows.aside.includes(r.t)),null,1)+'\n')
}
