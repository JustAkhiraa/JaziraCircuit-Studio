// Radio Bluetooth LE simulée (point 48) : annonces, recherche, liaison, services et caractéristiques.
// Rien ne sort de la page. Les règles suivent la norme Bluetooth et la bibliothèque BLE du cœur Arduino pour ESP32 3.3.
// Les durées sont calculées à partir des intervalles de la norme. Elles n'ont pas été comparées à une vraie carte.
// Tout est daté avec lan.at(), comme le Wi-Fi : jamais de hasard, les mêmes réglages donnent le même résultat.

// Pile Bluetooth de chaque carte dans le cœur Arduino 3.3 : l'ESP32 d'origine garde Bluedroid, les autres ont NimBLE.
const bleBoards={esp:'bluedroid',esp38:'bluedroid',s3:'nimble',s3cam:'nimble',x3:'nimble',c3:'nimble',xC3:'nimble',c5:'nimble',c6:'nimble',xC6:'nimble',c61:'nimble',h2:'nimble',h4:'nimble',h21:'nimble',s31:'nimble',picow:'btstack',pico2w:'btstack'}
const bleMtu={bluedroid:23,nimble:256,btstack:256,telephone:185,objet:64}
const bleEvery=40        // Intervalle d'une liaison, en ms (NimBLE demande 20 à 40 ms).
const bleLost=4000       // Une liaison muette est déclarée perdue après 4 s.
const bleDelay=5         // Retard moyen ajouté à chaque annonce par la norme (0 à 10 ms).
const bleReasons={8:'liaison perdue',19:'fermée par l’autre côté',22:'fermée ici',62:'liaison refusée'}

// ── Identifiants (UUID) et octets ──────────────────────────────────────
const bleBase='-0000-1000-8000-00805f9b34fb'
// Rend {text, bits} : le texte complet en minuscules, et la taille d'origine (16, 32 ou 128 bits).
function bleUuid(v){
 if(v?.text&&v.bits)return v
 if(typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<2**32)return v<65536?{text:'0000'+v.toString(16).padStart(4,'0')+bleBase,bits:16}:{text:v.toString(16).padStart(8,'0')+bleBase,bits:32}
 const s=String(v??'').trim().toLowerCase()
 if(/^(?:0x)?[\da-f]{4}$/.test(s))return {text:'0000'+s.slice(-4)+bleBase,bits:16}
 if(/^[\da-f]{8}$/.test(s))return {text:s+bleBase,bits:32}
 if(/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/.test(s))return {text:s,bits:128}
 throw Error('Identifiant UUID incorrect : « '+s.slice(0,50)+' ». Il faut 4 chiffres hexadécimaux (180F) ou la forme complète 8-4-4-4-12.')
}
const bleSame=(a,b)=>bleUuid(a).text===bleUuid(b).text
const bleShort=u=>u.bits===16||u.text.startsWith('0000')&&u.text.endsWith(bleBase)?'0x'+u.text.slice(4,8).toUpperCase():u.text
// Octets d'un UUID dans une annonce : le plus faible d'abord.
function bleUuidBytes(u){const hex=u.bits===16?u.text.slice(4,8):u.bits===32?u.text.slice(0,8):u.text.replace(/-/g,'');return hex.match(/../g).map(h=>parseInt(h,16)).reverse()}
function bleUuidFrom(bytes){const hex=[...bytes].reverse().map(b=>b.toString(16).padStart(2,'0')).join('');return bleUuid(bytes.length===16?hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,'$1-$2-$3-$4-$5'):hex)}
const bleMac=v=>String(v||'').trim().toLowerCase()
// Texte et octets : une valeur est une suite d'octets. Du texte s'écrit en UTF-8.
const bleBytes=v=>v==null?[]:typeof v==='number'?[v&255]:Array.isArray(v)?v.map(b=>b&255):utf8(String(v))
const bleText=bytes=>{const raw=String.fromCharCode(...bytes);return utf8Text(raw)}
const bleHex=bytes=>bytes.map(b=>b.toString(16).padStart(2,'0').toUpperCase()).join(' ')
// Ce qu'une valeur veut dire : du texte lisible, sinon les octets.
function bleShow(bytes){
 if(!bytes.length)return '(vide)'
 const s=bleText(bytes)
 return /^[\x20-\x7e\u00a0-\uffff\r\n]+$/.test(s)&&(bytes.every(b=>b<128)||s.length<bytes.length)?'« '+s.trim()+' »':bleHex(bytes)
}

