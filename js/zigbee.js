// Réseau Zigbee simulé (point 48) : coordinateur, routeurs, objets, points d'accès, liens, ordres et rapports.
// Les règles suivent la bibliothèque Zigbee du cœur Arduino pour ESP32 3.3 et la norme (profil domotique).
// Sans écran : voir radio-panel.js. Les classes Arduino sont dans zigbee-arduino.js.

const zbRoles=['coordinateur','routeur','objet']
const zbOpenFor=180      // Un réseau neuf reste ouvert 180 s.
const zbBack=1000        // Un objet sans réseau recommence 1 s plus tard.
const zbCount=20         // Appareils qu'un réseau de démonstration accepte.
// Valeurs échangées : nom, groupe (cluster) de la norme, unité, pas de la norme.
const zbValues={
 on:{cluster:0x0006,name:'Marche'},level:{cluster:0x0008,name:'Niveau'},color:{cluster:0x0300,name:'Couleur'},warmth:{cluster:0x0300,name:'Blanc',unit:'mireds'},
 temp:{cluster:0x0402,name:'Température',unit:'°C',step:.01},hum:{cluster:0x0405,name:'Humidité',unit:'%',step:.01},lux:{cluster:0x0400,name:'Lumière',step:1},
 press:{cluster:0x0403,name:'Pression',unit:'hPa',step:1},flow:{cluster:0x0404,name:'Débit',unit:'m³/h',step:.1},occ:{cluster:0x0406,name:'Présence'},
 co2:{cluster:0x040d,name:'CO₂',unit:'ppm',step:1},pm25:{cluster:0x042a,name:'Particules fines',unit:'µg/m³',step:.1},wind:{cluster:0x040b,name:'Vent',unit:'m/s',step:.01},
 zone:{cluster:0x0500,name:'Contact'},battery:{cluster:0x0001,name:'Pile',unit:'%',step:.5}}
const zbClusterNames={0x0001:'pile',0x0003:'identification',0x0006:'marche et arrêt',0x0008:'niveau',0x0300:'couleur',0x0400:'lumière',0x0402:'température',0x0403:'pression',0x0404:'débit',0x0405:'humidité',0x0406:'présence',0x040b:'vent',0x040d:'CO₂',0x042a:'particules',0x0500:'alarme'}
// Ce que chaque classe sait faire : son numéro dans la norme, ce qu'elle porte (has) et ce qu'elle commande (asks).
const zbKinds={
 ZigbeeLight:{id:0x0100,label:'Ampoule',has:['on']},
 ZigbeeDimmableLight:{id:0x0101,label:'Ampoule réglable',has:['on','level']},
 ZigbeeColorDimmableLight:{id:0x0102,label:'Ampoule couleur',has:['on','level','color']},
 ZigbeePowerOutlet:{id:0x0009,label:'Prise',has:['on']},
 ZigbeeSwitch:{id:0x0000,label:'Interrupteur',has:[],asks:['on']},
 ZigbeeColorDimmerSwitch:{id:0x0105,label:'Télécommande couleur',has:[],asks:['on','level','color']},
 ZigbeeTempSensor:{id:0x0302,label:'Capteur de température',has:['temp']},
 ZigbeeThermostat:{id:0x0301,label:'Thermostat',has:[],asks:['temp','hum']},
 ZigbeeIlluminanceSensor:{id:0x0106,label:'Capteur de lumière',has:['lux']},
 ZigbeeOccupancySensor:{id:0x000c,label:'Capteur de présence',has:['occ']},
 ZigbeeContactSwitch:{id:0x0402,label:'Contact de porte',has:['zone']},
 ZigbeeDoorWindowHandle:{id:0x0402,label:'Poignée de fenêtre',has:['zone']},
 ZigbeeVibrationSensor:{id:0x0402,label:'Capteur de vibration',has:['zone']},
 ZigbeePressureSensor:{id:0x000c,label:'Capteur de pression',has:['press']},
 ZigbeeFlowSensor:{id:0x000c,label:'Capteur de débit',has:['flow']},
 ZigbeeCarbonDioxideSensor:{id:0x000c,label:'Capteur de CO₂',has:['co2']},
 ZigbeePM25Sensor:{id:0x000c,label:'Capteur de particules',has:['pm25']},
 ZigbeeWindSpeedSensor:{id:0x000c,label:'Capteur de vent',has:['wind']},
 ZigbeeRangeExtender:{id:0x0008,label:'Répéteur',has:[]},
 ZigbeeGateway:{id:0x0050,label:'Passerelle',has:[]}}
