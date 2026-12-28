// Bibliothèque Zigbee du cœur Arduino pour ESP32 3.3, posée sur le réseau simulé de zigbee.js.
// Zigbee.begin(), ZigbeeLight, ZigbeeSwitch, ZigbeeTempSensor, ZigbeeThermostat et leurs variantes.
// Les fonctions du programme (onLightChange, onTempReceive…) sont appelées à l'heure du message, comme par la tâche Zigbee.

const zbClasses=['ZigbeeCore',...Object.keys(zbKinds)]
// Classes de la vraie bibliothèque que le studio n'imite pas : le message le dit au lieu de parler de faute de frappe.
const zbMissing=['ZigbeeAnalog','ZigbeeBinary','ZigbeeMultistate','ZigbeeWindowCovering','ZigbeeElectricalMeasurement','ZigbeeFanControl','ZigbeeHeatPump']
const zbInts=['zigbee_role_t','zb_power_source_t','ZigbeeLevelStepDirection','ZigbeeWindowCoveringType']
const zbStructs=['zigbee_scan_result_t','zb_device_params_t','esp_zb_zcl_addr_t','esp_zb_ieee_addr_t','esp_zb_radio_config_t','esp_zb_host_config_t']
const zbConstants={ZIGBEE_COORDINATOR:0,ZIGBEE_ROUTER:1,ZIGBEE_END_DEVICE:2,ZB_SCAN_RUNNING:-1,ZB_SCAN_FAILED:-2,ZB_POWER_SOURCE_UNKNOWN:0,ZB_POWER_SOURCE_MAINS:1,ZB_POWER_SOURCE_BATTERY:3,
 ZIGBEE_LEVEL_STEP_UP:0,ZIGBEE_LEVEL_STEP_DOWN:1,ESP_ZB_TRANSCEIVER_ALL_CHANNELS_MASK:0x07fff800,ZB_BEGIN_TIMEOUT_DEFAULT:30000,
 ZIGBEE_COLOR_CAPABILITY_HUE_SATURATION:1,ZIGBEE_COLOR_CAPABILITY_X_Y:8,ZIGBEE_COLOR_CAPABILITY_COLOR_TEMP:16}
// Type rendu : b oui ou non, t texte, f décimal, v rien, l liste. Sans mention : nombre.
const zbReturns={begin:'b',start:'v',stop:'v',initialized:'b',started:'b',connected:'b',bound:'b',addEndpoint:'b',setManufacturerAndModel:'b',setPowerSource:'b',setBatteryPercentage:'b',setBatteryVoltage:'b',reportBatteryPercentage:'b',
 getLightState:'b',getPowerOutletState:'b',getBoundDevices:'l',readManufacturer:'t',readModel:'t',formatIEEEAddress:'t',formatShortAddress:'t',getScanResult:'l',enrolled:'b',epAllowMultipleBinding:'b',isDeviceBound:'b',addHumiditySensor:'v',addTimeCluster:'b'}
// esp_zb_cfg_t : les réglages de départ, avec les champs et les valeurs de ZigbeeCore.h.
const zbInt=(name,bits=32)=>({name,type:{k:'int',bits,un:1}}),zbPart=(name,type)=>({name,type:{k:'obj',name:type}}),zbFields=(name,fields)=>[name,{name,fields,methods:new Map(),ctors:[]}]
const zbConfigs=()=>[zbFields('esp_zb_zczr_cfg_t',[zbInt('max_children',8)]),zbFields('esp_zb_zed_cfg_t',[zbInt('ed_timeout',8),zbInt('keep_alive')]),
 zbFields('zb_nwk_cfg_t',[zbPart('zczr_cfg','esp_zb_zczr_cfg_t'),zbPart('zed_cfg','esp_zb_zed_cfg_t')]),
 zbFields('esp_zb_cfg_t',[zbInt('esp_zb_role'),zbInt('install_code_policy',8),zbPart('nwk_cfg','zb_nwk_cfg_t')])]
