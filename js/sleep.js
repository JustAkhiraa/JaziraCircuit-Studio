// Mode veille des ESP32 : veille profonde et légère, réveils, mémoire RTC, broches maintenues.
// Noms, valeurs et broches : esp_sleep.h, esp_system.h, soc_caps.h et rtc_io_channel.h du cœur Arduino ESP32 3.3.12.
const sleepUp=n=>Array.from({length:n+1},(_,k)=>k)
// pins : broches qui réveillent par ext0 et ext1 ; gpio : broches de esp_deep_sleep_enable_gpio_wakeup().
// alone : le rappel choisi par pinMode() ne tient pas pendant la veille profonde, il faut rtc_gpio_pullup_en().
const sleepChips={
 esp:{name:'ESP32',ext0:true,ext1:true,old:true,pins:[0,2,4,12,13,14,15,25,26,27,32,33,34,35,36,37,38,39]},
 s2:{name:'ESP32-S2',ext0:true,ext1:true,alone:true,pins:sleepUp(21)},
 s3:{name:'ESP32-S3',ext0:true,ext1:true,alone:true,pins:sleepUp(21)},
 c3:{name:'ESP32-C3',gpio:sleepUp(5)},
 c5:{name:'ESP32-C5',ext1:true,each:true,alone:true,pins:sleepUp(6),gpio:sleepUp(6)},
 c6:{name:'ESP32-C6',ext1:true,each:true,alone:true,pins:sleepUp(7),gpio:sleepUp(7)},
 h2:{name:'ESP32-H2',ext1:true,each:true,alone:true,pins:[7,8,9,10,11,12,13,14]},
 p4:{name:'ESP32-P4',ext1:true,each:true,alone:true,pins:sleepUp(15),gpio:sleepUp(15)}
}
const sleepModels={esp:'esp',esp38:'esp',s2:'s2',s2m:'s2',s3:'s3',s3cam:'s3',x3:'s3',c3:'c3',xC3:'c3',c5:'c5',c6:'c6',xC6:'c6',h2:'h2',p4:'p4'}
const sleepChip=model=>sleepChips[sleepModels[model||'esp']]||null
const sleepEsp=model=>Object.hasOwn(sleepModels,model||'esp')||/^(?:c\d+|h\d+|s31)$/.test(model||'')
// Puces dont la radio ne réveille pas la carte (soc_caps.h) : la vraie fonction rend ESP_ERR_NOT_SUPPORTED.
const sleepNoRadio={wifi:new Set(['esp','h2']),bt:new Set(['esp','s2','p4'])}
function sleepAir(vm,kind,name){
 const chip=sleepModels[vm.model||'esp']
 if(!sleepNoRadio[kind].has(chip)){sleepOf(vm)[kind]=true;return 0}
 sleepTip(vm,'L’'+(sleepChips[chip]?.name||'ESP32')+' ne sait pas se réveiller par '+name+' : la fonction rend ESP_ERR_NOT_SUPPORTED.');return 0x106
}
// Causes de réveil et de redémarrage.
const sleepWakes='UNDEFINED ALL EXT0 EXT1 TIMER TOUCHPAD ULP GPIO UART UART1 UART2 WIFI COCPU COCPU_TRAP_TRIG BT VAD VBAT_UNDER_VOLT USB'.split(' ')
const sleepResets='UNKNOWN POWERON EXT SW PANIC INT_WDT TASK_WDT WDT DEEPSLEEP BROWNOUT SDIO USB JTAG EFUSE PWR_GLITCH CPU_LOCKUP'.split(' ')
const sleepSaid={2:'une broche (ext0)',3:'une broche (ext1)',4:'la minuterie',5:'une touche tactile',7:'une broche',8:'la liaison série',11:'le Wi-Fi',14:'le Bluetooth'}
const sleepBadArg=0x102,sleepBadState=0x103,sleepRefused=0x103
function sleepConstants(model){
 if(!sleepEsp(model))return {}
 const old=sleepChip(model)?.old
 return {...Object.fromEntries(sleepWakes.map((k,i)=>['ESP_SLEEP_WAKEUP_'+k,i])),...Object.fromEntries(sleepResets.map((k,i)=>['ESP_RST_'+k,i])),
  ...(old?{ESP_EXT1_WAKEUP_ALL_LOW:0}:{ESP_EXT1_WAKEUP_ANY_LOW:0,ESP_EXT1_WAKEUP_ALL_LOW:0}),ESP_EXT1_WAKEUP_ANY_HIGH:1,ESP_GPIO_WAKEUP_GPIO_LOW:0,ESP_GPIO_WAKEUP_GPIO_HIGH:1,
  GPIO_INTR_DISABLE:0,GPIO_INTR_POSEDGE:1,GPIO_INTR_NEGEDGE:2,GPIO_INTR_ANYEDGE:3,GPIO_INTR_LOW_LEVEL:4,GPIO_INTR_HIGH_LEVEL:5,
  ESP_OK:0,ESP_FAIL:-1,ESP_ERR_INVALID_ARG:sleepBadArg,ESP_ERR_INVALID_STATE:sleepBadState,ESP_ERR_NOT_SUPPORTED:0x106,ESP_ERR_SLEEP_REJECT:sleepRefused,
  ESP_PD_DOMAIN_RTC_PERIPH:0,ESP_PD_OPTION_OFF:0,ESP_PD_OPTION_ON:1,ESP_PD_OPTION_AUTO:2,
  ...Object.fromEntries((typeof pins==='undefined'?[]:pins[model]||[]).filter(p=>p.num!=null).map(p=>['GPIO_NUM_'+p.num,p.num]))}
}
// Mémoire RTC : ce qui survit à la veille profonde. « noinit » survit aussi à un redémarrage logiciel.
const rtcWords={RTC_DATA_ATTR:'data',RTC_SLOW_ATTR:'data',RTC_FAST_ATTR:'data',RTC_NOINIT_ATTR:'noinit'}
// Un String ou un objet de bibliothèque se reconstruit à chaque démarrage, même placé en mémoire RTC.
function rtcPlain(t,structs){
 if(!t)return true
 if(t.k==='arr')return !t.list&&rtcPlain(t.of,structs)
 if(t.k==='string')return !!t.lit
 if(t.k==='obj'){const s=structs?.get(t.name);return !!s&&!s.ctors?.length&&(s.fields||[]).every(f=>rtcPlain(f.type,structs))}
 return t.k!=='net'
}

