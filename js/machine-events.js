// Ce qui interrompt un programme : minuteries, broches surveillées, réseau. Et la liste des appels et des attentes.
// Une partie de la carte simulée, assemblée par machine() (engine.js). « cx » réunit ce que les parties partagent.
function machineEvents(cx){
 const {vm,funcs,interrupts,read,avr}=cx
 // Minuteries matérielles ESP32 (API 3.x et 2.x). Chaque alarme lance sa fonction à l'heure prévue.
 const timers=[]
 // Appels et attentes, dans l'ordre (point 67). « up » : l'appel qui contient celui-ci. Un appel instantané n'est que compté.
 vm.calls=[]
 let inside=null
 const keepCall=c=>{vm.calls.push(c);if(vm.calls.length>6000)vm.calls.splice(0,1500);return c}
 vm.enter=(name,line,kind='fn')=>{
  if(name!=='setup'&&name!=='loop'){const st=vm.stats.get(name)||{calls:0,ms:0,max:0};vm.stats.set(name,st);st.calls++}
  return inside=keepCall({name,kind,line,from:Math.max(vm.now,vm.wake),to:null,depth:inside?inside.depth+1:0,up:inside,at:vm.line})
 }
 vm.inside=()=>inside
 vm.leave=c=>{
  c.fr=c.sc=null
  c.to=Math.max(vm.now,vm.wake);inside=c.up
  const st=vm.stats.get(c.name),ms=c.to-c.from
  if(st){st.ms+=ms;st.max=Math.max(st.max||0,ms)}
  if(!ms&&vm.calls.at(-1)===c)vm.calls.pop()
 }
 vm.waited=(name,from,line=vm.line)=>{powerRest(vm,name,vm.wake-from);if(vm.wake>from)keepCall({name,kind:'wait',line,from,to:vm.wake,depth:inside?inside.depth+1:0,up:inside})}
 function fireTimers(until){
  for(let guard=0;guard<10000;guard++){
   let due=null
   for(const tm of timers)if(tm.enabled&&tm.handler&&tm.next!=null&&tm.next<=until&&(!due||tm.next<due.next))due=tm
   if(!due)return
   const wake=vm.wake
   vm.now=Math.max(vm.now,due.next);vm.wake=vm.now;cx.quota=0
   due.fired++
   if(due.auto&&(!due.limit||due.fired<due.limit))due.next+=due.period;else due.next=null
   if(typeof due.handler==='function')due.handler();else cx.runFunction(funcs.get(due.handler),[],due.handler)
   vm.wake=Math.max(wake,vm.wake)
  }
  throw Error('Alarme de minuterie trop rapprochée. Allonge sa période.')
 }
 // Minuterie d'un programme Python : une fonction à la place d'un nom.
 vm.addTimer=(period,auto,handler,first=period)=>{
  const tm={freq:1000,start:vm.now,enabled:true,next:Math.max(vm.now,vm.wake)+first,period,auto,limit:0,fired:0,handler}
  timers.push(tm);return {stop(){tm.next=null;const i=timers.indexOf(tm);if(i>=0)timers.splice(i,1)},due:()=>tm.next,shift:ms=>{if(tm.next!=null)tm.next+=ms}}
 }
 function timerOf(h){
  const tm=timers[h-1]
  if(!tm)throw Error('Minuterie inconnue : appelle d’abord timerBegin().')
  return tm
 }
 function poll(){
  if(vm.regs)avrPoll(vm)
  if(!interrupts.size||vm.irqOff||vm.restart)return
  // Plusieurs entrées changent au même instant : le plus petit numéro de broche passe d'abord, comme sur la puce.
  for(const [pin,irq] of interrupts.size>1?[...interrupts].sort((x,y)=>x[0]-y[0]):interrupts){
   if(interrupts.get(pin)!==irq)continue
   const level=read(pin)
   // LOW sur AVR : l'interruption revient tant que la broche reste à 0.
   if(irq.mode===0&&avr?level:level===irq.last)continue
   irq.last=level
   if(vm.rp1&&pin<28?!rp1Edge(vm.rp1,pin,level,vm.now):irq.mode!==1&&irq.mode!==(level?3:2)&&!(avr&&irq.mode===0))continue
   const wake=vm.wake
   vm.wake=vm.now;cx.quota=0
   if(irq.handler)irq.handler();else cx.runFunction(funcs.get(irq.name),[],irq.name)
   if(vm.wake-vm.now>1)vm.log.push({t:vm.now,text:'Interruption longue '+irq.name+' · '+(vm.wake-vm.now)+' ms\n'})
   vm.wake=Math.max(wake,vm.wake)
  }
 }
 vm.watched=()=>interrupts
 // Événements du réseau (connexion, coupure, message direct) : chacun lance sa fonction, à son heure.
 function fireNet(until){
  for(const e of netEvents(vm,until)){
   if(!e.run&&!funcs.has(e.name))continue
   const wake=vm.wake
   vm.now=Math.max(vm.now,Math.min(e.t,until));vm.wake=vm.now;cx.quota=0
   vm.inEvent=!!e.ble
   try{if(e.run)e.run();else cx.runFunction(funcs.get(e.name),e.args,e.name)}finally{vm.inEvent=false}
   vm.wake=Math.max(wake,vm.wake)
  }
 }
 vm.attach=(pin,mode,handler,name)=>{interrupts.set(pin,{handler,name,last:read(pin),mode});if(vm.rp1)rp1Watch(vm.rp1,pin,mode)}
 vm.detach=pin=>{interrupts.delete(pin);if(vm.rp1)rp1Watch(vm.rp1,pin,0)}
 Object.assign(cx,{timers,timerOf,poll,fireTimers,fireNet})
}
