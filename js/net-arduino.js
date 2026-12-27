// Bibliothèques réseau d'Arduino (points 71 à 80), sur le réseau simulé de net.js :
// WiFi, WiFiClient, WiFiServer, WiFiUDP, HTTPClient, WebServer, PubSubClient (MQTT), ESPmDNS et ESP-NOW.
// Chaque fonction est un générateur : un « yield » laisse avancer le temps, les autres cartes et le montage.

const netClasses=new Set(['WiFiClient','WiFiClientSecure','WiFiServer','WiFiUDP','HTTPClient','WebServer','PubSubClient','NTPClient','WebSocketsClient','WebSocketsServer','MFRC522','Servo','ESP32PWM','HardwareSerial','SoftwareSerial','WiFiMulti',...fsClasses,...panelClasses,...tftClasses,...asyncClasses,...bleClasses,...airClasses,...airMissing])
const netAlias={...fsAlias,...tftAlias,ESP8266WiFiMulti:'WiFiMulti',NetworkClient:'WiFiClient',NetworkClientSecure:'WiFiClientSecure',NetworkServer:'WiFiServer',NetworkUDP:'WiFiUDP',Stream:'HardwareSerial',Print:'HardwareSerial',EspSoftwareSerial:'SoftwareSerial',AsyncResponseStream:'AsyncWebServerResponse',AsyncBasicResponse:'AsyncWebServerResponse',AsyncClient:'WiFiClient',WebSocketsServerCore:'WebSocketsServer'}
// Types lus comme des nombres, ou comme des objets fournis par la bibliothèque.
const netInts=new Set(['wl_status_t','WiFiEvent_t','arduino_event_id_t','HTTPMethod','wifi_mode_t','esp_now_send_status_t','wifi_event_id_t','wifi_auth_mode_t','AwsEventType','WStype_t','WebRequestMethodComposite','WebRequestMethod',...bleInts,...airInts])
const netStructs=new Set(['WiFiEventInfo_t','arduino_event_info_t','esp_now_recv_info_t','esp_now_recv_info','wifi_tx_info_t','esp_now_send_info_t','esp_now_recv_cb_t','esp_now_send_cb_t','AwsFrameInfo',...bleStructs,...airStructs])
const netConstants={...fsConstants,...asyncConstants,...rfidConstants,...panelConstants,...tftConstants,...bleConstants,...airConstants,WL_NO_SHIELD:255,WL_STOPPED:254,WL_IDLE_STATUS:0,WL_NO_SSID_AVAIL:1,WL_SCAN_COMPLETED:2,WL_CONNECTED:3,WL_CONNECT_FAILED:4,WL_CONNECTION_LOST:5,WL_DISCONNECTED:6,
 WIFI_OFF:0,WIFI_STA:1,WIFI_AP:2,WIFI_AP_STA:3,WIFI_MODE_NULL:0,WIFI_MODE_STA:1,WIFI_MODE_AP:2,WIFI_MODE_APSTA:3,WIFI_IF_STA:0,WIFI_IF_AP:1,WIFI_AUTH_OPEN:0,WIFI_AUTH_WEP:1,WIFI_AUTH_WPA_PSK:2,WIFI_AUTH_WPA2_PSK:3,WIFI_AUTH_WPA_WPA2_PSK:4,WIFI_AUTH_WPA3_PSK:6,WIFI_SCAN_RUNNING:-1,WIFI_SCAN_FAILED:-2,WIFI_PS_NONE:0,WIFI_PS_MIN_MODEM:1,WIFI_PS_MAX_MODEM:2,
 ARDUINO_EVENT_WIFI_READY:101,ARDUINO_EVENT_WIFI_SCAN_DONE:102,ARDUINO_EVENT_WIFI_STA_START:110,ARDUINO_EVENT_WIFI_STA_STOP:111,ARDUINO_EVENT_WIFI_STA_CONNECTED:112,ARDUINO_EVENT_WIFI_STA_DISCONNECTED:113,ARDUINO_EVENT_WIFI_STA_AUTHMODE_CHANGE:114,ARDUINO_EVENT_WIFI_STA_GOT_IP:115,ARDUINO_EVENT_WIFI_STA_GOT_IP6:116,ARDUINO_EVENT_WIFI_STA_LOST_IP:117,ARDUINO_EVENT_WIFI_AP_START:130,ARDUINO_EVENT_WIFI_AP_STOP:131,ARDUINO_EVENT_WIFI_AP_STACONNECTED:132,ARDUINO_EVENT_WIFI_AP_STADISCONNECTED:133,ARDUINO_EVENT_WIFI_AP_STAIPASSIGNED:134,
 WIFI_REASON_UNSPECIFIED:1,WIFI_REASON_AUTH_EXPIRE:2,WIFI_REASON_NOT_ASSOCED:7,WIFI_REASON_ASSOC_LEAVE:8,WIFI_REASON_4WAY_HANDSHAKE_TIMEOUT:15,WIFI_REASON_BEACON_TIMEOUT:200,WIFI_REASON_NO_AP_FOUND:201,WIFI_REASON_AUTH_FAIL:202,WIFI_REASON_ASSOC_FAIL:203,WIFI_REASON_HANDSHAKE_TIMEOUT:204,WIFI_REASON_CONNECTION_FAIL:205,
 HTTP_DELETE:0,HTTP_GET:1,HTTP_HEAD:2,HTTP_POST:3,HTTP_PUT:4,HTTP_OPTIONS:6,HTTP_PATCH:28,HTTP_ANY:255,
 HTTPC_ERROR_CONNECTION_REFUSED:-1,HTTPC_ERROR_SEND_HEADER_FAILED:-2,HTTPC_ERROR_SEND_PAYLOAD_FAILED:-3,HTTPC_ERROR_NOT_CONNECTED:-4,HTTPC_ERROR_CONNECTION_LOST:-5,HTTPC_ERROR_NO_STREAM:-6,HTTPC_ERROR_NO_HTTP_SERVER:-7,HTTPC_ERROR_TOO_LESS_RAM:-8,HTTPC_ERROR_ENCODING:-9,HTTPC_ERROR_STREAM_WRITE:-10,HTTPC_ERROR_READ_TIMEOUT:-11,
 HTTPC_DISABLE_FOLLOW_REDIRECTS:0,HTTPC_STRICT_FOLLOW_REDIRECTS:1,HTTPC_FORCE_FOLLOW_REDIRECTS:2,CONTENT_LENGTH_UNKNOWN:-1,CONTENT_LENGTH_NOT_SET:-2,BASIC_AUTH:0,DIGEST_AUTH:1,
 HTTP_CODE_OK:200,HTTP_CODE_CREATED:201,HTTP_CODE_ACCEPTED:202,HTTP_CODE_NO_CONTENT:204,HTTP_CODE_MOVED_PERMANENTLY:301,HTTP_CODE_FOUND:302,HTTP_CODE_NOT_MODIFIED:304,HTTP_CODE_BAD_REQUEST:400,HTTP_CODE_UNAUTHORIZED:401,HTTP_CODE_FORBIDDEN:403,HTTP_CODE_NOT_FOUND:404,HTTP_CODE_METHOD_NOT_ALLOWED:405,HTTP_CODE_TOO_MANY_REQUESTS:429,HTTP_CODE_INTERNAL_SERVER_ERROR:500,HTTP_CODE_BAD_GATEWAY:502,HTTP_CODE_SERVICE_UNAVAILABLE:503,HTTP_CODE_GATEWAY_TIMEOUT:504,
 MQTT_CONNECTION_TIMEOUT:-4,MQTT_CONNECTION_LOST:-3,MQTT_CONNECT_FAILED:-2,MQTT_DISCONNECTED:-1,MQTT_CONNECTED:0,MQTT_CONNECT_BAD_PROTOCOL:1,MQTT_CONNECT_BAD_CLIENT_ID:2,MQTT_CONNECT_UNAVAILABLE:3,MQTT_CONNECT_BAD_CREDENTIALS:4,MQTT_CONNECT_UNAUTHORIZED:5,
 ESP_OK:0,ESP_FAIL:-1,ESP_ERR_ESPNOW_NOT_INIT:12389,ESP_ERR_ESPNOW_ARG:12390,ESP_ERR_ESPNOW_NOT_FOUND:12393,ESP_ERR_ESPNOW_EXIST:12395,ESP_NOW_SEND_SUCCESS:0,ESP_NOW_SEND_FAIL:1,ESP_NOW_ETH_ALEN:6,ESP_NOW_MAX_DATA_LEN:250}