const zbConfigNew=role=>({$:'esp_zb_cfg_t',esp_zb_role:role,install_code_policy:0,nwk_cfg:{$:'zb_nwk_cfg_t',zczr_cfg:{$:'esp_zb_zczr_cfg_t',max_children:10},zed_cfg:{$:'esp_zb_zed_cfg_t',ed_timeout:0,keep_alive:3000}}})
function zbType(cls,op){
 // getLightState() lit une valeur ici, ou la demande à l'ampoule quand c'est un interrupteur.
 if(/Switch$/.test(cls)&&/^get(?:Light|Temp)/.test(op))return cppTypes.void
 const t=zbReturns[op]||(/^(?:set|report|request|restore)/.test(op)?'b':'')
 return {b:cppTypes.bool,t:cppTypes.string,f:cppTypes.float,v:cppTypes.void,l:{k:'arr',of:cppTypes.dyn,list:true}}[t]||cppTypes.long
}
function zbNew(cls,args){
 if(cls==='ZigbeeCore')return {}
 return {ep:zbEndpoint(cls,+args.find(a=>typeof a==='number')||0),cb:{},manual:false,multi:false,enrolled:false}
}
const zbAddr=n=>({addr_type:0,u:Object.assign([],{short_addr:n.zb?.short??0xffff,ieee_addr:[...n.eui].reverse()})})
const zbDevice=l=>({ieee_addr:[...l.node.eui].reverse(),endpoint:l.number,short_addr:l.node.zb?.short??0xffff})
const zbNote=(node,text)=>{node.notes.add(text)}
const zbAsync=(vm,node,name,args,t)=>{if(name)radioTell(node,t,()=>airCall(vm,name,args))}

