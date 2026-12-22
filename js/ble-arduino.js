// Bibliothèque BLE du cœur Arduino pour ESP32 3.3, posée sur la radio simulée de ble.js.
// BLEDevice, BLEServer, BLEScan, BLEClient et leurs objets. Les fonctions onConnect(), onWrite(), onResult()…
// du programme sont appelées à l'heure de l'événement, comme par la tâche Bluetooth de la carte.

const bleClasses=['BLEServer','BLEService','BLECharacteristic','BLEDescriptor','BLE2901','BLE2902','BLEAdvertising','BLEAdvertisementData','BLEScan','BLEScanResults','BLEAdvertisedDevice','BLEClient','BLERemoteService','BLERemoteCharacteristic','BLERemoteDescriptor','BLEUUID','BLEAddress','BLESecurity','BluetoothSerial']
// Classes de base que le programme complète : class MesFonctions : public BLEServerCallbacks { … }
const bleParents=['BLEServerCallbacks','BLECharacteristicCallbacks','BLEDescriptorCallbacks','BLEAdvertisedDeviceCallbacks','BLEClientCallbacks','BLESecurityCallbacks']
const bleInts=['esp_power_level_t','esp_ble_power_type_t','esp_spp_cb_event_t','esp_ble_auth_req_t','esp_ble_io_cap_t','esp_gatt_perm_t','esp_ble_addr_type_t']
const bleStructs=['esp_ble_gatts_cb_param_t','ble_gap_conn_desc','esp_spp_cb_param_t','esp_bd_addr_t']
const bleStatuses=['SUCCESS_INDICATE','SUCCESS_NOTIFY','ERROR_INDICATE_DISABLED','ERROR_NOTIFY_DISABLED','ERROR_GATT','ERROR_NO_CLIENT','ERROR_NO_SUBSCRIBER','ERROR_INDICATE_TIMEOUT','ERROR_INDICATE_FAILURE']
const bleConstants={ESP_GATT_PERM_READ:1,ESP_GATT_PERM_WRITE:16,ESP_LE_AUTH_NO_BOND:0,ESP_LE_AUTH_BOND:1,ESP_LE_AUTH_REQ_MITM:4,ESP_LE_AUTH_REQ_SC_ONLY:8,ESP_LE_AUTH_REQ_SC_BOND:9,ESP_LE_AUTH_REQ_SC_MITM:12,ESP_LE_AUTH_REQ_SC_MITM_BOND:13,
 ESP_IO_CAP_OUT:0,ESP_IO_CAP_IO:1,ESP_IO_CAP_IN:2,ESP_IO_CAP_NONE:3,ESP_IO_CAP_KBDISP:4,ESP_BLE_ENC_KEY_MASK:1,ESP_BLE_ID_KEY_MASK:2,ESP_PWR_LVL_N12:0,ESP_PWR_LVL_N9:1,ESP_PWR_LVL_N6:2,ESP_PWR_LVL_N3:3,ESP_PWR_LVL_N0:4,ESP_PWR_LVL_P3:5,ESP_PWR_LVL_P6:6,ESP_PWR_LVL_P9:7,
 ESP_BLE_ADV_FLAG_LIMIT_DISC:1,ESP_BLE_ADV_FLAG_GEN_DISC:2,ESP_BLE_ADV_FLAG_BREDR_NOT_SPT:4,ESP_SPP_INIT_EVT:0,ESP_SPP_CLOSE_EVT:27,ESP_SPP_DATA_IND_EVT:30,ESP_SPP_WRITE_EVT:33,ESP_SPP_SRV_OPEN_EVT:34}