// ── État d'une carte ───────────────────────────────────────────────────
const sleepNew=()=>({timer:null,ext0:null,ext1:new Map(),any:true,gpio:new Map(),light:new Map(),onGpio:false,uart:false,touch:null,onTouch:false,wifi:false,bt:false,pulls:new Map(),holds:new Set(),holdAll:false})
const sleepOf=vm=>vm.nap??=sleepNew()
const sleepBoard=vm=>vm.port?.owner||(typeof controller==='function'?controller()?.id:'')||''
const sleepTip=(vm,text)=>{const id=sleepBoard(vm);if(id&&typeof partTip==='function')partTip(vm,id,text)}
const sleepHour=ms=>ms>=3600000?Math.floor(ms/3600000)+' h '+Math.round(ms%3600000/60000)+' min':ms>=60000?Math.floor(ms/60000)+' min '+Math.round(ms%60000/1000)+' s':(Math.round(ms/100)/10).toLocaleString('fr-FR')+' s'
// Numéros de broches d'un masque de 64 bits. Un nombre JavaScript garde 53 bits exacts : assez pour 49 broches.
function sleepPins(mask){const out=[];let m=Math.max(0,Math.floor(+mask||0));for(let k=0;m>0&&k<53;k++){if(m%2)out.push(k);m=Math.floor(m/2)}return out}
const sleepMask=pins=>pins.reduce((a,p)=>a+2**p,0)
const sleepBoth=l=>l.length>1?l.slice(0,-1).join(', ')+' et '+l.at(-1):String(l[0])

