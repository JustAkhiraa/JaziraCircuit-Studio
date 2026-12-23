// Bibliothèque OpenThread du cœur Arduino pour ESP32 3.3, posée sur le réseau simulé de thread.js.
// OThread, DataSet, OThreadUDP, CoAP (client et serveur), OThreadScan et la ligne de commande OThreadCLI.

const thClasses=['OpenThread','DataSet','OThreadUDP','OThreadCoAP','OThreadCoAPServerClass','OThreadCoAPClient','OThreadCoAPRequest','OThreadCoAPResponse','OThreadScanClass','OThreadNetworkInfo','OpenThreadCLI']
const thMissing=['OThreadCoAPSecureClient','OThreadCoAPSecureServerClass','OThreadDNSSDClass']
const thInts=['ot_device_role_t','otDeviceRole','otError','otJoinerState','otCommissionerState']
const thStructs=['ot_cmd_return_t','otExtAddress','otInstance','otMeshLocalPrefix']
const thErrors={NONE:0,FAILED:1,NO_BUFS:3,BUSY:5,INVALID_ARGS:7,SECURITY:8,INVALID_STATE:13,DETACHED:16,NOT_FOUND:23,ALREADY:24,RESPONSE_TIMEOUT:28}
const thConstants={OT_ROLE_DISABLED:0,OT_ROLE_DETACHED:1,OT_ROLE_CHILD:2,OT_ROLE_ROUTER:3,OT_ROLE_LEADER:4,OT_DEVICE_ROLE_DISABLED:0,OT_DEVICE_ROLE_DETACHED:1,OT_DEVICE_ROLE_CHILD:2,OT_DEVICE_ROLE_ROUTER:3,OT_DEVICE_ROLE_LEADER:4,
 OT_EXT_PAN_ID_SIZE:8,OT_NETWORK_KEY_SIZE:16,OT_EXT_ADDRESS_SIZE:8,OT_NETWORK_NAME_MAX_SIZE:16,OT_PANID_BROADCAST:0xffff,OT_DISCOVER_RUNNING:-1,OT_DISCOVER_FAILED:-2,OT_IN6ADDR_ANY:'::',IPv4:0,IPv6:6,
 OT_COMMISSIONER_STATE_DISABLED:0,OT_COMMISSIONER_STATE_PETITION:1,OT_COMMISSIONER_STATE_ACTIVE:2,...Object.fromEntries(Object.entries(thErrors).map(([k,v])=>['OT_ERROR_'+k,v])),
 OT_COAP_DEFAULT_PORT:5683,OT_COAP_MAX_PAYLOAD:512,OT_COAP_RESP_OK:205,OT_COAP_RESP_CREATED:201,OT_COAP_RESP_CHANGED:204,OT_COAP_RESP_DELETED:202,OT_COAP_RESP_BAD_REQUEST:400,OT_COAP_RESP_NOT_FOUND:404,OT_COAP_RESP_METHOD_NA:405,OT_COAP_RESP_INTERNAL_ERROR:500,
 OT_COAP_ERROR_TIMEOUT:-11,OT_COAP_ERROR_NO_RESPONSE:-12,OT_COAP_ERROR_NOT_ATTACHED:-13,OT_COAP_ERROR_NO_BUFS:-14,OT_COAP_ERROR_INVALID_ARGS:-15,OT_COAP_ERROR_INVALID_STATE:-18,
 OT_COAP_METHOD_GET:1,OT_COAP_METHOD_POST:2,OT_COAP_METHOD_PUT:4,OT_COAP_METHOD_DELETE:8,OT_COAP_REQ_GET:1,OT_COAP_REQ_POST:2,OT_COAP_REQ_PUT:3,OT_COAP_REQ_DELETE:4,OT_COAP_CONFIRMABLE:1,OT_COAP_NON_CONFIRMABLE:0,
 OT_COAP_FORMAT_TEXT:0,OT_COAP_FORMAT_LINK:40,OT_COAP_FORMAT_XML:41,OT_COAP_FORMAT_OCTET_STREAM:42,OT_COAP_FORMAT_JSON:50,OT_COAP_FORMAT_CBOR:60}
const thTexts=new Set('otGetStringDeviceRole getNetworkName getEui64 getVersionString path payloadString getString readString readStringUntil responseCodeToString errorToString networkNameStr extendedPanIdStr extAddressStr networkName'.split(' '))
const thIps=new Set('getMeshLocalEid getLeaderRloc getRloc getUnicastAddress getMulticastAddress remoteIP'.split(' '))
const thBools=new Set('waitForAttach hasActiveDataset subscribeMulticast unsubscribeMulticast isAttached isConfirmable isMulticast joinMulticastGroup leaveMulticastGroup on onNotFound serve setResourceValue sendNonBlocking isDiscoverInProgress isJoinable'.split(' '))
function thType(cls,op,args=[]){
 if(op==='getEui64'&&args.length)return cppTypes.bool
 if(op==='networkName'&&cls!=='OThreadScanClass')return cppTypes.string
 if(thTexts.has(op))return cppTypes.string
 if(thIps.has(op))return {k:'string',ip:true}
 if(op==='getAllUnicastAddresses'||op==='getAllMulticastAddresses')return {k:'arr',of:{k:'string',ip:true},list:true}
 if(['getNetworkKey','getExtendedPanId','getExtendedAddress'].includes(op))return {k:'ptr',of:{k:'int',bits:8,un:1}}
 if(op==='getCurrentDataSet')return {k:'net',cls:'DataSet'}
 if(op==='getResult')return {k:'net',cls:'OThreadNetworkInfo'}
 if(thBools.has(op)||op==='begin'&&cls==='OThreadCoAPServerClass')return cppTypes.bool
 return cppTypes.long
}
function thNew(cls,args){
 const port=+args.find(a=>typeof a==='number')||5683
 return {DataSet:()=>({data:thBlank()}),OThreadUDP:()=>({port:0,box:null,out:null,packet:null,reply:null}),OThreadCoAPServerClass:()=>({port,routes:new Map(),missing:null,open:false}),
  OThreadCoAPClient:()=>({timeout:5000,con:true,format:0,code:-12,body:[],ip:'0.0.0.0'}),OThreadScanClass:()=>({list:null,running:false,wait:0,channel:0}),OpenThreadCLI:()=>({timeout:1000,line:'',ready:false})}[cls]?.()||{}
}
const thPlain=v=>v?.get&&!v.net&&!v.$?v.get():v
const thBytes=(a,size)=>{a=thPlain(a);if(typeof a==='number')return [a&255];if(Array.isArray(a)){const n=size??((a.indexOf(0)+1||a.length+1)-1);return a.slice(0,n).map(x=>x&255)}const b=[...new TextEncoder().encode(netStr(a))];return size==null?b:b.slice(0,size)}
const thText=b=>{const s=String.fromCharCode(...b);try{return decodeURIComponent(escape(s))}catch{return s}}
const thKeyWord=s=>/^[0-9A-HJ-NPR-Y]{6,32}$/.test(s)