const zbLogic=v=>Array.isArray(v)?v.join(','):v

// ── Réseau ─────────────────────────────────────────────────────────────
const zbMembers=net=>net.nodes.filter(n=>n.up&&n.zb?.net===net)
const zbRelay=n=>n.zb&&n.zb.role<2
const zbOpen=(net,t)=>t<net.open
const zbScanTime=(mask,duration)=>airChannels(mask).length*15.36*(2**duration+1)
const zbLog=(lan,t,node,what,more)=>airLog(lan,t,node,'Zigbee',what,more)
const zbState=(node,role)=>node.zb??={role,net:null,short:null,started:false,connected:false,eps:[],mask:0x07fff800,duration:3,reopen:0,gen:0,saved:null,hook:{}}
const zbFind=(net,short)=>net.nodes.find(n=>n.zb?.short===short)
function zbSend(lan,from,to,bytes,t,run,fail){
 const net=from.zb.net;if(!net)return null
 return airSend(lan,()=>zbMembers(net),from,to,zbRelay,bytes,t,run,fail)
}
// Le coordinateur crée le réseau : il écoute chaque canal deux fois (bruit, puis réseaux voisins).
function zbForm(lan,node,t,done){
 const z=node.zb,gen=++z.gen
 lan.at(t+80+2*zbScanTime(z.mask,z.duration),u=>{
  if(z.gen!==gen||!node.up)return
  const channel=airQuiet(lan,z.mask),net={channel,pan:airDraw(lan,'pan|'+node.owner,1,0xfffe),ext:node.eui,coord:node,nodes:[node],open:u+zbOpenFor*1000}
  airOf(lan).zb.push(net);Object.assign(z,{net,short:0,connected:true,started:true,saved:net})
  zbLog(lan,u,node,'Réseau créé',{status:'canal '+channel+', numéro '+airHex(net.pan)+', ouvert '+zbOpenFor+' s'});done?.(u)
 })
}
// Un routeur ou un objet cherche un réseau ouvert, à sa portée, sur ses canaux.
function zbSteer(lan,node,t){
 const z=node.zb,gen=z.gen
 lan.at(t+zbScanTime(z.mask,z.duration),u=>{
  if(z.gen!==gen||!node.up||z.net)return
  const near=airOf(lan).zb.filter(n=>(z.mask>>>n.channel)&1&&zbMembers(n).some(m=>zbRelay(m)&&airReach(m,node))),open=near.find(n=>zbOpen(n,u))
  z.seen=near.length;z.shut=near.length&&!open
  if(!open||open.nodes.length>=zbCount){
   const why=!near.length?'aucun réseau à portée':open?'réseau plein':'réseau fermé'
   if(z.why!==why){z.why=why;zbLog(lan,u,node,'Recherche d’un réseau',{error:why})}
   return zbSteer(lan,node,u+zbBack)
  }
  lan.at(u+130,v=>{if(z.gen===gen&&node.up&&!z.net)zbJoin(lan,node,open,v)})
 })
}
function zbParent(node){const net=node.zb.net,path=net&&node!==net.coord&&airPath(zbMembers(net),node,net.coord,zbRelay);return path?path[1]:null}
function zbJoin(lan,node,net,t){
 const z=node.zb;let short=0
 for(let k=0;!short||zbFind(net,short);k++)short=airDraw(lan,'short|'+node.owner+k,1,0xfff7)
 net.nodes.push(node);Object.assign(z,{net,short,connected:true,saved:net,why:''})
 zbLog(lan,t,node,'Réseau rejoint',{dest:airWho(net.coord),status:'adresse '+airHex(short)+', '+zbRoles[z.role]});zbAnnounce(lan,node,t)
}
// L'appareil se présente : le coordinateur cherche alors ce qu'il peut commander.
function zbAnnounce(lan,node,t){const net=node.zb.net;zbSend(lan,node,net.coord,12,t,u=>{if(net.coord.zb?.net===net)net.coord.zb.hook.announce?.(node,u)})}
function zbStart(lan,node,t,done){
 const z=node.zb
 if(z.saved&&z.saved.nodes.includes(node)&&(z.role===0)===(z.saved.coord===node)){
  // Réseau déjà connu : il est lu dans la mémoire de la carte.
  const gen=++z.gen
  lan.at(t+90,u=>{
   if(z.gen!==gen||!node.up)return
   Object.assign(z,{net:z.saved,started:true,connected:true});if(z.role===0)z.net.open=z.reopen>0?u+z.reopen*1000:0
   zbLog(lan,u,node,'Réseau retrouvé',{status:'canal '+z.net.channel});done?.(u);if(z.role)zbAnnounce(lan,node,u)
  })
 }else if(z.role===0)zbForm(lan,node,t,done)
 else{const gen=++z.gen;lan.at(t+80,u=>{if(z.gen!==gen||!node.up)return;z.started=true;done?.(u);zbSteer(lan,node,u)})}
}
function zbLeave(lan,node,t){
 const z=node.zb;if(!z?.saved)return
 const net=z.saved;net.nodes=net.nodes.filter(n=>n!==node)
 if(net.coord===node)airOf(lan).zb=airOf(lan).zb.filter(n=>n!==net)
 for(const n of net.nodes)for(const ep of n.zb?.eps||[])ep.links=ep.links.filter(l=>l.node!==node)
 for(const ep of z.eps)ep.links=[]
 Object.assign(z,{net:null,saved:null,short:null,connected:false,kept:null});z.gen++;zbLog(lan,t,node,'Réseau quitté',{status:'mémoire effacée'})
}
function zbOff(lan,node,t){const z=node.zb;if(!z)return;z.gen++;z.kept=new Map(z.eps.map(e=>[e.number,e.links]));Object.assign(z,{net:null,started:false,connected:false,eps:[],hook:{},reopen:0,why:''})}
function zbOpenNet(lan,node,seconds,t){const net=node.zb?.net;if(!net)return;net.open=t+seconds*1000;zbLog(lan,t,node,seconds?'Réseau ouvert':'Réseau fermé',{status:seconds?seconds+' s':''})}