// Noms écrits avec « :: ». Un nombre est une constante, un texte une fonction de la carte.
function bleStatic(cls,name){
 if(cls==='BLEDevice')return 'BLEDevice.'+name
 if(cls==='BLECharacteristic'||cls==='BLEDescriptor'){const v={PROPERTY_BROADCAST:1,PROPERTY_READ:2,PROPERTY_WRITE_NR:4,PROPERTY_WRITE:8,PROPERTY_NOTIFY:16,PROPERTY_INDICATE:32}[name];if(v)return v;if(/^PROPERTY_(?:READ|WRITE)_/.test(name))return 0}
 if(cls==='BLECharacteristicCallbacks'||cls==='Status'){const k=bleStatuses.indexOf(name);if(k>=0)return k}
 return null
}
// Écritures du cœur ESP32 2.x, que le cœur 3.x refuse à la compilation. Beaucoup d'exemples les emploient encore.
function bleOld(source){
 if(!/\bBLE/.test(source))return
 const stop=(re,text)=>{const m=re.exec(source);if(m)throw Object.assign(Error(text),{line:source.slice(0,m.index).split('\n').length})}
 stop(/\bstd\s*::\s*string\s+\w+\s*=\s*[\w.()>-]*(?:->|\.)\s*(?:getValue|readValue|getName|getManufacturerData|toString)\s*\(/,'Depuis la version 3 du cœur ESP32, cette fonction rend un String. Écris String à la place de std::string.')
 stop(/\bBLEScanResults\s+\w+\s*=\s*[^;]*\bstart\s*\(/,'Depuis la version 3 du cœur ESP32, start() rend une adresse. Écris BLEScanResults *resultats = … puis resultats->getCount().')
}
// Type rendu : t texte, b oui ou non, d octets, f décimal, v rien, « =X » un objet X, « X » l'adresse d'un X. Sans mention : nombre.
const bleTypes={
 BLEDevice:{init:'b',createServer:'BLEServer',getServer:'BLEServer',createClient:'BLEClient',getScan:'BLEScan',getAdvertising:'BLEAdvertising',getAddress:'=BLEAddress',getInitialized:'b',toString:'t',deinit:'v',startAdvertising:'v',stopAdvertising:'v',setPower:'v',setSecurityCallbacks:'v',getDeviceName:'t'},
 BLEServer:{createService:'BLEService',getServiceByUUID:'BLEService',getAdvertising:'BLEAdvertising',isStarted:'b',start:'v',startAdvertising:'v',advertiseOnDisconnect:'v',setCallbacks:'v',disconnect:'v',removeService:'v',updateConnParams:'v',getPeerDevices:'x'},
 BLEService:{createCharacteristic:'BLECharacteristic',getCharacteristic:'BLECharacteristic',getUUID:'=BLEUUID',getServer:'BLEServer',start:'b',stop:'v',toString:'t',addCharacteristic:'v'},
 BLECharacteristic:{getValue:'t',getData:'d',getUUID:'=BLEUUID',getService:'BLEService',getDescriptorByUUID:'BLEDescriptor',toString:'t',setValue:'v',notify:'v',indicate:'v',addDescriptor:'v',setCallbacks:'v'},
 BLEDescriptor:{getValue:'d',getUUID:'=BLEUUID',getCharacteristic:'BLECharacteristic',toString:'t',setValue:'v',setAccessPermissions:'v',setCallbacks:'v'},
 BLEAdvertising:{start:'b',stop:'b',isAdvertising:'b',setAdvertisementData:'b',setScanResponseData:'b',removeServiceUUID:'b'},
 BLEAdvertisementData:{getPayload:'t'},
 BLEScan:{getResults:'BLEScanResults',stop:'b',isScanning:'b',clearResults:'v',erase:'v'},
 BLEScanResults:{getDevice:'=BLEAdvertisedDevice',dump:'v'},
 BLEAdvertisedDevice:{getName:'t',getAddress:'=BLEAddress',getManufacturerData:'t',getServiceData:'t',getServiceDataUUID:'=BLEUUID',getServiceUUID:'=BLEUUID',getScan:'BLEScan',getPayload:'d',toString:'t',isAdvertisingService:'b',isConnectable:'b',isScannable:'b',isLegacyAdvertisement:'b',haveName:'b',haveRSSI:'b',haveServiceUUID:'b',haveServiceData:'b',haveManufacturerData:'b',haveTXPower:'b',haveAppearance:'b'},
 BLEClient:{connect:'b',connectTimeout:'b',isConnected:'b',getService:'BLERemoteService',getServices:'x',getValue:'t',setValue:'v',getPeerAddress:'=BLEAddress',toString:'t',setMTU:'b',setClientCallbacks:'v',secureConnection:'b'},
 BLERemoteService:{getCharacteristic:'BLERemoteCharacteristic',getCharacteristics:'x',getClient:'BLEClient',getUUID:'=BLEUUID',getValue:'t',setValue:'v',toString:'t'},
 BLERemoteCharacteristic:{readValue:'t',readRawData:'d',readFloat:'f',writeValue:'b',registerForNotify:'v',getUUID:'=BLEUUID',getDescriptor:'BLERemoteDescriptor',getRemoteService:'BLERemoteService',toString:'t',canRead:'b',canWrite:'b',canWriteNoResponse:'b',canNotify:'b',canIndicate:'b',canBroadcast:'b'},
 BLERemoteDescriptor:{readValue:'t',writeValue:'b',getUUID:'=BLEUUID',getRemoteCharacteristic:'BLERemoteCharacteristic',toString:'t'},
 BLEUUID:{toString:'t',equals:'b',to128:'=BLEUUID',to16:'=BLEUUID'},BLEAddress:{toString:'t',equals:'b',getNative:'d'},BLESecurity:{},
 BluetoothSerial:{begin:'b',connect:'b',connected:'b',hasClient:'b',isReady:'b',isClosed:'b',disconnect:'b',readString:'t',readStringUntil:'t',parseFloat:'f',getBtAddressString:'t',setPin:'b',end:'v',flush:'v'}}
bleTypes.BLE2901=bleTypes.BLEDescriptor
bleTypes.BLE2902={...bleTypes.BLEDescriptor,getNotifications:'b',getIndications:'b',setNotifications:'v',setIndications:'v'}
function bleType(cls,op,args=[]){
 // start(durée, fonction, suite) rend la main tout de suite. start(durée, suite) attend la fin de la recherche.
 if(cls==='BLEScan'&&op==='start')return args.length>=3||['nullptr','NULL'].includes(args[1]?.v)||args[1]?.k==='name'&&!['true','false'].includes(args[1].v)?cppTypes.bool:{k:'ptr',of:{k:'net',cls:'BLEScanResults'}}
 if(cls==='BLEDevice'&&/^set|^add|^remove/.test(op)&&!bleTypes.BLEDevice[op])return cppTypes.int
 const t=bleTypes[cls]?.[op]
 if(t==='x')throw Error(cls+'.'+op+'() rend une liste C++ (std::map) que le studio n’imite pas. Demande un élément précis : getService(uuid) ou getCharacteristic(uuid).')
 return !t?cppTypes.long:{t:cppTypes.string,b:cppTypes.bool,f:cppTypes.float,v:cppTypes.void,d:{k:'ptr',of:{k:'int',bits:8,un:1}}}[t]||(t[0]==='='?{k:'net',cls:t.slice(1)}:{k:'ptr',of:{k:'net',cls:t}})
}

// ── Objets ─────────────────────────────────────────────────────────────
const bleHost=v=>v?.get&&!v.net&&!v.$?v.get():v
const bleObj=(cls,s)=>new NetObject(cls,s)
const bleId=u=>bleObj('BLEUUID',bleUuid(bleKey(u)))
const bleKey=v=>{v=bleHost(v);return v?.net?v.s:v}
const bleMacOf=v=>{v=bleHost(v);return v?.cls==='BLEAdvertisedDevice'?v.s.mac:v?.net?v.s.mac:Array.isArray(v)?macText(v).toLowerCase():bleMac(v)}
const bleNew=(cls,args)=>{
 const [a,b]=args.map(bleHost)
 switch(cls){
  case 'BLEUUID':return a==null?{text:'00000000'+bleBase,bits:16,empty:true}:{...bleUuid(bleKey(a))}
  case 'BLEAddress':{const mac=a==null?'00:00:00:00:00:00':bleMacOf(a);if(!/^(?:[\da-f]{2}:){5}[\da-f]{2}$/.test(mac))throw Error('Adresse Bluetooth incorrecte : « '+mac.slice(0,40)+' ». Écris-la 02:4a:5a:00:00:03.');return {mac}}
  case 'BLEAdvertisedDevice':return a?.net?{...a.s}:{mac:'00:00:00:00:00:00',got:bleRead([]),raw:[],rssi:0}
  case 'BLEAdvertisementData':return {bytes:[]}
  case 'BLEDescriptor':return {uuid:bleUuid(bleKey(a)),value:[],max:+b||100}
  case 'BLE2901':return {uuid:bleUuid('2901'),value:a==null?[]:bleBytes(netStr(a))}
  case 'BLE2902':return {uuid:bleUuid('2902'),value:[0,0]}
  case 'BLECharacteristic':return {uuid:bleUuid(bleKey(a)),props:+b||0,value:[],descs:[]}
  case 'BLEScanResults':return {list:new Map()}
  case 'BluetoothSerial':return {soft:true,timeout:1000,end:null,name:'',master:false,link:null,fn:null}
  default:return {}
 }
}
const bleEqual=(a,b)=>{a=bleHost(a);b=bleHost(b);return a?.net&&b?.net?a.cls==='BLEUUID'&&b.cls==='BLEUUID'?a.s.text===b.s.text:a.cls==='BLEAddress'&&b.cls==='BLEAddress'?a.s.mac===b.s.mac:a===b:a===b}
// Octets donnés à setValue() ou writeValue() : texte, tableau et sa taille, ou nombre selon son type.
function bleGiven(a,size,t){
 a=bleHost(a)
 if(Array.isArray(a)){const n=typeof size==='number'?size:(a.indexOf(0)+1||a.length+1)-1;return a.slice(0,n).map(b=>b&255)}
 if(a?.net)return bleBytes(a.cls==='BLEUUID'?a.s.text:a.s.mac||'')
 if(typeof a==='number'){
  const d=new DataView(new ArrayBuffer(8)),n=t?.k==='float'?t.f32?4:8:t?.bits===16&&t.un?2:4
  if(t?.k==='float')n===4?d.setFloat32(0,a,true):d.setFloat64(0,a,true);else d.setUint32(0,a>>>0,true)
  return [...new Uint8Array(d.buffer,0,n)]
 }
 const s=netStr(a),bytes=bleBytes(s);return typeof size==='number'&&size<bytes.length?bytes.slice(0,size):bytes
}
const bleNumber=(bytes,n)=>{let v=0;for(let k=0;k<n;k++)v+=(bytes[k]||0)*256**k;return v}

// ── Carte et moteur ────────────────────────────────────────────────────
function bleOf(vm){
 const type=vm.model||'esp',kind=bleBoards[type]
 if(!kind)throw Error('Cette carte n’a pas de Bluetooth LE. Choisis un ESP32 (sauf les S2 et P4).')
 if(kind==='btstack'&&!vm.pyBle)throw Error('La bibliothèque BLEDevice est celle des ESP32. Sur un Raspberry Pi Pico W, passe en MicroPython : module bluetooth.')
 vm.net=true;const lan=lanOf(vm);lan.run(netClock(vm));return bleNode(lan,netOwner(vm),kind)
}
// Événements dont l'heure est passée, pour netEvents().
function bleEvents(vm,until,out){
 const n=lanOf(vm).ble?.nodes.get(netOwner(vm))
 // Un événement daté plus tôt peut arriver après un autre : l'heure décide.
 if(n)for(let k=0;k<n.events.length;)if(n.events[k].t<=until)out.push({...n.events.splice(k,1)[0],ble:true});else k++
 if(vm.btCalls)out.push(...vm.btCalls.splice(0).map(e=>({...e,ble:true})))
 out.sort((a,b)=>a.t-b.t)
}
// Appel d'une fonction d'un objet du programme, s'il l'a écrite.
const bleCall=(vm,on,op,args)=>{if(on)vm.callOn?.(on,op,args)}
// Une attente dans une fonction appelée par le Bluetooth bloquerait la vraie carte.
function bleBusy(vm,op){if(vm.inEvent)throw Error(op+'() attend une réponse du Bluetooth. Elle bloque la vraie carte dans une fonction appelée par le Bluetooth (onResult, onConnect, notification). Note ce qu’il faut faire dans une variable, puis fais-le dans loop().')}
const bleParam=(link,node,extra={})=>{
 const mac=macBytes(bleOther(link,node).mac),id=link.sid||0
 return {connect:{conn_id:id,remote_bda:mac},disconnect:{conn_id:id,remote_bda:mac,reason:extra.reason||0},read:{conn_id:id,bda:mac},write:{conn_id:id,bda:mac,len:extra.bytes?.length||0,value:extra.bytes||[]},mtu:{conn_id:id,mtu:link.mtu},conn_handle:id,conn_itvl:link.every/1.25,peer_ota_addr:{val:mac,type:0},peer_id_addr:{val:mac,type:0}}
}
const bleState=vm=>vm.bleLib??={server:null,scan:null,adv:null,clients:[],ready:false}
function bleServerHooks(vm,node,o){
 const s=o.s,tell=(t,op,args,then)=>bleTell(node,t,()=>{bleCall(vm,s.on,op,args());then?.()})
 node.hook={
  connect(link,t){link.sid=s.next++;tell(t,'onConnect',()=>[o,bleParam(link,node)])},
  mtu(link,mtu,t){tell(t,'onMtuChanged',()=>[o,bleParam(link,node),mtu])},
  disconnect(link,reason,t){tell(t,'onDisconnect',()=>[o,bleParam(link,node,{reason})],()=>{if(s.again)bleAdvertise(vm,bleAdvObject(vm))})},
  read(c,link,t){const on=(c.char?c:c).on;if(on)bleTell(node,t,()=>bleCall(vm,on,'onRead',[c.obj,bleParam(link,node)]))},
  write(c,link,t,bytes){if(c.on)bleTell(node,t,()=>bleCall(vm,c.on,'onWrite',[c.obj,bleParam(link,node,{bytes})]))},
  subscribe(c,link,v,t){if(c.on)bleTell(node,t,()=>bleCall(vm,c.on,'onSubscribe',[c.obj,bleParam(link,node),v]))}
 }
}
function bleAdvObject(vm){return bleState(vm).adv??=bleObj('BLEAdvertising',{uuids:[],answer:true,min:0,max:0,appearance:0,custom:null,reply:null,connectable:true,name:null})}
function bleAdvertise(vm,o){
 const node=bleOf(vm),lan=lanOf(vm),t=netClock(vm),s=o.s,name=s.name??node.name,most=node.kind==='bluedroid'?4:3
 if(node.links.length>=most){node.notes.add('Déjà '+most+' appareils reliés : la carte n’en accepte pas plus.');return 0}
 const base={uuids:s.uuids,appearance:s.appearance},alone=bleAdvert(base),size=utf8(name).length,late=size&&size+2>31-alone.length&&s.answer
 let data=s.custom||(late?alone:bleAdvert({...base,name})),answer=s.reply||(s.answer?s.custom||late?bleAdvert({flags:0,name}):[]:null)
 if(s.uuids.filter(u=>u.bits===128).length>1)node.notes.add('Une annonce ne porte qu’un identifiant de 128 bits. Les autres services restent visibles après la connexion.')
 if(!s.custom&&!late&&size&&bleRead(data).name!==name)node.notes.add('Le nom « '+name+' » est coupé dans l’annonce : elle porte 31 octets. Appelle setScanResponse(true).')
 if(!s.custom&&late&&size>29)node.notes.add('Le nom « '+name+' » est coupé à 29 octets : c’est la place d’une réponse d’annonce.')
 if(!node.services.length&&s.connectable&&bleState(vm).server)node.notes.add('Le serveur s’annonce sans service. As-tu appelé service->start() ?')
 bleStart(lan,node,{data,answer,every:s.max?s.max*.625:node.kind==='bluedroid'?40:60,connectable:s.connectable,scannable:s.connectable||s.answer},t)
 return 1
}

function* bleDevice(vm,op,args){
 const [a]=args,node=bleOf(vm),lan=lanOf(vm),st=bleState(vm),t=netClock(vm)
 if(op==='init'){if(!st.ready){st.ready=true;node.name=netStr(a);node.mtu=bleMtu[node.kind];yield* netSleep(vm,100)}return 1}
 if(op==='getInitialized')return +st.ready
 if(!st.ready)throw Error('Appelle d’abord BLEDevice::init("nom"), avant BLEDevice::'+op+'().')
 switch(op){
  case 'createServer':
   if(!st.server){st.server=bleObj('BLEServer',{on:null,next:0,again:false,list:[],node});bleServerHooks(vm,node,st.server)}
   return st.server
  case 'getServer':return st.server||0
  case 'createClient':{const c=bleObj('BLEClient',{node,link:null,on:null,known:null,mac:'',mtu:23});st.clients.push(c);return c}
  case 'getScan':return st.scan??=bleObj('BLEScan',{node,on:null,again:false,active:false,interval:100,window:100,out:bleObj('BLEScanResults',{list:new Map()})})
  case 'getAdvertising':return bleAdvObject(vm)
  case 'startAdvertising':bleAdvertise(vm,bleAdvObject(vm));return 0
  case 'stopAdvertising':bleStop(lan,node,t);return 0
  case 'getAddress':return bleObj('BLEAddress',{mac:node.mac})
  case 'toString':return 'BD Address: '+node.mac
  case 'getDeviceName':return node.name
  case 'setMTU':{const v=Math.trunc(+a);if(!(v>=23&&v<=517))return 258;node.mtu=v;return 0}
  case 'getMTU':return node.mtu
  case 'deinit':bleOff(lan,node.owner,t);vm.bleLib=null;return 0
  case 'getPower':return 9
  case 'setPower':case 'setSecurityCallbacks':case 'setEncryptionLevel':case 'whiteListAdd':case 'whiteListRemove':case 'setCustomGapHandler':return 0
 }
 throw unknownBle('BLEDevice',op)
}
const unknownBle=(cls,op)=>Error(cls+' n’a pas de fonction '+op+'() dans le studio.')

// ── Méthodes ───────────────────────────────────────────────────────────
// Envoi vers les appareils reliés, avec les refus de la vraie bibliothèque.
function* bleNotify(vm,node,s,o,confirm){
 const lan=lanOf(vm),t=netClock(vm),say=function*(status,code=0){if(s.on)yield* vm.flowOn(s.on,'onStatus',[o,bleStatuses.indexOf(status),code])}
 if(!s.service?.up)throw Error('Le service de cette caractéristique n’est pas démarré : appelle service->start() avant '+(confirm?'indicate()':'notify()')+'.')
 if(s.on)yield* vm.flowOn(s.on,'onNotify',[o])
 const links=node.links.filter(l=>l.peer===node)
 if(!links.length){yield* say('ERROR_NO_CLIENT');return}
 const bit=confirm?2:1,cccd=bleCccd(s),free=node.kind==='bluedroid'&&!cccd
 if(!(s.props&(confirm?32:16))&&node.kind!=='bluedroid'){node.notes.add('La caractéristique '+bleShort(s.uuid)+' n’a pas la propriété '+(confirm?'PROPERTY_INDICATE':'PROPERTY_NOTIFY')+'.');yield* say(confirm?'ERROR_INDICATE_DISABLED':'ERROR_NOTIFY_DISABLED');return}
 const goals=links.filter(l=>free||(l.subs.get(s.handle)||0)&bit)
 if(!goals.length){yield* say(node.kind==='bluedroid'?confirm?'ERROR_INDICATE_DISABLED':'ERROR_NOTIFY_DISABLED':'ERROR_NO_SUBSCRIBER');return}
 for(const l of goals){
  let ok=!confirm
  bleSend(lan,node,s,l,s.value,confirm,t,()=>{ok=true})
  if(confirm)yield* netUntil(vm,()=>ok||!l.up,t+1000)
  yield* say(ok?confirm?'SUCCESS_INDICATE':'SUCCESS_NOTIFY':'ERROR_INDICATE_TIMEOUT')
 }
}
// Attend la fin d'une demande faite à l'autre côté.
function* bleAsk(vm,start){
 let got=null;start(r=>{got=r||{}})
 yield* netUntil(vm,()=>got,netClock(vm)+35000)
 return got||{error:14}
}
const bleFlat=u=>u.net?u.s:u
function* bleMethod(vm,s,op,args,o,ts=[]){
 const [a,b,c]=args,cls=o.cls
 if(cls==='BLEUUID')return ({toString:()=>s.empty?'<NULL>':s.text,equals:()=>+bleSame(s,bleKey(a)),to128:()=>bleId({text:s.text,bits:128}),to16:()=>bleId({text:s.text,bits:16}),bitSize:()=>s.bits}[op]||(()=>{throw unknownBle(cls,op)}))()
 if(cls==='BLEAddress')return ({toString:()=>s.mac,equals:()=>+(s.mac===bleMacOf(a)),getNative:()=>macBytes(s.mac),getType:()=>0}[op]||(()=>{throw unknownBle(cls,op)}))()
 if(cls==='BLESecurity'){bleOf(vm).notes.add('L’appairage (BLESecurity, code à six chiffres, chiffrement) n’est pas imité : toute connexion est acceptée.');return 0}
 if(cls==='BLEAdvertisedDevice')return bleFound(vm,s,op,a)
 if(cls==='BLEScanResults'){
  const list=[...s.list.values()]
  if(op==='getCount')return list.length
  if(op==='getDevice'){if(!list[+a])throw Error('getDevice('+(+a)+') : la recherche a trouvé '+list.length+' appareil'+(list.length>1?'s':'')+'.');return list[+a]}
  if(op==='dump')return 0
  throw unknownBle(cls,op)
 }
 if(cls==='BLEAdvertisementData'){
  const put=(type,bytes)=>{if(s.bytes.length+bytes.length+2>31)throw Error(op+'() : l’annonce dépasse 31 octets ('+(s.bytes.length+bytes.length+2)+'). Mets une partie dans la réponse, avec setScanResponseData().');s.bytes.push(...bleField(type,bytes));return 0},u=()=>bleUuid(bleKey(a)),kind=(x,y,z)=>({16:x,32:y,128:z})[u().bits]
  switch(op){
   case 'setName':return put(9,bleBytes(netStr(a)));case 'setShortName':return put(8,bleBytes(netStr(a)));case 'setFlags':return put(1,[+a&255])
   case 'setCompleteServices':return put(kind(3,5,7),bleUuidBytes(u()));case 'setPartialServices':return put(kind(2,4,6),bleUuidBytes(u()))
   case 'setServiceData':return put(kind(0x16,0x20,0x21),[...bleUuidBytes(u()),...bleRaw(b)]);case 'setManufacturerData':return put(0xff,bleRaw(a))
   case 'setAppearance':return put(0x19,[a&255,a>>8&255]);case 'addTxPower':return put(0x0a,[9]);case 'setPreferredParams':return put(0x12,[a&255,a>>8&255,b&255,b>>8&255])
   case 'addData':{const x=Array.isArray(a)?a.slice(0,+b||a.length):bleRaw(a);if(s.bytes.length+x.length>31)throw Error('L’annonce dépasse 31 octets.');s.bytes.push(...x);return 0}
   case 'getPayload':return bleText(s.bytes)
  }
  throw unknownBle(cls,op)
 }
 const node=bleOf(vm),lan=lanOf(vm),t=netClock(vm)
 switch(cls){
  case 'BLEServer':switch(op){
   case 'setCallbacks':s.on=bleHost(a);return 0
   case 'createService':{const v=bleObj('BLEService',{uuid:bleUuid(bleKey(a)),room:+b||15,chars:[],server:o,up:false});s.list.push(v);return v}
   case 'getServiceByUUID':return s.list.find(v=>bleSame(v.s.uuid,bleKey(a)))||0
   case 'removeService':{const v=bleHost(a);s.list=s.list.filter(x=>x!==v);node.services=node.services.filter(x=>x!==v?.s);return 0}
   case 'getAdvertising':return bleAdvObject(vm)
   case 'startAdvertising':bleAdvertise(vm,bleAdvObject(vm));return 0
   case 'advertiseOnDisconnect':s.again=!!a;return 0
   case 'getConnectedCount':return node.links.filter(l=>l.peer===node).length
   case 'getConnId':return Math.max(0,s.next-1)
   case 'getPeerMTU':return node.links.find(l=>l.sid===+a)?.mtu||23
   case 'disconnect':{const l=node.links.find(l=>l.sid===+a);if(l)bleClose(lan,l,node,t);return 0}
   case 'start':return 0
   case 'isStarted':return +node.services.length>0
   case 'updateConnParams':case 'requestConnParams':return 0
  }break
  case 'BLEService':switch(op){
   case 'createCharacteristic':case 'addCharacteristic':{
    const k=op[0]==='a'?bleHost(a):bleObj('BLECharacteristic',{uuid:bleUuid(bleKey(a)),props:+b||0,value:[],descs:[]})
    k.s.obj=k;k.s.home=o
    if(s.up)node.notes.add('La caractéristique '+bleShort(k.s.uuid)+' est créée après service->start() : les autres appareils ne la voient pas.');else s.chars.push(k.s)
    return op[0]==='a'?0:k
   }
   case 'getCharacteristic':return s.chars.find(k=>bleSame(k.uuid,bleKey(a)))?.obj||0
   case 'getUUID':return bleId(s.uuid)
   case 'getServer':return s.server
   case 'getHandle':return s.handle||0
   case 'start':{
    if(s.up)return 1
    // Bluedroid réserve un nombre d'adresses fixé par createService(). Ce qui dépasse n'existe pas.
    if(node.kind==='bluedroid'){
     let used=1;const kept=s.chars.filter(k=>(used+=2+k.descs.length)<=s.room)
     if(kept.length<s.chars.length){node.notes.add('Le service '+bleShort(s.uuid)+' manque de place : '+(s.chars.length-kept.length)+' caractéristique(s) ignorée(s). Demande plus d’adresses : createService(BLEUUID(…), '+Math.max(30,used)+').');s.chars=kept}
     for(const k of s.chars)if(k.props&48&&!bleCccd(k))node.notes.add('La caractéristique '+bleShort(k.uuid)+' peut avertir, mais il manque addDescriptor(new BLE2902()) : un téléphone ne pourra pas s’abonner.')
    }else for(const k of s.chars)if(k.props&48&&!bleCccd(k))k.descs.push({uuid:bleUuid('2902'),value:[0,0]})
    s.up=true;bleAdd(node,s);return 1
   }
   case 'stop':s.up=false;node.services=node.services.filter(x=>x!==s);return 0
   case 'toString':return 'UUID: '+s.uuid.text+', handle: 0x'+(s.handle||0).toString(16).padStart(2,'0')
  }break
  case 'BLECharacteristic':switch(op){
   case 'setValue':s.value=bleGiven(a,typeof b==='number'?b:null,ts[0]).slice(0,600);if(s.value.length>512)throw Error('setValue() : une caractéristique contient au plus 512 octets.');return 0
   case 'getValue':return bleText(s.value)
   case 'getData':return s.value.slice()
   case 'getLength':return s.value.length
   case 'getUUID':return bleId(s.uuid)
   case 'getHandle':return s.handle||0
   case 'getProperties':return s.props
   case 'getService':return s.home||0
   case 'setCallbacks':s.on=bleHost(a);return 0
   case 'addDescriptor':{const d=bleHost(a);d.s.obj=d;if(bleSame(d.s.uuid,'2902')&&node.kind!=='bluedroid'&&bleCccd(s))return 0;s.descs.push(d.s);return 0}
   case 'getDescriptorByUUID':{const d=s.descs.find(d=>bleSame(d.uuid,bleKey(a)));return d?d.obj??=bleObj('BLE2902',d):0}
   case 'notify':yield* bleNotify(vm,node,s,o,a===0||a===false);return 0
   case 'indicate':yield* bleNotify(vm,node,s,o,true);return 0
   case 'setReadProperty':case 'setWriteProperty':case 'setNotifyProperty':case 'setIndicateProperty':case 'setWriteNoResponseProperty':case 'setBroadcastProperty':{const bit={setReadProperty:2,setWriteProperty:8,setNotifyProperty:16,setIndicateProperty:32,setWriteNoResponseProperty:4,setBroadcastProperty:1}[op];s.props=a?s.props|bit:s.props&~bit;return 0}
   case 'setAccessPermissions':return 0
   case 'toString':return 'UUID: '+s.uuid.text+', handle : 0x'+(s.handle||0).toString(16).padStart(2,'0')
  }break
  case 'BLEDescriptor':case 'BLE2901':case 'BLE2902':switch(op){
   case 'setValue':case 'setDescription':s.value=bleGiven(a,typeof b==='number'?b:null,ts[0]);return 0
   case 'getValue':return s.value.slice()
   case 'getLength':return s.value.length
   case 'getUUID':return bleId(s.uuid)
   case 'getHandle':return s.handle||0
   case 'getCharacteristic':return s.char?.obj||0
   case 'setCallbacks':s.on=bleHost(a);return 0
   case 'setAccessPermissions':return 0
   case 'getNotifications':case 'getIndications':return +node.links.some(l=>(l.subs.get(s.char?.handle)||0)&(op==='getNotifications'?1:2))
   case 'setNotifications':case 'setIndications':{const bit=op==='setNotifications'?1:2;for(const l of node.links){const v=l.subs.get(s.char?.handle)||0;l.subs.set(s.char?.handle,a?v|bit:v&~bit)}return 0}
   case 'toString':return 'UUID: '+s.uuid.text+', handle: 0x'+(s.handle||0).toString(16).padStart(2,'0')
  }break
  case 'BLEAdvertising':switch(op){
   case 'addServiceUUID':{const u=bleUuid(bleKey(a));if(!s.uuids.some(x=>x.text===u.text))s.uuids.push(u);return 0}
   case 'removeServiceUUID':{const n=s.uuids.length;if(a==null)s.uuids=[];else s.uuids=s.uuids.filter(x=>!bleSame(x,bleKey(a)));return +(s.uuids.length<n)}
   case 'setScanResponse':s.answer=!!a;return 0
   case 'setMinInterval':s.min=+a;return 0
   case 'setMaxInterval':s.max=+a;return 0
   case 'setAppearance':s.appearance=+a;return 0
   case 'setName':s.name=netStr(a);return 0
   case 'setAdvertisementType':s.connectable=![2,3].includes(+a);return 0
   case 'setAdvertisementData':s.custom=bleHost(a).s.bytes.slice();return 1
   case 'setScanResponseData':s.reply=bleHost(a).s.bytes.slice();s.answer=true;return 1
   case 'start':return bleAdvertise(vm,o)
   case 'stop':bleStop(lan,node,t);return 1
   case 'isAdvertising':return +!!node.adv
   case 'reset':Object.assign(s,{uuids:[],answer:true,min:0,max:0,appearance:0,custom:null,reply:null,connectable:true,name:null});return 1
   case 'setMinPreferred':case 'setMaxPreferred':case 'setScanFilter':case 'setAdvertisementChannelMap':case 'addTxPower':case 'setPrivateAddress':return 0
  }break
  case 'BLEScan':return yield* bleScanMethod(vm,node,s,op,args)
  case 'BLEClient':case 'BLERemoteService':case 'BLERemoteCharacteristic':case 'BLERemoteDescriptor':return yield* bleRemote(vm,node,s,op,args,o,ts)
 }
 throw unknownBle(cls,op)
}
const bleRaw=v=>Array.isArray(v)?v.map(x=>x&255):[...netStr(v)].every(c=>c.charCodeAt(0)<256)?[...netStr(v)].map(c=>c.charCodeAt(0)):bleBytes(netStr(v))

// Appareil trouvé par une recherche.
function bleDeviceOf(r,scan){const raw=[...r.data,...(r.answer||[])];return bleObj('BLEAdvertisedDevice',{mac:r.mac,random:r.random,rssi:r.rssi,raw,got:bleRead(raw),connectable:r.connectable,scannable:r.scannable,scan})}
function bleFound(vm,s,op,a){
 const g=s.got
 switch(op){
  case 'getName':return g.name??''
  case 'getAddress':return bleObj('BLEAddress',{mac:s.mac})
  case 'getAddressType':return +!!s.random
  case 'getRSSI':return s.rssi
  case 'getTXPower':return g.power??0
  case 'getAppearance':return g.appearance??0
  case 'getManufacturerData':return String.fromCharCode(...(g.maker||[]))
  case 'getServiceUUID':return bleId(g.uuids[+a||0]||{text:'00000000'+bleBase,bits:16,empty:true})
  case 'getServiceUUIDCount':return g.uuids.length
  case 'getServiceData':return String.fromCharCode(...(g.services[+a||0]?.data||[]))
  case 'getServiceDataUUID':return bleId(g.services[+a||0]?.uuid||{text:'00000000'+bleBase,bits:16,empty:true})
  case 'getServiceDataCount':case 'getServiceDataUUIDCount':return g.services.length
  case 'isAdvertisingService':return +g.uuids.some(u=>bleSame(u,bleKey(a)))
  case 'haveName':return +(g.name!=null)
  case 'haveRSSI':return 1
  case 'haveServiceUUID':return +g.uuids.length>0?1:0
  case 'haveServiceData':return +(g.services.length>0)
  case 'haveManufacturerData':return +!!g.maker
  case 'haveTXPower':return +(g.power!=null)
  case 'haveAppearance':return +(g.appearance!=null)
  case 'isConnectable':return +!!s.connectable
  case 'isScannable':return +!!s.scannable
  case 'isLegacyAdvertisement':return 1
  case 'getPayload':return s.raw.slice()
  case 'getPayloadLength':return s.raw.length
  case 'getScan':return s.scan||0
  case 'toString':return 'Name: '+(g.name??'')+', Address: '+s.mac+(g.appearance!=null?', appearance: '+g.appearance:'')+(g.maker?', manufacturer data: '+g.maker.map(b=>b.toString(16).padStart(2,'0')).join(''):'')+
   g.uuids.map(u=>', serviceUUID: '+u.text).join('')+(g.power!=null?', txPower: '+g.power:'')+', rssi: '+s.rssi+g.services.map(x=>', serviceData: '+String.fromCharCode(...x.data)).join('')
 }
 throw unknownBle('BLEAdvertisedDevice',op)
}
function* bleScanMethod(vm,node,s,op,args){
 const [a,b,c]=args,lan=lanOf(vm),t=netClock(vm)
 switch(op){
  case 'setAdvertisedDeviceCallbacks':s.on=bleHost(a);s.again=!!b;return 0
  case 'setActiveScan':s.active=!!a;return 0
  case 'setInterval':s.interval=+a;return 0
  case 'setWindow':s.window=+a;return 0
  case 'clearResults':s.out.s.list.clear();return 0
  case 'erase':s.out.s.list.delete(bleMacOf(a));return 0
  case 'getResults':return s.out
  case 'isScanning':return +!!node.scan
  case 'stop':bleScanStop(lan,node,t);return 1
  case 'start':{
   const fn=typeof b==='string'&&b?b:null,free=args.length>=3||fn,again=free?!!c:!!b
   if(!free)bleBusy(vm,'start')
   if(node.scan)bleScanStop(lan,node,t)
   if(!again)s.out.s.list.clear()
   if(s.window>s.interval)node.notes.add('Recherche : la fenêtre (setWindow) doit rester inférieure ou égale à l’intervalle (setInterval).')
   if(!s.on&&s.again===false&&!s.active)node.notes.add('Recherche passive : les noms rangés dans la réponse de l’annonce restent invisibles. Appelle setActiveScan(true).')
   const seconds=Math.max(0,+a||0),mine=bleScanStart(lan,node,{until:seconds?t+seconds*1000:Infinity,interval:s.interval,window:s.window,active:s.active,again:s.again,
    found:r=>{
     const old=s.out.s.list.get(r.mac);if(old&&!s.again)return
     const d=bleDeviceOf(r,vm.bleLib?.scan);s.out.s.list.set(r.mac,d)
     if(s.on)bleTell(node,r.t,()=>{if(node.scan===mine||mine.kept)bleCall(vm,s.on,'onResult',[d])})
    },
    done:u=>{if(fn)node.events.push({t:u,name:fn,args:[s.out]})}},t)
   if(free)return 1
   yield* netUntil(vm,()=>node.scan!==mine,Infinity)
   return s.out
  }
 }
 throw unknownBle('BLEScan',op)
}

// ── Côté client : l'appareil relié et ce qu'il propose ─────────────────
function* bleRemote(vm,node,s,op,args,o,ts){
 const [a,b,c]=args,lan=lanOf(vm),t=netClock(vm),cls=o.cls
 if(cls==='BLEClient')switch(op){
  case 'setClientCallbacks':s.on=bleHost(a);return 0
  case 'connect':case 'connectTimeout':{
   bleBusy(vm,'connect')
   if(s.link?.up)return 0
   if(node.scan)bleScanStop(lan,node,t)
   s.mac=bleMacOf(a);s.known=null
   const wait=op==='connectTimeout'?b:c,limit=Math.min(30000,+wait>0?+wait:30000),r=yield* bleAsk(vm,done=>bleConnect(lan,node,s.mac,t,t+limit,(u,link)=>done({link})))
   if(!r.link)return 0
   s.link=r.link
   s.link.on={down:(l,why,u)=>bleTell(node,u,()=>{s.link=null;bleCall(vm,s.on,'onDisconnect',[o])}),notify:(k,bytes,confirm,u)=>{const x=s.known?.get(k.handle);if(x?.s.fn)node.events.push({t:u,name:x.s.fn,args:[x,bytes.slice(),bytes.length,confirm?0:1]})}}
   if(s.on)yield* vm.flowOn(s.on,'onConnect',[o])
   return +!!s.link?.up
  }
  case 'disconnect':if(s.link)bleClose(lan,s.link,node,t);return 0
  case 'isConnected':return +!!s.link?.up
  case 'getPeerAddress':return bleObj('BLEAddress',{mac:s.mac||'00:00:00:00:00:00'})
  case 'getRssi':return s.link?.up?bleRssi(lan,node,s.link.peer):0
  case 'getConnId':return s.link?.id||0
  case 'getMTU':return s.link?.mtu||23
  case 'setMTU':{const v=Math.trunc(+a);if(!(v>=23&&v<=517))return 0;if(s.link?.up){const l=s.link;l.ask=v;lan.at(bleSlot(l,bleSlot(l,t)),u=>{if(l.up)bleAgree(lan,l,u)});yield* netSleep(vm,2*l.every)}else node.mtu=v;return 1}
  case 'getService':{
   bleBusy(vm,op);const u=bleUuid(bleKey(a));if(!s.link?.up)return 0
   if(!s.known){const l=s.link,r=yield* bleAsk(vm,done=>bleDiscover(lan,l,l.peer.services.length,t,(_,ok)=>done({ok})));if(!r.ok)return 0;s.known=new Map();s.services=l.peer.services.map(v=>bleObj('BLERemoteService',{client:o,svc:v}))}
   return s.services.find(v=>v.s.svc.uuid.text===u.text)||0
  }
  case 'getValue':case 'setValue':{const v=yield* bleRemote(vm,node,s,'getService',[a],o,[]);if(!v)return '';return yield* bleRemote(vm,node,v.s,op,args.slice(1),v,ts.slice(1))}
  case 'secureConnection':node.notes.add('L’appairage n’est pas imité : toute connexion est acceptée.');return 1
  case 'toString':return 'peer address: '+s.mac+'\nServices:\n'+(s.services||[]).map(v=>'Service: uuid: '+v.s.svc.uuid.text+'\n').join('')
 }
 if(cls==='BLERemoteService'){
  const client=s.client.s
  switch(op){
   case 'getUUID':return bleId(s.svc.uuid)
   case 'getClient':return s.client
   case 'getHandle':return s.svc.handle
   case 'toString':return 'Service: uuid: '+s.svc.uuid.text+', start_handle: '+s.svc.handle+' 0x'+s.svc.handle.toString(16).padStart(4,'0')+', end_handle: '+s.svc.last+' 0x'+s.svc.last.toString(16).padStart(4,'0')
   case 'getCharacteristic':{
    bleBusy(vm,op);const u=bleUuid(bleKey(a));if(!client.link?.up)return 0
    if(!s.list){const l=client.link,r=yield* bleAsk(vm,done=>bleDiscover(lan,l,s.svc.chars.length,t,(_,ok)=>done({ok})));if(!r.ok)return 0;s.list=s.svc.chars.map(k=>{const x=bleObj('BLERemoteCharacteristic',{client:s.client,svc:o,c:k,fn:null});client.known?.set(k.handle,x);return x})}
    return s.list.find(x=>x.s.c.uuid.text===u.text)||0
   }
   case 'getValue':case 'setValue':{const x=yield* bleRemote(vm,node,s,'getCharacteristic',[a],o,[]);if(!x)return '';return yield* bleRemote(vm,node,x.s,op==='getValue'?'readValue':'writeValue',args.slice(1),x,ts.slice(1))}
  }
 }
 if(cls==='BLERemoteCharacteristic'||cls==='BLERemoteDescriptor'){
  const k=s.c,link=s.client.s.link,p=k.props
  switch(op){
   case 'canBroadcast':return +!!(p&1);case 'canRead':return +!!(p&2);case 'canWriteNoResponse':return +!!(p&4);case 'canWrite':return +!!(p&8);case 'canNotify':return +!!(p&16);case 'canIndicate':return +!!(p&32)
   case 'getUUID':return bleId(k.uuid)
   case 'getHandle':return k.handle
   case 'getRemoteService':return s.svc
   case 'getRemoteCharacteristic':return s.from
   case 'readValue':case 'readRawData':case 'readUInt8':case 'readUInt16':case 'readUInt32':case 'readFloat':{
    bleBusy(vm,op)
    const r=link?.up?yield* bleAsk(vm,done=>bleGet(lan,link,k.handle,t,(_,x)=>done(x))):{error:14},v=r.bytes||[]
    s.raw=v
    return op==='readValue'?bleText(v):op==='readRawData'?v.slice():op==='readFloat'?v.length>=4?new DataView(Uint8Array.from(v).buffer).getFloat32(0,true):0:v.length>=({readUInt8:1,readUInt16:2,readUInt32:4})[op]?bleNumber(v,{readUInt8:1,readUInt16:2,readUInt32:4}[op]):0
   }
   case 'getRawDataLength':case 'getLength':return s.raw?.length||0
   case 'writeValue':{
    if(!link?.up)return 0
    const list=Array.isArray(bleHost(a)),one=typeof a==='number'&&ts[0]?.k!=='float',answer=!!(list?c:b)||bleGiven(a,list?+b:null,ts[0]).length>link.mtu-3,bytes=one?[a&255]:bleGiven(a,list&&typeof b==='number'?b:null,ts[0])
    if(!answer){blePut(lan,link,k.handle,bytes,false,t);return 1}
    bleBusy(vm,op)
    const r=yield* bleAsk(vm,done=>blePut(lan,link,k.handle,bytes,true,t,(_,x)=>done(x)));return +!r.error
   }
   case 'registerForNotify':{
    s.fn=typeof a==='string'&&a?a:null
    const d=bleCccd(k);if(!d||!link?.up)return 0
    bleBusy(vm,op)
    const bit=s.fn?args.length<2||b?1:2:0
    yield* bleAsk(vm,done=>blePut(lan,link,d.handle,[bit,0],true,t,(_,x)=>done(x)));return 0
   }
   case 'getDescriptor':{const d=k.descs.find(d=>bleSame(d.uuid,bleKey(a)));return d?bleObj('BLERemoteDescriptor',{client:s.client,c:d,from:o}):0}
   case 'setAuth':return 0
   case 'toString':return cls==='BLERemoteDescriptor'?'handle: '+k.handle+', uuid: '+k.uuid.text:'Characteristic: uuid: '+k.uuid.text+', handle: '+k.handle+' 0x'+k.handle.toString(16).padStart(4,'0')+', props: '+[['broadcast',1],['read',2],['write_nr',4],['write',8],['notify',16],['indicate',32]].map(([n,m])=>n+': '+ +!!(p&m)).join(', ')
  }
 }
 throw unknownBle(cls,op)
}

// ── Bluetooth classique : liaison série (BluetoothSerial, ESP32 d'origine) ──
// Un nom, une liaison, des octets dans les deux sens. Le téléphone du studio peut s'y relier.
const btAir=lan=>lan.bt??=new Map()
function btOpen(vm,s,name){
 const type=vm.model||'esp'
 if(!['esp','esp38'].includes(type))throw Error('Le Bluetooth classique (BluetoothSerial) n’existe que sur l’ESP32 d’origine. Sur cette carte, utilise le Bluetooth LE : BLEDevice.h.')
 vm.net=true;const lan=lanOf(vm);lan.run(netClock(vm))
 s.name=name||'ESP32';s.end={buf:''};s.owner=netOwner(vm);s.vm=vm;btAir(lan).set(s.owner,s)
}
function btPair(lan,a,b,t){for(const [x,y] of [[a,b],[b,a]]){x.link={with:y,due:t};x.end??={buf:''}}for(const x of [a,b])if(x.fn)btTell(lan,x,t,34,{srv_open:{status:0}});log(lan,{t,owner:a.owner,proto:'Bluetooth série',dest:b.name,what:'Connexion',status:'établie'})}
function btPart(lan,a,t){const b=a.link?.with;if(!b)return;a.link=b.link=null;for(const x of [a,b])if(x.fn)btTell(lan,x,t,27,{close:{status:0}});log(lan,{t,owner:a.owner,proto:'Bluetooth série',dest:b.name,what:'Déconnexion',status:'fermée'})}
// Carte éteinte : son nom disparaît et l'autre côté est prévenu.
function btOff(lan,owner,t){const s=lan.bt?.get(owner);if(!s)return;btPart(lan,s,t);lan.bt.delete(owner);s.end=null}
function btTell(lan,s,t,id,param){if(s.vm)(s.vm.btCalls??=[]).push({t,name:s.fn,args:[id,param]})}
function btSend(lan,s,bytes,t){
 const goal=s.link?.with;if(!goal||!bytes.length)return 0
 const at=Math.max(s.link.due,t+15)+bytes.length*8/700;s.link.due=at // 15 ms de trajet, puis environ 700 kbit/s.
 lan.at(at,u=>{if(!goal.end)return;goal.end.buf=(goal.end.buf+String.fromCharCode(...bytes)).slice(-2048);goal.got?.(bytes,u);if(goal.fn)btTell(lan,goal,u,30,{data_ind:{len:bytes.length,data:bytes.slice()}})})
 log(lan,{t,owner:s.owner,proto:'Bluetooth série',dest:goal.name,what:'Envoi',status:bleShow(bytes).slice(0,90),out:bytes.length});return bytes.length
}
function* btMethod(vm,s,op,args,o){
 const [a,b]=args,lan=lanOf(vm),t=netClock(vm);lan.run(t)
 switch(op){
  case 'begin':btOpen(vm,s,typeof a==='number'?'':netStr(a));s.master=!!b;yield* netSleep(vm,100);return 1
  case 'end':btPart(lan,s,t);btAir(lan).delete(s.owner);s.end=null;return 0
  case 'print':case 'write':return btSend(lan,s,typeof a==='number'?[a&255]:Array.isArray(a)?a.slice(0,b??a.length).map(x=>x&255):bleBytes(netStr(a)),t)
  case 'hasClient':case 'connected':if(op==='connected'&&+a>0)yield* netUntil(vm,()=>s.link,t+ +a);return +!!s.link
  case 'isReady':return +!!s.end
  case 'isClosed':return +!s.link
  case 'connect':{
   if(!s.master)throw Error('connect() demande le mode maître : SerialBT.begin("nom", true).')
   const v=bleHost(a),name=v?.net||Array.isArray(v)?null:netStr(v),find=()=>[...btAir(lan).values()].find(x=>x!==s&&!x.link&&!x.master&&(name!=null?x.name===name:true))
   const got=yield* netUntil(vm,u=>u>=t+800&&find(),t+10000)
   if(!got||s.link)return +!!s.link
   btPair(lan,s,got,netClock(vm));return 1
  }
  case 'disconnect':btPart(lan,s,t);return 1
  case 'register_callback':s.fn=typeof a==='string'?a:null;return 0
  case 'setTimeout':s.timeout=+a;return 0
  case 'flush':return 0
  case 'getBtAddressString':return '02:4a:5a:00:00:'+(bleNode(lan,s.owner,'bluedroid').n+2).toString(16).padStart(2,'0')
  case 'setPin':case 'enableSSP':case 'disableSSP':case 'onConfirmRequest':case 'onAuthComplete':case 'confirmReply':case 'onKeyRequest':case 'respondPasskey':return 1
  case 'discover':case 'discoverAsync':case 'getScanResults':case 'onData':throw unknownBle('BluetoothSerial',op)
 }
 if(!s.end){if(/^(?:available|peek|read)/.test(op))return op==='read'||op==='peek'?-1:op.startsWith('readString')?'':0}
 return yield* serialMethod(vm,s,op,args,o)
}
