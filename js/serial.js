// Liaisons série entre cartes et puces : Serial, Serial1 à Serial5, SoftwareSerial, machine.UART et uartInit() des puces.
// Chaque octet part à sa vitesse, sur le fil réellement posé. Aucun accès à la page ; les heures viennent du réseau simulé (net.js).
// Broches par défaut, dans l'ordre [TX, RX] : cœurs Arduino esp32 3.3.12 (HardwareSerial.h), avr 1.8.8 et rp2040.
const serialUnits={
 esp:[[1,3],[27,26],[25,4]],esp38:[[1,3],[27,26],[25,4]],s2:[[43,44],[5,4]],s2m:[[43,44],[5,4]],s3:[[43,44],[16,15],[20,19]],s3cam:[[43,44],[16,15],[20,19]],x3:[[43,44],[16,15],[20,19]],
 c3:[[21,20],[19,18]],xC3:[[21,20],[19,18]],c5:[[11,12],[5,4]],c6:[[16,17],[5,4]],xC6:[[16,17],[5,4]],c61:[[11,10],[29,8]],h2:[[24,23],[1,0]],p4:[[37,38],[10,11]],s31:[[58,59]],
 pi5:[[14,15],[0,1],[4,5],[8,9],[12,13]], // UART0 à UART4 du RP1
 // Cartes Linux : Serial est le terminal, sans broche. Serial1 à Serial5 portent le numéro du contrôleur (tables de pinmux.js).
 pi4:[null,[14,15],[0,1],[4,5],[8,9],[12,13]],orange5:[null,[46,47],null,[49,48],[58,59]],orange3:[null,null,null,null,null,[226,227]],
 berry:[null,null,[8,10],null,[37,40],[38,36]],banana0:[null,null,[13,11],[8,10]],bone:[null,[924,926],[921,922],null,[913,911],[37,38]],green:[null,[924,926],[921,922],null,[913,911],[37,38]],
 uno:[[1,0]],nano:[[1,0]],mega:[[1,0],[18,19],[16,17],[14,15]],pico:[null,[0,1],[8,9]],picow:[null,[0,1],[8,9]],pico2:[null,[0,1],[8,9]],pico2w:[null,[0,1],[8,9]]
}
const serialCount={pi4:6,orange5:5,orange3:6,berry:6,banana0:4,bone:6,green:6,pi5:5,esp:3,esp38:3,s2:2,s2m:2,s3:3,s3cam:3,x3:3,c3:2,xC3:2,c5:2,c6:2,xC6:2,c61:3,h2:2,p4:5,uno:1,nano:1,mega:4,pico:3,picow:3,pico2:3,pico2w:3}
const serialAvr=type=>['uno','nano','mega','tiny','latte','delta'].includes(type)
const serialName=/^Serial([0-5])$/
const serialFrame=f=>1+f.bits+(f.parity==='N'?0:1)+f.stop

