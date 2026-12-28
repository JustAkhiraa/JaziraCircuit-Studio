// Puces personnalisées exécutées dans le montage : fichier .wasm de l'utilisateur, API publique des puces Wokwi.
// Chaque puce tourne sous wasm-guard.js : budget d'instructions par milliseconde simulée, mémoire plafonnée,
// aucun accès à la page, au réseau ou aux fichiers. UART : voir serial.js. Lecture de la mémoire du processeur : non imitée.
const chipRuns=new Map()
let chipReport=[]
const chipBudget=()=>({steps:Math.max(1000,Math.min(20000000,Math.round(+lab.chipSteps)||1000000)),pages:Math.max(1,Math.min(256,Math.round(+lab.chipPages)||16))})
const chipName=p=>p.chipLabel||String(p.rawType||'').replace(/^chip-/,'')||'sans nom'
const chipBytes=p=>Uint8Array.from(atob(p.wasm),c=>c.charCodeAt(0))
// Un caractère par octet, par morceaux : un appel unique dépasserait la limite d'arguments.
const bytesText=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.slice(i,i+8192));return s}
const toBase64=bytes=>btoa(bytesText(bytes))
// Description .chip.json : contacts (32 au plus), réglages et écran.
function chipSpec(text){
 let d;try{d=JSON.parse(text)}catch{throw Error('Fichier .json illisible.')}
 if(!Array.isArray(d.pins)||!d.pins.length)throw Error('Le fichier .json doit contenir la liste « pins ».')
 const ports=d.pins.map(v=>String(v??'').trim()).filter(Boolean)
 if(ports.length>32)throw Error('Cette puce a '+ports.length+' contacts. Le studio en accepte 32.')
 if(!ports.every(v=>/^[a-zA-Z0-9._+/-]{1,48}$/.test(v)))throw Error('Un nom de contact est incorrect.')
 if(new Set(ports).size!==ports.length)throw Error('Deux contacts portent le même nom.')
 const controls=(Array.isArray(d.controls)?d.controls:[]).slice(0,12).filter(c=>/^\w{1,40}$/.test(c?.id||'')).map(c=>({id:c.id,label:String(c.label||c.id).slice(0,40),min:+c.min||0,max:Number.isFinite(+c.max)?+c.max:100,step:+c.step>0?+c.step:1}))
 const w=Math.round(+d.display?.width),h=Math.round(+d.display?.height),display=w>0&&h>0&&w<=320&&h<=320?{width:w,height:h}:null
 return {name:String(d.name||'Puce').slice(0,40),ports,controls,display}
}
function startChip(p,clock){
 const name=chipName(p),limits=chipBudget(),meter=chipMeter(name,limits,false),guarded=guardWasm(chipBytes(p),name,limits)
 const list=[],timers=[],attrs=[],texts=[],i2c=[],spi=[],uarts=[],logs=[]
 const run={p,name,meter,pins:list,timers,i2c,spi,logs,now:clock,frame:null,version:0,line:''}
 let x
 const view=()=>new DataView(x.exports.memory.buffer),u32=at=>view().getUint32(at,true),i32=at=>view().getInt32(at,true)
 const call=(index,...args)=>{const f=x.exports.__indirect_function_table?.get(index);if(!f)throw new ChipLimit(name,'crash','appelle une fonction absente.');return meter.call(f,...args)}
 const text=at=>{const m=new Uint8Array(x.exports.memory.buffer);let e=at;while(m[e]&&e<at+256)e++;return new TextDecoder().decode(m.subarray(at,e))}
 const pin=i=>list[i]||(()=>{throw new ChipLimit(name,'pins','utilise un contact inconnu ('+i+').')})()
 const high=()=>logicVoltage()
 const mode=(q,m)=>{q.mode=m;q.out=m===1?(q.value?high():0):m===16?0:m===17?high():null;if(m===16||m===17){q.mode=1;q.value=+(m===17)}}
 const missing=what=>()=>{throw new ChipLimit(name,'module','utilise '+what+', pas encore imité par le studio.')}
 const arm=(t,ms,repeat)=>{const timer=timers[t];if(!timer)return;timer.period=Math.max(0,ms);timer.next=run.now+timer.period;timer.repeat=!!repeat}
 const env={
  pinInit(at,m){if(list.length>=64)throw new ChipLimit(name,'pins','déclare plus de 64 contacts.');const label=text(at),k=p.ports.indexOf(label),q={name:label,k:k<0?null:k+1,value:0,seen:null,watch:null};list.push(q);mode(q,m);return list.length-1},
  pinRead(i){const q=pin(i);return q.mode===1?q.value:run.level(q)},
  pinWrite(i,v){const q=pin(i);q.value=+!!v;if(q.mode===1)q.out=v?high():0},
  pinMode(i,m){mode(pin(i),m)},
  pinWatch(i,at){const q=pin(i);if(q.watch)return 0;q.watch={user:u32(at),edge:u32(at+4),fn:u32(at+8)};q.seen=run.level(q);return 1},
  pinWatchStop(i){pin(i).watch=null},
  pinADCRead(i){const q=pin(i);return q.k==null?0:io.voltage(p.id+':P'+q.k)??0},
  pinDACWrite(i,v){const q=pin(i);q.out=Math.max(0,Math.min(5,+v||0));return q.out},
  attrInit(at,v){const id=text(at);attrs.push({id,v:v>>>0});return attrs.length-1},
  attrInitFloat(at,v){const id=text(at);attrs.push({id,v,float:true});return attrs.length-1},
  attrRead(i){const a=attrs[i];return a?Math.trunc(p.attrs?.[a.id]??a.v):0},
  attrReadFloat(i){const a=attrs[i];return a?+(p.attrs?.[a.id]??a.v):0},
  attrStringInit(at){texts.push(text(at));return texts.length},
  stringGetLength(i){return new TextEncoder().encode(String(p.attrs?.[texts[i-1]]??'')).length},
  stringRead(i,at,size){const b=new TextEncoder().encode(String(p.attrs?.[texts[i-1]]??'')).subarray(0,Math.max(0,size-1));new Uint8Array(x.exports.memory.buffer).set([...b,0],at);return b.length},
  timerInit(at){if(timers.length>=32)throw new ChipLimit(name,'timers','déclare plus de 32 minuteries.');timers.push({user:u32(at),fn:u32(at+4),next:null});return timers.length-1},
  timerStart(t,micros,repeat){arm(t,micros/1000,repeat)},
  timerStartNanos(t,nanos,repeat){arm(t,nanos/1e6,repeat)},
  timerStop(t){if(timers[t])timers[t].next=null},
  getSimNanos:()=>run.now*1e6,
  i2cInit(at){i2c.push({user:u32(at),address:u32(at+4),scl:i32(at+8),sda:i32(at+12),connect:u32(at+16),read:u32(at+20),write:u32(at+24),disconnect:u32(at+28)});return i2c.length-1},
  spiInit(at){spi.push({user:u32(at),sck:i32(at+4),mosi:i32(at+8),miso:i32(at+12),done:u32(at+20)});return spi.length-1},
  spiStart(i,at,count){const s=spi[i];if(s)Object.assign(s,{at,count,index:0})},
  spiStop(i){const s=spi[i];if(s&&s.count){const n=s.index;s.count=0;if(s.done)call(s.done,s.user,s.at,n)}},
  framebufferInit(wAt,hAt){const d=p.display||{width:128,height:64},v=view();v.setUint32(wAt,d.width,true);v.setUint32(hAt,d.height,true);run.frame={...d,data:new Uint8ClampedArray(d.width*d.height*4)};return 1},
  bufferWrite(id,offset,at,size){const f=run.frame;if(!f||offset+size>f.data.length)throw new ChipLimit(name,'crash','écrit hors de son écran.');f.data.set(new Uint8Array(x.exports.memory.buffer,at,size),offset);run.version++},
  bufferRead(id,offset,at,size){const f=run.frame;if(f&&offset+size<=f.data.length)new Uint8Array(x.exports.memory.buffer).set(f.data.subarray(offset,offset+size),at)},
  // Liaison série : la puce est une extrémité comme une carte. Ses octets partent à sa vitesse, sur les fils posés.
  uartInit(at){
   const q=i32(at+4),r=i32(at+8),baud=u32(at+12),user=u32(at),got=u32(at+16),done=u32(at+20),key=i=>list[i]?.k==null?null:p.id+':P'+list[i].k
   if(uarts.length>=8)throw new ChipLimit(name,'pins','ouvre plus de 8 liaisons série.')
   if(!(baud>0&&baud<=5e6))throw new ChipLimit(name,'module','demande une vitesse série incorrecte ('+baud+').')
   if(list[r])mode(list[r],17)
   const end=serialAdd(io.lan??=newLan(),p.id+'/uart'+uarts.length,{owner:p.id,name:'série '+(uarts.length+1),tx:key(r),rx:key(q),baud,since:run.now,take(v,t){if(!got)return;run.now=Math.max(run.now,t);call(got,user,v)}})
   uarts.push({end,user,done,busy:false});return uarts.length-1
  },
  uartWrite(i,at,count){
   const u=uarts[i];if(!u)return 0
   // Une émission qui finit à cet instant laisse la place à la suivante.
   if(u.busy&&u.until<=run.now+1e-6)u.finish(run.now)
   if(u.busy)return 0
   if(count>4096)throw new ChipLimit(name,'crash','envoie plus de 4 096 octets d’un coup.')
   const until=serialSend(io.lan,u.end,[...new Uint8Array(x.exports.memory.buffer,at,count)],run.now)
   u.busy=true;u.until=until
   const finish=u.finish=t=>{if(!u.busy||u.finish!==finish)return;u.busy=false;run.now=Math.max(run.now,t);if(u.done&&chipRuns.get(p.id)===run)call(u.done,u.user)}
   io.lan.at(until,finish)
   return 1
  }
 }
 const wasi={fd_write(fd,iovs,count,out){let s='',n=0;for(let k=0;k<count;k++){const at=u32(iovs+8*k),size=u32(iovs+8*k+4);n+=size;s+=new TextDecoder().decode(new Uint8Array(x.exports.memory.buffer,at,Math.min(size,4096)))}view().setUint32(out,n,true)
  const parts=(run.line+s).split('\n');run.line=parts.pop().slice(-500);for(const l of parts)logs.push({t:run.now,text:l});if(logs.length>100)logs.splice(0,logs.length-100);return 0}}
 const wasm=new WebAssembly.Module(guarded.bytes),imports={env:{...env},wasi_snapshot_preview1:{...wasi}}
 for(const need of WebAssembly.Module.imports(wasm))if(!imports[need.module]?.[need.name])imports[need.module][need.name]=need.module==='env'?missing('la fonction '+need.name):()=>0
 run.level=q=>{const v=q.k==null?undefined:io.voltage(p.id+':P'+q.k);return v===undefined?+(q.mode===2):+(v>high()/2)}
 try{x=new WebAssembly.Instance(wasm,imports)}catch(e){if(e instanceof ChipLimit)throw e;throw new ChipLimit(name,'module','impossible à démarrer ('+e.message+').')}
 if(!x.exports.memory||!x.exports.chipInit)throw new ChipLimit(name,'module','il manque chipInit() ou la mémoire. Ce n’est pas une puce.')
 meter.attach(x);run.call=call
 run.exchange=(s,byte)=>{const m=new Uint8Array(x.exports.memory.buffer),old=m[s.at+s.index];m[s.at+s.index]=byte;if(++s.index>=s.count){const n=s.count;s.count=0;if(s.done)call(s.done,s.user,s.at,n)}return old}
 if(x.exports._initialize)meter.call(x.exports._initialize)
 meter.call(x.exports.chipInit)
 return run
}
// Répercute les entrées qui ont changé, jusqu'à ce que tout soit stable.
function syncChips(clock){
 for(let round=0;round<16;round++){
  let moved=false
  for(const run of chipRuns.values()){
   run.now=Math.max(run.now,clock)
   for(const [i,q] of run.pins.entries()){
    if(!q.watch||q.mode===1)continue
    const v=run.level(q)
    if(v===q.seen)continue
    q.seen=v;moved=true
    if(q.watch.edge&(v?1:2))run.call(q.watch.fn,q.watch.user,i,v)
   }
  }
  if(!moved)return
 }
}
// Une tranche de temps : budget rendu plein, minuteries dues dans l'ordre, puis entrées.
function advanceChips(clock){
 for(const run of chipRuns.values()){
  run.meter.refill()
  for(let fired=0;;fired++){
   const due=run.timers.reduce((a,t)=>t.next!=null&&t.next<=clock+1e-9&&(!a||t.next<a.next)?t:a,null)
   if(!due)break
   if(fired>=5000)throw new ChipLimit(run.name,'timers','arrêtée : plus de 5 000 minuteries en une milliseconde. Allonge leur période.')
   run.now=Math.max(run.now,due.next);due.next=due.repeat?due.next+due.period:null
   run.call(due.fn,due.user)
  }
  run.now=clock
 }
 syncChips(clock)
}
function startChips(clock=0){
 chipRuns.clear()
 for(const p of parts)if(p.type==='customChip'&&p.wasm)chipRuns.set(p.id,startChip(p,clock))
 io.chipEdge=chipRuns.size?t=>syncChips(t??0):null
 if(chipRuns.size)syncChips(clock)
}
function stopChips(){
 chipReport=[...chipRuns.values()].map(chipState);chipRuns.clear();if(io)io.chipEdge=null
}
const chipState=run=>({id:run.p.id,name:run.name,worst:run.meter.spent(),limits:run.meter.limits,memory:run.meter.memory(),logs:run.logs.slice(-12)})
// Sorties des puces, reprises par le calcul du montage.
function chipDrive(p,drive){
 const run=chipRuns.get(p.id);if(!run)return
 for(const q of run.pins)if(q.k!=null&&q.out!=null)drive(p.id+':P'+q.k,q.out)
}
// Bus I²C : puce à cette adresse sur ces broches, ou undefined si aucune ne répond.
function chipOnBus(address,sda,scl,net){
 for(const run of chipRuns.values())for(const dev of run.i2c){
  const at=(i,want)=>{const q=run.pins[i];return q?.k!=null&&signalPin(run.p,'P'+q.k,net)===want}
  if((dev.address===address||!dev.address)&&at(dev.sda,sda)&&at(dev.scl,scl))return {run,dev}
 }
}
function chipWire(vm,reading,address,count,stop=true){
 const [sda,scl]=vm.wire||[],found=chipOnBus(address,sda,scl,vm.port)
 if(!found)return
 const {run,dev}=found,end=()=>{if(stop&&dev.disconnect)run.call(dev.disconnect,dev.user)}
 run.now=Math.max(run.now,vm.now)
 if(dev.connect&&!run.call(dev.connect,dev.user,address,+reading)){end();return reading?0:2}
 if(reading){vm.rxWire=[];for(let k=0;k<Math.min(32,count);k++)vm.rxWire.push(dev.read?run.call(dev.read,dev.user)&255:255);end();return vm.rxWire.length}
 let result=0
 for(const byte of vm.tx||[])if(!dev.write||!run.call(dev.write,dev.user,byte)){result=3;break}
 vm.tx=null;end();return result
}
const chipAddresses=(sda,scl,net)=>{const out=[];for(const run of chipRuns.values())for(const dev of run.i2c)if(dev.address&&chipOnBus(dev.address,sda,scl,net))out.push(dev.address);return out}
// Bus SPI : la puce échange l'octet dans son tampon ; elle est prévenue quand il est plein.
function chipSpi(vm,byte){
 const [mosi,sck]=vm.spi||[];let answer=null
 for(const run of chipRuns.values())for(const s of run.spi){
  if(!s.count)continue
  const at=(i,want)=>{const q=run.pins[i];return q?.k!=null&&signalPin(run.p,'P'+q.k,vm.port)===want}
  if(!at(s.sck,sck)||s.mosi>=0&&!at(s.mosi,mosi))continue
  const old=run.exchange(s,byte)
  if(s.miso>=0&&at(s.miso,vm.miso))answer=old
 }
 return answer
}
