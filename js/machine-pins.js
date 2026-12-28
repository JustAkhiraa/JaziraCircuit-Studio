// Broches et bus d’une carte : lecture d’un niveau, analyseur huit voies, octets envoyés et temps qu’ils prennent.
// Une partie de la carte simulée, assemblée par machine() (engine.js). « cx » réunit ce que les parties partagent.
function machinePins(cx){
 const {vm,io,settings,model,digitalState,vcc}=cx
 vm.peek=read
 const analyzers=!io.root?[]:parts.filter(p=>p.type==='probe8')
 function capture8(pin,value){
  if(!analyzers.length)return
  vm.channels??=new Map()
  for(const p of analyzers){
   const trace=vm.channels.get(p.id)||{values:[],events:[]}
   for(let n=0;n<8;n++){
    if(signalPin(p,'D'+n,io)!==pin||trace.values[n]===value)continue
    trace.values[n]=value
    trace.events.push([vm.now,n,value])
    if(trace.events.length>8192)trace.events.splice(0,1024)
   }
   vm.channels.set(p.id,trace)
  }
 }
 function read(pin){
  // Dans les diagrammes Wokwi, COM est une sortie analogique. Sur Uno, une entrée numérique avec rappel lit LOW, même lorsque la mesure ADC est à pleine échelle.
  if(settings.origin&&model==='uno'&&io.modes[pin]===2&&io.analogCom?.has(pin))return 0
  const voltage=io.read(pin)
  // Point 40 : avec les seuils de la fiche technique, la zone indéterminée garde l'état précédent.
  const family=settings.datasheet?logicFamily(model):''
  let level
  if(family){
   const r=logicRead(voltage,family)
   level=r??(digitalState.get(pin)||0)
   if(r===null)vm.fuzzy={pin,voltage,at:vm.now}
  }else level=+(voltage>vcc*(settings.schmitt?(digitalState.get(pin) ? .32 : .68):.5))
  digitalState.set(pin,level)
  if(io.trace)traceRead(io.trace,pin,vm.now,level)
  return level
 }
 // LED RVB soudée sur la carte, et réglage d'atténuation de l'entrée analogique (0 à 3, 12 dB par défaut).
 const boardLight=(r,g,b)=>{vm.onboard=[r,g,b].map(v=>Math.max(0,Math.min(255,Math.round(+v||0))));vm.version=(vm.version||0)+1}
 const attenuation=pin=>Math.max(0,Math.min(3,vm.pinAtt?.[pin]??vm.att??3))
 // Octets qui sortent sur un bus : dessinés sur ses broches, et comptés dans le temps du programme si l'option est active.
 const slow=ms=>{if(settings.busTime&&ms>0)vm.wake=Math.max(vm.wake,vm.now)+ms}
 function sendSerial(bytes){
  if(!(vm.baud>0)||!bytes.length)return
  const format=vm.format||serialFormat8
  if(io.trace)traceUART(io.trace,Math.max(vm.now,vm.wake),serialKey(model),bytes,vm.baud,format)
  if(vm.serialMain)serialMainSend(vm,bytes)
  if(!settings.busTime)return
  // La carte garde 64 octets (Uno) ou 128 (ESP32) en attente. Au-delà, Serial.print() bloque.
  vm.txFree=Math.max(vm.txFree||0,vm.now)+busTime.uart(bytes.length,vm.baud,format)
  slow(vm.txFree-busTime.uart(vcc===5?64:128,vm.baud,format)-Math.max(vm.wake,vm.now))
 }
 vm.sendSerial=sendSerial
 // Avant tout changement de PWM ou de note, l'onde en cours est dessinée jusqu'à cet instant.
 const waves=(t=vm.now)=>{if(io.trace)traceWaves(io.trace,io,vm,Math.max(t,io.trace.last))}
 vm.slow=slow
 function sendI2C(frame){
  if(vm.rp1)rp1Frame(vm,frame)
  else if(vm.mux)muxFrame(vm,frame)
  if(!vm.wire)return
  const hz=frame.hz||vm.wireHz||(isPy()?400000:100000)
  if(io.trace)traceI2C(io.trace,Math.max(vm.now,vm.wake),{sda:vm.wire[0],scl:vm.wire[1],...frame,hz})
  slow(busTime.i2c(frame.found?frame.bytes.length:0,hz))
 }
 vm.sendFrame=sendI2C
 Object.assign(cx,{read,sendI2C,slow,boardLight,attenuation,waves,sendSerial,capture8})
}