const serialHub=lan=>lan.serial??={ends:new Map(),reach:new WeakMap(),events:[]}
// Une extrémité : ses broches (bornes du montage), sa vitesse, et ce qu'elle a reçu.
function serialAdd(lan,id,end){
 const hub=serialHub(lan),old=hub.ends.get(id)
 const e={id,tx:null,rx:null,baud:9600,format:serialFormat8,buf:'',limit:256,busy:0,after:0,since:0,on:true,out:'',seen:'',sent:0,got:0,lost:0,bad:0,from:new Set(),...end}
 if(old&&old.owner===e.owner){e.busy=Math.max(e.since,Math.min(old.busy,e.since+50));if(end.keep)e.buf=old.buf}
 hub.ends.set(id,e);return e
}
const serialNet=()=>typeof io!=='undefined'&&io?.root?io:null
const serialOff=(lan,owner)=>{for(const [k,e] of lan.serial?.ends||[])if(e.owner===owner)lan.serial.ends.delete(k)}
// Points atteints depuis une borne : par les fils, et à travers une résistance en série (adaptation de niveau).
// Un point relié à une alimentation arrête la recherche : une masse commune ne relie pas deux signaux.
function serialReach(hub,net,key){
 let known=hub.reach.get(net.root);if(!known)hub.reach.set(net.root,known=new Map())
 if(known.has(key))return known.get(key)
 let rails=known.get('rails')
 if(!rails){
  rails=new Set();known.set('rails',rails)
  for(const p of parts)if(isBoard(p))for(const pin of pins[p.type]||[])if(/^(?:GND|3V3|3\.3V|5V|VIN|VBUS|VCC|VSYS)/i.test(pin.label||''))rails.add(net.root(p.id+':'+pin.id))
 }
 // Un mauvais contact laisse passer le signal tant que sa résistance reste faible.
 const links=parts.filter(p=>p.type==='res'&&(+p.value||0)<=22000).map(p=>[net.root(p.id+':1'),net.root(p.id+':2')])
 if(typeof contactOhm==='function')for(const w of wires){const r=contactOhm(w,lab);if(r>0&&r<=22000)links.push([net.root(w[0]),net.root(w[1])])}
 const seen=new Set([net.root(key)]),queue=[...seen]
 while(queue.length){
  const at=queue.pop();if(rails.has(at))continue
  for(const [a,b] of links){
   const to=a===at?b:b===at?a:null
   if(to!=null&&!seen.has(to)&&!rails.has(to)){seen.add(to);queue.push(to)}
  }
 }
 known.set(key,seen);return seen
}
const serialLinked=(hub,net,tx,rx)=>tx!=null&&rx!=null&&serialReach(hub,net,tx).has(net.root(rx))
// Émet des octets à partir de l'instant t. Rend l'heure où le dernier bit est parti.
function serialSend(lan,end,bytes,t){
 const hub=serialHub(lan),net=serialNet(),T=1000/end.baud,size=serialFrame(end.format)*T
 let at=Math.max(t,end.busy)
 const first=at
 if(!bytes.length||!(end.baud>0))return at
 if(end.trace&&end.txPin!=null)traceUART(end.trace,at,String(end.txPin),bytes,end.baud,end.format)
 if(net)for(const l of hub.ends.values())if(l.trace&&l.rxPin!=null&&(l!==end||l.tx!==l.rx)&&serialLinked(hub,net,end.tx,l.rx))traceUART(l.trace,at,String(l.rxPin),bytes,end.baud,end.format)
 for(const byte of bytes){const start=at;at+=size;lan.at(at,u=>serialArrive(lan,end,byte&255,start,u))}
 end.busy=at;end.sent+=bytes.length;end.out=(end.out+String.fromCharCode(...bytes.slice(-240).map(b=>b&255))).slice(-240);end.first??=first
 return at
}
function serialArrive(lan,from,byte,start,t){
 const hub=serialHub(lan),net=serialNet();if(!net)return
 for(const l of hub.ends.values()){
  if(l===from&&l.tx===l.rx||!l.on||l.since>start||!serialLinked(hub,net,from.tx,l.rx))continue
  l.from.add(from.id)
  const same=Math.abs(l.baud/from.baud-1)<.045&&l.format.bits===from.format.bits&&l.format.parity===from.format.parity
  if(same)serialTake(l,byte&(1<<l.format.bits)-1,t)
  else for(const v of serialMisread(from,l,byte,start)){l.bad++;serialTake(l,v,t)}
 }
}
function serialTake(l,value,t){
 l.got++;l.last=t;l.seen=(l.seen+String.fromCharCode(value)).slice(-240)
 if(l.take)return l.take(value,t)
 if(l.buf.length>=l.limit){l.lost++;return}
 l.buf+=String.fromCharCode(value)
}
// Vitesse ou format différents : le récepteur relève le fil à son propre rythme, donc lit d'autres octets.
function serialMisread(from,l,byte,start){
 const f=from.format,Ts=1000/from.baud,Tr=1000/l.baud,line=[0],out=[]
 for(let k=0;k<f.bits;k++)line.push(byte>>k&1)
 if(f.parity!=='N')line.push(parityBit(byte&(1<<f.bits)-1,f.parity))
 line.push(1)
 const level=t=>t<start?1:line[Math.floor((t-start)/Ts+1e-9)]??1,end=start+line.length*Ts
 let pos=Math.max(start,l.after)
 while(pos<end&&out.length<16){
  let k=Math.ceil((pos-start)/Ts-1e-9)
  while(k<line.length&&!(line[k]===0&&(k?line[k-1]:1)===1))k++
  if(k>=line.length)break
  const s=start+k*Ts;let v=0
  for(let b=0;b<l.format.bits;b++)v|=level(s+(b+1.5)*Tr)<<b
  out.push(v);pos=l.after=s+(serialFrame(l.format)-.5)*Tr
 }
 return out
}