// ── Carte ──────────────────────────────────────────────────────────────
function thOf(vm){
 const node=airCheck(vm,'Thread'),h=thState(node)
 return {node,h,lan:lanOf(vm),t:netClock(vm)}
}
// Objet qui dort (SED) : radio éteinte entre deux questions au relais. Fonctions C d'OpenThread, comme dans ses exemples.
const thConfigs=()=>[['otLinkModeConfig',{name:'otLinkModeConfig',fields:['mRxOnWhenIdle','mDeviceType','mNetworkData'].map(name=>({name,type:{k:'int',bits:8,un:1,bool:true}})),methods:new Map(),ctors:[]}]]
const thMode=h=>h.mode??={rx:1,full:1,data:1}
// Sans rythme choisi, OpenThread interroge 4 s avant la fin du délai de l'enfant : 240 s, moins 4.
function thPoll(node,t){
 const h=node.th,m=thMode(h);node.sleepy=!m.rx
 node.poll=m.rx?null:{from:t,every:h.poll||Math.max(10,((h.childTime??240)-4)*1000)}
}
Object.assign(sleepNames,{
 otLinkSetPollPeriod:['int',(vm,_,ms)=>{const {node,h,t}=thOf(vm);if(ms>0&&ms<10)return thErrors.INVALID_ARGS;h.poll=Math.min(+ms,0x3FFFFFF);thPoll(node,t);return 0}],
 otLinkGetPollPeriod:['ulong',vm=>{const {node,h}=thOf(vm);return node.poll?.every??h.poll??0}],
 otThreadSetChildTimeout:['void',(vm,_,s)=>{const {node,h,t}=thOf(vm);h.childTime=+s;thPoll(node,t)}],
 otThreadGetChildTimeout:['ulong',vm=>thOf(vm).h.childTime??240],
 otLinkSetRxOnWhenIdle:['int',(vm,_,on)=>{const {node,h,t}=thOf(vm);if(on||!thMode(h).full){h.mode.rx=+!!on;thPoll(node,t);return 0}node.notes.add('Un appareil complet (FTD) garde sa radio allumée. Choisis d’abord un objet simple : otThreadSetLinkMode() avec mDeviceType = false.');return thErrors.INVALID_STATE}],
 otThreadGetLinkMode:[{k:'obj',name:'otLinkModeConfig'},vm=>{const m=thMode(thOf(vm).h);return {$:'otLinkModeConfig',mRxOnWhenIdle:m.rx,mDeviceType:m.full,mNetworkData:m.data}}],
 otThreadSetLinkMode:['int',(vm,_,c)=>{
  const {node,h,t}=thOf(vm);if(!c.mRxOnWhenIdle&&c.mDeviceType)return thErrors.INVALID_ARGS
  h.mode={rx:+!!c.mRxOnWhenIdle,full:+!!c.mDeviceType,data:+!!c.mNetworkData};thPoll(node,t);return 0
 }]
})
function thUse(vm,op){
 const c=thOf(vm)
 if(!c.h.up)c.node.notes.add(op+' ne fait rien : appelle d’abord OThread.begin().')
 return c
}
const thFields={setChannel:'channel',setPanId:'pan',setExtendedPanId:'ext',setNetworkKey:'key',setNetworkName:'name'}
const thSet=(data,op,a)=>{const k=thFields[op];data[k]=k==='name'?netStr(a).slice(0,16):k==='ext'?thBytes(a,8):k==='key'?thBytes(a,16):+a;if(k==='channel'&&!(data.channel>=11&&data.channel<=26))throw Error('Les canaux Thread vont de 11 à 26.');if(k==='key'&&data.key.length!==16)throw Error('La clé du réseau compte 16 octets.');if(k==='ext'&&data.ext.length!==8)throw Error('L’identifiant étendu compte 8 octets.')}
const thGet=(data,op)=>({getNetworkName:data.name,getExtendedPanId:data.ext,getNetworkKey:data.key,getChannel:data.channel,getPanId:data.pan})[op]

