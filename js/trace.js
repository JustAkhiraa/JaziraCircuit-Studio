// Enregistreur logique : chaque changement de broche, à son heure exacte (points 61 à 68).
// Rien ici ne touche à l'écran : l'affichage est dans trace-panel.js.
// Un canal garde trois listes : heure en ms, niveau (0, 1, 2 = flottant) et ordre d'arrivée.
const traceLimit=40000
function newTrace(){return {ch:new Map(),seq:0,busy:0,lost:0,last:0,marks:[],waves:new Map(),line:new Map()}}
function traceSet(tr,key,t,v,owner=''){
 key=String(key)
 let c=tr.ch.get(key)
 if(!c)tr.ch.set(key,c={t:[],v:[],s:[],owner:''})
 // Une broche tenue par un bus (UART, I²C, SPI) n'écoute que lui, comme sur la puce.
 if(owner)c.owner=owner
 else if(c.owner)return
 const n=c.t.length
 if(n&&c.v[n-1]===v)return
 if(n&&t<c.t[n-1])t=c.t[n-1]
 c.t.push(t);c.v.push(v);c.s.push(tr.seq++)
 if(n>traceLimit)for(const k of ['t','v','s'])c[k].splice(0,8000)
}
// Rang du dernier changement survenu à l'instant t ou avant. −1 : rien encore.
function traceIndex(c,t){
 let lo=0,hi=c?.t.length||0
 while(lo<hi){const m=(lo+hi)>>1;if(c.t[m]<=t)lo=m+1;else hi=m}
 return lo-1
}
function traceLevel(tr,key,t){const c=tr.ch.get(String(key)),i=c?traceIndex(c,t):-1;return i<0?null:c.v[i]}
// Changements de plusieurs canaux, dans l'ordre exact. Deux changements au même instant gardent leur ordre d'arrivée.
function traceEvents(tr,keys,from=-Infinity,to=Infinity){
 const out=[]
 for(const key of keys.map(String)){
  const c=tr.ch.get(key);if(!c)continue
  for(let i=traceIndex(c,from)+1;i<c.t.length&&c.t[i]<=to;i++)out.push({t:c.t[i],s:c.s[i],key,v:c.v[i]})
 }
 return out.sort((a,b)=>a.t-b.t||a.s-b.s)
}
// Vrais fronts d'une voie, du début inclus : ni l'état de départ, ni les passages par Z.
function traceEdges(tr,key,from=-Infinity,to=Infinity){
 const c=tr.ch.get(String(key)),out=[]
 if(c)for(let i=Math.max(1,traceIndex(c,from-1e-7)+1);i<c.t.length&&c.t[i]<=to;i++)if(c.v[i]!==2&&c.v[i-1]!==2)out.push({t:c.t[i],s:c.s[i],v:c.v[i]})
 return out
}
function traceSlice(tr,from,to){
 const out=newTrace();out.last=to
 for(const [key,c] of tr.ch){
  const i=traceIndex(c,from),d={t:[],v:[],s:[],owner:c.owner}
  if(i>=0){d.t.push(from);d.v.push(c.v[i]);d.s.push(c.s[i])}
  for(let j=i+1;j<c.t.length&&c.t[j]<=to;j++){d.t.push(c.t[j]);d.v.push(c.v[j]);d.s.push(c.s[j])}
  if(d.t.length)out.ch.set(key,d)
 }
 out.marks=tr.marks.filter(m=>m.t>=from&&m.t<=to)
 return out
}

// ── Liaison avec la simulation ─────────────────────────────────────────
// Mesures nommées : une broche de la carte garde son numéro ; un autre point du montage devient un canal à part.
function traceNames(net){
 const board=controller(),names=lab.names||{},byRoot=new Map(),labels={},extra=[]
 if(board)for(const p of pins[board.type])if(p.num!=null){const r=net.root(board.id+':'+p.id);if(!byRoot.has(r))byRoot.set(r,[]);byRoot.get(r).push(String(p.num))}
 for(const [ref,name] of Object.entries(names)){
  if(!part(ref.split(':')[0]))continue
  const r=net.root(ref),own=byRoot.get(r)
  if(own){for(const k of own)labels[k]??=name}
  else if(extra.length<24&&!extra.some(e=>e.root===r)){extra.push({key:ref,root:r});labels[ref]=name}
 }
 return {labels,extra,byRoot}
}
function startTrace(net){
 const tr=net.trace=newTrace(),half=logicVoltage()/2
 tr.last=net.now||0
 let root=null,groups=null
 // Voies reliées au même fil : elles changent ensemble. Relu seulement quand le câblage change.
 const group=()=>{
  if(root===net.root)return
  root=net.root;groups=new Map();const {extra,byRoot}=traceNames(net)
  for(const [r,keys] of byRoot)groups.set(r,keys.slice())
  const add=(r,k)=>{if(!groups.has(r))groups.set(r,[]);groups.get(r).push(k)}
  for(const e of extra)add(e.root,e.key)
  for(const p of parts)if(p.type==='probe8')for(let j=0;j<8;j++)add(root(p.id+':D'+j),p.id+'_D'+j)
  tr.extra=extra;tr.of=new Map()
  for(const keys of groups.values())for(const k of keys)tr.of.set(k,keys)
 }
 tr.group=group
 net.traceEdge=now=>{
  group()
  const t=Math.max(now??tr.last,tr.busy)
  for(const n in net.level){
   if(n in net.pwm||tr.waves.has(n))continue
   const v=net.level[n]>half?1:0
   for(const k of tr.of.get(n)||[n])traceSet(tr,k,t,v)
  }
 }
 group()
 return tr
}
// Broche lue par le programme : le niveau est connu à cet instant précis.
function traceRead(tr,pin,t,v){for(const k of tr.of?.get(String(pin))||[pin])traceSet(tr,k,t,v)}
// Signaux PWM et sons, dessinés front par front jusqu'à « now ». À appeler avant tout changement de rapport ou de note.
function traceWaves(tr,net,machine,now){
 tr.group?.()
 const from=tr.last,hz=lab.pwmHz||50,active=new Set()
 if(now<from)return active
 const wave=(key,rate,duty,origin,stop=now)=>{
  active.add(key)
  const period=1000/rate,begin=Math.max(from,origin),keys=tr.of?.get(key)||[key],set=(t,v)=>{for(const k of keys)traceSet(tr,k,t,v)}
  if(stop<begin||(stop-begin)/period>4000)return
  tr.waves.set(key,1);set(begin,+((((begin-origin)/period+1e-9)%1)<duty))
  for(let k=Math.floor((begin-origin)/period);;k++){
   const up=origin+k*period
   if(up>stop)break
   if(up>begin&&duty>0)set(up,1)
   if(duty<1&&up+duty*period>begin&&up+duty*period<=stop)set(up+duty*period,0)
  }
 }
 if(machine.tones)for(const [n,tone] of machine.tones){wave(String(n),tone.frequency,.5,tone.start??from,Math.min(now,tone.until));if(now>=tone.until)for(const k of tr.of?.get(String(n))||[n])traceSet(tr,k,tone.until,0)}
 for(const n in net.pwm)if(!active.has(n))wave(n,hz,net.pwm[n],0)
 for(const k of [...tr.waves.keys()])if(!active.has(k))tr.waves.delete(k)
 tr.last=now
 return active
}
// Une période de mesure : les ondes, puis les entrées relevées.
function traceSample(tr,net,machine,values){
 const now=machine.now,half=logicVoltage()/2,active=traceWaves(tr,net,machine,now)
 for(const [k,v] of Object.entries(values)){
  if(active.has(k)||(tr.of?.get(k)||[]).some(o=>active.has(o)))continue
  const level=v==null?net.modes?.[k]===1?0:2:v>half?1:0 // une sortie jamais écrite est à 0
  if(level===2&&!tr.ch.has(k))continue
  traceSet(tr,k,Math.max(now,tr.busy&&tr.busy<now+1?tr.busy:0),level)
 }
}