// ── Annonces : 31 octets au plus, plus 31 octets de réponse ────────────
const bleField=(type,bytes)=>[bytes.length+1,type,...bytes]
function bleAdvert({flags=6,uuids=[],appearance=0,maker=null,service=null,name=''},room=31){
 const out=[],fits=n=>out.length+n<=room
 if(flags&&fits(3))out.push(...bleField(1,[flags]))
 for(const bits of [16,32]){
  const size=bits/8,all=uuids.filter(u=>u.bits===bits),got=[]
  for(const u of all)if(fits(2+size*(got.length+1)))got.push(u)
  if(got.length)out.push(...bleField((bits===16?3:5)-(got.length<all.length?1:0),got.flatMap(bleUuidBytes)))
 }
 const long=uuids.filter(u=>u.bits===128)
 if(long.length&&fits(18))out.push(...bleField(long.length===1?7:6,bleUuidBytes(long[0])))
 if(appearance&&fits(4))out.push(...bleField(0x19,[appearance&255,appearance>>8&255]))
 if(maker?.length&&fits(2+maker.length))out.push(...bleField(0xff,maker))
 if(service){const b=[...bleUuidBytes(service.uuid),...service.data];if(fits(2+b.length))out.push(...bleField(service.uuid.bits===16?0x16:service.uuid.bits===32?0x20:0x21,b))}
 const text=utf8(name)
 if(text.length&&fits(3)){const n=Math.min(text.length,room-out.length-2);out.push(...bleField(n===text.length?9:8,text.slice(0,n)))}
 return out
}
function bleRead(bytes){
 const r={uuids:[],services:[],name:null,flags:null,appearance:null,maker:null,power:null}
 for(let i=0;i<bytes.length;){
  const n=bytes[i];if(!n||i+n+1>bytes.length)break
  const type=bytes[i+1],b=bytes.slice(i+2,i+1+n),size=type<=3?2:type<=5?4:16
  if(type===1)r.flags=b[0]
  else if(type>=2&&type<=7)for(let k=0;k+size<=b.length;k+=size){const u=bleUuidFrom(b.slice(k,k+size));if(!r.uuids.some(x=>x.text===u.text))r.uuids.push(u)}
  else if(type===8||type===9)r.name=bleText(b)
  else if(type===0x0a)r.power=b[0]>127?b[0]-256:b[0]
  else if(type===0x19)r.appearance=b[0]|b[1]<<8
  else if(type===0x16||type===0x20||type===0x21){const k=type===0x16?2:type===0x20?4:16;r.services.push({uuid:bleUuidFrom(b.slice(0,k)),data:b.slice(k)})}
  else if(type===0xff)r.maker=b
  i+=n+1
 }
 return r
}

// ── Appareils : cartes, téléphone du studio, objets voisins ────────────
const bleAir=lan=>lan.ble??={nodes:new Map(),links:[],next:0}
function bleNode(lan,owner,kind){
 const air=bleAir(lan);let n=air.nodes.get(owner)
 if(!n){
  const k=lan.stations.get(owner)?.n??++lan.macs
  n={owner,kind,n:k,mac:(kind==='telephone'?'5a':kind==='objet'?'c2':'02')+':4a:5a:00:00:'+(k+(kind==='nimble'||kind==='bluedroid'?2:0)&255).toString(16).padStart(2,'0'),random:kind==='telephone'||kind==='objet',
   name:'',adv:null,scan:null,want:null,services:[],handles:0,links:[],events:[],mtu:bleMtu[kind]||23,hook:{},notes:new Set(),lastAdv:null,far:false}
  air.nodes.set(owner,n)
 }
 return n
}
const bleOthers=(lan,node)=>[...bleAir(lan).nodes.values()].filter(n=>n!==node)
const bleWho=n=>n.kind==='telephone'?'Téléphone':n.name||n.mac
// Puissance reçue : fixe pour une paire d'appareils, avec une petite variation à chaque annonce.
function bleRssi(lan,a,b){const [x,y]=[a.owner,b.owner].sort();let h=7;for(const c of x+'|'+y)h=h*31+c.charCodeAt(0)>>>0;return -46-h%18+Math.round(netRandom(lan,'ble|'+x+'|'+y)*6-3)}
const bleLog=(lan,t,node,what,more={})=>log(lan,{t,owner:node.kind==='telephone'?'telephone':node.owner,proto:'Bluetooth',dest:'',what,...more})
// Prévient un objet radio (Bluetooth, Zigbee ou Thread) : l'appel aura lieu à l'instant t.
const radioTell=(node,t,run)=>{node.events.push({t,run});if(node.events.length>2000)node.events.splice(0,500)}
// Sort les événements échus. Un événement daté plus tôt peut arriver après un autre : l'heure décide.
function radioDue(node,until,out){
 for(let k=0;k<node.events.length;)if(node.events[k].t<=until)out.push({...node.events.splice(k,1)[0],ble:true});else k++
}

