// Passerelle, liaisons gardées ouvertes : MQTT et WebSocket vers un vrai service.
// Le programme simulé échange des messages ; ici, ils deviennent les octets du protocole, et inversement.

// Un texte du programme → octets. Des octets déjà en UTF-8 partent tels quels.
const gateBytes=s=>{const b=Array.from(String(s),c=>c.charCodeAt(0));return b.every(x=>x<128)||b.every(x=>x<256)&&utf8Text(String(s))!==String(s)?b:utf8(String(s))}
const gateText=bytes=>{let s='';for(let k=0;k<bytes.length;k+=8192)s+=String.fromCharCode(...bytes.slice(k,k+8192));return utf8Text(s)}
const gatePack=bytes=>{let s='';for(let k=0;k<bytes.length;k+=8192)s+=String.fromCharCode(...bytes.slice(k,k+8192));return btoa(s)}
const gateUnpack=text=>Array.from(atob(text||''),c=>c.charCodeAt(0))

// Ouvre une liaison. « got » reçoit les octets, « end » la raison de la fermeture. Rend de quoi envoyer et fermer.
function gateLink(lan,origin,got,end){
 const g=lan.gate;let id=null,over=false,line=Promise.resolve();const early=[]
 g.links=(g.links||0)+1
 const stop=why=>{if(over)return;over=true;g.links--;if(id)g.call('/fermer',{liaison:id}).catch(()=>{});end(why)}
 const send=bytes=>{if(over)return;if(!id){early.push(...bytes);return}line=line.then(()=>g.call('/envoyer',{liaison:id,octets:gatePack(bytes)})).catch(e=>stop(e.message))}
 const read=async()=>{
  try{
   if(!g.on||!g.allow.includes(origin))throw Error('Destination non autorisée.')
   g.count=(g.count||0)+1;id=(await g.call('/ouvrir',{origine:origin})).liaison
   if(over){g.call('/fermer',{liaison:id}).catch(()=>{});return}
   if(early.length)send(early.splice(0))
   while(!over){
    if(lan.over||!g.on)return stop('Passerelle fermée.')
    const r=await g.call('/recevoir',{liaison:id,attente:4})
    if(over)return
    if(r.octets){g.last={origin,method:'',at:Date.now()};got(gateUnpack(r.octets))}
    if(r.finie){id=null;return stop('Le service a fermé la liaison.')}
   }
  }catch(e){stop(String(e?.message||e))}
 }
 read();return {send,close:()=>stop('')}
}

// ── MQTT 3.1.1 ─────────────────────────────────────────────────────────
const mqttWord=n=>[n>>8&255,n&255],mqttField=s=>{const b=gateBytes(s);return [...mqttWord(b.length),...b]}
function mqttPacket(type,flags,body){
 const size=[];let n=body.length;do{let b=n%128;n=Math.floor(n/128);if(n)b|=128;size.push(b)}while(n)
 return [type<<4|flags,...size,...body]
}
// Retire du tampon les paquets complets.
function mqttUnpack(buf){
 const out=[]
 while(buf.length>1){
  let size=0,k=1,shift=1;while(true){if(k>=buf.length)return out;const b=buf[k++];size+=(b&127)*shift;shift*=128;if(!(b&128))break;if(k>5)throw Error('Paquet MQTT illisible.')}
  if(size>524288)throw Error('Message MQTT trop long.')
  if(buf.length<k+size)return out
  const [first]=buf.splice(0,k);out.push({type:first>>4,flags:first&15,body:buf.splice(0,size)})
 }
 return out
}
function mqttEncode(p,number){
 if(p.op==='connect'){
  const w=p.will;return mqttPacket(1,0,[...mqttField('MQTT'),4,2|(w?4|(w.retain?32:0):0)|(p.user?128|(p.pass?64:0):0),...mqttWord(p.keep||0),...mqttField(p.id),...(w?[...mqttField(w.topic),...mqttField(w.payload)]:[]),...(p.user?[...mqttField(p.user),...(p.pass?mqttField(p.pass):[])]:[])])
 }
 if(p.op==='publish')return mqttPacket(3,p.retain?1:0,[...mqttField(p.topic),...gateBytes(p.payload)])
 if(p.op==='subscribe')return mqttPacket(8,2,[...mqttWord(number),...mqttField(p.topic),0])
 if(p.op==='unsubscribe')return mqttPacket(10,2,[...mqttWord(number),...mqttField(p.topic)])
 return p.op==='ping'?[192,0]:p.op==='bye'?[224,0]:[]
}
function gateMqtt(lan,c,origin,t0){
 const buf=[];let number=0
 const now=()=>Math.max(lan.now,t0),link=gateLink(lan,origin,bytes=>{
  buf.push(...bytes)
  let list;try{list=mqttUnpack(buf)}catch(e){c.gateError=e.message;link.close();return}
  for(const p of list){
   if(p.type===2)c.send(1,{op:'connack',code:p.body[1]||0},now())
   else if(p.type===3){
    const n=p.body[0]*256+p.body[1],qos=p.flags>>1&3,from=2+n+(qos?2:0)
    if(qos===1)link.send([64,2,p.body[2+n],p.body[3+n]])
    c.send(1,{op:'message',topic:gateText(p.body.slice(2,2+n)),payload:gateText(p.body.slice(from))},now())
   }else if(p.type===9)c.send(1,{op:'suback'},now())
   else if(p.type===13)c.send(1,{op:'pong'},now())
  }
 },why=>{if(why)c.gateError=why;c.close(1,now())})
 c.on[1]=t=>{
  while(c.rx[1].length&&c.rx[1][0].t<=t){
   const p=c.rx[1].shift().data;if(p===null){link.close();return}
   if(p?.op){const b=mqttEncode(p,++number&65535||1);if(b.length)link.send(b);if(p.op==='bye'){setTimeout(link.close,200);return}}
  }
  if(c.state!=='open')link.close()
 }
 c.on[1](t0)
}

