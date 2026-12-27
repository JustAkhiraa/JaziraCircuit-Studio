// Fonctions des broches, façons de les nommer, insertion d'une pièce sur un fil et faisceaux (points 16, 17, 24 et 26).
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const files=eval(readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=(\[[^\]]*\])/)[1])
for(const f of ['routing','wire-insert'])if(!files.includes(f))files.push(f)
const stubs=';const code={value:""};let io,vm,running=false,selected="",frame=0;const render=()=>{},controls=()=>{},state=()=>{},save=()=>{},halt=()=>{},toast=()=>{},traceTick=()=>{};\n'
const source=files.map(n=>readFileSync(join(root,'js',n+'.js'),'utf8')).join('\n;\n')+stubs+`
const board=(type,extra=[],links=[])=>{parts=[{id:'cpu',type,x:0,y:0},...extra];wires=links;selected=''}
const at=(type,n)=>'cpu:'+pins[type].find(p=>p.num===n).id
const label=(type,l)=>'cpu:'+pins[type].find(p=>p.label===l||p.name===l).id
const jobs=(type,n)=>pinJobs(type,pins[type].find(p=>p.num===n)).map(j=>j.kind+' '+j.text)
const run=(type,text,ms=5)=>{io=network(new Set());vm=machine(text,io);vm.advance(ms);return {level:io.level,pwm:io.pwm,modes:io.modes,tip:[...(vm.tips||new Map()).values()].join(' ')}}
;({board,at,label,jobs,run,pins,models,pinJobs,pinSpot,pinInCode,pinCalled,pinCan,pinRole,canInsert,seriesPins,insertOnWire,wireSides,wireBackwards,busGroups,bundleLines,network,endpoint,
 python(type,text){io=network(new Set());vm=machine(micropython({'main.py':text}),io);vm.advance(20);return vm},
 parts:()=>parts,wires:()=>wires,setWires(w){wires=w},validateProject:typeof validateProject==='function'?validateProject:null})`
const sandbox={console,localStorage:{getItem:()=>null,setItem(){},removeItem(){},key:()=>null,length:0},sessionStorage:{getItem:()=>null,setItem(){}},setTimeout,clearTimeout,TextEncoder,TextDecoder,structuredClone,crypto:globalThis.crypto,performance,register(){},navigator:{userAgent:'Essai'}}
const S=runInNewContext(source,sandbox)
const same=(a,b,...m)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b,...m)
let done=0;const group=(name,fn)=>{try{fn();done++}catch(e){console.error('✗ '+name);throw e}}

