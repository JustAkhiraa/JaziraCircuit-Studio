// Une seule topologie pour toutes les cartes. Chaque sortie conserve son pilote.
function network(pressed,ignore=-1,previousState){
 const analogCom=new Set()
 const parent=new Map(),outputs=new Map(),sockets=new Map()
 const cards=parts.filter(isBoard),active=controller()
 const gates=typeof logicTable==='undefined'?[]:parts.filter(p=>logicTable[p.type])
 const memory=previousState?.memory||new Map()
 const states=previousState?.states||new Map()
 const capState=previousState?.capState||{}
 const config=typeof lab==='undefined'?{}:lab
 // Point 33 : un fil à mauvais contact devient une résistance au lieu d'une liaison parfaite.
 // Point 69 : un fil ou une pièce en panne ne touche plus rien, et une borne peut être tirée à la masse ou au plus.
 const broken=w=>typeof wireCut==='function'&&wireCut(w),lostPart=p=>typeof faultState!=='undefined'&&faultState.parts.has(p.id)
 const contacts=wires.map((w,i)=>[w,i,contactOhm(w,config)]).filter(([w,i,r])=>r>0&&i!==ignore&&!broken(w))
 const pulls=new Map()
 // Chaque lecture raccourcit le chemin vers la racine : sur 100 LED, le contrôle du câblage passe d'une demi-seconde à quelques millisecondes.
 function root(k){
 let r=k
 while(parent.has(r))r=parent.get(r)
 while(k!==r){const up=parent.get(k);parent.set(k,r);k=up}
 return r
 }
 function join(a,b){
 a=root(a);b=root(b)
 if(a!==b)parent.set(a,b)
 }
 for(const p of parts){
 for(const pin of pins[p.type]||[]){
 const key=p.id+':'+pin.id
 if(pin.net)join(key,p.id+'@'+pinNet(p,pin))
 if(['half','full','miniBB'].includes(p.type)&&!p.explicitOnly)sockets.set(position(p,pin.x,pin.y).join(),key)
 if(p===active&&pin.num!=null)outputs.set(pin.num,key)
 }
 if(p.type!=='mux16'&&typeof bridgePeripheral==='function')bridgePeripheral(p,join)
 if(p.type==='keypad'&&p.key&&ignore!==-2){
 const n='123A456B789C*0#D'.indexOf(p.key)
 if(n>=0)join(p.id+':R'+(1+Math.floor(n/4)),p.id+':C'+(1+n%4))
 }
 if(pressed.has(p.id))join(p.id+':1',p.id+':2')
 if(p.type==='relay'&&p.closed)join(p.id+':COM',p.id+':NO')
 if(p.type==='relay'&&!p.closed)join(p.id+':COM',p.id+':NC')
 }
 for(const p of parts)if(!p.explicitOnly&&socketTypes.includes(p.type)&&!lostPart(p)){
 for(const pin of layoutPins(p)){
 const socket=sockets.get(position(p,pin.x,pin.y).join())
 if(socket)join(socket,p.id+':'+pin.id)
 }
 }
 wires.forEach((w,i)=>{if(ignore!==i&&!contactOhm(w,config)&&!broken(w))join(w[0],w[1])})
 // Distinguer le côté COM du canal avant de joindre les réseaux, même si ce canal est une alimentation.
 const muxes=parts.filter(p=>p.type==='mux16'&&p.channel>=0)
 for(const p of muxes)for(const [n,contact] of outputs)if(root(contact)===root(p.id+':SIG'))analogCom.add(n)
 for(const p of muxes)bridgePeripheral(p,join)
 for(const p of cards)if(!states.has(p.id))states.set(p.id,{modes:{},level:{},pwm:{}})
 const state=states.get(active?.id)||{modes:{},level:{},pwm:{}}
 let clock=previousState?.now||0,cache,stamp='',ratio=1
 const currents={}
 function sources(){
 const map=new Map(),weak=new Set(),held=new Set()
 function drive(k,v){
 const net=root(k)
 if(held.has(net))return
 if(!weak.delete(net)&&map.has(net)&&Math.abs(map.get(net)-v)>.01){
 let error=Error('Court-circuit ! Vérifie les fils des alimentations et des sorties.')
 error.short=k.split(':')[0]
 throw error
 }
 map.set(net,v)
 }
 if(typeof faultState!=='undefined')for(const [ref,kind] of faultState.holds)if(!parts.some(p=>isBoard(p)&&pins[p.type].some(q=>['GND','3V3','5V','VIN','VBUS'].includes(q.label)&&root(p.id+':'+q.id)===root(ref)))){
 const net=root(ref);held.add(net);map.set(net,kind==='low'?0:logicVoltage())
 }
 for(const p of cards){
 const {level,pwm}=states.get(p.id)
 for(const pin of pins[p.type]){
 const voltage={GND:0,AGND:0,'3V3':3.3,'5V':5,VBUS:5,VIN:5,VADC:1.8}[pin.label]
 const key=p.id+':'+pin.id,n=pin.num
 if(voltage!=null)drive(key,voltage)
 if(n!=null&&n in level)drive(key,n in pwm?(((clock*(config.pwmHz||50)/1000)%1)<pwm[n]?boardVoltage(p):0):level[n])
 }
 }
 for(const p of parts){
 if(p.type==='supply')drive(p.id+':VCC',5)
 if(p.type==='ground')drive(p.id+':GND',0)
 }
 for(const p of cards)for(const pin of pins[p.type]){
 const net=root(p.id+':'+pin.id)
 if(!map.has(net)&&[2,3].includes(states.get(p.id).modes[pin.num]))weak.add(net)
 if(!map.has(net)&&states.get(p.id).modes[pin.num]===3){map.set(net,0);pulls.set(net,{v:0,r:boardVoltage(p)===5?35000:45000})}
 if(!map.has(net)&&states.get(p.id).modes[pin.num]===2){map.set(net,boardVoltage(p));pulls.set(net,{v:boardVoltage(p),r:boardVoltage(p)===5?35000:45000})}
 }
 for(const p of parts){
 const node=k=>root(p.id+':'+k)
 const v=map.get(node('VCC')),g=map.get(node('GND'))
 if(v==null||g!==0)continue
 if(p.type==='pot')map.set(node('SIG'),v*p.value/100)
 if(p.type==='ldr'){
 const r=50000*(10/Math.max(.001,p.lux??500))**.7,signal=v*r/(r+10000)
 map.set(node('SIG'),signal);map.set(node('DO'),signal>2.5?v:0)
 }
 if(p.type==='stick'){
 map.set(node('X'),v*(100-(p.xAxis??50))/100);map.set(node('Y'),v*(100-(p.yAxis??50))/100);map.set(node('SW'),p.down?0:v)
 }
 if(p.type==='encoder'){
 const phase=((p.position||0)%4+4)%4
 map.set(node('A'),phase===1||phase===2?0:v);map.set(node('B'),phase>1?0:v);map.set(node('SW'),p.down?0:v)
 }
 }
 if(typeof drivePeripherals==='function')drivePeripherals(parts,map,root,drive,clock,memory)
 if(gates.length)applyLogic(gates,map,root,drive,clock,memory,logicVoltage())
 for(const n of held)map.set(n,faultState.holds.some(([ref,kind])=>root(ref)===n&&kind==='low')?0:logicVoltage())
 // Seuls les rappels qu'aucune sortie n'a remplacés restent des rappels.
 for(const n of [...pulls.keys()])if(!weak.has(n))pulls.delete(n)
 return map
 }
 // Sources du moment, plus les branches des mauvais contacts. Un rappel interne relié à une résistance, à une LED,
 // à un condensateur ou à un mauvais contact devient une résistance (35 kΩ sur 5 V, 45 kΩ sur 3,3 V) : sinon il
 // resterait idéal, et une sortie à 0 V derrière 220 Ω serait lue à 1.
 const loads=parts.filter(p=>['res','led','capacitor','diode','inductor'].includes(p.type)&&!lostPart(p))
 function prepared(){
 pulls.clear()
 const fixed=sources(),extra=[]
 for(const [w,i,r] of contacts)extra.push({id:'w'+i,a:root(w[0]),b:root(w[1]),r})
 if(pulls.size){
 const ends=new Set(extra.flatMap(e=>[e.a,e.b]))
 for(const p of loads)for(const pin of pins[p.type])ends.add(root(p.id+':'+pin.id))
 for(const n of ends)if(pulls.has(n)){
 const {v,r}=pulls.get(n)
 fixed.delete(n);fixed.set('rappel@'+n,v);extra.push({id:'rappel@'+n,a:n,b:'rappel@'+n,r})
 }
 }
 return {fixed,extra}
 }
 // Condensateurs : le pas est coupé en deux jusqu'à ce que deux calculs s'accordent à 2 mV, puis les deux sont combinés.
 // Sans cela, une charge plus rapide que le pas d'une milliseconde serait faussée. Avec une bobine, un seul pas.
 const storing=parts.filter(p=>p.type==='capacitor'&&!lostPart(p)).map(p=>p.id),simple=!storing.length||parts.some(p=>p.type==='inductor')
 function settled(fixed,opts){
 const at=s=>storing.map(id=>s[id]?.v),from=Math.min(clock,...storing.map(id=>capState[id]?.t??clock))
 if(simple||clock-from<1e-4)return calculateCircuit(fixed,root,clock,capState,opts)
 const move=(state,a,b,depth)=>{
 const one={...state},half={...state},mid=(a+b)/2
 calculateCircuit(fixed,root,b,one,opts);calculateCircuit(fixed,root,mid,half,opts)
 calculateCircuit(fixed,root,b,half,opts)
 const x=at(one),y=at(half),gap=Math.max(0,...x.map((v,i)=>Math.abs(v-y[i])||0))
 if(gap>.002&&depth<9)return move(move(state,a,mid,depth+1),mid,b,depth+1)
 for(const [i,id] of storing.entries())if(Number.isFinite(x[i])&&Number.isFinite(y[i])&&half[id])half[id]={v:2*y[i]-x[i],t:b}
 return half
 }
 Object.assign(capState,move({...capState},from,clock,0))
 return calculateCircuit(fixed,root,clock,capState,opts)
 }
 let lastGood=null
 function solve(){
 let {fixed,extra}=prepared(),opts={extra},key=JSON.stringify([...fixed])+'@'+clock
 if(stamp===key&&cache)return cache
 stamp=key
 const old=Object.assign({},capState)
 cache=settled(fixed,opts)
 ratio=1
 if(config.internalR>0){
 const unloaded=fixed,nominal=Math.max(1,...unloaded.values())
 let lo=0,hi=1
 for(let j=0;j<14;j++){
 const k=(lo+hi)/2
 fixed=new Map([...unloaded].map(([n,v])=>[n,v*k]))
 const drop=calculateCircuit(fixed,root,clock,{...old},opts).total*config.internalR
 if(drop>nominal*(1-k))hi=k;else lo=k
 }
 Object.assign(capState,old)
 cache=settled(fixed,opts)
 api.physical.sag=nominal*(1-lo)
 }
 if(config.limit&&cache.total*1000>config.limit){
 const reduced=r=>new Map([...fixed].map(([k,v])=>[k,v*r]))
 let lo=0,hi=1
 for(let j=0;j<20;j++){
 ratio=(lo+hi)/2
 if(calculateCircuit(reduced(ratio),root,clock,{...old},opts).total*1000>config.limit)hi=ratio;else lo=ratio
 }
 Object.assign(capState,old)
 cache=settled(reduced(lo),opts)
 }
 // Point 39 : un calcul instable garde la dernière mesure exploitable, avec son heure.
 const doubt=[...new Set([...(cache.unstable||[]),...(cache.bad||[])])]
 if(doubt.length){
 api.physical.unstable={ids:doubt,since:api.physical.unstable?.since??clock,at:clock,lastGood:lastGood?.at??null}
 if(lastGood)cache={...lastGood.result,stale:true}
 }else{api.physical.unstable=null;lastGood={at:clock,result:cache}}
 Object.assign(currents,cache.currents)
 return cache
 }
 const api={...state,analogCom,physical:{},root,memory,states,capState,currents,config,now:clock,
 setTime(t){clock=t;api.now=t},
 sample(t){const old=clock;const prior=new Map(memory);let v;try{clock=t;v=sources()}finally{clock=old;memory.clear();prior.forEach((v,k)=>memory.set(k,v))}return Object.fromEntries([...outputs].map(([n,k])=>[n,v.get(root(k))]))},
 // Une sortie vient de changer : les registres et les puces .wasm réagissent aussitôt.
 edges(now){this.traceEdge?.(now);this.chipEdge?.(now);if(typeof registers!=='undefined'&&parts.some(p=>registers.includes(p.type)||p.type==='maxLed'||p.type.startsWith('df')))sources()},
 values(){const map=solve().volts;return Object.fromEntries([...outputs].map(([n,k])=>[n,map.get(root(k))]))},
 voltage(ref){return solve().volts.get(root(ref))},
 read(n){return api.voltage(outputs.get(n))??0},
 limits(){return {ratio,total:solve().total}},
 lights(){return solve().out},
 // Moyenne sur une période de PWM, pour l'affichage seulement. Rend null quand il n'y a rien à moyenner.
 mean(){
  const hz=config.pwmHz||50,cuts=[...new Set(cards.flatMap(p=>Object.values(states.get(p.id).pwm)).filter(d=>d>0&&d<1))].sort((a,b)=>a-b)
  if(!cuts.length||hz<25||!parts.every(p=>isBoard(p)||steadyParts.has(p.type)))return null
  const now=clock,kept={...currents},memo=new Map(memory),sag=api.physical.sag,out={},flow={}
  let from=0
  try{
   for(const to of [...cuts,1]){
    clock=(Math.floor(now*hz/1000)+(from+to)/2)*1000/hz
    const r=solve();if(r.stale)return null
    for(const [k,v] of Object.entries(r.out))out[k]=(out[k]||0)+v*(to-from)
    for(const [k,v] of Object.entries(r.currents))flow[k]=v===null||flow[k]===null?null:(flow[k]||0)+v*(to-from)
    from=to
   }
  }catch{return null}finally{
   clock=now;stamp='';memory.clear();memo.forEach((v,k)=>memory.set(k,v));api.physical.sag=sag
   for(const k in currents)delete currents[k]
   Object.assign(currents,kept)
  }
  return {out,currents:flow}
 },
 // Mesure sans effet sur la simulation : branches ajoutées (charge, sonde) ou pièces retirées.
 // Amène les condensateurs à l'instant t, sans jamais reculer.
 settle:storing.length?t=>{if(t>=Math.max(...storing.map(id=>capState[id]?.t??0))){clock=t;api.now=t;solve()}}:null,
 probe(extra=[],skip){const {fixed,extra:own}=prepared();return calculateCircuit(fixed,root,clock,{...capState},{extra:[...own,...extra],skip})},
 prepared,
 board(p){
 const list=pins[p.type]
 return {...states.get(p.id),owner:p.id,vcc:boardVoltage(p),config,read(n){const pin=list.find(k=>k.num===n);return pin?api.voltage(p.id+':'+pin.id)??0:0}}
 }}
 return api
}
// Pièces sans mémoire ni horloge : calculer plusieurs instants d'une même période ne change rien pour elles.
const steadyParts=new Set(['led','rgb','res','diode','button','smallButton','pot','half','full','miniBB','supply','ground','imu','dht','oled','lcd','lcd20','servo','buzz','motion','ldr','ntc','sonar','rtc','baro','rfid','slider','toggle','keypad','bar'])
// Lumière montrée à l'écran. L'œil ne voit pas 50 éclats par seconde : une LED en PWM garde une lumière moyenne.
function shownLights(net){net.shown=net.mean?.()||null;return net.shown?net.shown.out:net.lights()}
function boardVoltage(p){return ['uno','nano','mega','tiny','latte','delta'].includes(p.type)?5:3.3}