// ── Signaux des bus ────────────────────────────────────────────────────
// Le simulateur échange des octets entiers. Leur signal est redessiné bit par bit, à la vitesse réelle du bus.
// Un bus occupé plus longtemps que le programme ne le laisse souffler perd des trames : elles sont comptées.
const busTime={
 i2c:(n,hz=100000)=>(9*(n+1)+2.5)*1000/hz,
 spi:(n,hz=1e6)=>8*n*1000/hz,
 uart:(n,baud,f)=>n*(1+f.bits+(f.parity==='N'?0:1)+f.stop)*1000/baud
}
function traceI2C(tr,now,{sda,scl,address,read,bytes=[],acks,found=true,stop=true,hz=100000}){
 const T=1000/hz
 let t=Math.max(now,tr.busy)
 if(t-now>250){tr.lost++;return 0}
 const set=(k,at,v)=>traceSet(tr,k,at,v,'i2c'),begin=t
 if(traceLevel(tr,sda,Infinity)==null){set(sda,Math.min(now,t),1);set(scl,Math.min(now,t),1)}
 // Départ répété : le bus est resté pris, SDA remonte avant de retomber.
 if(traceLevel(tr,scl,Infinity)===0){set(sda,t+T/4,1);set(scl,t+T/2,1);set(sda,t+T*.75,0);set(scl,t+T,0);t+=T}
 else{set(sda,t,0);set(scl,t+T/2,0);t+=T/2}
 const send=(byte,ack)=>{
  for(let k=8;k>=0;k--){set(sda,t+T/4,k?byte>>(k-1)&1:ack?0:1);set(scl,t+T/2,1);set(scl,t+T,0);t+=T}
 }
 send(address<<1|(read?1:0),found)
 // En lecture, la carte refuse le dernier octet : c'est la fin normale de l'échange.
 if(found)bytes.forEach((b,i)=>send(b,acks?acks[i]:!read||i<bytes.length-1))
 if(stop||!found){set(sda,t+T/4,0);set(scl,t+T/2,1);set(sda,t+T*.75,1);t+=T}
 tr.busy=t+T/2
 return tr.busy-begin
}
function traceSPI(tr,now,{mosi,sck,miso,out,back,hz=1e6}){
 const T=1000/hz
 let t=Math.max(now,tr.busy)
 if(t-now>250){tr.lost++;return 0}
 if(traceLevel(tr,sck,Infinity)==null)traceSet(tr,sck,t,0,'spi')
 for(let k=7;k>=0;k--){
  traceSet(tr,mosi,t,out>>k&1,'spi')
  if(miso!=null)traceSet(tr,miso,t,back>>k&1,'spi')
  traceSet(tr,sck,t+T/2,1,'spi');traceSet(tr,sck,t+T,0,'spi');t+=T
 }
 tr.busy=t
 return 8*T
}
const serialFormat8={bits:8,parity:'N',stop:1}
// Réglage de Serial.begin() : codes du cœur Arduino pour ESP32 (bit 27 à 1) et pour AVR.
function serialFormat(code){
 if(!Number.isInteger(code))return serialFormat8
 if(code&0x8000000)return {bits:5+(code>>2&3),parity:['N','N','E','O'][code&3],stop:(code>>4&3)===3?2:1}
 return {bits:5+(code>>1&3),parity:['N','N','E','O'][code>>4&3],stop:code&8?2:1}
}
function parityBit(byte,parity){let n=0;for(let k=byte;k;k>>=1)n+=k&1;return parity==='E'?n&1:1-(n&1)}
function traceUART(tr,now,key,bytes,baud,f=serialFormat8){
 const T=1000/baud
 key=String(key)
 if(traceLevel(tr,key,Infinity)==null)traceSet(tr,key,Math.min(now,tr.last),1,'uart')
 for(const byte of bytes){
  let t=Math.max(now,tr.busy,tr.line.get(key)||0)
  if(t-now>2000){tr.lost++;continue}
  traceSet(tr,key,t,0,'uart');t+=T
  for(let k=0;k<f.bits;k++,t+=T)traceSet(tr,key,t,byte>>k&1,'uart')
  if(f.parity!=='N'){traceSet(tr,key,t,parityBit(byte&(1<<f.bits)-1,f.parity),'uart');t+=T}
  traceSet(tr,key,t,1,'uart')
  tr.line.set(key,t+f.stop*T)
 }
}
const utf8=text=>/^[\x00-\x7f]*$/.test(text)?Array.from(text,c=>c.charCodeAt(0)):[...new TextEncoder().encode(text)]
// L'inverse : des octets rangés dans un texte. Un texte mal formé reste tel quel.
function utf8Text(s){try{return decodeURIComponent(s.replace(/[%\x80-\xff]/g,c=>'%'+c.charCodeAt(0).toString(16).padStart(2,'0')))}catch{return s}}
// Broches de Serial (TX puis RX) : cœur Arduino pour ESP32 3.3.12 et pour AVR. Les autres cartes parlent par USB : voies « TX » et « RX ».
const serialPins={
 esp:[1,3],esp38:[1,3],s2:[43,44],s2m:[43,44],s3:[43,44],s3cam:[43,44],x3:[43,44],c3:[21,20],xC3:[21,20],c5:[11,12],c6:[16,17],xC6:[16,17],c61:[11,10],h2:[24,23],p4:[37,38],s31:[58,59],
 uno:[1,0],nano:[1,0],mega:[1,0]
}
const serialKey=(type,receive=false)=>String(serialPins[type]?.[+receive]??(receive?'RX':'TX'))