const httpMethods={0:'DELETE',1:'GET',2:'HEAD',3:'POST',4:'PUT',6:'OPTIONS',28:'PATCH'}
// Type rendu par chaque fonction : texte, adresse IP, oui ou non, objet. Sans mention : nombre entier.
const netTexts=new Set('SSID psk BSSIDstr macAddress getHostname softAPSSID softAPmacAddress getString header headerName errorToString getLocation readString readStringUntil arg argName uri hostHeader pathArg urlDecode responseCodeToString softAPPSK toString'.split(' '))
const netIps=new Set('localIP gatewayIP subnetMask dnsIP broadcastIP networkID softAPIP softAPBroadcastIP remoteIP queryHost'.split(' '))
const netBools=new Set('isListening overflow isConnected connected hasArg hasHeader hasClient authenticate subscribe publish unsubscribe loop config softAP softAPConfig softAPdisconnect disconnect reconnect getAutoReconnect setAutoReconnect getSleep hostByName setHostname eraseAP'.split(' '))
function netType(cls,op,args){
 if(typeof kit!=='undefined'&&Object.hasOwn(kit,cls))return kitType(cls,op)
 if(cls==='BLEDevice'||bleTypes[cls])return bleType(cls,op,args)
 if(airIs(cls))return airType(cls,op,args)
 if(thHelpers.has(cls))return cppTypes.bool
 if(asyncTypes[cls])return asyncType(cls,op)
 if(tftClasses.includes(cls))return tftType(cls,op)
 if(panelClasses.includes(cls))return panelType(cls,op)
 if(fsClasses.includes(cls))return fsType(cls,op)
 if(cls==='WiFiMulti')return op==='addAP'?cppTypes.bool:cppTypes.int
 if(cls==='ESP32PWM')return op==='attached'?cppTypes.bool:/^(?:read|getPin)$/.test(op)?cppTypes.int:cppTypes.float
 if(cls==='Servo')return op==='attached'?cppTypes.bool:cppTypes.int
 if(cls==='MFRC522')return /^(?:PICC_GetTypeName|GetStatusCodeName)$/.test(op)?cppTypes.string:/^PICC_(?:Is|Read)|^MIFARE_(?:Open|SetUid|Unbrick)|SelfTest/.test(op)?cppTypes.bool:cppTypes.int
 if(cls.startsWith('WebSockets'))return op==='remoteIP'?{k:'string',ip:true}:/^(?:send|broadcast|isConnected)/.test(op)?cppTypes.bool:cppTypes.int
 if(cls==='NTPClient')return op==='getFormattedTime'?cppTypes.string:['update','forceUpdate','isTimeSet'].includes(op)?cppTypes.bool:op==='begin'||op==='end'?cppTypes.void:cppTypes.long
 if(['getStream','getStreamPtr','getStreamRef','client'].includes(op)||cls==='WiFiServer'&&(op==='available'||op==='accept'))return {k:'net',cls:'WiFiClient'}
 if(op==='connect'&&cls!=='PubSubClient')return cppTypes.int
 if(op==='parseFloat')return cppTypes.float
 if(netTexts.has(op))return cppTypes.string
 if(netIps.has(op))return {k:'string',ip:true}
 if(op==='begin'&&['HTTPClient','MDNS'].includes(cls)||op==='connect'||netBools.has(op))return cppTypes.bool
 return op.startsWith('begin')&&cls!=='WiFi'&&cls!=='WiFiUDP'?cppTypes.void:cppTypes.long
}

// ── Temps et liaison avec la machine ───────────────────────────────────
const netClock=vm=>Math.max(vm.now,vm.wake)
function lanOf(vm){return vm.port.lan??=newLan()}
const netOwner=vm=>vm.port.owner||(typeof controller==='function'&&controller()?.id)||'carte'
function netCheck(vm){
 const type=vm.model||''
 if(type&&!wifiBoards.has(type))throw Error('Cette carte n’a pas de Wi-Fi. Choisis un ESP32 ou un Raspberry Pi Pico W.')
}
const netStation=vm=>{netCheck(vm);vm.net=true;return station(lanOf(vm),netOwner(vm))}
// Attend un résultat, au plus jusqu'à « limit ». Le temps saute d'un événement à l'autre quand la carte est seule.
function* netUntil(vm,done,limit){
 const lan=lanOf(vm)
 while(true){
  const t=netClock(vm);lan.run(t)
  const r=done(t);if(r)return r
  if(t>=limit)return null
  vm.wake=Math.min(limit,lan.solo()?Math.max(t+.05,Math.min(t+50,lan.next(t))):t+1)
  yield
 }
}
function* netSleep(vm,ms){vm.wake=netClock(vm)+Math.max(0,ms);yield;lanOf(vm).run(netClock(vm))}
// Événements de la carte dont l'heure est passée : engine.js appelle les fonctions du programme.
function netEvents(vm,until){
 const lan=lanOf(vm);lan.run(until)
 const s=lan.stations.get(netOwner(vm)),out=[]
 bleEvents(vm,until,out);airEvents(vm,until,out)
 if(!s)return out.sort((a,b)=>a.t-b.t)
 while(s.events.length){
  let k=0;for(let i=1;i<s.events.length;i++)if(s.events[i].t<s.events[k].t)k=i
  if(s.events[k].t>until)break
  const [e]=s.events.splice(k,1)
  for(const h of vm.wifiHandlers||[])if(h.on==null||h.on===e.id)out.push({t:e.t,name:h.name,args:[e.id,e.info]})
 }
 if(vm.asyncServers)asyncEvents(vm,until,out)
 for(let k=0;k<(vm.timeCalls?.length||0);)if(vm.timeCalls[k].t<=until)out.push(vm.timeCalls.splice(k,1)[0]);else k++
 const now=s.now
 if(now)while(now.queue.length&&now.queue[0].t<=until){
  const m=now.queue.shift()
  if(now.recv){const mac=macBytes(m.mac);mac.src_addr=mac;mac.des_addr=macBytes(s.mac);out.push({t:m.t,name:now.recv,args:[mac,m.data,m.size]})}
 }
 if(now)while(now.acks.length&&now.acks[0].t<=until){const a=now.acks.shift();if(now.sent){const mac=macBytes(a.mac);mac.des_addr=mac;out.push({t:a.t,name:now.sent,args:[mac,a.ok?0:1]})}}
 return out.sort((a,b)=>a.t-b.t)
}
// Appel depuis le moteur sans générateur (traduction de secours, puces) : le temps avance, l'appel se termine d'un trait.
function netNow(vm,name,args){const g=netCall(vm,name,args);let r;do r=g.next();while(!r.done);return r.value}
const netStr=v=>v==null?'':Array.isArray(v)?typeof v[0]==='number'?String.fromCharCode(...v):v.join(','):String(v)
const ipText=v=>v.length>=16&&v.every(n=>typeof n==='number')?ip6Text(ip6From(v.slice(0,16).map(n=>n&255))):v.length>=2&&v[0]===6&&Array.isArray(v[1])?ip6Text(ip6From(v[1])):v.length===1&&Array.isArray(v[0])&&v[0].length>=16?ip6Text(ip6From(v[0])):v.length===1&&typeof v[0]==='string'&&v[0].includes(':')?ip6Clean(v[0])||v[0]:v.length===1?typeof v[0]==='number'?[0,8,16,24].map(k=>v[0]>>>k&255).join('.'):Array.isArray(v[0])?v[0].slice(0,4).join('.'):String(v[0]):v.length===4?v.map(n=>n&255).join('.'):'0.0.0.0'

