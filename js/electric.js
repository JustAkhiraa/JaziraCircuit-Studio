// Une seule topologie pour toutes les cartes. Chaque sortie conserve son pilote.
function network(pressed,ignore=-1,previousState){
 const cx={pressed,ignore,previousState}
 circuitWires(cx);circuitSources(cx);circuitSolve(cx)
 const {state,analogCom,root,memory,states,capState,currents,config,sources,outputs,solve,cards,storing,prepared}=cx
 const api=cx.api={...state,analogCom,physical:{},root,memory,states,capState,currents,config,now:cx.clock,
  setTime(t){cx.clock=t;api.now=t},
  sample(t){const old=cx.clock;const prior=new Map(memory);let v;try{cx.clock=t;v=sources()}finally{cx.clock=old;memory.clear();prior.forEach((v,k)=>memory.set(k,v))}return Object.fromEntries([...outputs].map(([n,k])=>[n,v.get(root(k))]))},
  // Une sortie vient de changer : les registres et les puces .wasm réagissent aussitôt.
  edges(now){this.traceEdge?.(now);this.chipEdge?.(now);if(parts.some(p=>registers.includes(p.type)||p.type==='maxLed'||p.type.startsWith('df')))sources()},
  values(){const map=solve().volts;return Object.fromEntries([...outputs].map(([n,k])=>[n,map.get(root(k))]))},
  voltage(ref){return solve().volts.get(root(ref))},
  read(n){return api.voltage(outputs.get(n))??0},
  limits(){return {ratio:cx.ratio,total:solve().total}},
  lights(){return solve().out},
  // Moyenne sur une période de PWM, pour l'affichage seulement. Rend null quand il n'y a rien à moyenner.
  mean(){
   const hz=config.pwmHz||50,cuts=[...new Set(cards.flatMap(p=>Object.values(states.get(p.id).pwm)).filter(d=>d>0&&d<1))].sort((a,b)=>a-b)
   if(!cuts.length||hz<25||!parts.every(p=>isBoard(p)||steadyParts.has(p.type)))return null
   const now=cx.clock,kept={...currents},memo=new Map(memory),sag=api.physical.sag,out={},flow={}
   let from=0
   try{
    for(const to of [...cuts,1]){
     cx.clock=(Math.floor(now*hz/1000)+(from+to)/2)*1000/hz
     const r=solve();if(r.stale)return null
     for(const [k,v] of Object.entries(r.out))out[k]=(out[k]||0)+v*(to-from)
     for(const [k,v] of Object.entries(r.currents))flow[k]=v===null||flow[k]===null?null:(flow[k]||0)+v*(to-from)
     from=to
    }
   }catch{return null}finally{
    cx.clock=now;cx.stamp='';memory.clear();memo.forEach((v,k)=>memory.set(k,v));api.physical.sag=sag
    for(const k in currents)delete currents[k]
    Object.assign(currents,kept)
   }
   return {out,currents:flow}
  },
  // Mesure sans effet sur la simulation : branches ajoutées (charge, sonde) ou pièces retirées.
  // Amène les condensateurs à l'instant t, sans jamais reculer.
  settle:storing.length?t=>{if(t>=Math.max(...storing.map(id=>capState[id]?.t??0))){cx.clock=t;api.now=t;solve()}}:null,
  probe(extra=[],skip){const {fixed,extra:own}=prepared();return calculateCircuit(fixed,root,cx.clock,{...capState},{extra:[...own,...extra],skip})},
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
