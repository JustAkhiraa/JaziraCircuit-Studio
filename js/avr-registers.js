// Registres des cartes AVR dans un croquis C++ : ports, interruptions, compteurs, ADC et chien de garde. Aucun accès à la page.
// Noms et bits : avr-names.js. Broches : pins_arduino.h du cœur arduino:avr 1.8.8. Règles : fiches Microchip DS40002061B (ATmega328P) et DS40002211A (ATmega2560).
// ports : le port et le bit de chaque broche, dans l'ordre. ints : interruption INTn → broche. calls : numéro de attachInterrupt() → INTn.
const avrPins=text=>text.trim().split(/\s+/)
const avrChips={
 m328:{name:'ATmega328P',ports:avrPins('D0 D1 D2 D3 D4 D5 D6 D7 B0 B1 B2 B3 B4 B5 C0 C1 C2 C3 C4 C5'),ints:{0:2,1:3},calls:[0,1],edges:[0,1],masks:[['B',0],['C',0],['D',0]],timers:[0,1,2],outs:{'0A':6,'0B':5,'1A':9,'1B':10,'2A':11,'2B':3}},
 m2560:{name:'ATmega2560',ports:avrPins('E0 E1 E4 E5 G5 E3 H3 H4 H5 H6 B4 B5 B6 B7 J1 J0 H1 H0 D3 D2 D1 D0 A0 A1 A2 A3 A4 A5 A6 A7 C7 C6 C5 C4 C3 C2 C1 C0 D7 G2 G1 G0 L7 L6 L5 L4 L3 L2 L1 L0 B3 B2 B1 B0 F0 F1 F2 F3 F4 F5 F6 F7 K0 K1 K2 K3 K4 K5 K6 K7'),ints:{0:21,1:20,2:19,3:18,4:2,5:3},calls:[4,5,0,1,2,3],edges:[0,1,2,3],masks:[['B',0],['J',1],['K',0]],timers:[0,1,2,3,4,5],outs:{'0A':13,'0B':4,'1A':11,'1B':12,'1C':13,'2A':10,'2B':9,'3A':5,'3B':2,'3C':3,'4A':6,'4B':7,'4C':8,'5A':46,'5B':45,'5C':44}},
 m32u4:{name:'ATmega32U4',ports:avrPins('D2 D3 D1 D0 D4 C6 D7 E6 B4 B5 B6 B7 D6 C7 B3 B1 B2 B0 F7 F6 F5 F4 F1 F0'),ints:{0:3,1:2,2:0,3:1,6:7},calls:[0,1,2,3,6],edges:[0,1,2,3],masks:[['B',0]],timers:[0,1,3],outs:{'0A':11,'0B':3,'1A':9,'1B':10,'1C':11,'3A':5}},
 t85:{name:'ATtiny85',ports:avrPins('B0 B1 B2 B3 B4 B5'),ints:{0:2},calls:[0],edges:[],masks:[['B',0]],timers:[],outs:{}}
}
const avrModels={uno:'m328',nano:'m328',mega:'m2560',latte:'m32u4',delta:'m32u4',tiny:'t85'}
const avrChip=model=>avrChips[avrModels[model]]||null
const avrPinAt=(chip,port,bit)=>chip.ports.indexOf(port+bit)
// Table des bits d'une puce, et tous ses registres connus.
const avrTable=(()=>{const seen={};return id=>seen[id]??={on:new Set(avrNames[id].on.split(' ')),off:new Set(avrNames[id].off.split(' ')),bits:Object.fromEntries(avrNames[id].bits.split(' ').map(x=>{const [k,v]=x.split(':');return [k,+v]})),vectors:new Set(avrNames[id].vectors.split(' '))}})()
const avrSleepModes={m328:{SLEEP_MODE_IDLE:0,SLEEP_MODE_ADC:2,SLEEP_MODE_PWR_DOWN:4,SLEEP_MODE_PWR_SAVE:6,SLEEP_MODE_STANDBY:12,SLEEP_MODE_EXT_STANDBY:14},t85:{SLEEP_MODE_IDLE:0,SLEEP_MODE_ADC:8,SLEEP_MODE_PWR_DOWN:16}}
// Durées du chien de garde, en ms, sous 5 V : tableau « Watchdog Timer Prescale Select ».
const avrDogTimes=[16,32,64,125,250,500,1000,2000,4000,8000]
const avrDogNames={WDTO_15MS:0,WDTO_30MS:1,WDTO_60MS:2,WDTO_120MS:3,WDTO_250MS:4,WDTO_500MS:5,WDTO_1S:6,WDTO_2S:7,WDTO_4S:8,WDTO_8S:9}
const avrDefines={'_BV(jzB)':'(1 << (jzB))','bit_is_set(jzR,jzB)':'((jzR) & (1 << (jzB)))','bit_is_clear(jzR,jzB)':'(!((jzR) & (1 << (jzB))))','loop_until_bit_is_set(jzR,jzB)':'do { } while (!((jzR) & (1 << (jzB))))','loop_until_bit_is_clear(jzR,jzB)':'do { } while ((jzR) & (1 << (jzB)))'}
// Mots que l'éditeur ne souligne pas.
const avrWords=new Set('ISR SIGNAL EMPTY_INTERRUPT _BV bit_is_set bit_is_clear loop_until_bit_is_set loop_until_bit_is_clear'.split(' '))
const avrClock=vm=>Math.max(vm.now,vm.wake)
const avrBoard={uno:'Uno',nano:'Nano',mega:'Mega'}
function avrNeed(vm,name){const c=avrChip(vm.model);if(!c)throw Error(name+'() est une fonction des cartes AVR : Uno, Nano, Mega, ATmega32U4 et ATtiny85.');return c}