// ── Objets ─────────────────────────────────────────────────────────────
// L'état reste caché : l'inspecteur n'affiche que le nom de la classe.
class NetObject{
 constructor(cls,state={}){this.net=true;Object.defineProperty(this,'cls',{value:cls});Object.defineProperty(this,'s',{value:state})}
 toJSON(){return this.cls}
}
function netNew(cls,args=[]){
 if(typeof kit!=='undefined'&&Object.hasOwn(kit,cls)){
  const o=new NetObject(cls,kit[cls].make(args))
  for(const k of kit[cls].shown||[])Object.defineProperty(o,k,{get:()=>o.s[k]})
  return o
 }
 cls=netAlias[cls]||cls
 if(airMissing.has(cls))throw Error(cls+' existe dans la vraie bibliothèque, mais le studio ne l’imite pas encore.')
 const port=args.find(a=>typeof a==='number')
 const state=airIs(cls)?airNew(cls,args):tftClasses.includes(cls)?tftNew(cls,args):panelClasses.includes(cls)?panelNew(cls,args):fsClasses.includes(cls)?fsNew(cls):asyncTypes[cls]?asyncNew(cls,args):bleTypes[cls]?bleNew(cls,args):{
  Servo:servoNew,
  WiFiMulti:()=>({list:[]}),
  ESP32PWM:pwmNew,
  MFRC522:()=>rfidNew(args.filter(a=>typeof a==='number')),
  WebSocketsClient:()=>({host:'',port:80,path:'/',conn:null,up:false,last:null,every:500,fn:null,beat:0}),
  WebSocketsServer:()=>({port:port||81,clients:new Map(),fn:null}),
  WiFiClient:()=>({conn:null,side:0,timeout:1000,wait:3000}),
  WiFiClientSecure:()=>({conn:null,side:0,timeout:1000,wait:3000,secure:true,trust:false}),
  WiFiServer:()=>({port:port||80,open:false}),
  WiFiUDP:()=>({port:0,packet:null,out:null}),
  HTTPClient:()=>({headers:[],timeout:5000,connect:5000,keep:[],got:null,follow:0,limit:10,reuse:true}),
  WebServer:()=>({port:port||80,routes:[],missing:null,open:false,conn:null,req:null,out:[],length:-2,cors:false}),
  HardwareSerial:()=>({unit:port??1,timeout:1000,end:null}),
  SoftwareSerial:()=>({soft:true,rxWant:args[0]>=0?args[0]:undefined,txWant:args[1]>=0?args[1]:undefined,timeout:1000,end:null}),
  NTPClient:()=>{const n=args.filter(a=>typeof a==='number');return {host:args.find(a=>typeof a==='string')||'pool.ntp.org',offset:n[0]||0,every:n[1]??60000,epoch:0,last:0,set:false}},
  PubSubClient:()=>({client:args.find(a=>a?.net)||null,host:args.find(a=>typeof a==='string')||'',port:typeof args[0]==='number'?args[0]:port||1883,callback:null,buffer:256,keep:15,timeout:15,state:-1,conn:null,last:0,id:''})
 }[cls]?.()
 if(!state)throw Error('Bibliothèque ou type non reconnu : '+cls+'.')
 const o=new NetObject(cls,state)
 if(cls==='MFRC522')Object.defineProperty(o,'uid',{value:state.uid}) // lecteur.uid.uidByte[i]
 return o
}
const clientOf=(conn,side)=>new NetObject('WiFiClient',{conn,side,timeout:1000,wait:3000})
// if (client) et while (client) : vrai si la liaison est ouverte.
function netTruth(vm,o){
 if(o?.get&&!o.net)o=o.get()
 if(!o?.net)return !!o
 if(o.s.conn!==undefined&&o.cls.startsWith('WiFiClient')){const t=netClock(vm);lanOf(vm).run(t);return !!o.s.conn&&(!o.s.conn.ended(o.s.side,t)||o.s.conn.size(o.s.side,t)>0)}
 if(o.cls==='File')return !!o.s.open
 if(o.cls==='OThreadUDP')return !!o.s.box
 if(o.cls==='OpenThreadCLI')return !!lanOf(vm).air?.nodes.get(netOwner(vm))?.th?.cli
 return o.cls==='WiFiServer'||o.cls==='OThreadCoAPServerClass'?o.s.open:true
}
function* netOpen(vm,host,port,wait){
 const lan=lanOf(vm),t=netClock(vm);netStation(vm);lan.run(t)
 const c=tcp(lan,netOwner(vm),String(host).toLowerCase(),port,t)
 yield* netUntil(vm,()=>c.state!=='opening',t+wait)
 if(c.state==='opening'){c.close(0,netClock(vm));c.error='délai dépassé'}
 return c
}