// ── Sources de réveil ──────────────────────────────────────────────────
function sleepNeed(vm,name,key){
 const model=vm.model||'esp',chip=sleepChip(model)
 if(!sleepEsp(model))throw Error('La veille '+name+'() est une fonction des ESP32. Cette carte ne la connaît pas.')
 if(!chip)throw Error('Le studio n’a pas la liste des broches de réveil de cette puce. Le réveil par la minuterie marche.')
 if(!chip[key])throw Error(name+'() n’existe pas sur l’'+chip.name+'. '+(chip.gpio?'Utilise esp_deep_sleep_enable_gpio_wakeup().':chip.ext1?'Utilise esp_sleep_enable_ext1_wakeup().':'Utilise la minuterie.'))
 return chip
}
// Temps entre le réveil et setup() : la carte relit son programme. Valeur ronde, pas mesurée.
const sleepBoot=250
// Broches refusées par la puce : la vraie fonction rend ESP_ERR_INVALID_ARG et la carte ne se réveille pas.
function sleepWrong(vm,name,list,good){
 const bad=list.filter(p=>!good.includes(p));if(!list.length||!bad.length)return !list.length
 sleepTip(vm,name+'() refuse GPIO '+sleepBoth(bad)+'. Sur l’'+sleepChip(vm.model).name+', ces broches réveillent la carte : '+sleepBoth(good)+'.');return true
}
function sleepExt0(vm,pin,level){
 const chip=sleepNeed(vm,'esp_sleep_enable_ext0_wakeup','ext0'),nap=sleepOf(vm)
 if(level!==0&&level!==1&&level!==true&&level!==false||sleepWrong(vm,'esp_sleep_enable_ext0_wakeup',[+pin],chip.pins))return sleepBadArg
 if(chip.old&&nap.onTouch){sleepTip(vm,'Sur l’ESP32, le réveil par ext0 et le réveil par une touche ne vont pas ensemble. Garde l’un des deux, ou passe à ext1.');return sleepBadState}
 nap.ext0={pin:+pin,level:+level};return 0
}
function sleepExt1(vm,mask,mode,add){
 const chip=sleepNeed(vm,'esp_sleep_enable_ext1_wakeup','ext1'),nap=sleepOf(vm),list=sleepPins(mask)
 if(mode!==0&&mode!==1||sleepWrong(vm,'esp_sleep_enable_ext1_wakeup',list,chip.pins))return sleepBadArg
 // Un seul niveau pour toutes les broches sur ESP32, S2 et S3 ; un niveau par broche sur les autres.
 if(add&&!chip.each&&[...nap.ext1.values()].some(v=>v!==mode)){sleepTip(vm,'Sur l’'+chip.name+', toutes les broches de ext1 attendent le même niveau.');return 0x10D}
 if(!add)nap.ext1.clear()
 for(const p of list)nap.ext1.set(p,mode)
 nap.any=!(chip.old&&mode===0);return 0
}
function sleepGpio(vm,mask,mode){
 const chip=sleepNeed(vm,'esp_deep_sleep_enable_gpio_wakeup','gpio'),nap=sleepOf(vm),list=sleepPins(mask)
 if(mode!==0&&mode!==1||sleepWrong(vm,'esp_deep_sleep_enable_gpio_wakeup',list,chip.gpio))return sleepBadArg
 for(const p of list)nap.gpio.set(p,mode)
 return 0
}
function sleepForget(vm,source){
 const nap=sleepOf(vm),had={2:!!nap.ext0,3:nap.ext1.size>0,4:nap.timer!=null,5:nap.onTouch,11:nap.wifi,14:nap.bt,7:nap.gpio.size>0||nap.onGpio}
 if(source===1){Object.assign(nap,{timer:null,ext0:null,onGpio:false,uart:false,touch:null,onTouch:false,wifi:false,bt:false});nap.ext1.clear();nap.gpio.clear();return 0}
 if(!had[source])return sleepBadState
 if(source===2)nap.ext0=null;else if(source===3)nap.ext1.clear();else if(source===4)nap.timer=null;else if(source===5){nap.touch=null;nap.onTouch=false}else if(source===11)nap.wifi=false;else if(source===14)nap.bt=false;else{nap.gpio.clear();nap.onGpio=false}
 return 0
}

