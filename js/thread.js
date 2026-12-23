// Réseau Thread simulé (point 48) : rôles, leader, routeurs, adresses IPv6, UDP et CoAP.
// Les règles suivent OpenThread et la bibliothèque OpenThread du cœur Arduino pour ESP32 3.3.
// Les durées viennent de la norme (rattachement, promotion en routeur, perte du leader). Pas de comparaison avec une vraie carte.

const thRoles=['Disabled','Detached','Child','Router','Leader']
const thNames=['arrêté','sans réseau','enfant','routeur','leader']
const thLost=120000     // Un leader muet depuis 120 s est remplacé.
const thParentTime=750  // Réponse des routeurs, puis 1 250 ms de plus pour les enfants capables de devenir routeurs.
const thChildTime=2000
const thLeaderTime=5600 // Personne n'a répondu : l'appareil crée sa partition.
const thQueue=4,thMax=512

// ── Adresses IPv6 ──────────────────────────────────────────────────────
// Une adresse : huit groupes. Le texte suit la RFC 5952 : la plus longue suite de zéros devient « :: ».
function ip6Text(g){
 let from=-1,size=1
 for(let i=0;i<8;i++){let n=0;while(i+n<8&&!g[i+n])n++;if(n>size){from=i;size=n}}
 const hex=a=>a.map(x=>x.toString(16)).join(':')
 return from<0?hex(g):hex(g.slice(0,from))+'::'+hex(g.slice(from+size))
}
const ip6Long=g=>g.map(x=>x.toString(16)).join(':')
function ip6Parse(text){
 const s=String(text).trim().toLowerCase().replace(/%.*$/,'');if(!/^[\da-f:]{2,39}$/.test(s)||!s.includes(':'))return null
 const halves=s.split('::');if(halves.length>2)return null
 const part=x=>x?x.split(':'):[],[a,b]=[part(halves[0]),part(halves[1])]
 if([...a,...b].some(x=>!/^[\da-f]{1,4}$/.test(x)))return null
 if(halves.length===1)return a.length===8?a.map(x=>parseInt(x,16)):null
 const zeros=8-a.length-b.length;return zeros<1?null:[...a,...Array(zeros).fill('0'),...b].map(x=>parseInt(x,16))
}
const ip6Bytes=g=>g.flatMap(x=>[x>>8,x&255])
const ip6From=b=>Array.from({length:8},(_,k)=>(b[k*2]||0)<<8|(b[k*2+1]||0))
const ip6Clean=text=>{const g=ip6Parse(text);return g?ip6Text(g):null}
const thHex=a=>a.map(b=>b.toString(16).padStart(2,'0')).join('')

// ── Réglages communs d'un réseau (dataset) ─────────────────────────────
function thDataset(lan,node){
 const n=node.th.made=(node.th.made||0)+1,draw=(k,count)=>Array.from({length:count},(_,i)=>airDraw(lan,'jeu|'+node.owner+n+k+i,0,255)),pan=airDraw(lan,'pan|'+node.owner+n,1,0xfffe)
 return {stamp:true,name:'OpenThread-'+pan.toString(16).padStart(4,'0'),channel:airQuiet(lan),pan,ext:draw('e',8),key:draw('k',16),prefix:[0xfd00|draw('p',1)[0],pan^0x5a5a,draw('q',1)[0]<<8|n,0]}
}
const thBlank=()=>({stamp:false,name:'',channel:0,pan:0xffff,ext:Array(8).fill(0),key:Array(16).fill(0),prefix:[0xfdde,0xad00,0xbeef,0]})
// Rien n'est vérifié ailleurs : une clé ou un canal différents donnent deux réseaux qui s'ignorent.
// Un jeu partiel (sans date, donc sans initNew) sait rejoindre un réseau, pas en créer un : c'est la règle d'OpenThread.
const thFull=d=>!!d&&d.key.some(Boolean)
const thCred=d=>[d.channel,d.pan,thHex(d.key)].join('|')
const thMatch=(d,net)=>thHex(d.key)===thHex(net.data.key)&&(!d.channel||d.channel===net.channel)&&(d.pan===0xffff||d.pan===net.pan)
const thCopy=d=>({...d,ext:[...d.ext],key:[...d.key],prefix:[...d.prefix]})
// Réglages écrits d'origine dans la puce, employés par OThread.begin() sans dataset.
const thFactory=()=>({stamp:true,name:'OpenThread-ESP',channel:15,pan:0x1234,ext:[0xde,0xad,0,0xbe,0xef,0,0xca,0xfe],key:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15].map(k=>k*17),prefix:[0xfdde,0xad00,0xbeef,0]})