// ── L'objet Zigbee ─────────────────────────────────────────────────────
function* zbCore(vm,o,op,args){
 const node=airCheck(vm,'Zigbee'),lan=lanOf(vm),z=zbState(node,2),t=netClock(vm),[a,b]=args
 switch(op){
  case 'begin':{
   if(z.started||z.busy){zbNote(node,'Zigbee.begin() est appelé deux fois : le second appel est ignoré.');return 0}
   airBusy(vm,'Zigbee.begin','Zigbee')
   if(node.th?.up)throw Error('Zigbee et Thread se partagent la même radio. Ce programme lance déjà Thread : choisis l’un des deux.')
   const held=a?.get&&!a.$?a.get():a,cfg=held?.$==='esp_zb_cfg_t'?held:null,role=cfg?cfg.esp_zb_role:a==null?2:+a
   // Un objet en veille interroge son relais à ce rythme (keep_alive, 3 s au départ).
   z.poll=Math.max(100,cfg?.nwk_cfg.zed_cfg.keep_alive||3000);node.poll=role===2&&z.idle===false?{from:t,every:z.poll}:null
   if(![0,1,2].includes(role))throw Error('Rôle Zigbee inconnu. Écris ZIGBEE_COORDINATOR, ZIGBEE_ROUTER ou ZIGBEE_END_DEVICE.')
   if(!z.eps.length)zbNote(node,'Aucun point d’accès : appelle Zigbee.addEndpoint(&objet) avant Zigbee.begin().')
   if(b)zbLeave(lan,node,t)
   z.role=role;z.busy=true;zbMeet(vm,lan,node)
   let done=false;zbStart(lan,node,t,()=>{done=true})
   yield* netUntil(vm,()=>done,t+(z.timeout??30000));z.busy=false
   return +done
  }
  case 'initialized':case 'started':return +z.started
  case 'connected':return +(z.started&&z.connected)
  case 'getRole':return z.role
  case 'addEndpoint':{
   const ep=(a?.get&&!a.net?a.get():a)?.s?.ep
   if(!ep)throw Error('Zigbee.addEndpoint() attend l’adresse d’un objet Zigbee : Zigbee.addEndpoint(&lampe).')
   if(z.started||z.busy)throw Error('Ajoute les points d’accès avant Zigbee.begin(). Ensuite, la carte les a déjà annoncés.')
   if(!(ep.number>=1&&ep.number<=240))throw Error('Le numéro de point d’accès va de 1 à 240. Exemple : ZigbeeLight lampe(10);')
   if(z.eps.some(e=>e.number===ep.number))throw Error('Deux objets portent le numéro de point d’accès '+ep.number+'. Donne un numéro à chacun.')
   zbAdd(node,ep);return 1
  }
  case 'setPrimaryChannelMask':if(!airChannels(+a).length)throw Error('Ce masque ne contient aucun canal de 11 à 26. Exemple pour le canal 15 : 1 << 15.');z.mask=+a>>>0;return 1
  case 'setScanDuration':z.duration=Math.max(1,Math.min(4,+a||3));return 1
  case 'setTimeout':z.timeout=+a;return 1
  case 'setRebootOpenNetwork':z.reopen=+a;return 1
  case 'openNetwork':if(!z.net)return 0;zbOpenNet(lan,node,+a,t);return 1
  case 'closeNetwork':if(!z.net)return 0;zbOpenNet(lan,node,0,t);return 1
  case 'allowMultiEndpointBinding':z.every=!!a;return 1
  case 'getMultiEndpointBinding':return +!!z.every
  case 'scanNetworks':{
   if(!z.started)return 0
   const mask=a==null?0x07fff800:+a,length=zbScanTime(mask,b??5),scan=z.scan={end:t+length,list:null}
   lan.at(scan.end,u=>{scan.list=airOf(lan).zb.filter(n=>n!==z.net&&(mask>>>n.channel)&1&&zbMembers(n).some(m=>zbRelay(m)&&airReach(m,node))).map(n=>({short_pan_id:n.pan,logic_channel:n.channel,permit_joining:+zbOpen(n,u),router_capacity:+(n.nodes.length<zbCount),end_device_capacity:+(n.nodes.length<zbCount),extended_pan_id:[...n.ext].reverse()}))
    zbLog(lan,u,node,'Recherche de réseaux',{status:scan.list.length+' trouvé'+(scan.list.length>1?'s':''),ms:length})})
   return 1
  }
  case 'scanComplete':lan.run(t);return !z.scan?-2:z.scan.list?z.scan.list.length:-1
  case 'getScanResult':return z.scan?.list||[]
  case 'scanDelete':z.scan=null;return 1
  case 'factoryReset':zbLeave(lan,node,t);if(a==null||a){vm.restart='Zigbee.factoryReset()';vm.wake+=1}return 1
  case 'stop':node.paused=true;node.up=false;return 1
  case 'start':node.paused=false;node.up=true;return 1
  case 'formatIEEEAddress':return airEui([...a].slice(0,8).reverse())
  case 'formatShortAddress':return '0x'+(+a&0xffff).toString(16).toUpperCase().padStart(4,'0')
  case 'setRxOnWhenIdle':z.idle=!!a;return 0
  case 'getRxOnWhenIdle':return +(z.idle!==false)
  case 'setDebugMode':case 'getDebugMode':case 'setRadioConfig':case 'setHostConfig':case 'onGlobalDefaultResponse':case 'setNVRAMChannelMask':return 1
 }
 throw Error('Zigbee.'+op+'() n’est pas imitée par le studio.')
}
// Un appareil se présente au coordinateur : ses commandes cherchent ce qu'elles savent piloter.
function zbMeet(vm,lan,node){
 const z=node.zb
 z.hook.announce=(from,t)=>{
  if(z.role)return
  for(const ep of z.eps){
   const s=ep.obj;if(!ep.kind.asks||s.manual||ep.links.length&&!s.multi||ep.links.some(l=>l.node===from))continue
   lan.at(t+45,u=>{
    const want=ep.cls==='ZigbeeColorDimmerSwitch'?['on','level','color']:ep.kind.asks,match=from.zb?.eps.find(e=>want.every(k=>zbHas(e,k)))||ep.cls==='ZigbeeThermostat'&&from.zb?.eps.find(e=>want.some(k=>zbHas(e,k)))
    if(!match){zbNote(node,airWho(from)+' ne propose pas ce que « '+ep.kind.label.toLowerCase()+' » sait commander.');return}
    zbBind(ep,{node:from,number:match.number});if(ep.cls==='ZigbeeThermostat')zbBind(match,{node,number:ep.number})
    zbLog(lan,u,node,'Lien créé',{dest:airWho(from),status:ep.kind.label+' vers '+match.kind.label.toLowerCase()})
   })
   if(!z.every)break
  }
 }
}

