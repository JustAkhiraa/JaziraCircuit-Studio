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
function avrMachine(text,io,symbols=null){
 const {flash}=symbols||avrImage(text),rom=new Uint16Array(16384)
 for(let i=0;i<rom.length;i++)rom[i]=flash[2*i]|flash[2*i+1]<<8
 const m=new Uint8Array(2304),S=95,C=1,Z=2,N=4,V=8,F=16,H=32,T=64,I=128
 const vm={now:0,wake:0,port:io,vars:{},stats:new Map(),log:[],baud:9600,rx:'',avr:true,registers:m}
 let pc=0,cycles=0,ticks=0,uart='',delayIRQ=0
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
 if(drive)io.level[pin]=hi?5:0
 else delete io.level[pin]
 }
 io.edges?.(cycles/16000)
 }
 function read(a){
 if(a>=35&&a<=41&&(a-35)%3===0){
 const k=(a-35)/3
 let v=0
 for(let j=0;j<width[k];j++)if(io.read(base[k]+j)>2.5)v|=1<<j
 return v
 }
 if(a===192)return 96|(m[a]&3)|(vm.rx.length?128:0)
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
 if(a===95&&!(m[S]&I)&&(x&I))delayIRQ=2
 m[a]=x
 if(a===198){
 const speed=16000000/((m[192]&2?8:16)*(1+pair(196)))
 vm.baud=[300,1200,2400,4800,9600,19200,38400,57600,115200,230400,250000,500000,1000000].reduce((a,b)=>Math.abs(a-speed)<Math.abs(b-speed)?a:b)
 if(io.trace&&typeof traceUART==='function')traceUART(io.trace,cycles/16000,'1',[x],speed,{bits:5+(m[194]>>1&3),parity:['N','N','E','O'][m[194]>>4&3],stop:m[194]&8?2:1})
 if(typeof serialMain==='function'){if(vm.serialMain?.baud!==speed){vm.model='uno';vm.baud=speed;vm.format=null;serialMain(vm);if(vm.serialMain)vm.serialMain.baud=speed}if(vm.serialMain)serialMainSend(vm,[x])}
 if(x!==13)uart+=String.fromCharCode(x)
 if(x===10||uart.length>=256){vm.log.push({t:cycles/16000,text:uart});if(vm.log.length>500)vm.log.shift();uart=''}
 }
 if(a===122&&(x&64)){
 const v=Math.max(0,Math.min(1023,Math.round(io.read(14+(m[124]&7))*1023/5)))
 put(120,m[124]&32?v<<6:v);m[122]=x&191|16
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
 function step(){
 let cost=execute()
 const period=divisor[m[69]&7]
 if(period&&(ticks+=cost)>=period){
 const next=m[70]+Math.floor(ticks/period);ticks%=period
 m[70]=next;if(next>255)m[53]|=1
 }
 if(delayIRQ)delayIRQ--
 if(!delayIRQ&&(m[S]&I)){
 let irq=0
 if(m[53]&m[110]&1){m[53]&=254;irq=32}
 else if(vm.rx.length&&m[193]&128)irq=36
 else if(m[193]&32)irq=38
 if(irq){m[S]&=127;call(irq,true);cost+=4;ticks+=4}
 }
 cycles+=cost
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
 const end=Math.min(cycles+4000000,Math.ceil(target*16000)),stops=symbols&&typeof breakpoints!=='undefined'&&breakpoints.size?stopMap():null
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
 stamp()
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

let firmware7=null
function setFirmware(info){
 firmware7=info
 $('hexMode').hidden=!info
 $('hexMode').style.display=info?'inline-flex':'none'
 controls()
}