// ── Appareils et partitions ────────────────────────────────────────────
const thState=node=>node.th??={up:false,iface:false,on:false,role:0,net:null,short:null,rid:null,parent:null,data:null,gen:0,iid:[2,4,6,0].map((x,k)=>k===3?node.n:0x4a5a+x*0x111^node.n*7&0xffff),subs:new Set(),udp:new Map(),coap:null,cli:null,seen:0}
const thMembers=net=>net.nodes.filter(n=>n.up&&n.th?.net===net)
const thRelay=n=>n.th?.role>=3
const thLog=(lan,t,node,what,more)=>airLog(lan,t,node,'Thread',what,more)
const thAttached=node=>node.th?.role>=2
const thPrefix=node=>node.th.data?.prefix||[0xfdde,0xad00,0xbeef,0]
const thRloc=(node,short=node.th.short)=>[...thPrefix(node),0,0xff,0xfe00,short&0xffff]
const thEid=node=>[...thPrefix(node),...node.th.iid]
const thLink=node=>[0xfe80,0,0,0,...node.th.iid.map((x,k)=>k?x:x^0x200)]
const thUnicast=node=>[...thAttached(node)?[...node.th.role===4?[thRloc(node,0xfc00)]:[],thRloc(node)]:[],...node.th.iface?[thEid(node),thLink(node)]:[]]
const thMulticast=node=>node.th.iface?['ff02::1','ff03::1',...thRelay(node)?['ff02::2','ff03::2']:[],'ff03::fc',...node.th.subs]:[]

