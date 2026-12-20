// WebSocket simulé : messages dans les deux sens sur une liaison ouverte par une demande HTTP.
// Client (WebSocketsClient), serveur sur son propre port (WebSocketsServer), écho du service de test et essai depuis le studio.

const wsKinds={ERROR:0,DISCONNECTED:1,CONNECTED:2,TEXT:3,BIN:4,FRAGMENT_TEXT_START:5,FRAGMENT_BIN_START:6,FRAGMENT:7,FRAGMENT_FIN:8,PING:9,PONG:10}
const wsHello=(host,port,path,extra=[])=>'GET '+(path||'/')+' HTTP/1.1\r\nHost: '+host+(port===80||port===443?'':':'+port)+'\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: amF6aXJhLWNpcmN1aXQtMQ==\r\n'+extra.map(([k,v])=>k+': '+v+'\r\n').join('')+'\r\n'
const wsYes='HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n'
const wsAsked=m=>/websocket/i.test(m.get('Upgrade')||'')
const wsBytes=s=>Array.from(String(s),c=>c.charCodeAt(0))
// Contenu d'un message du programme : texte, ou tableau d'octets avec sa longueur.
const wsData=(v,n)=>Array.isArray(v)?netStr(typeof n==='number'&&n>0?v.slice(0,n):v).replace(typeof n==='number'?/$^/:/\0[\s\S]*$/,''):netStr(v)
// Message suivant arrivé à cet instant, ou null. La fermeture devient un message « close ».
function wsNext(conn,side,t){
 const q=conn.rx[side]
 while(q.length&&q[0].t<=t){const x=q.shift();if(x.data===null)return {t:x.t,op:'close'};if(x.data?.ws)return {t:x.t,...x.data}}
 return conn.ended(side,t)&&!q.length?{t,op:'close'}:null
}
const wsSend=(conn,side,data,t,op='text')=>conn.send(side,{ws:1,op,data},t)
const wsNote=(vm,conn,side,what,data)=>log(lanOf(vm),{t:netClock(vm),owner:netOwner(vm),proto:'WebSocket',dest:side?(conn.ends[0]==='visiteur'?'studio':conn.ends[0]):conn.host+':'+conn.port,what:what+(data==null?'':' · '+String(data).slice(0,80)),status:what==='Réception'?'reçu':'envoyé',...(data==null?{}:{out:String(data).length}),...(conn.kind==='gate'?{real:true}:{})})
// Service de test : l'adresse /echo renvoie chaque message.
function wsEcho(lan,c){
 c.on[1]=t=>{let m;while((m=wsNext(c,1,t))){if(m.op==='close'){c.close(1,t);return}if(m.op==='ping')wsSend(c,1,m.data,t,'pong');else if(m.op!=='pong')wsSend(c,1,m.data,t,m.op)}}
}