// ── Appels ─────────────────────────────────────────────────────────────
const netStatic=/^(?:WiFi|MDNS|esp_now|BLEDevice)[._]|^Adafruit_NeoPixel\.|^MFRC522\./
const netGlobal=name=>netStatic.test(name)||thHelpers.has(name)||/^esp_(?:now|wifi|ble)_/.test(name)
function* netCall(vm,name,args){
 if(thHelpers.has(name))return yield* thHelper(vm,name,args)
 if(name.startsWith('BLEDevice.'))return yield* bleDevice(vm,name.slice(10),args)
 if(name.startsWith('Adafruit_NeoPixel.')){const r=neoStatic(name.slice(18),args);if(r===undefined)throw Error(name+'() s’appelle sur un ruban.');return r}
 if(name.startsWith('MFRC522.'))return yield* rfidMethod(vm,rfidNew([]),name.slice(8),args,{cls:'MFRC522'})
 if(name.startsWith('esp_ble_')){if(name==='esp_ble_tx_power_set')return 0;throw Error(name+'() vient de la bibliothèque interne d’Espressif. Le studio imite BLEDevice.h.')}
 if(name.startsWith('WiFi.'))return yield* wifiCall(vm,name.slice(5),args)
 if(name.startsWith('MDNS.')){
  const lan=lanOf(vm),op=name.slice(5)
  if(op==='begin'){netStation(vm);lan.mdns.set(netStr(args[0]).toLowerCase(),netOwner(vm));return 1}
  if(op==='queryHost'){const r=lookup(lan,netStation(vm),netStr(args[0]).replace(/\.local$/,'')+'.local',80);return r.ip||'0.0.0.0'}
  return 1
 }
 if(name==='ntp.demande')return yield* ntpDirect(vm,args[0],+args[1]||1000)
 return espNowCall(vm,name,args)
}
// WiFiMulti : plusieurs réseaux connus, la carte choisit le plus fort qu'elle entend.
function* multiMethod(vm,s,op,args){
 if(op==='addAP'){const ssid=netStr(args[0]);if(!ssid||ssid.length>31)return 0;s.list.push([ssid,args[1]==null||args[1]===0?'':netStr(args[1])]);return 1}
 if(op!=='run')throw Error('WiFiMulti n’a pas de fonction '+op+'() dans le studio.')
 const st=netStation(vm);if(st.status===3)return 3
 const n=yield* wifiCall(vm,'scanNetworks',[]);if(!(n>0))return 1
 const heard=[];for(let i=0;i<n;i++){const ssid=yield* wifiCall(vm,'SSID',[i]),known=s.list.find(k=>k[0]===ssid);if(known)heard.push([yield* wifiCall(vm,'RSSI',[i]),known])}
 yield* wifiCall(vm,'scanDelete',[]);if(!heard.length)return 1
 heard.sort((a,b)=>b[0]-a[0]);yield* wifiCall(vm,'begin',heard[0][1])
 yield* netUntil(vm,()=>[3,1,4].includes(st.status),netClock(vm)+(args[0]??5000));return st.status
}
function* wifiCall(vm,op,args){
 const s=netStation(vm),lan=lanOf(vm),[a,b,c]=args,t0=netClock(vm);lan.run(t0)
 const site=a==null?null:vm.networks?.[a]
 switch(op){
  case 'mode':
   if(a&1){if(!s.started){startSta(lan,s,t0);yield* netSleep(vm,2)}}else if(s.started)stopSta(lan,s,t0)
   if(!(a&2)&&s.soft)softStop(lan,s,t0)
   s.mode=a&3;yield* netSleep(vm,2);return 1
  case 'getMode':return s.mode
  case 'begin':{
   if(!s.started){startSta(lan,s,t0);yield* netSleep(vm,2)}
   if(['linked','dhcp'].includes(s.phase)){leave(lan,s,netClock(vm));yield* netSleep(vm,2)}
   const ssid=a==null?s.ssid:netStr(a)
   if(!ssid||ssid.length>32||netStr(b).length>64)return 4
   // Un essai déjà en cours est remplacé par le nouveau.
   if(s.phase==='search'||s.phase==='auth'){s.gen++;s.phase='idle'}
   if(a!=null){s.ssid=ssid;s.key=b==null||b===0?'':netStr(b);s.hint=+c||0}
   if(/<<[A-Z0-9_]+>>/.test(s.ssid+s.key))say(lan,t0,s.owner,'Le programme contient une valeur à renseigner : '+(s.ssid+s.key).match(/<<[A-Z0-9_]+>>/)[0],'cut')
   if(d9(args[4]))join(lan,s,netClock(vm));return s.status
  }
  case 'disconnect':{
   const was=['linked','dhcp'].includes(s.phase)
   leave(lan,s,t0);if(b)s.ssid=s.key=''
   if(was)yield* netSleep(vm,5)
   if(a)stopSta(lan,s,netClock(vm));return 1
  }
  case 'reconnect':
   if(!s.ssid)return 0
   if(['linked','dhcp'].includes(s.phase)){leave(lan,s,t0);yield* netSleep(vm,2)}
   if(s.phase==='search')s.gen++
   join(lan,s,netClock(vm));return 1
  case 'waitForConnectResult':yield* netUntil(vm,()=>s.status===3||s.status!==0&&s.status<6,t0+(+a||60000));return s.status
  case 'status':return s.status
  case 'isConnected':return +(s.status===3)
  case 'setAutoReconnect':s.auto=!!a;return 1
  case 'getAutoReconnect':return +s.auto
  case 'persistent':case 'setSleep':case 'setTxPower':case 'setMinSecurity':case 'setScanMethod':case 'setSortMethod':case 'enableIPv6':case 'setBandwidth':case 'setDNS':return 1
  case 'getSleep':return 1
  case 'getTxPower':return 78
  case 'eraseAP':s.ssid=s.key='';return 1
  case 'SSID':return a==null?s.ap?.ssid||'':site?.ssid||''
  case 'psk':return s.key
  case 'channel':return a==null?s.ap?.channel||s.soft?.channel||0:site?.channel||0
  case 'RSSI':return a==null?s.ap?.rssi??0:site?.rssi??0
  case 'encryptionType':return site?.key?3:0
  case 'BSSIDstr':{const ap=a==null?s.ap:site;return ap?macOf(ap):''}
  case 'localIP':return s.ip
  case 'gatewayIP':return s.phase==='linked'?s.fixed?.gateway||s.ap.net.gateway:'0.0.0.0'
  case 'dnsIP':return s.phase==='linked'?s.fixed?.dns||s.ap.net.gateway:'0.0.0.0'
  case 'subnetMask':return s.phase==='linked'?s.fixed?.mask||s.ap.net.mask:'0.0.0.0'
  case 'broadcastIP':return s.phase==='linked'?s.ip.replace(/\d+$/,'255'):'0.0.0.0'
  case 'networkID':return s.phase==='linked'?s.ip.replace(/\d+$/,'0'):'0.0.0.0'
  case 'macAddress':case 'softAPmacAddress':if(Array.isArray(a)){macBytes(s.mac).forEach((v,i)=>a[i]=v);return a}return s.mac
  case 'setHostname':case 'hostname':if(a!=null)s.host=netStr(a).slice(0,32);return a==null?s.host:1
  case 'getHostname':return s.host
  case 'config':{
   const ip=ipText([a??0]);s.fixed=ip==='0.0.0.0'?null:{ip,gateway:b==null?'':ipText([b]),mask:c==null?'255.255.255.0':ipText([c]),dns:args[3]==null?'':ipText([args[3]])}
   if(s.phase==='linked'&&s.fixed){s.ip=ip;closeAll(lan,s,t0)}
   return 1
  }
  case 'scanNetworks':{
   if(!s.started){startSta(lan,s,t0);yield* netSleep(vm,2)}
   const from=netClock(vm),found=()=>[...lan.aps.values()].filter(p=>visible(s,p)).sort((x,y)=>y.rssi-x.rssi).map(p=>({id:p.id,ssid:p.ssid,key:p.key,channel:p.channel,rssi:p.rssi}))
   vm.networks=null;s.scan={end:from+wifiScan}
   lan.at(s.scan.end,u=>{if(s.scan){vm.networks=found();s.scan=null;emit(s,u,102)}})
   if(a)return -1
   yield* netUntil(vm,()=>vm.networks,from+wifiScan+50);return vm.networks?.length||0
  }
  case 'scanComplete':return s.scan?-1:vm.networks?vm.networks.length:-2
  case 'scanDelete':delete vm.networks;return 0
  case 'hostByName':{const r=lookup(lan,s,netStr(a),80);if(Array.isArray(b)||b?.set)b.set?.(r.ip||'0.0.0.0');yield* netSleep(vm,lan.cond.delay);return +!r.error}
  case 'softAP':
   if(netStr(b)&&netStr(b).length<8)throw Error('La clé d’un réseau Wi-Fi compte au moins 8 caractères.')
   if(!netStr(a))return 0
   softStart(lan,s,t0,netStr(a),netStr(b),+c||1,vm.softIp);yield* netSleep(vm,2);return 1
  case 'softAPConfig':vm.softIp=ipText([a]);if(s.soft)s.soft.net={prefix:vm.softIp.replace(/\d+$/,''),gateway:vm.softIp,mask:'255.255.255.0'};return 1
  case 'softAPIP':return s.soft?s.soft.net.gateway:'0.0.0.0'
  case 'softAPSSID':return s.soft?.ssid||''
  case 'softAPgetStationNum':return s.soft?[...lan.stations.values()].filter(o=>o.ap===s.soft&&linked(o)).length:0
  case 'softAPdisconnect':softStop(lan,s,t0);if(a)s.mode&=~2;return 1
  case 'onEvent':(vm.wifiHandlers??=[]).push({name:String(a),on:b==null?null:+b});return vm.wifiHandlers.length
  case 'removeEvent':vm.wifiHandlers=(vm.wifiHandlers||[]).filter((h,i)=>typeof a==='number'?i!==a-1:h.name!==String(a));return 0
 }
 throw Error('WiFi.'+op+'() n’est pas imitée par le studio.')
}
const d9=v=>v==null||!!v
const macOf=ap=>'02:4A:5A:0A:'+[...ap.id].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,7).toString(16).padStart(8,'0').slice(-4).match(/../g).join(':').toUpperCase()

// ── ESP-NOW : messages directs entre cartes ────────────────────────────
function espNowCall(vm,name,args){
 const s=netStation(vm),lan=lanOf(vm),t=netClock(vm),[a,b,c]=args;lan.run(t)
 const mac=v=>Array.isArray(v)?macText(v):macText(macBytes(netStr(v)))
 if(name==='esp_wifi_set_channel'){s.radio=+a||1;return 0}
 if(name==='esp_wifi_get_mac'){if(Array.isArray(b))macBytes(s.mac).forEach((v,i)=>b[i]=v);return 0}
 if(name.startsWith('esp_wifi_'))return 0
 if(name==='esp_now_init'){if(!s.mode)return 12389;s.now??={peers:new Set(),queue:[],acks:[],recv:null,sent:null};return 0}
 if(!s.now)return 12389
 switch(name){
  case 'esp_now_deinit':s.now=null;return 0
  case 'esp_now_register_recv_cb':s.now.recv=String(a);return 0
  case 'esp_now_register_send_cb':s.now.sent=String(a);return 0
  case 'esp_now_unregister_recv_cb':s.now.recv=null;return 0
  case 'esp_now_unregister_send_cb':s.now.sent=null;return 0
  case 'esp_now_is_peer_exist':return +s.now.peers.has(mac(a))
  case 'esp_now_del_peer':return s.now.peers.delete(mac(a))?0:12393
  case 'esp_now_add_peer':{const m=mac((a?.get?a.get():a)?.peer_addr||[]);if(s.now.peers.has(m))return 12395;s.now.peers.add(m);return 0}
  case 'esp_now_send':{
   const size=+c||0,data=b?.get&&!b.net?b.get():b
   if(size<1||size>250)return 12390
   const list=a==null||a===0?[...s.now.peers]:[mac(a)]
   for(const m of list){if(!s.now.peers.has(m))return 12393;espNowSend(lan,s.owner,m,structuredCopy(data),size,t,(u,ok)=>s.now?.acks.push({t:u,mac:m,ok}))}
   return 0
  }
 }
 throw Error(name+'() n’est pas imitée par le studio.')
}
const structuredCopy=v=>Array.isArray(v)?v.map(structuredCopy):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,structuredCopy(x)])):v

