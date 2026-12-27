// Réseaux reliés à la masse d'une carte.
const groundRoots=net=>new Set(parts.filter(isBoard).flatMap(b=>(pins[b.type]||[]).filter(q=>['GND','AGND'].includes(q.label)).map(q=>net.root(b.id+':'+q.id))))
// Réseaux atteints à travers les résistances, sans traverser la masse.
function throughRes(start,near,grounds){
 const seen=new Set([start])
 for(const key of seen)if(!grounds.has(key))for(const [l,r] of near.get(key)||[])seen.add(key===l?r:l)
 return seen
}
function ledBackwards(net,p,near,grounds,gpios){
 const up=throughRes(net.root(p.id+':A'),near,grounds),down=throughRes(net.root(p.id+':K'),near,grounds),any=(s,list)=>[...s].some(k=>list.has(k)),out=new Set(gpios)
 return !any(down,grounds)&&any(up,grounds)&&any(down,out)&&!any(up,out)
}
// La broche n'a reçu ni pinMode(), ni niveau, ni PWM.
const pinIdle=(net,n)=>!net.modes[n]&&!(n in net.level)&&!(n in net.pwm)
// Broche de la carte active qui commande une LED, à travers sa résistance. null si aucune.
function ledPin(net,p){
 const board=controller();if(!board||!p)return null
 const near=new Map()
 for(const r of parts)if(r.type==='res'){const e=[net.root(r.id+':1'),net.root(r.id+':2')];for(const k of new Set(e))near.set(k,[...near.get(k)||[],e])}
 const path=throughRes(net.root(p.id+':A'),near,groundRoots(net))
 return pins[board.type].find(q=>q.num!=null&&path.has(net.root(board.id+':'+q.id)))?.num??null
}
function diagnoseNodes(net,source=code.value){
 const problems=[]
 const report=(p,issue)=>problems.push({id:p?.id,issue:(p?tag(p)+' · ':'')+issue})
 try{net.lights()}catch(err){report(part(err.short),err.message);return problems}
 const active=controller()
 if(typeof checkWiring==='function')checkWiring(net,report)
 if(!active&&!parts.length)report(null,'Ajoute une carte ou une alimentation.')
 const floating=ref=>net.voltage(ref)===undefined
 // Réseaux des résistances et des broches, relevés une fois pour toutes les LED.
 const ends=parts.filter(o=>o.type==='res').map(r=>[net.root(r.id+':1'),net.root(r.id+':2')]),near=new Map()
 for(const e of ends)for(const k of new Set(e))near.set(k,[...near.get(k)||[],e])
 const gpios=active?pins[active.type].filter(pin=>pin.num!=null).map(pin=>[pin,net.root(active.id+':'+pin.id)]):[]
 // Broches des autres cartes en marche : une LED reliée là est bien commandée.
 const others=new Set(parts.filter(p=>isBoard(p)&&p!==active&&p.enabled).flatMap(p=>(pins[p.type]||[]).filter(q=>q.num!=null).map(q=>net.root(p.id+':'+q.id))))
 const grounds=groundRoots(net)
 for(const p of parts){
 const node=k=>p.id+':'+k
 if(p.type==='led'){
 const a=node('A'),k=node('K'),v=net.voltage(a),g=net.voltage(k)
 const path=new Set([net.root(a)]),down=net.root(k)
 let series=false
 for(const key of path)for(const [left,right] of near.get(key)||[]){series=true;path.add(key===left?right:left)}
 const driver=gpios.find(([,r])=>path.has(r))?.[0]
 // Montée à l'envers : l'anode rejoint la masse et la cathode rejoint une broche, avec ou sans résistance.
 if(ledBackwards(net,p,near,grounds,gpios.map(([,r])=>r))){report(p,'Polarité inversée : la LED est à l’envers. La patte A (+) va vers la broche, la patte C (−) vers GND.');continue}
 if(g===undefined)report(p,'Cathode sans retour. Vérifie sa liaison à GND.')
 if(v===undefined&&!driver&&![...path].some(r=>others.has(r)))report(p,'Anode non alimentée. Vérifie la sortie et le fil de la résistance.')
 if(v<g)report(p,'Polarité inversée. Vérifie les pattes A (+) et C (−).')
 if(!series&&!near.has(down))report(p,'Aucune résistance série détectée.')
 if(driver&&vm&&pinIdle(net,driver.num))report(p,'GPIO '+driver.num+' jamais commandée par le programme. Vérifie le numéro de broche dans le code.')
 else if(driver&&vm&&!net.currents[p.id]&&v<=forwardDrop(p))report(p,'GPIO '+driver.num+' à '+(v??0).toFixed(2)+' V. Active la sortie pour allumer la LED.')
 if(net.currents[p.id]>(p.currentMax||20)/1000)report(p,'Surintensité estimée '+(net.currents[p.id]*1000).toFixed(1)+' mA · limite '+(p.currentMax||20)+' mA.')
 }
 if(!isBoard(p))for(const pin of pins[p.type]||[])if(['VCC','GND','3V3'].includes(pin.id)&&floating(node(pin.id)))report(p,pin.id+' sans alimentation détectée.')
 }
 const drivers=new Set()
 if(active)for(const m of source.matchAll(/pinMode\s*\(\s*(\w+)\s*,\s*OUTPUT\s*\)/g)){
 const pin=pins[active.type].find(a=>a.num===resolveNumber(m[1],source))
 if(pin)drivers.add(net.root(active.id+':'+pin.id))
 }
 if(active)for(const match of source.matchAll(/pinMode\s*\(\s*(\w+)\s*,\s*INPUT\s*\)/g)){
 const n=resolveNumber(match[1],source)
 const pin=pins[active.type].find(a=>a.num===n)
 // Reliée à une puce .wasm : c'est elle qui fixe le niveau pendant la simulation.
 if(pin&&parts.some(p=>p.type==='customChip'&&p.wasm&&layoutPins(p).some(k=>net.root(p.id+':'+k.id)===net.root(active.id+':'+pin.id))))continue
 if(pin&&!drivers.has(net.root(active.id+':'+pin.id))&&floating(active.id+':'+pin.id))report(active,'GPIO '+n+' flottant · niveau Z. Ajoute un rappel.')
 }
 return problems
}
function checkPanel(){
 const net=vm?io:network(pressed)
 const items=diagnoseNodes(net)
 panel('Vérification du circuit',note(items.length?countText(items.length,'point')+' à examiner. Clique pour localiser.':'Aucun défaut détecté par les contrôles disponibles.')+
 items.map(({issue},i)=>action('issue'+i,issue,'bolt')).join('')+
 note('LED · contrôle de la commande, de la polarité, de la résistance et de la masse.')+
 parts.filter(p=>p.type==='led').map(p=>input('max'+p.id,tag(p)+' · limite en mA',p.currentMax||20,'number')).join('')+action('saveLimits','Appliquer les limites'))
 items.forEach((v,i)=>$('issue'+i).onclick=()=>{if(v.id)navigate(v.id);toast(v.issue)})
 $('saveLimits').onclick=()=>{parts.filter(p=>p.type==='led').forEach(p=>p.currentMax=Math.max(.1,+val('max'+p.id)));save();closePanel()}
}
function resolveNumber(name,source=code.value){
 const match=source.match(new RegExp('\\b'+name+'\\s*=\\s*(?:Pin\\()?([0-9]+)'))
 return Number(match?.[1]??name)
}
function followCode(){
 const offset=code.selectionStart
 const line=code.value.slice(code.value.lastIndexOf('\n',offset-1)+1).split('\n')[0]
 const m=line.match(/(?:digitalWrite|analogWrite|pinMode|digitalRead|analogRead|Pin)\s*\(\s*(\w+)/)
 stage.querySelectorAll('.marked').forEach(el=>el.classList.remove('marked'))
 const p=controller()
 if(!m||!p)return
 const pin=pins[p.type].find(n=>n.num===resolveNumber(m[1]))
 if(!pin)return
 const net=network(pressed)
 const targets=new Set([net.root(p.id+':'+pin.id)])
 for(const key of targets)for(const item of parts.filter(p=>p.type==='res')){
 const a=net.root(item.id+':1'),b=net.root(item.id+':2')
 if(a===key||b===key)targets.add(key===a?b:a)
 }
 stage.querySelectorAll('[data-key]').forEach(el=>{
 if(!targets.has(net.root(el.dataset.key)))return
 el.classList.add('marked')
 const owner=stage.querySelector('[data-id="'+el.dataset.key.split(':')[0]+'"]')
 if(owner&&!['full','half'].includes(part(owner.dataset.id).type))owner.classList.add('marked')
 })
 stage.querySelectorAll('[data-wire]').forEach(el=>el.classList.toggle('marked',targets.has(net.root(wires[+el.dataset.wire][0]))))
}
let others=[],physicalPress='',bounceStart=0,previousProblems=[],warnedCurrent=false,warnedCoil=false
function prepareRun(){
 others=[]
 if(lab.debug)syncStops()
 if(typeof clearFaults==='function')clearFaults()
 if(typeof chipRuns!=='undefined')chipRuns.clear()
 for(const p of parts){
 if(p.type==='stepper'){p.prevStep=false;delete p.lastStep;p.lost=0;p.commanded=0;p.moving=false;delete p.stepTime;delete p.short}
 if(p.type==='motor'){p.speed=0;p.stalled=false;delete p.lastTime}
 if(p.type==='bipolar')delete p.phase
 if(p.type==='twoAxis')p.axes=[{},{}]
 if(p.type==='dualRelay')p.closed=false
 if(p.type==='mux16')p.channel=-1
 if(p.type==='relay')p.closed=false
 }
 io=network(pressed)
 if(typeof newLan==='function')io.lan=startLan()
 // Les puces .wasm démarrent d'abord : leurs sorties comptent dans le contrôle du câblage.
 if(typeof startChips==='function')startChips(0)
 if(parts.some(p=>p.sizeMissing))toast('Matrice sans dimensions · Options du composant → Activer la matrice 8 × 8.')
 if(!parts.length)throw Object.assign(Error('Le montage est vide. Commence par une carte.'),{empty:true})
 const hex=typeof firmware7!=='undefined'&&firmware7
 if(hex&&(!['uno','nano'].includes(controller()?.type)||controller()?.id!==hex.id))throw Error('Firmware ATmega328P incompatible avec la carte active. Désactive HEX.')
 const issues=diagnoseNodes(io,hex?'':code.value)
 const old=previousProblems
 previousProblems=issues.map(v=>v.issue)
 if(issues.length)toast(issues[0].issue+' · Atelier → Vérifier')
 else if(old.length)toast('Correction vérifiée. Le défaut précédent a disparu.')
 vm=hex?avrMachine(hex.text,io,hex.symbols||null):machine(controller()?executable():'void setup(){}void loop(){delay(10);}',io)
 for(const p of parts.filter(p=>isBoard(p)&&p!==controller()&&p.enabled)){
 const secondary=io.board(p)
 secondary.lan=io.lan
 try{others.push({p,secondary,run:machine(boardProgram(p),secondary)})}
 catch(e){e.message=partLabel(p)+(e.line?', ligne '+e.line:'')+' · '+e.message;delete e.line;throw e}
 }
 physicalPress='';bounceStart=-Infinity;lastPress='';warnedCurrent=warnedCoil=false
 samples=[];lastSample=-1;lastLog=''
 resetTrace()
}
function runTo(target,step){
 const interval=others.length||lab.bounce||parts.some(p=>['capacitor','inductor','osc'].includes(p.type))||typeof analyser!=='undefined'&&(analyser.armed||analyser.open)||lab.faults?.length||typeof chipRuns!=='undefined'&&chipRuns.size?1:10
 const end=Math.min(Math.max(vm.now,target),vm.now+250)
 const pace=now=>typeof trialPace==='function'?Math.min(interval,trialPace(now)):interval
 let t=Math.min(vm.now+pace(vm.now),end)
 do{
 processTimeline(t)
 const faults=typeof updateFaults==='function'?updateFaults(t):''
 if(vm.irPress)releaseIr8(vm,t)
 const key=[...pressed].sort().join(',')
 if(key!==physicalPress){physicalPress=key;bounceStart=t}
 let actual=pressed
 if(lab.bounce&&t-bounceStart<lab.bounce&&Math.floor(t-bounceStart)%3===1){
 actual=new Set(pressed)
 const first=testButton()
 if(first){if(actual.has(first.id))actual.delete(first.id);else actual.add(first.id)}
 }
 for(const p of parts)if(switchTypes.includes(p.type))selectPeripheral(p,io)
 const stateKey=faults+'|'+[...actual].join(',')+'|'+parts.filter(p=>p.type==='relay'||p.type==='keypad'||switchTypes.includes(p.type)).map(p=>[p.closed,p.key,p.channel,p.value].join(':')).join()
 if(stateKey!==lastPress){
 Object.assign(io,network(actual,-1,io))
 for(const o of others)Object.assign(o.secondary,io.board(o.p))
 if(typeof forgetUnpowered==='function')for(const run of [vm,...others.map(o=>o.run)])forgetUnpowered(run)
 lastPress=stateKey
 }
 io.setTime(io.settle?vm.now:t)
 if(step){if(vm.sleep){sleepTick(vm);vm.now=Math.max(vm.now,vm.wake)}else vm.step();if(vm.restart)vm=vm.reboot(vm.wake,vm.restart)}
 else vm=vm.advance(t)??vm
 if(vm.dirty&&typeof save==='function'&&(!vm.savedAt||vm.now-vm.savedAt>=500)){save();vm.dirty=false;vm.savedAt=vm.now||1}
 for(const o of others){
 try{o.run=o.run.advance(vm.now)??o.run}
 catch(e){e.message=partLabel(o.p)+(e.line?', ligne '+e.line:'')+' · '+e.message;delete e.line;throw e}
 }
 io.lan?.run(vm.now)
 io.setTime(vm.now)
 if(typeof chipRuns!=='undefined'&&chipRuns.size)advanceChips(vm.now)
 const brightness=io.lights()
 if(!warnedCurrent){
 const over=parts.find(p=>p.type==='led'&&io.currents[p.id]*1000>(p.currentMax||20))
 if(over){warnedCurrent=true;toast(tag(over)+' · courant supérieur à '+(over.currentMax||20)+' mA. Vérifie la résistance.')}
 }
 if(!warnedCoil){
 const coil=parts.find(p=>p.type==='inductor'&&io.capState[p.id]?.peak>12)
 if(coil){warnedCoil=true;toast(tag(coil)+' · pic de '+Math.round(io.capState[coil.id].peak)+' V à la coupure. Mets une diode en parallèle, K du côté plus.')}
 }
 for(const p of parts)if(p.type==='relay')p.closed=io.voltage(p.id+':GND')===0&&io.voltage(p.id+':VCC')>2&&(p.activeLow?io.voltage(p.id+':SIG')===0:io.voltage(p.id+':SIG')>1.5)
 for(const p of parts)if(p.type==='bipolar')stepPhase(p,k=>io.voltage(p.id+':'+k))
 for(const p of parts)if(p.type==='twoAxis')p.axes.forEach((axis,i)=>stepPhase(axis,k=>io.voltage(p.id+':'+k[0]+(1+i)+k[1])))
 if(typeof modelMetrics==='function')modelMetrics(vm,io)
 recordPoint(brightness)
 if(step||vm.paused||others.some(o=>o.run.paused)||t>=end)break
 t=Math.min(t+pace(t),end)
 }while(true)
 // Une carte arrêtée arrête toutes les autres.
 const halted=vm.paused?vm:others.find(o=>o.run.paused)?.run
 if(step||halted){
 if(halted){running=false;state(halted.pauseText||'Point d’arrêt');controls();for(const r of [vm,...others.map(o=>o.run)]){r.paused=false;r.pauseText=''}}
 if(halted?.stopped&&typeof debugShow==='function')debugShow(halted);else markStep(vm.line)
 }
}