// ── WebSocketsClient ───────────────────────────────────────────────────
function* wsClientMethod(vm,s,op,args,o){
 const lan=lanOf(vm),t=netClock(vm),[a,b,c]=args
 const tell=function*(kind,data=''){if(!s.fn)return;const bytes=wsBytes(data);yield* vm.flow(s.fn,[wsKinds[kind],[...bytes,0],bytes.length])}
 const put=(kind,v,n)=>{if(!s.up||!s.conn||s.conn.ended(0,t))return 0;const text=wsData(v,n);wsSend(s.conn,0,text,t,kind);wsNote(vm,s.conn,0,'Envoi',text);return 1}
 switch(op){
  case 'begin':case 'beginSSL':case 'beginSslWithCA':{
   const secure=op!=='begin'
   if(s.conn)s.conn.close(0,t)
   Object.assign(s,{host:netStr(a).toLowerCase(),port:+b||(secure?443:80),path:netStr(c)||'/',secure,conn:null,up:false,last:null});return 0
  }
  case 'onEvent':s.fn=String(a);return 0
  case 'setReconnectInterval':s.every=+a||0;return 0
  case 'setAuthorization':s.auth=b==null?netStr(a):'Basic '+base64(netStr(a)+':'+netStr(b));return 0
  case 'setExtraHeaders':s.extra=netStr(a).split(/\r?\n/).map(l=>{const i=l.indexOf(':');return i<0?null:[l.slice(0,i).trim(),l.slice(i+1).trim()]}).filter(Boolean);return 0
  case 'enableHeartbeat':s.beat=+a||0;return 0
  case 'disableHeartbeat':s.beat=0;return 0
  case 'isConnected':return +!!(s.up&&s.conn&&!s.conn.ended(0,t))
  case 'sendTXT':return put('text',a,b)
  case 'sendBIN':return put('bin',a,b)
  case 'sendPing':return put('ping',a??'')
  case 'disconnect':if(s.conn){const was=s.up;wsSend(s.conn,0,'',t,'close');s.conn.close(0,t);s.conn=null;s.up=false;if(was)yield* tell('DISCONNECTED')}return 0
  case 'loop':{
   if(!s.host)return 0
   if(!s.conn){
    if(s.last!=null&&t-s.last<s.every||netStation(vm).phase!=='linked'&&!netStation(vm).soft)return 0
    const k=yield* netOpen(vm,s.host,s.port,5000);s.last=netClock(vm)
    if(k.state!=='open'){log(lan,{t,owner:netOwner(vm),proto:'WebSocket',dest:s.host+':'+s.port,what:'Connexion',ms:netClock(vm)-t,error:k.error});return 0}
    s.conn=k;s.t0=t;k.send(0,wsHello(s.host,s.port,s.path,[...(s.auth?[['Authorization',s.auth]]:[]),...(s.extra||[])]),netClock(vm));return 0
   }
   const conn=s.conn
   if(!s.up){
    const m=httpParse(conn.text(0,t),conn.ended(0,t))
    if(m?.complete||conn.ended(0,t)||t-s.last>5000){
     const code=+(m?.first.match(/ (\d{3})/)?.[1]||0)
     log(lan,{t:s.t0,owner:netOwner(vm),proto:'WebSocket',dest:s.host+':'+s.port,what:'Connexion '+s.path,ms:t-s.t0,...(conn.kind==='gate'?{real:true}:{}),...(code===101?{status:'ouverte'}:{error:code?'le serveur répond '+code:conn.gateError||'pas de réponse'})})
     if(code!==101){conn.close(0,t);s.conn=null;s.last=t;return 0}
     conn.take(0,t,m.used);s.up=true;s.seen=t;yield* tell('CONNECTED',s.path)
    }
    return 0
   }
   if(s.beat&&t-s.seen>=s.beat){s.seen=t;wsSend(conn,0,'',t,'ping')}
   const m=wsNext(conn,0,t);if(!m)return 0
   if(m.op==='close'){conn.close(0,t);s.conn=null;s.up=false;s.last=t;wsNote(vm,conn,0,'Fermeture');yield* tell('DISCONNECTED');return 0}
   if(m.op==='ping'){wsSend(conn,0,m.data,t,'pong');yield* tell('PING',m.data);return 0}
   if(m.op!=='pong')wsNote(vm,conn,0,'Réception',m.data)
   yield* tell({text:'TEXT',bin:'BIN',pong:'PONG'}[m.op],m.data);return 0
  }
 }
 unknownNet(o.cls,op)
}

