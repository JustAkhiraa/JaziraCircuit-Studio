// Réseau simulé (points 71 à 80) : Wi-Fi, adresses, paquets, services HTTP et MQTT, échanges entre cartes.
// Tout se passe dans la page. Aucun paquet ne sort, sauf par la passerelle locale si elle est autorisée.
// Les durées et les codes suivent le relevé exemples/references/wifi-ouvert et le cœur Arduino pour ESP32 3.3.
// Le temps est celui de la simulation : chaque carte appelle lan.run(t) avant d'utiliser le réseau.

// ── Réglages du projet (lab.net) ───────────────────────────────────────
const openWifi='Wokwi-GUEST' // Réseau ouvert disponible quand le montage n'a pas de point d'accès.
const wifiBoards=new Set(['esp','esp38','picow','pico2w','c5','c61','s2m','s3','s3cam','s2','c3','c6','p4','x3','xC3','xC6','s31'])
const netActions={wifi:'Couper le Wi-Fi',carte:'Couper le Wi-Fi d’une carte',reset:'Redémarrer une carte',canal:'Changer de canal',cle:'Changer la clé du réseau',dhcp:'Retarder ou refuser l’adresse',delai:'Changer le délai',perte:'Perdre des paquets',http:'Arrêter le service HTTP',mqtt:'Arrêter le serveur MQTT'}
const httpDefault=[
 {method:'GET',path:'/ok',status:200,type:'text/plain',body:'OK',wait:0},
 {method:'GET',path:'/temperature',status:200,type:'application/json',body:'{"temperature":21.5}',wait:0},
 {method:'POST',path:'/mesures',status:201,type:'application/json',body:'{"recu":true}',wait:0},
 {method:'GET',path:'/erreur',status:500,type:'text/plain',body:'Panne du service',wait:0},
 {method:'GET',path:'/lent',status:200,type:'text/plain',body:'Enfin',wait:8000}]
const mqttDefault=[{topic:'atelier/consigne',payload:'21',at:4000,every:5000,retain:false}]
const netDefault={delay:20,jitter:0,loss:0,seed:1,dhcp:{mode:'ok',wait:1000},events:[],http:{host:'atelier.test',routes:httpDefault},mqtt:{host:'',user:'',pass:'',messages:mqttDefault},saved:[]}
const netConfig=()=>{const c=(typeof lab==='undefined'?null:lab)?.net||{};return JSON.parse(JSON.stringify({...netDefault,...c,dhcp:{...netDefault.dhcp,...c.dhcp},http:{...netDefault.http,...c.http},mqtt:{...netDefault.mqtt,...c.mqtt}}))}

