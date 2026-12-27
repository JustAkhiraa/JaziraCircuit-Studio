// Veille des cartes AVR : avr/sleep.h, avr/power.h et la bibliothèque LowPower. Aucun accès à la page.
// Modes et réveils : tableau 10-1 de la fiche DS40002061B. LowPower : mêmes noms et mêmes valeurs que LowPower_LowPowerLab 2.2.0.
const avrPeriods='15MS 30MS 60MS 120MS 250MS 500MS 1S 2S 4S 8S FOREVER'.split(' ')
const avrPowerNames={...Object.fromEntries(avrPeriods.map((k,i)=>['SLEEP_'+k,i])),...Object.fromEntries('BOD ADC TIMER5 TIMER4 TIMER3 TIMER2 TIMER1 TIMER0 SPI USART0 USART1 USART2 USART3 TWI USB'.split(' ').flatMap(k=>[[k+'_OFF',0],[k+'_ON',1]]))}
const avrModeNames={0:'idle',1:'ADC',2:'power-down',3:'power-save',6:'standby',7:'extended standby'}
const avrModeOf=a=>(a.id==='t85'?a.mode>>3:a.mode>>1)&7
// Temps que met le quartz à repartir : 16384 périodes à 16 MHz, réglage des cartes Arduino. Rien en standby, où il ne s'arrête pas.
const avrRise=16384/16000
function avrNap(vm){
 const a=vm.regs,t=avrClock(vm),mode=avrModeOf(a),idle=mode===0,s={deep:false,avr:true,mode,idle,name:'Veille « '+(avrModeNames[mode]||'réservée')+' »',from:t,rx:vm.rx.length,look:true}
 const dog=()=>a.dog.irq?a.dog.job?.due()??Infinity:vm.watch?vm.kick+vm.watch:Infinity
 const jobs=[...a.jobs.values()].flat().concat(a.adc.job||[])
 // Idle : le compteur 0 du cœur Arduino réveille la puce toutes les 1,024 ms.
 const beat=idle&&a.reg.TIMSK0&1&&!vm.irqOff?(vm.born||0)+(Math.floor((t-(vm.born||0))/1.024+1e-6)+1)*1.024:Infinity
 s.until=Math.min(dog(),beat,idle?Math.min(Infinity,...jobs.map(j=>j.due()??Infinity)):Infinity)
 s.power=idle?'nap':'down';s.level=dog()<Infinity?'dog':''
 if(vm.irqOff)sleepTip(vm,'La puce s’endort avec les interruptions coupées : rien ne peut la réveiller. Appelle sei() ou interrupts() juste avant sleep_cpu().')
 if(!idle){
  if(a.reg.ADCSRA&128)sleepTip(vm,'L’ADC reste allumé pendant cette veille et consomme encore. Écris ADCSRA = 0 avant de dormir, et remets sa valeur après.')
  const last=vm.log.at(-1);if(last&&t-last.t<5&&!/^Redémarrage/.test(last.text)&&!a.flush)sleepTip(vm,'Le programme écrit sur le port série juste avant de dormir. Appelle Serial.flush() : sinon, la fin du texte est coupée.')
 }
 s.why=now=>{
  if(!a.dog.irq&&vm.watch&&now>=vm.kick+vm.watch){vm.restart='chien de garde';return {cause:0,pins:[],said:'le chien de garde'}}
  if(vm.irqOff)return null
  if(a.pending.size)return {cause:0,pins:[],said:'une interruption en attente'}
  for(const [pin,irq] of vm.watched()){
   const level=vm.peek(pin),n=a.chip.calls.find(k=>a.chip.ints[k]===pin)
   if(irq.mode===0?!level:level!==irq.last&&(irq.mode===1||irq.mode===(level?3:2))){
    // Hors du mode idle, un front ne réveille que par INT0 à INT3.
    if(!idle&&irq.mode!==0&&!a.chip.edges.includes(n)){sleepTip(vm,'Pendant cette veille, la broche '+pin+' (INT'+n+') ne réveille la carte que par un niveau LOW, pas par un front. Utilise LOW, ou une broche INT0 à INT3.');continue}
    return {cause:0,pins:[pin],said:'une broche'}
   }
  }
  if(avrChanges(vm).length)return {cause:0,pins:[],said:'une broche (PCINT)'}
  if(a.dog.irq&&now>=a.dog.job.due())return {cause:0,pins:[],said:'le chien de garde'}
  if(idle&&vm.rx.length>s.rx)return {cause:0,pins:[],said:'la liaison série'}
  if(idle&&jobs.some(j=>j.due()!=null&&now>=j.due()))return {cause:0,pins:[],said:'un compteur'}
  return now>=beat?{cause:0,pins:[],said:'le compteur de millis()'}:null
 }
 s.back=now=>{
  vm.napped=true
  // Horloge arrêtée : millis() et les compteurs n'ont pas avancé.
  if(!idle){const still=now-t;vm.still=(vm.still||0)+still;for(const j of jobs)j.shift(still);for(const m of Object.values(a.tm))m.base+=still;if(mode===2||mode===3)vm.wake=now+avrRise}
 }
 if(typeof powerMark==='function')powerMark(vm,t)
 vm.wake=t;vm.sleep=s;if(!idle)vm.port.trace?.marks.push({t,kind:'sleep',text:s.name})
}
function avrSleepCpu(vm){
 avrNeed(vm,'sleep_cpu');const a=vm.regs
 if(!a.se){sleepTip(vm,'sleep_cpu() ne fait rien sans sleep_enable() juste avant.');return}
 avrNap(vm)
}
// LowPower choisit le mode, arme le chien de garde pour la durée demandée, puis rallume tout au réveil.
function avrLowPower(vm,name,mode,period,adc){
 avrNeed(vm,'LowPower.'+name);const a=vm.regs,on=a.reg.ADCSRA&128
 if(!Number.isInteger(+period)||period<0||period>10)throw Error('LowPower.'+name+'() attend d’abord une durée : SLEEP_15MS à SLEEP_8S, ou SLEEP_FOREVER.')
 if(!adc)a.reg.ADCSRA&=~128
 a.low={adc:on,dog:+period<10};if(+period<10)avrDog(vm,true,true,+period)
 vm.irqOff=false;a.mode=mode;avrNap(vm)
}
// Fin d'une veille de LowPower : la bibliothèque arrête le chien de garde et rend son état à l'ADC.
function avrLowBack(vm){const a=vm.regs,l=a.low;a.low=null;if(l.dog)avrDog(vm,false,false,0);a.reg.ADCSRA|=l.adc}
if(typeof sleepNames!=='undefined'){
 const u8={k:'int',bits:8,un:1},cell={k:'ptr',of:u8},need=(name,run)=>(vm,...v)=>{avrNeed(vm,name);return run(vm,...v)}
 const add=(kind,name,run,stop)=>{sleepNames[name]=[kind,need(name,run),stop]}
 add('void','set_sleep_mode',(vm,mode)=>{vm.regs.mode=mode&(vm.regs.id==='t85'?24:14)})
 add('void','sleep_enable',vm=>{vm.regs.se=1});add('void','sleep_disable',vm=>{vm.regs.se=0});add('void','sleep_bod_disable',()=>0)
 add('void','sleep_cpu',avrSleepCpu,'stop');add('void','sleep_mode',vm=>{avrNap(vm)},'stop')
 for(const [name,mode] of [['idle',0],['adcNoiseReduction',2],['powerDown',4],['powerSave',6],['powerStandby',12],['powerExtStandby',14]])add('void','LowPower.'+name,(vm,period,adc)=>avrLowPower(vm,name,mode,period,adc),'stop')
 for(const what of 'adc spi usart usart0 usart1 usart2 usart3 timer0 timer1 timer2 timer3 timer4 timer5 twi usb usi all'.split(' '))for(const on of ['enable','disable'])add('void','power_'+what+'_'+on,vm=>{
  const a=vm.regs;if(['adc','all'].includes(what))a.cut=on==='disable'
  if(on==='disable'&&['timer0','all'].includes(what))sleepTip(vm,'power_'+what+'_disable() arrête le compteur 0 : sur la vraie carte, millis() et delay() se figent.')
 })
 // Ports par numéro de broche : pins_arduino.h donne le port, puis l'adresse de ses trois registres.
 const portOf=(vm,pin)=>vm.regs.chip.ports[pin]
 add(u8,'digitalPinToPort',(vm,pin)=>portOf(vm,pin)?avrPortNames.indexOf(portOf(vm,pin)[0])+1:0)
 add(u8,'digitalPinToBitMask',(vm,pin)=>portOf(vm,pin)?1<<+portOf(vm,pin)[1]:0)
 for(const [name,kind] of [['portOutputRegister','PORT'],['portInputRegister','PIN'],['portModeRegister','DDR']])add(cell,name,(vm,port)=>{if(!avrPortNames[port-1])throw Error(name+'() attend le port rendu par digitalPinToPort().');return avrCell(vm,kind+avrPortNames[port-1])})
 // PCINT d'une broche : groupe et bit.
 const change=(vm,pin)=>{const at=portOf(vm,pin);if(!at)return null;const g=vm.regs.chip.masks.findIndex(([p])=>p===at[0]);return at==='E0'&&vm.regs.id==='m2560'?[1,0]:g<0?null:[g,+at[1]+vm.regs.chip.masks[g][1]]}
 const tell=(vm,pin)=>{const c=change(vm,pin);if(!c)sleepTip(vm,'La broche '+pin+' n’a pas d’interruption PCINT sur cette carte.');return c||[0,0]}
 add(u8,'digitalPinToPCICRbit',(vm,pin)=>tell(vm,pin)[0]);add(u8,'digitalPinToPCMSKbit',(vm,pin)=>tell(vm,pin)[1])
 add(cell,'digitalPinToPCICR',vm=>avrCell(vm,'PCICR'));add(cell,'digitalPinToPCMSK',(vm,pin)=>avrCell(vm,vm.regs.id==='t85'?'PCMSK':'PCMSK'+tell(vm,pin)[0]))
}