function* thMethod(vm,o,op,args,ts){
 const s=o.s,run={OpenThread:thCore,DataSet:thData,OThreadUDP:thUdpCall,OThreadCoAP:thCoapWords,OThreadCoAPServerClass:thServer,OThreadCoAPClient:thClient,OThreadCoAPRequest:thRequest,OThreadCoAPResponse:thResponse,OThreadScanClass:thScanCall,OThreadNetworkInfo:thInfoCall,OpenThreadCLI:thCliCall}[o.cls]
 const r=yield* run(vm,s,op,args,o)
 if(r===undefined)throw Error((o.cls==='OpenThread'?'OThread':o.cls)+'.'+op+'() n’est pas imitée par le studio.')
 return r
}
function* thCore(vm,s,op,args){
 const c=/^(?:begin|otGet)/.test(op)?thOf(vm):thUse(vm,'OThread.'+op+'()'),{node,h,lan,t}=c,[a,b]=args,data=h.data||h.hint
 switch(op){
  case 'begin':
   if(node.zb?.started)throw Error('Zigbee et Thread se partagent la même radio. Ce programme lance déjà Zigbee : choisis l’un des deux.')
   if(h.up)return 0
   h.up=true;yield* netSleep(vm,60)
   if(a==null||a){h.data??=thFactory();h.iface=true;thStart(lan,node,netClock(vm))}
   return 0
  case 'end':thOff(lan,node,t);return 0
  case 'start':
   if(!h.up)return 0
   if(!h.iface)node.notes.add('OThread.start() est refusé : appelle d’abord OThread.networkInterfaceUp().')
   else{if(!h.data)node.notes.add('Aucun réglage de réseau : appelle commitDataSet() avant start(), ou OThread.begin() sans « false ».');thStart(lan,node,t)}
   return 0
  case 'stop':thStop(lan,node,t);return 0
  case 'networkInterfaceUp':h.iface=h.up;return 0
  case 'networkInterfaceDown':thStop(lan,node,t);h.iface=false;return 0
  case 'commitDataSet':{const d=thPlain(a)?.s?.data;if(!d)throw Error('commitDataSet() attend un objet DataSet.');if(h.up)thCommit(lan,node,d,t);return 0}
  case 'hasActiveDataset':return +!!h.data
  case 'getCurrentDataSet':return new NetObject('DataSet',{data:thCopy(h.data||thBlank())})
  case 'waitForAttach':airBusy(vm,op,'Thread');return +!!(yield* netUntil(vm,()=>thAttached(node),t+(+a||0)))
  case 'otGetDeviceRole':return h.role
  case 'otGetStringDeviceRole':return thRoles[h.role]
  case 'otPrintNetworkInformation':{
   const d=h.data||thBlank(),text=['Role: '+thRoles[h.role],'RLOC16: '+airHex(h.short??0xfffe),'Network Name: '+d.name,'Channel: '+d.channel,'PAN ID: '+airHex(d.pan),'Extended PAN ID: '+thHex(d.ext),'Network Key: '+thHex(d.key)].map(x=>x+'\r\n').join('')
   vm.call('Serial.print',[text]);return 0
  }
  case 'setChannel':case 'setPanId':case 'setExtendedPanId':case 'setNetworkKey':case 'setNetworkName':
   if(!h.up||h.on)return thErrors.INVALID_STATE
   thSet(h.data||(h.hint??=thBlank()),op,a);return 0
  case 'getChannel':return data?.channel||11
  case 'getPanId':return data?.pan??0xffff
  case 'getNetworkName':case 'getExtendedPanId':case 'getNetworkKey':return thGet(data||thBlank(),op)
  case 'getEui64':if(a==null)return thHex(node.eui);{const buf=thPlain(a);node.eui.forEach((x,k)=>{buf[k]=x})}return 1
  case 'getExtendedAddress':return [...node.eui]
  case 'getThreadVersion':return 4
  case 'getVersionString':return 'OPENTHREAD (imité par le studio)'
  case 'getTxPower':return 20
  case 'getMeshLocalEid':return h.iface?ip6Text(thEid(node)):'0.0.0.0'
  case 'getRloc':return thAttached(node)?ip6Text(thRloc(node)):'0.0.0.0'
  case 'getLeaderRloc':return thAttached(node)?ip6Text(thRloc(node,h.net.leader.th.short??0xfc00)):'0.0.0.0'
  case 'getRloc16':return h.short??0xfffe
  case 'getUnicastAddressCount':return thUnicast(node).length
  case 'getAllUnicastAddresses':return thUnicast(node).map(ip6Text)
  case 'getUnicastAddress':return thUnicast(node).map(ip6Text)[+a]||'0.0.0.0'
  case 'getMulticastAddressCount':return thMulticast(node).length
  case 'getAllMulticastAddresses':return thMulticast(node)
  case 'getMulticastAddress':return thMulticast(node)[+a]||'0.0.0.0'
  case 'subscribeMulticast':return +thJoin(node,a)
  case 'unsubscribeMulticast':return +h.subs.delete(ip6Clean(netStr(a)))
  case 'clearUnicastAddressCache':case 'clearMulticastAddressCache':case 'clearAllAddressCache':case 'getInstance':case 'isAttachedToExternalStack':return 0
  case 'startCommissioner':
   if(!thAttached(node))return thErrors.INVALID_STATE
   airBusy(vm,op,'Thread');yield* netSleep(vm,320);h.comm=true;h.net.open=Infinity;thLog(lan,netClock(vm),node,'Accueil ouvert',{status:'nouveaux appareils acceptés avec un code'});return 0
  case 'getCommissionerState':return h.comm&&h.net?2:0
  case 'addJoiner':{const code=netStr(a);if(!h.comm||!h.net)return thErrors.INVALID_STATE;if(!thKeyWord(code))return thErrors.INVALID_ARGS;h.net.joiners.push({code,until:t+(+b||120)*1000});return 0}
  case 'stopCommissioner':h.comm=false;if(h.net){h.net.open=0;h.net.joiners=[]}return 0
  case 'getJoinerState':return +!!h.joining
  case 'stopJoiner':h.joining=false;return 0
  case 'startJoiner':return yield* thJoiner(vm,node,netStr(a),+b||30000)
 }
}
function thCommit(lan,node,data,t){
 const h=node.th,on=h.on;h.data=thCopy(data);if(!h.data.name)h.data.name='OpenThread'
 // Changer de réglages en route fait quitter le réseau, puis rejoindre le nouveau.
 if(on){thStop(lan,node,t);thStart(lan,node,t)}
}
function thJoin(node,ip){const g=ip6Parse(netStr(ip));if(!g||g[0]>>8!==0xff)return false;node.th.subs.add(ip6Text(g));return true}
// Un appareil neuf donne son code à un appareil d'accueil, qui lui envoie les réglages du réseau.
function* thJoiner(vm,node,code,limit){
 const h=node.th,lan=lanOf(vm),t=netClock(vm)
 if(!thKeyWord(code)){node.notes.add('Le code d’accueil compte 6 à 32 caractères : chiffres et majuscules, sans I, O, Q ni Z.');return thErrors.INVALID_ARGS}
 if(!h.up||!h.iface||h.on)return thErrors.INVALID_STATE
 airBusy(vm,'startJoiner','Thread');h.joining=true
 let list=null;const channel=(h.data||h.hint)?.channel;thDiscover(lan,node,channel?1<<channel:0x07fff800,t,(u,l)=>{list=l})
 yield* netUntil(vm,()=>list,t+limit)
 const open=(list||[]).filter(x=>x.join),net=open.find(x=>x.net.joiners.some(j=>j.code===code&&netClock(vm)<j.until))?.net
 yield* netSleep(vm,Math.min(open.length?2600:200,Math.max(0,t+limit-netClock(vm))));h.joining=false
 if(!net){thLog(lan,netClock(vm),node,'Accueil',{error:open.length?'code refusé':'aucun réseau n’accueille à portée'});return open.length?thErrors.SECURITY:thErrors.NOT_FOUND}
 h.data=thCopy(net.data);thLog(lan,netClock(vm),node,'Accueil',{dest:airWho(net.leader),status:'réglages du réseau reçus',ms:netClock(vm)-t});return 0
}
function* thData(vm,s,op,args){
 if(op==='clear'){s.data=thBlank();return 0}
 if(op==='initNew'){const {node,h,lan}=thOf(vm);if(!h.up){node.notes.add('dataset.initNew() ne fait rien avant OThread.begin().');return 0}s.data=thDataset(lan,node);return 0}
 if(thFields[op]){thSet(s.data,op,args[0]);return 0}
 if(/^get/.test(op))return thGet(s.data,op)
}

