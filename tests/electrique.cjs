// Exécuter avec node tests/electrique.cjs. Simulation électrique : points 31 à 40.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=['draw','model','boards','solver','board-specs','rp1','pinmux','pin-jobs','trace','live-faults','net','rfid-lib','badge-memory','servo-lib','display-lib','files','files-arduino','files-python','sleep','sleep-python','touch-sense','power','avr-names','avr-registers','avr-sleep','tft-lib','net-socket','net-async','ble','ble-phone','ble-arduino','radio154','zigbee','thread','zigbee-arduino','thread-arduino','net-arduino','net-time','arduino-json','serial','net-python','cpp','kit-lib','sensor-lib','light-lib','debugger','engine','electric','programs','modules','plan','schema','workshop','versions','board-tools','ledc','extra','logic','editor-tools','bench','scenario','training','inspector','esp-family','python-translate','pymini','micro-async','micro-bus','ble-python','pi-python','linux-python','micropython','esp32-examples','starters','next-boards','pinouts','compat','peripherals','exchange','led-help','buses','scenarios','hardware-art','portable','devices','collection','analysis-tools','routing','projects','oled-lib','display-bus','lcd-view','home','autosave','selection','circuit-read','electric-lab','motor-model'];files.push('exercises')
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n;\n')
function memoryStorage(){
 const data=new Map()
 return {get length(){return data.size},key:i=>[...data.keys()][i]??null,getItem:k=>data.has(k)?data.get(k):null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k),clear:()=>data.clear()}
}
runInNewContext(source+'\n;('+verify.toString()+')()',{assert,localStorage:memoryStorage(),sessionStorage:memoryStorage(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout,console})
console.log('Diodes en série, mauvais contacts, charge RC, ponts chargés, sondes, bobine, démarrage, point de repos, balayage, calcul instable, seuils et moteurs sous charge vérifiés.')

function verify(){
 const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,(msg||'')+' : '+a+' au lieu de '+b)
 const pinOf=(type,label)=>pins[type].find(p=>p.label===label).id
 // Montage alimenté par la broche 5V d'une Uno. Les fils sont donnés en paires de bornes.
 const build=(list,links,board='uno')=>{
  parts=[{id:'U',type:board,x:0,y:0,rot:0},...list.map(p=>({x:0,y:0,rot:0,...p}))]
  wires=links.map(([a,b])=>[a,b,0,[]])
  lab={}
 }
 const V5='U:'+pinOf('uno','5V'),G='U:'+pinOf('uno','GND')

 // Correction : deux LED rouges en série sur 5 V conduisent (5 − 3,8) / 100 = 12 mA ; sur 3,3 V, rien.
 build([{id:'R',type:'res',value:100},{id:'L1',type:'led',color:'#f3262c'},{id:'L2',type:'led',color:'#f3262c'}],[[V5,'R:1'],['R:2','L1:A'],['L1:K','L2:A'],['L2:K',G]])
 let net=network(new Set());net.setTime(1e9)
 near(net.probe().currents.L1*1000,12,.01,'LED en série')
 build([{id:'R',type:'res',value:100},{id:'L1',type:'led',color:'#f3262c'},{id:'L2',type:'led',color:'#f3262c'}],[['E:'+pinOf('esp','3V3'),'R:1'],['R:2','L1:A'],['L1:K','L2:A'],['L2:K','E:'+pinOf('esp','GND')]])
 parts[0]={id:'E',type:'esp',x:0,y:0,rot:0}
 net=network(new Set());net.setTime(1e9)
 assert.equal(net.probe().currents.L1,0)

 // 33. Mauvais contact : 100 Ω sur un fil d'une LED et de sa résistance de 220 Ω.
 const ledCircuit=()=>build([{id:'R',type:'res',value:220},{id:'D',type:'led',color:'#f3262c'}],[[V5,'R:1'],['R:2','D:A'],['D:K',G]])
 ledCircuit()
 const ideal=network(new Set()).probe().currents.D
 near(ideal*1000,3.1/220*1000,.01,'LED sans mauvais contact')
 contactSet(wires[0],100)
 assert.deepEqual(contactList().map(c=>c.r),[100])
 const bad=network(new Set()).probe()
 near(bad.currents.D*1000,3.1/320*1000,.01,'LED avec 100 Ω de contact')
 near(bad.currents.w0,bad.currents.D,1e-9,'même courant dans le contact')
 assert.equal(continuity(V5,'R:1').same,true,'un mauvais contact reste conducteur pour l’ohmmètre')
 contactSet(wires[0],0)
 assert.deepEqual(lab.contacts,{})
 near(network(new Set()).probe().currents.D,ideal,1e-12)
 // Rappel interne et mauvais contact vers la masse : 100 Ω tirent l'entrée vers 0, 1 MΩ la laissent haute.
 build([],[])
 parts[0]={id:'E',type:'esp',x:0,y:0,rot:0}
 const g4=pins.esp.find(p=>p.num===4).id,gnd='E:'+pinOf('esp','GND')
 wires=[['E:'+g4,gnd,0,[]]]
 for(const [ohm,expected] of [[100,3.3*100/45100],[1e6,3.3*1e6/1.045e6]]){
  contactSet(wires[0],ohm)
  net=network(new Set());net.states.get('E').modes[4]=2
  near(net.probe().volts.get(net.root('E:'+g4)),expected,1e-6,'rappel avec contact de '+ohm+' Ω')
 }

 // 31. Charge RC : 1 kΩ et 100 µF, τ = 100 ms, 63,2 % de 5 V à τ.
 build([{id:'R',type:'res',value:1000},{id:'C',type:'capacitor',capacitance:100}],[[V5,'R:1'],['R:2','C:1'],['C:2',G]])
 const rc=rcStep(benchNet(),'C')
 near(rc.tau,100,.01,'constante de temps');near(rc.vth,5,1e-6);near(rc.rth,1000,.01)
 near(rc.atTau.exp,5*(1-Math.exp(-1)),1e-9)
 assert.ok(Math.abs(rc.atTau.sim-rc.atTau.exp)/rc.atTau.exp<.005,'simulation à τ proche de l’attendu')
 near(rc.samples.at(-1).v,5*(1-Math.exp(-5)),.02,'quasi chargé à 5 τ')
 assert.match(rcStep(benchNet(),'C').error||'',/^$/)
 build([{id:'C',type:'capacitor',capacitance:100}],[[V5,'C:1'],['C:2',G]])
 assert.match(rcStep(benchNet(),'C').error,/résistance/)

 // Décharge RC, dans la simulation : valeurs exactes à 2 mV près, même quand la constante de temps vaut une milliseconde.
 const discharge=(uF,wait,body='digitalWrite(25,LOW);',more=[],links=[])=>{
  parts=[{id:'E',type:'esp',x:0,y:0,rot:0,active:true},{id:'R',type:'res',value:1000,x:0,y:0,rot:0},{id:'C',type:'capacitor',capacitance:uF,x:0,y:0,rot:0},...more]
  const gpio=n=>'E:'+pins.esp.find(p=>p.num===n).id,ground='E:'+pinOf('esp','GND')
  wires=[[gpio(25),'R:1',0,[]],['R:2','C:1',0,[]],['C:2',ground,0,[]],['C:1',gpio(34),0,[]],...links.map(([a,b])=>[a,b==='GND'?ground:b,0,[]])];lab={}
  const run=machine('void setup(){Serial.begin(115200);pinMode(25,OUTPUT);digitalWrite(25,HIGH);delay('+uF*20+');'+body+'for(int k=0;k<=6;k++){Serial.println(analogReadMilliVolts(34));'+wait+'}} void loop(){delay(10);}',network(new Set()))
  run.advance(uF*60);return run.log.map(l=>l.text).join('').trim().split('\n').map(Number)
 }
 const curve=(seen,from,ratio,name)=>{assert.equal(seen.length,7);seen.forEach((v,k)=>near(v,from*Math.exp(-k*ratio),2,name+', mesure '+k))}
 curve(discharge(100,'delay(50);'),3300,.5,'τ = 100 ms');curve(discharge(100,'delay(100);'),3300,1,'τ = 100 ms, une mesure par τ')
 curve(discharge(1,'delayMicroseconds(500);'),3300,.5,'τ = 1 ms')
 // Broche relâchée : la charge part seulement par la résistance de 10 kΩ. Sans elle, la tension reste.
 curve(discharge(100,'delay(500);','pinMode(25,INPUT);',[{id:'D',type:'res',value:10000,x:0,y:0,rot:0}],[['D:1','C:1'],['D:2','GND']]),3000,.5,'broche relâchée')
 curve(discharge(100,'delay(500);','pinMode(25,INPUT);'),3300,0,'rien ne décharge')
 // Registre de sortie : le niveau revient avec OUTPUT. Sur un Uno, il allume le rappel interne de l'entrée.
 {
  const levels=(type,code)=>{parts=[{id:'E',type,x:0,y:0,rot:0,active:true}];wires=[];const net=network(new Set());machine('void setup(){'+code+'} void loop(){delay(10);}',net).advance(5);return [net.modes[4],net.level[4]]}
  const out='pinMode(4,OUTPUT);digitalWrite(4,HIGH);'
  assert.deepEqual(levels('esp',out+'pinMode(4,INPUT);'),[0,undefined]);assert.deepEqual(levels('esp',out+'pinMode(4,INPUT);pinMode(4,OUTPUT);'),[1,3.3])
  assert.deepEqual(levels('uno',out+'pinMode(4,INPUT);'),[2,undefined]);assert.deepEqual(levels('uno','pinMode(4,INPUT);digitalWrite(4,HIGH);'),[2,undefined])
  assert.deepEqual(levels('uno','pinMode(4,INPUT_PULLUP);digitalWrite(4,LOW);'),[0,undefined]);assert.deepEqual(levels('esp','pinMode(4,INPUT);digitalWrite(4,HIGH);pinMode(4,OUTPUT);'),[1,3.3])
 }

 // 32. Pont de deux 10 kΩ : 2,5 V à vide, sortie de 5 kΩ, 1,25 V avec une charge de 5 kΩ.
 const divider=r=>build([{id:'R1',type:'res',value:r},{id:'R2',type:'res',value:r}],[[V5,'R1:1'],['R1:2','R2:1'],['R2:2',G]])
 divider(1e4)
 net=benchNet()
 const mid=net.root('R1:2'),pont=loadAnalysis(net,mid,[5000])
 near(pont.v0,2.5,1e-6);near(pont.rth,5000,.5);near(pont.points[0].v,1.25,1e-4)
 assert.match(loadAnalysis(net,groundOf(net)).error,/masse/)
 // 36. Pont de deux 1 MΩ : le multimètre de 10 MΩ lit 4,76 % trop bas.
 divider(1e6)
 net=benchNet()
 const meter=probeEffect(net,net.root('R1:2'))
 near(meter.rows[0].error,-100*.5/10.5,.01,'erreur du multimètre')
 near(meter.rows[3].error,-100*5e5/7e5,.01,'erreur du voltmètre à aiguille')

 // 34. Bobine de 100 mH et 70 Ω sous 5 V : diode de roue libre ou claquage à 40 V.
 const coil=coilSwitchOff({v:5,l:100,r:70,clamp:40})
 near(coil.i0,5/70,1e-12);near(coil.tau,100/70,1e-9);near(coil.energy,.5*.1*(5/70)**2,1e-12)
 near(coil.with.peak,5.7,1e-9);near(coil.without.peak,40,1e-9)
 near(coil.with.tOff,coil.tau*Math.log(1+5/.7),1e-9);near(coil.without.tOff,coil.tau*Math.log(1+5/35),1e-9)
 near(coil.with.current(coil.with.tOff-1e-9),0,1e-6);near(coil.without.current(0),coil.i0,1e-12)
 assert.ok(coil.with.tOff>coil.without.tOff*10,'la diode allonge la décroissance')

 // Diodes du catalogue : 0,7 V, 0,3 V, bloquée à l'envers, Zener qui limite à 5,1 V dans l'autre sens.
 const diode=(kind,flip,v=V5)=>{build([{id:'R',type:'res',value:1000},{id:'DR',type:'diode',...(kind?{kind}:{})}],[[v,'R:1'],['R:2','DR:'+(flip?'K':'A')],['DR:'+(flip?'A':'K'),G]]);const r=benchNet().probe();return [r.volts.get(benchNet().root('R:2')),r.currents.DR*1000]}
 near(diode()[0],.7,1e-3);near(diode()[1],4.3,.01);near(diode('schottky')[0],.3,1e-3);near(diode('',true)[0],5,1e-6);assert.equal(diode('',true)[1],0)
 near(diode('zener33',true)[0],3.3,1e-3);near(diode('zener33',true)[1],-1.7,.01,'courant inverse d’une Zener');near(diode('zener51',true)[0],5,1e-6)
 build([{id:'DR',type:'diode'}],[]);assert.equal(ohmsBetween('DR:A','DR:K'),Infinity)
 // Bobine du catalogue : même montée et mêmes pics que le calcul de référence, avec un bouton pour couper.
 const coilCircuit=free=>build([{id:'B',type:'button',rowContacts:true},{id:'L',type:'inductor',inductance:100,ohms:70},...(free?[{id:'DR',type:'diode'}]:[])],[[V5,'B:1'],['B:2','L:1'],['L:2',G],...(free?[['DR:K','L:1'],['DR:A','L:2']]:[])])
 for(const free of [true,false]){
  coilCircuit(free);const down=new Set(['B']);let state={states:new Map(),memory:new Map(),capState:{},now:0},on=network(down,-1,state)
  for(let t=.02;t<=coil.tau+1e-9;t+=.02){on.setTime(t);on.lights()}
  near(on.currents.L*1000,coil.i0*1000*(1-Math.exp(-1)),1,'courant à τ')
  on.setTime(50);on.lights();near(on.currents.L,coil.i0,2e-3,'courant établi')
  const off=network(new Set(),-1,{states:on.states,memory:on.memory,capState:on.capState,now:50});off.setTime(50.5);off.lights()
  near(off.capState.L.peak,free?.7:40,.5,'pic à la coupure')
  if(free)assert.ok(off.currents.L>.03,'la diode laisse le courant finir')
  else near(off.currents.L,0,1e-3,'le courant s’arrête aussitôt')
  off.setTime(80);off.lights();near(off.currents.L,0,1e-3)
 }
 coilCircuit(false);near(ohmsBetween('L:1','L:2'),70,.01,'bobine à l’ohmmètre')
 const coils=validateProject({name:'t',parts:[{id:'L',type:'inductor',inductance:33,ohms:4,x:0,y:0},{id:'A',type:'diode',kind:'zener51',x:0,y:0},{id:'F',type:'diode',kind:'faux',x:0,y:0}],wires:[],files:{'sketch.ino':'void setup(){}void loop(){}'}}).parts
 assert.deepEqual([coils[0].inductance,coils[0].ohms,coils[1].kind,coils[2].kind],[33,4,'zener51',undefined])

 // 35. Démarrage d'un moteur de 700 mA, puis d'un condensateur de 1000 µF.
 near(startupDip({v:5,rs:.5,board:80,stall:700}).min,(5-.04)/(1+.5/(5/.7)),1e-9,'creux du moteur')
 assert.equal(startupDip({v:5,rs:.5,board:80,stall:700}).reset,false)
 assert.equal(startupDip({v:5,rs:6,board:80,stall:700}).reset,true)
 const cap=startupDip({kind:'cap',v:5,rs:.5,board:80,c:1000,esr:.1})
 near(cap.min,4.96-.5*4.96/.6,1e-9,'creux du condensateur');assert.ok(cap.below>0)

 // 37. Point de repos : la LED sur 5V s'allume, celle d'une sortie du programme reste éteinte.
 const d13='U:'+pins.uno.find(p=>p.num===13).id
 build([{id:'R',type:'res',value:1000},{id:'D',type:'led',color:'#f3262c'},{id:'R2',type:'res',value:220},{id:'D2',type:'led',color:'#f3262c'}],[[V5,'R:1'],['R:2','D:A'],['D:K',G],[d13,'R2:1'],['R2:2','D2:A'],['D2:K',G]])
 const rest=operatingPoint()
 assert.match(rest.parts.find(p=>p.id==='D').text,/Allumée/)
 assert.equal(rest.parts.find(p=>p.id==='D2').text,'Éteinte')
 near(rest.nets.find(n=>n.refs.includes('R:2')).v,1.9,1e-3)
 near(rest.total*1000,3.1,.01)
 assert.equal(rest.doubt.length,0)

 // 38. Balayage de R2 dans un pont avec R1 = 10 kΩ ; la valeur d'origine revient.
 divider(1e4)
 const pts=sweep('R2','value',[1000,1e4,1e5],{kind:'v',ref:'R1:2'})
 pts.forEach(({x,y})=>near(y,5*x/(1e4+x),1e-6,'balayage à '+x))
 assert.equal(part('R2').value,1e4)
 assert.deepEqual(sweepValues(1,100,3,true).map(v=>+v.toFixed(9)),[1,10,100])
 assert.deepEqual(sweepFields(part('R1'))[0].slice(0,2),['value','Résistance'])
 const amps=sweep('R1','value',[1e3],{kind:'i',id:'R1'})
 near(amps[0].y,5/11000*1000,1e-6)

 // 39. Calcul instable : la simulation garde la dernière mesure valable et son heure.
 ledCircuit()
 assert.ok(calculateCircuit(new Map([['V',5],['G',0]]),k=>({'R:1':'V','R:2':'A','D:A':'A','D:K':'G'})[k]||k,0,{},{maxIter:0}).unstable?.[0]==='D','un calcul non terminé est signalé')
 const real=calculateCircuit
 let force=false
 calculateCircuit=(...a)=>{const r=real(...a);if(force)r.unstable=['D'];return r}
 try{
  net=network(new Set())
  net.setTime(10);const good=net.voltage('R:2')
  force=true;net.setTime(20)
  near(net.voltage('R:2'),good,1e-12,'dernière mesure gardée')
  assert.deepEqual(net.physical.unstable,{ids:['D'],since:20,at:20,lastGood:10})
  net.setTime(30);net.voltage('R:2')
  assert.equal(net.physical.unstable.since,20)
  force=false;net.setTime(40);net.voltage('R:2')
  assert.equal(net.physical.unstable,null)
 }finally{calculateCircuit=real}

 // 40. Seuils : 2 V est indéterminé pour l'ESP32 et l'ATmega328P, haut pour le RP2040 et le 74HCT.
 assert.equal(logicRead(2,'esp32'),null);assert.equal(logicRead(2,'avr'),null)
 assert.equal(logicRead(2,'rp2040'),1);assert.equal(logicRead(2,'hct'),1);assert.equal(logicRead(.5,'esp32'),0)
 const rows=Object.fromEntries(thresholdRows(2.6).map(r=>[r.key,r.read]))
 assert.equal(rows.esp32,1);assert.equal(rows.avr,null);assert.equal(rows.sim5,1);assert.equal(rows['sim3.3'],1)
 assert.equal(logicFamily('uno'),'avr');assert.equal(logicFamily('esp'),'esp32');assert.equal(logicFamily('pico'),'rp2040')
 // Une entrée ESP32 à 2 V : le simulateur lit 1 (moitié de 3,3 V) ; la fiche technique la laisse indéterminée.
 build([{id:'A',type:'res',value:6500},{id:'B',type:'res',value:10000}],[])
 parts[0]={id:'E',type:'esp',x:0,y:0,rot:0}
 wires=[['E:'+pinOf('esp','3V3'),'A:1',0,[]],['A:2','E:'+g4,0,[]],['A:2','B:1',0,[]],['B:2',gnd,0,[]]]
 const program='int x=7;\nvoid setup(){pinMode(4,INPUT);}\nvoid loop(){x=digitalRead(4);delay(10);}'
 let m=machine(program,network(new Set()));m.advance(30)
 assert.equal(m.vars.x,1)
 lab.datasheet=1
 m=machine(program,network(new Set()));m.advance(30)
 assert.equal(m.vars.x,0,'zone indéterminée : la lecture précédente (0) reste')
 near(m.fuzzy.voltage,2,1e-6)

 // 50. Moteur CC : mise en vitesse (90 % en τ × ln 10), courant de démarrage, blocage.
 const run=dcMotorRun({duty:100,load:0,inertia:100,stall:700})
 near(run.final,180,1e-9);near(run.t90,100*Math.log(10),3,'90 % de la vitesse')
 near(run.start,700,1e-9);near(run.steady,700*.12,6,'courant à vide en régime')
 const stuck=dcMotorRun({duty:30,load:30,stall:700})
 assert.equal(stuck.stalled,true);assert.equal(stuck.final,0);near(stuck.steady,210,1e-6)
 const half=dcMotorRun({duty:100,load:50,inertia:50});near(half.final,90,1e-9);near(half.steady,700*(1-.88*.5),3)
 // Pas à pas : 500 pas/s sans rampe décrochent (accroche à 400 pas/s au plus) ; avec rampe, aucun pas perdu.
 assert.equal(stepperMove({steps:200,rate:500}).lost,199)
 assert.equal(stepperMove({steps:200,rate:500,ramp:200}).lost,0)
 assert.equal(stepperMove({steps:200,rate:300}).lost,0)
 assert.equal(stepperMove({steps:200,rate:300,load:50}).lost,199)
 assert.equal(stepperMove({steps:200,rate:300,load:50,ramp:300}).lost,0)
 assert.equal(stepperMove({steps:10,rate:10,load:100}).lost,10)
 // Dans la simulation : 1000 pas/s perdent leurs pas, 100 pas/s les font tous.
 for(const [wait,lostSome] of [[1,true],[10,false]]){
  build([{id:'S',type:'stepper'}],[])
  parts[0]={id:'E',type:'esp',x:0,y:0,rot:0}
  const gpio=n=>'E:'+pins.esp.find(p=>p.num===n).id
  wires=[['S:VCC','E:'+pinOf('esp','3V3'),0,[]],['S:GND','E:'+pinOf('esp','GND'),0,[]],['S:STEP',gpio(4),0,[]],['S:DIR',gpio(5),0,[]]]
  const motor=part('S')
  machine('void setup(){pinMode(4,OUTPUT);pinMode(5,OUTPUT);digitalWrite(5,HIGH);} void loop(){digitalWrite(4,HIGH);delayMicroseconds(2);digitalWrite(4,LOW);delay('+wait+');}',network(new Set())).advance(200)
  assert.ok(motor.commanded>=19,'pas demandés : '+motor.commanded)
  assert.equal(motor.lost>0,lostSome,wait+' ms : '+motor.lost+' perdus')
  near(motor.angle,1.8*(motor.commanded-motor.lost),1e-9,'angle')
 }

 // Impulsions STEP trop courtes : le pilote A4988 demande 1 µs à 1 et 1 µs à 0. Sur un Uno, digitalWrite() dure déjà plus.
 for(const [type,high,low,done,lost] of [['esp',0,5000,0,20],['esp',1,5000,20,0],['esp',5,0,1,19],['esp',2,2,20,0],['uno',0,5000,20,0]]){
  build([],[]);parts=[{id:'S',type:'stepper',x:0,y:0,rot:0},{id:'E',type,x:0,y:0,rot:0,active:true}]
  const net=k=>'E:'+pins[type].find(p=>p.label===k)?.id,gpio=n=>'E:'+pins[type].find(p=>p.num===n).id
  wires=[['S:VCC',net('3V3'),0,[]],['S:GND',net('GND'),0,[]],['S:STEP',gpio(4),0,[]],['S:DIR',gpio(5),0,[]]]
  lab={stepMax:1e6}
  const motor=part('S'),us=n=>n?'delayMicroseconds('+n+');':''
  const run=machine('void setup(){pinMode(4,OUTPUT);pinMode(5,OUTPUT);digitalWrite(5,HIGH);for(int i=0;i<20;i++){digitalWrite(4,HIGH);'+us(high)+'digitalWrite(4,LOW);'+us(low)+'}} void loop(){delay(10);}',network(new Set()))
  run.advance(150);const seen=run.tips?.get('S')||''
  assert.equal(motor.lost||0,lost,type+' '+high+'/'+low+' µs : pas perdus');near(motor.angle||0,1.8*done,1e-9,type+' '+high+'/'+low+' µs')
  assert.equal(/trop courte/.test(seen),lost>0,type+' '+high+'/'+low+' : conseil')
  lab={}
 }

 // LED en PWM : lumière moyenne à l'écran, sans toucher au calcul du moment.
 {
  build([{id:'D',type:'led',color:'#f00'},{id:'R',type:'res',value:220}],[])
  parts.push({id:'E',type:'esp',x:0,y:0,rot:0,active:true})
  const gpio=n=>'E:'+pins.esp.find(p=>p.num===n).id
  wires=[[gpio(4),'R:1',0,[]],['R:2','D:A',0,[]],['D:K','E:'+pinOf('esp','GND'),0,[]]]
  const light=duty=>{const net=network(new Set());net.modes[4]=1;net.level[4]=3.3*duty;if(duty<1)net.pwm[4]=duty;net.setTime(3);const seen=net.lights().D,current=net.currents.D,shown=shownLights(net).D;assert.equal(net.lights().D,seen);assert.equal(net.currents.D,current);return {shown,mA:net.shown?.currents.D*1000}}
  const full=light(1).shown;assert.ok(full>.5)
  near(light(.5).shown,full/2,1e-9,'demi-lumière');near(light(.1).shown,full/10,1e-9,'un dixième');near(light(.25).mA,light(.5).mA/2,1e-9,'courant moyen')
 }

 // Projet importé : mauvais contacts, schéma de référence et seuils gardés.
 const kept=validateProject({name:'t',parts:[{id:'R',type:'res',value:220,x:0,y:0}],wires:[],files:{'sketch.ino':'void setup(){}void loop(){}'},lab:{contacts:{'R:1|R:2':50,'x':3,'R:2|R:1':-1},schemaRef:['R:1 ↔ R:2'],datasheet:1}})
 assert.deepEqual(kept.lab.contacts,{'R:1|R:2':50})
 assert.deepEqual(kept.lab.schemaRef,['R:1 ↔ R:2'])
 assert.equal(kept.lab.datasheet,1)
}