// ── WebSocket (RFC 6455) ───────────────────────────────────────────────
function wsFrame(op,bytes,mask=[...crypto.getRandomValues(new Uint8Array(4))]){
 const n=bytes.length,size=n<126?[128|n]:n<65536?[254,n>>8,n&255]:[255,0,0,0,0,n>>>24&255,n>>>16&255,n>>>8&255,n&255]
 return [128|op,...size,...mask,...bytes.map((b,k)=>b^mask[k&3])]
}
function wsUnframe(buf){
 const out=[]
 while(buf.length>1){
  let n=buf[1]&127,k=2;const masked=buf[1]&128
  if(n===126){if(buf.length<4)return out;n=buf[2]*256+buf[3];k=4}else if(n===127){if(buf.length<10)return out;n=buf.slice(2,10).reduce((a,b)=>a*256+b,0);k=10}
  if(n>524288)throw Error('Message WebSocket trop long.')
  const mask=masked?buf.slice(k,k+4):null;if(masked)k+=4
  if(buf.length<k+n)return out
  const [first]=buf.splice(0,k),body=buf.splice(0,n);out.push({end:!!(first&128),op:first&15,body:mask?body.map((b,i)=>b^mask[i&3]):body})
 }
 return out
}
function gateSocket(lan,c,origin,m,t0){
 const buf=[],line=httpRequestLine(m),now=()=>Math.max(lan.now,t0),host=origin.replace(/^\w+:\/\//,'');let ready=false,part=[],kind='text',bye=false
 const link=gateLink(lan,origin,bytes=>{
  buf.push(...bytes)
  if(!ready){
   const text=String.fromCharCode(...buf.slice(0,16384)),end=text.indexOf('\r\n\r\n');if(end<0){if(buf.length>16384)link.close();return}
   const code=+(/^HTTP\/1\.1 (\d{3})/.exec(text)?.[1]||0);buf.splice(0,end+4)
   if(code!==101){c.send(1,httpAnswer(code||502,'text/plain','',[],true),now());link.close();return}
   ready=true;c.send(1,wsYes,now())
  }
  let list;try{list=wsUnframe(buf)}catch(e){c.gateError=e.message;link.close();return}
  for(const f of list){
   if(f.op===8){if(!bye)link.send(wsFrame(8,f.body.slice(0,2)));bye=true;c.send(1,{ws:1,op:'close',data:''},now());link.close();return}
   if(f.op===9){link.send(wsFrame(10,f.body));continue}
   if(f.op===10){c.send(1,{ws:1,op:'pong',data:gateText(f.body)},now());continue}
   if(f.op)kind=f.op===2?'bin':'text'
   part.push(...f.body);if(part.length>524288){link.close();return}
   if(f.end){c.send(1,{ws:1,op:kind,data:kind==='bin'?String.fromCharCode(...part):gateText(part)},now());part=[]}
  }
 },why=>{if(why)c.gateError=why;c.close(1,now())})
 const extra=m.list.filter(([k])=>/^(?:authorization|sec-websocket-protocol)$/i.test(k)).map(([k,v])=>k+': '+v+'\r\n').join('')
 link.send(gateBytes('GET '+line.target+' HTTP/1.1\r\nHost: '+host+'\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: '+btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))))+'\r\n'+extra+'\r\n'))
 c.on[1]=t=>{let x;while((x=wsNext(c,1,t))){if(x.op==='close'){if(!bye)link.send(wsFrame(8,[3,232]));bye=true;setTimeout(link.close,200);return}link.send(wsFrame({text:1,bin:2,ping:9,pong:10}[x.op]||1,x.op==='bin'?wsBytes(x.data).map(b=>b&255):gateBytes(x.data)))}}
}
