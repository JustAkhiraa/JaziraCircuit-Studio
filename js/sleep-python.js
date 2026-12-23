// Veille en MicroPython : machine.deepsleep(), machine.lightsleep(), causes, et le module esp32.
// Règles et valeurs : ports/esp32/modmachine.c et modesp32.c de MicroPython. Le moteur est dans sleep.js.
const sleepModules=['esp32']
const pyWakes={PIN_WAKE:2,EXT0_WAKE:2,EXT1_WAKE:3,TIMER_WAKE:4,TOUCHPAD_WAKE:5,ULP_WAKE:6}
const pyResets={PWRON_RESET:1,HARD_RESET:2,WDT_RESET:3,DEEPSLEEP_RESET:4,SOFT_RESET:5}
// Avant chaque veille, MicroPython efface les réveils puis repose ceux qui sont choisis.
function pySleepGo(vm,deep,ms){
 const nap=sleepOf(vm),py=vm.pyWake||{},chip=sleepChip(vm.model)
 sleepForget(vm,1);nap.light.clear()
 if(ms!=null)nap.timer=Math.max(0,ms)
 if(py.ext0)sleepExt0(vm,py.ext0.pin,py.ext0.level)
 if(py.ext1?.pins.length)sleepExt1(vm,sleepMask(py.ext1.pins),py.ext1.level,false)
 if(py.gpio?.pins.length){
  if(!deep){for(const p of py.gpio.pins)nap.light.set(p,py.gpio.level);nap.onGpio=true}
  else if(!chip?.gpio)throw Error('DEEPSLEEP with gpio pins not supported on this chip. Utilise esp32.wake_on_ext0() ou esp32.wake_on_ext1().')
  else if(sleepGpio(vm,sleepMask(py.gpio.pins),py.gpio.level))throw Error('wake-up pin not supported. Broches de réveil : '+chip.gpio.join(', ')+'.')
 }
 return sleepGo(vm,deep)
}
function pySleep(V,vm,fn,n){
 const esp=typeof sleepEsp==='function'&&sleepEsp(vm.model||'esp'),guard=(l,run)=>{try{return run()}catch(e){throw new V.Erreur(e.message,l,'ValueError')}}
 const nap=(deep,[t],l)=>{
  const ms=t&&t.t!=='none'?n(t,l):null
  // Pico : la puce attend, puis redémarre à la fin d'une veille profonde.
  if(!esp){const from=Math.max(vm.now,vm.wake);if(ms!=null){vm.wake=from+Math.max(0,ms);vm.waited?.('sleep',from)}if(deep){vm.restart='machine.deepsleep()'}return}
  if(guard(l,()=>pySleepGo(vm,deep,ms)))throw new V.Erreur('Une broche demande déjà le réveil : la veille est refusée.',l,'OSError')
 }
 return {
  lightsleep:fn('lightsleep',(a,_,l)=>{nap(false,a,l)}),sleep:fn('sleep',(a,_,l)=>{nap(false,a,l)}),deepsleep:fn('deepsleep',(a,_,l)=>{nap(true,a,l)}),
  reset_cause:fn('reset_cause',()=>V.Ent(vm.boot?.soft?5:({3:2,6:3,8:4})[vm.boot?.reason]??1)),
  wake_reason:fn('wake_reason',()=>V.Ent(esp?vm.nap?.cause??vm.boot?.cause??0:0)),
  wake_pins:fn('wake_pins',()=>V.Tup((vm.nap?.woke||vm.boot?.pins||[]).map(V.Ent))),
  ...Object.fromEntries(Object.entries({...pyWakes,...pyResets,SLEEP:2,DEEPSLEEP:4}).map(([k,v])=>[k,V.Ent(v)])),
  _tenir:fn('_tenir',([p,on],_,l)=>{guard(l,()=>sleepHold(vm,n(p,l),V.vrai(on)))}),
  _rtc_memoire:fn('_rtc_memoire',()=>V.Oct(vm.pyRtc||[])),
  _rtc_ranger:fn('_rtc_ranger',([data],_,l)=>{if(data.v.length>2048)throw new V.Erreur('La mémoire de l’horloge garde 2048 octets au plus.',l,'ValueError');vm.pyRtc=[...data.v]})
 }
}
function sleepModule(name,vm,fn,n,V){
 if(!sleepModules.includes(name))return null
 const set=(key,name,chip)=>fn(name,([pins,level],_,l)=>{
  const list=pins.t==='none'?[]:pins.v.map(x=>n(x,l)),c=sleepChip(vm.model)
  if(!sleepEsp(vm.model||'esp'))throw new V.Erreur('Le module esp32 n’existe que sur les cartes ESP32.',l,'ImportError')
  if(chip&&!c?.[chip])throw new V.Erreur('Cette puce n’a pas esp32.wake_on_'+key+'().',l,'AttributeError')
  if(chip&&list.some(p=>!c.pins.includes(p)))throw new V.Erreur('invalid pin. Broches de réveil : '+c.pins.join(', ')+'.',l,'ValueError')
  ;(vm.pyWake??={})[key]=key==='ext0'?list.length?{pin:list[0],level:+V.vrai(level)}:null:{pins:list,level:+V.vrai(level)}
 })
 return {vars:{_ext0:set('ext0','_ext0','ext0'),_ext1:set('ext1','_ext1','ext1'),_gpio:set('gpio','_gpio',''),
  gpio_deep_sleep_hold:fn('gpio_deep_sleep_hold',([on])=>{sleepOf(vm).holdAll=V.vrai(on)})},source:esp32Source}
}
const esp32Source=`
WAKEUP_ALL_LOW = False
WAKEUP_ANY_HIGH = True
def _num(b):
    return b if isinstance(b, int) else b._id
def wake_on_ext0(pin=None, level=False):
    _ext0(None if pin is None else [_num(pin)], level)
def wake_on_ext1(pins=None, level=False):
    _ext1(None if pins is None else [_num(b) for b in pins], level)
def wake_on_gpio(pins=None, level=False):
    _gpio(None if pins is None else [_num(b) for b in pins], level)
`
