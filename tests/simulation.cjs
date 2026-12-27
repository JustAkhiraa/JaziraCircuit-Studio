// Exécuter avec node tests/simulation.cjs. Aucun module externe.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=['draw','model','boards','solver','board-specs','rp1','pinmux','pin-jobs','trace','live-faults','net','rfid-lib','badge-memory','servo-lib','display-lib','files','files-arduino','files-python','sleep','sleep-python','touch-sense','power','avr-names','avr-registers','avr-sleep','tft-lib','net-socket','net-async','ble','ble-phone','ble-arduino','radio154','zigbee','thread','zigbee-arduino','thread-arduino','net-arduino','net-time','arduino-json','serial','net-python','cpp','kit-lib','sensor-lib','light-lib','debugger','engine','electric','programs','modules','plan','schema','oled-lib','display-bus','lcd-view']
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n')
runInNewContext(source+'\n('+verify.toString()+')()', {assert})
console.log('Simulation vérifiée.')

function verify(){
 assert.equal(pins.esp.length,30)
 assert.equal(models.length,16)
 assert.deepEqual(models.map(t=>pins[t].length).join(','),'30,38,32,30,40,40,40,40,26,26,40,40,92,92,16,26')
 assert.equal(pins.orange5[2].num,47)
 assert.equal(pins.orange3[2].num,229)
 assert.equal(pins.pi5[2].num,2)
 assert.equal(pins.bone[2].name,'P8.3 · GPIO 3')
 const linked=network(new Set()).root
 assert.equal(pins.half.filter(p=>linked('board:'+p.id)===linked('cpu:b0')).length,25)
 assert.equal(linked('board:j7'),linked('R:1'))
 assert.notEqual(linked('board:j7'),linked('board:a7'))
 assert.equal(planNets().root('R:2'),planNets().root('D:A')) // dessin du schéma : tests/schema.cjs
 const py=network(new Set(['B']))
 machine(pythonSource(pyExample),py).advance(80)
 assert.equal(py.read(4),3.3)
 const echo=machine('void setup(){} void loop(){if(Serial.available()){Serial.print(Serial.readString());}delay(1);}',py)
 echo.rx='bonjour'
 echo.advance(1100) // readString() attend une seconde que le message soit fini, comme sur une vraie carte.
 assert.equal(echo.log[0].text,'bonjour')
 assert.equal(echo.rx,'')
 assert.equal(pins.full.length,830)
 assert.equal(pins.half.length,400)
 const resting=network(new Set())
 const vm=machine(initialCode,resting)
 vm.advance(100)
 assert.equal(resting.read(18),3.3)
 assert.equal(resting.lights().D,0)
 const pushed=network(new Set(['B']))
 const vm2=machine(initialCode,pushed)
 vm2.advance(130)
 assert.equal(vm2.log.length,3)
 assert.equal(vm2.log[2].t,100)
 assert.equal(vm2.log[0].text,'LED allumée\n')
 assert.equal(vm2.baud,115200)
 assert.equal(pushed.read(18),0)
 // Chute supposée de 1,9 V. Luminosité maximale à 8 mA.
 const current=(3.3-1.9)/220
 assert.ok(Math.abs(current-.006363636)<1e-8)
 assert.ok(Math.abs(pushed.lights().D-current/.008)<1e-6)
 part('R').value=440
 assert.ok(Math.abs(networkLit()-.5*pushed.lights().D)<1e-6)
 function networkLit(){
 const n=network(new Set(['B']))
 n.level[4]=3.3
 return n.lights().D
 }
 part('R').value=220
 part('B').y-=9
 const disconnected=network(new Set(['B']))
 disconnected.modes[18]=2
 assert.equal(disconnected.read(18),3.3)
 part('B').y+=9
 const pwm=machine('void setup(){pinMode(4,OUTPUT);} void loop(){analogWrite(4,128);Serial.print(analogRead(4));delay(30);Serial.println(millis());}',resting)
 pwm.advance(31)
 assert.equal(pwm.log[0].text,'4095')
 assert.equal(pwm.log[1].text,'30\n')
 wires.push(['cpu:t0','cpu:b1',1,[]])
 assert.throws(()=>network(new Set()).lights(),/Court-circuit/)
 assert.throws(()=>compile(initialCode.replace('4;','4')),err=>err.line===2)
 assert.throws(()=>compile('void setup(){} void loop(){'),/Vérifie/)
}
