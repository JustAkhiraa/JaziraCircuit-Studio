// Tensions imposées au circuit : cartes, modules, rappels internes et charges.
// Une partie du circuit, assemblé par network() (electric.js). « cx » réunit ce que les parties partagent.
function circuitSources(cx){
 const {previousState,root,cards,states,config,pulls,memory,gates,lostPart,contacts}=cx
 cx.clock=previousState?.now||0;cx.cache=undefined;cx.stamp='';cx.ratio=1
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
  for(const [ref,kind] of faultState.holds)if(!parts.some(p=>isBoard(p)&&pins[p.type].some(q=>['GND','3V3','5V','VIN','VBUS'].includes(q.label)&&root(p.id+':'+q.id)===root(ref)))){
   const net=root(ref);held.add(net);map.set(net,kind==='low'?0:logicVoltage())
  }
  for(const p of cards){
   const {level,pwm}=states.get(p.id)
   for(const pin of pins[p.type]){
    const voltage={GND:0,AGND:0,'3V3':3.3,'5V':5,VBUS:5,VIN:5,VADC:1.8}[pin.label]
    const key=p.id+':'+pin.id,n=pin.num
    if(voltage!=null)drive(key,voltage)
    if(n!=null&&n in level)drive(key,n in pwm?(((cx.clock*(config.pwmHz||50)/1000)%1)<pwm[n]?boardVoltage(p):0):level[n])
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
  drivePeripherals(parts,map,root,drive,cx.clock,memory)
  if(gates.length)applyLogic(gates,map,root,drive,cx.clock,memory,logicVoltage())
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
 Object.assign(cx,{prepared,sources})
}