// ── Cartes ─────────────────────────────────────────────────────────────
const serialTerminal=(vm,num)=>{const p=typeof parts==='undefined'?null:parts.find(p=>p.id===netOwner(vm)),pin=p&&(pins[p.type]||[]).find(k=>k.num===num);return pin?p.id+':'+pin.id:null}
function serialOpen(vm,id,{baud,format,tx,rx,...more}){
 const lan=lanOf(vm),t=netClock(vm),port=vm.port
 if(vm.rp1&&!more.soft)rp1Serial(vm,tx,rx)
 if(vm.mux&&!more.soft)muxSerial(vm,tx,rx)
 // Au repos, la sortie est à 1. L'entrée est tirée vers le haut.
 if(tx!=null&&port.modes){port.modes[tx]=1;port.level[tx]=serialAvr(vm.model)?5:3.3}
 if(rx!=null&&rx!==tx&&port.modes&&port.modes[rx]!==1)port.modes[rx]=2
 if(port.trace&&tx!=null&&baud>0)traceUART(port.trace,t,String(tx),[],baud)
 return serialAdd(lan,netOwner(vm)+'/'+id,{owner:netOwner(vm),name:id,baud:+baud||9600,format:format||serialFormat8,tx:tx==null?null:serialTerminal(vm,tx),rx:rx==null?null:serialTerminal(vm,rx),txPin:tx,rxPin:rx,since:t,trace:port.trace||null,limit:serialAvr(vm.model)?64:256,...more})
}
// La liaison principale : ses octets passent aussi par les broches TX et RX de la carte.
// Les broches ne sont réservées que si un fil y est posé : le reste du montage ne change pas.
function serialWired(vm){
 const [tx,rx]=serialUnits[vm.model]?.[0]||[],net=serialNet()
 const wired=n=>{const k=n==null||!net?null:serialTerminal(vm,n);return !!k&&wires.some(w=>net.root(w[0])===net.root(k)||net.root(w[1])===net.root(k))}
 return {tx:wired(tx)?tx:null,rx:wired(rx)?rx:null}
}
function serialMain(vm){
 if(!serialUnits[vm.model]?.[0]||typeof lanOf!=='function')return
 const {tx,rx}=serialWired(vm);if(tx==null&&rx==null)return
 const e=serialOpen(vm,'Serial',{baud:vm.baud,format:vm.format,tx,rx,take:v=>{if(vm.rx.length<4096)vm.rx+=String.fromCharCode(v)}})
 e.trace=null
 if(vm.port.trace&&e.rxPin!=null)e.trace=vm.port.trace
 e.txPin=null;vm.serialMain=e
}
function serialMainSend(vm,bytes){if(vm.serialMain)serialSend(lanOf(vm),vm.serialMain,bytes,netClock(vm))}

