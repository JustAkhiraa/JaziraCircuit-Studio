// Touches tactiles des ESP32 : touchRead(), interruptions et réveil au doigt. Aucun accès à la page.
// Noms, numéros et règles : esp32-hal-touch-ng.c et touch_sensor_channel.h du cœur Arduino ESP32 3.3.12, machine_touchpad.c de MicroPython.
// Une touche est une pièce « touchPad » reliée à la broche. Le doigt la charge : la mesure baisse sur l'ESP32, elle monte sur les autres puces.
const touchOrder={esp:[4,0,2,15,13,12,14,27,33,32]}
// Valeurs rondes, pas mesurées : [sans doigt, avec le doigt, reliée à la masse]. Une vraie touche dépend de sa taille et de ses fils.
const touchLevels={1:[75,12,0],2:[30000,90000,4194303],3:[5000,7000,65535]}
const touchChip=model=>{const c=typeof pinChipOf==='undefined'?null:pinChipOf[model||'esp'];return c&&pinChips[c].touch?c:null}
const touchGen=c=>c==='esp'?1:c==='s2'||c==='s3'?2:3
// Broches tactiles, dans l'ordre de leur numéro de touche. Ce numéro commence à 0 sur l'ESP32, à 1 ailleurs.
const touchPins=c=>touchOrder[c]||pinSpan(pinChips[c].touch)
const touchNumber=(c,pin)=>{const k=touchPins(c).indexOf(+pin);return k<0?-1:k+(c==='esp'?0:1)}
function touchConstants(model){
 const c=touchChip(model);if(!c)return {}
 // T0 à T9 sur ESP32, T1 à T14 sur S2 et S3, T0 à T13 sur P4 : comme dans pins_arduino.h.
 const list=touchPins(c),from=touchGen(c)===2?1:0
 return {...Object.fromEntries(list.map((p,k)=>['T'+(k+from),p])),...Object.fromEntries(list.map((p,k)=>['TOUCH_PAD_NUM'+(k+(c==='esp'?0:1)),k+(c==='esp'?0:1)])),TOUCH_PAD_MAX:c==='esp'?10:15}
}
function touchNeed(vm,name){
 const c=touchChip(vm.model);if(c)return c
 throw Error(typeof sleepEsp==='function'&&sleepEsp(vm.model||'esp')?name+'() : cette puce n’a pas de capteur tactile. L’ESP32, l’ESP32-S2, l’ESP32-S3 et l’ESP32-P4 en ont un.':name+'() est une fonction des ESP32 à capteur tactile.')
}
const touchOf=vm=>vm.touch??={watch:new Map(),ratio:.015,below:true}
// Un doigt est-il posé sur une touche reliée à cette broche ?
const touchFinger=(vm,pin)=>typeof parts!=='undefined'&&typeof pressed!=='undefined'&&parts.some(p=>p.type==='touchPad'&&pressed.has(p.id)&&signalPin(p,'1',vm.port)===+pin)
// Une broche reliée à la masse ou au plus ne mesure plus rien.
function touchTied(vm,pin){
 const io=vm.port;if(!io?.root||typeof parts==='undefined')return false
 const cpu=io.owner&&parts.find(p=>p.id===io.owner)||controller();if(!cpu)return false
 const own=(pins[cpu.type]||[]).find(k=>k.num===+pin);if(!own)return false
 const root=io.root(cpu.id+':'+own.id);return pins[cpu.type].some(k=>(k.net==='GND'||/^(?:3V3|5V|VIN)/.test(k.label||k.name||''))&&io.root(cpu.id+':'+k.id)===root)
}
function touchValue(vm,pin){
 const c=touchChip(vm.model),[rest,finger,tied]=touchLevels[touchGen(c)]
 if(touchTied(vm,pin)){sleepTip(vm,'GPIO '+pin+' est reliée à une alimentation : le capteur tactile ne sent plus le doigt. Laisse cette broche seule avec sa touche.');return tied}
 return touchFinger(vm,pin)?finger:rest
}
// Touche active ? Sur ESP32, la mesure passe sous le seuil. Ailleurs, elle monte d'au moins « seuil » au-dessus du repos.
function touchOn(vm,pin,threshold){
 const c=touchChip(vm.model),v=touchValue(vm,pin),t=touchOf(vm),rest=touchLevels[touchGen(c)][0]
 if(touchGen(c)===1){const limit=threshold||rest*(1-t.ratio);return t.below?v<limit:v>limit}
 return v-rest>=(threshold||rest*t.ratio)
}
function touchRead(vm,pin){
 const c=touchNeed(vm,'touchRead')
 if(touchNumber(c,pin)<0){sleepTip(vm,'touchRead('+pin+') rend 0 : GPIO '+pin+' n’est pas tactile. Broches tactiles de cette carte : '+touchPins(c).join(', ')+'.');return 0}
 return touchValue(vm,pin)
}
// La vraie puce mesure ses touches sans arrêt, et prévient quand l'état change : au contact, puis au relâchement.
function touchWatch(vm,pin,name,threshold,args=[]){
 const c=touchNeed(vm,'touchAttachInterrupt'),t=touchOf(vm);if(touchNumber(c,pin)<0)return
 touchDrop(vm,pin)
 const w={threshold:+threshold||0,on:false,last:false}
 w.timer=vm.addTimer(5,true,()=>{
  const on=touchOn(vm,pin,w.threshold);if(on===w.on)return
  w.on=w.last=on
  const g=vm.flow(String(name),args);let n=0
  while(!g.next().done)if(vm.sleep||vm.restart)return;else if(++n>20000)throw Error('Boucle trop longue dans '+name+'().')
 })
 t.watch.set(+pin,w)
}
function touchDrop(vm,pin){const t=touchOf(vm),w=t.watch.get(+pin);if(w){w.timer.stop();t.watch.delete(+pin)}}