// ── UDP ────────────────────────────────────────────────────────────────
function* thUdpCall(vm,s,op,args){
 const {node,h,lan,t}=thUse(vm,'OThreadUDP.'+op+'()'),[a,b]=args
 switch(op){
  case 'begin':case 'beginMulticast':{
   const port=typeof a==='number'?a:+b;if(!h.up||!h.iface)return 0
   if(h.udp.has(port)){node.notes.add('Le port UDP '+port+' est déjà ouvert.');return 0}
   if(op==='beginMulticast'&&!thJoin(node,a))return 0
   s.port=port;s.box={queue:[]};h.udp.set(port,s.box);return 1
  }
  case 'beginPacket':{const ip=ip6Clean(netStr(a));if(!ip||!thAttached(node)){s.out=null;return 0}s.out={ip,port:+b,bytes:[]};return 1}
  case 'write':case 'print':{if(!s.out)return 0;const x=thBytes(a,b==null?undefined:+b);s.out.bytes.push(...x);return x.length}
  case 'endPacket':{const p=s.out;s.out=null;if(!p)return 0;if(p.bytes.length>thMax){node.notes.add('Message UDP trop long : 512 octets au plus.');return 0}s.from??=s.port||airDraw(lan,'udp|'+node.owner,49152,65000);thUdp(lan,node,p.ip,p.port,s.from,p.bytes,t);return 1}
  case 'parsePacket':{const q=s.box?.queue;s.packet=q?.length&&q[0].t<=t?q.shift():null;if(!s.packet)return 0;s.reply=s.packet;return s.packet.bytes.length}
  case 'available':return s.packet?.bytes.length||0
  case 'peek':return s.packet?.bytes[0]??-1
  case 'read':case 'readBytes':{
   const p=s.packet,buf=thPlain(a);if(!Array.isArray(buf))return p?.bytes.length?p.bytes.shift():-1
   if(!p)return 0
   const x=p.bytes.splice(0,Math.min(buf.length,b??buf.length));x.forEach((v,i)=>{buf[i]=v});return x.length
  }
  case 'readString':{const x=thText(s.packet?.bytes||[]);if(s.packet)s.packet.bytes=[];return x}
  case 'remoteIP':return s.reply?.ip||'0.0.0.0'
  case 'remotePort':return s.reply?.port||0
  case 'flush':s.packet=null;return 0
  case 'stop':h.udp.delete(s.port);s.box=null;s.port=0;return 0
  case 'setTimeout':return 0
 }
}