// ── Méthodes des objets ────────────────────────────────────────────────
function* netMethod(vm,o,op,args,ts){
 if(o?.get&&!o.net)o=o.get()
 if(!o?.net)throw Error('Cet objet est vide : '+op+'() est impossible.')
 if(typeof kit!=='undefined'&&Object.hasOwn(kit,o.cls))return yield* kitRun(vm,o,op,args,ts)
 if(o.cls==='HardwareSerial'||o.cls==='SoftwareSerial')return yield* serialMethod(vm,o.s,op,args,o)
 if(o.cls==='Servo')return servoMethod(vm,o.s,op,args)
 if(o.cls==='ESP32PWM')return pwmMethod(vm,o.s,op,args)
 if(o.cls==='MFRC522')return yield* rfidMethod(vm,o.s,op,args,o)
 if(tftClasses.includes(o.cls))return yield* tftMethod(vm,o.s,op,args,o)
 if(panelClasses.includes(o.cls))return yield* panelMethod(vm,o,op,args)
 if(o.cls==='FileSystem')return fsMethod(vm,o,op,args)
 if(o.cls==='File')return yield* fileMethod(vm,o,op,args)
 if(o.cls==='WiFiMulti')return yield* multiMethod(vm,o.s,op,args)
 if(o.cls==='BluetoothSerial')return yield* btMethod(vm,o.s,op,args,o)
 if(bleTypes[o.cls])return yield* bleMethod(vm,o.s,op,args,o,ts)
 if(airIs(o.cls))return yield* airMethod(vm,o,op,args,ts)
 netStation(vm);lanOf(vm).run(netClock(vm))
 const run={WiFiClient:clientMethod,WiFiClientSecure:clientMethod,WiFiServer:serverMethod,WiFiUDP:udpMethod,HTTPClient:httpMethod,WebServer:webMethod,PubSubClient:mqttMethod,NTPClient:ntpMethod,WebSocketsClient:wsClientMethod,WebSocketsServer:wsServerMethod}[o.cls]||asyncMethod
 return yield* run(vm,o.s,op,args,o)
}
const unknownNet=(cls,op)=>{throw Error(cls+' n’a pas de fonction '+op+'() dans le studio.')}

function* clientMethod(vm,s,op,args,o){
 const lan=lanOf(vm),t=netClock(vm),[a,b,c]=args,conn=s.conn
 const readUntil=function*(stop){ // Lecture qui attend au plus le délai du flux.
  const limit=t+s.timeout
  yield* netUntil(vm,u=>!conn||stop(conn.text(s.side,u))||conn.ended(s.side,u),limit)
 }
 switch(op){
  case 'connect':{
   if(conn)conn.close(s.side,t)
   if(s.secure&&!s.trust){log(lan,{t,owner:netOwner(vm),proto:'TLS',dest:netStr(a)+':'+b,what:'Connexion',error:'certificat non réglé : setInsecure() ou setCACert()'});return 0}
   const k=yield* netOpen(vm,netStr(a),+b,+c||s.wait),ok=k.state==='open'
   s.conn=ok?k:null;s.side=0
   log(lan,{t,owner:netOwner(vm),proto:'TCP',dest:netStr(a)+':'+b,what:'Connexion',ms:netClock(vm)-t,...(ok?{status:'ouverte'}:{error:k.error})})
   return +ok
  }
  case 'connected':return +!!(conn&&(!conn.ended(s.side,t)||conn.size(s.side,t)>0))
  case 'available':return conn?conn.size(s.side,t):0
  case 'write':case 'print':{const text=typeof a==='number'?String.fromCharCode(a&255):Array.isArray(a)?netStr(b!=null?a.slice(0,b):a):netStr(a);return conn?.send(s.side,text,t)?text.length:0}
  case 'read':
   if(Array.isArray(a)){const x=conn?.take(s.side,t,Math.min(a.length,+b||a.length))||'';for(let i=0;i<x.length;i++)a[i]=x.charCodeAt(i);return x.length||-1}
   {const x=conn?.take(s.side,t,1);return x?x.charCodeAt(0):-1}
  case 'peek':{const x=conn?.text(s.side,t);return x?x.charCodeAt(0):-1}
  case 'readString':yield* readUntil(()=>false);return conn?.take(s.side,netClock(vm))||''
  case 'readStringUntil':{
   const end=typeof a==='number'?String.fromCharCode(a):netStr(a)
   yield* readUntil(x=>x.includes(end))
   const x=conn?.text(s.side,netClock(vm))||'',k=x.indexOf(end);conn?.take(s.side,netClock(vm),k<0?x.length:k+end.length);return k<0?x:x.slice(0,k)
  }
  case 'readBytes':{yield* readUntil(x=>x.length>=(+b||0));const x=conn?.take(s.side,netClock(vm),Math.min(+b||0,a?.length??0))||'';for(let i=0;i<x.length;i++)a[i]=x.charCodeAt(i);return x.length}
  case 'find':{const w=netStr(a);yield* readUntil(x=>x.includes(w));const x=conn?.text(s.side,netClock(vm))||'',k=x.indexOf(w);conn?.take(s.side,netClock(vm),k<0?x.length:k+w.length);return +(k>=0)}
  case 'parseInt':case 'parseFloat':{const re=op==='parseInt'?/-?\d+/:/-?\d+(?:\.\d+)?/;yield* readUntil(x=>{const m=x.match(re);return m&&m.index+m[0].length<x.length});const x=conn?.text(s.side,netClock(vm))||'',m=x.match(re);conn?.take(s.side,netClock(vm),m?m.index+m[0].length:x.length);return m?+m[0]:0}
  case 'stop':if(conn){conn.close(s.side,t);s.conn=null}return 0
  case 'flush':case 'clear':if(op==='clear')conn?.take(s.side,t);return 0
  case 'setTimeout':s.timeout=+a||0;return 0
  case 'setConnectionTimeout':s.wait=+a||3000;return 0
  case 'setInsecure':case 'setCACert':case 'setCACertBundle':case 'setPreSharedKey':s.trust=true;return 0
  case 'setNoDelay':case 'setCertificate':case 'setPrivateKey':case 'setHandshakeTimeout':return 0
  case 'remoteIP':{if(!conn)return '0.0.0.0';const other=conn.ends[1-s.side],st=lan.stations.get(other);return s.side===0?conn.ip:other==='visiteur'?'192.0.2.250':conn.local?'127.0.0.1':st?.ip||'0.0.0.0'}
  case 'remotePort':return conn?s.side===0?conn.port:50000+conn.id%10000:0
  case 'localIP':return netStation(vm).ip
  case 'fd':return conn?conn.id:-1
 }
 unknownNet(o.cls,op)
}
function* serverMethod(vm,s,op,args,o){
 const lan=lanOf(vm),key=netOwner(vm)+':'+s.port
 switch(op){
  case 'begin':if(args[0]){s.port=+args[0]}lan.listeners.set(netOwner(vm)+':'+s.port,{owner:netOwner(vm),queue:[]});s.open=true;return 0
  case 'available':case 'accept':{const c=lan.listeners.get(key)?.queue.shift();return c?clientOf(c,1):new NetObject('WiFiClient',{conn:null,side:1,timeout:1000,wait:3000})}
  case 'hasClient':return +!!lan.listeners.get(key)?.queue.length
  case 'end':case 'stop':case 'close':lan.listeners.delete(key);s.open=false;return 0
  case 'setNoDelay':case 'setTimeout':return 0
 }
 unknownNet(o.cls,op)
}
function* udpMethod(vm,s,op,args,o){
 const lan=lanOf(vm),t=netClock(vm),me=netOwner(vm),[a,b]=args
 switch(op){
  case 'begin':case 'beginMulticast':s.port=typeof a==='number'?a:+b;s.box={owner:me,queue:[]};lan.udp.set(me+':'+s.port,s.box);return +(netStation(vm).phase==='linked'||!!netStation(vm).soft)
  case 'beginPacket':s.out=a==null?{...s.reply,text:''}:{host:netStr(a),port:+b,text:''};return +!!s.out.host
  case 'beginMulticastPacket':s.out={host:'224.0.0.1',port:s.port,text:''};return 1
  case 'write':case 'print':{if(!s.out)return 0;const text=typeof a==='number'?String.fromCharCode(a&255):Array.isArray(a)?netStr(b!=null?a.slice(0,b):a):netStr(a);s.out.text+=text;return text.length}
  case 'endPacket':{const p=s.out;s.out=null;return p?+udpSend(lan,me,p.host,p.port,p.text,t,s.port):0}
  case 'parsePacket':{const q=s.box?.queue;if(!q?.length||q[0].t>t)return 0;s.packet=q.shift();s.reply={host:s.packet.ip,port:s.packet.port};return s.packet.data.length}
  case 'available':return s.packet?.data.length||0
  case 'read':case 'readBytes':{
   const p=s.packet;if(!p)return Array.isArray(a)?0:-1
   if(!Array.isArray(a)){const x=p.data[0];p.data=p.data.slice(1);return x==null?-1:x.charCodeAt(0)}
   const x=p.data.slice(0,Math.min(a.length,+b||a.length));p.data=p.data.slice(x.length);for(let i=0;i<x.length;i++)a[i]=x.charCodeAt(i);return x.length
  }
  case 'readString':{const x=s.packet?.data||'';if(s.packet)s.packet.data='';return x}
  case 'remoteIP':return s.reply?.host||'0.0.0.0'
  case 'remotePort':return s.reply?.port||0
  case 'stop':lan.udp.delete(me+':'+s.port);s.box=null;return 0
  case 'flush':case 'clear':s.packet=null;return 0
 }
 unknownNet(o.cls,op)
}