// ── Lecture des trames ─────────────────────────────────────────────────
// Chaque lecteur rend ses trames et « resume » : l'heure d'où reprendre si la dernière trame n'est pas finie.
// Une trame qui commence exactement à « from » compte : la lecture part un rien plus tôt.
const justBefore=t=>t-1e-7
function decodeI2C(tr,{sda,scl},from=-Infinity,to=Infinity){
 const out=[];sda=String(sda);scl=String(scl);from=justBefore(from)
 const high=v=>v===0?0:1
 let d=high(traceLevel(tr,sda,from)),c=high(traceLevel(tr,scl,from)),pack=null,bits=0,value=0,at=0,resume=from
 const close=t=>{if(pack){pack.to=t;out.push(pack);pack=null}}
 for(const e of traceEvents(tr,[sda,scl],from,to)){
  resume=pack?.from??e.t
  if(e.key===sda){
   const v=high(e.v)
   if(v===d)continue
   d=v
   if(!c)continue
   if(!v){close(e.t);pack={kind:'i2c',from:e.t,to:null,address:null,read:false,ack:false,bytes:[],stop:false,again:!!out.at(-1)&&!out.at(-1).stop};bits=value=0;resume=e.t}
   else if(pack){pack.stop=true;close(e.t);resume=e.t}
   continue
  }
  const v=high(e.v)
  if(v===c)continue
  c=v
  if(!pack||!v)continue
  if(!bits)at=e.t
  if(bits<8){value=value<<1|d;bits++;continue}
  if(pack.address==null){pack.address=value>>1;pack.read=!!(value&1);pack.ack=!d;pack.head={from:at,to:e.t}}
  else pack.bytes.push({value,ack:!d,from:at,to:e.t})
  bits=value=0
 }
 if(!pack)resume=Math.max(resume,Number.isFinite(to)?Math.min(to,tr.last):tr.last)
 return {frames:out.filter(p=>p.address!=null),resume,open:pack?.address!=null?pack:null}
}
function decodeSPI(tr,{mosi,sck,miso,cs},from=-Infinity,to=Infinity){
 from=justBefore(from)
 const keys=[mosi,sck,miso,cs].filter(k=>k!=null&&k!=='').map(String),out=[],now=Object.fromEntries(keys.map(k=>[k,traceLevel(tr,k,from)??0]))
 let bits=0,value=0,back=0,at=0,last=-Infinity
 mosi=String(mosi);sck=String(sck)
 for(const e of traceEvents(tr,keys,from,to)){
  const before=now[e.key];now[e.key]=e.v
  if(e.key===String(cs)&&cs!==''&&cs!=null){bits=value=back=0;continue}
  if(e.key!==sck||e.v!==1||before===1)continue
  if(cs!=null&&cs!==''&&now[String(cs)]===1){bits=0;continue}
  // Sans fil CS, un long silence marque le début d'un nouvel octet.
  if(bits&&(cs==null||cs==='')&&e.t-last>2){bits=value=back=0}
  if(!bits)at=e.t
  last=e.t;value=value<<1|(now[mosi]===1?1:0);back=back<<1|(miso!=null&&miso!==''&&now[String(miso)]===1?1:0);bits++
  if(bits===8){out.push({kind:'spi',from:at,to:e.t,value,back:miso!=null&&miso!==''?back:null});bits=value=back=0}
 }
 return {frames:out,resume:bits?at-1e-6:Math.max(from,Number.isFinite(to)?Math.min(to,tr.last):tr.last)}
}
function decodeUART(tr,{key,baud=115200,bits=8,parity='N',stop=1},from=-Infinity,to=Infinity){
 const c=tr.ch.get(String(key)),out=[],T=1000/baud,end=Math.min(to,Math.max(tr.last,c?.t.at(-1)??0))
 if(!c)return {frames:out,resume:from}
 from=justBefore(from)
 let i=Math.max(0,traceIndex(c,from)+1),free=from
 const level=t=>{while(i+1<c.t.length&&c.t[i+1]<=t+1e-9)i++;return c.v[i]===0?0:1}
 while(i<c.t.length){
  // Début de trame : la ligne au repos (1) descend.
  if(!i||c.t[i]<free-1e-9||c.v[i]!==0||c.v[i-1]===0){i++;continue}
  const start=c.t[i],size=(1+bits+(parity==='N'?0:1)+stop)*T
  if(start+size-T/2>end)return {frames:out,resume:start-1e-6}
  if(level(start+T/2)){out.push({kind:'uart',from:start,to:start+T/2,value:null,error:'parasite'});continue}
  let value=0
  for(let k=0;k<bits;k++)value|=level(start+(k+1.5)*T)<<k
  const frame={kind:'uart',from:start,to:start+size,value,error:''}
  if(parity!=='N'&&level(start+(bits+1.5)*T)!==parityBit(value,parity))frame.error='parite'
  const stopAt=start+(bits+(parity==='N'?1.5:2.5))*T
  if(!level(stopAt)||stop===2&&!level(stopAt+T))frame.error=value?'debit':'coupure'
  out.push(frame);free=stopAt
  // Après une erreur de cadrage, attendre le retour au repos.
  if(frame.error==='debit'||frame.error==='coupure')while(i<c.t.length&&c.v[i]===0)i++
  else i++
 }
 return {frames:out,resume:Math.max(from,Math.min(to,tr.last))}
}
const uartErrors={parite:'Parité fausse',debit:'Bit d’arrêt absent : débit ou réglage différent',coupure:'Ligne bloquée à 0',parasite:'Impulsion trop courte pour un bit de départ'}
// Débit probable d'une voie : la plus courte impulsion vaut un bit.
const usualBauds=[300,600,1200,2400,4800,9600,14400,19200,28800,31250,38400,57600,74880,115200,230400,250000,460800,500000,921600,1000000,2000000]
function guessBaud(tr,key,from=-Infinity,to=Infinity){
 const e=traceEvents(tr,[key],from,to)
 let min=Infinity
 for(let i=1;i<e.length;i++){const d=e[i].t-e[i-1].t;if(d>1e-6&&d<min)min=d}
 if(!Number.isFinite(min)||e.length<4)return null
 const measured=1000/min,baud=usualBauds.reduce((a,b)=>Math.abs(Math.log(a/measured))<Math.abs(Math.log(b/measured))?a:b)
 return {baud,measured,close:Math.abs(baud/measured-1)<.03}
}
const hex2=n=>'0x'+n.toString(16).toUpperCase().padStart(2,'0')
const byteText=n=>n==null?'?':n>32&&n<127?'« '+String.fromCharCode(n)+' »':({9:'tab',10:'\\n',13:'\\r',32:'espace'})[n]||hex2(n)
// Trames d'un bus, sous une même forme : heure, texte court et détail. Sert à l'affichage et à la recherche.
function decodeBus(tr,bus,from,to){
 if(!bus?.kind)return []
 if(bus.kind==='uart')return decodeUART(tr,bus,from,to).frames.map(f=>({...f,short:f.error?(f.value==null?'!':byteText(f.value)+' !'):byteText(f.value),text:'Octet '+(f.value==null?'illisible':hex2(f.value)+' · '+byteText(f.value))+(f.error?' · '+uartErrors[f.error]:'')}))
 if(bus.kind==='spi')return decodeSPI(tr,bus,from,to).frames.map(f=>({...f,short:hex2(f.value),text:'MOSI '+hex2(f.value)+(f.back==null?'':' · MISO '+hex2(f.back))}))
 const {frames,open}=decodeI2C(tr,bus,from,to)
 return frames.concat(open?[{...open,to:open.bytes.at(-1)?.to??open.head.to}]:[]).flatMap(p=>[
  {...p,from:p.from,to:p.head.to,value:p.address,address:p.address,head:true,error:p.ack?'':'nack',short:hex2(p.address)+(p.read?' lit':' écrit')+(p.ack?'':' !'),text:(p.again?'Départ répété · ':'')+'Adresse '+hex2(p.address)+(p.read?' · lecture':' · écriture')+(p.ack?'':' · pas de réponse')},
  ...p.bytes.map(b=>({kind:'i2c',from:b.from,to:b.to,value:b.value,error:'',short:hex2(b.value),text:'Octet '+hex2(b.value)+(b.ack?'':p.read?' · dernier octet lu':' · refusé')}))])
}