// ── CoAP ───────────────────────────────────────────────────────────────
const thPath=p=>netStr(p).replace(/^\/+/,'')
function* thCoapWords(vm,s,op,[a]){
 if(op==='isAttached')return +thAttached(thOf(vm).node)
 if(op==='secureApiEnabled')return 0
 if(op==='responseCodeToString')return {201:'2.01 Created',202:'2.02 Deleted',204:'2.04 Changed',205:'2.05 Content',400:'4.00 Bad Request',404:'4.04 Not Found',405:'4.05 Method Not Allowed',500:'5.00 Internal Server Error'}[a]||'unknown'
 if(op==='errorToString')return {'-11':'timeout','-12':'no response','-13':'not attached','-14':'no bufs','-15':'invalid args','-16':'not connected','-17':'tls failed','-18':'invalid state'}[a]||'unknown'
}
function* thServer(vm,s,op,args){
 const {node,h,lan}=thUse(vm,'OThreadCoAPServer.'+op+'()'),[a,b,c,d]=args
 switch(op){
  case 'begin':if(!h.up)return 0;s.open=true;h.coap=(q,t,answer)=>thServe(vm,s,node,q,t,answer);return 1
  case 'stop':s.open=false;h.coap=null;return 0
  case 'on':{const path=thPath(a);if(!path||s.routes.size>=4&&!s.routes.has(path)){node.notes.add('Quatre ressources CoAP au plus, chacune avec un nom.');return 0}s.routes.set(path,{mask:+b,fn:c?String(c):'',ctx:d??0});return 1}
  case 'onNotFound':s.missing=a?{fn:String(a),ctx:b??0}:null;return 1
  case 'serve':{const path=thPath(a);if(!path||!b?.set){node.notes.add('serve() attend un nom et l’adresse d’un String : serve("etat", &etat).');return 0}s.routes.set(path,{mask:5,value:b,shot:netStr(b.get())});return 1}
  case 'setResourceValue':{const r=s.routes.get(thPath(a));if(!r?.value)return 0;r.shot=netStr(b);r.value.set(r.shot);return 1}
  case 'joinMulticastGroup':return +thJoin(node,a)
  case 'leaveMulticastGroup':return +h.subs.delete(ip6Clean(netStr(a)))
 }
}
function thServe(vm,s,node,q,t,answer){
 const r=s.routes.get(q.path),plain=text=>[...new TextEncoder().encode(text)],bit=1<<q.method-1
 if(r&&!(r.mask&bit))return answer(t+2,{code:405})
 if(r?.value){
  if(q.group)return
  if(q.method===1)return answer(t+2,{code:205,payload:plain(r.shot)})
  airTell(node,t,()=>{r.shot=thText(q.payload);r.value.set(r.shot)});return answer(t+3,{code:204,payload:q.payload})
 }
 const h=r||s.missing;if(!h?.fn)return answer(t+2,{code:r?500:404})
 airTell(node,t,()=>{
  const reply={code:205,payload:[],format:0,sent:false},send=()=>{if(reply.sent)return;reply.sent=true;answer(Math.max(t,netClock(vm))+1.5,{...reply})};reply.go=send
  airCall(vm,h.fn,[new NetObject('OThreadCoAPRequest',q),new NetObject('OThreadCoAPResponse',reply),h.ctx])
  if(!r&&!reply.sent)reply.code=404
  if(!reply.sent&&!q.group&&(q.con||q.method===1))send()
 })
}
function* thRequest(vm,s,op,[a,b]){
 switch(op){
  case 'path':return s.path
  case 'method':return s.method
  case 'remoteIP':return s.ip
  case 'remotePort':return s.port
  case 'payloadLength':return s.payload.length
  case 'payloadString':return thText(s.payload)
  case 'readPayload':return thFill(a,s.payload,b)
  case 'isConfirmable':return +!!s.con
  case 'isMulticast':return +!!s.group
 }
}
const thFill=(buf,bytes,size)=>{buf=thPlain(buf);const x=bytes.slice(0,Math.min(buf.length,size??buf.length));x.forEach((v,i)=>{buf[i]=v});return x.length}
function* thResponse(vm,s,op,[a,b]){
 switch(op){
  case 'setCode':s.code=+a;return 0
  case 'setPayload':s.payload=thBytes(a,b);return 0
  case 'setContentFormat':s.format=+a;return 0
  case 'setLocation':case 'setMaxAge':return 0
  case 'send':s.go();return 0
 }
}
function* thClient(vm,s,op,args){
 const {node,h,lan,t}=thOf(vm),[a,b,c,d]=args
 const post=function*(ip,method,path,payload,wait){
  if(!thAttached(node))return -13
  const to=ip6Clean(netStr(ip));if(!to||!path)return -15
  if(payload.length>thMax)return -15
  s.body=[];let got=null;const group=ip6Parse(to)[0]>>8===0xff
  thCoap(lan,node,to,{method,path:thPath(path),payload,con:s.con&&!group,format:s.format},t,(u,r)=>{got??=r})
  if(!wait)return 1
  airBusy(vm,'La demande CoAP','Thread')
  yield* netUntil(vm,()=>got,t+s.timeout);if(!got)return -11
  s.body=got.payload||[];s.ip=got.ip;return got.code
 }
 switch(op){
  case 'setTimeout':s.timeout=+a;return 0
  case 'setConfirmable':s.con=!!a;return 0
  case 'setContentFormat':s.format=+a;return 0
  case 'setPort':if(+a!==5683)node.notes.add('Le studio porte CoAP sur le port 5683 seulement.');return 0
  case 'useDefaultCoapRetransmit':return 0
  case 'GET':case 'DELETE':return s.code=yield* post(a,op==='GET'?1:4,b,[],true)
  case 'PUT':case 'POST':return s.code=yield* post(a,op==='PUT'?3:2,b,thBytes(c??'',d),true)
  case 'sendNonBlocking':return +((yield* post(a,+b,c,d==null?[]:thBytes(d,args[4]),false))>0)
  case 'responseCode':return s.code
  case 'payloadLength':return s.body.length
  case 'getString':return thText(s.body)
  case 'readPayload':return thFill(a,s.body,b)
  case 'remoteIP':return s.ip
 }
}