// ── Les objets ─────────────────────────────────────────────────────────
// Ce que la radio change ou demande est rendu au programme par ses fonctions.
function zbHook(vm,lan,node,s){
 const ep=s.ep,cb=s.cb,v=ep.v;ep.obj=s
 const light=t=>{
  const rgb=v.color||[]
  if(ep.cls==='ZigbeePowerOutlet')zbAsync(vm,node,cb.onPowerOutletChange,[v.on],t)
  else if(ep.cls==='ZigbeeLight')zbAsync(vm,node,cb.onLightChange,[v.on],t)
  else if(ep.cls==='ZigbeeDimmableLight')zbAsync(vm,node,cb.onLightChange,[v.on,v.level],t)
  else if(ep.mode==='warmth')zbAsync(vm,node,cb.onLightChangeTemp,[v.on,v.level,v.warmth],t)
  else{zbAsync(vm,node,cb.onLightChangeRgb||cb.onLightChange,[v.on,...rgb,v.level],t);if(cb.onLightChangeHsv){const [h,q]=zbHsv(rgb);zbAsync(vm,node,cb.onLightChangeHsv,[v.on,h,q,v.level],t)}}
 }
 ep.hook={
  change(order,t,old){for(const k of ['on','level','color','warmth'])if(k in v&&zbLogic(v[k])!==zbLogic(old[k]))light(t)},
  identify(seconds,t){if(cb.onIdentify)for(let k=seconds;k>=0;k--)lan.at(t+(seconds-k)*1000,u=>{if(node.up)zbAsync(vm,node,cb.onIdentify,[k],u)})},
  value(from,key,value,t){
   const src=[from.number,zbAddr(from.node)],call=(name,...x)=>{zbAsync(vm,node,cb[name],x,t);zbAsync(vm,node,cb[name+'WithSource'],[...x,...src],t)}
   if(key==='temp')call('onTempReceive',value);else if(key==='hum')call('onHumidityReceive',value)
   else if(key==='on')call('onLightStateChange',+value);else if(key==='level')call('onLightLevelChange',value);else if(key==='color')call('onLightColorChange',...value)
  }}
}
function zbHsv([r,g,b]){const m=Math.max(r,g,b),d=m-Math.min(r,g,b),h=!d?0:m===r?((g-b)/d+6)%6:m===g?(b-r)/d+2:(r-g)/d+4;return [Math.round(h/6*254),m?Math.round(d/m*254):0,m]}
const zbSensors={ZigbeeTempSensor:'temp',ZigbeePressureSensor:'press',ZigbeeFlowSensor:'flow',ZigbeeCarbonDioxideSensor:'co2',ZigbeePM25Sensor:'pm25',ZigbeeWindSpeedSensor:'wind',ZigbeeIlluminanceSensor:'lux',ZigbeeOccupancySensor:'occ'}
const zbSetters={setTemperature:'temp',setHumidity:'hum',setPressure:'press',setFlow:'flow',setCarbonDioxide:'co2',setPM25:'pm25',setWindSpeed:'wind',setIlluminance:'lux',setOccupancy:'occ'}
const zbReports={reportTemperature:'temp',reportHumidity:'hum',reportWindSpeed:'wind'}
const zbStep=(key,v)=>{const s=zbValues[key].step;return s?Math.trunc(+(v/s).toFixed(6))*s:v}
const zbRound=(key,v)=>+zbStep(key,+v).toFixed(4)

