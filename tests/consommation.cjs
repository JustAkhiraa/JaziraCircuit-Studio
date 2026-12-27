// Exécuter avec node tests/consommation.cjs. Temps par état, courants des fiches, moyenne, batterie, et veille du Pico.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
files.push('library-index','libraries')
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>({getItem:()=>null,setItem(){},removeItem(){},key:()=>null,length:0})
function checks(){
 const same=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b)
 const advance=ms=>{const end=vm.now+ms;let n=0;while(vm.now<end-1e-9&&++n<4000)runTo(Math.min(end,vm.now+25),false)}
 const lines=()=>vm.log.map(e=>e.text).join('').trim().split(/\r?\n/),tips=()=>JSON.stringify([...vm.tips||[]])
 const board=(type,text,ms,pin)=>{
  const name=/^(?:import|from)/.test(text)?'main.py':'sketch.ino',at=n=>'A:'+pins[type].find(p=>p.num===n).id,gnd='A:'+pins[type].find(p=>p.net==='GND').id
  parts=[{id:'A',type,x:0,y:0,rot:0,active:true},{id:'B',type:'button',x:300,y:0,rot:0}];wires=pin==null?[]:[['B:1',at(pin),2,[]],['B:2',gnd,1,[]]]
  lab={};files={[name]:text};activeFile=name;code.value=text;vm=null;pressed=new Set();prepareRun();advance(ms)
 }
 const bill=(o={})=>{const r=powerReport(vm,o);assert.ok(Math.abs(r.total-vm.now)<1e-6,'tout le temps est compté : '+r.total+' sur '+vm.now);return {...r,by:Object.fromEntries(r.rows.map(x=>[x.state,x]))}}
 const near=(a,b,part,what)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*part,what+' : '+a+' au lieu de '+b)
 let r

 // ── États et moyennes, vérifiés à la main avec les courants de la fiche ──
 board('esp','void setup(){}\nvoid loop(){delay(1000);}',5000);r=bill({cap:300});near(r.mean,30,.01,'delay()');near(r.hours,10,.01,'batterie')
 board('esp','void setup(){setCpuFrequencyMhz(80);}\nvoid loop(){}',300);near(bill().mean,31,.02,'80 MHz en calcul')
 board('esp','void setup(){delay(100);esp_sleep_enable_timer_wakeup(10000000);esp_deep_sleep_start();}\nvoid loop(){}',62000);r=bill();near(r.by.deep.ms,60000,.01,'temps en veille profonde');near(r.by.deep.ma,.01,1e-9,'10 µA')
 near(r.mean,(r.by.run.ms*68+r.by.idle.ms*30+r.by.deep.ms*.01)/62000,1e-9,'moyenne pondérée');assert.ok(r.mean<3)
 board('s3','void setup(){}\nvoid loop(){delay(500);esp_sleep_enable_timer_wakeup(4500000);esp_light_sleep_start();}',20000);r=bill({extra:1});near(r.by.light.ma,.24,1e-9,'veille légère');near(r.mean-bill().mean,1,1e-6,'reste de la carte')
 board('esp','#include <WiFi.h>\nvoid setup(){WiFi.begin("Wokwi-GUEST","");}\nvoid loop(){delay(100);}',4000);r=bill();near(r.mean,100,.02,'Wi-Fi en écoute');same(r.links,['wifi'])
 board('c3','from time import sleep\nwhile True:\n    sleep(0.5)',2000);near(bill().mean,16,.02,'MicroPython')

 // ── AVR : delay() tourne en rond, la puce ne se repose qu'avec sleep_mode() ──
 board('uno','void setup(){}\nvoid loop(){delay(100);}',1000);near(bill().mean,9.5,1e-6,'Uno')
 board('uno','#include <LowPower.h>\nvoid setup(){}\nvoid loop(){delay(100);LowPower.powerDown(SLEEP_1S,ADC_OFF,BOD_OFF);}',11000);r=bill();near(r.by.down.ms,10000,.02,'temps endormi');near(r.by.down.ma,.0065,1e-9,'chien de garde compté');assert.ok(r.mean<1)
 board('uno','#include <avr/sleep.h>\nvoid setup(){set_sleep_mode(SLEEP_MODE_IDLE);}\nvoid loop(){sleep_mode();}',500);r=bill();assert.ok(r.by.nap.part>.9);near(r.by.nap.ma,2.4,1e-9,'mode idle')

 // ── Rien d'inventé : un courant non publié reste vide, sauf si la personne l'a mesuré ──
 board('p4','void setup(){}\nvoid loop(){delay(100);}',500);assert.equal(bill({cap:100}).mean,null);assert.equal(bill({cap:100}).hours,null);near(bill({run:50}).mean,50,1e-9,'courant mesuré')
 same(cleanPower({cap:2000,extra:-1,run:'x',autre:3}),{cap:2000});assert.equal(cleanPower({cap:0}),null);assert.equal(cleanPower(null),null)
 same(validateProject({parts:[{id:'A',type:'uno',x:0,y:0,rot:0}],wires:[],files:{'sketch.ino':''},lab:{power:{cap:1200,run:-3}}}).lab.power,{cap:1200})
 same([powerText(.0001),powerText(.24),powerText(9.5),powerText(68)],['0,1 µA','240 µA','9,5 mA','68 mA'])

 // ── Pico en MicroPython (ports/rp2/modmachine.c) ──
 board('pico','import machine,time\nwhile True:\n    print(time.ticks_ms())\n    machine.lightsleep(1000)',3500);same(lines(),['0','1000','2000','3000']);near(bill().mean,1.3,.01,'lightsleep')
 // Sans durée, l'horloge s'arrête : ticks_ms() ne bouge pas, et seule une broche réveille.
 board('pico','import machine,time\nb=machine.Pin(15,machine.Pin.IN,machine.Pin.PULL_UP)\nb.irq(lambda p:None,machine.Pin.IRQ_FALLING)\nwhile True:\n    print(time.ticks_ms())\n    machine.lightsleep()\n    time.sleep(0.1)',5000,15);same(lines(),['0']);pressed.add('B');advance(300);same(lines(),['0','100']);near(bill().by.dormant.ma,.8,1e-9,'dormant')
 board('pico','import machine\nprint(machine.reset_cause())\nmachine.deepsleep(2000)',2500);same(lines().filter(l=>/^\d$/.test(l)),['1','3'])
 board('pico','import machine\nmachine.lightsleep()',100);assert.match(tips(),/aucune n’est surveillée/)
 console.log('Consommation : états, moyennes, batterie, AVR, valeurs non publiées et Pico OK')
}
runInNewContext(source+`
;var code={value:''},vm,io,lastSample,lastLog,samples,lastPress,pressed=new Set(),toast=()=>{},testButton=()=>null
;(${checks.toString()})()`,{assert,console,structuredClone,TextEncoder,TextDecoder,localStorage:store(),sessionStorage:store()})