// ── Recherche de réseaux ───────────────────────────────────────────────
function thInfo(x){
 const d=x.net.data,s={networkName:d.name,extendedPanId:[...d.ext],panId:d.pan,extAddress:[...x.node.eui],channel:d.channel,rssi:x.rssi,lqi:airLqi(x.rssi),threadVersion:4,joinable:+x.join,nativeCommissioner:0}
 const o=new NetObject('OThreadNetworkInfo',s);for(const k in s)Object.defineProperty(o,k,{value:s[k]});return o
}
function* thInfoCall(vm,s,op){
 if(op==='networkNameStr')return s.networkName
 if(op==='extendedPanIdStr')return thHex(s.extendedPanId)
 if(op==='extAddressStr')return thHex(s.extAddress)
}
function* thScanCall(vm,s,op,args){
 const {node,h,lan,t}=thUse(vm,'OThreadScan.'+op+'()'),[a]=args,row=s.list?.[+a]?.s
 switch(op){
  case 'setScanTimeout':s.wait=+a;return 0
  case 'setChannel':s.channel=+a;return 0
  case 'setDiscoverFilters':return 0
  case 'onResult':s.each=a?{fn:String(a),ctx:args[1]??0}:null;return 0
  case 'onComplete':s.end=a?{fn:String(a),ctx:args[1]??0}:null;return 0
  case 'discoverNetworks':{
   if(!h.up||!h.iface){node.notes.add('La recherche demande OThread.networkInterfaceUp().');return -2}
   if(s.running)return -1
   s.running=true;s.list=null
   thDiscover(lan,node,s.channel?1<<s.channel:0x07fff800,t,(u,list)=>{s.running=false;s.list=list.map(thInfo);if(s.each)for(const i of s.list)airTell(node,u,()=>airCall(vm,s.each.fn,[i,s.each.ctx]));if(s.end)airTell(node,u,()=>airCall(vm,s.end.fn,[s.list.length,0,s.end.ctx]))})
   if(a)return -1
   airBusy(vm,op,'Thread');yield* netUntil(vm,()=>!s.running,t+(s.wait||60000));return s.list?.length??-2
  }
  case 'scanComplete':lan.run(t);return s.running?-1:s.list?s.list.length:-2
  case 'scanDelete':s.list=null;return 0
  case 'isDiscoverInProgress':return +s.running
  case 'getResultCount':return s.list?.length||0
  case 'getResult':{const o=s.list?.[+a];if(!o)throw Error('OThreadScan.getResult('+a+') : ce résultat n’existe pas.');if(args[1]?.set){args[1].set(o);return 1}return o}
  case 'networkName':return row?.networkName||''
  case 'extendedPanIdStr':return row?thHex(row.extendedPanId):''
  case 'extAddressStr':return row?thHex(row.extAddress):''
  case 'panId':case 'channel':case 'rssi':case 'lqi':case 'threadVersion':return row?.[op]||0
  case 'isJoinable':return row?.joinable||0
  case 'isNativeCommissioner':return 0
 }
}