// ── WebSocketsServer ───────────────────────────────────────────────────
function* wsServerMethod(vm,s,op,args,o){
 const lan=lanOf(vm),t=netClock(vm),me=netOwner(vm),[a,b,c]=args,key=me+':'+s.port
 const tell=function*(num,kind,data=''){if(!s.fn)return;const bytes=wsBytes(data);yield* vm.flow(s.fn,[num,wsKinds[kind],[...bytes,0],bytes.length])}
 const put=(num,kind,v,n)=>{const k=s.clients.get(num);if(!k?.up)return 0;const text=wsData(v,n);wsSend(k.conn,1,text,t,kind);return 1}
 const all=(kind,v,n)=>{let ok=0;for(const num of s.clients.keys())ok|=put(num,kind,v,n);if(ok)log(lan,{t,owner:me,proto:'WebSocket',dest:'port '+s.port,what:'Envoi à tous · '+wsData(v,n).slice(0,80),status:'envoyé'});return ok}
 switch(op){
  case 'begin':lan.listeners.set(key,{owner:me,queue:[]});return 0
  case 'close':for(const k of s.clients.values())k.conn.close(1,t);s.clients.clear();lan.listeners.delete(key);return 0
  case 'onEvent':s.fn=String(a);return 0
  case 'sendTXT':return put(+a,'text',b,c)
  case 'sendBIN':return put(+a,'bin',b,c)
  case 'sendPing':return put(+a,'ping',b??'')
  case 'broadcastTXT':return all('text',a,b)
  case 'broadcastBIN':return all('bin',a,b)
  case 'disconnect':for(const [num,k] of [...s.clients])if(a==null||num===+a){k.conn.close(1,t);s.clients.delete(num);if(k.up)yield* tell(num,'DISCONNECTED')}return 0
  case 'connectedClients':return [...s.clients.values()].filter(k=>k.up).length
  case 'remoteIP':{const k=s.clients.get(+a);return k?yield* netMethod(vm,clientOf(k.conn,1),'remoteIP',[]):'0.0.0.0'}
  case 'setAuthorization':case 'enableHeartbeat':case 'disableHeartbeat':return 0
  case 'loop':{
   const door=lan.listeners.get(key)
   while(door?.queue.length){
    const conn=door.queue.shift();let num=0;while(s.clients.has(num))num++
    if(num>=5)conn.close(1,t);else s.clients.set(num,{conn,up:false}) // Cinq clients au plus, comme la bibliothèque.
   }
   for(const [num,k] of [...s.clients]){
    if(!k.up){
     const m=httpParse(k.conn.text(1,t))
     if(!m?.complete){if(k.conn.ended(1,t))s.clients.delete(num);continue}
     k.conn.take(1,t,m.used)
     if(!wsAsked(m)){k.conn.send(1,httpAnswer(400,'text/plain','This is a Websocket server only!',[],true),t);k.conn.close(1,t);s.clients.delete(num);continue}
     k.up=true;k.conn.send(1,wsYes,t);wsNote(vm,k.conn,1,'Connexion');yield* tell(num,'CONNECTED',httpRequestLine(m).target);continue
    }
    const m=wsNext(k.conn,1,t);if(!m)continue
    if(m.op==='close'){k.conn.close(1,t);s.clients.delete(num);yield* tell(num,'DISCONNECTED')}
    else if(m.op==='ping')wsSend(k.conn,1,m.data,t,'pong')
    else{wsNote(vm,k.conn,1,'Réception',m.data);yield* tell(num,{text:'TEXT',bin:'BIN',pong:'PONG'}[m.op],m.data)}
   }
   return 0
  }
 }
 unknownNet(o.cls,op)
}

// ── Essai depuis le studio : un client ouvert à la main ────────────────
function netSocket(lan,owner,port=80,path='/ws',t=lan.now){
 const c=tcp(lan,'visiteur',owner,port,t),v={state:'opening',log:[],conn:c,lan}
 lan.visits=(lan.visits||0)+1
 const end=(state,error,u)=>{if(v.state==='closed'||v.state==='failed')return;v.state=state;v.error=error;lan.visits--;if(c.state==='open')c.close(0,u)}
 v.send=text=>{if(v.state!=='open')return false;wsSend(c,0,text,lan.now);v.log.push({t:lan.now,out:true,text});return true}
 v.close=()=>{if(v.state==='open')wsSend(c,0,'',lan.now,'close');end('closed','',lan.now)}
 let sent=false
 const look=u=>{
  if(v.state==='closed'||v.state==='failed')return
  if(c.state==='failed'||c.state==='closed')return end('failed',c.error||'La liaison est coupée.',u)
  if(c.state==='open'&&!sent){sent=true;c.send(0,wsHello(owner,port,path),u)}
  if(v.state==='opening'&&sent){
   const m=httpParse(c.text(0,u),c.ended(0,u))
   if(m?.complete){const code=+(m.first.match(/ (\d{3})/)?.[1]||0);c.take(0,u,m.used);if(code===101)v.state='open';else return end('failed','La carte répond '+code+' : '+path+' n’est pas un WebSocket.',u)}
   else if(u-t>8000)return end('failed','Pas de réponse en 8 secondes.',u)
  }
  if(v.state==='open'){let m;while((m=wsNext(c,0,u))){if(m.op==='close')return end('closed','La carte a fermé la liaison.',u);if(m.op==='ping')wsSend(c,0,m.data,u,'pong');else v.log.push({t:m.t,text:m.data})}if(v.log.length>300)v.log.splice(0,100)}
  lan.at(u+10,look)
 }
 lan.at(t,look);return v
}