function thStart(lan,node,t){
 const h=node.th;if(!h.iface||h.on)return
 h.on=true;h.role=1
 if(!thFull(h.data)){thLog(lan,t,node,'Démarrage',{error:'réglages du réseau absents ou incomplets'});return}
 thFollow(lan,h.data,t);thAttach(lan,node,t)
 if(!airOf(lan).watch){airOf(lan).watch=true;lan.at(t+5000,function again(u){thWatch(lan,u);if(airNodes(lan).some(n=>n.th?.on))lan.at(u+5000,again);else airOf(lan).watch=false})}
}
// Rattachement : d'abord les routeurs, puis les enfants qui peuvent le devenir. Sinon, une nouvelle partition.
function thAttach(lan,node,t){
 const h=node.th,gen=++h.gen,ok=()=>h.gen===gen&&node.up&&h.on&&!h.net
 const near=min=>airOf(lan).th.filter(net=>thMatch(h.data,net)).flatMap(net=>thMembers(net)).filter(n=>n.th.role>=min&&airReach(n,node)).sort((a,b)=>b.th.role-a.th.role||airRssi(lan,b,node)-airRssi(lan,a,node))[0]
 const join=(u,parent)=>lan.at(u+230,v=>{if(!ok())return;if(!parent.th?.net||!airReach(parent,node))return thAttach(lan,node,v);if(!thRelay(parent))thPromote(lan,parent,v);thChild(lan,node,parent,v)})
 h.role=1
 lan.at(t+thParentTime,u=>{
  if(!ok())return
  const parent=near(3);if(parent)return join(u,parent)
  lan.at(t+thChildTime,v=>{
   if(!ok())return
   const reed=near(2);if(reed)return join(v,reed)
   lan.at(t+thLeaderTime+airDraw(lan,'leader|'+node.owner,0,800),w=>{if(!ok())return;const late=near(2);if(late)return join(w,late);if(h.data.stamp)thLead(lan,node,w);else{if(!h.told){h.told=true;thLog(lan,w,node,'Recherche du réseau',{error:'aucun réseau avec cette clé à portée'})}thAttach(lan,node,w)}})
  })
 })
}
function thRid(lan,net,node){let id;for(let k=0;id==null||net.nodes.some(n=>n.th.rid===id);k++)id=airDraw(lan,'routeur|'+node.owner+k,0,62);return id}
function thLead(lan,node,t){
 const h=node.th,net={cred:thCred(h.data),data:thCopy(h.data),channel:h.data.channel,pan:h.data.pan,ext:h.data.ext,name:h.data.name,id:airDraw(lan,'partition|'+node.owner+h.gen,1,0x7fffffff),leader:node,nodes:[node],joiners:[],since:t}
 airOf(lan).th.push(net);h.rid=thRid(lan,net,node);Object.assign(h,{net,role:4,short:h.rid<<10,parent:null,seen:t})
 thLog(lan,t,node,'Réseau Thread créé',{status:'leader, canal '+net.channel+', '+net.name})
}
function thChild(lan,node,parent,t){
 const h=node.th,net=parent.th.net;net.nodes.push(node)
 const count=parent.th.children=(parent.th.children||0)+1
 h.data=thCopy(net.data);h.told=false
 Object.assign(h,{net,role:2,rid:null,parent,short:parent.th.short&0xfc00|count&511,seen:t})
 thLog(lan,t,node,'Réseau Thread rejoint',{dest:airWho(parent),status:'enfant, adresse '+airHex(h.short)})
 const gen=h.gen;lan.at(t+airDraw(lan,'promotion|'+node.owner,1,120)*1000,u=>{if(h.gen===gen&&h.role===2&&h.net)thPromote(lan,node,u)})
}
function thPromote(lan,node,t){
 const h=node.th;if(h.role!==2||node.sleepy||h.mode&&!h.mode.full)return
 h.rid=thRid(lan,h.net,node);h.role=3;h.short=h.rid<<10;h.parent=null
 thLog(lan,t,node,'Devenu routeur',{status:'adresse '+airHex(h.short)})
}
function thDrop(node){const h=node.th;if(h.net)h.net.nodes=h.net.nodes.filter(n=>n!==node);Object.assign(h,{net:null,short:null,rid:null,parent:null,children:0});h.gen++}
function thStop(lan,node,t){const h=node.th;if(!h.on)return;if(h.net?.leader===node)h.net.gone=true;thDrop(node);h.on=false;h.role=0;thLog(lan,t,node,'Thread arrêté',{status:''})}
function thOff(lan,node,t){
 const h=node.th;if(!h)return
 if(h.net?.leader===node)h.net.gone=true
 thDrop(node);Object.assign(h,{up:false,iface:false,on:false,role:0,udp:new Map(),coap:null,cli:null,subs:new Set(),scan:null,open:0})
}
// Toutes les 5 secondes : qui voit encore son leader ? Deux partitions du même réseau, à portée, se réunissent.
function thWatch(lan,t){
 const air=airOf(lan)
 for(const net of air.th)for(const n of thMembers(net)){
  if(n===net.leader||airPath(thMembers(net),n,net.leader,thRelay))n.th.seen=t
  else if(t-n.th.seen>=thLost){thLog(lan,t,n,'Leader perdu',{error:'plus de nouvelles depuis 120 s'});thDrop(n);thAttach(lan,n,t)}
 }
 air.th=air.th.filter(net=>thMembers(net).length)
 for(const a of air.th)for(const b of air.th)if(a!==b&&a.cred===b.cred&&a.id<b.id&&thMembers(a).some(x=>thRelay(x)&&thMembers(b).some(y=>thRelay(y)&&airReach(x,y)))){
  thLog(lan,t,a.leader,'Partitions réunies',{dest:airWho(b.leader),status:b.name})
  for(const n of thMembers(a)){thDrop(n);thAttach(lan,n,t)}
 }
}

