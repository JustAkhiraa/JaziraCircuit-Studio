// Serveur web asynchrone (ESPAsyncWebServer) : les fonctions du programme sont appelées dès qu'une demande arrive,
// sans handleClient(). Avec AsyncWebSocket et AsyncEventSource. engine.js les lance par netEvents().

// Dans cette bibliothèque, les méthodes sont des bits : HTTP_GET | HTTP_POST désigne les deux.
const asyncBits={HTTP_GET:1,HTTP_POST:2,HTTP_DELETE:4,HTTP_PUT:8,HTTP_PATCH:16,HTTP_HEAD:32,HTTP_OPTIONS:64,HTTP_ANY:127}
const asyncConstants={WS_EVT_CONNECT:0,WS_EVT_DISCONNECT:1,WS_EVT_PONG:2,WS_EVT_ERROR:3,WS_EVT_DATA:4,WS_CONTINUATION:0,WS_TEXT:1,WS_BINARY:2,WS_DISCONNECT:8,WS_PING:9,WS_PONG:10,WS_DISCONNECTED:0,WS_CONNECTED:1,WS_DISCONNECTING:2,...Object.fromEntries(Object.entries(wsKinds).map(([k,v])=>['WStype_'+k,v]))}
const asyncClasses=['AsyncWebServer','AsyncWebServerRequest','AsyncWebServerResponse','AsyncWebParameter','AsyncWebHeader','AsyncWebSocket','AsyncWebSocketClient','AsyncEventSource','AsyncEventSourceClient','AsyncStaticWebHandler']
// Type rendu par chaque fonction : t texte, b oui ou non, i adresse, sinon le nom de l'objet. Sans mention : nombre.
const asyncTypes={
 AsyncWebServerRequest:{url:'t',host:'t',contentType:'t',arg:'t',argName:'t',header:'t',headerName:'t',pathArg:'t',methodToString:'t',hasParam:'b',hasArg:'b',hasHeader:'b',authenticate:'b',getParam:'AsyncWebParameter',getHeader:'AsyncWebHeader',client:'WiFiClient',beginResponse:'AsyncWebServerResponse',beginResponseStream:'AsyncWebServerResponse',beginResponse_P:'AsyncWebServerResponse'},
 AsyncWebParameter:{name:'t',value:'t',isPost:'b',isFile:'b'},AsyncWebHeader:{name:'t',value:'t'},
 AsyncWebSocket:{url:'t',hasClient:'b',client:'AsyncWebSocketClient',availableForWriteAll:'b',enabled:'b'},AsyncWebSocketClient:{remoteIP:'i',canSend:'b',queueIsFull:'b',server:'AsyncWebSocket'},
 AsyncWebServerResponse:{addHeader:'b'},AsyncWebServer:{serveStatic:'AsyncStaticWebHandler'},AsyncStaticWebHandler:Object.fromEntries('setDefaultFile setCacheControl setTemplateProcessor setFilter setAuthentication setLastModified setIsDir setTryGzipFirst addMiddleware'.split(' ').map(k=>[k,'AsyncStaticWebHandler'])),AsyncEventSource:{url:'t'},AsyncEventSourceClient:{connected:'b'}}