// ── Annonce ────────────────────────────────────────────────────────────
function bleStart(lan,node,{data,answer=null,every=40,connectable=true,scannable=true},t){
 node.adv={from:t+2,step:Math.max(20,every)+bleDelay,data:data.slice(0,31),answer:answer&&answer.slice(0,31),connectable,scannable}
 node.lastAdv=t
 bleLog(lan,t,node,'Annonce « '+(bleRead([...node.adv.data,...(node.adv.answer||[])]).name||node.name||'sans nom')+' »',{status:'commence'})
 for(const o of bleOthers(lan,node)){if(o.scan)bleHear(lan,o,node,t);if(o.want?.mac===node.mac)bleCatch(lan,o,node,t)}
}
function bleStop(lan,node,t){if(node.adv){node.adv=null;bleLog(lan,t,node,'Annonce',{status:'arrêtée'})}}
const bleNextAdv=(adv,t)=>adv.from+Math.max(0,Math.ceil((t-adv.from)/adv.step-1e-9))*adv.step

// ── Recherche ──────────────────────────────────────────────────────────
// interval et window en ms : la radio n'écoute que pendant window, au début de chaque interval.
function bleScanStart(lan,node,{until=Infinity,interval=100,window=100,active=false,again=false,found,done},t){
 const scan=node.scan={from:t,until,interval:Math.max(3,interval),window:Math.min(window,interval),active,again,found,done,count:0}
 bleLog(lan,t,node,'Recherche',{status:until===Infinity?'sans fin':Math.round((until-t)/100)/10+' s'})
 for(const o of bleOthers(lan,node))if(o.adv)bleHear(lan,node,o,t)
 if(until<Infinity)lan.at(until,u=>{if(node.scan===scan)bleScanStop(lan,node,u,true)})
 return scan
}
function bleScanStop(lan,node,t,ended=false){const s=node.scan;if(!s)return false;node.scan=null;bleLog(lan,t,node,'Recherche',{status:s.count+' appareil'+(s.count>1?'s':'')});s.done?.(t,ended);return true}
function bleHear(lan,node,from,t){
 const scan=node.scan,adv=from.adv;if(!scan||!adv)return
 let u=bleNextAdv(adv,t)
 for(let k=0;(u-scan.from)%scan.interval>=scan.window&&k<2000;k++)u+=adv.step
 if(u>=scan.until)return
 lan.at(u,now=>{
  if(node.scan!==scan||from.adv!==adv)return
  if(from.far||node.far)return bleHear(lan,node,from,now+1)
  scan.count++
  scan.found?.({t:now,mac:from.mac,random:from.random,rssi:bleRssi(lan,node,from),data:adv.data,answer:scan.active&&adv.scannable?adv.answer:null,connectable:adv.connectable,scannable:adv.scannable,node:from})
  if(scan.again)bleHear(lan,node,from,now+1)
 })
}