group('fonctions des broches',()=>{
 // Uno : digitalPinHasPWM() du cœur AVR.
 same(S.pins.uno.filter(p=>S.pinCan('uno',p,'pwm')).map(p=>p.num).sort((a,b)=>a-b),[3,5,6,9,10,11])
 same([...new Set(S.pins.mega.filter(p=>S.pinCan('mega',p,'pwm')).map(p=>p.num))].sort((a,b)=>a-b),[2,3,4,5,6,7,8,9,10,11,12,13,44,45,46])
 // ESP32 : ADC2 existe aussi (oublié avant le 24 décembre), GPIO 34 à 39 en entrée seulement.
 assert.ok(S.jobs('esp',4).includes('adc ADC')&&S.jobs('esp',27).includes('adc ADC'),'ADC2')
 assert.ok(!S.jobs('esp',34).some(j=>j.startsWith('pwm'))&&S.jobs('esp',34).some(j=>j.startsWith('garde')))
 assert.ok(S.jobs('esp',21).includes('i2c SDA')&&S.jobs('esp',22).includes('i2c SCL'))
 // Pico : tableau du RP2040.
 for(const [n,want] of [[0,'uart UART0 TX'],[5,'i2c I2C0 SCL'],[7,'spi SPI0 MOSI'],[9,'uart UART1 RX'],[13,'uart UART0 RX'],[15,'pwm PWM7B'],[19,'spi SPI0 MOSI'],[26,'adc ADC0'],[27,'i2c I2C1 SCL'],[28,'uart UART0 TX']])assert.ok(S.jobs('pico',n).includes(want),'GP'+n+' '+want+' : '+S.jobs('pico',n))
 // Nucleo : PeripheralPins.c du cœur STM32.
 assert.ok(!S.jobs('stm64',4).some(j=>j.startsWith('pwm'))&&S.jobs('stm64',5).includes('pwm PWM'))
 // Cartes Linux : mêmes tables que la simulation.
 assert.ok(S.jobs('pi4',2).includes('i2c I2C1 SDA')&&S.jobs('pi5',18).some(j=>j.startsWith('pwm')))
 assert.ok(S.jobs('bone',914).some(j=>j.startsWith('pwm'))&&S.jobs('bone',939).some(j=>j.startsWith('adc')))
 // Chaque carte a au moins une masse ou une alimentation repérée, et aucune fonction n'est vide.
 for(const t of S.models)for(const p of S.pins[t])for(const j of S.pinJobs(t,p))assert.ok(j.text&&j.kind,t+' '+p.id)
 for(const t of S.models)assert.ok(S.pins[t].some(p=>S.pinCan(t,p,'masse')),t+' : masse')
})
group('numérotation',()=>{
 const pin=(t,n)=>S.pins[t].find(p=>p.num===n)
 assert.equal(S.pinSpot('pico',pin('pico',0)),'1');assert.equal(S.pinSpot('pico',pin('pico',15)),'20');assert.equal(S.pinSpot('pico',pin('pico',16)),'21');assert.equal(S.pinSpot('pico',pin('pico',28)),'34')
 assert.equal(S.pinSpot('tiny',pin('tiny',0)),'5');assert.equal(S.pinSpot('tiny',pin('tiny',5)),'1')
 assert.equal(S.pinSpot('pi4',pin('pi4',21)),'40');assert.equal(S.pinSpot('bone',pin('bone',914)),'P9.14')
 assert.equal(S.pinSpot('esp',pin('esp',13)),'haut 3')
 assert.equal(S.pinInCode('uno',pin('uno',14)),'A0');assert.equal(S.pinInCode('bone',pin('bone',914)),'P9_14');assert.equal(S.pinInCode('esp',pin('esp',21)),'21')
 for(const t of S.models){const seen=S.pins[t].map(p=>S.pinSpot(t,p));assert.equal(new Set(seen).size,seen.length,t+' : deux broches à la même position')}
})
group('la vraie carte refuse',()=>{
 S.board('uno')
 let r=S.run('uno','void setup(){analogWrite(2,100);analogWrite(4,200);analogWrite(3,100);}void loop(){}')
 assert.equal(r.level[2],0,'sous 128 : 0');assert.equal(r.level[4],5,'à partir de 128 : 1');assert.ok(r.pwm[3]>.39&&!(2 in r.pwm)&&!(4 in r.pwm));assert.match(r.tip,/pas de PWM.*3, 5, 6, 9, 10, 11/)
 S.board('esp')
 r=S.run('esp','void setup(){pinMode(34,OUTPUT);digitalWrite(34,HIGH);pinMode(25,OUTPUT);digitalWrite(25,HIGH);}void loop(){}')
 assert.ok(!(34 in r.level)&&r.level[25]===3.3);assert.match(r.tip,/entrée seulement/)
 r=S.run('esp','void setup(){pinMode(35,INPUT_PULLUP);}void loop(){}');assert.equal(r.modes[35],0);assert.match(r.tip,/pas de résistance de rappel/)
 assert.throws(()=>{const vm=S.python('esp','from machine import Pin\nPin(34,Pin.OUT)\n');if(vm.error)throw vm.error},/pin can only be input/)
 // Les autres puces gardent leurs broches 34 et plus.
 S.board('s3');r=S.run('s3','void setup(){pinMode(38,OUTPUT);digitalWrite(38,HIGH);}void loop(){}');assert.equal(r.level[38],3.3)
})
group('insertion sur un fil',()=>{
 // D13 vers la masse : la LED s'insère dans le bon sens, quel que soit le sens du fil.
 for(const flip of [false,true]){
  S.board('uno');const a=S.at('uno',13),g=S.label('uno','GND');S.setWires([flip?[g,a,2,[],'Net']:[a,g,2,[],'Net']])
  const led=S.insertOnWire('led',0),w=S.wires();assert.equal(w.length,2);assert.equal(w[0][4],'Net')
  const net=S.network(new Set());assert.equal(net.root(led.id+':A'),net.root(a),'anode côté sortie');assert.equal(net.root(led.id+':K'),net.root(g),'cathode côté masse')
 }
 // Une résistance puis une LED sur le même fil : elles restent en série.
 S.board('uno');const a=S.at('uno',13),g=S.label('uno','GND');S.setWires([[a,g,2,[]]])
 const r=S.insertOnWire('res',0);assert.equal(r.value,220);const l=S.insertOnWire('led',1);assert.equal(S.wires().length,3)
 const net=S.network(new Set());assert.equal(net.root(r.id+':2'),net.root(l.id+':A'));assert.equal(net.root(l.id+':K'),net.root(g));assert.notEqual(net.root(a),net.root(g))
 // Un fil vertical tourne la pièce ; les coudes gardent leur côté.
 S.board('uno',[{id:'g',type:'ground',x:600,y:600}]);S.setWires([[S.at('uno',13),'g:'+S.pins.ground[0].id,3,[[600,-60],[600,300]],'','',false]])
 const v=S.insertOnWire('res',0,[600,100]),two=S.wires();assert.equal(v.rot,90);assert.ok(Math.abs(v.x-600)<=1&&Math.abs(v.y-100)<=1);assert.equal(two[0][3].length,1);assert.equal(two[1][3].length,1)
 const ends=[S.endpoint(v.id+':1'),S.endpoint(v.id+':2')];assert.ok(ends[0][1]<ends[1][1],'la première borne regarde le départ')
 // Toutes les pièces proposées s'insèrent, et leurs deux bornes sont distinctes.
 for(const type of Object.keys(S.seriesPins)){S.board('uno');S.setWires([[S.at('uno',8),S.label('uno','GND'),2,[]]]);const p=S.insertOnWire(type,0),n=S.network(new Set()),[x,y]=S.seriesPins[type];assert.ok(p,type);if(type!=='toggle')assert.notEqual(n.root(p.id+':'+x),n.root(p.id+':'+y),type+' ne ferme pas le fil')}
 assert.equal(S.canInsert('servo'),false)
})
group('faisceaux par bus',()=>{
 S.board('uno',[{id:'o',type:'oled',x:500,y:0}])
 const o=l=>'o:'+S.pins.oled.find(p=>(p.label||p.id)===l).id
 S.setWires([[S.label('uno','GND'),o('GND'),1,[]],[S.label('uno','5V'),o('VCC'),0,[]],[S.at('uno',18),o('SDA'),4,[]],[S.at('uno',19),o('SCL'),3,[]],[S.at('uno',2),S.at('uno',3),2,[]]])
 same(S.busGroups().map(g=>[g.name,g.list]),[['Alimentation',[0,1]],['I²C',[2,3]]])
 S.wires()[2][5]='Écran';S.wires()[3][5]='Écran';same(S.bundleLines('Écran').map(l=>[l.i,l.bus,l.twin]),[[2,'I²C',false],[3,'I²C',false]])
 same(S.busGroups().map(g=>g.name),['Alimentation'],'un faisceau nommé ne change pas')
})
console.log('Fonctions des broches, numérotation, broches refusées, insertion sur un fil et faisceaux vérifiés ('+done+' groupes).')