function asyncType(cls,op){
 const t=asyncTypes[cls]?.[op]
 return !t?cppTypes.long:t==='t'?cppTypes.string:t==='b'?cppTypes.bool:t==='i'?{k:'string',ip:true}:{k:'ptr',of:{k:'net',cls:t}}
}
const asyncNew=(cls,args)=>({
 AsyncWebServer:()=>({port:+args[0]||80,routes:[],handlers:[],conns:[],missing:null,body:null,open:false}),
 AsyncWebSocket:()=>({url:netStr(args[0])||'/ws',clients:[],next:1,fn:null}),
 AsyncEventSource:()=>({url:netStr(args[0])||'/events',clients:[],fn:null}),
 AsyncWebServerResponse:()=>({code:200,type:'text/plain',body:'',out:[],fn:null})
}[cls]?.()||{})
const asyncHost=v=>v?.get&&!v.net?v.get():v
const asyncBody=(v,n)=>Array.isArray(v)?netStr(typeof n==='number'?v.slice(0,n):v).replace(typeof n==='number'?/$^/:/\0[\s\S]*$/,''):v==null||v===0?'':netStr(v)
// Types annoncés par cette bibliothèque, quand le programme n'en donne pas.
const asyncWebType=path=>({js:'text/javascript',mjs:'text/javascript',webp:'image/webp',ttf:'font/ttf',woff:'font/woff',woff2:'font/woff2',mp4:'video/mp4',zip:'application/octet-stream',gz:'application/octet-stream',otf:'application/octet-stream'})[(path.match(/\.([^./]+)$/)||[])[1]]||webType(path)
// Réponse tirée d'un fichier : LittleFS et un chemin, ou un fichier déjà ouvert. null : introuvable.
function asyncFile(vm,from,path,type,download,fn){
 let data,out=[]
 if(from.cls==='File'){const h=from.s;if(!h.open||h.dir)return null;data=h.data}
 else{
  data=fsServe(vm,from,path)
  if(data==null&&(data=fsServe(vm,from,path+'.gz'))!=null){out.push(['Content-Encoding','gzip']);fn=null}
  if(data==null){fsTip(vm,from.s.vol?'Le serveur cherchait « '+path+' », et ce fichier manque ou est vide.':'Le serveur envoie un fichier avant '+from.s.name+'.begin().');return null}
 }
 out.push(['Content-Disposition',download?'attachment; filename="'+baseOf(path).replace(/["\r\n]/g,'')+'"':'inline'])
 return {code:200,type:type||asyncWebType(path),body:webBody(data),out,fn}
}
// serveStatic() : le chemin qui suit l'adresse, puis le fichier par défaut du dossier.
function asyncStatic(vm,r,path){
 if(!path.startsWith(r.uri))return null
 const has=p=>{const s=r.fs?.s;return s?.vol&&[p,p+'.gz'].find(x=>s.vol.files.has(diskFind(s.vol,x)))?p:null}
 const rest=path.slice(r.uri.length),skip=r.isDir&&!rest||rest.endsWith('/');let at=r.path+rest
 if(!skip&&has(at))return at
 if(!r.index)return null
 at+=(at.endsWith('/')?'':'/')+r.index
 return has(at)
}
const asyncNow=g=>{let r;do r=g.next();while(!r.done);return r.value}
// Page à trous : %NOM% est remplacé par la réponse de la fonction du programme, %% donne %.
function* asyncFill(vm,text,fn){
 if(!fn)return text
 let out='',last=0;const re=/%([^%]{0,32})%/g;let m
 while((m=re.exec(text))){out+=text.slice(last,m.index)+(m[1]?netStr(yield* vm.flow(fn,[m[1]])):'%');last=re.lastIndex}
 return out+text.slice(last)
}
const asyncFunction=(vm,v)=>typeof v==='string'&&v!==''&&vm.hasFunction?.(v)?v:null
function* asyncMethod(vm,s,op,args,o){
 const lan=lanOf(vm),t=netClock(vm),me=netOwner(vm),[a,b,c,d]=args
 switch(o.cls){
  case 'AsyncWebServer':switch(op){
   case 'on':{const uses=typeof b==='number',rest=(uses?args.slice(2):args.slice(1)).map(v=>v?String(v):null);s.routes.push({path:netStr(a),method:uses?b:127,fn:rest[0],body:rest[2]});return 0}
   case 'onNotFound':s.missing=String(a);return 0
   case 'onRequestBody':s.body=String(a);return 0
   case 'onFileUpload':case 'removeHandler':case 'addMiddleware':case 'rewrite':return 0
   case 'addHandler':s.handlers.push(asyncHost(a));return 0
   case 'begin':lan.listeners.set(me+':'+s.port,{owner:me,queue:[]});s.open=true;vm.asyncServers=[...(vm.asyncServers||[]).filter(x=>x!==o),o];return 0
   case 'end':lan.listeners.delete(me+':'+s.port);s.open=false;return 0
   case 'reset':s.routes=[];s.handlers=[];s.missing=s.body=null;return 0
   case 'serveStatic':{
    const slash=x=>x[0]==='/'?x:'/'+x,uri=slash(netStr(a)),path=slash(netStr(c))
    const h=new NetObject('AsyncStaticWebHandler',{static:true,uri:uri.replace(/\/$/,''),path:path.replace(/\/$/,''),isDir:path.endsWith('/'),fs:asyncHost(b),index:'index.htm',cache:d?netStr(d):'no-cache',fn:null,filter:null})
    s.routes.push({static:h.s});return h
   }
  }break
  case 'AsyncWebServerRequest':{
   const post=v=>v==null?null:!!v,find=(k,p)=>typeof k==='number'?s.params[k]:s.params.find(x=>x.name===netStr(k)&&(p==null||x.post===p)),answer=(code,type,body,out=[])=>{
    if(s.sent||s.conn.ended(1,t)&&s.conn.done?.[1])return
    s.sent=true;const u=netClock(vm)
    s.conn.send(1,httpAnswer(code,type||'text/plain',s.line.method==='HEAD'?'':body,out,true),u)
    log(lan,{t:s.t,owner:s.conn.ends[0]==='visiteur'?'visiteur':me,proto:'Page servie',dest:'port '+s.port,what:s.line.method+' '+s.line.target,ms:u-s.t,status:String(code)});s.conn.close(1,u)
   }
   switch(op){
    case 'send':case 'send_P':{
     const r=asyncHost(a)
     if(r?.cls==='AsyncWebServerResponse'){answer(r.s.code,r.s.type,yield* asyncFill(vm,r.s.body,r.s.fn),r.s.out);return 0}
     if(r?.cls==='FileSystem'||r?.cls==='File'){
      const f=asyncFile(vm,r,netStr(b),netStr(c||''),!!d,asyncFunction(vm,args[4]))
      if(f)answer(200,f.type,yield* asyncFill(vm,f.body,f.fn),f.out);else answer(404,'text/plain','')
      return 0
     }
     if(typeof a!=='number')throw Error('send() attend un code, un type et un texte, ou un fichier : send(LittleFS, "/page.html", "text/html"). beginResponse() rend un résultat vide quand le fichier manque.')
     const size=typeof d==='number'&&d>0?d:null,fn=asyncFunction(vm,size?args[4]:d)
     answer(+a,netStr(b||''),yield* asyncFill(vm,asyncBody(c,size),fn));return 0
    }
    case 'beginResponse':case 'beginResponse_P':{const from=asyncHost(a);if(from?.cls==='FileSystem'||from?.cls==='File'){const f=asyncFile(vm,from,netStr(b),netStr(c||''),!!d,asyncFunction(vm,args[4]));if(!f)return null;const r=netNew('AsyncWebServerResponse');Object.assign(r.s,f);return r}const size=typeof d==='number'&&d>0?d:null,r=netNew('AsyncWebServerResponse');Object.assign(r.s,{code:+a,type:netStr(b||''),body:asyncBody(c,size),fn:asyncFunction(vm,size?args[4]:d)});return r}
    case 'beginResponseStream':{const r=netNew('AsyncWebServerResponse');r.s.type=netStr(a);return r}
    case 'redirect':answer(+b||302,'text/plain','',[['Location',netStr(a).replace(/[\r\n]/g,'')]]);return 0
    case 'url':return s.path
    case 'method':return asyncBits['HTTP_'+s.line.method]||0
    case 'methodToString':return s.line.method
    case 'version':return 1
    case 'host':return s.m.get('Host')||''
    case 'contentType':return s.m.get('Content-Type')||''
    case 'contentLength':return Math.max(0,s.m.size)
    case 'params':case 'args':return s.params.length
    case 'hasParam':return +!!find(a,post(b)??(op==='hasParam'?false:null))
    case 'hasArg':return +!!find(a)
    case 'getParam':{const p=find(a,typeof a==='number'?null:post(b)??false);return p?new NetObject('AsyncWebParameter',p):null}
    case 'arg':return find(a)?.value||''
    case 'argName':return s.params[a]?.name||''
    case 'pathArg':return ''
    case 'headers':return s.m.list.length
    case 'hasHeader':return +(s.m.get(netStr(a))!=null)
    case 'header':return (typeof a==='number'?s.m.list[a]?.[1]:s.m.get(netStr(a)))||''
    case 'headerName':return s.m.list[a]?.[0]||''
    case 'getHeader':{const h=typeof a==='number'?s.m.list[a]:s.m.list.find(h=>h[0].toLowerCase()===netStr(a).toLowerCase());return h?new NetObject('AsyncWebHeader',{name:h[0],value:h[1]}):null}
    case 'client':return clientOf(s.conn,1)
    case 'authenticate':return +(s.m.get('Authorization')==='Basic '+base64(netStr(a)+':'+netStr(b)))
    case 'requestAuthentication':answer(401,'text/plain','',[['WWW-Authenticate','Basic realm="'+(netStr(a)||'Login Required').replace(/["\r\n]/g,'')+'"']]);return 0
    case 'onDisconnect':return 0
   }break
  }
  case 'AsyncWebServerResponse':switch(op){
   case 'addHeader':s.out.push([netStr(a).replace(/[\r\n:]/g,''),netStr(b).replace(/[\r\n]/g,'')]);return 1
   case 'setCode':s.code=+a;return 0
   case 'setContentType':s.type=netStr(a);return 0
   case 'setContentLength':return 0
   case 'print':case 'write':{const x=typeof a==='number'?String.fromCharCode(a&255):asyncBody(a,b);s.body+=x;return x.length}
  }break
  case 'AsyncStaticWebHandler':
   if(op==='setDefaultFile')s.index=netStr(a);else if(op==='setCacheControl')s.cache=netStr(a);else if(op==='setTemplateProcessor')s.fn=asyncFunction(vm,a);else if(op==='setFilter')s.filter=asyncFunction(vm,a);else if(op==='setIsDir')s.isDir=!!a
   else if(!asyncTypes.AsyncStaticWebHandler[op])unknownNet(o.cls,op)
   return o
  case 'AsyncWebParameter':case 'AsyncWebHeader':switch(op){
   case 'name':return s.name
   case 'value':return s.value
   case 'isPost':return +!!s.post
   case 'isFile':return 0
   case 'size':return s.value.length
  }break
  case 'AsyncWebSocket':{
   const up=()=>s.clients.filter(k=>!k.s.conn.ended(1,netClock(vm))),put=(k,v,n,kind)=>{const text=wsData(v,n);wsSend(k.s.conn,1,text,netClock(vm),kind);return text}
   switch(op){
    case 'onEvent':s.fn=String(a);return 0
    case 'textAll':case 'print':case 'binaryAll':{const l=up();let text='';for(const k of l)text=put(k,a,b,op==='binaryAll'?'bin':'text');if(l.length)log(lan,{t,owner:me,proto:'WebSocket',dest:s.url,what:'Envoi à tous · '+text.slice(0,80),status:l.length+' client'+(l.length>1?'s':'')});return l.length}
    case 'text':case 'binary':{const k=up().find(k=>k.s.id===+a);if(k)put(k,b,c,op==='binary'?'bin':'text');return +!!k}
    case 'count':return up().length
    case 'cleanupClients':{const l=up(),most=+a||8;for(const k of l.slice(0,Math.max(0,l.length-most))){wsSend(k.s.conn,1,'',t,'close');k.s.conn.close(1,t)}return 0}
    case 'closeAll':for(const k of up()){wsSend(k.s.conn,1,'',t,'close');k.s.conn.close(1,t)}return 0
    case 'close':{const k=up().find(k=>k.s.id===+a);if(k){wsSend(k.s.conn,1,'',t,'close');k.s.conn.close(1,t)}return 0}
    case 'client':return up().find(k=>k.s.id===+a)||null
    case 'hasClient':return +up().some(k=>k.s.id===+a)
    case 'pingAll':for(const k of up())put(k,a??'',b,'ping');return 0
    case 'url':return s.url
    case 'enable':case 'setAuthentication':return 0
    case 'availableForWriteAll':case 'enabled':return 1
   }break
  }
  case 'AsyncWebSocketClient':{
   const put=(v,n,kind)=>{const text=wsData(v,n);if(!s.conn.ended(1,t))wsSend(s.conn,1,text,netClock(vm),kind);return 1}
   switch(op){
    case 'id':return s.id
    case 'text':case 'print':return put(a,b,'text')
    case 'binary':return put(a,b,'bin')
    case 'ping':return put(a??'',b,'ping')
    case 'close':wsSend(s.conn,1,'',t,'close');s.conn.close(1,t);return 0
    case 'remoteIP':return yield* netMethod(vm,clientOf(s.conn,1),'remoteIP',[])
    case 'status':return s.conn.ended(1,t)?0:1
    case 'canSend':return 1
    case 'queueIsFull':return 0
    case 'server':return s.server
    case 'keepAlivePeriod':case 'setCloseClientOnQueueFull':return 0
   }break
  }
  case 'AsyncEventSource':case 'AsyncEventSourceClient':{
   const list=o.cls==='AsyncEventSource'?s.clients.filter(k=>!k.s.conn.ended(1,t)):[o]
   switch(op){
    case 'send':{ // send(message, événement, numéro, reconnexion)
     const text=(d?'retry: '+d+'\r\n':'')+(c?'id: '+c+'\r\n':'')+(b?'event: '+netStr(b)+'\r\n':'')+netStr(a).split(/\r?\n/).map(l=>'data: '+l+'\r\n').join('')+'\r\n'
     for(const k of list)k.s.conn.send(1,text,netClock(vm));return list.length
    }
    case 'onConnect':s.fn=String(a);return 0
    case 'onDisconnect':s.left=String(a);return 0
    case 'count':return list.length
    case 'close':for(const k of list)k.s.conn.close(1,t);return 0
    case 'connected':return +!s.conn.ended(1,t)
    case 'lastId':return 0
    case 'url':return s.url
    case 'setAuthentication':return 0
   }
  }
 }
 unknownNet(o.cls,op)
}
// Demandes et messages arrivés : la liste des fonctions à lancer, à leur heure.
function asyncEvents(vm,until,out){
 const lan=lanOf(vm),me=netOwner(vm)
 for(const srv of vm.asyncServers||[]){
  const s=srv.s,door=lan.listeners.get(me+':'+s.port)
  while(door?.queue.length)s.conns.push({conn:door.queue.shift()})
  s.conns=s.conns.filter(k=>{
   const conn=k.conn
   if(k.ws){
    let m
    while((m=wsNext(conn,1,until))){
     const w=k.ws.s,tell=(type,info,data='')=>{if(w.fn){const bytes=wsBytes(data);out.push({t:m.t,name:w.fn,args:[k.ws,k.client,type,info,[...bytes,0],bytes.length]})}}
     if(m.op==='close'){conn.close(1,m.t);w.clients=w.clients.filter(x=>x!==k.client);tell(1,null);return false}
     if(m.op==='ping'){wsSend(conn,1,m.data,m.t,'pong');continue}
     if(m.op==='pong'){tell(2,null,m.data);continue}
     log(lan,{t:m.t,owner:me,proto:'WebSocket',dest:w.url,what:'Réception · '+String(m.data).slice(0,80),status:'reçu'})
     tell(4,{final:1,index:0,len:wsBytes(m.data).length,num:0,opcode:m.op==='bin'?2:1,message_opcode:m.op==='bin'?2:1,masked:1},m.data)
    }
    return true
   }
   if(k.flux){if(!conn.ended(1,until))return true;if(k.flux.s.left)out.push({t:until,name:k.flux.s.left,args:[k.client]});k.flux.s.clients=k.flux.s.clients.filter(x=>x!==k.client);return false}
   const m=httpParse(conn.text(1,until));if(!m?.complete)return !conn.ended(1,until)
   const t=conn.rx[1].findLast(x=>x.t<=until)?.t??until,line=httpRequestLine(m),path=httpDecode(line.path)
   conn.take(1,until,m.used)
   const handler=s.handlers.find(h=>h?.s.url===path)
   if(handler?.cls==='AsyncWebSocket'&&wsAsked(m)){
    const client=new NetObject('AsyncWebSocketClient',{id:handler.s.next++,conn,server:handler});handler.s.clients.push(client);Object.assign(k,{ws:handler,client})
    conn.send(1,wsYes,t);log(lan,{t,owner:me,proto:'WebSocket',dest:path,what:'Connexion n° '+client.s.id,status:'ouverte'})
    if(handler.s.fn)out.push({t,name:handler.s.fn,args:[handler,client,0,null,[0],0]});return true
   }
   if(handler?.cls==='AsyncEventSource'){
    const client=new NetObject('AsyncEventSourceClient',{conn});handler.s.clients.push(client);Object.assign(k,{flux:handler,client})
    conn.send(1,'HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-cache\r\nConnection: keep-alive\r\n\r\n',t)
    if(handler.s.fn)out.push({t,name:handler.s.fn,args:[client]});return true
   }
   const type=m.get('Content-Type')||'',params=httpArgs(line.query).map(([name,value])=>({name,value,post:false}))
   if(/x-www-form-urlencoded/i.test(type)&&m.body)params.push(...(m.body.includes('=')?httpArgs(m.body):[['body',m.body]]).map(([name,value])=>({name,value,post:true})))
   const request=new NetObject('AsyncWebServerRequest',{conn,m,line,path,params,port:s.port,t,sent:false})
   // Une adresse « /api » répond aussi à « /api/… » : la première route qui convient gagne.
   const bit=asyncBits['HTTP_'+line.method]||0,files=line.method==='GET',route=s.routes.find(r=>r.static?files&&(!r.static.filter||asyncNow(vm.flow(r.static.filter,[request])))&&(r.found=asyncStatic(vm,r.static,path)):r.method&bit&&(!r.path||r.path===path||path.startsWith(r.path+'/')||r.path.endsWith('*')&&path.startsWith(r.path.slice(0,-1)))),body=route?route.body:s.body
   if(m.body&&body&&!/x-www-form-urlencoded/i.test(type)){const bytes=wsBytes(m.body);out.push({t,name:body,args:[request,[...bytes,0],bytes.length,0,bytes.length]})}
   if(route?.static){
    const at=route.found,h=route.static
    out.push({t,run:()=>{
     const f=asyncFile(vm,h.fs,at,'',false,h.fn),u=netClock(vm);if(!f)return
     conn.send(1,httpAnswer(200,f.type,asyncNow(asyncFill(vm,f.body,f.fn)),[...f.out,['Cache-Control',h.cache]],true),u);conn.close(1,u)
     log(lan,{t,owner:conn.ends[0]==='visiteur'?'visiteur':me,proto:'Page servie',dest:'port '+s.port,what:line.method+' '+line.target,ms:u-t,status:'200'})
    }});return false
   }
   if(!route&&s.routes.some(r=>r.static)&&files)fsTip(vm,'Aucun fichier pour « '+path+' ». serveStatic() cherche dans '+[...new Set(s.routes.filter(r=>r.static).map(r=>'« '+(r.static.path||'/')+' », page par défaut '+(r.static.index||'aucune')))].join(' ; ')+'.')
   const fn=route?route.fn:s.missing
   if(fn)out.push({t,name:fn,args:[request]})
   else{conn.send(1,httpAnswer(404,'text/plain','',[],true),t);conn.close(1,t);log(lan,{t,owner:conn.ends[0]==='visiteur'?'visiteur':me,proto:'Page servie',dest:'port '+s.port,what:line.method+' '+line.target,status:'404'})}
   return false
  })
 }
}