// ── Ligne de commande d'OpenThread ─────────────────────────────────────
// Rend les lignes de la réponse. La dernière est « Done » ou « Error n: Nom ».
function thCommand(vm,text){
 const {node,h,lan,t}=thOf(vm),w=text.trim().split(/\s+/),[a,b,c,...rest]=w,ok=(...l)=>[...l,'Done'],no=(n,name)=>['Error '+n+': '+name],bad=no(7,'InvalidArgs'),state=no(13,'InvalidState')
 const say=(line,u)=>{if(h.cli)h.cli.rows.push({t:u,text:line+'\r\n'})},long=ip=>ip6Long(ip6Parse(ip)),data=h.data||thBlank()
 const num=x=>/^(?:0x[\da-f]+|\d+)$/i.test(x)?Number(x):null,hex=n=>x=>new RegExp('^[\\da-f]{'+n*2+'}$','i').test(x)?x.match(/../g).map(y=>parseInt(y,16)):null
 const fields={channel:['setChannel','getChannel',String,num],panid:['setPanId','getPanId',v=>airHex(v),num],networkname:['setNetworkName','getNetworkName',String,x=>x],networkkey:['setNetworkKey','getNetworkKey',thHex,hex(16)],extpanid:['setExtendedPanId','getExtendedPanId',thHex,hex(8)]}
 const show=d=>[...d.stamp?['Active Timestamp: 1']:[],...d.channel?['Channel: '+d.channel]:[],...d.ext.some(Boolean)?['Ext PAN ID: '+thHex(d.ext)]:[],...d.key.some(Boolean)?['Network Key: '+thHex(d.key)]:[],...d.name?['Network Name: '+d.name]:[],...d.pan!==0xffff?['PAN ID: '+airHex(d.pan)]:[]]
 const one=f=>{const [set,get,out,read]=fields[f],inside=a==='dataset',value=w.slice(inside?2:1).join(' ');if(!value)return ok(out(thGet(inside?h.draft||thBlank():data,get)));const v=read(value);if(v===null)return bad;if(!inside&&h.on)return state;try{thSet(inside?h.draft??=thBlank():h.data??=thBlank(),set,v)}catch{return bad}return ok()}
 switch(a){
  case '':case undefined:return []
  case 'help':return ok('channel','coap','dataset','eui64','extpanid','ifconfig','ipaddr','ipmaddr','networkkey','networkname','panid','ping','rloc16','state','thread','udp','version')
  case 'version':return ok('OPENTHREAD (imité par le studio)')
  case 'state':return ok(thRoles[h.role].toLowerCase())
  case 'eui64':return ok(thHex(node.eui))
  case 'rloc16':return ok((h.short??0xfffe).toString(16).padStart(4,'0'))
  case 'ifconfig':if(!b)return ok(h.iface?'up':'down');if(b==='up'){h.iface=true;return ok()}if(b==='down'){if(h.on)return state;h.iface=false;return ok()}return bad
  case 'thread':if(b==='start'){if(!h.iface)return state;thStart(lan,node,t);return ok()}if(b==='stop'){thStop(lan,node,t);return ok()}return bad
  case 'channel':case 'panid':case 'networkname':case 'networkkey':case 'extpanid':return one(a)
  case 'dataset':
   if(!b)return ok(...show(h.draft||thBlank()))
   if(b==='clear'){h.draft=thBlank();return ok()}
   if(b==='init'){if(c==='new'){h.draft=thDataset(lan,node);return ok()}if(c==='active'){h.draft=thCopy(data);return ok()}return bad}
   if(b==='active')return h.data?ok(...show(h.data)):no(23,'NotFound')
   if(b==='commit'){if(c!=='active')return bad;thCommit(lan,node,h.draft||thBlank(),t);return ok()}
   return fields[b]?one(b):no(35,'InvalidCommand')
  case 'ipaddr':return b==='mleid'?ok(ip6Long(thEid(node))):b==='rloc'?thAttached(node)?ok(ip6Long(thRloc(node))):ok():b==='linklocal'?ok(ip6Long(thLink(node))):b?bad:ok(...thUnicast(node).map(ip6Long))
  case 'ipmaddr':return !b?ok(...thMulticast(node).map(long)):b==='add'?thJoin(node,c)?ok():bad:b==='del'?h.subs.delete(ip6Clean(c||''))?ok():no(23,'NotFound'):bad
  case 'ping':{
   const ip=ip6Clean(b||'');if(!ip)return bad;if(!thAttached(node))return no(4,'NoRoute')
   let back=0;thSend(lan,node,ip,8,t,(n,u)=>thSend(lan,n,thSource(node,ip),8,u,(m,v)=>{back++;say('16 bytes from '+ip6Long(thEid(n))+': icmp_seq=1 hlim=64 time='+Math.round(v-t)+'ms',v)}))
   lan.at(t+1000,u=>{say('1 packets transmitted, '+back+' packets received. Packet loss = '+(back?'0.0':'100.0')+'%.',u);say('Done',u)});return null
  }
  case 'coap':return thCliCoap(vm,w,{ok,bad,state,no,say})
  case 'udp':{
   const port=num(rest[0]??c??'')
   if(b==='open'){h.cliUdp={queue:[]};return ok()}
   if(!h.cliUdp)return state
   if(b==='bind'){if(!port)return bad;h.udp.set(port,h.cliUdp);h.cliPort=port;h.cliUdp.wake=u=>{const m=h.cliUdp.queue.shift();say(m.bytes.length+' bytes from '+long(m.ip)+' '+m.port+' '+thText(m.bytes),u)};return ok()}
   if(b==='send'){const ip=ip6Clean(c||''),to=num(rest[0]||'');if(!ip||!to)return bad;if(!thAttached(node))return state;thUdp(lan,node,ip,to,h.cliPort||49152,[...new TextEncoder().encode(rest.slice(1).join(' '))],t);return ok()}
   if(b==='close'){h.udp.delete(h.cliPort);h.cliUdp=null;return ok()}
   return bad
  }
 }
 return no(35,'InvalidCommand')
}
function thCliCoap(vm,[,b,c,d,...rest],{ok,bad,state,no,say}){
 const {node,h,lan,t}=thOf(vm),box=h.cliCoap??={name:'test-resource',value:'0'},hex=b=>b?.length?' with payload: '+thHex(b):''
 switch(b){
  case 'start':
   h.coap=(q,u,answer)=>{
    if(q.path!==box.name)return answer(u+2,{code:404})
    say('coap request from '+ip6Long(ip6Parse(q.ip))+' '+thMethods[q.method]+hex(q.payload),u)
    if(q.con||q.method===1){answer(u+2,{code:q.method===1?205:204,payload:q.method===1?[...new TextEncoder().encode(box.value)]:[]});say('coap response sent',u+2)}
   };return ok()
  case 'stop':h.coap=null;return ok()
  case 'resource':if(!c)return ok(box.name);box.name=c;return ok()
  case 'set':if(!c)return ok(box.value);box.value=[c,d,...rest].filter(Boolean).join(' ');return ok()
  case 'get':case 'put':case 'post':case 'delete':{
   const ip=ip6Clean(c||'');if(!ip||!d)return bad;if(!thAttached(node))return state
   const con=rest[0]==='con',body=/^(?:con|non-con)$/.test(rest[0]||'')?rest.slice(1):rest
   let seen=false;thCoap(lan,node,ip,{method:{get:1,post:2,put:3,delete:4}[b],path:thPath(d),payload:[...new TextEncoder().encode(body.join(' '))],con},t,(u,r)=>{seen=true;say('coap response from '+ip6Long(ip6Parse(r.ip))+hex(r.payload),u)})
   if(con||b==='get')lan.at(t+93000,u=>{if(!seen)say('coap receive response error 28: ResponseTimeout',u)});return ok()
  }
 }
 return no(35,'InvalidCommand')
}
const thCliOpen=(vm,s)=>{const {node,h,t}=thOf(vm);if(!h.cli)node.notes.add('Appelle OThreadCLI.begin() après OThread.begin().');return h.cli}
const thCliText=(cli,t)=>cli.rows.filter(r=>r.t<=t).map(r=>r.text).join('').slice(cli.off)
function thCliTake(cli,t,count){cli.off+=count;while(cli.rows.length&&cli.rows[0].t<=t&&cli.off>=cli.rows[0].text.length)cli.off-=cli.rows.shift().text.length}
function thCliSend(vm,cli,text){
 cli.line+=text
 for(let k;(k=cli.line.search(/[\r\n]/))>=0;){
  const line=cli.line.slice(0,k);cli.line=cli.line.slice(k+1);if(!line.trim())continue
  const t=netClock(vm);for(const row of thCommand(vm,line)||[])cli.rows.push({t:t+1,text:row+'\r\n'})
 }
}
function* thCliCall(vm,s,op,args){
 const {node,h,lan,t}=thOf(vm),[a,b,c]=args
 if(op==='begin'){if(!h.up){node.notes.add('OThreadCLI.begin() demande OThread.begin() avant.');return 0}h.cli??={rows:[],off:0,line:''};return 0}
 if(op==='setTimeout'){s.timeout=+a;return 0}
 if(['setTxBufferSize','setRxBufferSize','setPrompt','setEchoBack','setStream','flush'].includes(op))return 0
 const cli=thCliOpen(vm,s);if(!cli)return op==='read'||op==='peek'?-1:0
 lan.run(t);cli.rows.sort((x,y)=>x.t-y.t)
 const until=function*(end){let text='';yield* netUntil(vm,u=>{cli.rows.sort((x,y)=>x.t-y.t);text=thCliText(cli,u);return end(text)},t+s.timeout);return text}
 switch(op){
  case 'end':h.cli=null;return 0
  case 'print':thCliSend(vm,cli,netStr(a));return netStr(a).length
  case 'write':{const x=thText(thBytes(a,b));thCliSend(vm,cli,x);return x.length}
  case 'available':return thCliText(cli,t).length
  case 'peek':return thCliText(cli,t).charCodeAt(0)||-1
  case 'read':{const x=thCliText(cli,t);if(!x)return -1;thCliTake(cli,t,1);return x.charCodeAt(0)}
  case 'readBytesUntil':case 'readStringUntil':{
   const stop=typeof a==='number'?String.fromCharCode(a):netStr(a),size=op==='readStringUntil'?Infinity:Math.min(thPlain(b).length,c??Infinity),text=yield* until(x=>x.includes(stop)||x.length>=size),k=text.indexOf(stop),got=(k<0?text:text.slice(0,k)).slice(0,size)
   thCliTake(cli,netClock(vm),got.length+(k>=0&&got.length===k?1:0));if(op==='readStringUntil')return got
   const buf=thPlain(b);[...got].forEach((x,i)=>{buf[i]=x.charCodeAt(0)});return got.length
  }
  case 'readString':{const text=yield* until(()=>false);thCliTake(cli,netClock(vm),text.length);return text}
  case 'onReceive':cli.fn=a?String(a):null;if(cli.fn)node.notes.add('OThreadCLI.onReceive() n’est pas imitée : lis avec available() dans loop().');return 0
  case 'startConsole':case 'stopConsole':cli.console=op==='startConsole';return 0
 }
}
// otExecCommand(), otGetRespCmd() et otPrintRespCLI() : une commande, puis sa réponse entière.
const thHelpers=new Set(['otExecCommand','otGetRespCmd','otPrintRespCLI'])
function* thHelper(vm,name,args){
 const {node,h}=thOf(vm);if(!h.cli){node.notes.add(name+'() demande OThreadCLI.begin().');return 0}
 const cmd=netStr(args[0])+(name==='otExecCommand'&&args[1]?' '+netStr(args[1]):''),rows=[];yield* netSleep(vm,2)
 let out=thCommand(vm,cmd);h.cli.rows=[];h.cli.off=0
 if(out===null){yield* netUntil(vm,()=>h.cli.rows.some(r=>/^Done/.test(r.text)),netClock(vm)+5000);out=h.cli.rows.splice(0).map(r=>r.text.trim())}
 const end=out.at(-1)||'',good=end==='Done',body=out.slice(0,-1)
 if(name==='otExecCommand'){const m=end.match(/^Error (\d+): (.*)/);args[2]?.set?.({errorCode:good?0:+m?.[1]||-1,errorMessage:good?'Done':m?.[2]||end})}
 if(name==='otGetRespCmd'&&good){const buf=thPlain(args[1]),text=body.map(x=>x+'\r\n').join('');if(Array.isArray(buf)){const x=thBytes(text,Math.min(buf.length,args[2]||buf.length)-1);buf.fill(0);x.forEach((v,i)=>{buf[i]=v})}}
 if(name==='otPrintRespCLI'&&body.length)vm.call('Serial.print',[body.map(x=>x+'\r\n').join('')])
 return +good
}

// ── Tables communes, lues par net-arduino.js ───────────────────────────
const airClasses=[...zbClasses,...thClasses],airMissing=new Set([...zbMissing,...thMissing])
const airInts=[...zbInts,...thInts],airStructs=[...zbStructs,...thStructs],airConstants={...zbConstants,...thConstants}
const airIs=cls=>airClasses.includes(cls)
const airType=(cls,op,args)=>zbClasses.includes(cls)?zbType(cls,op):thType(cls,op,args)
const airNew=(cls,args)=>zbClasses.includes(cls)?zbNew(cls,args):thNew(cls,args)
const airMethod=(vm,o,op,args,ts)=>zbClasses.includes(o.cls)?zbMethod(vm,o,op,args,ts):thMethod(vm,o,op,args,ts)