// ── Points d'accès (endpoints), liens et valeurs ───────────────────────
function zbEndpoint(cls,number){
 const kind=zbKinds[cls],v={}
 for(const k of kind.has)v[k]=k==='level'?255:k==='color'?[255,255,255]:0
 return {cls,number,kind,v,maker:'',model:'',power:1,links:[],rep:{},range:{},obj:null,hook:null}
}
const zbHas=(ep,key)=>Object.hasOwn(ep.v,key)
const zbKeyOf=ep=>ep.node.owner+':'+ep.number
const zbAdd=(node,ep)=>{ep.node=node;ep.links=node.zb.kept?.get(ep.number)||ep.links;node.zb.eps.push(ep);return ep}
// Lien : les ordres et les rapports de « ep » partent vers « goal ». Il est rangé dans la mémoire de l'appareil.
function zbBind(ep,goal){if(!ep.links.some(l=>l.node===goal.node&&l.number===goal.number))ep.links.push({node:goal.node,number:goal.number})}
const zbGoal=l=>l.node.zb?.eps.find(e=>e.number===l.number)
const zbShow=(key,v)=>key==='on'?v?'allumé':'éteint':key==='occ'?v?'quelqu’un':'personne':key==='zone'?v?'ouvert':'fermé':key==='color'?'rouge '+v[0]+', vert '+v[1]+', bleu '+v[2]:key==='level'?Math.round(v/2.54)/1+' %':(+v).toLocaleString('fr-FR',{maximumFractionDigits:2})+(zbValues[key].unit?' '+zbValues[key].unit:'')
const zbGap=(key,a,b)=>Array.isArray(a)?+(zbLogic(a)!==zbLogic(b)):Math.abs(a-b)
// Une valeur change : un rapport part si le programme ou le hub l'a demandé, selon l'écart et l'attente minimale.
function zbSet(lan,ep,key,value,t){
 ep.v[key]=value;const r=ep.rep[key];if(!r)return
 if(zbGap(key,value,r.last)>=r.delta-1e-9&&!r.wait){
  const at=Math.max(t,(r.at??-Infinity)+r.min*1000);r.wait=true
  lan.at(at,u=>{r.wait=false;if(ep.rep[key]===r&&zbGap(key,ep.v[key],r.last)>=r.delta-1e-9)zbReport(lan,ep,key,u)})
 }
}
function zbReporting(lan,ep,key,min,max,delta,t){
 const r=ep.rep[key]={min,max,delta:Math.max(0,delta),last:Infinity,at:-Infinity,wait:false}
 if(Array.isArray(ep.v[key]))r.last=[-1]
 const every=u=>{if(!max||max>=0xffff)return;lan.at(u+max*1000,w=>{if(ep.rep[key]!==r||!ep.node.up)return;if(w-r.at>=max*1000-1)zbReport(lan,ep,key,w);every(Math.max(w,r.at))})}
 every(t);zbSet(lan,ep,key,ep.v[key],t)
}
// Envoi d'une valeur à tous les appareils reliés. Rend le nombre d'envois.
function zbReport(lan,ep,key,t){
 const r=ep.rep[key],value=ep.v[key];if(r){r.last=value;r.at=t}
 if(!ep.node.zb?.net)return 0
 let n=0
 for(const l of ep.links){
  n++
  zbSend(lan,ep.node,l.node,8,t,(u,path)=>{const goal=zbGoal(l);zbLog(lan,u,ep.node,'Rapport : '+zbValues[key].name.toLowerCase(),{dest:airWho(l.node),status:[zbShow(key,value),airRoute(path)].filter(Boolean).join(', '),ms:u-t,out:8});(goal?.hook||l.node.zb?.hook)?.value?.(ep,key,value,u)},
   u=>zbLog(lan,u,ep.node,'Rapport : '+zbValues[key].name.toLowerCase(),{dest:airWho(l.node),error:airWhy(l.node,'pas d’accusé : aucun chemin')}))
 }
 return n
}
// Ordres : on, off, toggle, level, color, warmth, identify. « answer » reçoit null, ou la raison d'un refus.
const zbOrders={on:'allumer',off:'éteindre',toggle:'basculer',level:'niveau',step:'niveau, un pas',color:'couleur',warmth:'blanc',identify:'se signaler'}
function zbOrder(lan,from,goal,order,value,t,answer){
 const to=goal.node,say={dest:airWho(to),out:3}
 zbSend(lan,from,to,3,t,(u,path)=>{
  const ep=zbGoal(goal),need={on:'on',off:'on',toggle:'on',level:'level',step:'level',color:'color',warmth:'color'}[order]
  if(!ep||need&&!zbHas(ep,need)){zbLog(lan,u,from,'Ordre : '+zbOrders[order],{...say,error:'non compris par cet appareil'});return answer?.(u,'refus')}
  zbLog(lan,u,from,'Ordre : '+zbOrders[order],{...say,status:[value==null?'':order==='color'?value.join(' '):value,airRoute(path)].filter(v=>v!=='').join(', '),ms:u-t})
  zbApply(lan,ep,order,value,u);answer?.(u,null)
 },u=>{zbLog(lan,u,from,'Ordre : '+zbOrders[order],{...say,error:airWhy(to,'pas d’accusé : aucun chemin')});answer?.(u,'perdu')})
}
function zbApply(lan,ep,order,value,t){
 if(order==='identify'){ep.hook?.identify?.(value,t);return}
 const old={...ep.v},set=(k,v)=>zbSet(lan,ep,k,v,t)
 if(order==='on'||order==='off'||order==='toggle')set('on',order==='toggle'?+!ep.v.on:+(order==='on'))
 else if(order==='level'||order==='step'){const v=Math.max(0,Math.min(254,order==='step'?ep.v.level+value:value));set('level',v);if(zbHas(ep,'on')&&ep.v.on!==+(v>0))set('on',+(v>0))}
 else if(order==='color'){set('color',value.map(v=>Math.max(0,Math.min(255,Math.round(v)))));ep.mode='rgb'}
 else if(order==='warmth'){ep.v.warmth=value;ep.mode='warmth'}
 ep.hook?.change?.(order,t,old)
}
// Lecture d'une valeur : aller, puis retour. done(t, valeur) reçoit undefined si rien ne revient.
function zbRead(lan,from,goal,key,t,done){
 const lost=u=>{zbLog(lan,u,from,'Lecture : '+(zbValues[key]?.name.toLowerCase()||key),{dest:airWho(goal.node),error:airWhy(goal.node,'pas de réponse')});done(u)}
 zbSend(lan,from,goal.node,5,t,u=>{
  const ep=zbGoal(goal),known=ep&&(zbHas(ep,key)||key in ep||key==='range')
  zbSend(lan,goal.node,from,10,u+2,v=>{const got=known?key==='range'?ep.range:zbHas(ep,key)?ep.v[key]:ep[key]:undefined;zbLog(lan,v,from,'Lecture : '+(zbValues[key]?.name.toLowerCase()||{maker:'fabricant',model:'modèle',range:'limites'}[key]||key),{dest:airWho(goal.node),ms:v-t,...known?{status:zbValues[key]?zbShow(key,got):key==='range'?'reçues':String(got)}:{error:'valeur absente'}});done(v,got,ep)},lost)
 },lost)
}