// Relecture d'un projet importé : champ par champ, avec des limites.
function cleanNet(source){
 if(!source||typeof source!=='object')return null
 const num=(v,a,b,d)=>Number.isFinite(v)?Math.max(a,Math.min(b,v)):d,text=(v,n)=>typeof v==='string'?v.slice(0,n):'',host=v=>text(v,120).replace(/[^\w.:-]/g,''),id=v=>/^[\w-]{0,80}$/.test(v||'')?v||'':''
 const events=list=>(Array.isArray(list)?list:[]).filter(e=>e&&Object.hasOwn(netActions,e.do)&&Number.isFinite(e.at)).slice(0,60).map((e,i)=>({id:/^n\d{1,4}$/.test(e.id)?e.id:'n'+(i+1),do:e.do,at:num(e.at,0,1e8,0),for:num(e.for,0,1e8,0),target:id(e.target),value:e.do==='cle'?text(e.value,63):num(e.value,-1,1e6,0)}))
 const base=s=>({delay:num(s.delay,1,10000,20),jitter:num(s.jitter,0,10000,0),loss:num(s.loss,0,100,0),seed:Math.trunc(num(s.seed,1,1e9,1)),dhcp:{mode:['ok','slow','fail'].includes(s.dhcp?.mode)?s.dhcp.mode:'ok',wait:num(s.dhcp?.wait,1,120000,1000)},events:events(s.events)})
 const out=base(source)
 if(source.http)out.http={host:host(source.http.host)||netDefault.http.host,routes:(Array.isArray(source.http.routes)?source.http.routes:httpDefault).slice(0,40).map(r=>({method:['ANY','GET','POST','PUT','PATCH','DELETE','HEAD'].includes(r?.method)?r.method:'GET',host:host(r?.host),path:(text(r?.path,200).match(/^\/[^\s?#]*/)||['/'])[0],status:Math.trunc(num(r?.status,100,599,200)),type:text(r?.type,80).replace(/[^\w/.+;= -]/g,'')||'text/plain',body:text(r?.body,20000),wait:num(r?.wait,0,120000,0),...(r?.location?{location:text(r.location,300).replace(/[\r\n]/g,'')}:{})}))}
 if(source.mqtt)out.mqtt={host:host(source.mqtt.host),user:text(source.mqtt.user,120),pass:text(source.mqtt.pass,120),messages:(Array.isArray(source.mqtt.messages)?source.mqtt.messages:[]).slice(0,40).map(m=>({topic:text(m?.topic,200),payload:text(m?.payload,4000),at:num(m?.at,0,1e8,0),every:num(m?.every,0,1e8,0),retain:!!m?.retain})).filter(m=>m.topic&&!/[#+]/.test(m.topic))}
 if(Array.isArray(source.saved))out.saved=source.saved.slice(0,12).filter(s=>s&&typeof s==='object').map(s=>({name:text(s.name,60)||'Scénario',...base(s)}))
 if(cleanDate(source.date))out.date=source.date
 const near=typeof cleanObjects==='function'?cleanObjects(source.ble):[];if(near.length)out.ble=near
 const air=typeof cleanAir==='function'?cleanAir(source.air):null;if(air)out.air=air
 if(Array.isArray(source.allow))out.allow=source.allow.map(gateOrigin).filter(Boolean).slice(0,12)
 return out
}
// Destination de la passerelle : protocole, nom et port, rien d'autre.
const gatePorts={http:80,https:443,mqtt:1883,mqtts:8883,ws:80,wss:443}
function gateOrigin(v){const m=String(v||'').trim().toLowerCase().match(/^(https?|mqtts?|wss?):\/\/([a-z\d.-]+|\[[\da-f:]+\])(?::(\d{1,5}))?\/?$/);return m&&(!m[3]||+m[3]>0&&+m[3]<65536)?m[1]+'://'+m[2]+(m[3]&&+m[3]!==gatePorts[m[1]]?':'+ +m[3]:''):''}

// ── Le réseau d'une simulation ─────────────────────────────────────────
function newLan(cfg=netConfig(),pieces=typeof parts==='undefined'?[]:parts){
 const lan={cfg,now:0,queue:[],seq:0,aps:new Map(),stations:new Map(),listeners:new Map(),udp:new Map(),names:new Map(),mdns:new Map(),journal:[],packets:[],wifi:[],resets:[],flows:new Map(),conns:new Set(),broker:{sessions:new Map(),retained:new Map(),log:[]},active:[],cond:{},gate:null,synced:-1,macs:0}
 lan.at=(t,fn)=>{const e={t:Math.max(t,lan.now),n:lan.seq++,fn};let i=lan.queue.length;while(i&&(lan.queue[i-1].t>e.t))i--;lan.queue.splice(i,0,e);return e}
 lan.next=t=>lan.queue.length?Math.max(t,lan.queue[0].t):Infinity
 lan.run=t=>{
  if(t-lan.synced>=10||t<lan.synced)syncAps(lan,pieces,t)
  for(let guard=0;lan.queue.length&&lan.queue[0].t<=t;guard++){
   if(guard>50000)throw Error('Trop d’échanges réseau au même instant.')
   const e=lan.queue.shift();lan.now=Math.max(lan.now,e.t);e.fn(e.t)
  }
  lan.now=Math.max(lan.now,t)
 }
 lan.solo=()=>lan.stations.size<2&&!(lan.ble?.nodes.size>1)&&!(lan.bt?.size>1)&&!(lan.air?.nodes.size>1)&&!(lan.serial?.ends.size>1)&&!lan.gate?.busy&&!lan.gate?.links&&!lan.visits
 lan.clock=cfg.date?Date.parse(cfg.date+':00Z'):Date.now() // Heure servie à l'instant 0.
 recompute(lan,0)
 syncAps(lan,pieces,0)
 for(const e of cfg.events||[])plan(lan,e)
 for(const key of cfg.ble||[])bleObject(lan,key)
 if(cfg.air&&typeof airSetup==='function')airSetup(lan)
 for(const m of cfg.mqtt.messages||[])lan.at(m.at,function again(t){if(!lan.cond.mqttOff)brokerPublish(lan,m.topic,m.payload,m.retain,t,'service');if(m.every>0)lan.at(t+Math.max(50,m.every),again)})
 return lan
}
// Points d'accès du montage. Un changement pendant la simulation agit aussitôt.
function syncAps(lan,pieces,t){
 lan.synced=t
 const list=pieces.filter(p=>p.type==='wifi').map(p=>({id:p.id,ssid:p.note||'MyNetwork',key:p.demoKey||'',channel:p.channel||6,on:!!p.enabled,rssi:Number.isFinite(p.rssi)?p.rssi:-55}))
 if(!list.length)list.push({id:'ouvert',ssid:openWifi,key:'',channel:6,on:true,rssi:-78,open:true})
 for(const a of list){
  const known=lan.aps.get(a.id),sign=[a.ssid,a.key,a.channel,a.on,a.rssi].join('\u0001')
  if(!known){lan.aps.set(a.id,{...a,base:{...a},sign,leases:new Map(),net:a.open?{prefix:'10.10.0.',gateway:'10.0.0.1',mask:'255.255.0.0'}:{prefix:'192.0.2.',gateway:'192.0.2.1',mask:'255.255.255.0'}});applyAp(lan,lan.aps.get(a.id),t)}
  else if(known.sign!==sign){known.sign=sign;known.base={...a};applyAp(lan,known,t)}
 }
 for(const [id,ap] of lan.aps)if(!ap.soft&&!list.some(a=>a.id===id)){ap.base.on=false;applyAp(lan,ap,t);if(![...lan.stations.values()].some(s=>s.ap===ap))lan.aps.delete(id)}
}
// État réel d'un point d'accès : ses réglages, puis les actions du scénario en cours.
function applyAp(lan,ap,t){
 const old={on:ap.on,key:ap.key,channel:ap.channel,ssid:ap.ssid,fresh:ap.known}
 const next={...ap.base}
 for(const e of lan.active){
  if(e.target&&e.target!==ap.id)continue
  if(e.do==='wifi')next.on=false
  if(e.do==='canal')next.channel=Math.max(1,Math.min(13,Math.round(e.value)||1))
  if(e.do==='cle')next.key=String(e.value??'')
 }
 Object.assign(ap,{on:next.on,key:next.key,channel:next.channel,ssid:next.ssid,rssi:next.rssi});ap.known=true
 if(!old.fresh)return
 const linked=[...lan.stations.values()].filter(s=>s.ap===ap)
 if(old.on&&!ap.on){say(lan,t,'','Réseau « '+ap.ssid+' » coupé','cut');for(const s of linked)watchBeacon(lan,s,t)}
 else if(!old.on&&ap.on)say(lan,t,'','Réseau « '+ap.ssid+' » rétabli','ok')
 if(ap.on&&old.on&&(old.key!==ap.key||old.channel!==ap.channel||old.ssid!==ap.ssid)){
  say(lan,t,'','Réseau « '+ap.ssid+' » : '+(old.channel!==ap.channel?'canal '+ap.channel:old.key!==ap.key?'nouvelle clé':'nouveau nom'),'cut')
  // La box redémarre avec ses nouveaux réglages : elle renvoie toutes les cartes.
  for(const s of linked)lan.at(t+1,u=>{if(s.ap===ap)drop(lan,s,u,7)})
 }
}
// Conditions du moment : réglages du projet, puis actions en cours.
function recompute(lan,t){
 const c=lan.cfg,cond={delay:c.delay,jitter:c.jitter,loss:c.loss,dhcp:{...c.dhcp}}
 for(const e of lan.active){
  if(e.do==='delai')cond.delay=Math.max(1,+e.value||1)
  if(e.do==='perte')cond.loss=Math.max(0,Math.min(100,+e.value||0))
  if(e.do==='dhcp')cond.dhcp=e.value<0?{mode:'fail',wait:1000}:{mode:'slow',wait:Math.max(1,+e.value||1)}
  if(e.do==='http')cond.httpOff=true
  if(e.do==='mqtt')cond.mqttOff=true
 }
 const old=lan.cond;lan.cond=cond
 for(const ap of lan.aps.values())applyAp(lan,ap,t)
 for(const s of lan.stations.values()){
  const cut=lan.active.some(e=>e.do==='carte'&&e.target===s.owner)
  if(cut&&!s.cut){s.cut=true;say(lan,t,s.owner,'Liaison Wi-Fi coupée','cut');watchBeacon(lan,s,t)}
  else if(!cut&&s.cut){s.cut=false;say(lan,t,s.owner,'Liaison Wi-Fi rétablie','ok')}
 }
 for(const [off,kind,name] of [['httpOff','http','Service HTTP'],['mqttOff','mqtt','Serveur MQTT']])if(!!old[off]!==!!cond[off]){
  say(lan,t,'',name+(cond[off]?' arrêté':' relancé'),cond[off]?'cut':'ok')
  if(cond[off]&&kind==='mqtt')lan.broker.sessions.clear()
  if(cond[off])for(const c of [...lan.conns])if(c.kind===kind)c.close(1,t)
 }
}
function plan(lan,e){
 lan.at(e.at,t=>{
  if(e.do==='reset'){lan.resets.push({owner:e.target,t});say(lan,t,e.target,'Redémarrage demandé par le scénario','cut');return}
  lan.active.push(e);recompute(lan,t)
  if(e.for>0)lan.at(t+e.for,u=>{lan.active=lan.active.filter(x=>x!==e);recompute(lan,u)})
 })
}
// Journal du Wi-Fi : connexions, coupures et adresses de chaque carte.
function say(lan,t,owner,text,kind=''){lan.wifi.push({t,owner,text,kind});if(lan.wifi.length>600)lan.wifi.splice(0,100)}

// ── Tirages reproductibles ─────────────────────────────────────────────
// Le sort d'un paquet dépend de la graine, du trajet et de son rang : le même scénario donne les mêmes pertes,
// et un autre échange au même moment n'y change rien.
function netRandom(lan,flow){
 const n=(lan.flows.get(flow)||0)+1;lan.flows.set(flow,n)
 let h=2166136261^lan.cfg.seed
 for(const c of flow+'#'+n)h=Math.imul(h^c.charCodeAt(0),16777619)
 h^=h>>>15;h=Math.imul(h,2246822519);h^=h>>>13;h=Math.imul(h,3266489917);h^=h>>>16
 return (h>>>0)/4294967296
}
function fate(lan,flow,t){
 const c=lan.cond,lost=c.loss>0&&netRandom(lan,flow+'|perte')*100<c.loss
 const ms=Math.max(1,c.delay/2+(c.jitter>0?netRandom(lan,flow+'|delai')*c.jitter/2:0))
 lan.packets.push({t,flow,ms:lost?null:ms,lost});if(lan.packets.length>3000)lan.packets.splice(0,1000)
 return {lost,ms}
}

// ── Stations : la carte côté Wi-Fi ─────────────────────────────────────
const wifiChannel=85,wifiJoin=80,wifiScan=2100 // ms par canal, association, recherche complète.
function station(lan,owner,number){
 let s=lan.stations.get(owner)
 if(!s){
  const n=number||lan.ble?.nodes.get(owner)?.n||++lan.macs
  s={n,owner,mode:0,started:false,status:254,ssid:'',key:'',hint:0,ap:null,ip:'0.0.0.0',auto:true,first:true,gen:0,phase:'off',events:[],history:[],cut:lan.active.some(e=>e.do==='carte'&&e.target===owner),fixed:null,host:'esp32-'+n.toString(16).padStart(6,'0'),mac:'02:4A:5A:00:00:'+n.toString(16).padStart(2,'0').toUpperCase(),soft:null,reason:0}
  lan.stations.set(owner,s)
 }
 return s
}
const emit=(s,t,id,info={})=>{s.events.push({t,id,info})}
// Instant du dernier message reçu par une carte : il peut la sortir de sa veille légère.
function netHeard(lan,owner,t){const s=lan.stations.get(owner);if(s)s.heard=t}
const linked=s=>s.phase==='linked'
const reachable=s=>s.phase==='linked'&&s.ap.on&&!s.cut
const visible=(s,ap)=>ap.on&&!s.cut&&ap.rssi>-92&&ap.owner!==s.owner
function startSta(lan,s,t){
 if(s.started)return
 s.started=true;s.mode|=1;s.phase='idle'
 emit(s,t+1,101);emit(s,t+1,110);s.status=6
}
function stopSta(lan,s,t){
 leave(lan,s,t);s.started=false;s.mode&=~1;s.phase='off';s.status=254;emit(s,t+1,111)
}
// Recherche du réseau, association, puis demande d'adresse.
function join(lan,s,t){
 const gen=++s.gen,go=(at,fn)=>lan.at(at,u=>{if(s.gen===gen)fn(u)})
 s.phase='search'
 const list=[...lan.aps.values()].filter(a=>a.ssid===s.ssid&&visible(s,a)).sort((a,b)=>b.rssi-a.rssi),from=s.hint>0?s.hint:1,steps=a=>(a.channel-from+14)%14
 const fit=list.filter(a=>!a.key===!s.key),ap=fit[0]
 if(!ap){
  go(t+14*wifiChannel,u=>drop(lan,s,u,list.length?210:201))
  return
 }
 go(t+steps(ap)*wifiChannel+wifiJoin,u=>{
  if(!visible(s,ap))return drop(lan,s,u,201)
  if(ap.key!==s.key){s.phase='auth';return go(u+3000,v=>drop(lan,s,v,15))}
  s.phase='dhcp';s.ap=ap;s.status=0
  emit(s,u,112,{wifi_sta_connected:{ssid:ap.ssid,ssid_len:ap.ssid.length,channel:ap.channel,authmode:ap.key?3:0}})
  if(ap.owner){const h=lan.stations.get(ap.owner);emit(h,u,132,{wifi_ap_staconnected:{mac:macBytes(s.mac),aid:1}})}
  say(lan,u,s.owner,'Relié à « '+ap.ssid+' », canal '+ap.channel)
  let told=false
  const lease=v=>{
   const c=lan.cond.dhcp
   if(!s.fixed&&c.mode==='fail'){if(!told){told=true;say(lan,v,s.owner,'Aucune adresse reçue : le serveur DHCP ne répond pas','cut');log(lan,{t:u,owner:s.owner,proto:'DHCP',dest:ap.net.gateway,what:'Demande d’adresse',ms:v-u,error:'pas de réponse'})}return go(v+1000,lease)}
   if(!reachable({...s,phase:'linked'}))return go(v+500,lease)
   let ip=s.fixed?.ip
   if(!ip){
    ip=ap.leases.get(s.owner)
    if(!ip){const used=new Set(ap.leases.values());for(let n=2;n<100;n++)if(!used.has(ap.net.prefix+n)){ip=ap.net.prefix+n;break}ap.leases.set(s.owner,ip)}
   }
   s.phase='linked';s.ip=ip;s.status=3;s.since=v
   emit(s,v,115,{got_ip:{ip_info:{ip:{addr:ip},netmask:{addr:s.fixed?.mask||ap.net.mask},gw:{addr:s.fixed?.gateway||ap.net.gateway}},ip_changed:1}})
   if(ap.owner)emit(lan.stations.get(ap.owner),v,134,{wifi_ap_staipassigned:{ip:{addr:ip}}})
   s.history.push({t:v,up:true});say(lan,v,s.owner,'Adresse '+ip+(s.fixed?' (fixe)':''),'ok')
   if(!s.fixed)log(lan,{t:u,owner:s.owner,proto:'DHCP',dest:ap.net.gateway,what:'Demande d’adresse',ms:v-u,status:ip})
  }
  go(u+(s.fixed?5:lan.cond.dhcp.mode==='slow'||lan.cond.dhcp.mode==='ok'?lan.cond.dhcp.wait:1000),lease)
 })
}
const wifiReasons={8:'déconnexion demandée',36:'nouvel essai',201:'réseau introuvable',210:'sécurité différente',15:'clé refusée',200:'signal perdu',7:'renvoyé par le point d’accès'}
const wifiRetry=new Set([1,2,15,16,23,204,3,4,5,6,7,9,14,17,49,200,201,203,205,206,207])
// Fin d'une liaison ou d'un essai. L'état et la reprise suivent le cœur Arduino (STA.cpp).
function drop(lan,s,t,reason){
 const was=linked(s),ap=s.ap
 s.gen++;s.phase='failed';s.ap=null;s.ip='0.0.0.0';s.reason=reason
 emit(s,t,113,{wifi_sta_disconnected:{ssid:s.ssid,ssid_len:s.ssid.length,reason,rssi:ap?.rssi??-127}})
 if(ap?.owner&&lan.stations.get(ap.owner))emit(lan.stations.get(ap.owner),t,133,{wifi_ap_stadisconnected:{mac:macBytes(s.mac),aid:1}})
 if(was){s.history.push({t,up:false,why:reason});closeAll(lan,s,t)}
 if(reason!==36)say(lan,t,s.owner,(was?'Déconnecté':'Échec')+' : '+(wifiReasons[reason]||'raison '+reason)+' ('+reason+')','cut')
 if(reason===201)s.status=1
 else if(reason===202&&!s.first)s.status=4
 else if(reason===200||reason===204)s.status=5
 else if(reason!==2)s.status=6
 if(reason===8||reason===36){s.phase='idle';return}
 let again=false
 if(s.first){s.first=false;again=true}
 else if(s.auto&&wifiRetry.has(reason))again=true
 if(again){leave(lan,s,t);join(lan,s,t+1)}
}
// Déconnexion voulue : raison 8 si la carte était reliée, 36 si elle cherchait encore.
function leave(lan,s,t){
 if(['off','idle'].includes(s.phase))return
 drop(lan,s,t,linked(s)||s.phase==='dhcp'?8:36)
}
// Signal perdu : la carte attend six secondes sans balise avant de conclure.
function watchBeacon(lan,s,t){
 if(!s.ap)return
 const gen=s.gen
 lan.at(t+6000,u=>{if(s.gen===gen&&s.ap&&(!s.ap.on||s.cut))drop(lan,s,u,200)})
}
function closeAll(lan,s,t){for(const c of [...lan.conns])for(const side of [0,1])if(c.ends[side]===s.owner)c.abort(side,t)}
// Carte éteinte ou redémarrée : ses liaisons, ses serveurs et son point d'accès disparaissent.
function powerOff(lan,owner,t){
 if(typeof serialOff==='function')serialOff(lan,owner)
 if(typeof bleOff==='function'){bleOff(lan,owner,t);btOff(lan,owner,t)}
 if(typeof airOff==='function')airOff(lan,owner,t)
 const s=lan.stations.get(owner);if(!s)return
 s.gen++;closeAll(lan,s,t)
 if(linked(s))s.history.push({t,up:false,why:0})
 for(const [k,l] of lan.listeners)if(l.owner===owner)lan.listeners.delete(k)
 for(const [k,u] of lan.udp)if(u.owner===owner)lan.udp.delete(k)
 for(const [k,o] of lan.mdns)if(o===owner)lan.mdns.delete(k)
 if(s.soft)softStop(lan,s,t)
 const {history,cut,mac,n}=s
 lan.stations.delete(owner);Object.assign(station(lan,owner,n),{history,cut,mac})
}
function softStart(lan,s,t,ssid,key,channel,ip='192.168.4.1'){
 softStop(lan,s,t)
 const ap={id:'carte:'+s.owner,owner:s.owner,soft:true,ssid,key:key||'',channel:channel||1,on:true,rssi:-50,leases:new Map(),net:{prefix:ip.replace(/\d+$/,''),gateway:ip,mask:'255.255.255.0'},known:true}
 ap.base={on:true,ssid:ap.ssid,key:ap.key,channel:ap.channel,rssi:ap.rssi}
 s.soft=ap;s.mode|=2;lan.aps.set(ap.id,ap);emit(s,t+1,130)
 say(lan,t,s.owner,'Crée le réseau « '+ssid+' », canal '+ap.channel,'ok')
}
function softStop(lan,s,t){
 const ap=s.soft;if(!ap)return
 ap.on=false;ap.base.on=false;for(const o of lan.stations.values())if(o.ap===ap)watchBeacon(lan,o,t)
 lan.aps.delete(ap.id);s.soft=null
}
const macBytes=m=>m.split(':').map(x=>parseInt(x,16)),macText=b=>Array.from(b).slice(0,6).map(x=>(x&255).toString(16).padStart(2,'0').toUpperCase()).join(':')
const isIp=h=>/^\d{1,3}(?:\.\d{1,3}){3}$/.test(h)&&h.split('.').every(n=>+n<256)

// ── Noms et adresses ───────────────────────────────────────────────────
// Qui répond à cette adresse, vue depuis cette carte ?
function lookup(lan,s,host,port){
 host=String(host).toLowerCase().replace(/\.$/,'')
 // Une adresse autorisée dans la passerelle passe avant tout le reste. Sinon, « localhost » désigne la carte elle-même.
 const gate=gateFor(lan,host,port);if(gate)return s.ap?.owner?{error:'pas d’accès à Internet'}:gate
 if(host==='localhost'||host==='127.0.0.1')return {kind:'board',owner:s.owner,ip:'127.0.0.1'}
 const near=o=>o.owner===s.owner||s.ap&&o.ap===s.ap&&linked(o),board=o=>({kind:'board',owner:o.owner,ip:o.ip})
 if(isIp(host)){
  if(s.ip===host||s.soft&&host===s.soft.net.gateway)return {kind:'board',owner:s.owner,ip:host}
  if(s.ap?.owner&&host===s.ap.net.gateway)return {kind:'board',owner:s.ap.owner,ip:host}
  for(const o of lan.stations.values())if(o.ip===host&&linked(o)&&(near(o)||s.soft&&o.ap===s.soft))return board(o)
  if(s.ap&&host===s.ap.net.gateway)return {kind:'router',ip:host}
  for(const [name,ip] of lan.names)if(ip===host)return lookup(lan,s,name,port)
  return {kind:'none',ip:host}
 }
 if(host.endsWith('.local')){
  const owner=lan.mdns.get(host.slice(0,-6)),o=owner&&lan.stations.get(owner)
  return o&&(near(o)||s.soft&&o.ap===s.soft||o.soft&&s.ap===o.soft)?{...board(o),ip:linked(o)?o.ip:o.soft?.net.gateway}:{error:'nom inconnu'}
 }
 for(const o of lan.stations.values())if(o.host.toLowerCase()===host&&near(o)&&linked(o))return board(o)
 if(s.ap?.owner)return {error:'pas d’accès à Internet'} // Réseau créé par une autre carte.
 const c=lan.cfg,web=host===c.http.host||c.http.routes.some(r=>r.host===host),mq=c.mqtt.host?host===c.mqtt.host:!web
 if([1883,8883].includes(port)&&mq)return {kind:'mqtt',ip:nameIp(lan,host)}
 if(web)return {kind:'http',ip:nameIp(lan,host),host}
 if(mq&&c.mqtt.host)return {kind:'mqtt',ip:nameIp(lan,host)}
 if(ntpNames.test(host))return {kind:'ntp',ip:nameIp(lan,host),host}
 return {error:'aucun service simulé pour ce nom'}
}
function nameIp(lan,host){if(!lan.names.has(host))lan.names.set(host,'198.51.100.'+(10+lan.names.size));return lan.names.get(host)}
function gateFor(lan,host,port){
 const g=lan.gate;if(!g?.on)return null
 const origins={}
 for(const o of g.allow){const m=/^(http|mqtt|ws)(s?):\/\/(.+?)(?::(\d+))?$/.exec(o);if(m&&m[3]===host&&(+m[4]||gatePorts[m[1]+m[2]])===port)origins[m[1]]=o}
 return Object.keys(origins).length?{kind:'gate',ip:nameIp(lan,host),origin:origins.http,origins}:null
}

// ── Liaisons TCP ───────────────────────────────────────────────────────
// Un segment perdu repart après 1,5 s, puis 3 s, 6 s… Les données arrivent toujours dans l'ordre.
let netCount=0
function tcp(lan,owner,host,port,t){
 const visit=owner==='visiteur',s=visit?null:station(lan,owner),c={id:++netCount,host,port,ip:'',ends:[owner,''],state:'opening',error:'',rx:[[],[]],shut:[null,null],seq:[0,0],due:[0,0],wait:[new Map(),new Map()],on:[null,null],kind:'',t0:t}
 const flow=side=>c.ends[side]+'>'+(c.ends[1-side]||host)+':'+port
 // Une extrémité reste joignable tant que sa liaison Wi-Fi tient. Les services n'ont pas de coupure Wi-Fi.
 const alive=side=>{const o=c.ends[side];if(!o||o==='visiteur')return true;const st=lan.stations.get(o);return !!st&&(reachable(st)||c.local||!!st.soft&&!st.cut)}
 const fail=(why,u)=>{if(c.state!=='opening')return;c.state='failed';c.error=why;c.t1=u;lan.conns.delete(c)}
 // Envoi fiable : essaie, attend, recommence.
 c.post=(side,item,u,done)=>{
  let n=0,rto=1500
  const attempt=v=>{
   if(c.state==='closed'||c.state==='failed')return
   const f=c.local?{lost:false,ms:.2}:fate(lan,flow(side),v)
   if(f.lost||!alive(0)||!alive(1)){
    if(++n>5){c.state==='opening'?fail('délai dépassé',v):c.abort(side,v);return}
    lan.at(v+rto,attempt);rto*=2;return
   }
   lan.at(v+f.ms,done)
  }
  attempt(u)
 }
 c.send=(side,data,u)=>{
  if(c.state!=='open'||c.done?.[side])return false
  const seq=c.seq[side]++,to=1-side
  c.post(side,{data},u,v=>{
   c.wait[to].set(seq,data)
   while(c.wait[to].has(c.due[side])){const d=c.wait[to].get(c.due[side]);c.wait[to].delete(c.due[side]++);c.rx[to].push({t:v,data:d});if(d===null)c.shut[side]??=v}
   netHeard(lan,c.ends[to],v);c.on[to]?.(v)
  })
  return true
 }
 // Fermeture propre : l'autre côté lit d'abord ce qui est déjà parti.
 c.close=(side,u)=>{
  if(c.state==='opening'){fail('annulé',u);return}
  if(c.state!=='open'||c.done?.[side])return
  c.send(side,null,u);(c.done??=[false,false])[side]=true
  if(c.done[0]&&c.done[1])lan.at(u+10000,()=>lan.conns.delete(c))
 }
 c.abort=(side,u)=>{
  if(c.state==='opening')return fail('Wi-Fi perdu',u)
  if(c.state!=='open')return
  c.state='closed';c.t1=u;c.lost=true;lan.conns.delete(c);c.on[0]?.(u);c.on[1]?.(u)
 }
 c.ended=(side,u)=>c.state!=='open'||c.done?.[side]||c.shut[1-side]!=null&&c.shut[1-side]<=u
 c.text=(side,u)=>{let out='';for(const x of c.rx[side]){if(x.t>u)break;if(typeof x.data==='string')out+=x.data}return out}
 c.size=(side,u)=>{let n=0;for(const x of c.rx[side]){if(x.t>u)break;if(typeof x.data==='string')n+=x.data.length}return n}
 c.take=(side,u,n=Infinity)=>{
  let out='';const q=c.rx[side]
  while(q.length&&q[0].t<=u&&out.length<n){
   const x=q[0];if(typeof x.data!=='string'){q.shift();continue}
   const cut=n-out.length;out+=x.data.slice(0,cut);if(x.data.length>cut)x.data=x.data.slice(cut);else q.shift()
  }
  return out
 }
 lan.conns.add(c)
 if(!visit&&!linked(s)&&!s.soft&&(!['localhost','127.0.0.1'].includes(host)||gateFor(lan,host,port))){fail('pas de Wi-Fi',t);return c}
 const target=visit?{kind:'board',owner:host,ip:host}:lookup(lan,s,host,port),dns=!isIp(host)&&!visit&&host!=='localhost'&&!lan.known?.has(host)
 const syn=u=>{
  if(c.state!=='opening')return
  if(target.error)return fail(target.error,u)
  c.ip=target.ip;c.local=target.kind==='board'&&target.owner===owner
  if(target.kind==='none')return // Personne à cette adresse : l'attente dépasse le délai.
  c.post(0,{},u,v=>{
   if(c.state!=='opening')return
   let door=null
   if(target.kind==='board'){
    const o=lan.stations.get(target.owner);door=lan.listeners.get(target.owner+':'+port)
    if(!o||!c.local&&!reachable(o)&&!o.soft)return
    c.ends[1]=target.owner
   }else if(target.kind==='http')door=lan.cond.httpOff||![80,443].includes(port)?null:'http'
   else if(target.kind==='mqtt')door=lan.cond.mqttOff?null:'mqtt'
   else if(target.kind==='gate')door='gate'
   c.post(0,{},v-.01,w=>{
    if(c.state!=='opening')return
    if(!door)return fail('connexion refusée',w)
    c.state='open';c.t1=w
    if(typeof door==='object'){door.queue.push(c);netHeard(lan,c.ends[1],w)}
    else{c.kind=door;(door==='http'?httpService:door==='mqtt'?mqttService:gateService)(lan,c,target)}
   })
  })
 }
 if(dns)c.post(0,{},t,u=>c.post(0,{},u,v=>{if(!target.error)(lan.known??=new Set()).add(host);syn(v)}))
 else syn(t)
 return c
}

// ── HTTP ───────────────────────────────────────────────────────────────
const httpText={200:'OK',201:'Created',202:'Accepted',204:'No Content',301:'Moved Permanently',302:'Found',303:'See Other',304:'Not Modified',307:'Temporary Redirect',308:'Permanent Redirect',400:'Bad Request',401:'Unauthorized',403:'Forbidden',404:'Not Found',405:'Method Not Allowed',408:'Request Timeout',409:'Conflict',413:'Payload Too Large',418:'I’m a teapot',422:'Unprocessable Entity',429:'Too Many Requests',500:'Internal Server Error',501:'Not Implemented',502:'Bad Gateway',503:'Service Unavailable',504:'Gateway Timeout'}
// Lit un message HTTP. Rend null tant qu'il est incomplet. « closed » : la liaison est finie, le corps s'arrête là.
function httpParse(text,closed=false,head=false){
 const cut=text.indexOf('\r\n\r\n'),alt=cut<0?text.indexOf('\n\n'):-1,end=cut>=0?cut:alt
 if(end<0)return null
 const lines=text.slice(0,end).split(/\r?\n/),first=lines.shift(),list=lines.map(l=>{const i=l.indexOf(':');return i<0?[l.trim(),'']:[l.slice(0,i).trim(),l.slice(i+1).trim()]}),get=n=>list.find(h=>h[0].toLowerCase()===n.toLowerCase())?.[1]
 const from=end+(cut>=0?4:2),size=get('Content-Length'),rest=text.slice(from),out={first,list,get,from,size:size==null?-1:+size||0,body:rest,complete:true,used:text.length}
 if(head)return out
 if(/chunked/i.test(get('Transfer-Encoding')||'')){
  let i=0,body='';out.chunked=true
  while(true){
   const n=rest.indexOf('\r\n',i);if(n<0){out.complete=false;break}
   const len=parseInt(rest.slice(i,n),16)
   if(!(len>=0)){out.complete=false;break}
   if(!len){out.used=from+n+4;break}
   if(rest.length<n+2+len+2){out.complete=false;break}
   body+=rest.slice(n+2,n+2+len);i=n+2+len+2
  }
  out.body=body;out.size=-1
 }else if(size!=null){out.complete=rest.length>=out.size;out.body=rest.slice(0,out.size);out.used=from+out.size}
 else if(/^HTTP\//.test(first))out.complete=closed||/ (?:1\d\d|204|304)\b/.test(first)
 else{out.body='';out.used=from}
 return out.complete||closed?out:{...out,complete:false}
}
function httpRequestLine(m){const [method='',target='/']=m.first.split(' '),[path,query='']=target.split(/\?(.*)/s);return {method,target,path,query}}
const httpDecode=s=>{const t=String(s).replace(/\+/g,' ');try{return decodeURIComponent(t)}catch{return t}}
const httpArgs=q=>q.split('&').filter(Boolean).map(p=>{const i=p.indexOf('=');return i<0?[httpDecode(p),'']:[httpDecode(p.slice(0,i)),httpDecode(p.slice(i+1))]})
const httpAnswer=(status,type,body,extra=[],close=false)=>'HTTP/1.1 '+status+' '+(httpText[status]||'Status')+'\r\nContent-Type: '+type+'\r\nContent-Length: '+body.length+'\r\n'+extra.map(([k,v])=>k+': '+v+'\r\n').join('')+'Connection: '+(close?'close':'keep-alive')+'\r\n\r\n'+body
// Service de test (point 75) : répond aux adresses choisies dans l'écran Réseau.
function httpService(lan,c,target){
 c.on[1]=t=>{
  const all=c.text(1,t),m=httpParse(all)
  if(!m||!m.complete){if(c.shut[0]!=null)c.close(1,t);return}
  c.rx[1]=[{t,data:all.slice(m.used)}]
  const {method,path}=httpRequestLine(m),name=target.host
  if(wsAsked(m)&&path==='/echo'){c.send(1,wsYes,t);wsEcho(lan,c);return}
  const list=lan.cfg.http.routes.filter(r=>(r.host||lan.cfg.http.host)===name&&r.path===path)
  const r=list.find(r=>r.method===method||r.method==='ANY')||(method==='HEAD'?list.find(r=>r.method==='GET'):null)
  const wrong=!r&&list.length
  let status=r?r.status:wrong?405:404,body=r?r.body:wrong?'Méthode non prévue pour '+path:'Aucune réponse prévue pour '+path
  // {corps} et {n} rendent la réponse vivante : contenu reçu, numéro de la demande.
  if(r){r.hits=(r.hits||0)+1;body=body.replaceAll('{corps}',m.body).replaceAll('{n}',String(r.hits))}
  if(method==='HEAD'||status===204||status===304)body=''
  lan.at(t+(r?.wait||0),u=>c.send(1,httpAnswer(status,r?.type||'text/plain; charset=utf-8',body,r?.location?[['Location',r.location]]:[]),u))
 }
}
// Passerelle (point 77) : une vraie demande part, seulement vers une destination autorisée.
function gateService(lan,c,target){
 const refuse=(kind,t)=>{c.gateError='Cette adresse n’est pas autorisée pour '+kind+'.';c.abort(1,t)}
 c.on[1]=t=>{
  if(c.rx[1].some(x=>x.t<=t&&x.data?.op==='connect'))return target.origins.mqtt?gateMqtt(lan,c,target.origins.mqtt,t):refuse('MQTT',t)
  const all=c.text(1,t),m=httpParse(all);if(!m?.complete)return
  if(wsAsked(m)){if(!target.origins.ws)return refuse('un WebSocket',t);c.take(1,t,m.used);return gateSocket(lan,c,target.origins.ws,m,t)}
  if(!target.origin)return refuse('HTTP',t)
  c.rx[1]=[{t,data:all.slice(m.used)}]
  const {method,target:path}=httpRequestLine(m),g=lan.gate
  const headers=Object.fromEntries(m.list.filter(([k])=>!/^(?:host|connection|content-length|accept-encoding|user-agent|transfer-encoding|cookie|origin|referer)$/i.test(k)))
  g.busy=(g.busy||0)+1
  const end=(status,type,body)=>{g.busy--;c.send(1,httpAnswer(status,type,body),Math.max(lan.now,t))}
  Promise.resolve().then(()=>g.fetch({origin:target.origin,path,method,headers,body:m.body})).then(r=>end(r.status,r.type||'text/plain',r.body||''),e=>{g.busy--;c.gateError=String(e?.message||e);c.abort(1,Math.max(lan.now,t))})
 }
}

// ── MQTT ───────────────────────────────────────────────────────────────
const mqttMatch=(filter,topic)=>{const f=filter.split('/'),t=topic.split('/');for(let i=0;i<f.length;i++){if(f[i]==='#')return true;if(i>=t.length||f[i]!=='+'&&f[i]!==t[i])return false}return f.length===t.length}
function mqttLog(lan,t,what,who,topic='',payload=''){lan.broker.log.push({t,what,who,topic,payload:String(payload).slice(0,400)});if(lan.broker.log.length>400)lan.broker.log.splice(0,100)}
// Le serveur MQTT : chaque message de la carte est un objet, transporté comme un segment TCP.
function mqttService(lan,c){
 const b=lan.broker,cfg=lan.cfg.mqtt
 let me=null,seen=0
 const watch=t=>{if(!me)return;const mine=++me.tick;if(me.keep>0)lan.at(t+me.keep*1500,u=>{if(me&&me.tick===mine&&b.sessions.get(me.id)===me)gone(u,'silence')})}
 const gone=(t,why)=>{
  if(!me)return
  const s=me;me=null
  if(b.sessions.get(s.id)!==s)return
  b.sessions.delete(s.id)
  mqttLog(lan,t,why==='adieu'?'Déconnexion':'Connexion perdue',s.id)
  if(why!=='adieu'&&s.will)brokerPublish(lan,s.will.topic,s.will.payload,s.will.retain,t,s.id+' (dernier message)')
  if(why!=='coupure')c.close(1,t)
 }
 c.on[1]=t=>{
  for(;c.rx[1].length&&c.rx[1][0].t<=t;){
   const p=c.rx[1].shift().data
   if(p===null){gone(t,'coupure');continue}
   if(typeof p==='string')continue
   if(p.op==='connect'){
    const bad=cfg.user&&(p.user!==cfg.user||p.pass!==cfg.pass)
    if(bad){mqttLog(lan,t,'Identifiants refusés',p.id);c.send(1,{op:'connack',code:4},t);c.close(1,t);continue}
    const old=b.sessions.get(p.id);if(old)old.kick(t)
    me={id:p.id,owner:c.ends[0],subs:new Set(),will:p.will,keep:p.keep,tick:0,give:(m,u)=>c.send(1,{op:'message',...m},u),kick:u=>gone(u,'remplacé')}
    b.sessions.set(p.id,me);mqttLog(lan,t,'Connexion',p.id);c.send(1,{op:'connack',code:0},t)
   }else if(me&&p.op==='subscribe'){
    me.subs.add(p.topic);mqttLog(lan,t,'Abonnement',me.id,p.topic);c.send(1,{op:'suback'},t)
    for(const [topic,payload] of b.retained)if(mqttMatch(p.topic,topic))me.give({topic,payload,retain:true},t)
   }else if(me&&p.op==='unsubscribe'){me.subs.delete(p.topic);mqttLog(lan,t,'Fin d’abonnement',me.id,p.topic)}
   else if(me&&p.op==='publish')brokerPublish(lan,p.topic,p.payload,p.retain,t,me.id)
   else if(me&&p.op==='ping')c.send(1,{op:'pong'},t)
   else if(me&&p.op==='bye'){gone(t,'adieu');continue}
   watch(t)
  }
  // Wi-Fi perdu : le serveur ne le sait pas encore. Il conclut après une fois et demie le délai « keep alive ».
  if(c.state!=='open'&&!c.lost)gone(t,'coupure')
 }
}
function brokerPublish(lan,topic,payload,retain,t,who){
 const b=lan.broker;let n=0
 if(retain){if(payload==='')b.retained.delete(topic);else b.retained.set(topic,payload)}
 for(const s of b.sessions.values())if([...s.subs].some(f=>mqttMatch(f,topic))){n++;s.give({topic,payload},t)}
 mqttLog(lan,t,'Message',who,topic,payload)
 return n
}

// ── Messages sans liaison : UDP et ESP-NOW ─────────────────────────────
function udpSend(lan,owner,host,port,data,t,fromPort){
 const s=station(lan,owner)
 if(!linked(s)&&!s.soft)return false
 const last=isIp(host)&&/\.255$/.test(host),group=last||/^2(?:2[4-9]|3\d)\./.test(host),to=group?null:lookup(lan,s,host,port)
 if(to?.error)return false
 if(to?.kind==='ntp'){
  const box=lan.udp.get(owner+':'+(fromPort||port)),go=fate(lan,owner+'>'+host+':123',t),back=fate(lan,host+':123>'+owner,t)
  if(port===123&&data.length>=48&&!go.lost&&!back.lost)lan.at(t+go.ms+back.ms,u=>{if(reachable(s))box?.queue.push({t:u,data:ntpPacket(lanDate(lan,t+go.ms),data),ip:to.ip,port:123})})
 }
 const goals=[...lan.stations.values()].filter(o=>group?o!==s&&(o.ap&&(o.ap===s.ap||o.ap===s.soft)||o.soft&&o.soft===s.ap):to.kind==='board'&&o.owner===to.owner)
 const own=s.ap?.owner?s.ip:linked(s)?s.ip:s.soft?.net.gateway
 for(const o of goals){
  const f=o===s?{lost:false,ms:.2}:fate(lan,owner+'>'+o.owner+':udp'+port,t)
  if(!f.lost&&(o===s||reachable(s)||s.soft))lan.at(t+f.ms,u=>{if(o===s||reachable(o)||o.soft){lan.udp.get(o.owner+':'+port)?.queue.push({t:u,data,ip:own,port:fromPort||port});o.heard=u}})
 }
 log(lan,{t,owner,proto:'UDP',dest:host+':'+port,what:data.length+' octets',status:goals.length||to?.kind==='ntp'?'envoyé':'personne n’écoute',out:data.length})
 return true
}
function espNowSend(lan,owner,mac,data,size,t,done){
 const s=station(lan,owner),all=mac==='FF:FF:FF:FF:FF:FF',channel=o=>o.ap?.channel||o.soft?.channel||o.radio||1
 const goals=[...lan.stations.values()].filter(o=>o!==s&&(all||o.mac===mac)&&o.now)
 let ok=all
 for(const o of goals){
  if(channel(o)!==channel(s)||o.cut||s.cut)continue
  let ms=null
  // Un envoi vers une seule carte est confirmé, et répété si besoin. Un envoi à toutes ne l'est pas.
  for(let n=0;n<(all?1:8)&&ms==null;n++){const f=fate(lan,owner+'>'+o.owner+':now',t);if(!f.lost)ms=2+n*2}
  if(ms==null)continue
  ok=true;lan.at(t+ms,u=>{o.now.queue.push({t:u,mac:s.mac,data,size});o.heard=u})
 }
 lan.at(t+(ok?3:18),u=>done?.(u,ok))
 log(lan,{t,owner,proto:'ESP-NOW',dest:mac,what:size+' octets',status:ok?'reçu':'',error:ok?'':goals.length?'carte sur un autre canal, coupée ou message perdu':'aucune carte à cette adresse',ms:ok?3:18,out:size})
}

// ── Journal des services appelés (point 78) ────────────────────────────
function log(lan,e){lan.journal.push(e);if(lan.journal.length>800)lan.journal.splice(0,200);return e}
// Résumé par destination : nombre d'échanges, délai moyen et le plus long, erreurs.
function netServices(lan){
 const map=new Map()
 for(const e of lan?.journal||[]){
  if(/^(?:Bluetooth|Zigbee|Thread)/.test(e.proto))continue // Ils ont leur propre écran.
  const k=e.owner+'|'+e.proto+'|'+e.dest,r=map.get(k)||{owner:e.owner,proto:e.proto,dest:e.dest,count:0,errors:0,sum:0,timed:0,max:0,last:'',real:false}
  r.count++;if(e.error){r.errors++;r.why=e.error}
  if(Number.isFinite(e.ms)&&!e.error){r.sum+=e.ms;r.timed++;r.max=Math.max(r.max,e.ms)}
  r.last=e.error||e.status||'';r.at=e.t;r.real||=!!e.real;map.set(k,r)
 }
 return [...map.values()].map(r=>({...r,mean:r.timed?r.sum/r.timed:null}))
}
// Coupures et reprises d'une carte : quand la liaison tombe, quand elle revient (points 72 et 80).
function netOutages(s,now){
 const out=[];let open=null
 for(const h of s?.history||[]){
  if(!h.up&&!open)open={from:h.t,why:h.why}
  else if(h.up&&open){out.push({...open,to:h.t,ms:h.t-open.from});open=null}
 }
 if(open)out.push({...open,to:null,ms:now-open.from})
 return out
}
// Réseau d'une nouvelle simulation. La passerelle, réglée dans la page, s'y branche si elle est ouverte.
function startLan(){const lan=newLan();if(typeof gateState!=='undefined'){if(gateState.lan)gateState.lan.over=true;gateState.lan=lan;lan.gate=gateState}return lan}
// Page demandée depuis le studio : le navigateur devient un appareil du réseau simulé. Rend un résultat qui se remplit.
function netVisit(lan,owner,{path='/',method='GET',body='',headers=[]}={},t=lan.now){
 const v={state:'opening',status:0,type:'',body:'',ms:null,headers:[]},c=tcp(lan,'visiteur',owner,80,t)
 lan.visits=(lan.visits||0)+1
 const end=(state,u)=>{if(v.state==='done'||v.state==='failed')return;v.state=state;v.ms=u-t;lan.visits--}
 const text=method+' '+path+' HTTP/1.1\r\nHost: '+owner+'\r\nUser-Agent: JaziraCircuit\r\n'+headers.map(([k,x])=>k+': '+x+'\r\n').join('')+(body?'Content-Type: application/x-www-form-urlencoded\r\nContent-Length: '+body.length+'\r\n':'')+'Connection: close\r\n\r\n'+body
 let sent=false
 const look=u=>{
  if(v.state==='done'||v.state==='failed')return
  if(c.state==='open'&&!sent){sent=true;c.send(0,text,u)}
  const m=sent&&httpParse(c.text(0,u),c.ended(0,u))
  if(m?.complete){Object.assign(v,{status:+(m.first.match(/ (\d{3})/)?.[1]||0),type:m.get('Content-Type')||'',body:m.body,headers:m.list});end('done',u);c.close(0,u);return}
  // Flux d'événements : la page reste ouverte, on montre ce qui est arrivé en trois secondes.
  const flux=sent&&u-t>3000&&httpParse(c.text(0,u),true);if(/event-stream/.test(flux?.get?.('Content-Type')||'')){Object.assign(v,{status:200,type:'text/event-stream',body:flux.body,headers:flux.list});end('done',u);c.close(0,u);return}
  if(c.state==='failed'||c.state==='closed'||sent&&c.ended(0,u)){v.error=c.error||'La carte a fermé la liaison sans répondre.';end('failed',u);return}
  if(u-t>15000){v.error='Pas de réponse en 15 secondes. Le programme répond-il à cette adresse ? Avec WebServer, loop() doit appeler handleClient().';end('failed',u);c.close(0,u);return}
  lan.at(u+5,look)
 }
 lan.at(t,look)
 return v
}