// ── S'endormir et se réveiller ─────────────────────────────────────────
// Cause du réveil à cet instant, ou null : les broches d'abord, puis la minuterie.
function sleepWhy(vm,s,t){
 if(s.why)return s.why(t)
 const nap=sleepOf(vm),at=(p,v)=>!!vm.peek(p)===!!v,hit=map=>[...map].filter(([p,v])=>at(p,v)).map(([p])=>p)
 if(nap.ext0&&at(nap.ext0.pin,nap.ext0.level))return {cause:2,pins:[nap.ext0.pin]}
 if(nap.ext1.size){const on=hit(nap.ext1);if(nap.any?on.length:on.length===nap.ext1.size)return {cause:3,pins:on}}
 const list=s.deep?nap.gpio:nap.onGpio?nap.light:null
 if(list?.size){const on=hit(list);if(on.length)return {cause:7,pins:on}}
 if(!s.deep&&nap.uart&&vm.rx.length>s.rx)return {cause:8,pins:[]}
 if(nap.onTouch&&typeof touchWoke==='function'){const on=touchWoke(vm);if(on.length)return {cause:5,pins:on.slice(0,1)}}
 if(s.wifi||s.bt){const lan=vm.port.lan,me=netOwner(vm);lan.run(t);if(s.wifi&&(lan.stations.get(me)?.heard??-1)>s.from)return {cause:11,pins:[]};if(s.bt&&(lan.ble?.nodes.get(me)?.heard??-1)>s.from)return {cause:14,pins:[]}}
 return t>=s.until?{cause:4,pins:[]}:null
}
function sleepGo(vm,deep){
 const model=vm.model||'esp';if(!sleepEsp(model))throw Error('La veille est une fonction des ESP32. Cette carte ne la connaît pas.')
 const nap=sleepOf(vm),io=vm.port,chip=sleepChip(model)||{},t=Math.max(vm.now,vm.wake)
 const s={deep,from:t,until:nap.timer==null?Infinity:t+nap.timer,rx:vm.rx.length}
 // Veille légère refusée : une broche demande déjà le réveil.
 if(!deep&&sleepWhy(vm,{...s,until:Infinity},t))return sleepRefused
 if(typeof powerMark==='function')powerMark(vm,t)
 vm.wake=t;vm.sleep=s
 const watched=new Set([nap.ext0?.pin,...nap.ext1.keys(),...(deep?nap.gpio:nap.onGpio?nap.light:new Map()).keys()].filter(p=>p!=null))
 // Le Wi-Fi et le Bluetooth ne réveillent que d'une veille légère, et seulement s'ils sont reliés avant de dormir.
 if(!deep&&io.lan){const me=netOwner(vm),st=io.lan.stations.get(me),node=io.lan.ble?.nodes.get(me);s.wifi=nap.wifi&&!!st&&(linked(st)||!!st.soft);s.bt=nap.bt&&!!node&&(node.links.length>0||!!node.adv)}
 if(nap.wifi&&!s.wifi)sleepTip(vm,deep?'Le Wi-Fi est éteint pendant la veille profonde : il ne peut pas réveiller la carte.':'Le réveil par le Wi-Fi demande une carte déjà connectée avant de dormir.')
 if(nap.bt&&!s.bt)sleepTip(vm,deep?'Le Bluetooth est éteint pendant la veille profonde : il ne peut pas réveiller la carte.':'Le réveil par le Bluetooth demande une annonce ou une liaison en cours avant de dormir.')
 const touches=nap.onTouch&&typeof touchSleeping==='function'?touchSleeping(vm):[]
 if(nap.onTouch&&!touches.length)sleepTip(vm,'Aucune touche n’est surveillée : appelle touchSleepWakeUpEnable(broche, seuil) avant de dormir.')
 // Ce qui reste allumé change le courant de la veille profonde.
 if(deep)s.level=touches.length?'touch':nap.ext0?'rtc':''
 s.look=watched.size>0||touches.length>0||!deep&&nap.uart||!!s.wifi||!!s.bt
 if(s.until===Infinity&&!s.look)sleepTip(vm,'Veille sans fin : le programme n’a choisi aucun réveil. Seul le bouton EN relance la carte.')
 io.trace?.marks.push({t,kind:'sleep',text:deep?'Veille profonde':'Veille légère'})
 if(!deep){if(io.lan)sleepRadio(vm,t,false);return 0}
 // Les rappels qui tiennent pendant la veille profonde.
 const pulls=new Map(),lost=[]
 for(const p of watched){
  const own=[2,3].includes(io.modes[p])?io.modes[p]:0
  const pull=nap.gpio.has(p)?nap.gpio.get(p)?3:2:nap.pulls.get(p)??(chip.alone?0:own)
  pulls.set(p,pull);if(own&&!pull)lost.push(p)
 }
 if(vm.rtcLost?.length)sleepTip(vm,'Un String ou un objet ne survit pas à la veille, même avec RTC_DATA_ATTR : '+vm.rtcLost.join(', ')+'. Utilise un nombre ou char texte[20].')
 if(lost.length)sleepTip(vm,'Pendant la veille profonde, GPIO '+sleepBoth(lost)+' perd le rappel choisi par pinMode(). Ajoute '+(io.modes[lost[0]]===3?'rtc_gpio_pulldown_en':'rtc_gpio_pullup_en')+'(GPIO_NUM_'+lost[0]+') avant de dormir, ou une vraie résistance.')
 const near=new Set([...(chip.pins||[]),...(chip.gpio||[])])
 s.held=new Set([...nap.holds].filter(p=>near.has(p)||nap.holdAll||chip.each))
 vm.pinsOff(s.held)
 for(const [p,pull] of pulls)if(!s.held.has(p))io.modes[p]=pull
 if(io.lan)sleepRadio(vm,t,true)
 return 0
}
// Un tour de veille : la carte regarde ses broches chaque milliseconde, sinon elle attend l'heure prévue.
function sleepTick(vm){
 const s=vm.sleep,t=vm.now=Math.max(vm.now,vm.wake),why=sleepWhy(vm,s,t)
 if(!why){vm.wake=Math.min(s.until,t+(s.look?1:250));return}
 const nap=sleepOf(vm),text='réveil par '+(why.said||sleepSaid[why.cause]||'une source')+(why.pins.length?', GPIO '+sleepBoth(why.pins):'')
 if(typeof powerMark==='function')powerMark(vm,t)
 vm.sleep=null;vm.wake=t
 if(s.back){s.back(t);if(vm.regs?.low)avrLowBack(vm)}
 // En mode idle, une Uno se réveille mille fois par seconde : seules les vraies pauses sont notées.
 if(s.idle&&t-s.from<5)return
 vm.waited?.(s.name||(s.deep?'Veille profonde':'Veille légère'),s.from)
 if(!s.deep)vm.port.trace?.marks.push({t,kind:'wake',text:text[0].toUpperCase()+text.slice(1)})
 ;(vm.naps??=[]).push({from:s.from,to:t,deep:s.deep,...(s.name&&{name:s.name}),...why});if(vm.naps.length>50)vm.naps.shift()
 if(s.avr||s.pico)return
 if(vm.watch)vm.kick=t
 if(!s.deep){nap.cause=why.cause;nap.woke=why.pins;if(vm.port.lan)sleepBack(vm,t);return}
 vm.nextBoot={reason:8,cause:why.cause,pins:why.pins,held:s.held,holdAll:nap.holdAll}
 vm.restart=text+', après '+sleepHour(t-s.from)
}
// Les radios s'éteignent. En veille légère, le programme garde ses réglages et doit se reconnecter.
function sleepRadio(vm,t,deep){
 const lan=vm.port.lan,owner=netOwner(vm),air=lan.air?.nodes.get(owner)
 lan.run(t)
 if(deep){powerOff(lan,owner,t);if(air)air.asleep=true;return}
 const st=lan.stations.get(owner)
 if(!vm.sleep?.wifi&&st&&linked(st)){drop(lan,st,t,200);sleepTip(vm,'La veille légère coupe le Wi-Fi. Sur une vraie carte, éteins-le avant de dormir et reconnecte-toi après.')}
 if(!vm.sleep?.bt&&lan.ble?.nodes.get(owner)&&typeof bleOff==='function')bleOff(lan,owner,t)
 if(air){air.up=false;air.asleep=true}
}
function sleepBack(vm,t){const air=vm.port.lan.air?.nodes.get(netOwner(vm));if(air){air.asleep=false;air.up=!air.paused}vm.port.lan.run(t)}