// ── Installation : seulement si le programme se sert des registres ─────
function avrInstall(vm,source){
 const id=avrModels[vm.model];if(!id)return
 const table=avrTable(id),vars=vm.vars
 Object.assign(vars,avrDogNames)
 // Tiny : BOD, veille et chien de garde ont d'autres registres, mais les mêmes fonctions.
 const words=new Set(String(source).match(/\b[A-Z][A-Z0-9]{1,}[A-Za-z0-9_]*\b/g)||[]),uses=[...words].some(w=>table.on.has(w))||/\bISR\s*\(|\b(?:sleep_|set_sleep|LowPower|power_\w+_(?:en|dis)able|digitalPinTo(?:Port|PC|Bit)|port\w+Register)/.test(source)
 const hide=(name,d)=>Object.defineProperty(vars,name,{configurable:true,enumerable:false,...d})
 for(const [k,v] of Object.entries({...avrSleepModes[id==='t85'?'t85':'m328'],...avrPowerNames}))hide(k,{value:v,writable:true})
 if(!uses)return
 const a=avrStart(vm,id),plain=String(source).replace(/\/\/.*|\/\*[\s\S]*?\*\//g,'')
 a.flush=/Serial\d?\s*\.\s*flush/.test(plain)
 // Une faute dans le nom d'une interruption ne se voit pas à la compilation : l'interruption relancerait la carte.
 for(const [,v] of plain.matchAll(/\bISR\s*\(\s*(\w+)/g)){
  const name=v.replace(/_vect$/,'')
  if(!v.endsWith('_vect')||!table.vectors.has(name))throw Error('ISR('+v+') : ce nom d’interruption n’existe pas sur l’'+a.chip.name+'. '+(table.vectors.has(name)?'Écris '+name+'_vect.':'Exemples : TIMER1_COMPA_vect, PCINT0_vect, WDT_vect.'))
  if(name==='TIMER0_OVF')throw Error('ISR(TIMER0_OVF_vect) est déjà prise par le cœur Arduino, pour millis(). Prends le compteur 1 ou 2.')
  if(/^(?:SPI|TWI|US(?:ART|I|B)|EE_|SPM|ANA|TIMER\d_CAPT|TIM)/.test(name)&&!/^TIMER\d_(?:OVF|COMP[ABC])$/.test(name))sleepTip(vm,'ISR('+v+') n’est jamais appelée dans le studio : ce circuit interne n’est pas imité à ce niveau.')
 }
 for(const [k,v] of Object.entries(table.bits))hide(k,{value:v,writable:true})
 for(const p of new Set(avrChips[id].ports.map(x=>x[0])))for(let b=0;b<8;b++)if(!('P'+p+b in vars))hide('P'+p+b,{value:b,writable:true})
 for(const name of table.on)hide(name,{get:()=>avrGet(vm,name),set:v=>avrSet(vm,name,v)})
 hide('SREG',{get:()=>vm.irqOff?0:128,set:v=>{vm.irqOff=!(v&128)}})
 return a
}
// État au départ de setup(), laissé par le cœur Arduino : compteur 0 pour millis(), les autres prêts pour analogWrite(), ADC allumé.
function avrStart(vm,id){
 const reg={TCCR0A:3,TCCR0B:3,TIMSK0:1,ADCSRA:135}
 for(const n of avrChips[id].timers)if(n)Object.assign(reg,{['TCCR'+n+'A']:1,['TCCR'+n+'B']:n===2?4:3})
 return vm.regs={id,chip:avrChips[id],reg,tm:{},sets:{},jobs:new Map(),pending:new Set(),pc:{},outs:new Map(),late:new Set(),dog:{irq:false,reset:false,code:0,open:false,job:null},adc:{end:0,value:0},mode:0,se:0}
}
// Un registre connu de la puce mais pas imité : le message le dit.
function avrOther(name,model){
 const id=avrModels[model];if(id&&avrTable(id).off.has(name))return 'Le registre '+name+' n’est pas imité dans un croquis. Utilise la fonction Arduino équivalente : Serial, SPI, Wire ou EEPROM.'
 if(id&&/^(?:TCCR|TCNT|OCR|TIMSK|TIFR|ICR)\d/.test(name))return name+' n’existe pas sur l’'+avrChips[id].name+'.'
 if(!id&&Object.keys(avrNames).some(k=>avrTable(k).on.has(name)))return name+' est un registre des cartes AVR (Uno, Nano, Mega). Cette carte ne l’a pas : utilise pinMode(), digitalWrite() ou une minuterie de la carte.'
 return ''
}
function avrGet(vm,name){
 const a=vm.regs,r=a.reg,t=avrClock(vm);let m
 if(m=/^(PORT|DDR|PIN)([A-L])$/.exec(name))return avrPort(vm,m[1],m[2])
 if(m=/^TCNT(\d)$/.exec(name))return avrCount(vm,+m[1],t)
 if(m=/^TIFR(\d)$/.exec(name))return avrFlags(vm,+m[1],t)
 switch(name){
  case 'WDTCSR':case 'WDTCR':return (a.dog.irq?64:0)|(a.dog.code&8?32:0)|(a.dog.reset?8:0)|a.dog.code&7
  case 'SMCR':return a.mode|a.se
  case 'MCUSR':
   if(a.id==='t85')return vm.boot?.reason===6?8:vm.boot?0:1
   if(vm.boot?.reason===6)sleepTip(vm,'MCUSR vaut 0 : le programme de démarrage de la carte lit ce registre puis l’efface, avant setup(). La cause du redémarrage y est perdue.')
   return r.MCUSR||0
  case 'ADCSRA':return r.ADCSRA&~64|(t<a.adc.end?64:0)|(a.adc.end&&t>=a.adc.end&&!a.adc.seen?16:0)
  case 'ADC':case 'ADCW':return avrAdc(vm)
  case 'ADCL':return avrAdc(vm)&255
  case 'ADCH':return avrAdc(vm)>>8
  case 'EIFR':case 'PCIFR':case 'GIFR':return 0
 }
 return r[name]||0
}
function avrSet(vm,name,v){
 const a=vm.regs,wide=/^(?:TCNT[1345]|OCR[1345][ABC]|ICR\d|ADCW?)$/.test(name)&&a.id!=='t85';let m
 v=(Math.trunc(+v)||0)&(wide?65535:255)
 if(m=/^(PORT|DDR|PIN)([A-L])$/.exec(name))return avrDrive(vm,m[1],m[2],v)
 if(m=/^(?:TCCR|TCNT|OCR|ICR|TIMSK)(\d)[ABC]?$/.exec(name))return avrTimer(vm,+m[1],name,v)
 if(m=/^TIFR(\d)$/.exec(name))return avrFlagsClear(vm,+m[1],v)
 switch(name){
  case 'WDTCSR':case 'WDTCR':return avrDogWrite(vm,v)
  case 'SMCR':a.mode=v&14;a.se=v&1;return
  case 'MCUCR':if(a.id==='t85'){a.mode=v&24;a.se=+!!(v&32);a.reg.MCUCR=v;avrInts(vm);return}break
  case 'ADCSRA':return avrAdcStart(vm,v)
  case 'EIFR':case 'PCIFR':case 'GIFR':case 'ADC':case 'ADCW':case 'ADCL':case 'ADCH':return
 }
 a.reg[name]=v
 if(/^(?:EICR|EIMSK|GIMSK)/.test(name))avrInts(vm)
 if(/^(?:PCICR|PCMSK|GIMSK)/.test(name))avrChanges(vm,true)
}

// ── Ports ──────────────────────────────────────────────────────────────
function avrPort(vm,kind,port){
 const io=vm.port,chip=vm.regs.chip;let out=0
 for(let b=0;b<8;b++){
  const pin=avrPinAt(chip,port,b);if(pin<0)continue
  const mode=io.modes[pin],on=kind==='PIN'?vm.peek(pin):kind==='DDR'?mode===1:mode===1?io.level[pin]>0:mode===2||vm.latch?.[pin]>0
  if(on)out|=1<<b
 }
 return out
}
function avrDrive(vm,kind,port,v){
 const chip=vm.regs.chip,io=vm.port,old=avrPort(vm,kind==='PIN'?'PORT':kind,port)
 // Écrire 1 dans PINx inverse la sortie.
 if(kind==='PIN')v=old^v
 for(let b=0;b<8;b++){
  const pin=avrPinAt(chip,port,b),bit=v>>b&1;if(pin<0||(old>>b&1)===bit)continue
  if(kind==='DDR'){const high=io.modes[pin]===1?io.level[pin]>0:io.modes[pin]===2||vm.latch?.[pin]>0;vm.call('pinMode',[pin,bit?1:high?2:0]);if(bit)vm.call('digitalWrite',[pin,+!!high])}
  else{io.modes[pin]??=0;vm.call('digitalWrite',[pin,bit])}
 }
 if(vm.regs.late.size)avrLate(vm)
}
const avrPortNames='ABCDEFGHJKL'
// Un pointeur vers un registre se lit et s'écrit comme une variable.
const avrCell=(vm,name)=>({get:()=>avrGet(vm,name),set:v=>avrSet(vm,name,v)})

// ── Interruptions ──────────────────────────────────────────────────────
// Lance la fonction ISR(nom_vect). Interruptions coupées ou puce endormie : elle attend son tour.
function avrFire(vm,vector){
 const a=vm.regs;if(a.raise)return a.raise(vector)
 if(vm.irqOff||vm.sleep){a.pending.add(vector);return}
 const name=vector+'_vect'
 if(!vm.knows(name)){
  sleepTip(vm,'L’interruption '+name+' est permise, mais le programme n’a pas de fonction ISR('+name+'). La vraie puce redémarre à chaque fois.')
  vm.restart='interruption '+name+' sans fonction ISR()';return
 }
 vm.irqOff=true
 try{const g=vm.flow(name,[]);let n=0;while(!g.next().done)if(vm.sleep||vm.restart)break;else if(++n>20000)throw Error('Boucle trop longue dans ISR('+name+').')}
 finally{vm.irqOff=false}
}
// Entre deux instructions : ce qui attendait, puis les changements de broches.
function avrPoll(vm){
 const a=vm.regs;if(a.late.size)avrLate(vm)
 if(vm.irqOff)return
 if(a.pending.size)for(const v of [...avrTable(a.id).vectors].filter(v=>a.pending.has(v))){a.pending.delete(v);avrFire(vm,v);if(vm.restart||vm.irqOff)return}
 for(const g of avrChanges(vm))avrFire(vm,'PCINT'+g)
}
// Groupes PCINT dont une broche surveillée a changé depuis le dernier passage.
function avrChanges(vm,start=false){
 const a=vm.regs,r=a.reg,out=[]
 a.chip.masks.forEach(([port,shift],g)=>{
  const mask=r[a.id==='t85'?'PCMSK':'PCMSK'+g]||0,on=a.id==='t85'?r.GIMSK&32:r.PCICR>>g&1
  if(!on||!mask){delete a.pc[g];return}
  let v=0;for(let b=0;b<8;b++)if(mask>>b&1){const pin=b<shift?avrPinAt(a.chip,'E',b):avrPinAt(a.chip,port,b-shift);if(pin>=0&&vm.peek(pin))v|=1<<b}
  const old=a.pc[g];if(old===undefined||start&&old.mask!==mask){a.pc[g]={mask,v};return}
  if(old.v!==v){if(!vm.sleep)a.pc[g]={mask,v};out.push(g)}
 })
 return out
}
// INTn : EICRA et EICRB donnent le front, EIMSK l'autorise. Même numéros que LOW, CHANGE, FALLING et RISING.
function avrInts(vm){
 const a=vm.regs,r=a.reg,tiny=a.id==='t85',mine=a.ints??=new Set()
 for(const [n,pin] of Object.entries(a.chip.ints)){
  const on=tiny?r.GIMSK&64:r.EIMSK>>n&1,mode=tiny?r.MCUCR&3:(n<4?r.EICRA>>2*n:r.EICRB>>2*(n-4))&3
  if(on){vm.attach(pin,mode,()=>avrFire(vm,'INT'+n),'INT'+n+'_vect');mine.add(pin)}
  else if(mine.delete(pin))vm.detach(pin)
 }
}
// attachInterrupt() attend un numéro d'interruption, pas une broche : 0 désigne la broche 2 de l'Uno.
const avrIntOf=(model,pin)=>{const c=avrChip(model),k=c.calls.findIndex(n=>c.ints[n]===+pin);return k}
function avrIntPin(vm,number){
 const c=avrChip(vm.model),n=c.calls[number];if(n!=null)return c.ints[n]
 sleepTip(vm,'attachInterrupt() ne fait rien ici : sur cette carte, seules les broches '+c.calls.map(k=>c.ints[k]).sort((x,y)=>x-y).join(', ')+' ont une interruption externe. Écris digitalPinToInterrupt(broche), ou utilise les interruptions PCINT.');return null
}

// ── Compteurs ──────────────────────────────────────────────────────────
const avrDivide={2:[0,1,8,32,64,128,256,1024],0:[0,1,8,64,256,1024,0,0]}
// Réglage courant : durée d'un pas en ms, sommet, période en pas. kind : ctc, normal, vite (fast PWM) ou phase.
// Le réglage est gardé jusqu'à la prochaine écriture dans un registre de ce compteur.
function avrSetup(vm,n){return vm.regs.sets[n]??=avrReadSetup(vm,n)}
function avrReadSetup(vm,n){
 const r=vm.regs.reg,A=r['TCCR'+n+'A']||0,B=r['TCCR'+n+'B']||0,short=n===0||n===2,div=(avrDivide[n]||avrDivide[0])[B&7]
 const ocr=r['OCR'+n+'A']||0,icr=r['ICR'+n]||0,w=short?A&3|(B>>1&4):A&3|(B>>1&12)
 let kind='normal',top=short?255:65535
 if(short){if(w===2){kind='ctc';top=ocr}else if(w===1||w===5){kind='phase';top=w===5?ocr:255}else if(w===3||w===7){kind='vite';top=w===7?ocr:255}}
 else if(w===4||w===12){kind='ctc';top=w===4?ocr:icr}
 else if([1,2,3,8,9,10,11].includes(w)){kind='phase';top={1:255,2:511,3:1023,8:icr,10:icr}[w]??ocr}
 else if([5,6,7,14,15].includes(w)){kind='vite';top={5:255,6:511,7:1023,14:icr}[w]??ocr}
 const s={tick:div/16000,kind,top,period:Math.max(1,kind==='phase'?2*top:top+1),w,max:short?255:65535}
 // Instants, en pas depuis zéro, où un drapeau se lève : 0 débordement, 1 à 3 comparaisons A à C.
 s.events=[0,1,2,3].map(bit=>{
  if(bit===0)return kind==='ctc'&&top!==s.max?[]:[s.period]
  const v=r['OCR'+n+'ABC'[bit-1]]||0;if(v>top||bit===3&&!('OCR'+n+'C' in r))return []
  return kind==='phase'&&v>0&&v<top?[v,2*top-v]:[v+1]
 })
 return s
}
const avrAbs=(vm,n,t)=>{const m=vm.regs.tm[n]??={base:vm.born||0,held:0},s=avrSetup(vm,n);return s.tick?Math.floor((t-m.base)/s.tick+1e-6):m.held}
function avrCount(vm,n,t){const s=avrSetup(vm,n),k=avrAbs(vm,n,t)%s.period;return s.kind==='phase'&&k>s.top?2*s.top-k:k}
// Combien de fois le drapeau s'est levé après « abs » pas.
function avrTimes(s,bit,abs){let n=0;for(const ev of s.events[bit])if(abs>=ev)n+=Math.floor((abs-ev)/s.period)+1;return n}
function avrFlags(vm,n,t){
 const m=vm.regs.tm[n]??={base:vm.born||0,held:0},abs=avrAbs(vm,n,t),s=avrSetup(vm,n);let out=0
 for(let b=0;b<4;b++)if(avrTimes(s,b,abs)>(m.seen?.[b]||0))out|=1<<b
 return out
}
function avrFlagsClear(vm,n,v){
 const t=avrClock(vm),m=vm.regs.tm[n]??={base:vm.born||0,held:0},abs=avrAbs(vm,n,t),s=avrSetup(vm,n);m.seen??=[0,0,0,0]
 for(let b=0;b<4;b++)if(v>>b&1)m.seen[b]=avrTimes(s,b,abs)
}
function avrTimer(vm,n,name,v){
 const a=vm.regs,t=avrClock(vm),m=a.tm[n]??={base:vm.born||0,held:0},flags=avrFlags(vm,n,t)
 let count=avrCount(vm,n,t)
 if(name==='TCNT'+n)count=v;else{a.reg[name]=v;delete a.sets[n]}
 if(n===0&&/^TCCR0|^OCR0A/.test(name)&&(avrSetup(vm,0).tick!==.004||avrSetup(vm,0).period!==256))sleepTip(vm,'Le compteur 0 sert à millis(), delay() et micros(). Sur la vraie carte, ce réglage fausse ces trois fonctions : prends plutôt le compteur 1 ou 2.')
 const s=avrSetup(vm,n);if(count>s.max)count=0
 m.held=count;m.base=t-count*s.tick;m.seen=[0,0,0,0]
 // Les drapeaux déjà levés le restent.
 for(let b=0;b<4;b++)m.seen[b]=avrTimes(s,b,count)-(flags>>b&1)
 avrJobs(vm,n);avrOutputs(vm,n)
}
function avrJobs(vm,n){
 const a=vm.regs,s=avrSetup(vm,n),t=avrClock(vm),mask=a.reg['TIMSK'+n]||0,abs=avrAbs(vm,n,t)
 for(const j of a.jobs.get(n)||[])j.stop()
 const list=[];a.jobs.set(n,list);if(!s.tick)return
 for(let b=0;b<4;b++){
  // Le débordement du compteur 0 appartient au cœur Arduino : il fait avancer millis().
  if(!(mask>>b&1)||n===0&&b===0)continue
  const vector='TIMER'+n+'_'+['OVF','COMPA','COMPB','COMPC'][b]
  for(const ev of s.events[b]){
   const wait=((ev-abs%s.period-1)%s.period+s.period)%s.period+1
   list.push(vm.addTimer(s.period*s.tick,true,()=>{avrFlagsClear(vm,n,1<<b);avrFire(vm,vector)},wait*s.tick-(t-a.tm[n].base-abs*s.tick)))
  }
 }
}
// Broches OCnA, OCnB, OCnC pilotées par le compteur.
function avrOutputs(vm,n){
 const a=vm.regs,s=avrSetup(vm,n),A=a.reg['TCCR'+n+'A']||0
 a.late.delete(n)
 'ABC'.split('').forEach((c,k)=>{
  const pin=a.chip.outs[n+c],com=A>>6-2*k&3;if(pin==null||c==='C'&&(n===0||n===2))return
  const key=n+c,free=()=>{if(a.outs.has(key)){a.outs.delete(key);a.outs.delete('on'+pin);vm.call('digitalWrite',[pin,+!!a.outs.get('level'+pin)])}}
  if(!com||!s.tick)return free()
  if(vm.port.modes[pin]!==1){a.late.add(n);return}
  const v=a.reg['OCR'+n+c]||0,pwm=s.kind==='vite'||s.kind==='phase';let hz=1000/(s.period*s.tick),duty
  if(!pwm){if(com!==1)return;hz/=2;duty=v<=s.top?.5:0}
  else if(com===1){if(c!=='A'||![7,5,15,9,11].includes(s.w))return free();hz/=2;duty=.5}
  else{duty=s.kind==='vite'?(v+1)/(s.top+1):v/Math.max(1,s.top);duty=Math.min(1,duty);if(com===3)duty=1-duty}
  const text=hz+'|'+duty;if(a.outs.get(key)===text)return
  // La valeur de PORTx revient quand le compteur lâche la broche.
  if(!a.outs.has(key))a.outs.set('level'+pin,vm.port.level[pin]>0)
  a.outs.set(key,text);a.outs.set('on'+pin,true);vm.call('pulseDuty',[pin,hz,Math.round(duty*65535),65535])
 })
}
function avrLate(vm){for(const n of [...vm.regs.late])avrOutputs(vm,n)}

// ── Convertisseur analogique ───────────────────────────────────────────
const avrChannels={m328:n=>14+n%8,m2560:n=>54+n%16,m32u4:n=>({7:18,6:19,5:20,4:21,1:22,0:23})[n]??n,t85:n=>({0:5,1:2,2:4,3:3})[n]??n}
function avrSample(vm){
 const a=vm.regs,r=a.reg,mux=r.ADMUX||0,big=a.id==='m2560'||a.id==='m32u4',n=big?mux&31|(r.ADCSRB&(a.id==='m2560'?8:32)?a.id==='m2560'?8:32:0):mux&15,ref=mux>>6
 const vcc=vm.port.vcc??5,volt=a.id==='t85'?ref===2?1.1:vcc:ref===3?big?2.56:1.1:ref===2&&big?1.1:vcc
 if(a.id!=='t85'&&ref===0)sleepTip(vm,'ADMUX choisit la broche AREF comme référence, et rien n’y est relié. Ajoute REFS0 pour prendre le 5 V de la carte.')
 const band=big?30:a.id==='t85'?12:14
 if(n===band)return Math.min(1023,Math.floor(1.1/volt*1024))
 if(n===band+1)return 0
 return Math.max(0,Math.min(1023,Math.floor((vm.port.read(avrChannels[a.id](n))??0)/volt*1024)))
}
function avrAdc(vm){const a=vm.regs;if(a.adc.free&&(a.reg.ADCSRA&128))a.adc.value=avrSample(vm);a.adc.seen=true;return a.reg.ADMUX&32?a.adc.value<<6:a.adc.value}
function avrAdcStart(vm,v){
 const a=vm.regs,t=avrClock(vm),busy=t<a.adc.end;a.reg.ADCSRA=v&~80;if(v&16)a.adc.seen=true
 a.adc.free=!!(v&32)&&!((a.reg.ADCSRB||0)&7)
 if(!(v&128)){a.adc.end=0;a.adc.job?.stop();a.adc.job=null;return}
 if(!(v&64)||busy){if(!(v&8)||!(v&32)&&!busy){a.adc.job?.stop();a.adc.job=null}return}
 // Une conversion dure 13 pas de l'horloge de l'ADC.
 const last=13*[2,2,4,8,16,32,64,128][v&7]/16000;a.adc.end=t+last;a.adc.value=avrSample(vm);a.adc.seen=false
 a.adc.job?.stop();a.adc.job=v&8?vm.addTimer(last,a.adc.free,()=>{a.adc.value=avrSample(vm);avrFire(vm,'ADC')},last):null
}

// ── Chien de garde ─────────────────────────────────────────────────────
// irq : lance WDT_vect. reset : redémarre. Les deux : une interruption, puis un redémarrage.
function avrDog(vm,irq,reset,code){
 const d=vm.regs.dog,ms=avrDogTimes[Math.min(9,code)];d.job?.stop();Object.assign(d,{irq,reset,code,job:null,ms})
 vm.kick=avrClock(vm);vm.watch=reset&&!irq?ms:0
 if(irq)d.job=vm.addTimer(ms,true,()=>{if(d.reset)avrDog(vm,false,true,d.code);avrFire(vm,'WDT')})
}
function avrDogWrite(vm,v){
 const d=vm.regs.dog,code=(v&32?8:0)|v&7,irq=!!(v&64),reset=!!(v&8)
 // Changer la durée ou retirer WDE demande d'écrire d'abord WDCE et WDE, juste avant.
 if((v&24)===24){d.open=true;avrDog(vm,irq,true,d.code);return}
 if(!d.open&&(code!==d.code||d.reset&&!reset))sleepTip(vm,'Le chien de garde garde ses réglages : écris d’abord WDTCSR |= _BV(WDCE) | _BV(WDE), puis la nouvelle valeur juste après.')
 avrDog(vm,irq,d.open?reset:d.reset||reset,d.open?code:d.code);d.open=false
}
// wdt_enable(WDTO_2S), wdt_reset() et wdt_disable() d'avr/wdt.h. Un nombre au-delà de 9 est pris en millisecondes, comme avant.
function avrDogCall(vm,call,value){
 const d=vm.regs?.dog
 if(call==='wdt_reset'){vm.kick=avrClock(vm);if(d?.irq)avrDog(vm,true,d.reset,d.code);return}
 if(call==='wdt_disable'){if(d)avrDog(vm,false,false,0);vm.watch=0;return}
 if(d&&value<=9)return avrDog(vm,false,true,Math.max(0,value))
 vm.watch=value<=9?avrDogTimes[Math.max(0,value)]:value;vm.kick=avrClock(vm)
}