// ── Déclenchement (61, 62) ─────────────────────────────────────────────
// Rend {hit, why, resume}. hit : heure trouvée, ou null. resume : d'où reprendre la prochaine fois.
function findTrigger(tr,trig,from,now,log=[]){
 const none=(resume=now)=>({hit:null,resume})
 if(trig.kind==='edge'){
  const c=tr.ch.get(String(trig.key));if(!c)return none()
  for(let i=traceIndex(c,from)+1;i<c.t.length&&c.t[i]<=now;i++){
   const a=i?c.v[i-1]:2,b=c.v[i]
   if(a===2||b===2||trig.dir==='up'&&!b||trig.dir==='down'&&b)continue
   return {hit:c.t[i],why:'front '+(b?'montant':'descendant')+' sur '+traceLabel(trig.key),resume:c.t[i]}
  }
  return none()
 }
 if(trig.kind==='pattern'){
  const want=Object.entries(trig.bits||{}).filter(([,b])=>b==='0'||b==='1')
  if(!want.length)return none()
  const state=Object.fromEntries(want.map(([k])=>[k,traceLevel(tr,k,from)])),ok=()=>want.every(([k,b])=>state[k]===+b)
  const events=traceEvents(tr,want.map(w=>w[0]),from,now),hold=+trig.hold||0
  let was=ok(),since=null
  for(let i=0;i<events.length;){
   const t=events[i].t
   if(since!=null&&t-since>=hold&&hold)return {hit:since+hold,why:'motif '+want.map(w=>w[1]).join(''),resume:t}
   // Changements au même instant : la combinaison se juge une fois tous arrivés.
   while(i<events.length&&events[i].t===t){state[events[i].key]=events[i].v;i++}
   const is=ok()
   if(is&&!was){if(!hold)return {hit:t,why:'motif '+want.map(w=>w[1]).join('')+' sur '+want.map(w=>traceLabel(w[0])).join(', '),resume:t};since=t}
   if(!is)since=null
   was=is
  }
  if(since!=null&&now-since>=hold)return {hit:since+hold,why:'motif '+want.map(w=>w[1]).join('')+' tenu '+hold+' ms',resume:now}
  return none(since!=null?since-1e-6:now)
 }
 if(trig.kind==='i2c'){
  const {frames,resume}=decodeI2C(tr,trig,from,now)
  for(const p of frames){
   if(trig.address!=null&&p.address!==trig.address)continue
   if(trig.way==='read'&&!p.read||trig.way==='write'&&p.read||trig.way==='nack'&&p.ack)continue
   if(trig.value!=null&&!p.bytes.some(b=>b.value===trig.value))continue
   return {hit:p.from,why:'I²C '+hex2(p.address)+(p.read?' en lecture':' en écriture')+(p.ack?'':' sans réponse')+(trig.value!=null?', octet '+hex2(trig.value):''),resume:p.to}
  }
  return none(resume)
 }
 if(trig.kind==='spi'){
  const {frames,resume}=decodeSPI(tr,trig,from,now),f=frames.find(f=>trig.value==null||f.value===trig.value||f.back===trig.value)
  return f?{hit:f.from,why:'SPI '+hex2(f.value),resume:f.to}:none(resume)
 }
 if(trig.kind==='uart'){
  const {frames,resume}=decodeUART(tr,trig,from,now)
  if(trig.error){const f=frames.find(f=>f.error);return f?{hit:f.from,why:'UART · '+uartErrors[f.error].toLowerCase(),resume:f.to}:none(resume)}
  const want=trig.bytes?.length?trig.bytes:null
  if(!want)return frames[0]?{hit:frames[0].from,why:'UART · '+byteText(frames[0].value),resume:frames[0].to}:none(resume)
  for(let i=0;i+want.length<=frames.length;i++)if(want.every((b,k)=>frames[i+k].value===b))return {hit:frames[i].from,why:'UART · '+want.map(byteText).join(' '),resume:frames[i+want.length-1].to}
  // La suite cherchée peut commencer dans les derniers octets déjà lus.
  return none(want.length>1&&frames.length?Math.min(resume,frames[Math.max(0,frames.length-want.length+1)].from-1e-6):resume)
 }
 if(trig.kind==='serial'){
  const m=log.find(m=>m.t>from&&m.t<=now&&m.text.toLowerCase().includes(String(trig.text||'').toLowerCase()))
  return m?{hit:m.t,why:'message « '+m.text.trim().slice(0,40)+' »',resume:m.t}:none()
 }
 return none()
}
// « 0x3C », « 60 », « 'A' » ou « GO » : suite d'octets, ou null si le champ est vide.
function parseBytes(text){
 const s=String(text||'').trim()
 if(!s)return null
 const words=s.split(/[\s,]+/)
 if(words.every(w=>/^(?:0x[\da-f]{1,2}|\d{1,3})$/i.test(w)&&Number(w)<256))return words.map(Number)
 return utf8(s.replace(/^(['"«])\s?(.*?)\s?(['"»])$/,'$2').replace(/\\n/g,'\n').replace(/\\r/g,'\r'))
}

// ── Recherche (65) ─────────────────────────────────────────────────────
// Tous les événements qui répondent au filtre, dans l'ordre : {t, to, text}.
function searchTrace(src,{kind,key,text='',ms=1,bus},limit=2000){
 const {trace:tr,from,to}=src,out=[],q=normalizeSearch(text),push=(t,label,end=t)=>{if(out.length<limit)out.push({t,to:end,text:label})}
 if(['up','down','both'].includes(kind)){
  for(const e of traceEdges(tr,key,from,to))if(kind==='both'||kind==='up'===!!e.v)push(e.t,'Front '+(e.v?'montant':'descendant')+' · '+traceLabel(key))
 }else if(kind==='short'||kind==='long'){
  const ev=traceEvents(tr,[key],from,to)
  for(let i=1;i<ev.length;i++){const d=ev[i].t-ev[i-1].t;if(ev[i-1].v!==2&&(kind==='short'?d<ms:d>ms))push(ev[i-1].t,'Niveau '+ev[i-1].v+' pendant '+traceTime(d),ev[i].t)}
 }else if(kind==='byte'){
  const want=parseBytes(text)
  for(const f of decodeBus(tr,bus,from,to))if(!q||want?.length===1&&f.value===want[0]||normalizeSearch(f.text).includes(q))push(f.from,f.text,f.to)
 }else if(kind==='error'){for(const f of decodeBus(tr,bus,from,to))if(f.error)push(f.from,f.text,f.to)}
 else if(kind==='serial'){for(const m of src.log)if(m.t>=from&&m.t<=to&&normalizeSearch(m.text).includes(q))push(m.t,'« '+m.text.trim()+' »')}
 else if(kind==='call'){for(const c of src.calls)if((c.to??to)>=from&&c.from<=to&&normalizeSearch(c.name).includes(q))push(Math.max(from,c.from),c.name+(c.line?' · ligne '+c.line:'')+' · '+traceTime((c.to??to)-c.from),c.to??to)}
 return out.sort((a,b)=>a.t-b.t)
}
const normalizeSearch=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()
function traceTime(ms){
 const a=Math.abs(ms),f=(n,u)=>Number(n.toPrecision(4)).toLocaleString('fr-FR',{maximumFractionDigits:3})+' '+u
 return !Number.isFinite(ms)?'—':a>=1000?f(ms/1000,'s'):a>=1||!a?f(ms,'ms'):f(ms*1000,'µs')
}

// ── Noms et exports (66) ───────────────────────────────────────────────
let traceLabels={}
function traceLabel(key){return traceLabels[key]||(/^\d+$/.test(String(key))?'GPIO '+key:/_D\d$/.test(key)?String(key).replace('_',' · '):String(key))}
const cleanName=s=>String(s??'').replace(/[\u0000-\u001f;"<>|]/g,' ').replace(/\s+/g,' ').trim().slice(0,32)
// Un nom VCD n'a pas d'espace. Deux voies du même nom reçoivent un numéro.
function vcdNames(keys){
 const seen=new Map()
 return keys.map(k=>{
  const base=(traceLabels[k]?traceLabels[k]:/^\d+$/.test(String(k))?'GPIO'+k:String(k)).replace(/\s+/g,'_'),n=(seen.get(base)||0)+1
  seen.set(base,n);return n>1?base+'_'+n:base
 })
}
function traceVCD(tr,keys,from=0,to=Infinity){
 const names=vcdNames(keys),ids=keys.map((_,i)=>String.fromCharCode(33+i)),slice=traceSlice(tr,from,to),ns=t=>Math.round((t-from)*1e6)
 const out=['$comment JaziraCircuit Studio $end','$timescale 1 ns $end','$scope module montage $end',...keys.map((_,i)=>'$var wire 1 '+ids[i]+' '+names[i]+' $end'),'$upscope $end','$enddefinitions $end']
 let at=-1
 for(const e of traceEvents(slice,keys)){
  if(ns(e.t)!==at){at=ns(e.t);out.push('#'+at)}
  out.push((e.v===2?'z':e.v)+ids[keys.map(String).indexOf(e.key)])
 }
 const end=ns(Math.min(to,Math.max(slice.last,at/1e6+from)))
 if(Number.isFinite(end)&&end>at)out.push('#'+end)
 return out.join('\n')+'\n'
}
function traceCSV(tr,keys,from=0,to=Infinity){
 const now={},rows=[],events=traceEvents(traceSlice(tr,from,to),keys)
 for(let i=0;i<events.length;){
  const t=events[i].t
  while(i<events.length&&events[i].t===t){now[events[i].key]=events[i].v;i++}
  rows.push([+(t-from).toFixed(6),...keys.map(k=>now[k]==null||now[k]===2?'Z':now[k])])
 }
 return [['ms',...keys.map(traceLabel)],...rows].map(r=>r.join(';')).join('\n')
}

// ── Temps des fonctions (67) ───────────────────────────────────────────
// Temps propre de chaque appel dans l'intervalle : sa durée moins celle des appels qu'il contient.
function delayCauses(calls,t0,t1){
 const own=new Map(),cut=c=>Math.max(0,Math.min(t1,c.to??t1)-Math.max(t0,c.from))
 for(const c of calls){const d=cut(c);if(d>0)own.set(c,(own.get(c)||0)+d)}
 for(const c of [...own.keys()])if(c.up&&own.has(c.up))own.set(c.up,own.get(c.up)-cut(c))
 const groups=new Map(),path=c=>{const p=[];for(let u=c.up;u;u=u.up)p.unshift(u.name);return p.join(' → ')}
 let known=0
 for(const [c,ms] of own){
  if(ms<=1e-9)continue
  const where=path(c),k=c.kind+'|'+c.name+'|'+(c.kind==='wait'?c.line:'')+'|'+where,g=groups.get(k)||{name:c.name,kind:c.kind,line:c.kind==='wait'?c.line:null,where,ms:0,n:0}
  g.ms+=ms;g.n++;known+=ms;groups.set(k,g)
 }
 const rest=t1-t0-known,list=[...groups.values()].sort((a,b)=>b.ms-a.ms)
 if(rest>1e-6*Math.max(1,t1-t0))list.push({name:'Hors des fonctions suivies',kind:'rest',line:null,where:'',ms:rest,n:1})
 return list
}
// Écart entre deux fronts voisins d'une même voie.
const edgeGaps=(src,key)=>{const e=traceEdges(src.trace,key,src.from,src.to);return e.slice(1).map((x,i)=>({from:e[i].t,to:x.t,ms:x.t-e[i].t}))}
// Retard entre chaque front d'une voie « cause » et le front suivant de la voie « effet ».
function latencies(tr,cause,effect,dir,from,to){
 const a=traceEdges(tr,cause,from,to).filter(e=>dir==='both'||dir==='up'===!!e.v),b=traceEdges(tr,effect,from,to),out=[]
 let j=0
 a.forEach((e,i)=>{
  while(j<b.length&&(b[j].t<e.t||b[j].t===e.t&&b[j].s<e.s))j++
  const next=a[i+1]?.t??Infinity
  if(j<b.length&&b[j].t<=next)out.push({from:e.t,to:b[j].t,ms:b[j].t-e.t})
 })
 return out
}

// ── Relevé de référence (68) ───────────────────────────────────────────
const referenceEdges=3000
function makeReference(src,keys,name=''){
 const {trace:tr,from,to}=src,ch={},an={}
 for(const key of keys.slice(0,8).map(String)){
  const e=traceEvents(traceSlice(tr,from,to),[key]).slice(0,referenceEdges)
  if(!e.length)continue
  ch[key]={n:traceLabel(key),t:e.map(x=>+(x.t-from).toFixed(6)),v:e.map(x=>x.v)}
 }
 const rows=src.samples.filter(s=>s.t>=from&&s.t<=to),step=Math.max(1,Math.ceil(rows.length/600))
 for(const key of keys.slice(0,4).map(String)){const p=rows.filter((_,i)=>i%step===0).map(s=>[+(s.t-from).toFixed(4),s.values[key]]).filter(p=>Number.isFinite(p[1])).map(p=>[p[0],+p[1].toFixed(4)]);if(p.length>1)an[key]=p}
 return {v:1,name:cleanName(name)||'Référence',dur:+(to-from).toFixed(6),ch,an,log:src.log.filter(m=>m.t>=from&&m.t<=to).map(m=>[+(m.t-from).toFixed(4),m.text]).slice(0,400)}
}
function cleanReference(r){
 if(!r||r.v!==1||typeof r.ch!=='object'||!Number.isFinite(r.dur))return null
 const list=(a,n,ok)=>Array.isArray(a)&&a.length<=n&&a.every(ok),out={v:1,name:cleanName(r.name),dur:r.dur,ch:{},an:{},log:[]}
 for(const [k,c] of Object.entries(r.ch).slice(0,8))if(/^[\w:-]{1,90}$/.test(k)&&list(c?.t,referenceEdges,Number.isFinite)&&list(c.v,referenceEdges,v=>[0,1,2].includes(v))&&c.t.length===c.v.length)out.ch[k]={n:cleanName(c.n),t:c.t,v:c.v}
 for(const [k,p] of Object.entries(r.an||{}).slice(0,4))if(/^[\w:-]{1,90}$/.test(k)&&list(p,700,q=>Array.isArray(q)&&q.length===2&&q.every(Number.isFinite)))out.an[k]=p
 if(list(r.log,400,m=>Array.isArray(m)&&Number.isFinite(m[0])&&typeof m[1]==='string'))out.log=r.log.map(m=>[m[0],m[1].slice(0,300)])
 return out
}
// Écart proposé : un quart du plus court niveau du relevé, 0,5 ms au plus. Au-delà, deux fronts voisins se confondraient.
function referenceGap(ref){
 let min=2
 for(const c of Object.values(ref.ch))for(let i=1;i<c.t.length;i++){const d=c.t[i]-c.t[i-1];if(d>1e-4&&d<min)min=d}
 return +(min/4).toPrecision(2)
}
// Premier vrai front d'une liste, sans compter l'état de départ ni les passages par Z.
const firstEdge=c=>{for(let i=1;i<c.t.length;i++)if(c.v[i]!==2&&c.v[i-1]!==2&&c.v[i]!==c.v[i-1])return i;return -1}
// Compare après avoir fait coïncider le premier front de la voie de calage. L'heure de démarrage ne compte pas.
function compareReference(ref,src,{align='',tol=.5}={}){
 const cur=makeReference(src,Object.keys(ref.ch)),shared=Object.keys(ref.ch).filter(k=>cur.ch[k])
 const moving=Object.keys(ref.ch).filter(k=>firstEdge(ref.ch[k])>0)
 const key=align&&ref.ch[align]?align:moving.sort((a,b)=>ref.ch[a].t[firstEdge(ref.ch[a])]-ref.ch[b].t[firstEdge(ref.ch[b])])[0]
 if(!key)return {error:'Le relevé de référence ne contient aucun front : rien à comparer.'}
 if(!cur.ch[key]||firstEdge(cur.ch[key])<0)return {error:'La voie '+(ref.ch[key].n||key)+' ne bouge pas dans ce nouvel essai. Laisse la simulation tourner plus longtemps.',key}
 const i0=firstEdge(ref.ch[key]),j0=firstEdge(cur.ch[key]),same=ref.ch[key].v[i0]===cur.ch[key].v[j0]
 let j1=j0
 if(!same){j1=cur.ch[key].v.findIndex((v,j)=>j>j0&&v===ref.ch[key].v[i0]&&cur.ch[key].v[j-1]!==2);if(j1<0)j1=j0}
 const shift=cur.ch[key].t[j1]-ref.ch[key].t[i0],end=Math.min(ref.dur,cur.dur-shift),begin=Math.max(0,-shift)
 const rows=[],diffs=[]
 for(const k of Object.keys(ref.ch)){
  const a=ref.ch[k],b=cur.ch[k],name=a.n||k,row={key:k,name,same:0,missing:0,extra:0,drift:0}
  rows.push(row)
  if(!b){row.absent=true;diffs.push({t:0,key:k,text:name+' · voie absente de ce nouvel essai'});continue}
  let i=0,j=0
  const inside=t=>t>begin+tol&&t<end-tol
  while(i<a.t.length||j<b.t.length){
   const ta=i<a.t.length?a.t[i]:Infinity,tb=j<b.t.length?b.t[j]-shift:Infinity
   if(ta>=end-tol&&tb>=end-tol)break
   if(ta<=begin+tol&&ta<=tb){i++;continue}
   if(tb<=begin+tol){j++;continue}
   if(Math.abs(ta-tb)<=tol&&a.v[i]===b.v[j]){row.same++;row.drift=Math.max(row.drift,Math.abs(ta-tb));i++;j++}
   else if(ta<=tb){if(inside(ta)){row.missing++;diffs.push({t:ta,key:k,text:name+' · front '+(a.v[i]?'montant':'descendant')+' attendu, absent ou décalé'})}i++}
   else{if(inside(tb)){row.extra++;diffs.push({t:tb,key:k,text:name+' · front '+(b.v[j]?'montant':'descendant')+' en trop ou décalé'})}j++}
  }
 }
 // Messages série : l'ordre et le texte comptent, pas l'heure.
 const lines=l=>l.map(m=>m[1]).join('').replace(/\r/g,'').split('\n').map(s=>s.trimEnd()).filter(Boolean),la=lines(ref.log),lb=lines(cur.log),n=Math.min(la.length,lb.length)
 let text=-1
 for(let i=0;i<n;i++)if(la[i]!==lb[i]){text=i;break}
 diffs.sort((a,b)=>a.t-b.t)
 return {key,shift,begin,end,rows,diffs,shared,log:text<0?null:{line:text+1,want:la[text],got:lb[text]},lines:n,ok:!diffs.length&&text<0,tol}
}

// ── Courbe attendue et tolérance (63) ──────────────────────────────────
// Points « ms volts », un par ligne ou séparés par des points-virgules.
function parseCurve(text){
 const pts=String(text||'').split(/[\n;]+/).map(s=>s.trim()).filter(Boolean).map(s=>s.replace(/,(?=\d)/g,'.').split(/[\s:]+/).map(Number))
 if(!pts.length||pts.some(p=>p.length!==2||!p.every(Number.isFinite)))return null
 return pts.sort((a,b)=>a[0]-b[0])
}
function curveValue(curve,t){
 if(curve.kind==='flat')return curve.v
 if(curve.kind==='square'){const x=(((t-(curve.start||0))/curve.period)%1+1)%1;return x<curve.duty/100?curve.high:curve.low}
 if(curve.kind==='rc')return t<(curve.start||0)?curve.v0:curve.v0+(curve.v-curve.v0)*(1-Math.exp(-(t-(curve.start||0))/curve.tau))
 const p=curve.pts
 if(!p?.length)return NaN
 if(t<=p[0][0])return p[0][1]
 if(t>=p.at(-1)[0])return p.at(-1)[1]
 let i=1;while(p[i][0]<t)i++
 const [a,b]=[p[i-1],p[i]]
 return b[0]===a[0]?b[1]:a[1]+(b[1]-a[1])*(t-a[0])/(b[0]-a[0])
}
// Heures où la courbe attendue change de pente ou saute : il faut les examiner aussi.
function curveKnots(curve,a,b){
 if(curve.kind==='square'){const out=[];for(let k=Math.floor((a-(curve.start||0))/curve.period);;k++){const t=(curve.start||0)+k*curve.period;if(t>b||out.length>2000)break;for(const x of [t,t+curve.period*curve.duty/100])if(x>=a&&x<=b)out.push(x-1e-6,x)}return out}
 if(curve.kind==='rc')return curve.start>=a&&curve.start<=b?[curve.start]:[]
 return curve.pts?curve.pts.map(p=>p[0]).filter(t=>t>=a&&t<=b):[]
}
// samples : [[ms, volts ou null]]. La plage tient compte d'un écart de tension et d'un écart de temps.
function checkTolerance(samples,curve,{dv=.1,dt=0}={}){
 const bounds=t=>{
  const at=dt?[t-dt,t,t+dt,...curveKnots(curve,t-dt,t+dt)]:[t],v=at.map(x=>curveValue(curve,x))
  return [Math.min(...v)-dv,Math.max(...v)+dv]
 }
 const rows=samples.map(([t,v])=>{const [lo,hi]=bounds(t);return {t,v,lo,hi,out:v==null||v<lo-1e-9||v>hi+1e-9,gap:v==null?null:v>hi?v-hi:v<lo?v-lo:0}})
 const zones=[]
 let time=0,bad=0,worst=null
 rows.forEach((r,i)=>{
  const d=i+1<rows.length?rows[i+1].t-r.t:0
  time+=d
  if(!r.out)return
  bad+=d
  if(r.gap!=null&&(!worst||Math.abs(r.gap)>Math.abs(worst.gap)))worst=r
  if(zones.length&&i&&rows[i-1].out)zones.at(-1).to=i+1<rows.length?rows[i+1].t:r.t
  else zones.push({from:r.t,to:i+1<rows.length?rows[i+1].t:r.t})
 })
 return {rows,zones,worst,share:time?100*(1-bad/time):rows.some(r=>r.out)?0:100,first:zones[0]?.from??null}
}

// ── Réglages enregistrés avec le projet ────────────────────────────────
function cleanScope(source){
 const out={},key=/^[\w:+.-]{1,90}$/,num=(v,a,b,d)=>Number.isFinite(v)?Math.max(a,Math.min(b,v)):d,byte=v=>Number.isInteger(v)&&v>=0&&v<256?v:null
 if(source.names&&typeof source.names==='object'){
  const list=Object.entries(source.names).filter(([k,v])=>/^[a-zA-Z][\w-]{0,80}:[\w+.-]{1,48}$/.test(k)&&cleanName(v)).slice(0,60)
  if(list.length)out.names=Object.fromEntries(list.map(([k,v])=>[k,cleanName(v)]))
 }
 const pins=(o,names)=>Object.fromEntries(names.filter(n=>key.test(o?.[n]??'')).map(n=>[n,String(o[n])]))
 const serial=o=>({baud:num(o?.baud,50,4e6,115200),bits:num(o?.bits,5,8,8),parity:['N','E','O'].includes(o?.parity)?o.parity:'N',stop:o?.stop===2?2:1})
 const s=source.scope
 if(s&&typeof s==='object'){
  const t=s.trig||{},kinds=['edge','pattern','i2c','spi','uart','serial','error'],trig={kind:kinds.includes(t.kind)?t.kind:'edge'}
  Object.assign(trig,pins(t,['key','sda','scl','mosi','sck','miso','cs']),{dir:['up','down','both'].includes(t.dir)?t.dir:'up',way:['','read','write','nack'].includes(t.way)?t.way:'',address:byte(t.address),value:byte(t.value),error:!!t.error,text:String(t.text||'').slice(0,80),hold:num(+t.hold,0,1e6,0),...serial(t)})
  trig.bits=Object.fromEntries(Object.entries(t.bits||{}).filter(([k,v])=>key.test(k)&&['0','1'].includes(v)).slice(0,8))
  out.scope={keys:Array.isArray(s.keys)?s.keys.map(String).filter(k=>key.test(k)).slice(0,8):null,analog:key.test(s.analog||'')?String(s.analog):'',span:num(s.span,.01,60000,100),pre:num(s.pre,0,95,25),mode:s.mode==='each'?'each':'once',stop:s.stop!==false,trig,
   bus:{kind:['uart','i2c','spi'].includes(s.bus?.kind)?s.bus.kind:'',...pins(s.bus,['key','sda','scl','mosi','sck','miso','cs']),...serial(s.bus)}}
 }
 const faults=cleanFaults(source.faults)
 if(faults.length)out.faults=faults
 const c=source.curve
 if(c&&typeof c==='object'&&['flat','points','square','rc','reference'].includes(c.kind)){
  out.curve={kind:c.kind,text:String(c.text||'').slice(0,20000),dv:num(c.dv,0,100,.1),dt:num(c.dt,0,1e5,0)}
  for(const [n,d] of [['v',3.3],['v0',0],['high',3.3],['low',0],['period',1000],['duty',50],['start',0],['tau',100]])out.curve[n]=num(c[n],n==='period'||n==='tau'?1e-3:-1e4,1e7,d)
  if(key.test(c.key||''))out.curve.key=String(c.key)
 }
 return out
}
function refreshLabels(){
 try{traceLabels=Object.keys(lab.names||{}).length?traceNames(io?.root&&vm?io:network(new Set())).labels:{}}catch{traceLabels={}}
}
// Texte envoyé à la carte depuis le moniteur série.
function receiveTrace(text){if(io?.trace&&vm)traceUART(io.trace,vm.now,serialKey(controller()?.type,true),utf8(text),vm.baud,vm.format||serialFormat8)}