// ── Broches maintenues ─────────────────────────────────────────────────
function sleepHold(vm,pin,on){
 const nap=sleepOf(vm);pin=+pin
 if(on){nap.holds.add(pin);return 0}
 if(!nap.holds.delete(pin))return 0
 // La broche prend l'état demandé pendant qu'elle était bloquée, ou se relâche.
 const later=nap.later?.get(pin);nap.later?.delete(pin)
 if(later)for(const [call,args] of later)vm.call(call,args)
 else if(nap.kept?.has(pin)){delete vm.port.level[pin];delete vm.port.modes[pin];vm.port.edges?.(vm.now)}
 nap.kept?.delete(pin);return 0
}
// Vrai si la broche est bloquée : l'ordre attend gpio_hold_dis().
function sleepBlocked(vm,call,args){
 const nap=vm.nap;if(!nap.holds.has(+args[0]))return false
 const all=nap.later??=new Map(),list=(all.get(+args[0])||[]).filter(([c])=>c!==call);list.push([call,args]);all.set(+args[0],list)
 sleepTip(vm,'GPIO '+args[0]+' est maintenu par gpio_hold_en(). Appelle gpio_hold_dis(GPIO_NUM_'+args[0]+') avant de changer cette broche.');return true
}
function sleepPull(vm,pin,kind,on){
 const chip=sleepChip(vm.model),nap=sleepOf(vm);pin=+pin
 if(!chip?.pins)throw Error('Cette carte n’a pas les fonctions rtc_gpio_…(). Le réveil par broche règle seul son rappel.')
 if(!chip.pins.includes(pin))return sleepBadArg
 if(on)nap.pulls.set(pin,kind);else if((nap.pulls.get(pin)??kind)===kind)nap.pulls.set(pin,0)
 // Sur l'ESP32 d'origine, c'est le même rappel que celui de pinMode().
 if(chip.old&&vm.port.modes[pin]!==1&&(on||vm.port.modes[pin]===kind))vm.port.modes[pin]=on?kind:0
 return 0
}