// ── Centrale virtuelle ─────────────────────────────────────────────────
// Un coordinateur sans carte : il ouvre un réseau, relie chaque nouvel appareil, affiche ses valeurs et lui envoie des ordres.
const zbHubOwner='centrale'
const zbHubOf=lan=>lan.air?.nodes.get(zbHubOwner)?.hub||null
function zbHubStart(lan,t=0){
 const node=airNode(lan,zbHubOwner,'hub');node.name='Centrale'
 const z=zbState(node,0),hub=node.hub={node,seen:new Map(),relay:new Map(),said:''}
 z.hook={announce:(n,u)=>zbHubMeet(lan,hub,n,u),value:(ep,key,value,u)=>zbHubValue(hub,ep,key,value,u)}
 zbAdd(node,{...zbEndpoint('ZigbeeGateway',1),maker:'JaziraCircuit',model:'Centrale'})
 // Une vraie centrale est déjà en route quand la carte démarre : son réseau existe à l'instant 0.
 const net={channel:airQuiet(lan),pan:airDraw(lan,'pan|'+zbHubOwner,1,0xfffe),ext:node.eui,coord:node,nodes:[node],open:t+zbOpenFor*1000}
 airOf(lan).zb.push(net);Object.assign(z,{net,saved:net,short:0,started:true,connected:true})
 zbLog(lan,t,node,'Réseau en route',{status:'canal '+net.channel+', ouvert '+zbOpenFor+' s'})
 return hub
}
function zbHubMeet(lan,hub,node,t){
 const known=hub.seen.has(node.owner),card=hub.seen.get(node.owner)||{node,first:t,values:new Map(),said:''};hub.seen.set(node.owner,card);card.last=t
 // Interrogation, lien et réglage des rapports : quelques allers-retours.
 lan.at(t+60,u=>{
  if(!node.zb?.net)return
  for(const ep of node.zb.eps){
   zbBind(ep,{node:hub.node,number:1});ep.hook?.bound?.({node:hub.node,number:1},u)
   for(const key of Object.keys(ep.v)){
    zbRead(lan,hub.node,{node,number:ep.number},key,u,(v,got,from)=>{if(got!==undefined&&from)zbHubValue(hub,from,key,got,v,true)})
    if(!ep.rep[key]&&key!=='zone')zbReporting(lan,ep,key,['on','occ','zone','level','color'].includes(key)?0:10,3600,['on','occ','zone','level','color'].includes(key)?1:({temp:1,hum:1,battery:1}[key]||1),u)
   }
  }
  if(!known)hub.said='« '+airWho(node)+' » a rejoint le réseau.'
 })
}
function zbHubValue(hub,ep,key,value,t,read=false){
 const card=hub.seen.get(ep.node.owner);if(!card)return
 const k=ep.number+':'+key,old=card.values.get(k);card.last=t
 card.values.set(k,{ep:ep.number,key,value,t,count:(old?.count||0)+ +!read,list:[...(old?.list||[]).slice(-59),{t,v:value}]})
}
function zbHubOrder(lan,hub,owner,number,order,value,t){
 const card=hub.seen.get(owner);if(!card)return
 zbOrder(lan,hub.node,{node:card.node,number},order,value,t,(u,why)=>{card.said=why==='perdu'?'Pas de réponse : trop loin, éteint ou sans relais.':why?'Ordre refusé par cet appareil.':'Ordre reçu.';card.last=why==='perdu'?card.last:u})
}
// Un interrupteur relié à la centrale : l'ordre arrive ici, puis part vers la lampe choisie dans l'écran.
function zbHubGot(lan,hub,ep,order,value,t){
 const card=hub.seen.get(ep.node.owner);if(card){card.last=t;card.said='Appui reçu : '+zbOrders[order]+(value==null?'':' '+value)+'.'}
 const goal=hub.relay.get(zbKeyOf(ep));if(!goal)return
 const [owner,number]=goal.split(':');zbHubOrder(lan,hub,owner,+number,order,value,t)
}