// Serial1… employé sans l'avoir déclaré : l'objet du cœur Arduino. « Serial » devient un objet quand on le passe à une fonction.
function serialGlobal(vm,name){
 vm.serials??={}
 return vm.serials[name]??=netNew('HardwareSerial',[name==='Serial'?0:+name.match(serialName)[1]])
}
function serialPinsOf(vm,s){
 const list=serialUnits[vm.model]||[],count=serialCount[vm.model]
 if(!s.soft&&count!=null&&s.unit>=count)throw Error('Cette carte n’a pas de Serial'+s.unit+'. '+(count>1?'Elle va jusqu’à Serial'+(count-1)+'.':'Utilise SoftwareSerial.'))
 const pair=s.soft?[s.txWant,s.rxWant]:list[s.unit]||[]
 return {tx:s.txWant??pair[0],rx:s.rxWant??pair[1]}
}
function* serialMethod(vm,s,op,args,o){
 const main=!s.soft&&s.unit===0
 // Serial passé à une fonction (Stream&) : même chose que Serial écrit directement.
 if(main&&serialUnits[vm.model]?.[0]!==null){
  if(op==='print'||op==='write'){const v=args[0];if(typeof v==='number')vm.call('Serial.print',[String.fromCharCode(v&255),null,'octet']);else if(Array.isArray(v)){for(const b of v.slice(0,args[1]??v.length))vm.call('Serial.print',[String.fromCharCode(b&255),null,'octet'])}else vm.call('Serial.print',[netStr(v)]);return Array.isArray(v)?args[1]??v.length:typeof v==='number'?1:netStr(v).length}
  if(op==='begin')return vm.call('Serial.begin',args)??0
 }
 const lan=lanOf(vm),t=netClock(vm),[a,b,c,d]=args
 lan.run(t)
 const e=s.end,get=()=>main&&!s.end?{get buf(){return vm.rx},set buf(v){vm.rx=v}}:s.end
 const take=n=>{const x=get();if(!x)return '';const v=x.buf.slice(0,n);x.buf=x.buf.slice(v.length);return v}
 const seen=()=>get()?.buf||''
 const until=function*(stop){yield* netUntil(vm,()=>stop(seen()),t+s.timeout)}
 const text=v=>utf8Text(v)
 switch(op){
  case 'begin':case 'updateBaudRate':case 'setPins':case 'setTX':case 'setRX':{
   if(op==='setTX'){s.txWant=+a;return 1}
   if(op==='setRX'){s.rxWant=+a;return 1}
   if(op==='setPins'){if(+a>=0)s.rxWant=+a;if(+b>=0)s.txWant=+b;if(!s.end)return 1}
   if(op==='updateBaudRate'){if(e)e.baud=+a||e.baud;return 0}
   if(op==='begin'){
    s.baud=+a||9600;s.format=args.length>1&&(!s.soft||typeof b==='number'&&b>7)?serialFormat(b):serialFormat8
    if(!serialAvr(vm.model)){if(+c>=0)s.rxWant=+c;if(+d>=0)s.txWant=+d}
   }
   const {tx,rx}=serialPinsOf(vm,s)
   if(tx==null&&rx==null)throw Error('Précise les broches : '+(s.soft?'SoftwareSerial nom(rx, tx)':'begin(vitesse, SERIAL_8N1, rx, tx)')+'.')
   s.end=serialOpen(vm,s.soft?'SoftwareSerial '+rx+'/'+tx:'Serial'+s.unit,{baud:s.baud,soft:!!s.soft,format:s.format,tx,rx,limit:s.size||(serialAvr(vm.model)?64:256),keep:op!=='begin'})
   // Une carte AVR n'écoute qu'une liaison logicielle à la fois : la dernière ouverte.
   if(s.soft){vm.softSerials??=new Set();vm.softSerials.add(s);serialListen(vm,s)}
   return 1
  }
  case 'end':if(e){serialHub(lan).ends.delete(e.id);s.end=null}return 0
  case 'print':case 'write':{
   if(!e)return 0
   const bytes=typeof a==='number'?[a&255]:Array.isArray(a)?a.slice(0,b??a.length).map(x=>x&255):utf8(netStr(a))
   // SoftwareSerial et une file d'attente pleine font attendre le programme.
   const wait=s.soft&&serialAvr(vm.model)?0:serialFrame(e.format)*1000/e.baud*(serialAvr(vm.model)?64:128),done=serialSend(lan,e,bytes,t)
   if(done-wait>t&&(s.soft||typeof lab!=='undefined'&&lab.busTime))yield* netSleep(vm,done-wait-t)
   return bytes.length
  }
  case 'available':return seen().length
  case 'availableForWrite':return e?Math.max(0,(serialAvr(vm.model)?63:128)-Math.ceil(Math.max(0,e.busy-t)/(serialFrame(e.format)*1000/e.baud))):0
  case 'read':
   if(Array.isArray(a)){const x=take(Math.min(a.length,+b||a.length));for(let i=0;i<x.length;i++)a[i]=x.charCodeAt(i);return x.length}
   {const x=take(1);return x?x.charCodeAt(0):-1}
  case 'peek':{const x=seen();return x?x.charCodeAt(0):-1}
  case 'flush':if(e&&e.busy>t)yield* netSleep(vm,e.busy-t);return 0
  case 'readString':{
   // La lecture finit quand plus rien n'arrive pendant le délai.
   let n=-1,from=t
   while(true){yield* netUntil(vm,()=>seen().length>Math.max(0,n),from+s.timeout);if(seen().length<=Math.max(0,n))break;n=seen().length;from=netClock(vm)}
   return text(take(Infinity))
  }
  case 'readStringUntil':case 'readBytesUntil':{
   const end=typeof a==='number'?String.fromCharCode(a):netStr(a)
   yield* until(x=>x.includes(end)||op==='readBytesUntil'&&x.length>=(+c||0))
   const x=seen(),k=x.indexOf(end)
   if(op==='readBytesUntil'){const n=Math.min(k<0?x.length:k,+c||0),v=take(n);if(k===n)take(1);for(let i=0;i<v.length;i++)b[i]=v.charCodeAt(i);return v.length}
   take(k<0?x.length:k+end.length);return text(k<0?x:x.slice(0,k))
  }
  case 'readBytes':{yield* until(x=>x.length>=(+b||0));const x=take(Math.min(+b||0,a?.length??0));for(let i=0;i<x.length;i++)a[i]=x.charCodeAt(i);return x.length}
  case 'find':{const w=netStr(a);yield* until(x=>x.includes(w));const x=seen(),k=x.indexOf(w);take(k<0?x.length:k+w.length);return +(k>=0)}
  case 'parseInt':case 'parseFloat':{const re=op==='parseInt'?/-?\d+/:/-?(?:\d+\.?\d*|\.\d+)/;yield* until(x=>{const m=x.match(re);return m&&m.index+m[0].length<x.length});const x=seen(),m=x.match(re);take(m?m.index+m[0].length:x.length);return m?+m[0]:0}
  case 'setTimeout':s.timeout=Math.max(0,+a||0);return 0
  case 'setRxBufferSize':s.size=Math.max(1,Math.min(65536,+a||256));if(e)e.limit=s.size;return s.size
  case 'listen':serialListen(vm,s);return 1
  case 'isListening':return +!!e?.on
  case 'stopListening':if(e)e.on=false;return 1
  case 'overflow':{const had=!!e?.lost;if(e)e.lost=0;return +had}
  case 'baudRate':return e?.baud||0
  case 'setDebugOutput':case 'setTxBufferSize':case 'setRxTimeout':case 'setRxFIFOFull':case 'setTimeoutRx':return 1
 }
 throw Error((s.soft?'SoftwareSerial':'HardwareSerial')+' n’a pas de fonction '+op+'() dans le studio.')
}
function serialListen(vm,s){if(serialAvr(vm.model))for(const o of vm.softSerials||[])if(o.end)o.end.on=o===s;if(s.end)s.end.on=true}