// ── Fonctions C++ ──────────────────────────────────────────────────────
// Nom : [type rendu, fonction(vm, valeurs…)]. « stop » : le programme attend le réveil.
const sleepOk=()=>0
// Réglages de esp_pm_configure() : le même contenu sous ses noms anciens et nouveaux.
const pmConfigs=()=>['esp_pm_config_t','esp_pm_config_esp32_t','esp_pm_config_esp32s3_t','esp_pm_config_esp32c3_t'].map(name=>[name,{name,fields:[['max_freq_mhz',32],['min_freq_mhz',32],['light_sleep_enable',8]].map(([name,bits])=>({name,type:{k:'int',bits,un:+(bits===8),...(bits===8&&{bool:true})}})),methods:new Map(),ctors:[]}])
const sleepNames={
 esp_sleep_enable_timer_wakeup:['int',(vm,us)=>{sleepOf(vm).timer=Math.max(0,+us||0)/1000;return 0}],
 esp_sleep_enable_ext0_wakeup:['int',sleepExt0],
 esp_sleep_enable_ext1_wakeup:['int',(vm,mask,mode)=>sleepExt1(vm,mask,+mode,false)],
 esp_sleep_enable_ext1_wakeup_io:['int',(vm,mask,mode)=>sleepExt1(vm,mask,+mode,true)],
 esp_sleep_disable_ext1_wakeup_io:['int',(vm,mask)=>{const nap=sleepOf(vm);if(+mask)for(const p of sleepPins(mask))nap.ext1.delete(p);else nap.ext1.clear();return 0}],
 esp_deep_sleep_enable_gpio_wakeup:['int',(vm,mask,mode)=>sleepGpio(vm,mask,+mode)],
 esp_sleep_enable_gpio_wakeup_on_hp_periph_powerdown:['int',(vm,mask,mode)=>sleepGpio(vm,mask,+mode)],
 esp_sleep_enable_gpio_wakeup:['int',vm=>{sleepOf(vm).onGpio=true;return 0}],
 gpio_wakeup_enable:['int',(vm,pin,type)=>{if(type!==4&&type!==5)return sleepBadArg;sleepOf(vm).light.set(+pin,+(type===5));return 0}],
 gpio_wakeup_disable:['int',(vm,pin)=>{sleepOf(vm).light.delete(+pin);return 0}],
 esp_sleep_enable_uart_wakeup:['int',vm=>{sleepOf(vm).uart=true;return 0}],
 uart_set_wakeup_threshold:['int',sleepOk],
 esp_sleep_disable_wakeup_source:['int',(vm,source)=>sleepForget(vm,+source)],
 esp_sleep_get_wakeup_cause:['int',vm=>vm.nap?.cause??vm.boot?.cause??0],
 esp_sleep_get_ext1_wakeup_status:['u64',vm=>(vm.nap?.cause??vm.boot?.cause)===3?sleepMask(vm.nap?.woke||vm.boot?.pins||[]):0],
 esp_sleep_get_gpio_wakeup_status:['u64',vm=>(vm.nap?.cause??vm.boot?.cause)===7?sleepMask(vm.nap?.woke||vm.boot?.pins||[]):0],
 esp_sleep_enable_wifi_wakeup:['int',vm=>sleepAir(vm,'wifi','le Wi-Fi')],
 esp_sleep_enable_bt_wakeup:['int',vm=>sleepAir(vm,'bt','le Bluetooth')],
 // Le cœur Arduino est compilé sans gestion d'énergie automatique : la vraie fonction refuse aussi.
 esp_pm_configure:['int',vm=>{sleepTip(vm,'esp_pm_configure() rend ESP_ERR_NOT_SUPPORTED : le cœur Arduino est compilé sans la veille automatique. Utilise esp_light_sleep_start().');return 0x106}],
 esp_reset_reason:['int',vm=>vm.boot?.reason??1],
 esp_sleep_pd_config:['int',sleepOk],esp_sleep_config_gpio_isolate:['void',sleepOk],esp_deep_sleep_disable_rom_logging:['void',sleepOk],
 esp_deep_sleep_start:['void',vm=>sleepGo(vm,true),'stop'],
 esp_deep_sleep_try_to_start:['int',vm=>sleepGo(vm,true),'stop'],
 esp_deep_sleep:['void',(vm,us)=>{sleepOf(vm).timer=Math.max(0,+us||0)/1000;return sleepGo(vm,true)},'stop'],
 'ESP.deepSleep':['void',(vm,us)=>{sleepOf(vm).timer=Math.max(0,+us||0)/1000;return sleepGo(vm,true)},'stop'],
 esp_light_sleep_start:['int',vm=>sleepGo(vm,false),'stop'],
 rtc_gpio_pullup_en:['int',(vm,pin)=>sleepPull(vm,pin,2,true)],rtc_gpio_pullup_dis:['int',(vm,pin)=>sleepPull(vm,pin,2,false)],
 rtc_gpio_pulldown_en:['int',(vm,pin)=>sleepPull(vm,pin,3,true)],rtc_gpio_pulldown_dis:['int',(vm,pin)=>sleepPull(vm,pin,3,false)],
 rtc_gpio_is_valid_gpio:['int',(vm,pin)=>+!!sleepChip(vm.model)?.pins?.includes(+pin)],
 rtc_gpio_get_level:['int',(vm,pin)=>+!!vm.peek(+pin)],rtc_gpio_set_level:['int',(vm,pin,v)=>{vm.call('digitalWrite',[+pin,+!!v]);return 0}],
 rtc_gpio_init:['int',sleepOk],rtc_gpio_deinit:['int',sleepOk],rtc_gpio_set_direction:['int',sleepOk],rtc_gpio_isolate:['int',sleepOk],
 rtc_gpio_hold_en:['int',(vm,pin)=>sleepHold(vm,pin,true)],rtc_gpio_hold_dis:['int',(vm,pin)=>sleepHold(vm,pin,false)],
 gpio_hold_en:['int',(vm,pin)=>sleepHold(vm,pin,true)],gpio_hold_dis:['int',(vm,pin)=>sleepHold(vm,pin,false)],
 gpio_deep_sleep_hold_en:['void',vm=>{sleepOf(vm).holdAll=true;return 0}],gpio_deep_sleep_hold_dis:['void',vm=>{sleepOf(vm).holdAll=false;return 0}],
 esp_restart:['void',vm=>{vm.restart='esp_restart()';vm.wake+=1;return 0},'stop'],
 // Appels qui accompagnent souvent la veille. Les radios simulées s'éteignent seules au moment de dormir.
 esp_wifi_stop:['int',sleepOk],esp_bt_controller_disable:['int',sleepOk],esp_bluedroid_disable:['int',sleepOk],btStop:['bool',()=>1],adc_power_off:['void',sleepOk],
 setCpuFrequencyMhz:['bool',(vm,mhz)=>{if(typeof powerMark==='function')powerMark(vm,Math.max(vm.now,vm.wake));vm.mhz=+mhz;return 1}],getCpuFrequencyMhz:['int',vm=>vm.mhz??({c3:160,c6:160,h2:96,c5:240,p4:360})[sleepModels[vm.model||'esp']]??240],
 esp_timer_get_time:['i64',vm=>Math.round((Math.max(vm.now,vm.wake)-(vm.born||0))*1000)]
}
const sleepTypes=['esp_sleep_wakeup_cause_t','esp_sleep_source_t','esp_reset_reason_t','esp_sleep_ext1_wakeup_mode_t','esp_deepsleep_gpio_wake_up_mode_t','gpio_int_type_t','esp_sleep_pd_domain_t','esp_sleep_pd_option_t','rtc_gpio_mode_t','uart_port_t']
// Réveils de la vraie puce que le studio n'imite pas : le message le dit au lieu de parler de faute de frappe.
const sleepMissing=/^(?:esp_sleep_enable_(?:ulp|usb|vad|vbat_under_volt|wifi_beacon)_wakeup|esp_set_deep_sleep_wake_stub|esp_deep_sleep_register_hook|ulp_\w+)$/
const sleepKnows=name=>Object.hasOwn(sleepNames,name)||sleepTypes.includes(name)||Object.hasOwn(rtcWords,name)||name==='RTC_IRAM_ATTR'