// ── Réveil par une touche ──────────────────────────────────────────────
// pads : broche → seuil. L'ESP32 d'origine surveille toutes ses touches, les autres puces une seule en veille profonde.
function touchWake(vm,pin,threshold){
 const c=touchNeed(vm,'touchSleepWakeUpEnable'),nap=sleepOf(vm)
 if(touchNumber(c,pin)<0){sleepTip(vm,'touchSleepWakeUpEnable('+pin+') ne fait rien : GPIO '+pin+' n’est pas tactile. Broches tactiles : '+touchPins(c).join(', ')+'.');return}
 if(touchWakeClash(vm,c))return
 nap.touch??=new Map()
 if(touchGen(c)>1&&nap.touch.size&&!nap.touch.has(+pin)){sleepTip(vm,'L’'+pinChipsName(c)+' ne surveille qu’une touche pendant la veille profonde : la dernière choisie, GPIO '+pin+'.');nap.touch.clear()}
 nap.touch.set(+pin,+threshold||0);nap.onTouch=true
}
const pinChipsName=c=>sleepChips[c]?.name||'ESP32-'+c.toUpperCase()
function touchWakeClash(vm,c){
 if(c!=='esp'||!sleepOf(vm).ext0)return false
 sleepTip(vm,'Sur l’ESP32, le réveil par une touche et le réveil par ext0 ne vont pas ensemble. Garde l’un des deux, ou passe à ext1.');return true
}
function touchWakeAll(vm){
 const c=touchNeed(vm,'esp_sleep_enable_touchpad_wakeup'),nap=sleepOf(vm);if(touchWakeClash(vm,c))return sleepBadState
 nap.onTouch=true;return 0
}
// Broches surveillées pendant la veille, avec leur seuil : celles de touchSleepWakeUpEnable(), sinon celles des interruptions.
const touchSleeping=vm=>{const nap=vm.nap;return !nap?.onTouch?[]:nap.touch?.size?[...nap.touch]:[...vm.touch?.watch||[]].map(([p,w])=>[p,w.threshold])}
const touchWoke=vm=>touchSleeping(vm).filter(([p,v])=>touchOn(vm,p,v)).map(([p])=>p)

if(typeof sleepTypes!=='undefined')sleepTypes.push('touch_pad_t','touch_value_t')
if(typeof sleepNames!=='undefined')Object.assign(sleepNames,{
 touchRead:['ulong',touchRead],
 touchAttachInterrupt:['void',(vm,pin,name,threshold)=>touchWatch(vm,pin,name,threshold)],
 touchAttachInterruptArg:['void',(vm,pin,name,arg,threshold)=>touchWatch(vm,pin,name,threshold,[arg])],
 touchDetachInterrupt:['void',(vm,pin)=>touchDrop(vm,pin)],
 touchInterruptGetLastStatus:['bool',(vm,pin)=>+!!touchOf(vm).watch.get(+pin)?.last],
 touchSetDefaultThreshold:['void',(vm,percent)=>{touchNeed(vm,'touchSetDefaultThreshold');touchOf(vm).ratio=Math.max(0,+percent||0)/100}],
 touchInterruptSetThresholdDirection:['void',(vm,below)=>{if(touchNeed(vm,'touchInterruptSetThresholdDirection')!=='esp')throw Error('touchInterruptSetThresholdDirection() n’existe que sur l’ESP32 d’origine.');touchOf(vm).below=!!below}],
 touchSetCycles:['void',()=>0],touchSetTiming:['void',()=>0],touchSetConfig:['void',()=>0],
 touchSleepWakeUpEnable:['void',touchWake],
 esp_sleep_enable_touchpad_wakeup:['int',touchWakeAll],
 esp_sleep_get_touchpad_wakeup_status:['int',vm=>{const c=touchChip(vm.model),why=vm.nap?.cause??vm.boot?.cause,list=vm.nap?.woke||vm.boot?.pins||[];return why===5&&list.length?touchNumber(c,list[0]):c==='esp'?10:15}]
})

// ESP32 d'origine : le Wi-Fi allumé garde le convertisseur ADC2. adc_oneshot_read() échoue et analogRead() rend 0 (esp32-hal-adc.c 3.3.12).
const adcSecond=new Set([0,2,4,12,13,14,15,25,26,27])
function adcTaken(vm,pin){
 if((typeof sleepModels==='undefined'?'':sleepModels[vm.model||'esp'])!=='esp'||!adcSecond.has(pin))return false
 const st=vm.port.lan&&typeof netOwner==='function'?vm.port.lan.stations.get(netOwner(vm)):null
 if(!st||!(st.started||st.soft))return false
 sleepTip(vm,'GPIO '+pin+' est sur le convertisseur ADC2, que le Wi-Fi de l’ESP32 occupe : la lecture rend 0. Prends une broche ADC1 : 32, 33, 34, 35, 36 ou 39.');return true
}