function* zbMethod(vm,o,op,args,ts){
 if(o.cls==='ZigbeeCore')return yield* zbCore(vm,o,op,args)
 const s=o.s,ep=s.ep,cb=s.cb,cls=ep.cls,[a,b,c,d,e]=args,node=airCheck(vm,'Zigbee'),lan=lanOf(vm),t=netClock(vm),z=zbState(node,2)
 if(!ep.hook)zbHook(vm,lan,node,s)
 const live=z.started&&ep.node===node,all=ep.links,later=text=>{zbNote(node,text);return 0}
 if(/^on[A-Z]/.test(op)){cb[op==='onConfigReceive'?'onTempConfigReceive':op==='onDefaultResponse'?'_':op]=args[0]?String(a):null;return 0}
 switch(op){
  case 'getEndpoint':return ep.number
  case 'setManufacturerAndModel':if(netStr(a).length>32||netStr(b).length>32)return later('Nom du fabricant ou du modèle trop long : 32 caractères au plus.');ep.maker=netStr(a);ep.model=netStr(b);return 1
  case 'setPowerSource':ep.power=+a;if(+a===3)ep.v.battery=+b||100;return 1
  case 'setBatteryPercentage':if(!zbHas(ep,'battery'))return later('Déclare la pile avant Zigbee.begin() : setPowerSource(ZB_POWER_SOURCE_BATTERY, 100).');zbSet(lan,ep,'battery',Math.max(0,Math.min(100,+a)),t);return 1
  case 'reportBatteryPercentage':return zbHas(ep,'battery')&&live?+(zbReport(lan,ep,'battery',t)>=0):0
  case 'setBatteryVoltage':case 'setVersion':case 'addTimeCluster':case 'addOTAClient':case 'setIASClientEndpoint':case 'setSensorType':case 'setLightColorCapabilities':case 'setLightColorTemperatureRange':case 'clearBoundDevices':if(op==='clearBoundDevices')ep.links=[];return 1
  case 'requestOTAUpdate':case 'getTime':case 'setTime':case 'getTimezone':case 'setTimezone':throw Error(cls+'.'+op+'() n’est pas imitée : le réseau Zigbee du studio ne porte ni l’heure ni les mises à jour.')
  case 'bound':return +(all.length>0)
  case 'getBoundDevices':return all.map(zbDevice)
  case 'printBoundDevices':vm.call('Serial.print',['Bound devices:\r\n'+all.map(l=>'Device on endpoint '+l.number+', short address: 0x'+(l.node.zb?.short??0xffff).toString(16)+', ieee address: '+airEui(l.node.eui)+'\r\n').join('')]);return 0
  case 'allowMultipleBinding':s.multi=!!a;return 0
  case 'epAllowMultipleBinding':return +s.multi
  case 'setManualBinding':s.manual=!!a;return 0
  case 'readManufacturer':case 'readModel':{
   if(args.length<3)throw Error(op+'() attend trois valeurs : le point d’accès, l’adresse courte et l’adresse longue (ieee_addr).')
   airBusy(vm,op,'Zigbee');const goal=zbTo(node,args)||all[0];if(!goal)return ''
   let got=null;zbRead(lan,node,goal,op==='readModel'?'model':'maker',t,(u,v)=>{got={v:v||''}});yield* netUntil(vm,()=>got,t+10000);return got?.v||''
  }
 }
 // Capteurs : une valeur gardée ici, envoyée par un rapport.
 if(zbSetters[op]&&zbHas(ep,zbSetters[op])){const k=zbSetters[op];zbSet(lan,ep,k,k==='occ'?+!!a:zbRound(k,a),t);return 1}
 if(zbSensors[cls]||zbReports[op]){
  const k=/Humidity/.test(op)?'hum':zbSensors[cls]
  switch(op){
   case 'addHumiditySensor':ep.v.hum=+d||0;ep.range.hum=[+a||0,b??100,+c||0];return 0
   case 'setMinMaxValue':(ep.range[k]??=[0,0,0]).splice(0,2,+a,+b);return 1
   case 'setTolerance':(ep.range[k]??=[0,0,0])[2]=+a;return 1
   case 'setDefaultValue':ep.v[k]=zbRound(k,a);return 1
   case 'setReporting':case 'setHumidityReporting':if(!live)return later(op+'() se règle après Zigbee.begin().');if(!zbHas(ep,k))return 0;zbReporting(lan,ep,k,+a,+b,+c,t);return 1
   case 'report':case 'reportTemperature':case 'reportHumidity':case 'reportWindSpeed':{
    if(!live)return later(op+'() ne part pas : Zigbee.begin() n’a pas encore réussi.')
    if(!all.length)zbNote(node,'Rapport sans destinataire : aucun appareil n’est encore relié à ce capteur.')
    for(const key of op==='report'?Object.keys(ep.v).filter(x=>x!=='battery'):[k])if(zbHas(ep,key))zbReport(lan,ep,key,t);return 1
   }
  }
 }
 // Contact, poignée et vibration : il faut d'abord être inscrit auprès de la centrale.
 if(zbHas(ep,'zone'))switch(op){
  case 'requestIASZoneEnroll':case 'restoreIASZoneEnroll':{
   const hub=z.net?.coord;if(!live||!hub)return 0
   if(!hub.hub){zbNote(node,'Un contact s’inscrit auprès d’une centrale d’alarme. La bibliothèque Arduino ne propose pas ce rôle à une carte : utilise la centrale virtuelle.');return 1}
   zbSend(lan,node,hub,10,t,u=>zbSend(lan,hub,node,4,u+5,w=>{s.enrolled=true;zbLog(lan,w,node,'Inscription à l’alarme',{dest:airWho(hub),ms:w-t})}));return 1
  }
  case 'enrolled':return +s.enrolled
  case 'setClosed':case 'setOpen':case 'setTilted':case 'setVibration':case 'report':
   if(op!=='report')ep.v.zone=op==='setClosed'?0:op==='setOpen'?1:op==='setTilted'?2:+!!a
   if(!s.enrolled)return later('Le contact n’est pas inscrit : appelle requestIASZoneEnroll() après la connexion, puis attends que enrolled() rende true.')
   zbReport(lan,ep,'zone',t);return 1
 }
 // Ampoules et prises.
 if(zbHas(ep,'on')){
  const tell=function*(){
   const v=ep.v,name=cls==='ZigbeePowerOutlet'?cb.onPowerOutletChange:ep.mode==='warmth'?cb.onLightChangeTemp:cb.onLightChangeRgb||cb.onLightChange
   if(name)yield* vm.flow(name,cls==='ZigbeeLight'||cls==='ZigbeePowerOutlet'?[v.on]:cls==='ZigbeeDimmableLight'?[v.on,v.level]:ep.mode==='warmth'?[v.on,v.level,v.warmth]:[v.on,...v.color,v.level])
  }
  const color=()=>{const x=a?.get&&!a.net?a.get():a;return x&&typeof x==='object'?[x.r??0,x.g??0,x.b??0]:[a,b,c]}
  const put=function*(set){for(const [k,v] of Object.entries(set))zbSet(lan,ep,k,v,t);yield* tell();return 1}
  const level=v=>Math.max(0,Math.min(255,+v))
  switch(op){
   case 'getLightState':case 'getPowerOutletState':return ep.v.on
   case 'getLightLevel':return ep.v.level
   case 'getLightRed':case 'getLightGreen':case 'getLightBlue':return ep.v.color[['Red','Green','Blue'].indexOf(op.slice(8))]
   case 'getLightColorTemperature':return ep.v.warmth||0
   case 'restoreLight':case 'restoreState':yield* tell();return 0
   case 'setState':case 'setLightState':return yield* put({on:+!!a})
   case 'setLightLevel':return yield* put({level:level(a)})
   case 'setLightColor':ep.mode='rgb';return yield* put({color:color().map(level)})
   case 'setLightColorTemperature':ep.mode='warmth';return yield* put({warmth:+a})
   case 'setLightColorMode':ep.mode=+a===2?'warmth':'rgb';return 1
   case 'setLight':return yield* put(cls==='ZigbeeLight'?{on:+!!a}:cls==='ZigbeeDimmableLight'?{on:+!!a,level:level(b)}:{on:+!!a,level:level(b),color:[c,d,e].map(level)})
  }
 }
 // Interrupteurs : un ordre vers les appareils liés, ou vers une adresse précise.
 if(/Switch$/.test(cls)){
  const own={lightToggle:'toggle',lightOn:'on',lightOff:'off',setLightLevel:'level',setLightColor:'color',setLightLevelStep:'step',setLightColorTemperature:'warmth'}[op],used={level:1,color:3,step:3,warmth:1}[own]||0
  const read={getLightState:'on',getLightLevel:'level',getLightColor:'color'}[op]
  if(own||read){
   const rest=args.slice(used);let goals=all
   if(!z.net)return later('L’ordre ne part pas : la carte n’est dans aucun réseau Zigbee.')
   if(rest.length===1)throw Error('Les groupes Zigbee ne sont pas imités. Appelle '+op+'() sans adresse, ou avec un point d’accès et une adresse courte.')
   if(rest.length>1){const g=zbTo(node,rest);if(!g)return later('Aucun appareil à cette adresse.');goals=[g]}
   else if(!all.length)return later('Aucune lampe reliée à l’interrupteur : l’ordre '+op+'() ne part pas. Attends que bound() rende true.')
   if(read){for(const g of goals)zbRead(lan,node,g,read,t,(u,v,from)=>{if(v!==undefined&&from)ep.hook.value(from,read,v,u)});return 0}
   const value={level:+a,color:[a,b,c].map(Number),step:(+a?-1:1)*b,warmth:+a}[own]
   for(const g of goals)g.node.hub?zbPress(lan,{...ep,links:[g]},own,value,t):zbOrder(lan,node,g,own,value,t)
   return 0
  }
  if(/^lightO/.test(op))throw Error(cls+'.'+op+'() (effet ou minuterie) n’est pas imitée. Utilise lightOn(), lightOff() et une minuterie avec millis().')
 }
 // Thermostat : il lit les capteurs reliés et règle leurs rapports.
 if(cls==='ZigbeeThermostat'){
  const k=/Humidity/.test(op)?'hum':'temp',wide=args.length>3,at=wide&&/Reporting$/.test(op)?args.slice(0,2):/Reporting$/.test(op)?[]:args
  if(/^(?:get|set)/.test(op)){
   const goals=at.length>1?[zbTo(node,at)].filter(Boolean):all
   if(!goals.length)return later('Aucun capteur relié au thermostat : attends que bound() rende true.')
   if(op==='getTemperature'||op==='getHumidity'){for(const g of goals)zbRead(lan,node,g,k,t,(u,v,from)=>{if(v!==undefined&&from)ep.hook.value(from,k,v,u)});return 0}
   if(/Settings$/.test(op)){
    airBusy(vm,op,'Zigbee');let got=null;zbRead(lan,node,goals[0],'range',t,(u,v)=>{got={v}});yield* netUntil(vm,()=>got,t+10000)
    const r=got?.v?.[k],name=cb[k==='hum'?'onHumidityConfigReceive':'onTempConfigReceive'];if(r&&name)yield* vm.flow(name,[...r]);return 0
   }
   if(/Reporting$/.test(op)){const [min,max,delta]=args.slice(at.length);for(const g of goals)zbSend(lan,node,g.node,12,t,u=>{const x=zbGoal(g);if(x&&zbHas(x,k)){zbReporting(lan,x,k,+min,+max,+delta,u);zbLog(lan,u,node,'Réglage des rapports',{dest:airWho(g.node),status:'de '+min+' à '+max+' s, écart '+delta})}});return 0}
  }
 }
 throw Error(cls+' n’a pas de fonction '+op+'() dans le studio.')
}
// Point d'accès et adresse, courte ou longue, donnés par le programme.
function zbTo(node,args){
 const net=node.zb?.net,[number,where]=args;if(args.length<2||!net)return null
 const to=net.nodes.find(n=>Array.isArray(where)?airEui([...where].reverse())===airEui(n.eui):n.zb?.short===+where)
 return to?{node:to,number:+number}:null
}