// ── Objets voisins ─────────────────────────────────────────────────────
// Des appareils fictifs, pour essayer un programme de coordinateur. Ils rejoignent le premier réseau ouvert.
const zbObjects={
 ampoule:{name:'Ampoule du salon',text:'Ampoule couleur : marche, niveau et couleur. Elle sert aussi de relais.',role:1,place:0,make:()=>[['ZigbeeColorDimmableLight',11]]},
 prise:{name:'Prise du couloir',text:'Prise commandée. Branchée au mur, elle sert de relais vers le jardin.',role:1,place:1,make:()=>[['ZigbeePowerOutlet',1]]},
 thermo:{name:'Thermomètre du jardin',text:'Température et humidité, un rapport toutes les 5 secondes. Loin : il lui faut un relais dans le couloir.',role:2,place:2,make:()=>[['ZigbeeTempSensor',1]]},
 bouton:{name:'Bouton de table',text:'Interrupteur sur pile. Appuie dans cet écran pour envoyer l’ordre « basculer ».',role:2,place:0,make:()=>[['ZigbeeSwitch',1]]}}
function zbObject(lan,key,t=0){
 const o=zbObjects[key],node=airNode(lan,'zigbee-'+key,'objet');node.name=o.name;node.object=key
 if(lan.cfg.air?.places?.[node.owner]==null)node.place=o.place
 const z=zbState(node,o.role)
 for(const [cls,number] of o.make()){const ep=zbAdd(node,{...zbEndpoint(cls,number),maker:'JaziraCircuit',model:o.name});ep.power=o.role===2?3:1}
 if(key==='thermo'){
  const ep=z.eps[0],read=u=>{zbSet(lan,ep,'temp',Math.round(1430+260*Math.sin(u/21000))/100,u);zbSet(lan,ep,'hum',Math.round(6100-700*Math.sin(u/27000))/100,u)}
  ep.v.hum=61;ep.range={temp:[-20,60,.2],hum:[0,100,2]};read(t);zbReporting(lan,ep,'temp',1,5,.5,t);zbReporting(lan,ep,'hum',1,5,2,t)
  lan.at(t+1000,function again(u){read(u);lan.at(u+1000,again)})
 }
 zbStart(lan,node,t+300);return node
}
// Ordre envoyé par un interrupteur (carte ou objet) à tout ce qui lui est relié.
function zbPress(lan,ep,order,value,t){
 for(const l of ep.links){
  if(l.node.hub)zbSend(lan,ep.node,l.node,3,t,u=>{zbLog(lan,u,ep.node,'Ordre : '+zbOrders[order],{dest:airWho(l.node),ms:u-t,out:3});zbHubGot(lan,l.node.hub,ep,order,value,u)},u=>zbLog(lan,u,ep.node,'Ordre : '+zbOrders[order],{dest:airWho(l.node),error:airWhy(l.node,'pas d’accusé : aucun chemin')}))
  else zbOrder(lan,ep.node,l,order,value,t,ep.answer)
 }
 return ep.links.length
}
// Mise en place du voisinage au démarrage d'une simulation.
function airSetup(lan){
 const a=lan.cfg.air;if(!a)return
 if(a.hub)zbHubStart(lan)
 for(const key of a.near||[])if(Object.hasOwn(zbObjects,key))zbObject(lan,key);else if(Object.hasOwn(thObjects,key))thObject(lan,key)
}