// ── Messages ───────────────────────────────────────────────────────────
// Destinataires d'une adresse : un appareil, le leader (…:fc00), ou un groupe (ff02, ff03, ff05).
function thTargets(node,ip){
 const g=ip6Parse(ip),h=node.th;if(!g||!h.net)return []
 const all=thMembers(h.net),same=a=>a.every((x,k)=>x===g[k]),text=ip6Text(g)
 if(g[0]>>8===0xff)return all.filter(n=>n!==node&&(g[0]!==0xff02||airReach(n,node))&&thMulticast(n).includes(text))
 return all.filter(n=>same(thEid(n))||same(thLink(n))&&(n===node||airReach(n,node))||same(thRloc(n))||n===h.net.leader&&same(thRloc(n,0xfc00)))
}
const thSource=(node,ip)=>{const g=ip6Parse(ip);return ip6Text(g?.[0]===0xfe80||g?.[0]===0xff02?thLink(node):g?.[6]===0xfe00?thRloc(node):thEid(node))}
function thSend(lan,node,ip,bytes,t,run,fail){
 const to=thTargets(node,ip);if(!to.length){const nap=airNodes(lan).find(n=>n.asleep&&n.th&&ip6Text(thEid(n))===ip6Clean(ip));lan.at(t+40,u=>fail?.(u,nap));return 0}
 for(const n of to)if(n===node)lan.at(t+.2,u=>run(n,u,null));else airSend(lan,()=>thMembers(node.th.net||{nodes:[]}),node,n,thRelay,bytes+28,t,(u,path)=>{if(n.th.on)run(n,u,path)},u=>fail?.(u,n))
 return to.length
}
function thUdp(lan,node,ip,port,from,bytes,t){
 const src=thSource(node,ip),text=String.fromCharCode(...bytes.slice(0,24)).replace(/[^ -~]/g,'·')
 thSend(lan,node,ip,bytes.length,t,(n,u,path)=>{
  const box=n.th.udp.get(port);thLog(lan,u,node,'UDP',{dest:airWho(n),status:['port '+port,'« '+text+' »',airRoute(path)].filter(Boolean).join(', '),ms:u-t,out:bytes.length,...box?{}:{error:'aucun programme n’écoute le port '+port}})
  if(!box)return
  if(box.queue.length>=thQueue){thLog(lan,u,n,'UDP',{error:'message perdu : quatre messages attendent déjà'});return}
  box.queue.push({bytes:[...bytes],ip:src,port:from,to:ip,t:u});box.wake?.(u)
 },(u,n)=>thLog(lan,u,node,'UDP',{dest:ip,error:airWhy(n,'personne à cette adresse, ou hors de portée')}))
}
// CoAP : une demande (GET, POST, PUT, DELETE) et sa réponse, comme un petit HTTP sur UDP.
const thMethods={1:'GET',2:'POST',3:'PUT',4:'DELETE'}
function thCoap(lan,node,ip,{method,path,payload=[],con=true,format=0},t,done){
 const src=thSource(node,ip),name=thMethods[method]+' /'+path
 thSend(lan,node,ip,8+path.length+payload.length,t,(n,u,way)=>{
  if(!n.th.coap){thLog(lan,u,node,'CoAP '+name,{dest:airWho(n),error:'pas de serveur CoAP sur cet appareil'});return}
  const group=ip6Parse(ip)[0]>>8===0xff
  n.th.coap({method,path,payload,con,group,format,ip:src,port:5683,from:node},u,(v,r)=>{
   // Un groupe ne répond pas par une erreur : chaque appareil se tait s'il n'est pas concerné.
   if(group&&r.code>=400)return
   thSend(lan,n,src,8+(r.payload?.length||0),v,(back,w)=>{thLog(lan,w,node,'CoAP '+name,{dest:airWho(n),status:[thCode(r.code),airRoute(way)].filter(Boolean).join(', '),ms:w-t,out:payload.length,...r.code>=400?{error:thCode(r.code)}:{}});done?.(w,{...r,ip:thSource(n,src)})})
  })
 },(u,n)=>thLog(lan,u,node,'CoAP '+name,{dest:ip,error:airWhy(n,'personne à cette adresse, ou hors de portée')}))
}
const thCodes={201:'2.01 créé',202:'2.02 supprimé',204:'2.04 modifié',205:'2.05 contenu',400:'4.00 demande incorrecte',404:'4.04 introuvable',405:'4.05 méthode refusée',500:'5.00 erreur du serveur'}
const thCode=c=>thCodes[c]||Math.floor(c/100)+'.'+String(c%100).padStart(2,'0')
// Recherche des réseaux à portée, 310 ms par canal.
const thScanTime=mask=>airChannels(mask).length*310
function thDiscover(lan,node,mask,t,done){
 lan.at(t+thScanTime(mask),u=>{
  const list=airOf(lan).th.filter(net=>(mask>>>net.channel)&1).flatMap(net=>{const n=thMembers(net).filter(x=>airReach(x,node)).sort((a,b)=>airRssi(lan,b,node)-airRssi(lan,a,node))[0];return n?[{net,node:n,rssi:airRssi(lan,n,node),join:net.joiners.some(j=>u<j.until)&&u<(net.open||0)}]:[]})
  thLog(lan,u,node,'Recherche de réseaux',{status:list.length+' trouvé'+(list.length>1?'s':''),ms:u-t});done(u,list)
 })
}

