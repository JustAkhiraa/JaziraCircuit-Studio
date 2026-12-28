// Exécution locale des opcodes ATmega328P. PC en mots, adresses HEX en octets.
function avrImage(text){
 const flash=new Uint8Array(32768).fill(255),used=new Uint8Array(32768)
 let base=0,end=false,count=0
 for(const line of text.trim().split(/\r?\n/)){
  if(end||!/^:(?:[\da-f]{2}){5,260}$/i.test(line))throw Error('Enregistrement HEX invalide.')
  const b=line.slice(1).match(/../g).map(s=>parseInt(s,16)),[n,h,l,t]=b
  if(n+5!==b.length||b.reduce((a,x)=>a+x,0)%256)throw Error('Somme de contrôle ou longueur HEX invalide.')
  if(t===0){
   for(let i=0;i<n;i++){
    const a=base+h*256+l+i
    if(a>=flash.length||used[a])throw Error('Adresse hors flash ou répétée.')
    used[a]=1;flash[a]=b[i+4];count++
   }
  }else if(t===1&&!n&&!h&&!l)end=true
  else if((t===4||t===2)&&n===2&&!h&&!l)base=(b[4]*256+b[5])*(t===4?65536:16)
  else if(!([3,5].includes(t)&&n===4))throw Error('Type de ligne Intel HEX non pris en charge.')
 }
 if(!end||!used[0]||!used[1])throw Error('Image incomplète ou vecteur de démarrage absent.')
 return {flash,count}
}
// Registres confiés à avr-registers.js : adresse en mémoire → nom. Les noms de 16 bits occupent deux adresses.
const avrHexNames=(()=>{const m={0x36:'TIFR1',0x37:'TIFR2',0x3b:'PCIFR',0x3c:'EIFR',0x3d:'EIMSK',0x44:'TCCR0A',0x45:'TCCR0B',0x47:'OCR0A',0x48:'OCR0B',0x53:'SMCR',0x60:'WDTCSR',0x68:'PCICR',0x69:'EICRA',0x6b:'PCMSK0',0x6c:'PCMSK1',0x6d:'PCMSK2',0x6f:'TIMSK1',0x70:'TIMSK2',0x7a:'ADCSRA',0x7b:'ADCSRB',0x7c:'ADMUX',0x80:'TCCR1A',0x81:'TCCR1B',0xb0:'TCCR2A',0xb1:'TCCR2B',0xb2:'TCNT2',0xb3:'OCR2A',0xb4:'OCR2B'};for(const [a,n] of [[0x78,'ADC'],[0x84,'TCNT1'],[0x86,'ICR1'],[0x88,'OCR1A'],[0x8a,'OCR1B']]){m[a]=n+'<';m[a+1]=n+'>'}return m})()
// Table des vecteurs de l'ATmega328P, dans l'ordre de priorité. L'adresse, en mots, vaut deux fois le rang.
const avrVectors='RESET INT0 INT1 PCINT0 PCINT1 PCINT2 WDT TIMER2_COMPA TIMER2_COMPB TIMER2_OVF TIMER1_CAPT TIMER1_COMPA TIMER1_COMPB TIMER1_OVF TIMER0_COMPA TIMER0_COMPB TIMER0_OVF SPI USART_RX USART_UDRE USART_TX ADC'.split(' ')
function avrMachine(text,io,symbols=null){
 const {flash}=symbols||avrImage(text),rom=new Uint16Array(16384)
 for(let i=0;i<rom.length;i++)rom[i]=flash[2*i]|flash[2*i+1]<<8
 const m=new Uint8Array(2304),S=95,C=1,Z=2,N=4,V=8,F=16,H=32,T=64,I=128
 const vm={now:0,wake:0,port:io,vars:{},stats:new Map(),log:[],baud:9600,rx:'',avr:true,model:'uno',registers:m}
 let pc=0,cycles=0,ticks=0,uart='',delayIRQ=0
 // Périphériques : prochain rendez-vous en cycles, interruptions en attente (un bit par vecteur), octet haut gardé, mode de veille.
 let due=Infinity,pend=0,high=0,asleep=null
 const jobs=[],watch=new Map()
 const sync=()=>vm.now=vm.wake=cycles/16000
 vm.peek=pin=>+(io.read(pin)>2.5);vm.watched=()=>watch
 vm.attach=(pin,mode,handler,name)=>{watch.set(pin,{mode,handler,name,last:vm.peek(pin)});plan()};vm.detach=pin=>watch.delete(pin)
 vm.addTimer=(period,auto,handler,first=period)=>{
  const j={next:cycles/16000+first,period,auto,handler};jobs.push(j);plan()
  return {stop(){const i=jobs.indexOf(j);if(i>=0)jobs.splice(i,1)},due:()=>jobs.includes(j)?j.next:null,shift:ms=>{j.next+=ms;plan()}}
 }
 vm.call=(name,[pin,...v])=>{
  if(name==='pulseDuty')return serialBusCall(name,[pin,...v],vm)
  if(io.pwm)delete io.pwm[pin];port(pin<8?2:pin<14?0:1)
 }
 function fresh(){vm.regs=avrStart(vm,'m328');vm.regs.reg={};vm.regs.raise=name=>{pend|=1<<avrVectors.indexOf(name)}}
 fresh()
 // Prochain moment à surveiller. Une broche surveillée se relit toutes les 32 µs, et dès qu'une sortie change.
 function plan(){
  due=Infinity;for(const j of jobs)due=Math.min(due,j.next)
  if(vm.watch)due=Math.min(due,vm.kick+vm.watch)
  due=due*16000-1e-3
  if(watch.size||vm.regs?.reg.PCICR)due=Math.min(due,cycles+512)
 }
 function look(){
  for(const w of watch.values()){const l=vm.peek(w.pin??=[...watch].find(x=>x[1]===w)[0]);if(w.mode===0?!l:l!==w.last&&(w.mode===1||w.mode===(l?3:2)))w.handler();w.last=l}
  if(vm.regs.reg.PCICR)for(const g of avrChanges(vm))vm.regs.raise('PCINT'+g)
 }
 function events(){
  sync()
  for(const j of [...jobs])if(jobs.includes(j)&&j.next<=vm.now+1e-7){if(j.auto)j.next+=j.period;else jobs.splice(jobs.indexOf(j),1);j.handler()}
  look()
  // Chien de garde : la mémoire vive garde ses octets, tout le reste repart de zéro.
  if(vm.watch&&vm.now>=vm.kick+vm.watch-1e-7){
   if(uart){vm.log.push({t:vm.now,text:uart});uart=''}
   vm.log.push({t:vm.now,text:'Redémarrage · chien de garde\n'});m.fill(0,0,256);put(93,2303);pc=0;ticks=pend=high=0;asleep=vm.sleep=null;frames.length=0
   jobs.length=0;watch.clear();vm.watch=0;vm.born=vm.now;if(io.pwm)for(const k of Object.keys(io.pwm))delete io.pwm[k];fresh();for(const k of [0,1,2])port(k)
  }
  plan()
 }
 // Lecture et écriture d'un registre de 16 bits : l'octet haut passe par une case d'attente, comme dans la puce.
 function regRead(name){
  sync();const side=name.at(-1);if(side!=='<'&&side!=='>')return avrGet(vm,name)
  if(side==='>')return high
  const v=avrGet(vm,name.slice(0,-1));high=v>>8;return v&255
 }
 function regWrite(name,x){
  sync();const side=name.at(-1);if(side==='>'){high=x;return}
  if(side==='<'){name=name.slice(0,-1);x|=high<<8}
  if(/^TIFR/.test(name))for(const [b,k] of ['OVF','COMPA','COMPB'].entries())if(x>>b&1)pend&=~(1<<avrVectors.indexOf('TIMER'+name[4]+'_'+k))
  // Le compteur 0 garde son propre calcul, avec millis() : ici, seules ses sorties sont suivies.
  if(/^(?:TCCR|OCR)0/.test(name)){vm.regs.reg[name]=x;vm.regs.sets={...vm.regs.sets,0:undefined};avrOutputs(vm,0)}
  else avrSet(vm,name,x)
  plan()
 }
 // Avec les symboles : appels en cours, temps passé par fonction, ligne du croquis et points d'arrêt (point 52).
 const frames=[],marks={key:'',at:null,last:null,moved:false}
 vm.calls=[]
 function entered(target,interrupt){
  if(frames.length>400)frames.length=0
  // Une interruption passe par la table des vecteurs : on nomme la fonction qu'elle vise.
  if(interrupt){const op=rom[target];target=op===0x940c?rom[target+1]:op>>12===12?target+1+((op<<20)>>20):target}
  const name=symbols.nameAt(target),up=frames.at(-1),st=vm.stats.get(name)||{calls:0,ms:0,max:0}
  vm.stats.set(name,st);st.calls++
  const c={name,kind:interrupt?'irq':'fn',line:symbols.lineAt(target)||undefined,from:cycles/16000,to:null,depth:up?up.call.depth+1:0,up:up?.call||null}
  frames.push({sp:pair(93),call:c,from:pc,target})
  vm.calls.push(c);if(vm.calls.length>6000)vm.calls.splice(0,1500)
 }
 function left(){
  const sp=pair(93)
  while(frames.length&&frames.at(-1).sp<sp){
   const c=frames.pop().call,st=vm.stats.get(c.name),ms=cycles/16000-c.from
   c.to=cycles/16000
   if(st){st.ms+=ms;st.max=Math.max(st.max,ms)}
  }
 }
 const pair=a=>m[a]|m[a+1]<<8
 function put(a,x){m[a]=x;m[a+1]=x>>8}
 put(93,2303)
 function push(v){const sp=pair(93);if(sp<256||sp>=2304)throw Error('Débordement de pile AVR.');m[sp]=v;put(93,sp-1)}
 function pop(){const sp=pair(93)+1;if(sp>=2304)throw Error('Pile AVR vide.');put(93,sp);return m[sp]}
 // Le compilateur remplace parfois un dernier appel par un saut : la fonction atteinte compte comme appelée.
 function jump(target){if(symbols&&symbols.heads[target]&&frames.at(-1)?.target!==target&&symbols.nameAt(target)!==symbols.nameAt(pc-1))entered(target);pc=target}
 function call(target,interrupt){push(pc);push(pc>>8);if(symbols&&(interrupt||target!==pc))entered(target,interrupt);pc=target}
 const base=[8,14,0],width=[6,6,8]
 function port(index){
  const a=35+3*index
  for(let j=0;j<width[index];j++){
   const pin=base[index]+j,drive=m[a+1]&(1<<j),hi=m[a+2]&(1<<j)
   io.modes[pin]=drive?1:hi?2:0
   if(drive){if(!vm.regs?.outs.has('on'+pin))io.level[pin]=hi?5:0}
   else delete io.level[pin]
  }
  io.edges?.(cycles/16000)
  if(vm.regs?.late.size){sync();avrLate(vm)}
  if(watch.size||vm.regs?.reg.PCICR)look()
 }
 function read(a){
  if(a>=35&&a<=41&&(a-35)%3===0){
   const k=(a-35)/3
   let v=0
   for(let j=0;j<width[k];j++)if(io.read(base[k]+j)>2.5)v|=1<<j
   return v
  }
  if(a===192)return 96|(m[a]&3)|(vm.rx.length?128:0)
  if(avrHexNames[a]&&(a<0x44||a>0x48))return regRead(avrHexNames[a])
  if(a===198){const n=vm.rx.charCodeAt(0);vm.rx=vm.rx.slice(1);return n||0}
  if(a>=2304)throw Error('Lecture hors SRAM.')
  return m[a]
 }
 function write(a,x){
  x&=255
  if(a>=2304)throw Error('Écriture hors SRAM.')
  if(a>=35&&a<=43){
   const k=Math.floor((a-35)/3)
   if((a-35)%3===0)m[a+2]^=x
   else m[a]=x
   port(k);return
  }
  if(a===53){m[a]&=~x;return}
  if(a===188&&x&32)throw Error('Ce programme compilé utilise le bus I²C de la puce, que le mode .hex n’imite pas. Lance plutôt le croquis.')
  if(a===78)throw Error('Ce programme compilé utilise le bus SPI de la puce, que le mode .hex n’imite pas. Lance plutôt le croquis.')
  if(avrHexNames[a]){m[a]=x;return regWrite(avrHexNames[a],x)}
  if(a===95&&!(m[S]&I)&&(x&I))delayIRQ=2
  m[a]=x
  if(a===198){
   const speed=16000000/((m[192]&2?8:16)*(1+pair(196)))
   vm.baud=[300,1200,2400,4800,9600,19200,38400,57600,115200,230400,250000,500000,1000000].reduce((a,b)=>Math.abs(a-speed)<Math.abs(b-speed)?a:b)
   if(io.trace)traceUART(io.trace,cycles/16000,'1',[x],speed,{bits:5+(m[194]>>1&3),parity:['N','N','E','O'][m[194]>>4&3],stop:m[194]&8?2:1})
   if(vm.serialMain?.baud!==speed){vm.model='uno';vm.baud=speed;vm.format=null;serialMain(vm);if(vm.serialMain)vm.serialMain.baud=speed}if(vm.serialMain)serialMainSend(vm,[x])
   if(x!==13)uart+=String.fromCharCode(x)
   if(x===10||uart.length>=256){vm.log.push({t:cycles/16000,text:uart});if(vm.log.length>500)vm.log.shift();uart=''}
  }
  if(a===63){
   const addr=pair(65)&1023,cfg=io.config
   if(x&1)m[64]=cfg.eeprom?.[addr]??255
   if(x&2){cfg.eeprom??=Array(1024).fill(255);cfg.eeprom[addr]=m[64];vm.dirty=true}
   m[a]=x&248
  }
 }
 function sign(r,ov,zero=r===0){
  const neg=!!(r&128)
  return (neg?N:0)|(ov?V:0)|(neg!==!!ov?F:0)|(zero?Z:0)
 }
 function alu(a,b,sub,carry,chain){
  const val=sub?a-b-carry:a+b+carry,r=val&255
  const ov=(sub?(a^b):~(a^b))&(a^r)&128
  m[S]=(m[S]&192)|((a^b^r)&16?H:0)|sign(r,ov,!r&&(!chain||m[S]&Z))|(val<0||val>255?C:0)
  return r
 }
 function skip(){
  const op=rom[pc++],two=(op&0xfe0c)===0x940c||(op&0xfc0f)===0x9000
  if(two)pc++
  return two?3:2
 }
 function execute(){
  if(pc<0||pc>=rom.length)throw Error('Saut hors flash AVR.')
  const op=rom[pc++],d=(op>>4)&31,r=(op&15)|((op>>5)&16),a=m[d],b=m[r],k=(op&15)|((op>>4)&240),kind=op>>12
  const low=op&15,bit=1<<(op&7),imm=16+(d&15)
  if(!op)return 1
  if(kind===14){m[imm]=k;return 1}
  if(kind===12||kind===13){
   const target=pc+((op<<20)>>20)
   if(kind===13){call(target);return 3}
   jump(target);return 2
  }
  if(kind===11){
   const addr=32+(op&15)+((op>>5)&48)
   if(op&2048)write(addr,a);else m[d]=read(addr)
   return 1
  }
  if(kind===15){
   if((op&0xf808)===0xf808)throw Error('Instruction AVR réservée à l’adresse 0x'+((pc-1)*2).toString(16))
   if(!(op&2048)){
    if(!!(m[S]&bit)!==!!(op&1024)){pc+=(op<<22)>>25;return 2}
   }else if(op&1024){
    if(!!(a&bit)===!!(op&512))return skip()
   }else if(op&512)m[S]=(m[S]&~T)|(a&bit?T:0)
   else m[d]=(a&~bit)|(m[S]&T?bit:0)
   return 1
  }
  if(kind===8||kind===10){
   const addr=pair(op&8?28:30)+(op&7)+((op>>7)&24)+((op>>8)&32)
   if(op&512)write(addr,a);else m[d]=read(addr)
   return 2
  }
  if(kind>=3&&kind<=7){
   const x=m[imm]
   if(kind<6){const v=alu(x,k,true,kind===4?m[S]&1:0,kind===4);if(kind!==3)m[imm]=v}
   else {m[imm]=kind===6?x|k:x&k;m[S]=(m[S]&225)|sign(m[imm],0)}
   return 1
  }
  if(kind<3){
   if((op&0xff00)===0x100){put((d&15)*2,pair((r&15)*2));return 1}
   if((op&0xff00)===0x200){
    const val=(m[imm]<<24>>24)*(m[16+(r&15)]<<24>>24)
    put(0,val);m[S]=(m[S]&252)|(val<0?C:0)|(!val?Z:0);return 2
   }
   switch(op>>10){
    case 1:alu(a,b,true,m[S]&1,true);break
    case 2:m[d]=alu(a,b,true,m[S]&1,true);break
    case 3:m[d]=alu(a,b,false,0);break
    case 4:if(a===b)return skip();break
    case 5:alu(a,b,true,0);break
    case 6:m[d]=alu(a,b,true,0);break
    case 7:m[d]=alu(a,b,false,m[S]&1);break
    case 8:case 9:case 10:m[d]=kind===2&&op<0x2400?a&b:op<0x2800?a^b:a|b;m[S]=(m[S]&225)|sign(m[d],0);break
    case 11:m[d]=b;break
    default:return unsupported(op)
   }
   return 1
  }
  if((op&0xfc00)===0x9000){
   const store=op&512
   if(!low){const addr=rom[pc++];if(store)write(addr,a);else m[d]=read(addr);return 2}
   if(low===15){if(store)push(a);else m[d]=pop();return 2}
   if(!store&&(low===4||low===5)){m[d]=flash[pair(30)]??255;if(low===5)put(30,pair(30)+1);return 3}
   if(![1,2,9,10,12,13,14].includes(low))return unsupported(op)
   const ptr=low>=12?26:low>=9?28:30
   if((low&3)===2)put(ptr,pair(ptr)-1)
   if(store)write(pair(ptr),a);else m[d]=read(pair(ptr))
   if((low&3)===1)put(ptr,pair(ptr)+1)
   return 2
  }
  if((op&0xfe0c)===0x940c){const target=rom[pc++];if(op&2){call(target);return 4}jump(target);return 3}
  if((op&0xff0f)===0x9408){
   const f=1<<(d&7)
   if(op&128)m[S]&=~f;else{m[S]|=f;if(f===I)delayIRQ=2}
   return 1
  }
  if(op===0x9588)return sleepNow()
  if(op===0x95a8){sync();avrDogCall(vm,'wdt_reset');plan();return 1}
  if(op===0x9508||op===0x9518){pc=(pop()<<8)|pop();if(symbols)left();if(op&16){m[S]|=I;delayIRQ=2}return 4}
  if(op===0x9409){jump(pair(30));return 2}
  if(op===0x9509){call(pair(30));return 3}
  if(op===0x95c8){m[0]=flash[pair(30)]??255;return 3}
  if((op&0xfe00)===0x9400){
   switch(low){
    case 0:m[d]=~a;m[S]=(m[S]&224)|sign(m[d],0)|C;break
    case 1:m[d]=alu(0,a,true,0);break
    case 2:m[d]=(a<<4)|(a>>4);break
    case 3:case 10:m[d]=a+(low===3?1:-1);m[S]=(m[S]&225)|sign(m[d],a===(low===3?127:128));break
    case 5:case 6:case 7:
    m[d]=(a>>1)|(low===5?a&128:low===7?(m[S]&1)<<7:0)
    m[S]=(m[S]&224)|sign(m[d],!!(m[d]&128)!==!!(a&1))|(a&1);break
    default:return unsupported(op)
   }
   return 1
  }
  if((op&0xfe00)===0x9600){
   const p=24+((op>>3)&6),x=pair(p),n=(op&15)|((op>>2)&48),sub=op&256
   const val=x+(sub?-n:n),neg=!!(val&32768),ov=(!!(x&32768)!==neg)&&(neg!==!!sub)
   put(p,val);m[S]=(m[S]&224)|sign(val>>8,ov,!(val&65535))|(val<0||val>65535?C:0);return 2
  }
  if((op&0xfc00)===0x9800){
   const addr=32+((op>>3)&31),val=read(addr)
   if(op&256)return !!(val&bit)===!!(op&512)?skip():1
   write(addr,op&512?val|bit:val&~bit);return 2
  }
  if((op&0xfc00)===0x9c00){const n=a*b;put(0,n);m[S]=(m[S]&252)|(n>>15)|(!n?Z:0);return 2}
  return unsupported(op)
 }
 function unsupported(op){throw Error('Instruction AVR non prise en charge 0x'+op.toString(16)+' à 0x'+((pc-1)*2).toString(16))}
 const divisor=[0,1,8,64,256,1024,0,0]
 // SLEEP : la puce s'arrête jusqu'à une interruption. Hors du mode idle, les compteurs s'arrêtent aussi.
 function sleepNow(){if(m[83]&1){
  sync();const mode=m[83]>>1&7;asleep={mode,rx:vm.rx.length};powerMark(vm)
  if(mode)vm.sleep={name:'Veille « '+(avrModeNames[mode]||'réservée')+' »',from:vm.now,until:Infinity,power:'down',level:vm.watch||vm.regs.dog.irq?'dog':''}
  else vm.sleep={name:'Veille « idle »',idle:true,from:vm.now,until:Infinity,power:'nap'}
  plan()
 }return 1}
 function wakeUp(){
  if(!asleep)return
  sync();powerMark(vm);const s=vm.sleep;asleep=vm.sleep=null
  if(!s.idle)(vm.naps??=[]).push({from:s.from,to:vm.now,name:s.name,cause:0,pins:[],said:pend&1<<6?'le chien de garde':'une broche'})
  if(vm.naps?.length>50)vm.naps.shift()
 }
 function doze(){
  const idle=!asleep.mode,period=divisor[m[69]&7]
  let to=Math.min(due,cycles+4096);if(idle&&period&&m[110]&1)to=Math.min(to,cycles+Math.max(1,period*(256-m[70])-ticks))
  to=Math.max(cycles+1,Math.ceil(to));const cost=to-cycles
  if(!idle){const ms=cost/16000;for(const [n,t] of Object.entries(vm.regs.tm))if(n)t.base+=ms;for(const l of vm.regs.jobs.values())for(const j of l)j.shift(ms)}
  if((m[S]&I)&&(pend||idle&&(vm.rx.length>asleep.rx&&m[193]&128||m[53]&m[110])))return 0
  return cost
 }
 function step(){
  let cost
  if(asleep){cost=doze();if(!cost){if(asleep.mode===2||asleep.mode===3)cost=16384;wakeUp()}else if(asleep.mode){cycles+=cost;if(cycles>=due)events();return}}
  else cost=execute()
  const period=divisor[m[69]&7]
  if(period&&(ticks+=cost)>=period){
   const from=m[70],next=from+Math.floor(ticks/period),w=m[68]&3|m[69]>>1&4,top=w===2||w===7?m[71]:255;ticks%=period
   if(next>top&&from<=top){m[70]=(next-top-1)%(top+1);if(w!==2)m[53]|=1}else{m[70]=next;if(next>255)m[53]|=1}
   // Comparaisons A et B : le drapeau se lève au pas qui suit l'égalité.
   if(from<=m[71]&&next>m[71])m[53]|=2
   if(from<=m[72]&&next>m[72])m[53]|=4
  }
  if(delayIRQ)delayIRQ--
  if(!delayIRQ&&(m[S]&I)){
   let irq=0
   const t0=m[53]&m[110],first=pend?31-Math.clz32(pend&-pend):99
   if(first<14){pend&=~(1<<first);irq=2*first}
   else if(t0&2){m[53]&=253;irq=28}
   else if(t0&4){m[53]&=251;irq=30}
   else if(t0&1){m[53]&=254;irq=32}
   else if(vm.rx.length&&m[193]&128)irq=36
   else if(m[193]&32)irq=38
   else if(first<99){pend&=~(1<<first);irq=2*first}
   if(irq){if(asleep)wakeUp();m[S]&=127;call(irq,true);cost+=4;ticks+=4}
  }
  cycles+=cost
  if(cycles>=due)events()
 }
 function stamp(){vm.pc=pc;vm.cycles=cycles;vm.now=vm.wake=cycles/16000;if(symbols)vm.line=symbols.lineAt(pc)||frames.reduce((n,f)=>symbols.lineAt(f.from-1)||n,0)||vm.line}
 // Une erreur garde l'adresse, et dit la fonction et la ligne quand les symboles les connaissent.
 function guarded(run){
  try{run()}catch(e){
   stamp()
   if(symbols){const p=symbols.at(pc);if(p.fn)e.message+=' · fonction '+p.fn+(p.line?' ('+p.file+', ligne '+p.line+')':'');if(p.own)e.line=p.line}
   throw e
  }
 }
 vm.instruction=()=>{guarded(step);stamp()}
 // Pas à pas : une instruction sans symboles, une ligne du croquis avec. Une longue attente s'arrête au bout de 0,5 s simulée.
 vm.step=()=>{
  if(!symbols)return vm.instruction()
  const line=symbols.lineAt(pc),depth=frames.length,from=pc,limit=cycles+8000000
  guarded(()=>{do step();while(cycles<limit&&!(symbols.begins[pc]&&(symbols.lineAt(pc)!==line||frames.length<depth||pc<=from)))})
  stamp()
  vm.waiting=cycles>=limit?symbols.at(pc).fn:''
 }
 vm.advance=target=>{
  const end=Math.min(cycles+4000000,Math.ceil(target*16000)),stops=symbols&&breakpoints.size?stopMap():null
  guarded(()=>{
   if(stops)while(cycles<end){
    step()
    if(!symbols.begins[pc])continue
    const line=symbols.lineAt(pc),last=marks.last
    if(line&&line!==last?.line)marks.moved=true
    // Une ligne découpée en plusieurs morceaux par le compilateur n'arrête qu'une fois par passage.
    if(stops[pc]&&(marks.moved||!last||pc<=last.pc)){marks.last={line,pc};marks.moved=false;vm.paused=true;vm.pauseText='Arrêt ligne '+line;break}
   }
   else while(cycles<end)step()
  })
  stamp();powerMark(vm)
 }
 function stopMap(){
  const key=[...breakpoints].join()
  if(marks.key!==key){marks.key=key;marks.at=new Uint8Array(16384);for(const n of breakpoints)for(const a of symbols.stops(n).at)marks.at[a]=1}
  return marks.at
 }
 if(symbols){
  Object.defineProperty(vm,'vars',{get:()=>symbols.values(m),enumerable:true})
  vm.symbols=symbols
  // Du plus profond au plus haut : là où en est le programme, puis chaque appel qui y mène.
  vm.stack=()=>[symbols.at(pc),...frames.slice().reverse().map(f=>symbols.at(Math.max(0,f.from-1))).filter(p=>p.fn)]
 }
 stamp()
 return vm
}

function setFirmware(info){
 loadedFirmware=info
 $('hexMode').hidden=!info
 $('hexMode').style.display=info?'inline-flex':'none'
 controls()
}
