// Autour des cartes : le téléphone virtuel et les objets Bluetooth voisins (point 48). Sans écran : voir ble-panel.js.
const bleNames={'1800':'Accès générique','1801':'Attributs','180A':'Informations','180D':'Fréquence cardiaque','180F':'Batterie','181A':'Environnement','1815':'Entrées et sorties',
 '2A00':'Nom','2A19':'Niveau de batterie','2A24':'Modèle','2A29':'Fabricant','2A37':'Mesure cardiaque','2A38':'Position du capteur','2A6D':'Pression','2A6E':'Température','2A6F':'Humidité','2A56':'Entrée ou sortie','2901':'Description','2902':'Abonnement'}
const bleLong={'6e400001-b5a3-f393-e0a9-e50e24dcca9e':'Liaison texte (UART)','6e400002-b5a3-f393-e0a9-e50e24dcca9e':'Vers la carte (RX)','6e400003-b5a3-f393-e0a9-e50e24dcca9e':'Depuis la carte (TX)'}
const bleNamed=u=>{const s=bleShort(u);return s.startsWith('0x')?bleNames[s.slice(2)]||'Identifiant '+s:bleLong[u.text]||'Identifiant personnel'}
// Valeur d'une caractéristique connue, dans son unité.
function bleMeaning(u,b){
 const key=bleShort(u).slice(2),u16=b[0]|b[1]<<8,i16=u16>32767?u16-65536:u16
 if(key==='2A19'&&b.length===1)return b[0]+' %'
 if(key==='2A6E'&&b.length===2)return (i16/100).toLocaleString('fr-FR')+' °C'
 if(key==='2A6F'&&b.length===2)return (u16/100).toLocaleString('fr-FR')+' %'
 if(key==='2A37'&&b.length>1)return (b[0]&1?b[1]|b[2]<<8:b[1])+' battements par minute'
 return ''
}

// ── Téléphone ──────────────────────────────────────────────────────────
const phoneOwner='telephone'
function phoneOf(lan){
 const node=bleNode(lan,phoneOwner,'telephone')
 return node.phone??={node,found:new Map(),link:null,waiting:null,services:[],said:'',serial:{name:'Téléphone',owner:phoneOwner,end:{buf:''},link:null,lines:[]}}
}
function phoneScan(lan,t){
 const p=phoneOf(lan);if(p.node.scan){bleScanStop(lan,p.node,t);return}
 p.found.clear();p.said=''
 bleScanStart(lan,p.node,{interval:100,window:100,active:true,again:true,found:r=>{
  const g=bleRead([...r.data,...(r.answer||[])]),old=p.found.get(r.mac)
  p.found.set(r.mac,{mac:r.mac,owner:r.node.owner,name:g.name||'',rssi:r.rssi,uuids:g.uuids,maker:g.maker,services:g.services,connectable:r.connectable,size:r.data.length,first:old?.first??r.t,last:r.t,count:(old?.count||0)+1})
 }},t)
}
function phoneConnect(lan,mac,t){
 const p=phoneOf(lan);if(p.link?.up||p.waiting)return
 if(p.node.scan)bleScanStop(lan,p.node,t)
 p.waiting=mac;p.said='Connexion en cours…'
 bleConnect(lan,p.node,mac,t,t+10000,(u,link)=>{
  p.waiting=null
  if(!link){p.said='Pas de réponse. L’appareil ne s’annonce plus : il est peut-être déjà relié, ou éteint.';return}
  p.link=link;p.said='';p.services=[]
  link.on={
   down:(k,why)=>{p.link=null;p.services=[];p.said=why===8?'Liaison perdue : plus de réponse depuis 4 s.':why===19?'La carte a fermé la liaison.':'Déconnecté.'},
   notify:(c,bytes,confirm,v)=>{const x=phoneChar(p,c.handle);if(x){x.value=bytes;x.t=v;x.count=(x.count||0)+1;x.list=[...(x.list||[]).slice(-39),{t:v,bytes}]}}
  }
  bleDiscover(lan,link,link.peer.services.reduce((n,s)=>n+1+s.chars.length,0),u,(v,ok)=>{
   if(ok)p.services=link.peer.services.map(s=>({uuid:s.uuid,chars:s.chars.map(c=>({c,uuid:c.uuid,props:c.props,handle:c.handle,value:null,follow:0,note:c.descs.find(d=>bleSame(d.uuid,'2901'))}))}))
   if(ok&&!p.services.length)p.said='Relié, mais la carte ne propose aucun service.'
  })
 })
}
const phoneChar=(p,handle)=>p.services.flatMap(s=>s.chars).find(x=>x.handle===handle)
function phoneLeave(lan,t){const p=phoneOf(lan);if(p.link)bleClose(lan,p.link,p.node,t)}
function phoneRead(lan,handle,t){const p=phoneOf(lan),x=phoneChar(p,handle);if(!x||!p.link)return;x.error='';bleGet(lan,p.link,handle,t,(v,r)=>{if(r.error)x.error='Refusé : '+bleErrors[r.error]+'.';else{x.value=r.bytes;x.t=v}})}
function phoneWrite(lan,handle,bytes,t){
 const p=phoneOf(lan),x=phoneChar(p,handle);if(!x||!p.link)return
 const answer=!!(x.props&8);x.error=''
 blePut(lan,p.link,handle,bytes,answer,t,(v,r)=>{x.sent=r.error?'Refusé : '+bleErrors[r.error]+'.':answer?'Reçu par la carte.':'Envoyé, sans accusé.'})
}
function phoneFollow(lan,handle,t){
 const p=phoneOf(lan),x=phoneChar(p,handle);if(!x||!p.link)return
 const d=bleCccd(x.c),v=x.follow?0:x.props&16?1:2;x.error=''
 if(!d){x.error='La carte n’a pas de descripteur 0x2902 : impossible de s’abonner. Ajoute addDescriptor(new BLE2902()) dans le programme.';return}
 blePut(lan,p.link,d.handle,[v,0],true,t,(_,r)=>{if(r.error)x.error='Refusé : '+bleErrors[r.error]+'.';else x.follow=v})
}
// Texte tapé par la personne : du texte, ou des octets « 01 FF » si on le demande.
function phoneBytes(text,hex){
 if(!hex)return utf8(text)
 const list=String(text).trim().split(/[\s,;]+/).filter(Boolean).map(h=>h.replace(/^0x/i,''))
 if(!list.length||list.some(h=>!/^[\da-f]{1,2}$/i.test(h)))throw Error('Écris des octets en hexadécimal, séparés par des espaces : 01 FF.')
 return list.map(h=>parseInt(h,16))
}
// Bluetooth classique : la liaison texte avec BluetoothSerial.
const phoneCards=lan=>[...(lan.bt?.values()||[])].filter(s=>s.owner!==phoneOwner)
function phonePair(lan,owner,t){
 const s=phoneOf(lan).serial,goal=lan.bt?.get(owner);if(!goal||goal.link||s.link)return
 s.got=(bytes,v)=>{s.lines.push({t:v,text:bleText(bytes)});if(s.lines.length>200)s.lines.shift()}
 btPair(lan,s,goal,t)
}
const phoneUnpair=(lan,t)=>btPart(lan,phoneOf(lan).serial,t)
function phoneSay(lan,text,t){const s=phoneOf(lan).serial;s.lines.push({t,text,mine:true});btSend(lan,s,utf8(text),t)}