// ── Objets voisins ─────────────────────────────────────────────────────
// Ils connaissent déjà la clé du premier réseau Thread lancé par une carte.
const thObjects={
 lampeT:{name:'Lampe Thread',text:'Serveur CoAP : PUT 1, 0 ou une valeur jusqu’à 255 sur « Lamp ». GET rend la valeur.',place:0},
 relaisT:{name:'Relais Thread',text:'Routeur branché dans le couloir. Il relie le salon et le jardin.',place:1},
 sondeT:{name:'Sonde Thread',text:'Envoie « temp=… » toutes les 5 secondes en UDP, port 5050, à tout le réseau (ff03::1).',place:0}}
const airObjects=()=>({...zbObjects,...thObjects})
function thObject(lan,key){
 const o=thObjects[key],node=airNode(lan,'thread-'+key,'objet');node.name=o.name;node.object=key
 if(lan.cfg.air?.places?.[node.owner]==null)node.place=o.place
 const h=thState(node);h.up=true
 if(key==='lampeT'){
  node.lamp=0
  h.coap=(q,t,answer)=>{
   const text=String.fromCharCode(...q.payload).trim()
   if(q.path!=='Lamp')return answer(t+3,{code:404})
   if(q.method===1)return answer(t+3,{code:205,payload:[...String(node.lamp)].map(c=>c.charCodeAt(0))})
   if(q.method!==3&&q.method!==2)return answer(t+3,{code:405})
   if(!/^\d{1,3}$/.test(text)||+text>255)return answer(t+3,{code:400})
   node.lamp=+text;answer(t+3,{code:204})
  }
 }
 if(key==='sondeT')lan.at(5000,function again(u){if(thAttached(node)&&node.up)thUdp(lan,node,'ff03::1',5050,5050,[...'temp='+(19.5+1.8*Math.sin(u/23000)).toFixed(1)].map(c=>c.charCodeAt(0)),u);lan.at(u+5000,again)})
 return node
}
function thFollow(lan,data,t){
 for(const n of airNodes(lan))if(n.object in thObjects&&n.th&&!n.th.data){n.th.data={...thCopy(data),stamp:false};n.th.iface=true;lan.at(t+7000,u=>thStart(lan,n,u))}
}
