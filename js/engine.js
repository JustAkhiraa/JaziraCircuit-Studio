// Une carte simulée : elle porte le temps, exécute le programme pas à pas et rend « vm ».
// source : texte du croquis, ou fonction préparée par cpp.js ou micropython.js. io : le circuit autour de la carte.
function machine(source,io){
 const cx={source,io}
 machineStart(cx);machinePins(cx);machineEvents(cx);machineBasic(cx);machineCalls(cx);machineRestart(cx)
 const {python,vm,text,out,evaluate,assign,loop,poll,reboot,spi,timers,fireTimers,fireNet,waves}=cx
 const pythonStep=python?cx.source(vm):null
 if(pythonStep)debugAttach(vm,text)
 vm.step=()=>{
  vm.now=Math.max(vm.wake,vm.now)
  // Un condensateur se charge jusqu'à cet instant avec les sorties d'avant, puis l'instruction s'exécute.
  if(io.settle&&vm.now>=(vm.settled??-1)+.02){vm.settled=vm.now;io.settle(vm.now)}
  if(pythonStep){cx.quota=0;return pythonStep()}
  let line=out[vm.pc++]
  cx.quota=0;vm.line=line.line
  try{
   if(line.jump!==undefined){
    if(!line.test||!evaluate(line.test))vm.pc=line.jump
   }else{
    let value=evaluate(line.expr)
    assign(line,value)
   }
  }catch(e){e.line=line.line;throw e}
  if(vm.pc>=out.length){vm.pc=loop;vm.wake=Math.max(vm.wake,vm.now+1)}
 }
 vm.advance=target=>{
  if(!vm.sleep)poll()
  const expired=()=>!vm.sleep&&vm.watch&&Math.min(target,vm.wake)>=vm.kick+vm.watch
  function restart(){return reboot(vm.kick+vm.watch,'chien de garde')}
  const asked=io.lan?.resets.length?io.lan.resets.findIndex(r=>r.owner===netOwner(vm)&&r.t<=target):-1
  if(asked>=0){const [r]=io.lan.resets.splice(asked,1);return reboot(Math.max(vm.now,r.t),'scénario réseau')}
  if(expired())return restart()
  let budget=spi?150000:30000
  while(vm.wake<=target&&budget-->0){
   if(vm.sleep){sleepTick(vm);if(vm.restart)return reboot(vm.wake,vm.restart);if(!vm.sleep&&vm.regs){if(timers.length)fireTimers(vm.wake);poll();if(vm.restart)return reboot(vm.wake,vm.restart)}continue}
   if(timers.length)fireTimers(vm.wake)
   if(vm.net)fireNet(vm.wake)
   vm.step();if(vm.sleep)continue
   poll()
   if(expired())return restart()
   if(vm.restart)return reboot(vm.wake,vm.restart)
   if(vm.paused)return
   if(!vm.canStop&&breakpoints.has(vm.line)){vm.paused=true;return}
  }
  if(budget<=0)throw Error('Boucle trop longue. Ajoute une pause ou vérifie sa condition.')
  if(vm.tones)for(const [n,tone] of vm.tones)if(target>=tone.until){waves(target);io.level[n]=0;vm.tones.delete(n)}
  if(!vm.sleep){if(timers.length)fireTimers(target);if(vm.net)fireNet(target)}
  vm.now=Math.max(vm.now,target)
  powerMark(vm)
 }
 return vm
}