// Octets montrés à l'écran : le texte si tout se lit, sinon les valeurs en hexadécimal.
function serialText(bytes){
 const s=utf8Text(bytes);if(!bytes)return ''
 return /^[\x20-\x7e\u00a0-\uffff\r\n\t]*$/.test(s)&&!/[\x80-\x9f\ufffd]/.test(s)?s.replaceAll('\r\n','↵').replace(/[\r\n]/g,'↵').replaceAll('\t','→'):[...bytes].slice(-40).map(c=>c.charCodeAt(0).toString(16).toUpperCase().padStart(2,'0')).join(' ')
}
// ── Ce qui cloche sur les liaisons, en clair ───────────────────────────
function serialReport(lan,net=serialNet()){
 const hub=lan?.serial;if(!hub||!net)return []
 const list=[...hub.ends.values()],named=e=>{const p=parts.find(p=>p.id===e.owner);return (p?typeof partLabel==='function'?partLabel(p):p.type:e.owner)+' · '+e.name}
 return list.map(e=>{
  const to=list.filter(l=>(l!==e||e.tx!==e.rx)&&serialLinked(hub,net,e.tx,l.rx)),from=list.filter(l=>(l!==e||e.tx!==e.rx)&&serialLinked(hub,net,l.tx,e.rx)),notes=[]
  const facing=list.find(l=>l!==e&&serialLinked(hub,net,e.tx,l.tx)),ears=list.find(l=>l!==e&&serialLinked(hub,net,e.rx,l.rx)&&!from.length)
  if(facing)notes.push('TX est relié au TX de '+named(facing)+'. Croise les fils : le TX de l’un va au RX de l’autre.')
  else if(ears)notes.push('RX est relié au RX de '+named(ears)+' et aucun TX n’arrive dessus.')
  for(const l of from)if(l!==e&&Math.abs(l.baud/e.baud-1)>=.045)notes.push(named(l)+' parle à '+l.baud+' bauds, et cette liaison écoute à '+e.baud+'. Les octets lus sont faux.')
  else if(l!==e&&(l.format.bits!==e.format.bits||l.format.parity!==e.format.parity))notes.push(named(l)+' n’utilise pas le même format ('+l.format.bits+l.format.parity+l.format.stop+' contre '+e.format.bits+e.format.parity+e.format.stop+').')
  if(e.tx&&e.sent&&!to.length&&!facing)notes.push('Ses octets ne vont nulle part : aucun RX au bout du fil TX.')
  if(!e.on)notes.push('En pause : une carte AVR n’écoute qu’une liaison logicielle à la fois.')
  if(e.lost)notes.push(e.lost+' octet'+(e.lost>1?'s perdus':' perdu')+' : la réserve de '+e.limit+' octets était pleine. Lis plus souvent.')
  return {name:named(e),owner:e.owner,baud:e.baud,format:e.format.bits+e.format.parity+e.format.stop,tx:e.tx,rx:e.rx,txPin:e.txPin,rxPin:e.rxPin,sent:e.sent,got:e.got,bad:e.bad,out:e.out,seen:e.seen,to:to.map(named),from:from.map(named),notes}
 })
}