// ── Objets voisins ─────────────────────────────────────────────────────
// Des appareils fictifs pour essayer un programme qui cherche, se connecte ou lit une balise.
const le16=v=>{const n=Math.round(v);return [n&255,n>>8&255]}
const bleObjects={
 coeur:{name:'Ceinture cardio',text:'Service 0x180D : mesure cardiaque une fois par seconde, et batterie.',make:()=>[
  {uuid:'180D',chars:[{uuid:'2A37',props:16,every:1000,value:t=>[0,Math.round(72+9*Math.sin(t/9000)+3*Math.sin(t/2300))]},{uuid:'2A38',props:2,value:()=>[1]}]},
  {uuid:'180F',chars:[{uuid:'2A19',props:18,every:30000,value:t=>[Math.max(5,88-Math.floor(t/60000))]}]}]},
 thermo:{name:'Thermo salon',text:'Service 0x181A : température et humidité toutes les 2 secondes.',make:()=>[
  {uuid:'181A',chars:[{uuid:'2A6E',props:18,every:2000,value:t=>le16(2130+90*Math.sin(t/20000))},{uuid:'2A6F',props:18,every:2000,value:t=>le16(4700+350*Math.cos(t/26000))}]}]},
 lampe:{name:'Lampe bureau',text:'Service personnel : écris 1 ou 0 pour l’allumer ou l’éteindre.',make:()=>[
  {uuid:'7b1c1000-5a3e-4c1d-9f20-8d5a0c1e0001',chars:[{uuid:'7b1c1001-5a3e-4c1d-9f20-8d5a0c1e0001',props:26,text:'Allumée',value:()=>[48]}]}]},
 balise:{name:'Balise porte',text:'Annonce sans connexion : un compteur dans les données du fabricant.',beacon:true}
}
const cleanObjects=list=>(Array.isArray(list)?list:[]).filter((k,i,all)=>Object.hasOwn(bleObjects,k)&&all.indexOf(k)===i)
function bleObject(lan,key,t=0){
 const kind=bleObjects[key],node=bleNode(lan,'objet-'+key,'objet');node.name=kind.name
 if(kind.beacon){
  let n=0;const say=u=>{bleStart(lan,node,{data:bleAdvert({flags:4,maker:[0xff,0xff,++n&255,n>>8&255],name:kind.name}),every:200,connectable:false,scannable:false},u);lan.at(u+5000,v=>{if(node.adv)say(v)})}
  say(t);return node
 }
 const list=kind.make()
 for(const s of list)bleAdd(node,{uuid:bleUuid(s.uuid),chars:s.chars.map(c=>({uuid:bleUuid(c.uuid),props:c.props,value:c.value(t),make:c.every?c.value:null,every:c.every,descs:[...(c.props&48?[{uuid:bleUuid('2902'),value:[0,0]}]:[]),...(c.text?[{uuid:bleUuid('2901'),value:utf8(c.text)}]:[])]}))})
 const announce=u=>bleStart(lan,node,{data:bleAdvert({uuids:[node.services[0].uuid]}),answer:bleAdvert({flags:0,name:kind.name}),every:100},u)
 node.hook={
  disconnect:(l,why,u)=>announce(u),
  read:(c,l,u)=>{if(c.make)c.value=c.make(u)},
  write:(c,l,u)=>{c.value=[c.value[0]===1||c.value[0]===49?49:48];if(l.subs.get(c.handle)&1)bleSend(lan,node,c,l,c.value,false,u)}
 }
 for(const s of node.services)for(const c of s.chars)if(c.every)lan.at(t+c.every,function again(u){
  const l=node.links.find(l=>l.subs.get(c.handle)&1);c.value=c.make(u)
  if(l)bleSend(lan,node,c,l,c.value,false,u)
  lan.at(u+c.every,again)
 })
 announce(t);return node
}
