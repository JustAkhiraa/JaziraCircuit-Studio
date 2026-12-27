// Essais hors ligne du câblage, du tracé et des conversions.
const fs=require('node:fs'),vmHost=require('node:vm'),path=require('node:path')
const assert=require('node:assert/strict')
const files=['draw','model','boards','solver','board-specs','rp1','pinmux','pin-jobs','trace','live-faults','net','rfid-lib','badge-memory','servo-lib','display-lib','files','files-arduino','files-python','sleep','sleep-python','touch-sense','power','avr-names','avr-registers','avr-sleep','tft-lib','net-socket','net-async','ble','ble-phone','ble-arduino','radio154','zigbee','thread','zigbee-arduino','thread-arduino','net-arduino','net-time','arduino-json','serial','net-python','cpp','kit-lib','sensor-lib','light-lib','debugger','engine','electric','programs','modules','plan','schema','workshop','versions','board-tools','ledc','extra','logic','editor-tools','bench','scenario','training','inspector','esp-family','python-translate','esp32-examples','starters','next-boards','pinouts','compat','peripherals','exchange','led-help','buses','scenarios','hardware-art','portable','devices','collection','analysis-tools','routing','oled-lib','display-bus','lcd-view']
const source=files.map(name=>fs.readFileSync(path.join(__dirname,'..','js',name+'.js'),'utf8')).join('\n')
vmHost.runInNewContext(source+'\n;('+verify.toString()+')()', {assert,console})
function verify(){
 const ports=t=>pins[t].map(p=>exchangePin(t,p))
 const sorted=t=>pins[t].slice().sort((a,b)=>a.y-b.y||a.x-b.x).map(p=>exchangePin(t,p)).join(' ')
 let count=0
 for(const [t,list] of Object.entries(pins)){
 const [l,h,w,b]=catalog[t].box.split(' ').map(Number)
 const ids=new Set(),xy=new Set()
 for(const k of list){
 assert.ok(k.x>=l&&k.x<=l+w&&k.y>=h&&k.y<=h+b,t+':'+k.id+' hors cadre')
 assert(!ids.has(k.id),t+':'+k.id)
 assert(!xy.has(k.x+','+k.y),t+' collision '+k.id)
 ids.add(k.id);xy.add(k.x+','+k.y);count++
 }
 if(!exchangeTypes[t])continue
 assert.equal(new Set(ports(t)).size,list.length,t+' alias en double')
 const card=models.includes(t)
 const data={parts:[{id:'p',type:t,x:50,y:0,value:220,rowContacts:true,anodeRight:true,common:'anode'},{id:'r',type:'res',x:2000,y:500,value:1000}],wires:list.map(k=>['p:'+k.id,'r:1',3,[]])}
 if(!card)data.parts.push({type:'s3',id:'cpu',x:350,y:0})
 const output=diagramData(data,true),rebuilt=fromDiagram(output)
 assert.deepEqual(rebuilt.wires.map(w=>w.slice(0,3)),data.wires.map(w=>w.slice(0,3)),t)
 }
 console.log(Object.keys(pins).length+' profils, '+count+' bornes. Conversion locale de '+Object.keys(exchangeTypes).length+' références.')
 assert.equal(sorted('button'),'1.l 1.r 2.l 2.r')
 assert.equal(sorted('seven'),'G F COM.2 A B E D COM.1 C DP')
 assert.equal(sorted('dht'),'VCC SDA NC GND')
 assert.equal(sorted('stick'),'VCC VERT HORZ SEL GND')
 assert.equal(sorted('encoder'),'CLK DT SW VCC GND')
 assert.equal(sorted('servo'),'GND V+ PWM')
 assert.equal(sorted('oled'),'GND VCC SCL SDA')
 assert.equal(sorted('lcd'),'GND VCC SDA SCL')
 assert.equal(sorted('rfid'),'SDA SCK MOSI MISO IRQ GND RST 3.3V')
 assert.equal(sorted('buzz'),'1 2')
 assert.equal(sorted('ldr'),'VCC GND DO AO')
 assert.equal(sorted('sonar'),'VCC TRIG ECHO GND')
 assert.equal(sorted('matrix'),'GND VCC DIN DOUT')
 assert.equal(sorted('bipolar'),'A- A+ B+ B-')
 assert.equal(sorted('keypad'),'R1 R2 R3 R4 C1 C2 C3 C4')
 assert.equal(ports('half')[0],'1t.a')
 assert.equal(ports('full')[629],'63b.j')
 assert.equal(ports('nano').length,36)
 assert.equal(ports('mega').length,85)
 assert.equal(ports('pico')[22],'GND.1')
 const rebuilt=fromDiagram(diagramData({parts,wires},false))
 assert.equal(rebuilt.wires.length,14)
 const down=()=>network(new Set(['B'])),up=()=>network(new Set())
 ;({parts,wires}=rebuilt)
 const circuit=down()
 machine(initialCode,circuit).advance(130)
 assert.ok(circuit.lights().D>0)
 for(const [ohms,expected] of [[1,'marron noir or or'],[10,'marron noir noir or'],[220,'rouge rouge marron or'],[330,'orange orange marron or'],[1000,'marron noir rouge or'],[4700,'jaune violet rouge or'],[10000,'marron noir orange or'],[999,'blanc blanc blanc noir or']]){
 assert.equal(bandInfo(ohms).names.join(' '),expected)
 }
 assert.equal(bandInfo(1234),null)
 for(const data of [redExample(),exampleProject(0),exampleProject(1),starterData('nano','ino','Essai',true)]){
 ;({parts,wires}=data)
 for(const rotation of [0,90,180,270]){
 part('D').rot=rotation
 for(const w of wires){
 const pts=wirePoints(w,wireScene())
 assert.deepEqual(pts[0],endpoint(w[0]));assert.deepEqual(pts.at(-1),endpoint(w[1]))
 for(let i=1;i<pts.length;i++)assert(pts[i][0]===pts[i-1][0]||pts[i][1]===pts[i-1][1])
 }
 }
 }
 const ex=redExample()
 ;({parts,wires}=ex)
 assert(endpoint('D:A')[0]>endpoint('D:K')[0])
 assert.equal(up().root('B:1'),up().root('B:3'))
 assert.notEqual(up().root('B:1'),up().root('B:4'))
 assert.equal(down().root('B:1'),down().root('B:4'))
 for(const r of [220,1000]){
 part('R').value=r
 const net=down()
 net.level[15]=3.3;net.lights()
 assert(Math.abs(net.currents.D-1.4/r)<1e-8)
 }
 const template=(type,keys=[],extra={})=>{
 parts=[{type:'s3',id:'cpu',x:300,y:0},{id:'p',type,x:0,y:0,...extra}]
 wires=keys.map(k=>{const [key,end]=k.split(' ');return ['p:'+key,'cpu:'+end,2,[]]})
 return up()
 }
 const power=['GND r0','VCC l0']
 let net=template('stick',[...power,'X l3','Y l7'],{xAxis:0,yAxis:100})
 assert.equal(net.read(4),3.3);assert.equal(net.read(15),0)
 net=template('ldr',[...power,'DO l3','SIG l7'],{lux:2})
 assert.equal(net.read(4),3.3);assert.ok(net.read(15)>3)
 part('p').lux=1000
 assert.equal(net.read(4),0);assert.ok(net.read(15)<1)
 net=template('keypad',[],{key:'5'})
 assert.equal(net.root('p:R2'),net.root('p:C2'))
 net=template('relay')
 assert.equal(net.root('p:COM'),net.root('p:NC'))
 part('p').closed=true;net=up()
 assert.equal(net.root('p:COM'),net.root('p:NO'))
 net=template('seven',['COM2 l0','DP r0'])
 const get=k=>net.voltage('p:'+k)
 assert.equal(displayLevel({common:'anode'},get,'DP'),1)
 assert.equal(displayLevel({common:'anode'},get,'A'),0)
 net=template('rgb',['COM r0','G l0'])
 assert.equal(displayLevel({common:'cathode'},get,'G'),1)
 net=template('sonar',[...power,'ECHO l7','TRIG l3'],{distance:120})
 const src='void setup(){}void loop(){digitalWrite(4,HIGH);delayMicroseconds(10);digitalWrite(4,LOW);Serial.println(pulseIn(15,HIGH));delay(60);}'
 function echo(){const engine=machine(src,net);engine.advance(50);return +engine.log[0].text}
 assert.equal(echo(),6960)
 wires.shift();net=up();assert.equal(echo(),0)
 net=template('stepper',[...power,'STEP l7','DIR l3'])
 machine('void setup(){digitalWrite(4,HIGH);} void loop(){digitalWrite(15,HIGH);digitalWrite(15,LOW);delay(10);}',net).advance(15)
 assert.equal(part('p').angle,3.6)
 const motor={}
 for(const state of [[1,0],[1,1],[0,1]])stepPhase(motor,k=>({'A+':state[0],'B+':state[1]})[k])
 assert.equal(motor.angle,1.8)
 console.log('Couleurs, tracés, plaque, LED, bouton, contacts et capteurs vérifiés.')
}