// ── Liaison ────────────────────────────────────────────────────────────
// done(t, link) : link vaut null si personne n'a répondu avant « limit ».
function bleConnect(lan,node,mac,t,limit,done){
 const want=node.want={mac:bleMac(mac),done,limit}
 const target=bleOthers(lan,node).find(n=>n.mac===want.mac)
 if(target?.adv)bleCatch(lan,node,target,t)
 lan.at(limit,u=>{if(node.want===want){node.want=null;bleLog(lan,u,node,'Connexion',{dest:target?bleWho(target):want.mac,error:!target?'appareil introuvable':target.adv?'annonce non connectable':'l’appareil ne s’annonce pas'});done(u,null)}})
}
function bleCatch(lan,node,target,t){
 const adv=target.adv,want=node.want;if(!adv?.connectable||!want)return
 const u=bleNextAdv(adv,t)
 lan.at(u,now=>{
  if(node.want!==want||target.adv!==adv)return
  if(target.far||node.far)return bleCatch(lan,node,target,now+1)
  node.want=null;target.adv=null // Un appareil relié ne s'annonce plus.
  const link={id:++bleAir(lan).next,central:node,peer:target,t0:now,every:node.kind==='telephone'?45:bleEvery,mtu:23,up:true,subs:new Map(),seen:now,on:{}}
  target.heard=now;node.links.push(link);target.links.push(link);bleAir(lan).links.push(link)
  bleLog(lan,now,node,'Connexion',{dest:bleWho(target),ms:now-t,status:'établie'})
  target.hook.connect?.(link,now)
  if(node.manual)return want.done(now,link) // En MicroPython, le programme demande lui-même : gattc_exchange_mtu().
  // Taille des paquets : chacun annonce la sienne, la plus petite gagne.
  lan.at(bleSlot(link,bleSlot(link,now)),v=>{if(!link.up)return;bleAgree(lan,link,v);want.done(v,link)})
 })
}
function bleAgree(lan,link,t){
 const mtu=Math.max(23,Math.min(link.ask||link.central.mtu,link.peer.mtu));if(mtu===link.mtu)return
 link.mtu=mtu;link.peer.hook.mtu?.(link,mtu,t);link.central.hook.mtu?.(link,mtu,t)
}
// Prochain rendez-vous de la liaison : les paquets ne partent qu'à ces moments-là.
const bleSlot=(link,t)=>link.t0+(Math.floor((t-link.t0)/link.every+1e-9)+1)*link.every
const bleOther=(link,node)=>link.central===node?link.peer:link.central
function bleClose(lan,link,node,t){
 if(!link.up||link.closing||link.dead)return
 link.closing=true
 lan.at(bleSlot(link,t),u=>bleEnd(lan,link,u,{[node.owner]:22,[bleOther(link,node).owner]:19}))
}
function bleEnd(lan,link,t,why){
 if(!link.up)return
 link.up=false
 const air=bleAir(lan);air.links=air.links.filter(l=>l!==link)
 for(const n of [link.peer,link.central]){
  n.links=n.links.filter(l=>l!==link)
  if(why[n.owner]!=null){(link.central===n?link.on.down:n.hook.disconnect)?.(link,why[n.owner],t);n.hook.any?.(link,why[n.owner],t)}
 }
 const first=link.central
 bleLog(lan,t,first,'Déconnexion',{dest:bleWho(link.peer),status:bleReasons[why[first.owner]??8]||'terminée'})
}
// Appareil éteint ou parti trop loin : l'autre côté ne le sait qu'après 4 s de silence.
function bleOff(lan,owner,t){
 const node=lan.ble?.nodes.get(owner);if(!node)return
 bleAway(lan,node,t)
 Object.assign(node,{events:[],services:[],handles:0,hook:{},name:''});node.notes.clear()
}
function bleAway(lan,node,t){
 node.adv=node.scan=node.want=null
 for(const link of node.links){const o=bleOther(link,node);link.dead=t+bleLost;lan.at(link.dead,u=>bleEnd(lan,link,u,{[o.owner]:8}))}
 node.links=[]
}
// Appareil éloigné : les paquets se perdent. S'il revient avant 4 s, la liaison tient.
function bleFar(lan,node,far,t){
 if(node.far===far)return
 node.far=far;bleLog(lan,t,node,far?'Hors de portée':'À portée',{status:''})
 for(const link of node.links){
  const o=bleOther(link,node)
  if(!far&&!o.far){link.dead=null;continue}
  if(link.dead)continue
  const end=link.dead=t+bleLost
  lan.at(end,u=>{if(link.dead===end)bleEnd(lan,link,u,{[o.owner]:8,[node.owner]:8})})
 }
}
// Une demande sans réponse possible : liaison fermée, ou appareil muet jusqu'à la fin du délai.
function bleGone(lan,link,t,done){
 if(link.up&&!link.dead){link.peer.heard=t;return false}
 if(!link.up)done?.(t,{error:14});else lan.at(link.dead+.01,u=>done?.(u,{error:14}))
 return true
}