// ── HTTPClient ─────────────────────────────────────────────────────────
const httpErrors={'-1':'connection refused','-2':'send header failed','-3':'send payload failed','-4':'not connected','-5':'connection lost','-6':'no stream','-7':'no HTTP server','-8':'too less ram','-9':'Transfer-Encoding not supported','-10':'Stream write error','-11':'read Timeout'}
const base64=s=>{const k='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';let out='';for(let i=0;i<s.length;i+=3){const n=(s.charCodeAt(i)&255)<<16|(s.charCodeAt(i+1)&255)<<8|s.charCodeAt(i+2)&255;out+=k[n>>18&63]+k[n>>12&63]+(i+1<s.length?k[n>>6&63]:'=')+(i+2<s.length?k[n&63]:'=')}return out}
function httpUrl(url){const m=String(url).match(/^(https?):\/\/(?:([^/@]*)@)?([^/:?#]+)(?::(\d+))?([^#]*)/i);if(!m)return null;return {secure:m[1].toLowerCase()==='https',auth:m[2]||'',host:m[3].toLowerCase(),port:+m[4]||(m[1].toLowerCase()==='https'?443:80),path:m[5]?m[5][0]==='/'?m[5]:'/'+m[5]:'/'}}
// Une demande complète. Rend le code de la réponse, ou une erreur négative comme la bibliothèque.
function* httpSend(vm,s,method,body){
 const lan=lanOf(vm),owner=netOwner(vm)
 if(!s.url)return -1
 for(let hops=0;;hops++){
  const u=s.url,t=netClock(vm),dest=u.host+':'+u.port,entry={t,owner,proto:u.secure?'HTTPS':'HTTP',dest,what:method+' '+u.path,out:body.length}
  const end=(code,error)=>{log(lan,{...entry,ms:netClock(vm)-t,...(error?{error}:{status:String(code)}),...(s.conn?.kind==='gate'?{real:true}:{})});return code}
  s.got=null;s.text=null
  if(u.secure&&s.client&&s.client.s.secure&&!s.client.s.trust)return end(-1,'certificat non réglé : setInsecure() ou setCACert()')
  if(!s.conn||s.conn.ended(0,t)||s.at!==dest){
   s.conn?.close(0,t)
   s.conn=yield* netOpen(vm,u.host,u.port,s.connect);s.at=dest
   if(s.conn.state!=='open'){const why=s.conn.error;s.conn=null;return end(-1,why)}
  }else{s.conn.take(0,t);entry.reused=true}
  const conn=s.conn;if(s.client)Object.assign(s.client.s,{conn,side:0})
  const auth=s.auth||(u.auth?'Basic '+base64(httpDecode(u.auth)):'')
  const head=[['Host',u.host+(u.port===(u.secure?443:80)?'':':'+u.port)],['User-Agent',s.agent||'ESP32HTTPClient'],['Connection',s.reuse?'keep-alive':'close'],['Accept-Encoding','identity;q=1,chunked;q=0.1,*;q=0'],...(auth?[['Authorization',auth]]:[]),...s.headers,...(body?[['Content-Length',String(body.length)]]:[])]
  conn.send(0,method+' '+u.path+' HTTP/1.1\r\n'+head.map(([k,v])=>k+': '+v+'\r\n').join('')+'\r\n'+body,netClock(vm))
  let last=netClock(vm),size=0,m=null
  while(true){
   yield* netUntil(vm,x=>conn.size(0,x)>size||conn.ended(0,x),last+s.timeout)
   const now=netClock(vm);m=httpParse(conn.text(0,now),conn.ended(0,now),true)
   if(m)break
   if(conn.ended(0,now))return end(-5,conn.gateError||'liaison perdue')
   if(conn.size(0,now)>size){size=conn.size(0,now);last=now;continue}
   conn.close(0,now);s.conn=null;return end(-11,'pas de réponse en '+s.timeout+' ms')
  }
  const code=+(m.first.match(/^HTTP\/\d(?:\.\d)? (\d{3})/)?.[1]||0)
  if(!code)return end(-7,'réponse non HTTP')
  s.got={code,list:m.list,size:m.size,from:m.from,chunked:/chunked/i.test(m.get('Transfer-Encoding')||''),head:method==='HEAD'||code===204||code===304};s.place=m.get('Location')||''
  conn.take(0,netClock(vm),m.from) // Il ne reste que le corps : getStream() le lit directement.
  end(code)
  if(s.follow&&s.place&&hops<s.limit&&[301,302,303,307,308].includes(code)&&(s.follow===2||['GET','HEAD'].includes(method)||[302,303].includes(code))){
   yield* httpBody(vm,s);if([302,303].includes(code)&&method!=='HEAD'){method='GET';body=''}
   const next=httpUrl(s.place)||{...u,path:s.place[0]==='/'?s.place:u.path.replace(/[^/]*$/,'')+s.place};s.url=next;continue
  }
  return code
 }
}
function* httpBody(vm,s){
 if(s.text!=null)return s.text
 const g=s.got,conn=s.conn
 if(!g||!conn||g.head)return s.text=''
 let last=netClock(vm),size=-1
 while(true){
  const now=netClock(vm),raw=conn.text(0,now),closed=conn.ended(0,now)
  if(g.chunked){const m=httpParse('HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n'+raw,closed);if(m?.complete||closed){conn.take(0,now);return s.text=m?.body||''}}
  else if(g.size>=0&&raw.length>=g.size){conn.take(0,now,g.size);return s.text=raw.slice(0,g.size)}
  else if(closed){conn.take(0,now);return s.text=raw}
  if(raw.length>size){size=raw.length;last=now}
  else if(now>=last+s.timeout){conn.take(0,now);return s.text=raw}
  yield* netUntil(vm,x=>conn.size(0,x)>size||conn.ended(0,x),last+s.timeout)
 }
}
function* httpMethod(vm,s,op,args,o){
 const [a,b,c]=args,body=()=>a==null||a===0?'':Array.isArray(a)?netStr(b!=null?a.slice(0,b):a):netStr(a)
 switch(op){
  case 'begin':{
   const client=a?.net?a:a?.get?.()?.net?a.get():null,rest=client?args.slice(1):args
   s.client=client;s.headers=[];s.got=null;s.text=null;s.auth='';s.place=''
   s.url=typeof rest[1]==='number'?httpUrl((rest[1]===443||rest[3]===1?'https':'http')+'://'+netStr(rest[0])+':'+rest[1]+(netStr(rest[2])||'/')):httpUrl(netStr(rest[0]))
   return +!!s.url
  }
  case 'end':if(s.conn&&(!s.reuse||/close/i.test(s.got?.list.find(h=>/^connection$/i.test(h[0]))?.[1]||''))){s.conn.close(0,netClock(vm));s.conn=null}else s.conn?.take(0,netClock(vm));s.got=null;s.headers=[];return 0
  case 'GET':return yield* httpSend(vm,s,'GET','')
  case 'POST':case 'PUT':case 'PATCH':return yield* httpSend(vm,s,op,body())
  case 'sendRequest':return yield* httpSend(vm,s,netStr(a).toUpperCase(),b==null||b===0?'':Array.isArray(b)?netStr(c!=null?b.slice(0,c):b):netStr(b))
  case 'getString':return yield* httpBody(vm,s)
  case 'getSize':return s.got?.size??-1
  case 'connected':return +!!(s.conn&&(!s.conn.ended(0,netClock(vm))||s.conn.size(0,netClock(vm))>0))
  case 'getStream':case 'getStreamPtr':if(!s.conn)return new NetObject('WiFiClient',{conn:null,side:0,timeout:1000,wait:3000});return clientOf(s.conn,0)
  case 'writeToStream':{const text=yield* httpBody(vm,s);if(a===1)vm.call('Serial.print',[text]);else if(a?.net)yield* netMethod(vm,a,'write',[text]);return text.length}
  case 'addHeader':{const k=netStr(a);if(/^(?:connection|user-agent|accept-encoding|host)$/i.test(k)||/^authorization$/i.test(k)&&s.auth)return 0;s.headers=s.headers.filter(h=>h[0].toLowerCase()!==k.toLowerCase());s.headers.push([k.replace(/[\r\n:]/g,''),netStr(b).replace(/[\r\n]/g,'')]);return 0}
  case 'setAuthorization':s.auth=b==null?(s.authType||'Basic')+' '+netStr(a):'Basic '+base64(netStr(a)+':'+netStr(b));return 0
  case 'setAuthorizationType':s.authType=netStr(a);return 0
  case 'setUserAgent':s.agent=netStr(a).replace(/[\r\n]/g,'');return 0
  case 'setTimeout':s.timeout=Math.max(1,+a||5000);return 0
  case 'setConnectTimeout':s.connect=Math.max(1,+a||5000);return 0
  case 'setReuse':s.reuse=!!a;return 0
  case 'setFollowRedirects':s.follow=+a;return 0
  case 'setRedirectLimit':s.limit=+a;return 0
  case 'setURL':{const n=httpUrl(netStr(a))||(s.url&&{...s.url,path:netStr(a)||'/'});s.url=n;return +!!n}
  case 'collectHeaders':s.keep=Array.isArray(a)?a.map(netStr):[];return 0
  case 'collectAllHeaders':s.keep=a==null||a?null:[];return 0
  case 'headers':case 'header':case 'headerName':case 'hasHeader':{
   const all=s.got?.list||[],list=s.keep===null?all:s.keep.map(k=>[k,all.find(h=>h[0].toLowerCase()===k.toLowerCase())?.[1]||''])
   if(op==='headers')return list.length
   if(op==='headerName')return list[a]?.[0]||''
   const h=typeof a==='number'?list[a]:list.find(h=>h[0].toLowerCase()===netStr(a).toLowerCase())
   return op==='header'?h?.[1]||'':+!!h?.[1]
  }
  case 'getLocation':return s.place||''
  case 'errorToString':return httpErrors[a]||''
  case 'useHTTP10':case 'setAcceptEncoding':return 0
 }
 unknownNet(o.cls,op)
}

// ── WebServer : la carte répond aux navigateurs et aux autres cartes ───
// serveStatic() : une adresse de fichier doit être exacte, une adresse de dossier commence la demande.
const webStatic=(r,line,path)=>line.method==='GET'&&(r.file?path===r.uri:path.startsWith(r.uri))
// Fichier demandé, comme dans la vraie bibliothèque : « / » cherche index.htm, puis la version .gz.
function webStaticFile(vm,r,path){
 if(!r.file&&path.endsWith('/'))path+='index.htm'
 const rest=r.file?'':path.slice(r.uri.length)
 if(/(?:^|\/)\.{1,2}(?:\/|$)/.test(rest))return null
 const asked=r.path+rest,type=webType(asked)
 let data=fsServe(vm,r.fs,asked.replace(/\/{2,}/g,'/')),zip=false
 if(data==null){data=fsServe(vm,r.fs,(asked+'.gz').replace(/\/{2,}/g,'/'));zip=data!=null}
 if(data!=null)return {data,type,zip}
 const page=asked.replace(/index\.htm$/,'index.html').replace(/\/{2,}/g,'/')
 fsTip(vm,'serveStatic() cherchait « '+asked+' », et ce fichier manque.'+(page!==asked&&fsServe(vm,r.fs,page)!=null?' La bibliothèque WebServer cherche index.htm, sans « l » : renomme index.html.':''))
 return null
}
function webMatch(route,path){
 if(route==='/*'||route==='*')return []
 if(!route.includes('{}'))return route===path?[]:null
 const m=path.match(new RegExp('^'+route.split('{}').map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('([^/]*)')+'$'))
 return m?m.slice(1):null
}
function* webMethod(vm,s,op,args,o){
 const lan=lanOf(vm),t=netClock(vm),me=netOwner(vm),key=me+':'+s.port,[a,b,c,d]=args,req=s.req
 const answer=(code,type,body)=>{
  if(!s.conn||s.sent)return
  s.sent=true
  const open=s.length===-1,size=s.length>=0?s.length:body.length
  const text='HTTP/1.1 '+code+' '+(httpText[code]||'')+'\r\nContent-Type: '+(type||'text/html')+'\r\n'+(open?'Transfer-Encoding: chunked\r\n':'Content-Length: '+size+'\r\n')+(s.cors?'Access-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: *\r\nAccess-Control-Allow-Headers: *\r\n':'')+s.out.map(([k,v])=>k+': '+v+'\r\n').join('')+'Connection: close\r\n\r\n'
  s.chunked=open;s.code=code;s.out=[]
  s.conn.send(1,text+(open?body?body.length.toString(16)+'\r\n'+body+'\r\n':'':s.req?.method==='HEAD'?'':body),netClock(vm))
 }
 const textOf=(v,n)=>Array.isArray(v)?netStr(n!=null?v.slice(0,n):v).replace(/\0[\s\S]*$/,''):v==null||v===0?'':netStr(v)
 switch(op){
  case 'on':{
   const uses=typeof b==='number'
   s.routes.push({path:netStr(a),method:uses?b:255,fn:String(uses?c:b)});return 0
  }
  case 'onNotFound':s.missing=String(a);return 0
  case 'onFileUpload':case 'addMiddleware':case 'enableDelay':case 'enableETag':return 0
  case 'serveStatic':{
   const uri=netStr(a),path=netStr(c),fs=b?.get&&!b.net?b.get():b,at=fsServe(vm,fs,path)
   if(!fs?.s?.vol)fsTip(vm,'serveStatic() est appelé avant begin() : monte la mémoire de fichiers d’abord.')
   s.routes.push({static:true,uri,path,fs,file:at!=null,cache:d?netStr(d):''});return 0
  }
  case 'streamFile':{
   const f=a?.get&&!a.net?a.get():a,h=f?.s;if(f?.cls!=='File')throw Error('streamFile() attend un fichier ouvert.')
   const data=h.open&&!h.dir&&h.read?h.data.slice(h.pos):'',type=textOf(b)
   if(/\.gz$/.test(h.path||'')&&!/x-gzip|octet-stream/.test(type))s.out.push(['Content-Encoding','gzip'])
   const body=webBody(data);s.length=-2;answer(+c||200,type,body);h.pos+=data.length;return data.length
  }
  case 'removeRoute':s.routes=s.routes.filter(r=>r.path!==netStr(a));return 1
  case 'begin':if(a)s.port=+a;lan.listeners.set(me+':'+s.port,{owner:me,queue:[]});s.open=true;return 0
  case 'close':case 'stop':lan.listeners.delete(key);s.open=false;return 0
  case 'collectHeaders':case 'collectAllHeaders':return 0
  case 'enableCORS':case 'enableCrossOrigin':s.cors=a==null||!!a;return 0
  case 'handleClient':{
   const door=lan.listeners.get(key)
   if(!s.conn){
    const conn=door?.queue.shift()
    if(!conn){yield* netSleep(vm,1);return 0} // La vraie bibliothèque fait delay(1) quand personne n'appelle.
    s.conn=conn;s.from=t
   }
   const conn=s.conn,m=httpParse(conn.text(1,t))
   if(!m?.complete){
    if(conn.ended(1,t)||t-s.from>5000){conn.close(1,t);s.conn=null}
    else yield* netSleep(vm,1)
    return 0
   }
   conn.take(1,t,m.used)
   const line=httpRequestLine(m),form=/x-www-form-urlencoded/i.test(m.get('Content-Type')||''),query=httpArgs(line.query),list=form?[...query,...httpArgs(m.body)]:m.body?[...query,['plain',m.body]]:query
   s.req={...line,list:m.list,args:list,body:m.body,path:httpDecode(line.path),parts:[]};s.sent=false;s.out=[];s.length=-2;s.chunked=false;s.code=0
   const found=s.routes.find(r=>{if(r.static)return webStatic(r,line,s.req.path);const hit=(r.method===255||httpMethods[r.method]===line.method)&&webMatch(r.path,s.req.path);if(hit)s.req.parts=hit;return hit})
   // Une route de fichiers garde la demande, même quand le fichier manque : seul onNotFound() répond alors.
   const page=found?.static?webStaticFile(vm,found,s.req.path):null,fn=page?null:found?.fn||s.missing
   if(page){if(found.cache)s.out.push(['Cache-Control',found.cache]);if(page.zip)s.out.push(['Content-Encoding','gzip']);answer(200,page.type,webBody(page.data))}
   else if(fn)yield* vm.flow(fn,[])
   else answer(404,'text/plain','Not found: '+s.req.path)
   if(s.chunked)conn.send(1,'0\r\n\r\n',netClock(vm))
   log(lan,{t,owner:conn.ends[0]==='visiteur'?'visiteur':me,proto:'Page servie',dest:'port '+s.port,what:line.method+' '+line.target,ms:netClock(vm)-t,...(s.sent?{status:String(s.code)}:{error:'le programme n’a rien renvoyé'})})
   conn.close(1,netClock(vm));s.conn=null;return 0
  }
  case 'send':case 'send_P':answer(+a,textOf(b),textOf(c,d));return 0
  case 'sendHeader':s.out[c?'unshift':'push']([netStr(a).replace(/[\r\n:]/g,''),netStr(b).replace(/[\r\n]/g,'')]);return 0
  case 'setContentLength':s.length=+a;if(a===4294967295)s.length=-1;return 0
  case 'sendContent':case 'sendContent_P':{const x=textOf(a,b);if(s.conn&&x)s.conn.send(1,s.chunked?x.length.toString(16)+'\r\n'+x+'\r\n':x,t);return 0}
  case 'uri':return req?.path||''
  case 'method':return +Object.keys(httpMethods).find(k=>httpMethods[k]===req?.method)||0
  case 'args':return req?.args.length||0
  case 'arg':return (typeof a==='number'?req?.args[a]:req?.args.find(p=>p[0]===netStr(a)))?.[1]||''
  case 'argName':return req?.args[a]?.[0]||''
  case 'hasArg':return +!!req?.args.some(p=>p[0]===netStr(a))
  case 'pathArg':return req?.parts[a]||''
  case 'headers':return req?.list.length||0
  case 'header':return (typeof a==='number'?req?.list[a]:req?.list.find(h=>h[0].toLowerCase()===netStr(a).toLowerCase()))?.[1]||''
  case 'headerName':return req?.list[a]?.[0]||''
  case 'hasHeader':return +!!req?.list.some(h=>h[0].toLowerCase()===netStr(a).toLowerCase())
  case 'hostHeader':return req?.list.find(h=>/^host$/i.test(h[0]))?.[1]||''
  case 'client':return s.conn?clientOf(s.conn,1):new NetObject('WiFiClient',{conn:null,side:1,timeout:1000,wait:3000})
  case 'authenticate':return +(req?.list.find(h=>/^authorization$/i.test(h[0]))?.[1]==='Basic '+base64(netStr(a)+':'+netStr(b)))
  case 'requestAuthentication':s.out.push(['WWW-Authenticate','Basic realm="'+(netStr(b)||'Login Required')+'"']);answer(401,'text/html',textOf(c));return 0
  case 'urlDecode':return httpDecode(netStr(a))
  case 'responseCodeToString':return httpText[a]||''
 }
 unknownNet(o.cls,op)
}

// ── PubSubClient : MQTT ────────────────────────────────────────────────
function* mqttMethod(vm,s,op,args,o){
 const lan=lanOf(vm),t=netClock(vm),me=netOwner(vm),[a,b,c,d]=args,conn=s.conn
 const text=(v,n)=>Array.isArray(v)?netStr(n!=null?v.slice(0,n):v):netStr(v),note=(what,ms,rest)=>log(lan,{t,owner:me,proto:'MQTT',dest:s.host+':'+s.port,what,ms,...rest})
 const up=()=>{
  if(!s.conn)return false
  if(!s.conn.ended(0,netClock(vm)))return true
  s.conn=null;s.state=-3;return false
 }
 switch(op){
  case 'setServer':s.host=netStr(a).toLowerCase();s.port=+b||1883;return 1
  case 'setCallback':s.callback=String(a);return 1
  case 'setClient':s.client=a;return 1
  case 'setKeepAlive':s.keep=+a||0;return 1
  case 'setSocketTimeout':s.timeout=+a||15;return 1
  case 'setBufferSize':s.buffer=+a||256;return 1
  case 'getBufferSize':return s.buffer
  case 'state':return s.state
  case 'connected':return +up()
  case 'connect':{
   if(up())return 1
   if(!s.host)throw Error('Donne d’abord l’adresse du serveur avec setServer().')
   const secure=s.client?.s?.secure&&!s.client.s.trust
   // connect(id) · (id, utilisateur, clé) · (id, sujet, qos, garder, message) · (id, utilisateur, clé, sujet, qos, garder, message)
   const w=args.length>=7?args.slice(3):args.length===5?args.slice(1):null,named=args.length===3||args.length>=7
   if(secure){s.state=-2;note('Connexion',0,{error:'certificat non réglé : setInsecure() ou setCACert()'});return 0}
   const k=yield* netOpen(vm,s.host,s.port,s.client?.s.wait||3000)
   if(k.state!=='open'){s.state=-2;note('Connexion',netClock(vm)-t,{error:k.error});return 0}
   s.conn=k;s.id=netStr(a);if(s.client?.s)Object.assign(s.client.s,{conn:k,side:0})
   k.send(0,{op:'connect',id:s.id,user:named?netStr(b):'',pass:named?netStr(c):'',keep:s.keep,will:w?{topic:netStr(w[0]),retain:!!w[2],payload:text(w[3])}:null},netClock(vm))
   const ack=()=>k.rx[0].find(x=>x.t<=netClock(vm)&&x.data?.op==='connack')
   yield* netUntil(vm,x=>ack()||k.ended(0,x),netClock(vm)+s.timeout*1000)
   const got=ack();k.rx[0]=k.rx[0].filter(x=>x!==got);s.last=netClock(vm)
   if(got&&!got.data.code){s.state=0;note('Connexion',netClock(vm)-t,{status:'acceptée'});return 1}
   k.close(0,netClock(vm));s.conn=null;s.state=got?got.data.code:-4
   note('Connexion',netClock(vm)-t,{error:got?'identifiants refusés':k.gateError?k.gateError:k.kind==='mqtt'?'pas de réponse':'ce service ne parle pas MQTT'});return 0
  }
  case 'disconnect':if(conn){conn.send(0,{op:'bye'},t);conn.close(0,t)}s.conn=null;s.state=-1;return 0
  case 'publish':case 'publish_P':{
   const topic=netStr(a),keep=Array.isArray(b)?!!d:!!c,payload=b==null||b===0?'':Array.isArray(b)?text(b,typeof c==='number'?c:null).replace(/\0[\s\S]*$/,typeof c==='number'?'$&':''):text(b)
   if(!up())return 0
   // Limite connue de la bibliothèque : le sujet et le message tiennent dans 256 octets, sauf setBufferSize().
   if(s.buffer<7+topic.length+payload.length){note('Envoi · '+topic,0,{error:'message trop long : '+(7+topic.length+payload.length)+' octets, '+s.buffer+' au plus. Agrandis avec setBufferSize().'});return 0}
   conn.send(0,{op:'publish',topic,payload,retain:keep},t);s.last=t;note('Envoi · '+topic,undefined,{status:'envoyé',out:payload.length});return 1
  }
  case 'subscribe':if(!up())return 0;conn.send(0,{op:'subscribe',topic:netStr(a)},t);s.last=t;note('Abonnement · '+netStr(a),undefined,{status:'demandé'});return 1
  case 'unsubscribe':if(!up())return 0;conn.send(0,{op:'unsubscribe',topic:netStr(a)},t);s.last=t;return 1
  // Python : prend un message, sans appeler de fonction.
  case 'take':{
   if(!up())return null
   if(s.keep>0&&t-s.last>=s.keep*1000){conn.send(0,{op:'ping'},t);s.last=t}
   while(conn.rx[0].length&&conn.rx[0][0].t<=t){const m=conn.rx[0].shift().data;if(m?.op==='message'){note('Réception · '+m.topic,undefined,{status:'reçu',in:m.payload.length});return [m.topic,m.payload]}}
   return null
  }
  case 'loop':{
   if(!up())return 0
   if(s.keep>0&&t-s.last>=s.keep*1000){conn.send(0,{op:'ping'},t);s.last=t}
   // Un seul message par appel, comme la bibliothèque.
   while(conn.rx[0].length&&conn.rx[0][0].t<=t){
    const m=conn.rx[0].shift().data
    if(m?.op!=='message')continue
    note('Réception · '+m.topic,undefined,{status:'reçu',in:m.payload.length})
    if(s.callback){const bytes=[...m.payload].map(x=>x.charCodeAt(0));yield* vm.flow(s.callback,[m.topic,bytes,bytes.length])}
    break
   }
   return +up()
  }
 }
 unknownNet(o.cls,op)
}
