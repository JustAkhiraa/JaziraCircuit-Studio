// Redémarrage et veille profonde d’une carte.
// Une partie de la carte simulée, assemblée par machine() (engine.js). « cx » réunit ce que les parties partagent.
function machineRestart(cx){
 const {vm,io,waves,interrupts,timers}=cx
 // Redémarrage : broches relâchées, programme repris du début, heure et journal conservés.
 function reboot(at=vm.now,why='bouton de la carte'){
  if(io.lan){powerOff(io.lan,netOwner(vm),at);const air=io.lan.air?.nodes.get(netOwner(vm));if(air)air.asleep=false}
  const next=vm.nextBoot||{reason:why==='bouton de la carte'?1:why==='chien de garde'?6:3,soft:why==='machine.soft_reset()'}
  for(const obj of [io.level,io.pwm,io.modes])for(const k in obj)if(!next.held?.has(+k))delete obj[k]
  if(next.reason!==1)next.rtc=Object.fromEntries((vm.rtcVars||[]).filter(r=>next.reason===8||r.kind==='noinit').map(r=>[r.key,r.get()]).filter(([,v])=>v!==undefined))
  io.boot=next
  const fresh=machine(cx.source,io)
  fresh.now=at;fresh.wake=fresh.born=at+(next.reason===8?sleepBoot:0);fresh.rx=''
  // L'horloge et la mémoire RTC tiennent tant que la carte reste alimentée et que le bouton n'est pas touché.
  if(next.reason!==1){if(vm.clock)fresh.clock=vm.clock;if(vm.pyRtc)fresh.pyRtc=vm.pyRtc}
  if(vm.naps)fresh.naps=vm.naps
  powerMark(vm,at,next.reason===8&&!vm.sleep?'deep':null);fresh.power=vm.power;if(vm.power){vm.power.rest=0;vm.power.starts++}
  // Un conseil donné avant la veille reste affiché après le réveil.
  if(next.reason===8&&vm.tips)fresh.tips=new Map([...vm.tips,...fresh.tips||[]])
  // Le débit choisi reste celui du moniteur jusqu'au prochain Serial.begin() : le journal ne disparaît pas à chaque réveil.
  fresh.baud=vm.baud
  fresh.log=vm.log.slice(-199).concat({t:at,text:'Redémarrage · '+why+'\n'})
  fresh.calls.unshift(...vm.calls.slice(-1500).map(k=>{k.to??=at;return k}))
  if(io.trace)io.trace.marks.push({t:at,kind:next.reason===8?'wake':'reboot',text:(next.reason===8?'Veille profonde, ':'Redémarrage · ')+why})
  return fresh
 }
 vm.reboot=reboot
 // Veille profonde : les broches se relâchent, les minuteries et les interruptions s'arrêtent.
 vm.pinsOff=held=>{
  waves(vm.wake)
  for(const obj of [io.level,io.pwm,io.modes])for(const k in obj)if(!held?.has(+k))delete obj[k]
  interrupts.clear();timers.length=0;vm.tones?.clear();io.edges?.(vm.wake)
 }
 Object.assign(cx,{reboot})
}