// ── Services et caractéristiques (GATT) ────────────────────────────────
// Un service prend une adresse, une caractéristique deux, un descripteur une.
function bleAdd(node,service){
 service.handle=++node.handles
 for(const c of service.chars){
  c.service=service;c.handle=(node.handles+=2);c.value??=[];c.descs??=[]
  for(const d of c.descs){d.char=c;d.handle=++node.handles;d.value??=[]}
 }
 service.last=node.handles;node.services.push(service)
 return service
}
const bleAttr=(node,handle)=>{for(const s of node.services)for(const c of s.chars){if(c.handle===handle)return c;const d=c.descs.find(d=>d.handle===handle);if(d)return d}return null}
const bleCccd=c=>c.descs.find(d=>d.uuid.text.startsWith('00002902'))
const bleErrors={1:'adresse inconnue',2:'lecture interdite',3:'écriture interdite',13:'valeur trop longue',14:'liaison fermée'}
const bleWhat=a=>a.char?'descripteur '+bleShort(a.uuid):bleShort(a.uuid)
// Allers-retours demandés par une valeur : un paquet porte MTU moins 1 octets en lecture.
function bleGet(lan,link,handle,t,done){
 const c=bleAttr(link.peer,handle),ask=bleSlot(link,t)
 lan.at(ask,u=>{
  if(bleGone(lan,link,u,done))return
  const err=!c?1:!c.char&&!(c.props&2)?2:0
  if(!err)link.peer.hook.read?.(c,link,u)
  lan.at(bleSlot(link,u)-.5,v=>{ // La fonction onRead() du serveur a eu le temps de changer la valeur.
   if(bleGone(lan,link,v,done))return
   if(err){bleLog(lan,v,link.central,'Lecture '+(c?bleWhat(c):handle),{dest:bleWho(link.peer),error:bleErrors[err]});return done(v,{error:err})}
   const bytes=(c.char&&c===bleCccd(c.char)?bleCccdBytes(link,c.char):c.value).slice(0,512),more=Math.floor(bytes.length/(link.mtu-1))
   lan.at(v+.5+more*2*link.every,w=>{if(bleGone(lan,link,w,done))return;bleLog(lan,w,link.central,'Lecture '+bleWhat(c),{dest:bleWho(link.peer),ms:w-t,status:bleShow(bytes),in:bytes.length});done(w,{bytes})})
  })
 })
}
const bleCccdBytes=(link,c)=>{const v=link.subs.get(c.handle)||0;return [v,0]}
// Écriture. Sans réponse, la valeur part au prochain rendez-vous et personne ne confirme.
function blePut(lan,link,handle,bytes,answer,t,done){
 const c=bleAttr(link.peer,handle),long=bytes.length>link.mtu-3
 if(long)answer=true
 const trips=long?Math.ceil(bytes.length/(link.mtu-5)):0
 lan.at(bleSlot(link,t)+trips*2*link.every,u=>{
  if(bleGone(lan,link,u,done))return
  const err=!c?1:c.char?0:!(c.props&12)?3:bytes.length>512?13:0
  if(err){bleLog(lan,u,link.central,'Écriture '+(c?bleWhat(c):handle),{dest:bleWho(link.peer),error:bleErrors[err]})}
  else if(c.char&&c===bleCccd(c.char)){
   const v=bytes[0]&3;link.subs.set(c.char.handle,v);c.value=[v,0];link.peer.hook.subscribe?.(c.char,link,v,u)
   bleLog(lan,u,link.central,(v?'Abonnement ':'Désabonnement ')+bleShort(c.char.uuid),{dest:bleWho(link.peer),status:v===2?'avec accusé':v?'oui':'terminé'})
  }else{
   const max=c.max||512,kept=(c.append?c.value:[]).concat(bytes)
   if(kept.length>max)link.peer.notes.add('La caractéristique '+bleShort(c.uuid)+' garde '+max+' octets : la suite est perdue. Appelle gatts_set_buffer() pour agrandir.')
   c.value=kept.slice(0,max);link.peer.hook.write?.(c,link,u,bytes);bleLog(lan,u,link.central,'Écriture '+bleWhat(c),{dest:bleWho(link.peer),status:bleShow(bytes),out:bytes.length})}
  if(answer)lan.at(bleSlot(link,u),v=>{if(!bleGone(lan,link,v,done))done?.(v,{error:err})});else done?.(u,{error:0})
 })
}
// Notification : elle part vers un appareil relié, coupée à MTU moins 3 octets. Rend faux si rien ne part.
function bleSend(lan,node,c,link,bytes,confirm,t,done){
 if(!link.up)return false
 const cut=bytes.slice(0,link.mtu-3)
 if(cut.length<bytes.length)node.notes.add('Une valeur de '+bytes.length+' octets a été coupée à '+cut.length+' : la liaison accepte '+link.mtu+' octets par paquet, dont 3 de service. Appelle setMTU() des deux côtés.')
 lan.at(bleSlot(link,t),u=>{
  if(!link.up||link.dead)return
  bleLog(lan,u,node,(confirm?'Indication ':'Notification ')+bleShort(c.uuid),{dest:bleWho(link.central),status:bleShow(cut),out:cut.length})
  link.central.heard=u;link.on.notify?.(c,cut,confirm,u)
  if(confirm)lan.at(bleSlot(link,u),v=>done?.(v))
 })
 return true
}
// Liste des services vus par l'autre côté. Un aller-retour par groupe trouvé, et un de plus pour la fin.
function bleDiscover(lan,link,count,t,done){lan.at(bleSlot(link,t)+(2*count+1)*link.every,u=>{if(!bleGone(lan,link,u,()=>done(u,false)))done(u,true)})}
